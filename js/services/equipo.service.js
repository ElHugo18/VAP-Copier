import { apiService } from './api.service.js';

const EQUIPOS_KEY = 'vap_copier_equipos';
const ALQUILERES_KEY = 'vap_copier_alquileres_equipos';

export class EquipoService {
  async listar() {
    if (apiService.configured) {
      const [equipos, alquileres] = await Promise.all([
        apiService.get('equipos', '?select=*&order=marca.asc,modelo.asc'),
        apiService.get('alquileres_equipos', '?select=*&order=fecha_inicio.desc')
      ]);
      return equipos.map(equipo => ({
        ...equipo,
        alquiler_actual: alquileres.find(alquiler => alquiler.equipo_id === equipo.id && alquiler.estado === 'activo') || null
      }));
    }
    const equipos = JSON.parse(localStorage.getItem(EQUIPOS_KEY) || '[]');
    const alquileres = JSON.parse(localStorage.getItem(ALQUILERES_KEY) || '[]');
    return equipos.map(equipo => ({
      ...equipo,
      alquiler_actual: alquileres.find(alquiler => alquiler.equipo_id === equipo.id && alquiler.estado === 'activo') || null
    }));
  }

  async guardar(equipo) {
    const registro = {
      id: equipo.id || crypto.randomUUID(),
      codigo: String(equipo.codigo || '').trim(),
      marca: String(equipo.marca || '').trim(),
      modelo: String(equipo.modelo || '').trim(),
      numero_serie: String(equipo.numero_serie || '').trim() || null,
      created_at: equipo.created_at || new Date().toISOString()
    };
    if (apiService.configured) {
      const result = equipo.id
        ? await apiService.put('equipos', equipo.id, registro)
        : await apiService.post('equipos', registro);
      return result?.[0] || { ...registro, id: equipo.id };
    }

    const equipos = JSON.parse(localStorage.getItem(EQUIPOS_KEY) || '[]');
    registro.id ||= crypto.randomUUID();
    const index = equipos.findIndex(item => item.id === registro.id);
    if (index >= 0) equipos[index] = { ...equipos[index], ...registro };
    else equipos.push(registro);
    localStorage.setItem(EQUIPOS_KEY, JSON.stringify(equipos));
    return registro;
  }

  async asignar({ equipoId, clienteId, servicio, fechaInicio }) {
    if (!equipoId || !clienteId || !String(servicio || '').trim()) {
      throw new Error('Seleccione un cliente e indique el servicio u oficina.');
    }
    const alquileres = await this.listarAlquileres();
    const actual = alquileres.find(item => item.equipo_id === equipoId && item.estado === 'activo');
    const fecha = fechaInicio || new Date().toISOString().slice(0, 10);
    if (actual && actual.cliente_id === clienteId && actual.servicio === String(servicio).trim()) return actual;

    if (actual) await this.cerrarAlquiler(actual.id);
    const registro = {
      id: crypto.randomUUID(),
      equipo_id: equipoId,
      cliente_id: clienteId,
      servicio: String(servicio).trim(),
      fecha_inicio: fecha,
      fecha_fin: null,
      estado: 'activo'
    };

    if (apiService.configured) {
      const result = await apiService.post('alquileres_equipos', registro);
      return result?.[0] || registro;
    }
    const items = JSON.parse(localStorage.getItem(ALQUILERES_KEY) || '[]');
    items.unshift(registro);
    localStorage.setItem(ALQUILERES_KEY, JSON.stringify(items));
    return registro;
  }

  async devolver(equipoId) {
    const alquileres = await this.listarAlquileres();
    const actual = alquileres.find(item => item.equipo_id === equipoId && item.estado === 'activo');
    if (actual) await this.cerrarAlquiler(actual.id);
  }

  async listarAlquileres() {
    if (apiService.configured) return apiService.get('alquileres_equipos', '?select=*&order=fecha_inicio.desc');
    return JSON.parse(localStorage.getItem(ALQUILERES_KEY) || '[]');
  }

  async cerrarAlquiler(id) {
    const cambios = { estado: 'finalizado', fecha_fin: new Date().toISOString().slice(0, 10) };
    if (apiService.configured) return apiService.put('alquileres_equipos', id, cambios);
    const alquileres = JSON.parse(localStorage.getItem(ALQUILERES_KEY) || '[]');
    const item = alquileres.find(alquiler => alquiler.id === id);
    if (item) Object.assign(item, cambios);
    localStorage.setItem(ALQUILERES_KEY, JSON.stringify(alquileres));
  }
}

export const equipoService = new EquipoService();
