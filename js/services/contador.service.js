import { apiService } from './api.service.js';

const STORAGE_KEY = 'vap_copier_contadores';
export const MESES = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
const DB_FIELDS = {
  clienteNombre: 'cliente_nombre', numeroInforme: 'numero_informe', mesPrincipal: 'mes_principal',
  numeroSerie: 'numero_serie', fechaInforme: 'fecha_informe', fechaTexto: 'fecha_texto',
  asuntoPrimera: 'asunto_primera', asuntoSegunda: 'asunto_segunda', pieNombre: 'pie_nombre',
  pieRuc: 'pie_ruc', pieCci: 'pie_cci', pieDireccion: 'pie_direccion', pieCelular: 'pie_celular',
  pieEmail: 'pie_email', fechaCreacion: 'fecha_creacion', anio: 'año'
};

function toDatabase(informe) {
  return Object.fromEntries(Object.entries(informe).map(([key, value]) => [DB_FIELDS[key] || key, value]));
}

function fromDatabase(informe) {
  return Object.fromEntries(Object.entries(informe).map(([key, value]) => {
    const uiKey = Object.keys(DB_FIELDS).find(field => DB_FIELDS[field] === key) || key;
    return [uiKey, value];
  }));
}

export class ContadorService {
  crearMeses() {
    return MESES.map(nombre => ({ nombre, contadorInicial: '', contadorFinal: '', consumidas: 0 }));
  }

  calcularConsumo(mes) {
    const inicial = Number(mes.contadorInicial || 0);
    const final = Number(mes.contadorFinal || 0);
    return final >= inicial ? final - inicial : 0;
  }

  calcularTotales(informe) {
    const meses = informe.meses || [];
    const mesPrincipal = String(informe.mesPrincipal || '').toUpperCase();
    const mesActual = mesPrincipal ? meses.find(mes => String(mes.nombre).toUpperCase() === mesPrincipal) : null;
    const total = mesActual
      ? this.calcularConsumo(mesActual)
      : meses.reduce((sum, mes) => sum + this.calcularConsumo(mes), 0);
    const tarifa = Number(informe.tarifa || 0.05);
    return { total, tarifa, importe: Number((total * tarifa).toFixed(2)) };
  }

  async listar() {
    if (apiService.configured) return (await apiService.get('informes_contadores', '?select=*&order=fecha_creacion.desc')).map(fromDatabase);
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  }

  async guardar(informe) {
    const registro = {
      ...informe,
      id: informe.id || crypto.randomUUID(),
      tarifa: Number(informe.tarifa || 0.05),
      fechaCreacion: informe.fechaCreacion || new Date().toISOString()
    };
    if (apiService.configured) {
      const body = toDatabase(registro);
      const result = informe.id
        ? await apiService.put('informes_contadores', informe.id, body)
        : await apiService.post('informes_contadores', body);
      return result?.[0] ? fromDatabase(result[0]) : registro;
    }
    const informes = await this.listar();
    const index = informes.findIndex(item => item.id === registro.id);
    if (index >= 0) informes[index] = registro;
    else informes.unshift(registro);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(informes));
    return registro;
  }

  async eliminar(id) {
    if (apiService.configured) return apiService.delete('informes_contadores', id);
    const informes = (await this.listar()).filter(item => item.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(informes));
  }
}

export const contadorService = new ContadorService();
