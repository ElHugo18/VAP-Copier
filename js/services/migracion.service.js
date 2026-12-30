import { apiService } from './api.service.js';

const TABLES = {
  clientes: 'vap_copier_clientes',
  inventario: 'vap_copier_inventario',
  equipos: 'vap_copier_equipos',
  alquileres: 'vap_copier_alquileres_equipos',
  servicios: 'vap_copier_servicios',
  proformas: 'vap_copier_proformas',
  ventas: 'vap_copier_ventas',
  informes: 'vap_copier_contadores'
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REPORT_FIELDS = {
  clienteNombre: 'cliente_nombre', numeroInforme: 'numero_informe', mesPrincipal: 'mes_principal',
  numeroSerie: 'numero_serie', fechaInforme: 'fecha_informe', fechaTexto: 'fecha_texto',
  asuntoPrimera: 'asunto_primera', asuntoSegunda: 'asunto_segunda', pieNombre: 'pie_nombre',
  pieRuc: 'pie_ruc', pieCci: 'pie_cci', pieDireccion: 'pie_direccion', pieCelular: 'pie_celular',
  pieEmail: 'pie_email', fechaCreacion: 'fecha_creacion', anio: 'año'
};

function readLocalArray(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    throw new Error(`No se pudo leer el conjunto local ${key}.`);
  }
}

function createIdMap(rows, entity) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('vap_copier_migration_ids') || '{}'); } catch {}
  const ids = new Map();
  rows.forEach((row, index) => {
    const originalId = String(row.id || `__missing_${index}`);
    const mapKey = `${entity}:${originalId}`;
    if (UUID_PATTERN.test(originalId)) ids.set(originalId, originalId);
    else {
      saved[mapKey] ||= crypto.randomUUID();
      ids.set(originalId, saved[mapKey]);
    }
  });
  try {
    localStorage.setItem('vap_copier_migration_ids', JSON.stringify(saved));
  } catch {
    // IDs for this export remain stable in the generated file even if storage is unavailable.
  }
  return ids;
}

function mappedId(map, id) {
  if (!id) return null;
  const key = String(id);
  if (map.has(key)) return map.get(key);
  if (UUID_PATTERN.test(key)) return key;
  const generated = crypto.randomUUID();
  map.set(key, generated);
  return generated;
}

function makeBackupData() {
  const local = Object.fromEntries(Object.entries(TABLES).map(([name, key]) => [name, readLocalArray(key)]));
  const ids = {
    clientes: createIdMap(local.clientes, 'clientes'),
    inventario: createIdMap(local.inventario, 'inventario'),
    equipos: createIdMap(local.equipos, 'equipos'),
    alquileres: createIdMap(local.alquileres, 'alquileres'),
    servicios: createIdMap(local.servicios, 'servicios'),
    proformas: createIdMap(local.proformas, 'proformas'),
    ventas: createIdMap(local.ventas, 'ventas'),
    informes: createIdMap(local.informes, 'informes')
  };

  return {
    clientes: local.clientes.map(item => ({ ...item, id: mappedId(ids.clientes, item.id) })),
    inventario: local.inventario.map(({ alquiler_actual, ...item }) => ({ ...item, id: mappedId(ids.inventario, item.id) })),
    equipos: local.equipos.map(({ alquiler_actual, ...item }) => ({ ...item, id: mappedId(ids.equipos, item.id), numero_serie: item.numero_serie || null })),
    alquileres: local.alquileres.map(item => ({
      ...item,
      id: mappedId(ids.alquileres, item.id),
      equipo_id: mappedId(ids.equipos, item.equipo_id),
      cliente_id: mappedId(ids.clientes, item.cliente_id)
    })),
    servicios: local.servicios.map(item => ({ ...item, id: mappedId(ids.servicios, item.id) })),
    proformas: local.proformas.map(item => ({
      ...item,
      id: mappedId(ids.proformas, item.id),
      cliente_id: mappedId(ids.clientes, item.cliente_id),
      items: (item.items || []).map(line => ({
        ...line,
        producto_id: mappedId(ids.inventario, line.producto_id),
        servicio_id: mappedId(ids.servicios, line.servicio_id)
      }))
    })),
    ventas: local.ventas.map(item => ({
      ...item,
      id: mappedId(ids.ventas, item.id),
      cliente: item.cliente ? { ...item.cliente, id: mappedId(ids.clientes, item.cliente.id) } : {},
      items: (item.items || []).map(producto => ({
        ...producto,
        id: mappedId(ids.inventario, producto.id)
      }))
    })),
    informes: local.informes.map(item => {
      const report = {
        ...item,
        id: mappedId(ids.informes, item.id),
        cliente_id: mappedId(ids.clientes, item.cliente_id),
        equipo_id: mappedId(ids.equipos, item.equipo_id),
        alquiler_equipo_id: mappedId(ids.alquileres, item.alquiler_equipo_id),
        clienteNombre: item.clienteNombre || item.cliente_nombre || 'Cliente anterior',
        anio: Number(item.anio || item.año || new Date().getFullYear()),
        meses: Array.isArray(item.meses) ? item.meses : []
      };
      const databaseReport = Object.fromEntries(Object.entries(report).map(([key, value]) => [REPORT_FIELDS[key] || key, value]));
      return validReport(databaseReport);
    })
  };
}

function validReport(report) {
  const allowed = new Set([
    'id', 'cliente_id', 'equipo_id', 'alquiler_equipo_id', 'cliente_nombre', 'area', 'año', 'marca', 'modelo',
    'numero_serie', 'codigo', 'tarifa', 'meses', 'observaciones', 'creado_por', 'fecha_creacion', 'numero_informe',
    'mes_principal', 'asunto', 'para', 'de', 'fecha_texto', 'fecha_informe', 'asunto_primera', 'asunto_segunda',
    'pie_nombre', 'pie_ruc', 'pie_cci', 'pie_direccion', 'pie_celular', 'pie_email'
  ]);
  const clean = Object.fromEntries(Object.entries(report).filter(([key]) => allowed.has(key)));
  if (!clean.fecha_informe) clean.fecha_informe = null;
  clean.area ||= 'SIN ÁREA';
  clean.marca ||= 'SIN MARCA';
  clean.modelo ||= 'SIN MODELO';
  return clean;
}

export class MigracionService {
  descargarRespaldo() {
    const backup = {
      app: 'vap-copier',
      version: 1,
      exported_at: new Date().toISOString(),
      data: makeBackupData()
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vap-copier-respaldo-${new Date().toISOString().slice(0, 10)}.backup.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return Object.values(backup.data).reduce((total, rows) => total + rows.length, 0);
  }

  async importarRespaldo(backup) {
    if (!apiService.configured || !apiService.authenticated) throw new Error('Inicia sesión en la base cloud antes de importar.');
    if (backup?.app !== 'vap-copier' || backup.version !== 1 || !backup.data) throw new Error('El archivo no es un respaldo compatible de VAP Copier.');
    const data = backup.data;
    const order = [
      ['clientes', 'clientes'], ['inventario', 'inventario'], ['equipos', 'equipos'],
      ['servicios', 'servicios'], ['alquileres', 'alquileres_equipos'], ['ventas', 'ventas'],
      ['informes', 'informes_contadores'], ['proformas', 'proformas']
    ];
    let imported = 0;
    for (const [key, table] of order) {
      const rows = data[key] || [];
      for (let index = 0; index < rows.length; index += 100) {
        const batch = rows.slice(index, index + 100);
        if (batch.length) await apiService.upsert(table, batch);
        imported += batch.length;
      }
    }
    return imported;
  }
}

export const migracionService = new MigracionService();
