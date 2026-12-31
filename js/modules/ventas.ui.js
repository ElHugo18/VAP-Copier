import { apiService } from '../services/api.service.js';
import { inventarioService } from '../services/inventario.service.js';
import { clienteService } from '../services/cliente.service.js';
import { ventaService } from '../services/venta.service.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
const normalizeText = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const money = value => `S/ ${Number(value || 0).toFixed(2)}`;
const MESES_NOMBRE = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const isFacturaDoc = venta => venta?.tipo_comprobante === 'factura' || String(venta?.numero || '').startsWith('F');
const sunatBadge = estado => {
  if (estado === 'aceptado') return '<span class="badge success">SUNAT OK</span>';
  if (estado === 'rechazado') return '<span class="badge danger">Rechazado</span>';
  if (estado === 'error') return '<span class="badge warning">Error envío</span>';
  return '<span class="badge neutral">Interno</span>';
};

export async function renderVentas(container) {
  await apiService.initialize();
  let [productos, clientes, ventas] = await Promise.all([
    inventarioService.listar(), clienteService.listar(), ventaService.listar()
  ]);
  const cart = [];
  const facturacionOn = Boolean(apiService.facturacionEnabled);

  container.innerHTML = `
    <div class="sales-layout">
      <section class="panel catalog-panel">
        <div class="panel-header"><div><h2>Nueva venta</h2><p>Los precios ya incluyen IGV (18%)</p></div></div>
        <div class="toolbar"><label class="search-field"><span>⌕</span><input id="saleSearch" placeholder="Buscar producto"></label></div>
        <div class="product-grid" id="productGrid"></div>
      </section>
      <aside class="panel cart-panel">
        <div class="panel-header"><div><h2>Comprobante actual</h2><p id="cartCount">0 productos</p></div></div>
        <label class="field-label">Tipo de comprobante<select id="saleDocType"><option value="boleta">Boleta de venta (B001)</option><option value="factura">Factura electrónica (F001)</option></select></label>
        <label class="field-label">Cliente<select id="saleClient"><option value="">Cliente general</option>${clientes.map(c => `<option value="${c.id}">${escapeHtml(c.nombres)}${c.documento ? ` (${escapeHtml(c.documento)})` : ''}</option>`).join('')}</select></label>
        <div class="cart-items" id="cartItems"><div class="empty-cart"><span>◫</span><p>El carrito está vacío</p></div></div>
        <div class="totals">
          <div><span>Op. Gravada (Base)</span><strong id="subtotal">S/ 0.00</strong></div>
          <div><span>IGV (18% incluido)</span><strong id="igv">S/ 0.00</strong></div>
          <div class="total-row"><span>Total</span><strong id="total">S/ 0.00</strong></div>
        </div>
        <label class="field-label">Método de pago<select id="paymentMethod"><option>Efectivo</option><option>Tarjeta</option><option>Transferencia</option><option>Yape/Plin</option></select></label>
        <button class="primary-button full-width" id="confirmSale">Emitir boleta</button>
      </aside>
    </div>

    <section class="panel sales-history-panel">
      <div class="panel-header boleta-history-heading">
        <div><h2>Historial de boletas y facturas</h2><p>Consulta, envía a SUNAT, imprime o exporta tus comprobantes para el contador</p></div>
        <button class="secondary-button" id="exportSalesCsv" type="button">↓ Exportar para contador (CSV)</button>
      </div>
      <div class="stats-grid sales-stats-grid">
        <article class="stat-card"><span class="stat-icon teal">◫</span><div><p>Comprobantes emitidos</p><strong id="salesCount">0</strong></div></article>
        <article class="stat-card"><span class="stat-icon blue">S/</span><div><p>Op. Gravada</p><strong id="salesBase">S/ 0.00</strong></div></article>
        <article class="stat-card"><span class="stat-icon amber">18%</span><div><p>IGV (18%)</p><strong id="salesIgv">S/ 0.00</strong></div></article>
        <article class="stat-card"><span class="stat-icon violet">S/</span><div><p>Total periodo</p><strong id="salesTotal">S/ 0.00</strong></div></article>
      </div>
      <div class="toolbar">
        <label class="search-field"><span>⌕</span><input id="salesSearch" placeholder="Buscar por N° comprobante, cliente o DNI/RUC"></label>
        <select id="salesMonthFilter" class="select-field" aria-label="Filtrar por mes">
          <option value="">Todos los meses</option>
          ${MESES_NOMBRE.map((nombre, index) => `<option value="${index + 1}">${nombre}</option>`).join('')}
        </select>
        <select id="salesYearFilter" class="select-field" aria-label="Filtrar por año"><option value="">Todos los años</option></select>
        <select id="salesStatusFilter" class="select-field" aria-label="Filtrar por estado">
          <option value="">Todos los estados</option>
          <option value="emitida">Emitidas</option>
          <option value="anulada">Anuladas</option>
        </select>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Comprobante</th><th>Fecha</th><th>Cliente</th><th>Pago</th><th>Op. Gravada</th><th>IGV</th><th>Total</th><th>Estado</th><th>SUNAT</th><th></th></tr></thead>
        <tbody id="salesRows"></tbody>
      </table></div>
    </section>

    <dialog id="boletaDialog" class="boleta-dialog">
      <div class="boleta-modal-shell">
        <div class="modal-header"><div><p class="eyebrow">Comprobante</p><h2 id="boletaModalTitle">Boleta de venta</h2></div><button type="button" id="closeBoleta" class="icon-button" aria-label="Cerrar">×</button></div>
        <article class="boleta-document" id="boletaDocument"></article>
        <div class="modal-actions boleta-modal-actions">
          <button type="button" id="voidBoleta" class="danger-button" hidden>Anular</button>
          <div class="modal-actions-right boleta-modal-actions-right">
            <button type="button" id="sendSunat" class="secondary-button" hidden>Enviar a SUNAT</button>
            <button type="button" id="downloadSunatPdf" class="secondary-button" hidden>PDF SUNAT</button>
            <button type="button" id="downloadSunatXml" class="secondary-button" hidden>XML</button>
            <button type="button" id="cancelBoleta" class="secondary-button">Cerrar</button>
            <button type="button" id="printBoleta" class="primary-button">Imprimir / PDF</button>
          </div>
        </div>
      </div>
    </dialog>`;

  const boletaDialog = container.querySelector('#boletaDialog');
  const docTypeSelect = container.querySelector('#saleDocType');
  const confirmButton = container.querySelector('#confirmSale');
  let activeBoleta = null;

  drawProducts(productos);
  updateYearOptions();
  drawHistory();

  docTypeSelect.addEventListener('change', () => {
    confirmButton.textContent = docTypeSelect.value === 'factura' ? 'Emitir factura' : 'Emitir boleta';
  });

  container.querySelector('#saleSearch').addEventListener('input', event => {
    const query = normalizeText(event.target.value);
    drawProducts(productos.filter(item => normalizeText(`${item.nombre} ${item.codigo}`).includes(query)));
  });

  container.querySelector('#salesSearch').addEventListener('input', drawHistory);
  ['#salesMonthFilter', '#salesYearFilter', '#salesStatusFilter'].forEach(selector =>
    container.querySelector(selector).addEventListener('change', drawHistory)
  );

  container.querySelector('#closeBoleta').addEventListener('click', () => boletaDialog.close());
  container.querySelector('#cancelBoleta').addEventListener('click', () => boletaDialog.close());
  container.querySelector('#printBoleta').addEventListener('click', () => {
    boletaDialog.classList.add('print-mode');
    boletaDialog.addEventListener('close', () => boletaDialog.classList.remove('print-mode'), { once: true });
    window.print();
  });

  container.querySelector('#sendSunat').addEventListener('click', async () => {
    if (!activeBoleta || activeBoleta.estado === 'anulada') return;
    const button = container.querySelector('#sendSunat');
    button.disabled = true; button.textContent = 'Enviando...';
    try {
      const { venta: updated, respuesta } = await ventaService.emitirSunat(activeBoleta);
      ventas = await ventaService.listar();
      drawHistory();
      const refreshed = ventas.find(v => v.id === activeBoleta.id) || updated;
      openBoleta(refreshed);
      showToast(respuesta.sunat_mensaje || (respuesta.ok ? 'Comprobante aceptado por SUNAT' : 'Comprobante rechazado por SUNAT'), !respuesta.ok);
    } catch (error) {
      ventas = await ventaService.listar();
      drawHistory();
      const refreshed = ventas.find(v => v.id === activeBoleta.id);
      if (refreshed) openBoleta(refreshed);
      showToast(error.message || 'No se pudo enviar a SUNAT', true);
    } finally {
      button.disabled = false; button.textContent = 'Enviar a SUNAT';
    }
  });

  container.querySelector('#downloadSunatPdf').addEventListener('click', async () => {
    if (!activeBoleta) return;
    const button = container.querySelector('#downloadSunatPdf');
    button.disabled = true; button.textContent = 'Generando...';
    try {
      await ventaService.descargarDocumentoSunat(activeBoleta, 'pdf');
    } catch (error) {
      showToast(error.message || 'No se pudo descargar el PDF de SUNAT', true);
    } finally {
      button.disabled = false; button.textContent = 'PDF SUNAT';
    }
  });

  container.querySelector('#downloadSunatXml').addEventListener('click', async () => {
    if (!activeBoleta) return;
    const button = container.querySelector('#downloadSunatXml');
    button.disabled = true; button.textContent = 'Descargando...';
    try {
      await ventaService.descargarDocumentoSunat(activeBoleta, 'xml');
    } catch (error) {
      showToast(error.message || 'No se pudo descargar el XML', true);
    } finally {
      button.disabled = false; button.textContent = 'XML';
    }
  });

  container.querySelector('#voidBoleta').addEventListener('click', async () => {
    if (!activeBoleta || activeBoleta.estado === 'anulada') return;
    const extraSunat = activeBoleta.sunat_estado === 'aceptado'
      ? '\n\nNota: este comprobante ya fue aceptado por SUNAT. Esta acción revierte el stock en el sistema, pero la Comunicación de Baja o Resumen Diario oficial debe tramitarse en SUNAT/APIsPERU.'
      : '';
    if (!confirm(`¿Anular el comprobante ${activeBoleta.numero}? Se revertirá el stock y se conservará el correlativo para el contador.${extraSunat}`)) return;
    try {
      await ventaService.anular(activeBoleta.id);
      [productos, ventas] = await Promise.all([inventarioService.listar(), ventaService.listar()]);
      drawProducts(productos);
      drawHistory();
      const updated = ventas.find(v => v.id === activeBoleta.id);
      if (updated) openBoleta(updated);
      showToast(`Comprobante ${activeBoleta.numero} anulado y stock restaurado`);
    } catch (error) { showToast(error.message || 'No se pudo anular el comprobante', true); }
  });

  container.querySelector('#exportSalesCsv').addEventListener('click', () => {
    const filtered = getFilteredSales();
    if (!filtered.length) return showToast('No hay comprobantes en el filtro actual para exportar.', true);
    const csv = ventaService.exportarCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const month = container.querySelector('#salesMonthFilter').value;
    const year = container.querySelector('#salesYearFilter').value;
    const suffix = `${year || 'todos'}${month ? `-${String(month).padStart(2, '0')}` : ''}`;
    link.href = url;
    link.download = `comprobantes-vap-copier-${suffix}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`Exportados ${filtered.length} comprobantes para el contador`);
  });

  confirmButton.addEventListener('click', async () => {
    if (!cart.length) return showToast('Agrega productos al carrito', true);
    const tipoComprobante = docTypeSelect.value === 'factura' ? 'factura' : 'boleta';
    const clientId = container.querySelector('#saleClient').value;
    const cliente = clientes.find(item => String(item.id) === String(clientId)) || { nombres: 'Cliente general', documento: '—' };
    const docClean = String(cliente.documento || '').replace(/\D/g, '');
    const totals = ventaService.calcular(cart);

    if (tipoComprobante === 'factura' && docClean.length !== 11) {
      return showToast('Para emitir una Factura electrónica selecciona un cliente con RUC de 11 dígitos.', true);
    }
    if (tipoComprobante === 'boleta' && facturacionOn && totals.total >= 700 && docClean.length !== 8 && docClean.length !== 11) {
      return showToast('Las boletas electrónicas desde S/ 700 requieren un cliente con DNI o RUC.', true);
    }

    confirmButton.disabled = true;
    confirmButton.textContent = 'Emitiendo...';
    try {
      let venta = await ventaService.registrar({
        cliente,
        items: cart,
        metodoPago: container.querySelector('#paymentMethod').value,
        tipoComprobante
      });
      cart.length = 0; drawCart();

      if (facturacionOn) {
        try {
          const { venta: updated, respuesta } = await ventaService.emitirSunat(venta);
          venta = updated;
          showToast(respuesta.ok
            ? `${tipoComprobante === 'factura' ? 'Factura' : 'Boleta'} ${venta.numero} aceptada por SUNAT`
            : `${venta.numero} guardada, pero SUNAT respondió: ${respuesta.sunat_mensaje}`, !respuesta.ok);
        } catch (sunatError) {
          showToast(`${venta.numero} guardada localmente, pero falló el envío a SUNAT: ${sunatError.message}`, true);
        }
      } else {
        showToast(`${tipoComprobante === 'factura' ? 'Factura' : 'Boleta'} ${venta.numero} emitida`);
      }

      [productos, ventas] = await Promise.all([inventarioService.listar(), ventaService.listar()]);
      drawProducts(productos);
      updateYearOptions();
      drawHistory();
      const refreshed = ventas.find(v => v.id === venta.id) || venta;
      openBoleta(refreshed);
    } catch (error) {
      showToast(error.message, true);
    } finally {
      confirmButton.disabled = false;
      confirmButton.textContent = docTypeSelect.value === 'factura' ? 'Emitir factura' : 'Emitir boleta';
    }
  });

  function drawProducts(items) {
    const grid = container.querySelector('#productGrid');
    grid.innerHTML = items.length ? items.map(item => `<article class="product-card">
      <div class="product-icon">${item.categoria === 'Fotocopiadoras' ? '▰' : item.categoria === 'Insumos' ? '◧' : '⌁'}</div>
      <div class="product-info"><span>${escapeHtml(item.categoria)}</span><h3>${escapeHtml(item.nombre)}</h3><p>${item.stock} unidades disponibles</p></div>
      <div class="product-footer"><strong>${money(item.precio)}</strong><button class="icon-button add-cart" data-id="${item.id}" ${item.stock <= 0 ? 'disabled' : ''} aria-label="Agregar">＋</button></div>
    </article>`).join('') : '<div class="empty-state span-grid">No hay productos disponibles</div>';
    grid.querySelectorAll('.add-cart').forEach(button => button.addEventListener('click', () => {
      const product = items.find(item => item.id === button.dataset.id);
      const current = cart.find(item => item.id === product.id);
      if (current) {
        if (current.cantidad < product.stock) current.cantidad++;
        else return showToast('No hay más unidades disponibles', true);
      } else cart.push({ id: product.id, codigo: product.codigo || '', nombre: product.nombre, precio: product.precio, cantidad: 1 });
      drawCart();
    }));
  }

  function drawCart() {
    const holder = container.querySelector('#cartItems');
    container.querySelector('#cartCount').textContent = `${cart.length} ${cart.length === 1 ? 'producto' : 'productos'}`;
    holder.innerHTML = cart.length ? cart.map(item => `<div class="cart-item"><div><strong>${escapeHtml(item.nombre)}</strong><span>${money(item.precio)}</span></div><div class="quantity"><button data-action="minus" data-id="${item.id}">−</button><span>${item.cantidad}</span><button data-action="plus" data-id="${item.id}">＋</button></div></div>`).join('') : '<div class="empty-cart"><span>◫</span><p>El carrito está vacío</p></div>';
    const totals = ventaService.calcular(cart);
    container.querySelector('#subtotal').textContent = money(totals.subtotal);
    container.querySelector('#igv').textContent = money(totals.igv);
    container.querySelector('#total').textContent = money(totals.total);
    holder.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
      const item = cart.find(current => current.id === button.dataset.id);
      if (button.dataset.action === 'plus') item.cantidad++;
      else if (--item.cantidad <= 0) cart.splice(cart.indexOf(item), 1);
      drawCart();
    }));
  }

  function updateYearOptions() {
    const select = container.querySelector('#salesYearFilter');
    const selected = select.value;
    const years = [...new Set(ventas.map(v => v.fecha ? String(new Date(v.fecha).getFullYear()) : '').filter(Boolean))].sort((a, b) => Number(b) - Number(a));
    select.innerHTML = `<option value="">Todos los años</option>${years.map(year => `<option value="${escapeHtml(year)}">${escapeHtml(year)}</option>`).join('')}`;
    if (years.includes(selected)) select.value = selected;
  }

  function getFilteredSales() {
    const query = normalizeText(container.querySelector('#salesSearch')?.value);
    const month = container.querySelector('#salesMonthFilter')?.value || '';
    const year = container.querySelector('#salesYearFilter')?.value || '';
    const status = container.querySelector('#salesStatusFilter')?.value || '';
    return ventas.filter(venta => {
      const fecha = venta.fecha ? new Date(venta.fecha) : null;
      if (month && (!fecha || String(fecha.getMonth() + 1) !== month)) return false;
      if (year && (!fecha || String(fecha.getFullYear()) !== year)) return false;
      const estado = venta.estado === 'anulada' ? 'anulada' : 'emitida';
      if (status && estado !== status) return false;
      if (!query) return true;
      const cliente = venta.cliente || {};
      const haystack = normalizeText([
        venta.numero,
        isFacturaDoc(venta) ? 'factura' : 'boleta',
        cliente.nombres,
        cliente.documento,
        venta.metodo_pago,
        venta.sunat_estado
      ].join(' '));
      return haystack.includes(query);
    });
  }

  function drawHistory() {
    const filtered = getFilteredSales();
    const emitidas = filtered.filter(v => v.estado !== 'anulada');
    const sumBase = emitidas.reduce((sum, v) => sum + Number(v.subtotal || 0), 0);
    const sumIgv = emitidas.reduce((sum, v) => sum + Number(v.igv || 0), 0);
    const sumTotal = emitidas.reduce((sum, v) => sum + Number(v.total || 0), 0);

    container.querySelector('#salesCount').textContent = emitidas.length;
    container.querySelector('#salesBase').textContent = money(sumBase);
    container.querySelector('#salesIgv').textContent = money(sumIgv);
    container.querySelector('#salesTotal').textContent = money(sumTotal);

    const emptyMessage = ventas.length ? 'No se encontraron comprobantes con esos filtros' : 'Aún no hay comprobantes emitidos';
    container.querySelector('#salesRows').innerHTML = filtered.length ? filtered.map(venta => {
      const anulada = venta.estado === 'anulada';
      const factura = isFacturaDoc(venta);
      const fecha = venta.fecha ? new Date(venta.fecha).toLocaleDateString('es-PE') : '—';
      const cliente = venta.cliente || {};
      return `<tr>
        <td><strong>${escapeHtml(venta.numero)}</strong><br><small>${factura ? 'Factura' : 'Boleta'}</small></td>
        <td>${escapeHtml(fecha)}</td>
        <td>${escapeHtml(cliente.nombres || 'Cliente general')}${cliente.documento && cliente.documento !== '—' ? `<br><small>${escapeHtml(cliente.documento)}</small>` : ''}</td>
        <td>${escapeHtml(venta.metodo_pago || '—')}</td>
        <td>${money(anulada ? 0 : venta.subtotal)}</td>
        <td>${money(anulada ? 0 : venta.igv)}</td>
        <td><strong>${money(anulada ? 0 : venta.total)}</strong></td>
        <td><span class="badge ${anulada ? 'warning' : 'success'}">${anulada ? 'Anulada' : 'Emitida'}</span></td>
        <td>${sunatBadge(venta.sunat_estado)}</td>
        <td><div class="table-row-actions"><button type="button" class="row-action view-boleta" data-id="${escapeHtml(venta.id)}" title="Ver / imprimir comprobante">•••</button></div></td>
      </tr>`;
    }).join('') : `<tr><td colspan="10"><div class="empty-state">${emptyMessage}</div></td></tr>`;

    container.querySelectorAll('.view-boleta').forEach(button => button.addEventListener('click', () => {
      const venta = ventas.find(item => item.id === button.dataset.id);
      if (venta) openBoleta(venta);
    }));
  }

  function openBoleta(venta) {
    activeBoleta = venta;
    const anulada = venta.estado === 'anulada';
    const factura = isFacturaDoc(venta);
    const tipoTitulo = factura ? 'FACTURA ELECTRÓNICA' : 'BOLETA DE VENTA';
    const sunatEstado = venta.sunat_estado || 'interno';
    const cliente = venta.cliente || {};
    const fechaTexto = venta.fecha ? new Date(venta.fecha).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' }) : '';

    container.querySelector('#boletaModalTitle').textContent = `${factura ? 'Factura' : 'Boleta'} ${venta.numero}`;
    container.querySelector('#voidBoleta').hidden = anulada;
    container.querySelector('#sendSunat').hidden = !facturacionOn || anulada || sunatEstado === 'aceptado';
    container.querySelector('#downloadSunatPdf').hidden = !facturacionOn;
    container.querySelector('#downloadSunatXml').hidden = !facturacionOn || sunatEstado !== 'aceptado';

    const showSunatBox = facturacionOn || sunatEstado !== 'interno';
    const sunatMessageText = venta.sunat_mensaje
      || (sunatEstado === 'interno' ? 'Comprobante aún no enviado a SUNAT.' : '');
    const sunatStatusClass = sunatEstado === 'aceptado' ? 'is-accepted' : sunatEstado === 'rechazado' || sunatEstado === 'error' ? 'is-error' : 'is-pending';

    container.querySelector('#boletaDocument').innerHTML = `
      <div class="boleta-header">
        <div class="boleta-company">
          <img src="doc-assets/image2.jpeg" alt="VAP Copier E.I.R.L.">
          <div>
            <strong>VAP COPIER E.I.R.L.</strong>
            <span>RUC: 20614538768</span>
            <span>PJ. LOS CIPRESES MZ. G LT. 20 LOS CASTAÑOS.</span>
            <span>CEL: 974786081 · EMAIL: vitochi1@hotmail.com</span>
          </div>
        </div>
        <div class="boleta-box">
          <span>${tipoTitulo}</span>
          <strong>${escapeHtml(venta.numero)}</strong>
          ${anulada ? '<em class="boleta-void-stamp">ANULADA</em>' : ''}
        </div>
      </div>
      ${showSunatBox ? `<div class="boleta-sunat-status ${sunatStatusClass}">
        <strong>SUNAT: ${escapeHtml(sunatEstado.toUpperCase())}${venta.sunat_codigo ? ` (${escapeHtml(venta.sunat_codigo)})` : ''}</strong>
        ${sunatMessageText ? `<span>${escapeHtml(sunatMessageText)}</span>` : ''}
        ${venta.sunat_hash ? `<small>Hash: ${escapeHtml(venta.sunat_hash)}</small>` : ''}
      </div>` : ''}
      <div class="boleta-meta">
        <div><strong>CLIENTE:</strong> ${escapeHtml(cliente.nombres || 'Cliente general')}</div>
        <div><strong>${factura ? 'RUC' : 'DNI / RUC'}:</strong> ${escapeHtml(cliente.documento && cliente.documento !== '—' ? cliente.documento : '—')}</div>
        <div><strong>FECHA:</strong> ${escapeHtml(fechaTexto)}</div>
        <div><strong>PAGO:</strong> ${escapeHtml(venta.metodo_pago || 'Efectivo')}</div>
      </div>
      <div class="table-wrap"><table class="boleta-items-table">
        <thead><tr><th>CANT.</th><th>DESCRIPCIÓN</th><th>P. UNIT.</th><th>IMPORTE</th></tr></thead>
        <tbody>
          ${(venta.items || []).map(item => `<tr>
            <td>${escapeHtml(item.cantidad)}</td>
            <td>${escapeHtml(item.nombre)}</td>
            <td>${money(item.precio)}</td>
            <td>${money(Number(item.precio) * Number(item.cantidad))}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
      <div class="boleta-totals">
        <div><span>OP. GRAVADA (SUBTOTAL)</span><strong>${money(venta.subtotal)}</strong></div>
        <div><span>IGV (18% INCLUIDO)</span><strong>${money(venta.igv)}</strong></div>
        <div class="boleta-total-row"><span>TOTAL S/.</span><strong>${money(venta.total)}</strong></div>
      </div>
      <p class="boleta-note">${sunatEstado === 'aceptado' ? 'Comprobante electrónico aceptado por SUNAT. Usa "PDF SUNAT" para obtener la representación impresa oficial con código QR.' : 'Comprobante interno de control de venta. Los precios unitarios incluyen IGV (18%).'}</p>`;
    boletaDialog.showModal();
  }
}

function showToast(message, error = false) {
  const toast = document.createElement('div'); toast.className = `toast ${error ? 'error' : ''}`; toast.textContent = message;
  document.querySelector('#toastContainer').appendChild(toast); setTimeout(() => toast.remove(), 4000);
}
