// Ensayo con Firebase local, datos de un solo uso y el bundle real de Vite.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { build, preview } from 'vite';
import { probarComprobante } from './ensayo-comprobante.mjs';
import { chromium, webkit, expect } from '@playwright/test';

const projectId = 'demo-la-parada-rules-test';
const env = process.env;
assert.equal(env.GCLOUD_PROJECT, projectId);
assert.equal(env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
assert.equal(env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
assert.equal(env.FIREBASE_STORAGE_EMULATOR_HOST, '127.0.0.1:9199');
const req = createRequire(new URL('../firebase-functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = req('firebase-admin/app');
const { getFirestore, Timestamp } = req('firebase-admin/firestore');
const { getAuth } = req('firebase-admin/auth');
Object.assign(env, {
  VITE_USE_FIREBASE_EMULATORS:'true', VITE_FIREBASE_APP_CHECK_SITE_KEY:'',
  VITE_FIREBASE_PROJECT_ID:projectId, VITE_FIREBASE_APP_ID:'1:123456:web:demo',
  VITE_FIREBASE_API_KEY:'demo-local-only', VITE_FIREBASE_MESSAGING_SENDER_ID:'123456',
  VITE_FIREBASE_STORAGE_BUCKET:projectId+'.appspot.com', VITE_FIREBASE_AUTH_DOMAIN:projectId+'.firebaseapp.com',
});
const outDir = 'test-results/ensayo';
const settings = { mode:'ensayo', logLevel:'error', build:{ outDir } };
const baseURL = 'http://127.0.0.1:4174';
const app = initializeApp({ projectId });
const db = getFirestore(app);
const password = randomUUID();
const negocioId = 'laparada';
const roles = {cajero:'/admin', admin:'/admin', cocinero:'/cocina', domiciliario:'/repartidor'};
const correo = rol => rol+'@turno.invalid';

async function datos() {
  const batch = db.batch();
  const fecha = Timestamp.now();
  const put = (path, fields) => batch.set(db.doc(path), {negocioId, fecha, ...fields});
  for (const rol of Object.keys(roles)) {
    const email = correo(rol);
    const {uid} = await getAuth(app).createUser({ email, password, emailVerified:true });
    put('usuarios_negocio/'+uid, {uid,email,nombre:'Ensayo '+rol,rol,activo:true,creadoEn:fecha});
  }
  for (const id of [negocioId, 'otra-sede']) {
    put('negocios/'+id, {id,negocioId:id,slug:id,nombre:id,estado:'activo',creadoEn:fecha});
    put('productos/'+id, {nombre:id === negocioId ? 'Arepa ensayo' : 'Ajeno', precio:18000,
      categoria:'comidas', categoriaId:'comidas', disponible:true,activo:true, negocioId:id,
      descripcion:'', ingredientes:[], creadoEn:fecha, actualizadoEn:fecha});
    put('ventas/'+id, {negocioId:id, items:[], total:50000, metodoPago:'transferencia',
      origen:'pos',estado:'completada',consecutivoFiscal:id === negocioId ? 'SYN-0001' : 'IGNORAR'});
  }
  put('categorias/comidas', {nombre:'Comidas',orden:1,activa:true});
  await batch.commit();
}

async function probarCaja(page, context) {
  await page.locator('a[href="/pos"]:visible').first().click();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller && !!sessionStorage.getItem('laparada.caja.temporal'));
  await expect(page.getByText('Arepa ensayo').first()).toBeVisible({timeout:15000});
  await expect(page.getByText('Ajeno')).toHaveCount(0);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button',{name:'Agregar Arepa ensayo'}).click();
  await page.getByRole('button',{name:/Guardar venta local/}).click();
  await expect(page.getByText(/Guardada en este dispositivo/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Pendientes de sincronizar: 1/)).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('button',{name:/Volver al POS/}).click();
  const ventas = db.collection('ventas').where('negocioId','==',negocioId).where('metodoPago','==','efectivo');
  await expect.poll(async () => (await ventas.get()).size,{timeout:20000}).toBe(1);
  await page.reload();
  await expect(page.getByText('Arepa ensayo').first()).toBeVisible({timeout:15000});
  const confirmadas = await ventas.get();
  assert.equal(confirmadas.size,1);
  assert.equal(confirmadas.docs[0].get('total'),18000);
  console.log('Reapertura, cobro provisional, recarga y reconexión verificados. Una venta de $18.000.');
}

async function probarBanco(page) {
  await page.locator('a[href="/transferencias"]:visible').first().click();
  const pos = page.locator('li').filter({hasText:'SYN-0001'});
  await expect(pos).toBeVisible({timeout:15000});
  await expect(page.getByText(/IGNORAR/)).toHaveCount(0);
  const boton = name => page.getByRole('button',{name,exact:true});
  const campo = key => page.locator('input[name="'+key+'"]');
  if (await page.getByText(/Agrega o activa una cuenta/).isVisible()) {
    await boton('Cuentas').click();
    await campo('alias').fill('Ensayo');
    await page.getByLabel('Entidad').selectOption({label:'Nequi'});
    await campo('destino').fill('3000000182');
    await boton('Guardar cuenta').click();
  }
  if (!await pos.getByText('Acreditada',{exact:true}).isVisible()) {
    await pos.getByRole('button',{name:'Verificar'}).click();
    await page.locator('select[name="cuenta"]').selectOption({value:'Nequi_3000000182'});
    await campo('referencia').fill('ensayo50000');
    await campo('recibido').fill('50000');
    await boton('Guardar verificación').click();
  }
  await expect(pos.getByText('Acreditada',{exact:true})).toBeVisible();
  const descarga = page.waitForEvent('download');
  await page.getByRole('button',{name:/CSV/i}).first().click();
  const csv = await readFile(await (await descarga).path(),'utf8');
  assert(csv.includes('50000;50000;0') && !csv.includes('IGNORAR') && !csv.includes('3000000182'));
  console.log('Conciliación y exportación CSV verificadas.');
}

async function navegar(page, path, destino = path) {
  await page.evaluate(url=>{
    history.pushState({},'',url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  },path);
  await page.waitForURL(baseURL+destino);
}

async function probarImpresion(page, motor) {
  await navegar(page,'/facturacion');
  await page.getByRole('button', { name: 'Prueba de impresión', exact: true }).click();
  // Evita abrir el diálogo o enviar una impresión a una caja física.
  await page.evaluate(() => { window.print = () => { document.body.dataset.impreso = 'si'; }; });
  for (const ancho of [58, 80]) {
    await page.getByRole('button', { name: ancho + ' mm', exact: true }).click();
    await page.getByRole('button', { name: 'Imprimir prueba', exact: true }).click();
    await expect(page.locator('body')).toHaveAttribute('data-impreso', 'si');
    await page.evaluate(() => { delete document.body.dataset.impreso; });
    await page.emulateMedia({ media: 'print' });
    const ticket = page.locator('#ticket-prueba-termica');
    await expect(ticket).toBeVisible();
    await expect(ticket).toContainText('PRUEBA DE IMPRESIÓN');
    await expect(ticket).toContainText('SIN VALOR FISCAL');
    await expect(ticket).toContainText('Rollo de ' + ancho + ' mm');
    await expect(page.locator('#root')).toBeHidden();
    const mm = 96 / 25.4;
    const area = await ticket.boundingBox();
    const regla = await ticket.locator('[data-regla-mm="40"]').boundingBox();
    assert(Math.abs(regla.width / mm - 40) < 0.4, 'La regla de escala no mide 40 mm');
    assert(Math.abs(area.width / mm - ancho) < 0.4 && area.height / mm <= 110, 'Desborde del patrón');
    assert(await ticket.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    if (motor === chromium) {
      const pdf = await page.pdf({ preferCSSPageSize: true, displayHeaderFooter: false, printBackground: true,
        path: 'test-results/rollo-' + ancho + '.pdf' });
      const hojas = [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
      assert.equal(hojas.length, 1, 'La prueba debe caber en una hoja');
      for (const [i, medida] of [[1, ancho], [2, 110]]) assert(Math.abs(Number(hojas[0][i]) * 25.4 / 72 - medida) < 0.6);
    }
    await page.emulateMedia({ media: 'screen' });
    await expect(ticket).toBeHidden();
  }
  console.log(motor.name(), 'Impresión simulada en rollos de 58 y 80 mm OK');
}

async function probarApertura(page, motor) {
  await navegar(page,'/admin-settings');
  const control = page.locator('[aria-controls="controles-negocio"]');
  await control.waitFor();
  if (await control.getAttribute('aria-expanded') !== 'true') await control.click();
  const opciones = page.locator('#controles-negocio');
  await expect(opciones.getByText('Recetas del catálogo', { exact: true })).toBeVisible({timeout:15000});
  await expect(opciones).not.toContainText('Hay datos sin verificar');
  await opciones.getByRole('link', { name: /Tarifas y cobertura/ }).click();
  const tarifa = page.getByLabel('Tarifa base por defecto (COP)');
  await expect(tarifa).toHaveValue('', {timeout:15000});
  await tarifa.fill('3000');
  await page.getByLabel('Tiempo estimado base (min)').fill('25');
  await page.getByLabel('Barrio de prueba').fill('Prueba local');
  await page.getByLabel('Subtotal con descuentos (COP)').fill('22000');
  await expect(page.getByRole('region',{name:'Probar tarifa'})).toContainText(/25[., ]?000/);
  await page.getByRole('button',{name:'Cerrar configuración de zonas'}).click();
  assert.equal((await db.doc('configuraciones_zonas_domicilio/' + negocioId).get()).exists, false);

  const numero = motor === chromium ? '21' : '22';
  await navegar(page,'/mesas?nueva=1');
  await page.locator('input[id$="-numero"]').fill(numero);
  await page.locator('input[id$="-capacidad"]').fill('3');
  await page.locator('input[id$="-zona"]').fill('Ensayo');
  await page.getByRole('button',{name:'Crear Mesa y ver QR'}).click();
  const lectura = page.getByLabel('Comparar enlace escaneado');
  await lectura.fill(baseURL + '/mesa/otra-sede/' + numero);
  const descargar = page.getByRole('button',{name:'Solo QR (PNG)'});
  await expect(descargar).toBeDisabled();
  await expect(page.getByText('El enlace no coincide.',{exact:false})).toBeVisible();
  // La ruta pública utiliza el slug y el documento interno usa el ID de negocio.
  const destinoQr = baseURL + '/mesa/la-parada/' + numero;
  await lectura.fill(destinoQr);
  await expect(descargar).toBeEnabled();
  await expect(page.getByText('El enlace corresponde a esta mesa.')).toBeVisible();
  const mesa = (await db.doc('mesas/mesa_' + negocioId + '_' + numero).get()).data();
  assert.equal(mesa.numero, Number(numero));
  assert.equal(mesa.negocioId, negocioId);
  const cliente = await page.context().browser().newContext();
  try {
    const menu = await cliente.newPage();
    await menu.goto(destinoQr);
    await expect(menu.getByText('Mesa ' + numero, { exact: true }).first()).toBeVisible({timeout:15000});
    await expect(menu.getByText('Ajeno', { exact: true })).toHaveCount(0);
  } finally { await cliente.close(); }
  console.log(motor.name(), 'Preparación, tarifa sin guardar y enlace del QR OK');
}

async function probarMotor(motor) {
  const browser = await motor.launch();
  try {
    for (const [rol,ruta] of Object.entries(roles)) {
      const context = await browser.newContext({baseURL,acceptDownloads:true});
      const page = await context.newPage();
      page.setDefaultTimeout(30000);
      const fallos = [];
      page.on('console',msg=>{if (msg.text().includes('Service Worker')) console.log(msg.text());});
      page.on('requestfailed', req=>{if (req.url().startsWith(baseURL+'/assets/')) console.log('Recurso ausente',req.url());});
      page.on('pageerror',e=>fallos.push(e.message));
      try {
        await page.goto('/login');
        await page.locator('input[type=email]').fill(correo(rol));
        await page.locator('input[type=password]').fill(password);
        await page.getByRole('button',{name:'Ingresar al Panel'}).click();
        await page.waitForURL(baseURL+ruta);
        if (rol === 'admin') { await probarBanco(page); await probarComprobante(page, app); await probarImpresion(page, motor); await probarApertura(page, motor); }
        else {
          await navegar(page,'/facturacion',ruta);
          if (rol === 'cajero' && motor === chromium) await probarCaja(page,context);
          if (rol !== 'cajero') {
            for (const path of ['/pos','/caja','/contabilidad']) await navegar(page,path,ruta);
          }
        }
        assert.deepEqual(fallos,[]);
        console.log(motor.name(),rol,'OK');
      } catch (error) {
        console.log(await page.evaluate(async()=>[document.readyState,navigator.onLine,!!navigator.serviceWorker.controller, await caches.keys(),!!sessionStorage.getItem('laparada.caja.temporal')]));
        console.error(motor.name(),rol, page.url(), (await page.locator('body').innerText()).slice(-900),fallos);
        throw error;
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}

let server;
try {
  await datos();
  await build(settings);
  const manifest = await readFile(outDir+'/sw.js','utf8');
  assert(manifest.includes('/assets/') && !manifest.includes('__VERSION__'));
  server = await preview({...settings, preview:{host:'127.0.0.1',port:4174,strictPort:true}});
  for (const engine of [chromium,webkit]) await probarMotor(engine);
} finally {
  await server?.close();
  await deleteApp(app);
}
