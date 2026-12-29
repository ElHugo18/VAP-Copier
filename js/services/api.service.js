import { ENV } from '../config/env.js';

const SESSION_KEY = 'vap_copier_auth_session';

export class ApiService {
  constructor() {
    this.baseUrl = ENV.SUPABASE_URL;
    this.apiKey = ENV.SUPABASE_ANON_KEY;
    this.requireRemote = ENV.REQUIRE_REMOTE_DATA;
    this.initialized = false;
    this.session = this.readSession();
  }

  get configured() {
    return Boolean(this.baseUrl && this.apiKey);
  }

  get authenticated() {
    return Boolean(this.session?.access_token);
  }

  async ensureAuthenticated() {
    if (!this.authenticated) return false;
    if (this.session.expires_at && this.session.expires_at * 1000 < Date.now() + 30000) {
      return this.refreshSession();
    }
    return true;
  }

  async initialize() {
    if (this.initialized) return;
    try {
      const response = await fetch('/api/config', { cache: 'no-store' });
      if (response.ok) {
        const config = await response.json();
        this.baseUrl = (config.supabaseUrl || this.baseUrl).replace(/\/$/, '');
        this.apiKey = config.supabaseAnonKey || this.apiKey;
        this.requireRemote = Boolean(config.requireRemoteData || this.requireRemote);
      }
    } catch {
      // La configuración en env.js permite desarrollo local sin endpoint de configuración.
    }
    this.initialized = true;
  }

  async signIn(email, password) {
    if (!this.configured) throw new Error('La conexión con la base de datos no está configurada.');
    const session = await this.authRequest('token?grant_type=password', { email, password });
    this.saveSession(session);
    return session;
  }

  async signOut() {
    if (this.session?.access_token) {
      try { await this.authRequest('logout', null, this.session.access_token); }
      catch { /* El token local se revoca incluso si no hay conexión. */ }
      finally { this.clearSession(); }
    } else this.clearSession();
  }

  async authRequest(path, body, accessToken = this.apiKey) {
    const response = await fetch(`${this.baseUrl}/auth/v1/${path}`, {
      method: 'POST',
      headers: {
        apikey: this.apiKey,
        ...(accessToken && accessToken !== this.apiKey ? { Authorization: `Bearer ${accessToken}` } : {}),
        'Content-Type': 'application/json'
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const result = await this.readResponse(response);
    if (!response.ok) throw new Error(result?.msg || result?.message || result?.error_description || result?.error || 'No se pudo iniciar sesión.');
    return result;
  }

  readSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }
    catch { return null; }
  }

  saveSession(session) {
    this.session = session;
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  clearSession() {
    this.session = null;
    localStorage.removeItem(SESSION_KEY);
  }

  async refreshSession() {
    if (!this.session?.refresh_token) {
      this.clearSession();
      return false;
    }
    try {
      const session = await this.authRequest('token?grant_type=refresh_token', { refresh_token: this.session.refresh_token });
      this.saveSession(session);
      return true;
    } catch {
      this.clearSession();
      return false;
    }
  }

  async request(path, options = {}, retry = true) {
    if (!this.configured) throw new Error('API no configurada');
    if (this.session?.expires_at && this.session.expires_at * 1000 < Date.now() + 30000) await this.refreshSession();
    const headers = {
      apikey: this.apiKey,
      Authorization: `Bearer ${this.session?.access_token || this.apiKey}`,
      'Content-Type': 'application/json',
      ...options.headers
    };
    const response = await fetch(`${this.baseUrl}/rest/v1/${path}`, {
      ...options,
      headers
    });
    if (response.status === 401 && retry && this.session?.refresh_token && await this.refreshSession()) {
      return this.request(path, options, false);
    }
    if (!response.ok) {
      const detail = await this.readResponse(response);
      throw new Error(detail?.message || detail?.details || detail?.hint || detail?.error || `Error HTTP ${response.status}`);
    }
    return this.readResponse(response);
  }

  async readResponse(response) {
    if (response.status === 204) return null;
    const text = await response.text();
    if (!text) return null;
    try { return JSON.parse(text); }
    catch { return { message: text }; }
  }

  get(table, params = '') {
    return this.request(`${table}${params}`);
  }

  post(table, body) {
    return this.request(table, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) });
  }

  upsert(table, rows, conflict = 'id') {
    const preference = 'resolution=merge-duplicates,return=representation';
    return this.request(`${table}?on_conflict=${encodeURIComponent(conflict)}`, {
      method: 'POST',
      headers: { Prefer: preference },
      body: JSON.stringify(rows)
    });
  }

  put(table, id, body) {
    return this.request(`${table}?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) });
  }

  delete(table, id) {
    return this.request(`${table}?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  rpc(functionName, body) {
    return this.request(`rpc/${encodeURIComponent(functionName)}`, { method: 'POST', body: JSON.stringify(body) });
  }
}

export const apiService = new ApiService();
