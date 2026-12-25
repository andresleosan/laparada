// Solo lectura. Valida el mismo artefacto en los dos alojamientos después de publicar.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import './check-publicacion.mjs';

const get = archivo => readFileSync('dist'+archivo);
const worker = get('/sw.js').toString('utf8');
const entry = get('/index.html').toString('utf8').match(/src="(\/assets\/index-[\w-]+\.js)"/)[1];
const assets = [...worker.matchAll(/"(\/assets\/[\w.-]+\.(?:js|css))"/g)].map(m=>m[1]);
assert(assets.includes(entry));
const browser = await chromium.launch();
try {
  for (const baseURL of ['https://laparada.pages.dev','https://laparada-26.web.app']) {
    const context = await browser.newContext({baseURL, viewport:{width:390,height:844}});
    const page = await context.newPage();
    const respuesta = await page.goto('/tienda/laparada',{waitUntil:'domcontentloaded'});
    assert.equal(respuesta.status(),200);
    assert((await respuesta.text()).includes(entry), 'Versión incorrecta en '+baseURL);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:60000});
    const nombre = worker.match(/const CACHE_NAME = '([^']+)'/)?.[1];
    assert(nombre?.includes(entry.split('/').pop()));
    const sw = await context.request.get('/sw.js');
    assert((await sw.text()).includes(nombre), 'El worker desplegado no corresponde a la compilación.');
    const archivos = await page.evaluate(async ({nombre,assets})=>{
      const cache = await caches.open(nombre);
      const salida = [];
      for (const path of assets) {
        const res = await cache.match(path,{ignoreVary:true});
        if (!res?.ok) throw new Error('Falta recurso '+path);
        const hash = await crypto.subtle.digest('SHA-256',await res.arrayBuffer());
        salida.push([...new Uint8Array(hash)].join(','));
      }
      return salida;
    }, {nombre,assets});
    for (const [i,path] of assets.entries()) {
      const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',get(path)));
      assert.equal(archivos[i],[...bytes].join(','),'Recurso diferente en '+baseURL+path);
    }
    await context.setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByText(/Sin conexión. Los datos pueden/).waitFor({state:'visible'});
    await context.close();
    console.log(baseURL,entry,assets.length,'JS y CSS idénticos, primera recarga sin conexión verificada.');
  }
} finally { await browser.close(); }
