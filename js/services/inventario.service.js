import { apiService } from './api.service.js';

const STORAGE_KEY = 'vap_copier_inventario';

const seed = [
  { id: '1', codigo: 'FTO-001', nombre: 'Ricoh MP 2555', categoria: 'Fotocopiadoras', stock: 6, minimo: 2, precio: 4500, estado: 'Disponible' },
  { id: '2', codigo: 'INS-101', nombre: 'Tóner negro IM 2500', categoria: 'Insumos', stock: 24, minimo: 8, precio: 320, estado: 'Disponible' },
  { id: '3', codigo: 'REP-205', nombre: 'Rodillo de transferencia', categoria: 'Repuestos', stock: 3, minimo: 5, precio: 180, estado: 'Stock bajo' }
];

export class InventarioService {
  async listar() {
    if (apiService.configured) return apiService.get('inventario', '?select=*&order=nombre.asc');
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return [...seed];
    }
    return JSON.parse(data);
  }

  async guardar(item) {
    const registro = { ...item, id: item.id || crypto.randomUUID(), estado: item.stock <= item.minimo ? 'Stock bajo' : 'Disponible' };
    if (apiService.configured) {
      const result = item.id
        ? await apiService.put('inventario', item.id, registro)
        : await apiService.post('inventario', registro);
      return result?.[0] || registro;
    }
    const items = await this.listar();
    const index = items.findIndex(current => current.id === registro.id);
    if (index >= 0) items[index] = registro;
    else items.push(registro);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return registro;
  }

  async actualizarStock(id, cantidad) {
    const items = await this.listar();
    const item = items.find(current => current.id === id);
    if (!item) throw new Error('Producto no encontrado');
    if (item.stock + cantidad < 0) throw new Error('Stock insuficiente');
    const actualizado = { ...item, stock: item.stock + cantidad, estado: item.stock + cantidad <= item.minimo ? 'Stock bajo' : 'Disponible' };
    return this.guardar(actualizado);
  }

  async eliminar(id) {
    if (apiService.configured) return apiService.delete('inventario', id);
    const items = (await this.listar()).filter(item => item.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }
}

export const inventarioService = new InventarioService();
