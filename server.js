const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8080);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg'
};

const round2 = value => Number(Number(value || 0).toFixed(2));
const round6 = value => Number(Number(value || 0).toFixed(6));

function providerUrl(template, number) {
  if (!template) return '';
  return template.includes('{numero}')
    ? template.replaceAll('{numero}', number)
    : `${template.replace(/\/$/, '')}/${number}`;
}

function splitName(value) {
  const parts = String(value || '').trim().split(/\s+/);
  return {
    nombres: parts.slice(0, Math.max(1, parts.length - 2)).join(' ') || value,
    apellidos: parts.slice(Math.max(1, parts.length - 2)).join(' ') || ''
  };
}

function normalizeDocument(tipo, data, numero) {
  if (tipo === 'dni') {
    const names = data.nombres_completos || data.nombre_completo || data.full_name || data.nombre || data.nombres || '';
    const parted = splitName(names);
    const apellidoPaterno = data.apellidoPaterno || data.apellido_paterno || data.first_last_name || '';
    const apellidoMaterno = data.apellidoMaterno || data.apellido_materno || data.second_last_name || '';
    return {
      tipo_documento: 'DNI',
      numero: data.dni || data.document_number || data.numero_documento || numero,
      nombres: data.nombres || data.first_name || data.name || parted.nombres,
      apellidos: apellidoPaterno || apellidoMaterno
        ? `${apellidoPaterno} ${apellidoMaterno}`.trim()
        : data.apellidos || parted.apellidos
    };
  }
  return {
    tipo_documento: 'RUC',
    numero: data.ruc || data.numero_documento || numero,
    razon_social: data.razonSocial || data.razon_social || data.nombre || data.nombre_o_razon_social || data.business_name || '',
    estado: data.estado || data.estado_contribuyente || data.state || '',
    condicion: data.condicion || data.condicion_domicilio || data.condition || '',
    direccion: data.direccion || data['dirección'] || '',
    departamento: data.departamento || '',
    provincia: data.provincia || '',
    distrito: data.distrito || '',
    ubigeo: data.ubigeo || ''
  };
}

async function consultarDocumento(tipo, numero) {
  const isDni = tipo === 'dni';
  const expectedLength = isDni ? 8 : 11;
  if (!new RegExp(`^\\d{${expectedLength}}$`).test(numero)) {
    throw Object.assign(new Error(`El ${tipo.toUpperCase()} debe tener ${expectedLength} dígitos`), { status: 400 });
  }

  const provider = String(process.env.DOCUMENT_PROVIDER || (process.env.NODE_ENV === 'production' ? 'apisperu' : 'mock')).toLowerCase();
  if (!provider) {
    throw Object.assign(new Error('El proveedor de consultas no está configurado'), { status: 503 });
  }
  if (provider === 'mock') {
    await new Promise(resolve => setTimeout(resolve, 350));
    if (isDni) return normalizeDocument('dni', {
      nombres: 'JUAN CARLOS', apellidoPaterno: 'DEMO', apellidoMaterno: 'PRUEBA', dni: numero
    }, numero);
    return normalizeDocument('ruc', {
      razonSocial: 'EMPRESA DE PRUEBA SAC',
      ruc: numero,
      estado: 'ACTIVO',
      condicion: 'HABIDO',
      direccion: 'PJ. LOS CIPRESES MZ. G LT. 20',
      departamento: 'MADRE DE DIOS',
      provincia: 'TAMBOPATA',
      distrito: 'TAMBOPATA',
      ubigeo: '170101'
    }, numero);
  }

  let url;
  let headers = { Accept: 'application/json' };

  if (provider === 'apisperu') {
    const token = process.env.APISPERU_DNI_RUC_TOKEN
      || process.env.APISPERU_TOKEN
      || (isDni ? process.env.RENIEC_API_TOKEN : process.env.SUNAT_API_TOKEN);
    if (!token) {
      throw Object.assign(new Error('Configure APISPERU_DNI_RUC_TOKEN para realizar consultas de DNI/RUC'), { status: 503 });
    }
    url = `https://dniruc.apisperu.com/api/v1/${isDni ? 'dni' : 'ruc'}/${numero}?token=${encodeURIComponent(token)}`;
  } else {
    const template = isDni
      ? process.env.APIPERU_DNI_URL || process.env.RENIEC_API_URL
      : process.env.APIPERU_RUC_URL || process.env.SUNAT_API_URL;
    const token = isDni
      ? process.env.APIPERU_DNI_TOKEN || process.env.APIPERU_TOKEN || process.env.RENIEC_API_TOKEN
      : process.env.APIPERU_RUC_TOKEN || process.env.APIPERU_TOKEN || process.env.SUNAT_API_TOKEN;
    if (!template || !token) {
      throw Object.assign(new Error('Configure la URL y el token de la API REST para realizar consultas reales'), { status: 503 });
    }
    url = providerUrl(template, numero);
    headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  let response;
  try {
    response = await fetch(url, { signal: controller.signal, headers });
  } catch (error) {
    throw Object.assign(new Error(error.name === 'AbortError' ? 'La consulta al proveedor excedió el tiempo límite' : 'No fue posible conectar con el proveedor'), { status: 502 });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    let message = 'No se encontró información para el documento o el proveedor rechazó la consulta';
    try {
      const detail = await response.json();
      message = detail.message || detail.error || message;
    } catch {}
    throw Object.assign(new Error(message), { status: response.status });
  }

  const data = await response.json();
  const payload = Array.isArray(data) ? data[0] : data?.data || data;
  if (!payload || payload.success === false) {
    throw Object.assign(new Error(payload?.message || 'No se encontró información para el documento'), { status: 404 });
  }
  return normalizeDocument(tipo, payload, numero);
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

function amountInWords(value) {
  const amount = round2(value);
  const whole = Math.floor(amount);
  const cents = Math.round((amount - whole) * 100).toString().padStart(2, '0');
  const words = integerInWords(whole).replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
  return `SON ${words.toUpperCase()} Y ${cents}/100 SOLES`;
}

function formatLimaIsoDate(dateInput) {
  const date = dateInput ? new Date(dateInput) : new Date();
  const valid = Number.isNaN(date.getTime()) ? new Date() : date;
  const lima = new Date(valid.getTime() - 5 * 60 * 60 * 1000);
  return `${lima.toISOString().slice(0, 19)}-05:00`;
}

function buildApisPeruInvoicePayload(venta) {
  if (!venta || typeof venta !== 'object') {
    throw Object.assign(new Error('Datos de comprobante inválidos'), { status: 400 });
  }
  const items = Array.isArray(venta.items) ? venta.items : [];
  if (!items.length) {
    throw Object.assign(new Error('El comprobante debe incluir al menos un producto'), { status: 400 });
  }

  const numeroRaw = String(venta.numero || '').trim().toUpperCase();
  const isFactura = venta.tipo_comprobante === 'factura' || numeroRaw.startsWith('F');
  const tipoDoc = isFactura ? '01' : '03';
  const match = numeroRaw.match(/^([BF][A-Z0-9]{3})-(\d+)$/);
  const serie = match ? match[1] : (isFactura ? 'F001' : 'B001');
  const correlativo = match ? String(Number(match[2]) || 1) : '1';

  const details = items.map((item, index) => {
    const cantidad = Number(item.cantidad || 0);
    const mtoPrecioUnitario = round2(item.precio);
    if (!Number.isFinite(cantidad) || cantidad <= 0 || !Number.isFinite(mtoPrecioUnitario) || mtoPrecioUnitario < 0) {
      throw Object.assign(new Error(`Cantidad o precio inválido en "${item.nombre || `ítem ${index + 1}`}"`), { status: 400 });
    }
    const lineTotal = round2(mtoPrecioUnitario * cantidad);
    const mtoValorVenta = round2(lineTotal / 1.18);
    const igv = round2(lineTotal - mtoValorVenta);
    const mtoValorUnitario = round6(mtoPrecioUnitario / 1.18);
    return {
      codProducto: String(item.codigo || item.id || `P${String(index + 1).padStart(3, '0')}`).slice(0, 30),
      unidad: String(item.unidad || 'NIU'),
      descripcion: String(item.nombre || item.descripcion || 'Producto'),
      cantidad,
      mtoValorUnitario,
      mtoValorVenta,
      mtoBaseIgv: mtoValorVenta,
      porcentajeIgv: 18,
      igv,
      tipAfeIgv: '10',
      totalImpuestos: igv,
      mtoPrecioUnitario
    };
  });

  const mtoOperGravadas = round2(details.reduce((sum, d) => sum + d.mtoValorVenta, 0));
  const mtoIGV = round2(details.reduce((sum, d) => sum + d.igv, 0));
  const mtoImpVenta = round2(mtoOperGravadas + mtoIGV);

  const cliente = venta.cliente || {};
  const numDoc = String(cliente.documento || '').replace(/\D/g, '');
  let clientTipoDoc = '0';
  let clientNumDoc = '00000000';
  if (isFactura) {
    if (numDoc.length !== 11) {
      throw Object.assign(new Error('La factura electrónica requiere un cliente con RUC de 11 dígitos'), { status: 400 });
    }
    clientTipoDoc = '6';
    clientNumDoc = numDoc;
  } else if (numDoc.length === 11) {
    clientTipoDoc = '6';
    clientNumDoc = numDoc;
  } else if (numDoc.length === 8) {
    clientTipoDoc = '1';
    clientNumDoc = numDoc;
  } else if (mtoImpVenta >= 700) {
    throw Object.assign(new Error('Las boletas desde S/ 700 requieren DNI o RUC del cliente'), { status: 400 });
  }

  const clientAddress = cliente.direccion
    ? {
      direccion: String(cliente.direccion),
      departamento: String(cliente.departamento || process.env.COMPANY_DEPARTAMENTO || 'MADRE DE DIOS'),
      provincia: String(cliente.provincia || process.env.COMPANY_PROVINCIA || 'TAMBOPATA'),
      distrito: String(cliente.distrito || process.env.COMPANY_DISTRITO || 'TAMBOPATA'),
      ubigeo: String(cliente.ubigeo || process.env.COMPANY_UBIGEO || '170101')
    }
    : undefined;

  return {
    ublVersion: '2.1',
    tipoOperacion: '0101',
    tipoDoc,
    serie,
    correlativo,
    fechaEmision: formatLimaIsoDate(venta.fecha),
    formaPago: {
      moneda: 'PEN',
      tipo: 'Contado'
    },
    tipoMoneda: 'PEN',
    client: {
      tipoDoc: clientTipoDoc,
      numDoc: clientNumDoc,
      rznSocial: String(cliente.nombres || 'CLIENTE GENERAL').trim().toUpperCase(),
      ...(clientAddress ? { address: clientAddress } : {})
    },
    company: {
      ruc: process.env.COMPANY_RUC || '20614538768',
      razonSocial: process.env.COMPANY_RAZON_SOCIAL || 'VAP COPIER E.I.R.L.',
      nombreComercial: process.env.COMPANY_NOMBRE_COMERCIAL || 'VAP COPIER',
      address: {
        ubigeo: process.env.COMPANY_UBIGEO || '170101',
        departamento: process.env.COMPANY_DEPARTAMENTO || 'MADRE DE DIOS',
        provincia: process.env.COMPANY_PROVINCIA || 'TAMBOPATA',
        distrito: process.env.COMPANY_DISTRITO || 'TAMBOPATA',
        direccion: process.env.COMPANY_DIRECCION || 'PJ. LOS CIPRESES MZ. G LT. 20 LOS CASTAÑOS.'
      }
    },
    mtoOperGravadas,
    mtoIGV,
    totalImpuestos: mtoIGV,
    valorVenta: mtoOperGravadas,
    subTotal: mtoImpVenta,
    mtoImpVenta,
    details,
    legends: [
      {
        code: '1000',
        value: amountInWords(mtoImpVenta)
      }
    ]
  };
}

async function callApisPeruFacturacion(endpoint, payload, expectBinary = false) {
  const token = process.env.APISPERU_FACTURACION_TOKEN;
  if (!token) {
    throw Object.assign(new Error('Configure APISPERU_FACTURACION_TOKEN para emitir comprobantes electrónicos'), { status: 503 });
  }
  const baseUrl = (process.env.APISPERU_FACTURACION_URL || 'https://facturacion.apisperu.com/api/v1').replace(/\/$/, '');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  let response;
  try {
    response = await fetch(`${baseUrl}/${endpoint}`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: expectBinary ? '*/*' : 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });
  } catch (error) {
    throw Object.assign(new Error(error.name === 'AbortError' ? 'APIsPERU Facturación excedió el tiempo límite' : 'No fue posible conectar con APIsPERU Facturación'), { status: 502 });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    let message = `APIsPERU Facturación respondió con HTTP ${response.status}`;
    try {
      const text = await response.text();
      if (text) {
        try {
          const detail = JSON.parse(text);
          message = detail.message || detail.error?.message || detail.error || message;
        } catch {
          message = text.slice(0, 300);
        }
      }
    } catch {}
    throw Object.assign(new Error(message), { status: response.status });
  }

  if (expectBinary) {
    const contentType = response.headers.get('content-type') || '';
    const buffer = Buffer.from(await response.arrayBuffer());
    return { buffer, contentType };
  }

  return response.json();
}

function readJsonBody(request, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('El cuerpo de la solicitud es demasiado grande'), { status: 413 }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) { resolve({}); return; }
      try { resolve(JSON.parse(raw)); }
      catch { reject(Object.assign(new Error('JSON inválido en la solicitud'), { status: 400 })); }
    });
    request.on('error', () => reject(Object.assign(new Error('Error leyendo la solicitud'), { status: 400 })));
  });
}

function sendJson(response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(payload));
}

async function isAuthenticated(request) {
  if (String(process.env.REQUIRE_REMOTE_DATA || '').toLowerCase() !== 'true') return true;
  const authorization = request.headers.authorization;
  const supabaseUrl = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!authorization?.startsWith('Bearer ') || !supabaseUrl || !anonKey) return false;
  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: authorization }
    });
    return response.ok;
  } catch {
    return false;
  }
}

function serveStatic(request, response) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { sendJson(response, 400, { error: 'Ruta inválida' }); return; }
  if (pathname === '/') pathname = '/index.html';
  const filePath = path.resolve(ROOT, `.${pathname}`);
  if (!filePath.startsWith(ROOT + path.sep)) { sendJson(response, 403, { error: 'Acceso denegado' }); return; }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      fs.readFile(path.join(ROOT, 'index.html'), (fallbackError, fallback) => {
        if (fallbackError) sendJson(response, 404, { error: 'Archivo no encontrado' });
        else {
          response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          response.end(fallback);
        }
      });
      return;
    }
    response.writeHead(200, { 'Content-Type': MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    response.end(content);
  });
}

const server = http.createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/api/config') {
    sendJson(response, 200, {
      supabaseUrl: process.env.SUPABASE_URL || '',
      supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
      requireRemoteData: String(process.env.REQUIRE_REMOTE_DATA || '').toLowerCase() === 'true',
      facturacionEnabled: Boolean(process.env.APISPERU_FACTURACION_TOKEN)
    });
    return;
  }

  const docMatch = pathname.match(/^\/api\/documentos\/(dni|ruc)\/([0-9]+)$/);
  if (docMatch) {
    if (!await isAuthenticated(request)) {
      sendJson(response, 401, { error: 'Inicia sesión para consultar documentos' });
      return;
    }
    try { sendJson(response, 200, await consultarDocumento(docMatch[1], docMatch[2])); }
    catch (error) { sendJson(response, error.status || 502, { error: error.message }); }
    return;
  }

  if (request.method === 'POST' && pathname === '/api/facturacion/emitir') {
    if (!await isAuthenticated(request)) {
      sendJson(response, 401, { error: 'Inicia sesión para emitir comprobantes electrónicos' });
      return;
    }
    try {
      const { venta } = await readJsonBody(request);
      const invoicePayload = buildApisPeruInvoicePayload(venta);
      const result = await callApisPeruFacturacion('invoice/send', invoicePayload, false);
      const sunatResponse = result?.sunatResponse || {};
      const cdrResponse = sunatResponse.cdrResponse || {};
      const accepted = Boolean(sunatResponse.success && cdrResponse.accepted !== false);
      const codigo = cdrResponse.code || sunatResponse.error?.code || '';
      const mensaje = cdrResponse.description || sunatResponse.error?.message || result?.message || (accepted ? 'Comprobante aceptado por SUNAT' : 'Comprobante rechazado por SUNAT');
      sendJson(response, 200, {
        ok: accepted,
        sunat_estado: accepted ? 'aceptado' : 'rechazado',
        sunat_codigo: String(codigo),
        sunat_mensaje: String(mensaje),
        sunat_hash: String(result?.hash || sunatResponse.hash || ''),
        sunat_notas: Array.isArray(cdrResponse.notes) ? cdrResponse.notes : []
      });
    } catch (error) {
      sendJson(response, error.status || 502, { error: error.message });
    }
    return;
  }

  if (request.method === 'POST' && (pathname === '/api/facturacion/pdf' || pathname === '/api/facturacion/xml')) {
    if (!await isAuthenticated(request)) {
      sendJson(response, 401, { error: 'Inicia sesión para descargar comprobantes electrónicos' });
      return;
    }
    const formato = pathname.endsWith('/pdf') ? 'pdf' : 'xml';
    try {
      const { venta } = await readJsonBody(request);
      const invoicePayload = buildApisPeruInvoicePayload(venta);
      const { buffer, contentType } = await callApisPeruFacturacion(`invoice/${formato}`, invoicePayload, true);
      const defaultType = formato === 'pdf' ? 'application/pdf' : 'application/xml; charset=utf-8';
      const safeName = String(venta?.numero || 'comprobante').replace(/[^A-Za-z0-9_-]/g, '');
      response.writeHead(200, {
        'Content-Type': contentType || defaultType,
        'Content-Disposition': `inline; filename="${safeName}.${formato}"`,
        'Cache-Control': 'no-store'
      });
      response.end(buffer);
    } catch (error) {
      sendJson(response, error.status || 502, { error: error.message });
    }
    return;
  }

  serveStatic(request, response);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`VAP Copier disponible en http://localhost:${PORT}`);
});
