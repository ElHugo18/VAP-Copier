// Módulo de interfaz de clientes
import { clienteService } from '../services/cliente.service.js';
import { documentoService } from '../services/documento.service.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);

export async function renderClientes(container) {
  let clientes = await clienteService.listar();
  container.innerHTML = `
    <section class="panel">
      <div class="panel-header"><div><h2>Clientes</h2><p>Registro de personas y empresas</p></div><button class="primary-button" id="newClient">＋ Nuevo cliente</button></div>
      <div class="toolbar"><label class="search-field"><span>⌕</span><input id="clientSearch" placeholder="Buscar por nombre, documento o teléfono"></label></div>
      <div class="table-wrap"><table><thead><tr><th>Cliente</th><th>Documento</th><th>Teléfono</th><th>Dirección</th><th>Estado</th><th></th></tr></thead><tbody id="clientRows"></tbody></table></div>
    </section>

    <dialog id="clientDialog" class="modal"><form method="dialog" id="clientForm">
      <div class="modal-header"><div><p class="eyebrow">Registro</p><h2 id="clientModalTitle">Nuevo cliente</h2></div><button type="button" id="closeClientDialog" class="icon-button" aria-label="Cerrar">×</button></div>
      <div class="document-check">
        <select id="documentType"><option value="dni">DNI / RENIEC</option><option value="ruc">RUC / SUNAT</option></select>
        <input id="documentNumber" inputmode="numeric" maxlength="11" placeholder="Número de documento">
        <button type="button" id="consultDocument" class="secondary-button">Consultar</button>
      </div>
      <input type="hidden" name="id"><input type="hidden" name="tipo_documento">
      <div class="form-grid">
        <label class="span-2">Nombre / Razón social<input name="nombres" required></label>
        <label>Documento<input name="documento" required></label>
        <label>Teléfono<input name="telefono" inputmode="tel"></label>
        <label class="span-2">Dirección<input name="direccion"></label>
      </div>
      <div class="modal-actions"><button type="button" id="cancelClient" class="secondary-button">Cancelar</button><button type="submit" class="primary-button">Guardar cliente</button></div>
    </form></dialog>`;

  const dialog = container.querySelector('#clientDialog');
  const form = container.querySelector('#clientForm');
  container.querySelector('#cancelClient').addEventListener('click', () => dialog.close());
  container.querySelector('#closeClientDialog').addEventListener('click', () => dialog.close());
  drawRows();

  container.querySelector('#newClient').addEventListener('click', () => { form.reset(); form.elements.id.value = ''; dialog.showModal(); });
  container.querySelector('#clientSearch').addEventListener('input', async event => {
    clientes = await clienteService.buscar(event.target.value); drawRows();
  });

  container.querySelector('#consultDocument').addEventListener('click', async () => {
    const tipo = container.querySelector('#documentType').value;
    const numero = container.querySelector('#documentNumber').value;
    const button = container.querySelector('#consultDocument');
    button.disabled = true; button.textContent = 'Consultando...';
    try {
      const data = await documentoService.consultar(tipo, numero);
      form.elements.tipo_documento.value = tipo.toUpperCase();
      form.elements.documento.value = data.numero;
      form.elements.nombres.value = tipo === 'dni' ? `${data.nombres || ''} ${data.apellidos || ''}`.trim() : data.razon_social || '';
      if (form.elements.direccion && data.direccion) form.elements.direccion.value = data.direccion;
      showToast('Documento encontrado');
    } catch (error) { showToast(error.message, true); }
    finally { button.disabled = false; button.textContent = 'Consultar'; }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    await clienteService.guardar(data);
    dialog.close(); clientes = await clienteService.listar(); drawRows(); showToast('Cliente guardado correctamente');
  });

  function drawRows() {
    container.querySelector('#clientRows').innerHTML = clientes.length ? clientes.map(cliente => `<tr>
      <td><div class="person-cell"><span class="person-avatar">${escapeHtml((cliente.nombres || 'C').charAt(0).toUpperCase())}</span><strong>${escapeHtml(cliente.nombres || 'Sin nombre')}</strong></div></td>
      <td><span>${escapeHtml(cliente.tipo_documento || 'DOCUMENTO')}</span><br><strong>${escapeHtml(cliente.documento)}</strong></td>
      <td>${escapeHtml(cliente.telefono || '—')}</td><td>${escapeHtml(cliente.direccion || '—')}</td>
      <td><span class="badge success">Activo</span></td><td><button class="row-action edit-client" data-id="${cliente.id}">•••</button></td>
    </tr>`).join('') : '<tr><td colspan="6"><div class="empty-state">Aún no hay clientes registrados</div></td></tr>';
    container.querySelectorAll('.edit-client').forEach(button => button.addEventListener('click', () => {
      const cliente = clientes.find(item => item.id === button.dataset.id);
      for (const [key, value] of Object.entries(cliente)) if (form.elements[key]) form.elements[key].value = value;
      container.querySelector('#clientModalTitle').textContent = 'Editar cliente'; dialog.showModal();
    }));
  }
}

function showToast(message, error = false) {
  const toast = document.createElement('div'); toast.className = `toast ${error ? 'error' : ''}`; toast.textContent = message;
  document.querySelector('#toastContainer').appendChild(toast); setTimeout(() => toast.remove(), 3000);
}
