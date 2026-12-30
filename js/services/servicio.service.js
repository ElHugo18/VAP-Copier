import { apiService } from './api.service.js';

const STORAGE_KEY = 'vap_copier_servicios';

export class ServicioService {
  async listar({ incluirInactivos = true } = {}) {
    if (apiService.configured) {
      const filter = incluirInactivos ? '' : '&activo=eq.true';
      return apiService.get('servicios', `?select=*&order=nombre.asc${filter}`);
    }
    const items = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return incluirInactivos ? items : items.filter(item => item.activo !== false);
  }

  async guardar(servicio) {
    const registro = {
      ...servicio,
      id: servicio.id || crypto.randomUUID(),
      codigo: String(servicio.codigo || '').trim().toUpperCase(),
      nombre: String(servicio.nombre || '').trim(),
      descripcion: String(servicio.descripcion || '').trim(),
      unidad: String(servicio.unidad || 'Servicio').trim(),
      precio: Number(servicio.precio || 0),
      activo: servicio.activo !== false,
      updated_at: new Date().toISOString()
    };
    if (!registro.codigo || !registro.nombre) throw new Error('Código y nombre del servicio son obligatorios.');
    if (registro.precio < 0 || !Number.isFinite(registro.precio)) throw new Error('Ingrese un precio válido.');

    if (apiService.configured) {
      const result = servicio.id
        ? await apiService.put('servicios', servicio.id, registro)
        : await apiService.post('servicios', registro);
      return result?.[0] || registro;
    }

    const items = await this.listar();
    const duplicate = items.find(item => item.codigo.toLowerCase() === registro.codigo.toLowerCase() && item.id !== registro.id);
    if (duplicate) throw new Error('Ya existe un servicio con ese código.');
    const index = items.findIndex(item => item.id === registro.id);
    if (index >= 0) items[index] = registro;
    else items.push(registro);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return registro;
  }

  async eliminar(id) {
    if (apiService.configured) return apiService.delete('servicios', id);
    const items = (await this.listar()).filter(item => item.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }
}

export const servicioService = new ServicioService();
