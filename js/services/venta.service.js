import { ENV } from '../config/env.js';
import { apiService } from './api.service.js';
import { inventarioService } from './inventario.service.js';

const STORAGE_KEY = 'vap_copier_ventas';

export class VentaService {
  calcular(items) {
    const subtotal = items.reduce((total, item) => total + Number(item.precio) * Number(item.cantidad), 0);
    const igv = subtotal * ENV.IGV_RATE;
    return { subtotal: Number(subtotal.toFixed(2)), igv: Number(igv.toFixed(2)), total: Number((subtotal + igv).toFixed(2)) };
  }

  async listar() {
    if (apiService.configured) return apiService.get('ventas', '?select=*');
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  }

  async registrar({ cliente, items, metodoPago }) {
    if (!items.length) throw new Error('Agregue al menos un producto');
    const resumen = this.calcular(items);
    const venta = {
      id: crypto.randomUUID(),
      numero: `VAP-${Date.now().toString().slice(-8)}`,
      fecha: new Date().toISOString(),
      cliente,
      items,
      metodo_pago: metodoPago,
      ...resumen
    };

    if (apiService.configured) {
      const result = await apiService.rpc('registrar_venta', {
        p_cliente: cliente,
        p_items: items.map(item => ({ id: item.id, cantidad: Number(item.cantidad) })),
        p_metodo_pago: metodoPago
      });
      return result?.[0] || venta;
    } else {
      const ventas = await this.listar();
      ventas.unshift(venta);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(ventas));
    }

    for (const item of items) await inventarioService.actualizarStock(item.id, -item.cantidad);
    return venta;
  }
}

export const ventaService = new VentaService();

// Registro de ventas y cálculo de IGV
