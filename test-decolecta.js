const token = process.env.DECOLECTA_API_TOKEN;

if (!token) {
  console.error('No se encontró DECOLECTA_API_TOKEN.');
  process.exit(2);
}

const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 20000);

try {
  const response = await fetch('https://api.decolecta.com/v1/reniec/dni?numero=46027897', {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`
    },
    signal: controller.signal
  });

  const body = await response.text();
  console.log(`Prueba Decolecta: HTTP ${response.status}`);
  if (!response.ok) console.log(body.slice(0, 500));
  process.exit(response.ok ? 0 : 1);
} catch (error) {
  console.log(error.name === 'AbortError'
    ? 'Prueba Decolecta: excedió 20 segundos'
    : `Prueba Decolecta: ${error.message}`);
  process.exit(1);
} finally {
  clearTimeout(timeout);
}
