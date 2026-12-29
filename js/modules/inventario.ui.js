// Módulo de interfaz de inventario
import { inventarioService } from '../services/inventario.service.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);

export async function renderInventario(container) {
  const items = await inventarioService.listar();
  const total = items.reduce((sum, item) => sum + Number(item.stock), 0);
  const valor = items.reduce((sum, item) => sum + Number(item.stock) * Number(item.precio), 0);
  const bajos = items.filter(item => item.stock <= item.minimo).length;

  container.innerHTML = `
    <section class="stats-grid">
      <article class="stat-card"><span class="stat-icon teal">▦</span><div><p>Productos registrados</p><strong>${items.length}</strong></div></article>
      <article class="stat-card"><span class="stat-icon blue">↔</span><div><p>Unidades disponibles</p><strong>${total}</strong></div></article>
      <article class="stat-card"><span class="stat-icon amber">△</span><div><p>Stock bajo</p><strong>${bajos}</strong></div></article>
      <article class="stat-card"><span class="stat-icon violet">S/</span><div><p>Valor estimado</p><strong>S/ ${valor.toLocaleString('es-PE', { minimumFractionDigits: 2 })}</strong></div></article>
    </section>

    <section class="panel">
      <div class="panel-header">
        <div><h2>Productos</h2><p>Fotocopiadoras, insumos y repuestos</p></div>
        <button class="primary-button" id="newItem">＋ Nuevo producto</button>
      </div>
      <div class="toolbar">
        <label class="search-field"><span>⌕</span><input id="inventorySearch" placeholder="Buscar por nombre o código"></label>
        <select id="categoryFilter" class="select-field"><option value="">Todas las categorías</option><option>Fotocopiadoras</option><option>Insumos</option><option>Repuestos</option></select>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Código</th><th>Producto</th><th>Categoría</th><th>Stock</th><th>Precio</th><th>Estado</th><th></th></tr></thead>
        <tbody id="inventoryRows">${renderRows(items)}</tbody>
      </table></div>
    </section>

    <dialog id="itemDialog" class="modal">
      <form method="dialog" id="itemForm">
        <div class="modal-header"><div><p class="eyebrow">Inventario</p><h2 id="itemModalTitle">Nuevo producto</h2></div><button type="button" id="closeItemDialog" class="icon-button" aria-label="Cerrar">×</button></div>
        <input type="hidden" name="id">
        <div class="form-grid">
          <label>Código<input name="codigo" required placeholder="FTO-001"></label>
          <label>Producto<input name="nombre" required placeholder="Nombre del equipo o insumo"></label>
          <label>Categoría<select name="categoria" required><option>Fotocopiadoras</option><option>Insumos</option><option>Repuestos</option></select></label>
          <label>Precio (S/)<input name="precio" type="number" min="0" step="0.01" required></label>
          <label>Stock<input name="stock" type="number" min="0" required></label>
          <label>Stock mínimo<input name="minimo" type="number" min="0" required></label>
        </div>
        <div class="modal-actions"><button type="button" id="cancelItem" class="secondary-button">Cancelar</button><button type="submit" id="saveItem" class="primary-button">Guardar producto</button></div>
      </form>
    </dialog>`;

  const dialog = container.querySelector('#itemDialog');
  const form = container.querySelector('#itemForm');

  container.querySelector('#newItem').addEventListener('click', () => {
    form.reset();
    form.elements.id.value = '';
    container.querySelector('#itemModalTitle').textContent = 'Nuevo producto';
    dialog.showModal();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    data.precio = Number(data.precio); data.stock = Number(data.stock); data.minimo = Number(data.minimo);
    await inventarioService.guardar(data);
    dialog.close();
    showToast('Producto guardado correctamente');
    renderInventario(container);
  });

  container.querySelector('#inventorySearch').addEventListener('input', filterInventory);
  container.querySelector('#categoryFilter').addEventListener('change', filterInventory);

  function filterInventory() {
    const query = container.querySelector('#inventorySearch').value.toLowerCase();
    const category = container.querySelector('#categoryFilter').value;
    const filtered = items.filter(item => (!category || item.categoria === category) && (`${item.nombre} ${item.codigo}`.toLowerCase().includes(query)));
    container.querySelector('#inventoryRows').innerHTML = renderRows(filtered);
    bindRowActions(container, items);
  }
  bindRowActions(container, items);

  container.querySelector('#cancelItem').addEventListener('click', () => dialog.close());
  container.querySelector('#closeItemDialog').addEventListener('click', () => dialog.close());
}

function renderRows(items) {
  if (!items.length) return '<tr><td colspan="7"><div class="empty-state">No se encontraron productos</div></td></tr>';
  return items.map(item => `<tr>
    <td><strong>${escapeHtml(item.codigo)}</strong></td><td>${escapeHtml(item.nombre)}</td><td>${escapeHtml(item.categoria)}</td>
    <td>${item.stock}</td><td>S/ ${Number(item.precio).toFixed(2)}</td>
    <td><span class="badge ${item.stock <= item.minimo ? 'warning' : 'success'}">${escapeHtml(item.estado)}</span></td>
    <td><button class="row-action edit-item" data-id="${item.id}" aria-label="Editar">•••</button></td>
  </tr>`).join('');
}

function bindRowActions(container, items) {
  container.querySelectorAll('.edit-item').forEach(button => button.addEventListener('click', () => {
    const item = items.find(current => current.id === button.dataset.id);
    if (!item) return;
    const form = container.querySelector('#itemForm');
    for (const [key, value] of Object.entries(item)) if (form.elements[key]) form.elements[key].value = value;
    container.querySelector('#itemModalTitle').textContent = 'Editar producto';
    container.querySelector('#itemDialog').showModal();
  }));
}

function showToast(message) {
  const toast = document.createElement('div'); toast.className = 'toast'; toast.textContent = message;
  document.querySelector('#toastContainer').appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}
