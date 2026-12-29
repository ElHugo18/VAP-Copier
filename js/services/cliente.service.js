import { apiService } from './api.service.js';

const STORAGE_KEY = 'vap_copier_clientes';

export class ClienteService {
  async listar() {
    if (apiService.configured) return apiService.get('clientes', '?select=*&order=nombres.asc');
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  }

  async buscar(texto) {
    const term = texto.trim().toLowerCase();
    if (!term) return this.listar();
    return (await this.listar()).filter(cliente =>
      [cliente.nombres, cliente.documento, cliente.telefono].some(value => String(value || '').toLowerCase().includes(term))
    );
  }

  async guardar(cliente) {
    const registro = { ...cliente, id: cliente.id || crypto.randomUUID() };
    if (apiService.configured) {
      const result = cliente.id
        ? await apiService.put('clientes', cliente.id, registro)
        : await apiService.post('clientes', registro);
      return result?.[0] || registro;
    }
    const items = await this.listar();
    const index = items.findIndex(current => current.id === registro.id);
    if (index >= 0) items[index] = registro;
    else items.push(registro);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return registro;
  }

  async eliminar(id) {
    if (apiService.configured) return apiService.delete('clientes', id);
    const items = (await this.listar()).filter(cliente => cliente.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }
}

export const clienteService = new ClienteService();

// CRUD de clientes
