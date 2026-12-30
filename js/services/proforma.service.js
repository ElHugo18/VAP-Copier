import { apiService } from './api.service.js';

const STORAGE_KEY = 'vap_copier_proformas';

export class ProformaService {
  calcular(items) {
    const subtotal = items.reduce((sum, item) => sum + Number(item.cantidad || 0) * Number(item.precio_unitario || 0), 0);
    return { subtotal: Number(subtotal.toFixed(2)), igv_rate: 0, igv: 0, total: Number(subtotal.toFixed(2)) };
  }

  async listar() {
    if (apiService.configured) return apiService.get('proformas', '?select=*&order=created_at.desc');
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  }

  async guardar(proforma) {
    const items = (proforma.items || []).map((item, index) => ({
      ...item,
      orden: index + 1,
      cantidad: Number(item.cantidad),
      precio_unitario: Number(item.precio_unitario),
      importe: Number((Number(item.cantidad) * Number(item.precio_unitario)).toFixed(2))
    }));
    if (!items.length) throw new Error('Agrega al menos un concepto a la proforma.');
    if (items.some(item => !item.descripcion || !Number.isFinite(item.cantidad) || item.cantidad <= 0 || !Number.isFinite(item.precio_unitario) || item.precio_unitario < 0)) {
      throw new Error('Revisa las cantidades y precios de los conceptos.');
    }
    const totales = this.calcular(items);
    const registro = {
      ...proforma,
      id: proforma.id || crypto.randomUUID(),
      tipo: proforma.tipo === 'servicios' ? 'servicios' : 'bienes',
      cliente_nombre: proforma.cliente_nombre || 'Cliente general',
      numero: String(proforma.numero || '').trim().toUpperCase(),
      fecha_emision: proforma.fecha_emision || new Date().toISOString().slice(0, 10),
      fecha_vencimiento: proforma.fecha_vencimiento || null,
      validez_dias: proforma.validez_dias === '' || proforma.validez_dias === null || proforma.validez_dias === undefined
        ? null
        : Number(proforma.validez_dias),
      items,
      ...totales,
      estado: proforma.estado || 'emitida',
      updated_at: new Date().toISOString()
    };
    if (!registro.numero) throw new Error('Ingresa el número de proforma.');

    if (apiService.configured) {
      const result = proforma.id
        ? await apiService.put('proformas', proforma.id, registro)
        : await apiService.post('proformas', registro);
      return result?.[0] || registro;
    }

    const proformas = await this.listar();
    const duplicate = proformas.find(item => item.numero.toLowerCase() === registro.numero.toLowerCase() && item.id !== registro.id);
    if (duplicate) throw new Error('Ya existe una proforma con ese número.');
    const index = proformas.findIndex(item => item.id === registro.id);
    if (index >= 0) proformas[index] = registro;
    else proformas.unshift(registro);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(proformas));
    return registro;
  }

  async eliminar(id) {
    if (apiService.configured) return apiService.delete('proformas', id);
    const proformas = (await this.listar()).filter(item => item.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(proformas));
  }
}

export const proformaService = new ProformaService();
