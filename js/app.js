import { renderInventario } from './modules/inventario.ui.js';
import { renderClientes } from './modules/clientes.ui.js';
import { renderVentas } from './modules/ventas.ui.js';
import { renderContadores } from './modules/contadores.ui.js';
import { renderEquipos } from './modules/equipos.ui.js';
import { apiService } from './services/api.service.js';
import { migracionService } from './services/migracion.service.js';
import { renderProformas } from './modules/proformas.ui.js';

const routes = {
  inventario: { title: 'Inventario', render: renderInventario },
  ventas: { title: 'Ventas', render: renderVentas },
  proformas: { title: 'Proformas', render: renderProformas },
  contadores: { title: 'Contadores', render: renderContadores },
  clientes: { title: 'Clientes', render: renderClientes },
  equipos: { title: 'Equipos', render: renderEquipos }
};

const app = document.querySelector('#app');
const appShell = document.querySelector('#appShell');
const title = document.querySelector('#pageTitle');
const sidebar = document.querySelector('#sidebar');
const logoutButton = document.querySelector('#logoutButton');
const backupButton = document.querySelector('#backupButton');
const importBackupButton = document.querySelector('#importBackupButton');
const backupFileInput = document.querySelector('#backupFileInput');

function setAuthMode(enabled) {
  appShell.classList.toggle('auth-mode', enabled);
}

async function router() {
  await apiService.initialize();
  if (apiService.requireRemote && !apiService.configured) {
    setAuthMode(true);
    sidebar.hidden = true;
    logoutButton.hidden = true;
    backupButton.hidden = true;
    importBackupButton.hidden = true;
    title.textContent = 'Configuración requerida';
    app.innerHTML = '<section class="panel"><h2>La aplicación aún no está conectada a la base de datos</h2><p>Configura SUPABASE_URL y SUPABASE_ANON_KEY en el servidor de alojamiento. No se usarán datos locales en modo remoto.</p></section>';
    return;
  }
  if (apiService.configured && !(await apiService.ensureAuthenticated())) {
    const expiredByIdle = apiService.idleExpired;
    apiService.idleExpired = false;
    renderLogin(expiredByIdle ? 'Tu sesión se cerró por 15 minutos de inactividad. Inicia sesión nuevamente.' : '');
    return;
  }

  sidebar.hidden = false;
  setAuthMode(false);
  if (apiService.configured) {
    apiService.startIdleMonitor(reason => {
      renderLogin(reason === 'idle'
        ? 'Tu sesión se cerró por 15 minutos de inactividad. Inicia sesión nuevamente.'
        : 'Tu sesión se cerró en otra pestaña. Inicia sesión nuevamente.');
    });
  }
  logoutButton.hidden = !apiService.configured;
  backupButton.hidden = apiService.configured;
  importBackupButton.hidden = !apiService.configured;
  const routeName = location.hash.replace('#', '') || 'inventario';
  const route = routes[routeName] || routes.inventario;
  title.textContent = route.title;
  document.querySelectorAll('[data-route]').forEach(link => link.classList.toggle('active', link.dataset.route === (routes[routeName] ? routeName : 'inventario')));
  app.innerHTML = '<div class="loading"><span></span><p>Cargando...</p></div>';
  sidebar.classList.remove('open');
  try {
    await route.render(app);
  } catch (error) {
    if (apiService.configured && !apiService.authenticated) renderLogin('La sesión venció. Vuelve a iniciar sesión.');
    else app.innerHTML = `<div class="empty-state">Error al cargar el módulo: ${escapeHtml(error.message)}</div>`;
  }
}

function renderLogin(message = '') {
  setAuthMode(true);
  sidebar.hidden = true;
  logoutButton.hidden = true;
  backupButton.hidden = true;
  importBackupButton.hidden = true;
  title.textContent = 'Iniciar sesión';
  app.innerHTML = `
    <section class="auth-panel panel">
      <p class="eyebrow">VAP Copier · acceso seguro</p>
      <h2>Iniciar sesión</h2>
      <p>Ingresa con la cuenta autorizada para ver los datos compartidos.</p>
      ${message ? `<div class="auth-error" role="alert">${escapeHtml(message)}</div>` : ''}
      <form id="loginForm" class="auth-form">
        <label>Correo electrónico<input name="email" type="email" autocomplete="username" required></label>
        <label>Contraseña<input name="password" type="password" autocomplete="current-password" required></label>
        <button type="submit" class="primary-button">Ingresar</button>
      </form>
    </section>`;
  app.querySelector('#loginForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true; button.textContent = 'Verificando…';
    try {
      await apiService.signIn(form.elements.email.value.trim(), form.elements.password.value);
      await router();
    } catch (error) {
      renderLogin(error.message || 'No se pudo iniciar sesión.');
    }
  });
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>\'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
}

document.querySelector('#menuButton').addEventListener('click', () => sidebar.classList.toggle('open'));
logoutButton.addEventListener('click', async () => { await apiService.signOut(); await router(); });
backupButton.addEventListener('click', () => {
  try {
    const total = migracionService.descargarRespaldo();
    if (total) showToast('Respaldo local descargado. Contiene datos de clientes y ventas; guárdalo en un lugar seguro.');
    else showToast('No se encontraron datos locales para exportar.');
  } catch (error) { showToast(error.message || 'No se pudo crear el respaldo', true); }
});
importBackupButton.addEventListener('click', () => backupFileInput.click());
backupFileInput.addEventListener('change', async () => {
  const file = backupFileInput.files?.[0];
  if (!file) return;
  if (!window.confirm('Se combinarán los datos del respaldo con la nube. No se reemplazarán los registros existentes. ¿Continuar?')) {
    backupFileInput.value = '';
    return;
  }
  try {
    const backup = JSON.parse(await file.text());
    const count = await migracionService.importarRespaldo(backup);
    showToast(`Respaldo importado: ${count} registros procesados.`);
    await router();
  } catch (error) {
    showToast(error.message || 'No se pudo importar el respaldo', true);
  } finally { backupFileInput.value = ''; }
});
window.addEventListener('hashchange', router);
router();

function showToast(message, error = false) {
  const toast = document.createElement('div');
  toast.className = `toast ${error ? 'error' : ''}`;
  toast.textContent = message;
  document.querySelector('#toastContainer').appendChild(toast);
  setTimeout(() => toast.remove(), 5000);
}
