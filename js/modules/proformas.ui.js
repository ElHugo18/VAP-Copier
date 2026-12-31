import { clienteService } from '../services/cliente.service.js';
import { inventarioService } from '../services/inventario.service.js';
import { proformaService } from '../services/proforma.service.js';
import { servicioService } from '../services/servicio.service.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
const normalizeText = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const money = value => `S/ ${Number(value || 0).toFixed(2)}`;
const today = () => new Date().toISOString().slice(0, 10);

export async function renderProformas(container) {
  let [proformas, clientes, productos, servicios] = await Promise.all([
    proformaService.listar(), clienteService.listar(), inventarioService.listar(), servicioService.listar()
  ]);
  let lineas = [];
  container.innerHTML = `
    <section class="panel">
      <div class="panel-header proforma-page-heading">
        <div><h2>Proformas</h2><p>Prepara cotizaciones de bienes y servicios sin afectar el stock.</p></div>
        <div class="proforma-page-actions"><button class="secondary-button" id="manageServices">Administrar servicios</button><button class="primary-button" id="newProforma">＋ Nueva proforma</button></div>
      </div>
      <div class="toolbar">
        <label class="search-field"><span>⌕</span><input id="proformaSearch" placeholder="Buscar por número, cliente, RUC o fecha"></label>
        <select id="proformaFilter" class="select-field" aria-label="Filtrar por tipo"><option value="">Todos los tipos</option><option value="bienes">Bienes</option><option value="servicios">Servicios</option></select>
      </div>
      <div class="table-wrap"><table><thead><tr><th>Número</th><th>Tipo</th><th>Cliente</th><th>Fecha</th><th>Vigencia</th><th>Total</th><th></th></tr></thead><tbody id="proformaRows"></tbody></table></div>
    </section>

    <dialog id="proformaDialog" class="proforma-dialog">
      <form id="proformaForm">
        <div class="modal-header"><div><p class="eyebrow">Documento comercial</p><h2 id="proformaModalTitle">Nueva proforma</h2></div><button type="button" class="icon-button" id="closeProforma" aria-label="Cerrar">×</button></div>
        <input type="hidden" name="id">
        <article class="proforma-document">
          <div class="document-header">
            <img class="header-logo header-konica" src="doc-assets/image1.jpeg" alt="Konica Minolta">
            <img class="header-logo header-copy" src="doc-assets/image2.jpeg" alt="VAP Copier E.I.R.L.">
            <div class="header-brands"><img src="doc-assets/image3.jpeg" alt="Ricoh"><img src="doc-assets/image4.png" alt="Kyocera"></div>
          </div>
          <div class="document-services">VENTA Y ALQUILER DE COPIADORAS MULTIFUNCIONALES, VENTA DE EQUIPOS PARA OFICINA, VENTA DE REPUESTOS,<br>INSUMOS, SERVICIO TÉCNICO, SERVICIO DE FOTOCOPIAS E IMPRESIONES EN BLANCO Y NEGRO Y A TODO COLOR</div>
          <h2 class="proforma-title" id="proformaDocumentTitle">PROFORMA DE BIENES</h2>
          <div class="proforma-controls">
            <label>Tipo de proforma<select name="tipo"><option value="bienes">Bienes</option><option value="servicios">Servicios</option></select></label>
            <label>Cliente<select name="cliente_id"><option value="">Cliente general</option>${clientes.map(cliente => `<option value="${escapeHtml(cliente.id)}">${escapeHtml(cliente.nombres)}</option>`).join('')}</select></label>
            <label>N° de proforma<input name="numero" required></label>
            <label>Fecha de emisión<input name="fecha_emision" type="date" required></label>
            <label>Válida hasta<input name="fecha_vencimiento" type="date"></label>
          </div>
          <div class="proforma-document-meta"><strong id="proformaNumberPrint"></strong><span id="proformaDatePrint"></span><span id="proformaValidityPrint"></span></div>
          <div class="proforma-recipient">
            <label>SEÑORES:<input name="cliente_nombre" required value="CLIENTE GENERAL"></label>
            <label>DIRECCIÓN:<input name="cliente_direccion" value=""></label>
            <label>RUC:<input name="cliente_ruc" value=""></label>
          </div>
          <div class="proforma-line-editor">
            <label id="catalogPickerLabel">Agregar bien o actividad<select id="catalogPicker"></select></label>
            <button type="button" class="secondary-button" id="addLine">＋ Agregar concepto</button>
          </div>
          <div id="proformaDocumentItems">
          <section id="goodsProformaSection" class="proforma-type-section">
            <h3>DESCRIPCIÓN DEL BIEN</h3>
            <div class="proforma-items-wrap"><table id="goodsProformaTable" class="proforma-items-table">
              <thead><tr><th>CANT.</th><th>UNID.</th><th>DESCRIPCIÓN DEL BIEN</th><th>PRECIO UNITARIO S/.</th><th>COSTO TOTAL S/.</th><th class="proforma-edit-only"></th></tr></thead>
              <tbody id="goodsProformaItems"></tbody>
              <tfoot><tr><td colspan="4"><strong>TOTAL S/.</strong></td><td><strong id="goodsProformaSubtotal">S/ 0.00</strong></td><td class="proforma-edit-only"></td></tr></tfoot>
            </table></div>
          </section>
          <section id="serviceProformaSection" class="proforma-type-section" hidden>
            <h3>DATOS DEL EQUIPO</h3>
            <div class="proforma-equipment-fields">
              <label>EQUIPO<input name="equipo_nombre" placeholder="Fotocopiadora multifuncional"></label>
              <label>MARCA<input name="equipo_marca" placeholder="Ricoh"></label>
              <label>MODELO<input name="equipo_modelo" placeholder="MP 2555"></label>
              <label>N° DE SERIE<input name="equipo_serie" placeholder="C298R900123"></label>
            </div>
            <h3>MANO DE OBRA</h3>
            <div class="proforma-items-wrap"><table id="laborProformaTable" class="proforma-items-table">
              <thead><tr><th>DESCRIPCIÓN DE LAS ACTIVIDADES A REALIZAR</th><th>COSTO S/.</th><th class="proforma-edit-only"></th></tr></thead>
              <tbody id="laborProformaItems"></tbody>
              <tfoot><tr><td><strong>TOTAL S/.</strong></td><td><strong id="laborProformaSubtotal">S/ 0.00</strong></td><td class="proforma-edit-only"></td></tr></tfoot>
            </table></div>
            <h3>REPUESTOS Y/O MATERIALES</h3>
            <div class="proforma-items-wrap"><table id="materialProformaTable" class="proforma-items-table">
              <thead><tr><th>CANT.</th><th>UNID.</th><th>DESCRIPCIÓN DEL REPUESTO Y/O MATERIAL</th><th>COSTO UNIT.</th><th>COSTO TOTAL</th><th class="proforma-edit-only"></th></tr></thead>
              <tbody id="materialProformaItems"></tbody>
              <tfoot><tr><td colspan="4"><strong>TOTAL S/.</strong></td><td><strong id="materialProformaSubtotal">S/ 0.00</strong></td><td class="proforma-edit-only"></td></tr></tfoot>
            </table></div>
          </section>
          </div>
          <div class="proforma-totals">
            <div class="proforma-total"><span id="proformaTotalLabel">TOTAL S/.</span><strong id="proformaTotal">S/ 0.00</strong></div>
          </div>
          <p class="proforma-amount-words"><strong>SON:</strong> <span id="proformaAmountWords">CERO Y 00/100 SOLES</span></p>
          <div class="proforma-terms">
            <label>OBSERVACIONES<textarea name="observaciones" rows="2" placeholder="Condiciones u observaciones"></textarea></label>
            <label>PLAZO DE ENTREGA<input name="plazo_entrega" placeholder="07 días"></label>
            <label class="goods-term">VALIDEZ DE LA PROFORMA<span class="inline-term-value"><input name="validez_dias" type="number" min="1" value="30"><small>DÍAS</small></span></label>
            <label class="service-term">VALIDEZ DE PROFORMA<input name="validez_servicio" placeholder="30 días"></label>
            <label class="service-term">GARANTÍA<input name="garantia" placeholder="90 días"></label>
          </div>
          <p class="proforma-closing"><strong>Atentamente,</strong></p>
          <div class="proforma-signatures"><div><img id="proformaSignerImage" class="proforma-signature-image goods-term" src="doc-assets/firma.jpeg" alt="Firma Gisela Alvarez Reaño"><span class="service-term proforma-signature-line"><img class="proforma-tech-signature" src="doc-assets/firmav.jpeg" alt="Firma del representante técnico"></span><strong id="proformaSignerName" class="service-term">FIRMA DEL REPRESENTANTE TÉCNICO</strong></div><div class="service-term"><span></span><strong>FIRMA Y SELLO DEL CLIENTE</strong></div></div>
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
        </article>
        <div class="modal-actions"><button type="button" id="deleteProforma" class="danger-button" hidden>Eliminar</button><div class="modal-actions-right"><button type="button" id="cancelProforma" class="secondary-button">Cancelar</button><button type="button" id="printProforma" class="secondary-button">Imprimir / PDF</button><button type="submit" class="primary-button">Guardar proforma</button></div></div>
      </form>
    </dialog>

    <dialog id="servicesDialog" class="modal services-dialog"><form id="serviceForm">
      <div class="modal-header"><div><p class="eyebrow">Catálogo</p><h2>Servicios</h2></div><button type="button" class="icon-button" id="closeServices" aria-label="Cerrar">×</button></div>
      <div class="services-dialog-content">
        <section class="service-editor-card"><h3 id="serviceFormTitle">Registrar servicio</h3>
          <input type="hidden" name="id">
          <div class="form-grid service-form-grid">
            <label>Código<input name="codigo" required placeholder="SRV-001"></label>
            <label>Nombre<input name="nombre" required placeholder="Mantenimiento preventivo"></label>
            <label>Unidad<input name="unidad" required value="Servicio" placeholder="Servicio, hora, visita"></label>
            <label>Precio unitario (S/)<input name="precio" type="number" min="0" step="0.01" required></label>
            <label class="span-2">Descripción<input name="descripcion" placeholder="Detalle del servicio"></label>
            <label class="service-active-toggle"><input type="checkbox" name="activo" checked> Servicio activo</label>
          </div>
          <div class="service-form-actions"><button type="button" id="resetService" class="secondary-button">Limpiar</button><button type="submit" class="primary-button">Guardar servicio</button></div>
        </section>
        <div class="table-wrap"><table><thead><tr><th>Código</th><th>Servicio</th><th>Unidad</th><th>Precio</th><th>Estado</th><th></th></tr></thead><tbody id="serviceRows"></tbody></table></div>
      </div>
    </form></dialog>`;

  const form = container.querySelector('#proformaForm');
  const dialog = container.querySelector('#proformaDialog');
  const serviceDialog = container.querySelector('#servicesDialog');
  const serviceForm = container.querySelector('#serviceForm');
  const deleteButton = container.querySelector('#deleteProforma');

  drawProformas();
  drawServices();
  updateCatalogOptions();

  let proformaNumeroManual = false;

  container.querySelector('#newProforma').addEventListener('click', () => {
    form.reset();
    proformaNumeroManual = false;
    form.elements.id.value = '';
    form.elements.tipo.value = 'bienes';
    form.elements.fecha_emision.value = today();
    form.elements.numero.value = getNextProformaNumber(form.elements.fecha_emision.value);
    form.elements.fecha_vencimiento.value = '';
    form.elements.cliente_id.value = '';
    form.elements.cliente_nombre.value = 'CLIENTE GENERAL';
    form.elements.cliente_direccion.value = '';
    form.elements.cliente_ruc.value = '';
    form.elements.plazo_entrega.value = '07 DÍAS';
    form.elements.validez_dias.value = '30';
    form.elements.validez_servicio.value = '30 DÍAS';
    form.elements.garantia.value = '';
    form.elements.observaciones.value = '';
    lineas = [];
    deleteButton.hidden = true;
    container.querySelector('#proformaModalTitle').textContent = 'Nueva proforma';
    syncType(); updateRecipient(true); updatePrintMeta();
    drawLines();
    dialog.showModal();
  });

  container.querySelector('#closeProforma').addEventListener('click', () => dialog.close());
  container.querySelector('#cancelProforma').addEventListener('click', () => dialog.close());
  container.querySelector('#manageServices').addEventListener('click', () => serviceDialog.showModal());
  container.querySelector('#closeServices').addEventListener('click', () => serviceDialog.close());
  container.querySelector('#resetService').addEventListener('click', resetServiceForm);
  container.querySelector('#proformaSearch').addEventListener('input', drawProformas);
  container.querySelector('#proformaFilter').addEventListener('change', drawProformas);
  form.elements.tipo.addEventListener('change', () => { syncType(); lineas = []; drawLines(); });
  form.elements.cliente_id.addEventListener('change', () => updateRecipient(true));
  form.elements.numero.addEventListener('input', () => { proformaNumeroManual = true; });
  form.elements.fecha_emision.addEventListener('change', () => {
    if (!form.elements.id.value && !proformaNumeroManual) {
      form.elements.numero.value = getNextProformaNumber(form.elements.fecha_emision.value);
      updatePrintMeta();
    }
  });
  ['numero', 'fecha_emision', 'fecha_vencimiento'].forEach(name => form.elements[name].addEventListener('input', updatePrintMeta));
  ['fecha_emision', 'fecha_vencimiento'].forEach(name => form.elements[name].addEventListener('change', updatePrintMeta));
  container.querySelector('#addLine').addEventListener('click', addCatalogLine);

  container.querySelector('#printProforma').addEventListener('click', () => {
    const mesesPdf = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
    const siglas = getClientAcronym(form.elements.cliente_nombre.value || 'CLIENTE');
    const [anio = '', mesNum = ''] = String(form.elements.fecha_emision.value || '').split('-');
    const mes = mesesPdf[Number(mesNum) - 1] || '';
    document.title = [siglas, mes, anio].filter(Boolean).join(' ');
    dialog.classList.add('print-mode');
    dialog.addEventListener('close', () => {
      dialog.classList.remove('print-mode');
      document.title = 'VAP Copier';
    }, { once: true });
    window.print();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const cliente = clientes.find(item => String(item.id) === String(form.elements.cliente_id.value));
    const data = Object.fromEntries(new FormData(form));
    data.cliente_id = cliente?.id || null;
    data.cliente_nombre = String(data.cliente_nombre || cliente?.nombres || 'Cliente general').trim();
    data.cliente_direccion = String(data.cliente_direccion || '').trim();
    data.cliente_ruc = String(data.cliente_ruc || '').trim();
    data.items = readLines();
    try {
      await proformaService.guardar(data);
      proformas = await proformaService.listar();
      dialog.close(); drawProformas(); showToast('Proforma guardada correctamente');
    } catch (error) { showToast(error.message || 'No se pudo guardar la proforma', true); }
  });

  serviceForm.addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(serviceForm));
    data.activo = serviceForm.elements.activo.checked;
    data.precio = Number(data.precio);
    try {
      await servicioService.guardar(data);
      servicios = await servicioService.listar();
      drawServices(); updateCatalogOptions(); resetServiceForm();
      showToast('Servicio guardado correctamente');
    } catch (error) { showToast(error.message || 'No se pudo guardar el servicio', true); }
  });

  function syncType() {
    const isService = form.elements.tipo.value === 'servicios';
    container.querySelector('#proformaDocumentTitle').textContent = isService ? 'PROFORMA DE SERVICIOS' : 'PROFORMA DE BIENES';
    container.querySelector('#catalogPickerLabel').firstChild.textContent = isService ? 'Agregar actividad o material' : 'Agregar bien';
    container.querySelector('#goodsProformaSection').hidden = isService;
    container.querySelector('#serviceProformaSection').hidden = !isService;
    container.querySelector('.proforma-totals').hidden = !isService;
    container.querySelectorAll('.service-term').forEach(element => { element.hidden = !isService; });
    container.querySelectorAll('.goods-term').forEach(element => { element.hidden = isService; });
    container.querySelector('#proformaTotalLabel').textContent = isService ? 'COSTO TOTAL DEL SERVICIO A TODO COSTO S/.' : 'TOTAL S/.';
    updateCatalogOptions();
  }

  function updateCatalogOptions() {
    const isService = form.elements.tipo.value === 'servicios';
    const activeServices = servicios.filter(item => item.activo !== false);
    const select = container.querySelector('#catalogPicker');
    const productOptions = productos.map(item => `<option value="bien:${escapeHtml(item.id)}">${escapeHtml(item.codigo)} · ${escapeHtml(item.nombre)} — ${money(item.precio)}</option>`).join('');
    const serviceOptions = activeServices.map(item => `<option value="mano_obra:${escapeHtml(item.id)}">${escapeHtml(item.codigo)} · ${escapeHtml(item.nombre)} — ${money(item.precio)}</option>`).join('');
    select.innerHTML = `<option value="">Seleccione un concepto</option>${isService
      ? `<optgroup label="Mano de obra">${serviceOptions}</optgroup><optgroup label="Repuestos y materiales">${productOptions}</optgroup>`
      : `<optgroup label="Bienes del inventario">${productOptions}</optgroup>`}`;
    container.querySelector('#addLine').disabled = isService ? !activeServices.length && !productos.length : !productos.length;
  }

  function addCatalogLine() {
    lineas = readLines();
    const [lineType, id] = String(container.querySelector('#catalogPicker').value || '').split(':');
    if (!lineType || !id) return showToast('Selecciona un concepto del catálogo.', true);
    const catalog = lineType === 'mano_obra' ? servicios : productos;
    const catalogItem = catalog.find(item => String(item.id) === String(id));
    if (!catalogItem) return;
    const isServiceProforma = form.elements.tipo.value === 'servicios';
    lineas.push({
      tipo: lineType === 'mano_obra' ? 'mano_obra' : (isServiceProforma ? 'material' : 'bien'),
      producto_id: lineType === 'mano_obra' ? null : catalogItem.id,
      servicio_id: lineType === 'mano_obra' ? catalogItem.id : null,
      codigo: catalogItem.codigo || '',
      descripcion: String(lineType === 'mano_obra' ? (catalogItem.descripcion || catalogItem.nombre) : catalogItem.nombre || '').toUpperCase(),
      unidad: lineType === 'mano_obra' ? (catalogItem.unidad || 'Servicio') : 'Unidad',
      cantidad: 1,
      precio_unitario: Number(catalogItem.precio || 0)
    });
    container.querySelector('#catalogPicker').value = '';
    drawLines();
  }

  function readLines() {
    return [...container.querySelectorAll('#proformaDocumentItems tr')].filter(row => row.querySelector('[data-field="descripcion"]')).map(row => ({
      ...lineas[Number(row.dataset.index)],
      descripcion: row.querySelector('[data-field="descripcion"]').value.trim(),
      cantidad: row.querySelector('[data-field="cantidad"]')?.value || lineas[Number(row.dataset.index)].cantidad || 1,
      precio_unitario: row.querySelector('[data-field="precio"]').value
    }));
  }

  function drawLines() {
    const renderRows = (items, type) => items.length ? items.map(({ item, index }) => {
      const labor = type === 'labor';
      return `<tr data-index="${index}">
        ${labor ? '' : `<td><input data-field="cantidad" type="number" min="0.01" step="0.01" value="${escapeHtml(item.cantidad)}" aria-label="Cantidad"></td>`}
        ${labor ? '' : `<td>${escapeHtml(item.unidad || 'Unidad')}</td>`}
        <td><input data-field="descripcion" value="${escapeHtml(item.descripcion)}" aria-label="Descripción"></td>
        ${labor ? '' : `<td><input data-field="precio" type="number" min="0" step="0.01" value="${escapeHtml(item.precio_unitario)}" aria-label="Precio unitario"></td>`}
        ${labor ? `<td><input data-field="precio" type="number" min="0" step="0.01" value="${escapeHtml(item.precio_unitario)}" aria-label="Costo de actividad"></td>` : ''}
        ${labor ? '' : `<td class="line-amount">${money(Number(item.cantidad) * Number(item.precio_unitario))}</td>`}
        ${labor ? '' : `<td class="proforma-edit-only"><button type="button" class="row-action remove-line" aria-label="Quitar concepto">×</button></td>`}
        ${labor ? `<td class="proforma-edit-only"><button type="button" class="row-action remove-line" aria-label="Quitar actividad">×</button></td>` : ''}
      </tr>`;
    }).join('') : `<tr><td colspan="${type === 'labor' ? 3 : 6}"><div class="empty-state">${type === 'goods' ? 'Agrega bienes del inventario.' : type === 'labor' ? 'Agrega actividades de mano de obra.' : 'Agrega repuestos o materiales del inventario.'}</div></td></tr>`;
    const indexed = lineas.map((item, index) => ({ item, index }));
    const goods = indexed.filter(({ item }) => item.tipo === 'bien');
    const labor = indexed.filter(({ item }) => item.tipo === 'mano_obra');
    const materials = indexed.filter(({ item }) => item.tipo !== 'mano_obra' && item.tipo !== 'bien');
    container.querySelector('#goodsProformaItems').innerHTML = renderRows(goods, 'goods');
    container.querySelector('#laborProformaItems').innerHTML = renderRows(labor, 'labor');
    container.querySelector('#materialProformaItems').innerHTML = renderRows(materials, 'materials');
    container.querySelectorAll('#goodsProformaItems input, #laborProformaItems input, #materialProformaItems input').forEach(input => input.addEventListener('input', () => {
      const row = input.closest('tr');
      const index = Number(row.dataset.index);
      const quantity = Number(row.querySelector('[data-field="cantidad"]')?.value || 1);
      const price = Number(row.querySelector('[data-field="precio"]').value || 0);
      if (lineas[index]) {
        lineas[index].descripcion = row.querySelector('[data-field="descripcion"]').value;
        if (row.querySelector('[data-field="cantidad"]')) lineas[index].cantidad = row.querySelector('[data-field="cantidad"]').value;
        lineas[index].precio_unitario = row.querySelector('[data-field="precio"]').value;
      }
      const amount = row.querySelector('.line-amount');
      if (amount) amount.textContent = money(quantity * price);
      updateTotals();
    }));
    container.querySelectorAll('#proformaDocumentItems .remove-line').forEach(button => button.addEventListener('click', () => {
      lineas = readLines();
      lineas.splice(Number(button.closest('tr').dataset.index), 1); drawLines();
    }));
    updateTotals();
  }

  function updateTotals() {
    const items = readLines();
    const totals = proformaService.calcular(items);
    const lineTotal = item => Number(item.cantidad || 0) * Number(item.precio_unitario || 0);
    const goodsTotal = items.filter(item => item.tipo === 'bien').reduce((sum, item) => sum + lineTotal(item), 0);
    const laborTotal = items.filter(item => item.tipo === 'mano_obra').reduce((sum, item) => sum + lineTotal(item), 0);
    const materialTotal = items.filter(item => item.tipo === 'material').reduce((sum, item) => sum + lineTotal(item), 0);
    container.querySelector('#goodsProformaSubtotal').textContent = money(goodsTotal);
    container.querySelector('#laborProformaSubtotal').textContent = money(laborTotal);
    container.querySelector('#materialProformaSubtotal').textContent = money(materialTotal);
    container.querySelector('#proformaTotal').textContent = money(totals.total);
    container.querySelector('#proformaAmountWords').textContent = amountInWords(totals.total);
  }

  function updateRecipient(fillDetails = false) {
    const client = clientes.find(item => String(item.id) === String(form.elements.cliente_id.value));
    if (fillDetails) {
      form.elements.cliente_nombre.value = client?.nombres || 'CLIENTE GENERAL';
      form.elements.cliente_direccion.value = client?.direccion || '';
      form.elements.cliente_ruc.value = String(client?.tipo_documento || '').toUpperCase() === 'RUC' ? (client?.documento || '') : '';
    }
  }

  function getNextProformaNumber(fechaEmision) {
    const [year] = String(fechaEmision || today()).split('-');
    const maxSeq = proformas.reduce((max, item) => {
      const match = String(item.numero || '').trim().match(/^(\d+)-(\d{4})$/);
      return match && match[2] === year ? Math.max(max, Number(match[1])) : max;
    }, 0);
    return `${String(maxSeq + 1).padStart(3, '0')}-${year}`;
  }

  function updatePrintMeta() {
    container.querySelector('#proformaNumberPrint').textContent = `N° ${form.elements.numero.value || ''}`;
    container.querySelector('#proformaDatePrint').textContent = `FECHA: ${formatDate(form.elements.fecha_emision.value)}`;
    container.querySelector('#proformaValidityPrint').textContent = form.elements.fecha_vencimiento.value
      ? `VÁLIDA HASTA: ${formatDate(form.elements.fecha_vencimiento.value)}` : '';
  }

  function drawProformas() {
    const query = normalizeText(container.querySelector('#proformaSearch')?.value);
    const filter = container.querySelector('#proformaFilter').value;
    const filtered = proformas.filter(item => {
      if (filter && item.tipo !== filter) return false;
      if (!query) return true;
      const haystack = normalizeText([
        item.numero,
        item.cliente_nombre,
        item.cliente_ruc,
        item.fecha_emision,
        item.equipo_nombre,
        item.equipo_marca,
        item.equipo_modelo,
        item.equipo_serie,
        ...(item.items || []).map(line => line.descripcion)
      ].join(' '));
      return haystack.includes(query);
    });
    const emptyMessage = proformas.length ? 'No se encontraron proformas con esos filtros' : 'Aún no hay proformas registradas';
    container.querySelector('#proformaRows').innerHTML = filtered.length ? filtered.map(item => `<tr>
      <td><strong>${escapeHtml(item.numero)}</strong></td><td>${item.tipo === 'servicios' ? 'Servicios' : 'Bienes'}</td>
      <td>${escapeHtml(item.cliente_nombre)}</td><td>${escapeHtml(item.fecha_emision)}</td><td>${escapeHtml(item.fecha_vencimiento || '—')}</td>
      <td><strong>${money(item.total)}</strong></td><td><div class="table-row-actions"><button type="button" class="row-action open-proforma" data-id="${escapeHtml(item.id)}" title="Editar / imprimir">•••</button><button type="button" class="row-action delete-proforma" data-id="${escapeHtml(item.id)}" title="Eliminar">×</button></div></td>
    </tr>`).join('') : `<tr><td colspan="7"><div class="empty-state">${emptyMessage}</div></td></tr>`;
    container.querySelectorAll('.open-proforma').forEach(button => button.addEventListener('click', () => openProforma(button.dataset.id)));
    container.querySelectorAll('.delete-proforma').forEach(button => button.addEventListener('click', () => deleteProforma(button.dataset.id)));
  }

  function openProforma(id) {
    const proforma = proformas.find(item => item.id === id);
    if (!proforma) return;
    for (const [key, value] of Object.entries(proforma)) if (form.elements[key]) form.elements[key].value = value ?? '';
    if (![...form.elements.cliente_id.options].some(option => option.value === String(proforma.cliente_id || ''))) {
      form.elements.cliente_id.value = '';
    }
    lineas = (proforma.items || []).map(item => ({ ...item }));
    deleteButton.hidden = false;
    container.querySelector('#proformaModalTitle').textContent = `Proforma ${proforma.numero}`;
    syncType(); updatePrintMeta(); drawLines(); dialog.showModal();
  }

  async function deleteProforma(id) {
    const proforma = proformas.find(item => item.id === id);
    if (!proforma || !confirm(`¿Eliminar la proforma ${proforma.numero}?`)) return;
    try {
      await proformaService.eliminar(id);
      proformas = await proformaService.listar(); drawProformas();
      if (form.elements.id.value === id) dialog.close();
      showToast('Proforma eliminada');
    } catch (error) { showToast(error.message || 'No se pudo eliminar', true); }
  }

  deleteButton.addEventListener('click', () => deleteProforma(form.elements.id.value));

  function drawServices() {
    const tbody = container.querySelector('#serviceRows');
    tbody.innerHTML = servicios.length ? servicios.map(item => `<tr>
      <td><strong>${escapeHtml(item.codigo)}</strong></td><td>${escapeHtml(item.nombre)}${item.descripcion ? `<br><small>${escapeHtml(item.descripcion)}</small>` : ''}</td>
      <td>${escapeHtml(item.unidad || 'Servicio')}</td><td>${money(item.precio)}</td><td><span class="badge ${item.activo === false ? 'warning' : 'success'}">${item.activo === false ? 'Inactivo' : 'Activo'}</span></td>
      <td><div class="table-row-actions"><button type="button" class="row-action edit-service" data-id="${escapeHtml(item.id)}" aria-label="Editar">•••</button><button type="button" class="row-action remove-service" data-id="${escapeHtml(item.id)}" aria-label="Eliminar">×</button></div></td>
    </tr>`).join('') : '<tr><td colspan="6"><div class="empty-state">Registra servicios para cotizarlos.</div></td></tr>';
    tbody.querySelectorAll('.edit-service').forEach(button => button.addEventListener('click', () => {
      const item = servicios.find(service => service.id === button.dataset.id);
      if (!item) return;
      for (const [key, value] of Object.entries(item)) if (serviceForm.elements[key]) serviceForm.elements[key].value = value ?? '';
      serviceForm.elements.activo.checked = item.activo !== false;
      container.querySelector('#serviceFormTitle').textContent = 'Editar servicio';
    }));
    tbody.querySelectorAll('.remove-service').forEach(button => button.addEventListener('click', () => removeService(button.dataset.id)));
  }

  async function removeService(id) {
    const item = servicios.find(service => service.id === id);
    if (!item || !confirm(`¿Eliminar el servicio ${item.nombre} del catálogo? Las proformas existentes conservan su descripción y precio.`)) return;
    try {
      await servicioService.eliminar(id);
      servicios = await servicioService.listar(); drawServices(); updateCatalogOptions();
      showToast('Servicio eliminado del catálogo');
    } catch (error) { showToast(error.message || 'No se pudo eliminar el servicio', true); }
  }

  function resetServiceForm() {
    serviceForm.reset();
    serviceForm.elements.id.value = '';
    serviceForm.elements.unidad.value = 'Servicio';
    serviceForm.elements.activo.checked = true;
    container.querySelector('#serviceFormTitle').textContent = 'Registrar servicio';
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
  document.querySelector('#toastContainer').appendChild(toast); setTimeout(() => toast.remove(), 3500);
}

function formatDate(value) {
  if (!value) return '';
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'long', year: 'numeric' }).format(date).toUpperCase();
}

function amountInWords(value) {
  const amount = Number(Number(value || 0).toFixed(2));
  const whole = Math.floor(amount);
  const cents = Math.round((amount - whole) * 100).toString().padStart(2, '0');
  const words = integerInWords(whole).replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
  return `${words.toUpperCase()} Y ${cents}/100 SOLES`;
}

function integerInWords(value) {
  const units = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince'];
  const special = { 16: 'dieciséis', 17: 'diecisiete', 18: 'dieciocho', 19: 'diecinueve', 20: 'veinte', 22: 'veintidós', 23: 'veintitrés', 26: 'veintiséis' };
  const tens = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
  const hundreds = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
  const belowThousand = number => {
    if (number < 16) return units[number];
    if (special[number]) return special[number];
    if (number < 30) return special[number] || `veinti${units[number - 20]}`;
    if (number < 100) return `${tens[Math.floor(number / 10)]}${number % 10 ? ` y ${units[number % 10]}` : ''}`;
    if (number === 100) return 'cien';
    return `${hundreds[Math.floor(number / 100)]}${number % 100 ? ` ${belowThousand(number % 100)}` : ''}`;
  };
  if (value < 1000) return belowThousand(value);
  if (value < 1000000) {
    const thousands = Math.floor(value / 1000);
    const rest = value % 1000;
    return `${thousands === 1 ? 'mil' : `${integerInWords(thousands)} mil`}${rest ? ` ${belowThousand(rest)}` : ''}`;
  }
  if (value < 1000000000) {
    const millions = Math.floor(value / 1000000);
    const rest = value % 1000000;
    return `${millions === 1 ? 'un millón' : `${integerInWords(millions)} millones`}${rest ? ` ${integerInWords(rest)}` : ''}`;
  }
  return String(value);
}
