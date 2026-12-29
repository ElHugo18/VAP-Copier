import { inventarioService } from '../services/inventario.service.js';
import { clienteService } from '../services/cliente.service.js';
import { ventaService } from '../services/venta.service.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);

export async function renderVentas(container) {
  const [productos, clientes] = await Promise.all([inventarioService.listar(), clienteService.listar()]);
  const cart = [];
  container.innerHTML = `
    <div class="sales-layout">
      <section class="panel catalog-panel">
        <div class="panel-header"><div><h2>Nueva venta</h2><p>Selecciona los productos</p></div></div>
        <div class="toolbar"><label class="search-field"><span>⌕</span><input id="saleSearch" placeholder="Buscar producto"></label></div>
        <div class="product-grid" id="productGrid"></div>
      </section>
      <aside class="panel cart-panel">
        <div class="panel-header"><div><h2>Venta actual</h2><p id="cartCount">0 productos</p></div></div>
        <label class="field-label">Cliente<select id="saleClient"><option value="">Cliente general</option>${clientes.map(c => `<option value="${c.id}">${escapeHtml(c.nombres)}</option>`).join('')}</select></label>
        <div class="cart-items" id="cartItems"><div class="empty-cart"><span>◫</span><p>El carrito está vacío</p></div></div>
        <div class="totals"><div><span>Subtotal</span><strong id="subtotal">S/ 0.00</strong></div><div><span>IGV (18%)</span><strong id="igv">S/ 0.00</strong></div><div class="total-row"><span>Total</span><strong id="total">S/ 0.00</strong></div></div>
        <label class="field-label">Método de pago<select id="paymentMethod"><option>Efectivo</option><option>Tarjeta</option><option>Transferencia</option><option>Yape/Plin</option></select></label>
        <button class="primary-button full-width" id="confirmSale">Confirmar venta</button>
      </aside>
    </div>`;

  drawProducts(productos);
  container.querySelector('#saleSearch').addEventListener('input', event => {
    const query = event.target.value.toLowerCase();
    drawProducts(productos.filter(item => `${item.nombre} ${item.codigo}`.toLowerCase().includes(query)));
  });

  container.querySelector('#confirmSale').addEventListener('click', async () => {
    if (!cart.length) return showToast('Agrega productos al carrito', true);
    const clientId = container.querySelector('#saleClient').value;
    const cliente = clientes.find(item => item.id === clientId) || { nombres: 'Cliente general', documento: '—' };
    try {
      const venta = await ventaService.registrar({ cliente, items: cart, metodoPago: container.querySelector('#paymentMethod').value });
      showToast(`Venta ${venta.numero} registrada`); cart.length = 0; drawCart();
      const nuevos = await inventarioService.listar(); drawProducts(nuevos);
    } catch (error) { showToast(error.message, true); }
  });

  function drawProducts(items) {
    const grid = container.querySelector('#productGrid');
    grid.innerHTML = items.length ? items.map(item => `<article class="product-card">
      <div class="product-icon">${item.categoria === 'Fotocopiadoras' ? '▰' : item.categoria === 'Insumos' ? '◧' : '⌁'}</div>
      <div class="product-info"><span>${escapeHtml(item.categoria)}</span><h3>${escapeHtml(item.nombre)}</h3><p>${item.stock} unidades disponibles</p></div>
      <div class="product-footer"><strong>S/ ${Number(item.precio).toFixed(2)}</strong><button class="icon-button add-cart" data-id="${item.id}" ${item.stock <= 0 ? 'disabled' : ''} aria-label="Agregar">＋</button></div>
    </article>`).join('') : '<div class="empty-state span-grid">No hay productos disponibles</div>';
    grid.querySelectorAll('.add-cart').forEach(button => button.addEventListener('click', () => {
      const product = items.find(item => item.id === button.dataset.id);
      const current = cart.find(item => item.id === product.id);
      if (current) {
        if (current.cantidad < product.stock) current.cantidad++;
        else return showToast('No hay más unidades disponibles', true);
      } else cart.push({ id: product.id, nombre: product.nombre, precio: product.precio, cantidad: 1 });
      drawCart();
    }));
  }

  function drawCart() {
    const holder = container.querySelector('#cartItems');
    container.querySelector('#cartCount').textContent = `${cart.length} ${cart.length === 1 ? 'producto' : 'productos'}`;
    holder.innerHTML = cart.length ? cart.map(item => `<div class="cart-item"><div><strong>${escapeHtml(item.nombre)}</strong><span>S/ ${Number(item.precio).toFixed(2)}</span></div><div class="quantity"><button data-action="minus" data-id="${item.id}">−</button><span>${item.cantidad}</span><button data-action="plus" data-id="${item.id}">＋</button></div></div>`).join('') : '<div class="empty-cart"><span>◫</span><p>El carrito está vacío</p></div>';
    const totals = ventaService.calcular(cart);
    container.querySelector('#subtotal').textContent = `S/ ${totals.subtotal.toFixed(2)}`;
    container.querySelector('#igv').textContent = `S/ ${totals.igv.toFixed(2)}`;
    container.querySelector('#total').textContent = `S/ ${totals.total.toFixed(2)}`;
    holder.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
      const item = cart.find(current => current.id === button.dataset.id);
      if (button.dataset.action === 'plus') item.cantidad++;
      else if (--item.cantidad <= 0) cart.splice(cart.indexOf(item), 1);
      drawCart();
    }));
  }
}

function showToast(message, error = false) {
  const toast = document.createElement('div'); toast.className = `toast ${error ? 'error' : ''}`; toast.textContent = message;
  document.querySelector('#toastContainer').appendChild(toast); setTimeout(() => toast.remove(), 3000);
}
