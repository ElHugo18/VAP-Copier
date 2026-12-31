import { ENV } from '../config/env.js';
import { apiService } from './api.service.js';
import { inventarioService } from './inventario.service.js';

const STORAGE_KEY = 'vap_copier_ventas';

export class VentaService {
  calcular(items) {
    const total = Number(items.reduce((sum, item) => sum + Number(item.precio) * Number(item.cantidad), 0).toFixed(2));
    const subtotal = Number((total / (1 + ENV.IGV_RATE)).toFixed(2));
    const igv = Number((total - subtotal).toFixed(2));
    return { subtotal, igv, total };
  }

  async listar() {
    if (apiService.configured) return apiService.get('ventas', '?select=*&order=fecha.desc');
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  }

  async registrar({ cliente, items, metodoPago, tipoComprobante = 'boleta' }) {
    if (!items.length) throw new Error('Agregue al menos un producto');
    const tipo = tipoComprobante === 'factura' ? 'factura' : 'boleta';
    const resumen = this.calcular(items);

    if (apiService.configured) {
      const result = await apiService.rpc('registrar_venta', {
        p_cliente: cliente,
        p_items: items.map(item => ({ id: item.id, cantidad: Number(item.cantidad) })),
        p_metodo_pago: metodoPago,
        p_tipo_comprobante: tipo
      });
      return result?.[0];
    }

    const serie = tipo === 'factura' ? 'F001' : 'B001';
    const pattern = new RegExp(`^${serie}-(\\d+)$`);
    const ventas = await this.listar();
    const maxSeq = ventas.reduce((max, item) => {
      const match = String(item.numero || '').match(pattern);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
    const venta = {
      id: crypto.randomUUID(),
      numero: `${serie}-${String(maxSeq + 1).padStart(6, '0')}`,
      fecha: new Date().toISOString(),
      cliente,
      items,
      metodo_pago: metodoPago,
      estado: 'emitida',
      tipo_comprobante: tipo,
      sunat_estado: 'interno',
      sunat_codigo: null,
      sunat_mensaje: null,
      sunat_hash: null,
      ...resumen
    };
    ventas.unshift(venta);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ventas));

    for (const item of items) await inventarioService.actualizarStock(item.id, -item.cantidad);
    return venta;
  }

  async actualizarEstadoSunat(id, patch) {
    if (apiService.configured) {
      const result = await apiService.put('ventas', id, patch);
      return result?.[0];
    }
    const ventas = await this.listar();
    const target = ventas.find(item => item.id === id);
    if (target) Object.assign(target, patch);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ventas));
    return target;
  }

  async emitirSunat(venta) {
    await apiService.initialize();
    const headers = {
      'Content-Type': 'application/json',
      ...(apiService.session?.access_token ? { Authorization: `Bearer ${apiService.session.access_token}` } : {})
    };
    let response;
    try {
      response = await fetch('/api/facturacion/emitir', {
        method: 'POST',
        headers,
        body: JSON.stringify({ venta })
      });
    } catch {
      const patch = {
        sunat_estado: 'error',
        sunat_codigo: '',
        sunat_mensaje: 'No fue posible conectar con el servidor de facturación'
      };
      await this.actualizarEstadoSunat(venta.id, patch);
      throw new Error(patch.sunat_mensaje);
    }

    let detail;
    try { detail = await response.json(); }
    catch { detail = {}; }

    if (!response.ok) {
      const patch = {
        sunat_estado: 'error',
        sunat_codigo: String(response.status),
        sunat_mensaje: String(detail.error || detail.message || `Error HTTP ${response.status}`)
      };
      await this.actualizarEstadoSunat(venta.id, patch);
      throw new Error(patch.sunat_mensaje);
    }

    const patch = {
      sunat_estado: detail.sunat_estado || (detail.ok ? 'aceptado' : 'rechazado'),
      sunat_codigo: detail.sunat_codigo || '',
      sunat_mensaje: detail.sunat_mensaje || '',
      sunat_hash: detail.sunat_hash || ''
    };
    const updated = await this.actualizarEstadoSunat(venta.id, patch);
    return { venta: updated || { ...venta, ...patch }, respuesta: detail };
  }

  async descargarDocumentoSunat(venta, formato) {
    const ext = formato === 'xml' ? 'xml' : 'pdf';
    await apiService.initialize();
    const headers = {
      'Content-Type': 'application/json',
      ...(apiService.session?.access_token ? { Authorization: `Bearer ${apiService.session.access_token}` } : {})
    };
    const response = await fetch(`/api/facturacion/${ext}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ venta })
    });
    if (!response.ok) {
      let message = `No se pudo generar el ${ext.toUpperCase()} en APIsPERU`;
      try {
        const detail = await response.json();
        message = detail.error || detail.message || message;
      } catch {}
      throw new Error(message);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${venta.numero}.${ext}`;
    if (ext === 'pdf') link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async anular(id) {
    if (apiService.configured) {
      const result = await apiService.rpc('anular_venta', { p_venta_id: id });
      return result?.[0];
    }
    const ventas = await this.listar();
    const target = ventas.find(item => item.id === id);
    if (!target) throw new Error('Boleta no encontrada');
    if (target.estado === 'anulada') throw new Error('La boleta ya está anulada');
    target.estado = 'anulada';
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ventas));
    for (const item of target.items || []) {
      await inventarioService.actualizarStock(item.id, Number(item.cantidad));
    }
    return target;
  }

  exportarCsv(ventas) {
    const csvCell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const sunatLabels = { aceptado: 'Aceptado', rechazado: 'Rechazado', error: 'Error', interno: 'Interno' };
    const headers = [
      'Fecha',
      'Tipo',
      'Serie-Numero',
      'Tipo Doc. Cliente',
      'Nro. Documento',
      'Cliente',
      'Op. Gravada (Subtotal)',
      'IGV (18%)',
      'Total',
      'Metodo de Pago',
      'Estado',
      'Estado SUNAT'
    ];
    const rows = ventas.map(venta => {
      const anulada = venta.estado === 'anulada';
      const isFactura = venta.tipo_comprobante === 'factura' || String(venta.numero || '').startsWith('F');
      const fecha = venta.fecha ? new Date(venta.fecha).toLocaleDateString('es-PE') : '';
      const cliente = venta.cliente || {};
      return [
        fecha,
        isFactura ? 'Factura' : 'Boleta',
        venta.numero || '',
        cliente.tipo_documento || (cliente.documento && cliente.documento !== '—' ? (String(cliente.documento).length === 11 ? 'RUC' : 'DNI') : ''),
        cliente.documento && cliente.documento !== '—' ? cliente.documento : '',
        cliente.nombres || 'Cliente general',
        anulada ? '0.00' : Number(venta.subtotal || 0).toFixed(2),
        anulada ? '0.00' : Number(venta.igv || 0).toFixed(2),
        anulada ? '0.00' : Number(venta.total || 0).toFixed(2),
        venta.metodo_pago || '',
        anulada ? 'Anulada' : 'Emitida',
        sunatLabels[venta.sunat_estado] || 'Interno'
      ].map(csvCell).join(',');
    });
    return `\uFEFF${[headers.map(csvCell).join(','), ...rows].join('\r\n')}`;
  }
}

export const ventaService = new VentaService();

// Registro de ventas, cálculo de IGV incluido y emisión electrónica APIsPERU
