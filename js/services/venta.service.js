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

  async registrar({ cliente, items, metodoPago }) {
    if (!items.length) throw new Error('Agregue al menos un producto');
    const resumen = this.calcular(items);

    if (apiService.configured) {
      const result = await apiService.rpc('registrar_venta', {
        p_cliente: cliente,
        p_items: items.map(item => ({ id: item.id, cantidad: Number(item.cantidad) })),
        p_metodo_pago: metodoPago
      });
      return result?.[0];
    }

    const ventas = await this.listar();
    const maxSeq = ventas.reduce((max, item) => {
      const match = String(item.numero || '').match(/^B001-(\d+)$/);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
    const venta = {
      id: crypto.randomUUID(),
      numero: `B001-${String(maxSeq + 1).padStart(6, '0')}`,
      fecha: new Date().toISOString(),
      cliente,
      items,
      metodo_pago: metodoPago,
      estado: 'emitida',
      ...resumen
    };
    ventas.unshift(venta);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ventas));

    for (const item of items) await inventarioService.actualizarStock(item.id, -item.cantidad);
    return venta;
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
      'Estado'
    ];
    const rows = ventas.map(venta => {
      const anulada = venta.estado === 'anulada';
      const fecha = venta.fecha ? new Date(venta.fecha).toLocaleDateString('es-PE') : '';
      const cliente = venta.cliente || {};
      return [
        fecha,
        'Boleta',
        venta.numero || '',
        cliente.tipo_documento || (cliente.documento && cliente.documento !== '—' ? (String(cliente.documento).length === 11 ? 'RUC' : 'DNI') : ''),
        cliente.documento && cliente.documento !== '—' ? cliente.documento : '',
        cliente.nombres || 'Cliente general',
        anulada ? '0.00' : Number(venta.subtotal || 0).toFixed(2),
        anulada ? '0.00' : Number(venta.igv || 0).toFixed(2),
        anulada ? '0.00' : Number(venta.total || 0).toFixed(2),
        venta.metodo_pago || '',
        anulada ? 'Anulada' : 'Emitida'
      ].map(csvCell).join(',');
    });
    return `\uFEFF${[headers.map(csvCell).join(','), ...rows].join('\r\n')}`;
  }
}

export const ventaService = new VentaService();

// Registro de ventas y cálculo de IGV
