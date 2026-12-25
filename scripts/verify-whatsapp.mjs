// Comprobaciones de lectura contra la revisión activa, fuera de las trazas de Playwright.
import { randomUUID } from 'node:crypto';
import firebase from 'firebase-tools';

const options = { project: 'laparada-26', nonInteractive: true };
const webhook = 'https://us-central1-laparada-26.cloudfunctions.net/whatsappWebhook';
const logger = firebase.logger.logger;
logger.silent = true;

// La API programática de functions:secrets:access entrega el valor a logger.info.
// Capturarlo en memoria evita que el CLI escriba stdout o firebase-debug.log.
async function readBinding(fn, name) {
  const version = fn.secretEnvironmentVariables.find((item) => item.secret === name)?.version;
  if (!/^\d+$/.test(version)) throw new Error('Versión de secreto no disponible');
  const info = logger.info;
  let value;
  try {
    logger.info = (message) => { value = message; };
    await firebase.functions.secrets.access(`${name}@${version}`, { ...options });
  } finally {
    logger.info = info;
  }
  if (typeof value !== 'string' || !value.trim() || /[\r\n]/.test(value.trim())) {
    throw new Error('Valor no disponible');
  }
  return value.trim();
}

async function get(url, headers = {}) {
  return fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(15000) });
}

async function checkWebhook(fn) {
  const challenge = randomUUID();
  const url = new URL(webhook);
  url.searchParams.set('hub.mode', 'subscribe');
  url.searchParams.set('hub.verify_token', await readBinding(fn, 'WHATSAPP_WEBHOOK_VERIFY_TOKEN'));
  url.searchParams.set('hub.challenge', challenge);
  const response = await get(url);
  return { ok: response.status === 200 && await response.text() === challenge, status: response.status };
}

async function checkPhone(fn) {
  const { WHATSAPP_API_VERSION: version, WHATSAPP_PHONE_NUMBER_ID: id } = fn.environmentVariables;
  if (!/^v\d+\.\d+$/.test(version) || !/^\d+$/.test(id)) throw new Error('Parámetros no válidos');
  const token = await readBinding(fn, 'WHATSAPP_ACCESS_TOKEN');
  const response = await get(`https://graph.facebook.com/${version}/${id}?fields=id`, {
    Authorization: `Bearer ${token}`,
  });
  const data = await response.json();
  return { ok: response.ok && data.id === id, status: response.status, code: data.error?.code };
}

async function report(label, check, fn) {
  try {
    const { ok, status, code } = await check(fn);
    if (!ok) process.exitCode = 1;
    const detail = Number.isInteger(code) ? `, código ${code}` : '';
    console.log(`${label} · ${ok ? 'Verificado' : 'Falló'} (HTTP ${status}${detail})`);
  } catch {
    // Las excepciones de red pueden contener cabeceras, parámetros o la URL del desafío.
    process.exitCode = 1;
    console.error(`${label} · No se pudo verificar. Revisa configuración, permisos y conexión.`);
  }
}

try {
  const functions = await firebase.functions.list({ ...options });
  const fn = functions.find((item) => item.id === 'whatsappWebhook' && item.region === 'us-central1');
  if (fn?.state !== 'ACTIVE' || fn.environmentVariables.WHATSAPP_NEGOCIO_ID !== 'laparada') {
    throw new Error('Webhook no disponible');
  }
  await report('Desafío del webhook', checkWebhook, fn);
  await report('Número en Meta', checkPhone, fn);
} catch {
  process.exitCode = 1;
  console.error('No se pudo confirmar la función activa del negocio en Firebase.');
}
