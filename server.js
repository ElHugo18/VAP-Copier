const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8080);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg'
};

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
      numero: data.document_number || data.numero_documento || numero,
      nombres: data.nombres || data.first_name || data.name || parted.nombres,
      apellidos: apellidoPaterno || apellidoMaterno
        ? `${apellidoPaterno} ${apellidoMaterno}`.trim()
        : data.apellidos || parted.apellidos
    };
  }
  return {
    tipo_documento: 'RUC',
    numero: data.numero_documento || data.ruc || numero,
    razon_social: data.razon_social || data.razonSocial || data.nombre || data.nombre_o_razon_social || data.business_name || '',
    estado: data.estado || data.estado_contribuyente || data.state || '',
    condicion: data.condicion || data.condicion_domicilio || data.condition || '',
    direccion: data.direccion || data.dirección || ''
  };
}

async function consultarDocumento(tipo, numero) {
  const isDni = tipo === 'dni';
  const expectedLength = isDni ? 8 : 11;
  if (!new RegExp(`^\\d{${expectedLength}}$`).test(numero)) {
    throw Object.assign(new Error(`El ${tipo.toUpperCase()} debe tener ${expectedLength} dígitos`), { status: 400 });
  }

  const provider = String(process.env.DOCUMENT_PROVIDER || (process.env.NODE_ENV === 'production' ? '' : 'mock')).toLowerCase();
  if (!provider) {
    throw Object.assign(new Error('El proveedor de consultas no está configurado'), { status: 503 });
  }
  if (provider === 'mock') {
    await new Promise(resolve => setTimeout(resolve, 350));
    if (isDni) return normalizeDocument('dni', {
      first_name: 'JUAN CARLOS', first_last_name: 'DEMO', second_last_name: 'PRUEBA', document_number: numero
    }, numero);
    return normalizeDocument('ruc', {
      razon_social: 'EMPRESA DE PRUEBA SAC', numero_documento: numero, estado: 'ACTIVO', condicion: 'HABIDO'
    }, numero);
  }

  let template;
  let token;

  if (provider === 'decolecta') {
    template = isDni
      ? 'https://api.decolecta.com/v1/reniec/dni?numero={numero}'
      : 'https://api.decolecta.com/v1/sunat/ruc?numero={numero}';
    token = process.env.DECOLECTA_API_TOKEN || process.env.DECOLECTA_TOKEN;
  } else {
    template = isDni
      ? process.env.APIPERU_DNI_URL || process.env.RENIEC_API_URL
      : process.env.APIPERU_RUC_URL || process.env.SUNAT_API_URL;
    token = isDni
      ? process.env.APIPERU_DNI_TOKEN || process.env.APIPERU_TOKEN || process.env.RENIEC_API_TOKEN
      : process.env.APIPERU_RUC_TOKEN || process.env.APIPERU_TOKEN || process.env.SUNAT_API_TOKEN;
  }

  if (!token) {
    throw Object.assign(new Error(`Configure el token de ${provider === 'decolecta' ? 'Decolecta' : 'la API REST'} para realizar consultas reales`), { status: 503 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  let response;
  try {
    response = await fetch(providerUrl(template, numero), {
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`
      }
    });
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
  const payload = Array.isArray(data) ? data[0] : data.data || data;
  return normalizeDocument(tipo, payload, numero);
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
      requireRemoteData: String(process.env.REQUIRE_REMOTE_DATA || '').toLowerCase() === 'true'
    });
    return;
  }
  const match = pathname.match(/^\/api\/documentos\/(dni|ruc)\/([0-9]+)$/);
  if (match) {
    if (!await isAuthenticated(request)) {
      sendJson(response, 401, { error: 'Inicia sesión para consultar documentos' });
      return;
    }
    try { sendJson(response, 200, await consultarDocumento(match[1], match[2])); }
    catch (error) { sendJson(response, error.status || 502, { error: error.message }); }
    return;
  }
  serveStatic(request, response);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`VAP Copier disponible en http://localhost:${PORT}`);
});
