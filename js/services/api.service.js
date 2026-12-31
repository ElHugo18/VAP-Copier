import { ENV } from '../config/env.js';

const SESSION_KEY = 'vap_copier_auth_session';
const LAST_ACTIVITY_KEY = 'vap_copier_last_activity';
const SESSION_IDLE_TIMEOUT_MS = 15 * 60 * 1000;

export class ApiService {
  constructor() {
    this.baseUrl = ENV.SUPABASE_URL;
    this.apiKey = ENV.SUPABASE_ANON_KEY;
    this.requireRemote = ENV.REQUIRE_REMOTE_DATA;
    this.facturacionEnabled = false;
    this.initialized = false;
    this.session = this.readSession();
    this.idleTimer = null;
    this.lastActivityAt = Number(localStorage.getItem(LAST_ACTIVITY_KEY)) || 0;
    this.idleTimeoutCallback = null;
    this.activityListeners = null;
    this.idleExpired = false;
  }

  get configured() {
    return Boolean(this.baseUrl && this.apiKey);
  }

  get authenticated() {
    return Boolean(this.session?.access_token);
  }

  async ensureAuthenticated() {
    if (!this.authenticated) return false;
    if (!this.lastActivityAt) this.recordActivity(true);
    if (Date.now() - this.lastActivityAt >= SESSION_IDLE_TIMEOUT_MS) {
      this.idleExpired = true;
      this.clearSession();
      return false;
    }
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
        this.facturacionEnabled = Boolean(config.facturacionEnabled);
      }
    } catch {
      // La configuración en env.js permite desarrollo local sin endpoint de configuración.
    }
    this.initialized = true;
  }

  async signIn(email, password) {
    if (!this.configured) throw new Error('La conexión con la base de datos no está configurada.');
    const session = await this.authRequest('token?grant_type=password', { email, password });
    this.idleExpired = false;
    this.saveSession(session);
    this.recordActivity(true);
    return session;
  }

  async signOut() {
    const accessToken = this.session?.access_token;
    this.stopIdleMonitor();
    this.clearSession();
    if (accessToken) {
      try { await this.authRequest('logout', null, accessToken); }
      catch { /* La sesión local ya quedó cerrada aunque no haya conexión. */ }
    }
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
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    this.lastActivityAt = 0;
  }

  startIdleMonitor(onTimeout) {
    if (!this.authenticated) return;
    this.idleTimeoutCallback = onTimeout;
    if (!this.lastActivityAt) this.recordActivity(true);
    if (this.activityListeners) {
      this.scheduleIdleTimeout();
      return;
    }

    const onActivity = () => {
      if (this.authenticated) this.recordActivity();
    };
    const onStorage = event => {
      if (event.key === LAST_ACTIVITY_KEY && event.newValue) {
        this.lastActivityAt = Number(event.newValue) || this.lastActivityAt;
        this.scheduleIdleTimeout();
      } else if (event.key === SESSION_KEY && !event.newValue && this.authenticated) {
        const onSessionClosed = this.idleTimeoutCallback;
        this.stopIdleMonitor();
        this.session = null;
        this.lastActivityAt = 0;
        onSessionClosed?.('signed-out');
      }
    };

    const activityEvents = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'];
    activityEvents.forEach(name => window.addEventListener(name, onActivity, { passive: true }));
    window.addEventListener('storage', onStorage);
    this.activityListeners = { activityEvents, onActivity, onStorage };
    this.scheduleIdleTimeout();
  }

  stopIdleMonitor() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
    if (!this.activityListeners) return;
    const { activityEvents, onActivity, onStorage } = this.activityListeners;
    activityEvents.forEach(name => window.removeEventListener(name, onActivity));
    window.removeEventListener('storage', onStorage);
    this.activityListeners = null;
    this.idleTimeoutCallback = null;
  }

  recordActivity(force = false) {
    const now = Date.now();
    this.lastActivityAt = now;
    if (force || now - Number(localStorage.getItem(LAST_ACTIVITY_KEY) || 0) >= 2000) {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    }
    this.scheduleIdleTimeout();
  }

  scheduleIdleTimeout() {
    if (!this.authenticated || !this.activityListeners) return;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    const elapsed = Date.now() - this.lastActivityAt;
    const remaining = SESSION_IDLE_TIMEOUT_MS - elapsed;
    if (remaining <= 0) {
      this.expireIdleSession();
      return;
    }
    this.idleTimer = setTimeout(() => this.scheduleIdleTimeout(), remaining + 50);
  }

  expireIdleSession() {
    if (!this.authenticated) return;
    const accessToken = this.session.access_token;
    const onTimeout = this.idleTimeoutCallback;
    this.idleExpired = true;
    this.stopIdleMonitor();
    this.clearSession();
    if (accessToken) this.authRequest('logout', null, accessToken).catch(() => {});
    onTimeout?.('idle');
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
