import { clienteService } from '../services/cliente.service.js';
import { equipoService } from '../services/equipo.service.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>\'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);

export async function renderEquipos(container) {
  let [equipos, clientes] = await Promise.all([equipoService.listar(), clienteService.listar()]);
  container.innerHTML = `
    <section class="stats-grid">
      <article class="stat-card"><span class="stat-icon teal">▰</span><div><p>Equipos registrados</p><strong id="equipmentCount">0</strong></div></article>
      <article class="stat-card"><span class="stat-icon blue">↔</span><div><p>En alquiler</p><strong id="rentedCount">0</strong></div></article>
      <article class="stat-card"><span class="stat-icon amber">✓</span><div><p>Disponibles</p><strong id="availableCount">0</strong></div></article>
    </section>
    <section class="panel">
      <div class="panel-header"><div><h2>Equipos y alquileres</h2><p>Registra cada máquina y su ubicación actual</p></div><button class="primary-button" id="newEquipment">＋ Registrar equipo</button></div>
      <div class="table-wrap"><table><thead><tr><th>Código</th><th>Equipo</th><th>N° de serie</th><th>Estado</th><th>Cliente</th><th>Servicio / oficina</th><th></th></tr></thead><tbody id="equipmentRows"></tbody></table></div>
    </section>
    <dialog id="equipmentDialog" class="modal"><form id="equipmentForm">
      <div class="modal-header"><div><p class="eyebrow">Registro de activos</p><h2 id="equipmentModalTitle">Registrar equipo</h2></div><button type="button" id="closeEquipment" class="icon-button" aria-label="Cerrar">×</button></div>
      <input type="hidden" name="id"><input type="hidden" name="created_at">
      <div class="form-grid">
        <label>Código de activo<input name="codigo" required placeholder="EQ-001"></label>
        <label>Marca<input name="marca" required placeholder="Ricoh"></label>
        <label>Modelo<input name="modelo" required placeholder="MP 2555"></label>
        <label>Número de serie<input name="numero_serie" placeholder="C298R900123"></label>
      </div>
      <div class="equipment-assignment">
        <h3>Alquiler y ubicación actual</h3>
        <p>Deja el cliente sin seleccionar si el equipo está disponible. Los cambios de cliente u oficina conservan el alquiler anterior en el historial.</p>
        <div class="form-grid">
          <label class="span-2">Cliente<select name="cliente_id"><option value="">Disponible / no alquilado</option>${clientes.map(cliente => `<option value="${escapeHtml(cliente.id)}">${escapeHtml(cliente.nombres)}</option>`).join('')}</select></label>
          <label class="span-2">Servicio u oficina<input name="servicio" placeholder="Ej. Admisión"></label>
          <label>Inicio del alquiler<input name="fecha_inicio" type="date"></label>
        </div>
      </div>
      <div class="modal-actions"><button type="button" id="cancelEquipment" class="secondary-button">Cancelar</button><button type="submit" class="primary-button">Guardar equipo</button></div>
    </form></dialog>`;

  const dialog = container.querySelector('#equipmentDialog');
  const form = container.querySelector('#equipmentForm');
  const today = new Date().toISOString().slice(0, 10);
  drawRows();

  container.querySelector('#newEquipment').addEventListener('click', () => {
    form.reset();
    form.elements.id.value = '';
    form.elements.fecha_inicio.value = today;
    container.querySelector('#equipmentModalTitle').textContent = 'Registrar equipo';
    dialog.showModal();
  });
  container.querySelector('#closeEquipment').addEventListener('click', () => dialog.close());
  container.querySelector('#cancelEquipment').addEventListener('click', () => dialog.close());

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const { cliente_id: clienteId, servicio, fecha_inicio: fechaInicio, ...equipo } = data;
    try {
      const saved = await equipoService.guardar(equipo);
      if (clienteId) await equipoService.asignar({ equipoId: saved.id, clienteId, servicio, fechaInicio });
      else await equipoService.devolver(saved.id);
      dialog.close();
      equipos = await equipoService.listar();
      drawRows();
      showToast('Equipo guardado correctamente');
    } catch (error) {
      showToast(error.message || 'No se pudo guardar el equipo', true);
    }
  });

  function drawRows() {
    const rented = equipos.filter(equipo => equipo.alquiler_actual);
    container.querySelector('#equipmentCount').textContent = equipos.length;
    container.querySelector('#rentedCount').textContent = rented.length;
    container.querySelector('#availableCount').textContent = equipos.length - rented.length;
    container.querySelector('#equipmentRows').innerHTML = equipos.length ? equipos.map(equipo => {
      const assignment = equipo.alquiler_actual;
      const clientName = clientes.find(cliente => cliente.id === assignment?.cliente_id)?.nombres || '—';
      return `<tr>
        <td><strong>${escapeHtml(equipo.codigo)}</strong></td><td>${escapeHtml(equipo.marca)} ${escapeHtml(equipo.modelo)}</td>
        <td>${escapeHtml(equipo.numero_serie || '—')}</td><td><span class="badge ${assignment ? 'warning' : 'success'}">${assignment ? 'Alquilado' : 'Disponible'}</span></td>
        <td>${escapeHtml(clientName)}</td><td>${escapeHtml(assignment?.servicio || '—')}</td>
        <td><button class="row-action edit-equipment" data-id="${escapeHtml(equipo.id)}" aria-label="Editar equipo">•••</button></td></tr>`;
    }).join('') : '<tr><td colspan="7"><div class="empty-state">Aún no hay equipos registrados</div></td></tr>';
    container.querySelectorAll('.edit-equipment').forEach(button => button.addEventListener('click', () => editEquipment(button.dataset.id)));
  }

  function editEquipment(id) {
    const equipo = equipos.find(item => item.id === id);
    if (!equipo) return;
    for (const [key, value] of Object.entries(equipo)) if (form.elements[key]) form.elements[key].value = value ?? '';
    const assignment = equipo.alquiler_actual;
    form.elements.cliente_id.value = assignment?.cliente_id || '';
    form.elements.servicio.value = assignment?.servicio || '';
    form.elements.fecha_inicio.value = assignment?.fecha_inicio || today;
    container.querySelector('#equipmentModalTitle').textContent = 'Editar equipo y alquiler';
    dialog.showModal();
  }
}

function showToast(message, error = false) {
  const toast = document.createElement('div'); toast.className = `toast ${error ? 'error' : ''}`; toast.textContent = message;
  document.querySelector('#toastContainer').appendChild(toast); setTimeout(() => toast.remove(), 3000);
}
