import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { loadEnv } from 'vite';
import './check-bundle-budget.mjs';

const config = loadEnv('production', process.cwd(), 'VITE_');
const key = config.VITE_FIREBASE_APP_CHECK_SITE_KEY?.trim();
assert(key && /^[\w-]{20,}$/.test(key), 'Publicación bloqueada. Falta la clave de App Check.');
assert(config.VITE_FIREBASE_PROJECT_ID === 'laparada-26' && config.VITE_USE_FIREBASE_EMULATORS !== 'true',
  'La compilación debe apuntar al proyecto de producción.');
const html = readFileSync('dist/index.html','utf8');
const sw = readFileSync('dist/sw.js','utf8');
const entry = html.match(/src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
assert(sw.includes("'/', '/manifest.webmanifest'") && !sw.includes("match('/index.html'"), 'La PWA no puede guardar redirecciones de navegación.');
assert(entry && sw.includes(entry) && sw.includes('/assets/CajaSinRed-') && sw.includes('/assets/ProtectedApp-')
  && sw.includes('/assets/POSPage-') && !sw.includes('__VERSION__'), 'Manifiesto sin conexión desactualizado.');
const paths = [...sw.split('];')[0].matchAll(/['"](\/[^'"]+)['"]/g)].map(m=>m[1]);
for (const path of paths) assert(statSync('dist'+path).size > 0,'Falta un recurso de la PWA.');
const sources = readdirSync('dist/assets').filter(name=>name.endsWith('.js'))
  .map(name => readFileSync('dist/assets/'+name,'utf8'));
assert(sources.some(code=>code.includes(key) && code.includes('laparada-26')),
  'App Check del artefacto y configuración de producción no coinciden.');
assert(!sources.some(code=>code.includes('demo-local-only')), 'Artefacto de ensayo.');
console.log('Artefacto validado',entry,paths.length,'recursos locales.');
