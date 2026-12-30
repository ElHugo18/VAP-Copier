import { ENV } from '../config/env.js';
import { apiService } from './api.service.js';

// Consultas DNI (RENIEC) y RUC (SUNAT)
export class DocumentoService {
  async consultar(tipo, numero) {
    const limpio = String(numero).replace(/\D/g, '');
    const longitud = tipo === 'dni' ? 8 : 11;
    if (limpio.length !== longitud) throw new Error(`El ${tipo.toUpperCase()} debe tener ${longitud} dígitos`);

    const baseUrl = tipo === 'dni' ? ENV.RENIEC_PROXY_URL : ENV.SUNAT_PROXY_URL;
    if (baseUrl) {
      await apiService.initialize();
      const headers = apiService.session?.access_token
        ? { Authorization: `Bearer ${apiService.session.access_token}` }
        : {};
      const response = await fetch(`${baseUrl}/${limpio}`, { headers });
      if (!response.ok) {
        let message = 'No se encontró información para el documento';
        try {
          const detail = await response.json();
          message = detail.error || detail.message || message;
        } catch {}
        throw new Error(message);
      }
      return response.json();
    }

    if (ENV.DEMO_MODE) {
      await new Promise(resolve => setTimeout(resolve, 450));
      if (tipo === 'dni') {
        return { tipo_documento: 'DNI', numero: limpio, nombres: 'CLIENTE', apellidos: 'DE DEMOSTRACIÓN' };
      }
      return { tipo_documento: 'RUC', numero: limpio, razon_social: 'EMPRESA DE DEMOSTRACIÓN SAC', estado: 'ACTIVO', condicion: 'HABIDO' };
    }

    throw new Error('Configure el proxy de RENIEC/SUNAT en env.js');
  }
}

export const documentoService = new DocumentoService();
