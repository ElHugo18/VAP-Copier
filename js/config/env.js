// Configuración de API / Supabase

export const ENV = Object.freeze({
  APP_NAME: 'VAP Copier',
  CURRENCY: 'PEN',
  IGV_RATE: 0.18,
  DEMO_MODE: false,

  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  REQUIRE_REMOTE_DATA: false,

  // El servidor Node actúa como proxy para proteger credenciales.
  RENIEC_PROXY_URL: '/api/documentos/dni',
  SUNAT_PROXY_URL: '/api/documentos/ruc'
});
