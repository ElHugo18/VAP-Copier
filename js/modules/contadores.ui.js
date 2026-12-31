import { contadorService, MESES } from '../services/contador.service.js';
import { clienteService } from '../services/cliente.service.js';
import { equipoService } from '../services/equipo.service.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
const normalizeText = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const SANTA_ROSA_OPTION = '__hospital-santa-rosa__';

export async function renderContadores(container) {
  let [informes, clientes, equipos] = await Promise.all([contadorService.listar(), clienteService.listar(), equipoService.listar()]);
  const santaRosa = clientes.find(cliente => normalizeText(cliente.nombres).includes('hospital santa rosa'));
  const santaRosaId = santaRosa?.id || SANTA_ROSA_OPTION;

  container.innerHTML = `
    <section class="stats-grid">
      <article class="stat-card"><span class="stat-icon teal">#</span><div><p>Informes registrados</p><strong id="counterReports">${informes.length}</strong></div></article>
      <article class="stat-card"><span class="stat-icon blue">↔</span><div><p>Impresiones totales</p><strong id="counterCopies">0</strong></div></article>
      <article class="stat-card"><span class="stat-icon amber">S/</span><div><p>Tarifa por impresión</p><strong>S/ 0.05</strong></div></article>
      <article class="stat-card"><span class="stat-icon violet">S/</span><div><p>Importe generado</p><strong id="counterAmount">S/ 0.00</strong></div></article>
    </section>

    <section class="panel">
      <div class="panel-header"><div><h2>Contadores mensuales</h2><p>Alquiler de fotocopiadoras por consumo</p></div><button class="primary-button" id="newCounter">＋ Nuevo informe</button></div>
      <div class="toolbar">
        <label class="search-field"><span>⌕</span><input id="counterSearch" placeholder="Buscar por cliente, área, equipo, serie o N°"></label>
        <select id="counterYearFilter" class="select-field" aria-label="Filtrar por año"><option value="">Todos los años</option></select>
        <select id="counterMonthFilter" class="select-field" aria-label="Filtrar por mes"><option value="">Todos los meses</option>${MESES.map(mes => `<option value="${mes}">${mes}</option>`).join('')}</select>
      </div>
      <div class="table-wrap"><table><thead><tr><th>Hospital / Cliente</th><th>Área</th><th>Equipo</th><th>Año</th><th>Consumo</th><th>Importe</th><th></th></tr></thead><tbody id="counterRows"></tbody></table></div>
    </section>

    <dialog id="counterDialog" class="counter-dialog">
      <form id="counterForm">
        <div class="modal-header"><div><p class="eyebrow">Informe mensual</p><h2 id="counterModalTitle">Nuevo contador</h2></div><button type="button" id="closeCounter" class="icon-button">×</button></div>
        <input type="hidden" name="id">
        <div class="counter-document">
          <div class="document-header">
            <img class="header-logo header-konica" src="doc-assets/image1.jpeg" alt="Konica Minolta">
            <img class="header-logo header-copy" src="doc-assets/image2.jpeg" alt="VAP Copier E.I.R.L.">
            <div class="header-brands">
              <img src="doc-assets/image3.jpeg" alt="Ricoh">
              <img src="doc-assets/image4.png" alt="Kyocera">
            </div>
          </div>

          <div class="document-services">VENTA Y ALQUILER DE COPIADORAS MULTIFUNCIONALES, VENTA DE EQUIPOS PARA OFICINA, VENTA DE REPUESTOS,<br>INSUMOS, SERVICIO TÉCNICO, SERVICIO DE FOTOCOPIAS E IMPRESIONES EN BLANCO Y NEGRO Y A TODO COLOR</div>

          <div class="document-code"><strong id="documentCode">INFORME VAP COPIER E.I.R.L.</strong> <input class="document-number-input" name="numeroInforme" value="001-2026" aria-label="Número de informe"></div>

          <label class="counter-client-picker">Cliente del informe
            <select name="cliente_id" required>
              <option value="">Seleccione un cliente</option>
              ${!santaRosa ? `<option value="${SANTA_ROSA_OPTION}">HOSPITAL SANTA ROSA</option>` : ''}
              ${clientes.map(cliente => `<option value="${escapeHtml(cliente.id)}">${escapeHtml(cliente.nombres)}</option>`).join('')}
            </select>
            <small>Si el cliente ya tiene informes, se usarán como base los datos de su informe más reciente.</small>
          </label>

          <div class="document-letter-fields">
            <div><label>PARA</label><strong>:</strong><input name="para" value="JEFE DE LA UNIDAD DE LOGISTICA DEL HOSPITAL SANTA ROSA."></div>
            <div><label>DE</label><strong>:</strong><input name="de" value="GISELA ALVAREZ REAÑO. GERENTE DE VAP COPIER E.I.R.L."></div>
            <div class="asunto-row"><label>ASUNTO</label><strong>:</strong><input name="asuntoPrimera" value="CONTADOR MENSUAL DE IMPRESIONES CONSUMIDAS EN EL MES DE ABRIL"><input name="asuntoSegunda" value="EN LA OFICINA DE ADMISION."></div>
            <div><label>FECHA</label><strong>:</strong><input name="fechaTexto" value="Puerto Maldonado, 05 de mayo del 2026."></div>
          </div>

          <div class="document-separator"><span></span></div>

          <p class="document-letter" id="documentLetter">Es grato dirigirme a Ud. Para hacerle llegar el Contador de la impresora multifuncional en alquiler en la oficina de <strong id="letterArea">ADMISION</strong> del HSR. Para que se realice el trámite de pago teniendo un consumo total de <strong id="letterCopies">0 impresiones</strong>.</p>

          <div class="document-machine">
            <h3 id="documentMachineTitle">CONTADOR MENSUAL MULTIFUNCIONAL OFICINA DE ADMISION</h3>
            <div class="machine-fields">
              <input type="hidden" name="fechaInforme" value="">
              <input type="hidden" name="anio" value="2026">
              <input type="hidden" name="tarifa" value="0.05">
              <input type="hidden" name="alquiler_equipo_id" value="">
              <label class="equipment-report-picker">Equipo alquilado:<select name="equipo_id"><option value="">Seleccionar equipo (opcional)</option></select></label>
              <label class="machine-area-field">Área:<input name="area" value="ADMISION" required></label>
              <label>Marca:<input name="marca" value="Ricoh"></label>
              <label>Modelo:<input name="modelo" value="MP 2555"></label>
              <label>N° de serie:<input name="numeroSerie" placeholder="C298R900123"></label>
              <label>MES:<select name="mesPrincipal" aria-label="Mes principal">${MESES.map(mes => `<option value="${mes}">${mes}</option>`).join('')}</select><span id="monthPrintValue" class="month-print-value" aria-hidden="true"></span></label>
            </div>
          </div>

          <div class="counter-table-wrap"><table class="counter-table">
            <thead><tr><th></th><th>CONTADOR INICIAL</th><th>CONTADOR FINAL</th><th>IMPRESIONES CONSUMIDAS</th></tr></thead>
            <tbody id="counterMonths"></tbody>
            <tfoot><tr><td><strong>TOTAL CONSUMIDO</strong></td><td></td><td></td><td><strong id="monthlyGrandTotal">0</strong></td></tr></tfoot>
          </table></div>

          <p class="document-closing"><strong>Es todo cuanto informo a Ud. para su conocimiento y fines.</strong></p>
          <div class="document-signature"><strong>Atentamente,</strong><img class="counter-signature-image" src="doc-assets/firma.jpeg" alt="Firma Gisela Alvarez Reaño"></div>

          <div class="document-footer">
            <div>
              <label>DE :<span>VAP COPIER E.I.R.L.</span></label>
              <label>RUC:<span>20614538768</span></label>
              <label>CCI:<span>011-263-000200462867-19</span></label>
            </div>
            <div>
              <label>Dirección:<span>PJ. LOS CIPRESES MZ. G LT. 20 LOS CASTAÑOS.</span></label>
              <label>Celular:<span>974786081</span></label>
              <label>Email:<span class="footer-email">vitochi1@hotmail.com</span></label>
            </div>
          </div>
        </div>
        <div class="modal-actions"><button type="button" id="deleteCounter" class="danger-button" hidden>Eliminar informe</button><div class="modal-actions-right"><button type="button" id="cancelCounter" class="secondary-button">Cancelar</button><button type="button" id="printCounter" class="secondary-button">Imprimir / PDF</button><button type="submit" class="primary-button">Guardar informe</button></div></div>
      </form>
    </dialog>`;

  updateYearFilterOptions(); updateSummary(); drawRows();
  const dialog = container.querySelector('#counterDialog');
  const form = container.querySelector('#counterForm');
  const monthSelect = form.elements.mesPrincipal;
  const deleteButton = container.querySelector('#deleteCounter');

  const today = new Date();

  container.querySelector('#newCounter').addEventListener('click', () => {
    form.reset();
    form.elements.id.value = '';
    form.elements.cliente_id.value = santaRosaId;
    deleteButton.hidden = true;
    form.elements.fechaInforme.value = today.toISOString().slice(0, 10); form.elements.anio.value = today.getFullYear();
    form.elements.mesPrincipal.value = MESES[today.getMonth()] || 'ABRIL';
    applyClientDefaults({ usePreviousReport: false });
    updateDocumentText();
    renderMonthRows(contadorService.crearMeses());
    container.querySelector('#counterModalTitle').textContent = 'Nuevo contador';
    dialog.showModal();
  });

  container.querySelector('#counterSearch').addEventListener('input', drawRows);
  container.querySelector('#counterYearFilter').addEventListener('change', drawRows);
  container.querySelector('#counterMonthFilter').addEventListener('change', drawRows);
  container.querySelector('#closeCounter').addEventListener('click', () => dialog.close());
  container.querySelector('#cancelCounter').addEventListener('click', () => dialog.close());

  form.elements.cliente_id.addEventListener('change', () => applyClientDefaults({ usePreviousReport: true }));
  form.elements.equipo_id.addEventListener('change', fillFromRental);
  form.elements.area.addEventListener('input', updateDocumentText);
  form.elements.mesPrincipal.addEventListener('change', () => {
    form.elements.asuntoPrimera.value = `CONTADOR MENSUAL DE IMPRESIONES CONSUMIDAS EN EL MES DE ${String(form.elements.mesPrincipal.value).toUpperCase()}`;
    form.elements.asuntoSegunda.value = `EN LA OFICINA DE ${String(form.elements.area.value).toUpperCase()}.`;
    recalculateDocument();
  });
  form.elements.anio.addEventListener('input', updateDocumentText);

  container.querySelector('#printCounter').addEventListener('click', () => {
    const clienteNombre = getSelectedClient()?.nombres || 'CLIENTE';
    const siglas = getClientAcronym(clienteNombre);
    const oficina = sanitizeFilename(form.elements.area.value || 'OFICINA');
    const mes = sanitizeFilename(form.elements.mesPrincipal.value || '');
    document.title = `${siglas}-${oficina}${mes ? ` ${mes}` : ''}`;
    dialog.classList.add('print-mode');
    dialog.addEventListener('close', () => {
      dialog.classList.remove('print-mode');
      document.title = 'VAP Copier';
    }, { once: true });
    window.print();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    data.area = data.area.toUpperCase();
    const selectedClient = getSelectedClient();
    if (!selectedClient) {
      showToast('Seleccione un cliente para el informe', true);
      return;
    }
    data.clienteNombre = selectedClient.nombres;
    data.cliente_id = selectedClient.id || null;
    data.pieNombre = 'VAP COPIER E.I.R.L.';
    data.pieRuc = '20614538768';
    data.pieCci = '011-263-000200462867-19';
    data.pieDireccion = 'PJ. LOS CIPRESES MZ. G LT. 20 LOS CASTAÑOS.';
    data.pieCelular = '974786081';
    data.pieEmail = 'vitochi1@hotmail.com';
    const equipo = equipos.find(item => item.id === data.equipo_id);
    data.alquiler_equipo_id = equipo?.alquiler_actual?.id || null;
    if (!equipo) data.equipo_id = null;
    data.numeroInforme = String(data.numeroInforme || '').trim().toUpperCase();
    data.asunto = `${String(data.asuntoPrimera || '').trim()}\n${String(data.asuntoSegunda || '').trim()}`;
    data.mesPrincipal = String(data.mesPrincipal || '').trim().toUpperCase();
    if (!data.numeroInforme) {
      showToast('Ingrese el número de informe', true);
      return;
    }
    data.codigo = data.numeroInforme;
    data.anio = Number(data.anio); data.tarifa = 0.05;
    data.meses = readMonthRows();
    const mainMonth = data.meses.find(mes => mes.nombre === data.mesPrincipal);
    if (mainMonth && (!mainMonth.contadorInicial || !mainMonth.contadorFinal)) {
      showToast('Complete el contador inicial y final del mes principal', true); return;
    }
    await contadorService.guardar(data);
    dialog.close(); informes = await contadorService.listar(); updateYearFilterOptions(); updateSummary(); drawRows(); showToast('Informe de contadores guardado');
  });

  function renderMonthRows(meses) {
    container.querySelector('#counterMonths').innerHTML = meses.map((mes, index) => `<tr>
      <td><strong>${mes.nombre}</strong></td>
      <td><input class="counter-input" data-index="${index}" data-field="contadorInicial" type="number" min="0" value="${escapeHtml(mes.contadorInicial)}"></td>
      <td><input class="counter-input" data-index="${index}" data-field="contadorFinal" type="number" min="0" value="${escapeHtml(mes.contadorFinal)}"></td>
      <td class="consumed" data-index="${index}">${contadorService.calcularConsumo(mes)}</td>
    </tr>`).join('');
    bindCounterInputs(); recalculateDocument();
  }

  function readMonthRows() {
    const rows = [...container.querySelectorAll('#counterMonths tr')];
    return rows.map((row, index) => {
      const inicial = row.querySelector('[data-field="contadorInicial"]')?.value || '';
      const final = row.querySelector('[data-field="contadorFinal"]')?.value || '';
      const mes = { nombre: MESES[index], contadorInicial: inicial, contadorFinal: final };
      mes.consumidas = contadorService.calcularConsumo(mes);
      return mes;
    });
  }

  function bindCounterInputs() {
    container.querySelectorAll('.counter-input').forEach(input => input.addEventListener('input', () => {
      const row = input.closest('tr');
      const inicial = Number(row.querySelector('[data-field="contadorInicial"]').value || 0);
      const final = Number(row.querySelector('[data-field="contadorFinal"]').value || 0);
      row.querySelector('.consumed').textContent = final >= inicial ? final - inicial : 0;
      recalculateDocument();
    }));
  }

  function recalculateDocument() {
    const meses = readMonthRows();
    const mesPrincipal = String(form.elements.mesPrincipal?.value || '').toUpperCase();
    const mesSeleccionado = meses.find(mes => mes.nombre === mesPrincipal);
    const consumoMes = mesSeleccionado ? contadorService.calcularConsumo(mesSeleccionado) : 0;
    const importeMes = Number((consumoMes * 0.05).toFixed(2));

    container.querySelector('#monthlyGrandTotal').textContent = consumoMes;
    container.querySelector('#letterCopies').textContent = `${consumoMes} impresiones`;
    updateDocumentText();
  }

  function updateDocumentText() {
    const area = String(form.elements.area?.value || 'ADMISION').toUpperCase();
    const year = String(form.elements.anio?.value || new Date().getFullYear());
    const month = String(form.elements.mesPrincipal?.value || 'ABRIL').toUpperCase();
    container.querySelector('#monthPrintValue').textContent = month;
    container.querySelector('#letterArea').textContent = area;
    container.querySelector('#documentMachineTitle').textContent = `CONTADOR MENSUAL MULTIFUNCIONAL OFICINA DE ${area}`;
    updateClientHeader();
    form.elements.asuntoPrimera.value = `CONTADOR MENSUAL DE IMPRESIONES CONSUMIDAS EN EL MES DE ${month}`;
    form.elements.asuntoSegunda.value = `EN LA OFICINA DE ${area}.`;

    if (form.elements.fechaInforme?.value) {
      const fecha = new Date(`${form.elements.fechaInforme.value}T12:00:00`);
      const meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
      form.elements.fechaTexto.value = `Puerto Maldonado, ${fecha.getDate()} de ${meses[fecha.getMonth()]} del ${fecha.getFullYear()}.`;
    }
  }

  function getSelectedClient() {
    const option = form.elements.cliente_id.selectedOptions[0];
    if (!option || !option.value) return null;
    const cliente = clientes.find(item => String(item.id) === option.value);
    if (cliente) return cliente;
    if (option.value === SANTA_ROSA_OPTION) return { id: null, nombres: 'HOSPITAL SANTA ROSA' };
    return option.dataset.clientName ? { id: null, nombres: option.dataset.clientName } : null;
  }

  function updateClientHeader() {
    const cliente = getSelectedClient();
    const esSantaRosa = normalizeText(cliente?.nombres).includes('hospital santa rosa');
    container.querySelector('#documentCode').textContent = esSantaRosa ? 'INFORME VAP COPIER E.I.R.L.' : 'INFORME DE CONTADOR';
    container.querySelector('#documentLetter').innerHTML = esSantaRosa
      ? 'Es grato dirigirme a Ud. Para hacerle llegar el Contador de la impresora multifuncional en alquiler en la oficina de <strong id="letterArea"></strong> del HSR. Para que se realice el trámite de pago teniendo un consumo total de <strong id="letterCopies"></strong>.'
      : `Es grato dirigirme a Ud. Para hacerle llegar el contador de la impresora multifuncional en alquiler para <strong>${escapeHtml(cliente?.nombres || 'el cliente')}</strong>, en la oficina de <strong id="letterArea"></strong>. Para que se realice el trámite de pago teniendo un consumo total de <strong id="letterCopies"></strong>.`;
    container.querySelector('#letterArea').textContent = String(form.elements.area.value || 'ADMISION').toUpperCase();
    container.querySelector('#letterCopies').textContent = `${container.querySelector('#monthlyGrandTotal').textContent} impresiones`;
  }

  function applyClientDefaults({ usePreviousReport }) {
    const cliente = getSelectedClient();
    if (!cliente) return;
    const esSantaRosa = normalizeText(cliente.nombres).includes('hospital santa rosa');
    const reportesCliente = informes.filter(informe =>
      cliente.id
        ? String(informe.cliente_id || informe.clienteId || '') === String(cliente.id)
        : normalizeText(informe.clienteNombre) === normalizeText(cliente.nombres)
    ).sort((a, b) => String(b.fechaCreacion || b.fecha_creacion || '').localeCompare(String(a.fechaCreacion || a.fecha_creacion || '')));
    const anterior = usePreviousReport && !esSantaRosa ? reportesCliente[0] : null;
    const equiposCliente = setRentalOptions(cliente.id, anterior?.equipo_id);
    const equipoSeleccionado = equiposCliente.find(item => String(item.id) === String(form.elements.equipo_id.value));

    form.elements.para.value = anterior?.para || (esSantaRosa
      ? 'JEFE DE LA UNIDAD DE LOGISTICA DEL HOSPITAL SANTA ROSA'
      : `A LA ATENCIÓN DE ${cliente.nombres.toUpperCase()}.`);
    form.elements.de.value = anterior?.de || 'GISELA ALVAREZ REAÑO. GERENTE DE VAP COPIER E.I.R.L.';
    form.elements.area.value = equipoSeleccionado?.alquiler_actual?.servicio || anterior?.area || (esSantaRosa ? 'ADMISION' : '');
    form.elements.marca.value = equipoSeleccionado?.marca || anterior?.marca || (esSantaRosa ? 'Ricoh' : '');
    form.elements.modelo.value = equipoSeleccionado?.modelo || anterior?.modelo || (esSantaRosa ? 'MP 2555' : '');
    form.elements.numeroSerie.value = equipoSeleccionado?.numero_serie || anterior?.numeroSerie || '';
    form.elements.equipo_id.value = equipoSeleccionado?.id || '';
    form.elements.alquiler_equipo_id.value = equipoSeleccionado?.alquiler_actual?.id || '';
    form.elements.tarifa.value = '0.05';
    if (!form.elements.id.value) {
      form.elements.numeroInforme.value = getNextCounterNumber(cliente, form.elements.anio.value || new Date().getFullYear());
    }
    updateDocumentText();
  }

  function getNextCounterNumber(cliente, anio) {
    const year = String(anio || new Date().getFullYear()).trim();
    const clientReports = informes.filter(informe => {
      if (String(informe.anio || '') !== year) return false;
      return cliente?.id
        ? String(informe.cliente_id || informe.clienteId || '') === String(cliente.id)
        : normalizeText(informe.clienteNombre) === normalizeText(cliente?.nombres);
    });
    const maxSeq = clientReports.reduce((max, informe) => {
      const match = String(informe.numeroInforme || informe.codigo || '').trim().match(/^(\d+)(?:-|$)/);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
    return `${String(maxSeq + 1).padStart(3, '0')}-${year}`;
  }

  function setRentalOptions(clienteId, preferredId = '', autoSelectSingle = true) {
    const select = form.elements.equipo_id;
    const available = equipos.filter(equipo => equipo.alquiler_actual && String(equipo.alquiler_actual.cliente_id) === String(clienteId));
    select.innerHTML = `<option value="">Seleccionar equipo (opcional)</option>${available.map(equipo => `<option value="${escapeHtml(equipo.id)}">${escapeHtml(equipo.codigo)} — ${escapeHtml(equipo.marca)} ${escapeHtml(equipo.modelo)} (${escapeHtml(equipo.numero_serie || 'sin serie')}) · ${escapeHtml(equipo.alquiler_actual.servicio)}</option>`).join('')}`;
    if (preferredId && available.some(equipo => String(equipo.id) === String(preferredId))) select.value = String(preferredId);
    else if (autoSelectSingle && available.length === 1) select.value = available[0].id;
    return available;
  }

  function fillFromRental() {
    const equipo = equipos.find(item => String(item.id) === String(form.elements.equipo_id.value));
    if (!equipo) {
      form.elements.alquiler_equipo_id.value = '';
      return;
    }
    form.elements.alquiler_equipo_id.value = equipo.alquiler_actual.id;
    form.elements.area.value = equipo.alquiler_actual.servicio;
    form.elements.marca.value = equipo.marca;
    form.elements.modelo.value = equipo.modelo;
    form.elements.numeroSerie.value = equipo.numero_serie || '';
    updateDocumentText();
  }

  function updateYearFilterOptions() {
    const select = container.querySelector('#counterYearFilter');
    const selected = select.value;
    const years = [...new Set(informes.map(item => String(item.anio || '').trim()).filter(Boolean))].sort((a, b) => Number(b) - Number(a));
    select.innerHTML = `<option value="">Todos los años</option>${years.map(year => `<option value="${escapeHtml(year)}">${escapeHtml(year)}</option>`).join('')}`;
    if (years.includes(selected)) select.value = selected;
  }

  function drawRows() {
    const query = normalizeText(container.querySelector('#counterSearch')?.value);
    const year = container.querySelector('#counterYearFilter')?.value || '';
    const month = container.querySelector('#counterMonthFilter')?.value || '';
    const filtered = informes.filter(informe => {
      if (year && String(informe.anio || '') !== year) return false;
      if (month && String(informe.mesPrincipal || '').toUpperCase() !== month) return false;
      if (!query) return true;
      const haystack = normalizeText([
        informe.clienteNombre,
        informe.area,
        informe.marca,
        informe.modelo,
        informe.numeroSerie,
        informe.numeroInforme,
        informe.codigo,
        informe.mesPrincipal,
        informe.anio
      ].join(' '));
      return haystack.includes(query);
    });
    const emptyMessage = informes.length ? 'No se encontraron informes con esos filtros' : 'Aún no hay informes de contadores';
    container.querySelector('#counterRows').innerHTML = filtered.length ? filtered.map(informe => {
      const totals = contadorService.calcularTotales(informe);
      return `<tr><td><strong>${escapeHtml(informe.clienteNombre)}</strong></td><td>${escapeHtml(informe.area)}</td><td>${escapeHtml(informe.marca)} ${escapeHtml(informe.modelo)}</td><td>${escapeHtml(informe.anio)}</td><td>${totals.total}</td><td>S/ ${totals.importe.toFixed(2)}</td><td><div class="table-row-actions"><button class="row-action open-counter" data-id="${informe.id}" title="Abrir informe">•••</button><button class="row-action delete-counter" data-id="${informe.id}" title="Eliminar informe">×</button></div></td></tr>`;
    }).join('') : `<tr><td colspan="7"><div class="empty-state">${emptyMessage}</div></td></tr>`;
    container.querySelectorAll('.open-counter').forEach(button => button.addEventListener('click', () => openInforme(button.dataset.id)));
    container.querySelectorAll('.delete-counter').forEach(button => button.addEventListener('click', () => eliminarInforme(button.dataset.id)));
  }

  async function openInforme(id) {
    const informe = informes.find(item => item.id === id); if (!informe) return;
    for (const [key, value] of Object.entries(informe)) if (form.elements[key]) form.elements[key].value = value;
    const clienteGuardadoId = informe.cliente_id || informe.clienteId;
    if (clienteGuardadoId && [...form.elements.cliente_id.options].some(option => option.value === String(clienteGuardadoId))) {
      form.elements.cliente_id.value = String(clienteGuardadoId);
    } else {
      const match = clientes.find(cliente => normalizeText(cliente.nombres) === normalizeText(informe.clienteNombre));
      if (match) form.elements.cliente_id.value = String(match.id);
      else if (normalizeText(informe.clienteNombre).includes('hospital santa rosa')) form.elements.cliente_id.value = santaRosaId;
      else {
        const legacyValue = `legacy:${informe.id}`;
        if (![...form.elements.cliente_id.options].some(option => option.value === legacyValue)) {
          const option = new Option(informe.clienteNombre || 'Cliente anterior', legacyValue);
          option.dataset.clientName = informe.clienteNombre || '';
          form.elements.cliente_id.add(option);
        }
        form.elements.cliente_id.value = legacyValue;
      }
    }
    setRentalOptions(form.elements.cliente_id.value, informe.equipo_id, false);
    if (informe.equipo_id && [...form.elements.equipo_id.options].some(option => option.value === String(informe.equipo_id))) {
      form.elements.equipo_id.value = String(informe.equipo_id);
    }
    form.elements.alquiler_equipo_id.value = informe.alquiler_equipo_id || '';
    deleteButton.hidden = false;
    
    updateDocumentText();
    renderMonthRows(informe.meses?.length ? informe.meses : contadorService.crearMeses());
    dialog.showModal();
  }

  function updateSummary() {
    const totals = informes.reduce((sum, informe) => {
      const result = contadorService.calcularTotales(informe); sum.copies += result.total; sum.amount += result.importe; return sum;
    }, { copies: 0, amount: 0 });
    container.querySelector('#counterReports').textContent = informes.length;
    container.querySelector('#counterCopies').textContent = totals.copies;
    container.querySelector('#counterAmount').textContent = `S/ ${totals.amount.toFixed(2)}`;
  }

  renderMonthRows(contadorService.crearMeses());

  deleteButton.addEventListener('click', () => eliminarInforme(form.elements.id.value));

  async function eliminarInforme(id) {
    if (!id) return;
    const informe = informes.find(item => item.id === id);
    const nombre = informe ? `${informe.numeroInforme || informe.codigo || 'sin número'} - ${informe.area}` : 'este informe';
    if (!window.confirm(`¿Eliminar definitivamente el informe ${nombre}? Esta acción no se puede deshacer.`)) return;
    try {
      await contadorService.eliminar(id);
      if (dialog.open) dialog.close();
      informes = await contadorService.listar();
      updateYearFilterOptions(); updateSummary(); drawRows();
      showToast('Informe eliminado correctamente');
    } catch (error) {
      showToast(error.message || 'No se pudo eliminar el informe', true);
    }
  }

}

function sanitizeFilename(value) {
  return String(value ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function getClientAcronym(name) {
  const clean = sanitizeFilename(name).replace(/[.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return 'CLIENTE';
  if (clean.includes('HOSPITAL SANTA ROSA')) return 'HSR';
  if (clean.includes('DIRESA') || clean.includes('DIRECCION REGIONAL DE SALUD')) return 'DIRESA';
  if (clean.includes('GOREMAD') || clean.includes('GOBIERNO REGIONAL')) return 'GOREMAD';
  if (clean.includes('ESSALUD')) return 'ESSALUD';
  const stopWords = new Set(['DE', 'DEL', 'LA', 'LAS', 'LO', 'LOS', 'EL', 'Y', 'E', 'EN', 'PARA', 'POR', 'SAC', 'SRL', 'EIRL', 'SA', 'SAA']);
  const words = clean.split(' ').filter(w => w && !stopWords.has(w));
  if (!words.length) return clean;
  if (words.length === 1) return words[0];
  return words.map(w => w[0]).join('');
}

function showToast(message, error = false) {
  const toast = document.createElement('div'); toast.className = `toast ${error ? 'error' : ''}`; toast.textContent = message;
  document.querySelector('#toastContainer').appendChild(toast); setTimeout(() => toast.remove(), 3000);
}
