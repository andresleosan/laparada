// Ensayo local de ida y vuelta. Nunca carga las credenciales ni los datos de un negocio real.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const proyecto = 'demo-la-parada-rules-test';
const bucket = proyecto + '.appspot.com';
const raiz = fileURLToPath(new URL('../', import.meta.url));
const resultados = join(raiz, 'test-results');
const host = '127.0.0.1';
const puertos = { auth: 9099, firestore: 8080, storage: 9199 };
const negocios = [
  { id: 'ensayo-norte', efectivo: 12000, transferencia: 18000, stock: 7, base: 90000, color: '#bb6300' },
  { id: 'ensayo-sur', efectivo: 21000, transferencia: 25000, stock: 12, base: 110000, color: '#125aaf' },
];

async function ejecutar() {
  assert.equal(process.argv.length, 2, 'El ensayo se ejecuta sin parámetros.');
  const cli = createRequire(import.meta.url).resolve('firebase-tools/lib/bin/firebase.js');
  await mkdir(resultados, { recursive: true });
  const temporal = await mkdtemp(join(resultados, 'restauracion-'));
  console.log('Directorio del ensayo', relative(raiz, temporal));

  // Aislar también las bitácoras del CLI. Solo se copian las reglas locales del proyecto.
  for (const nombre of ['firestore.rules', 'storage.rules']) {
    await copyFile(join(raiz, nombre), join(temporal, nombre));
  }
  const config = {
    firestore: { rules: 'firestore.rules' },
    storage: { rules: 'storage.rules' },
    emulators: {
      ...Object.fromEntries(Object.entries(puertos).map(([nombre, port]) => [nombre, { host, port }])),
      ui: { enabled: false },
      singleProjectMode: true,
    },
  };
  await writeFile(join(temporal, 'firebase.json'), JSON.stringify(config), { flag: 'wx' });

  const env = { ...process.env, CI: 'true', GOOGLE_CLOUD_PROJECT: proyecto, ENSAYO_LOCAL: basename(temporal) };
  for (const nombre of Object.keys(env)) {
    if (nombre === 'FIREBASE_EMULATORS_PATH') continue;
    if (/^(FIREBASE_|GOOGLE_APPLICATION_CREDENTIALS$|GCLOUD_PROJECT$|.*_EMULATOR_HOST$)|TOKEN|SECRET|PASSWORD|API_KEY/i.test(nombre)) {
      delete env[nombre];
    }
  }
  function corrida(fase, opcion) {
    const proceso = spawnSync(process.execPath, [
      cli, 'emulators:exec', '--project', proyecto, '--only', 'auth,firestore,storage',
      opcion, 'respaldo', 'node ../../scripts/ensayo-restauracion.mjs ' + fase,
    ], { cwd: temporal, env, stdio: 'inherit', windowsHide: true });
    if (proceso.error) throw proceso.error;
    assert.equal(proceso.status, 0, 'Falló la fase local de ' + fase);
  }

  corrida('sembrar', '--export-on-exit');
  const metadatos = JSON.parse(await readFile(join(temporal, 'respaldo', 'firebase-export-metadata.json'), 'utf8'));
  for (const servicio of Object.keys(puertos)) {
    assert.ok(metadatos[servicio]?.path, 'Falta la exportación de ' + servicio);
  }
  corrida('reconciliar', '--import');
  console.log('Restauración verificada en dos negocios de prueba. Respaldo en', relative(raiz, join(temporal, 'respaldo')));
}

function validarEntorno() {
  const env = process.env;
  assert.equal(process.argv.length, 3);
  assert.match(env.ENSAYO_LOCAL ?? '', /^restauracion-[A-Za-z0-9]{6}$/);
  assert.equal(resolve(process.cwd()), join(resultados, env.ENSAYO_LOCAL));
  assert.equal(env.GCLOUD_PROJECT, proyecto);
  assert.equal(env.GOOGLE_CLOUD_PROJECT, proyecto);
  assert.equal(env.FIREBASE_AUTH_EMULATOR_HOST, host + ':' + puertos.auth);
  assert.equal(env.FIRESTORE_EMULATOR_HOST, host + ':' + puertos.firestore);
  assert.equal(env.FIREBASE_STORAGE_EMULATOR_HOST, host + ':' + puertos.storage);
  assert.equal(env.STORAGE_EMULATOR_HOST, 'http://' + env.FIREBASE_STORAGE_EMULATOR_HOST);
  if (env.FIREBASE_CONFIG) {
    const config = JSON.parse(env.FIREBASE_CONFIG);
    assert.equal(config.projectId, proyecto);
    assert.equal(config.storageBucket, bucket);
  }
  delete env.GOOGLE_APPLICATION_CREDENTIALS;
  return env.ENSAYO_LOCAL;
}

async function procesar(fase) {
  const ensayo = validarEntorno();
  const req = createRequire(new URL('../firebase-functions/package.json', import.meta.url));
  const { initializeApp, deleteApp } = req('firebase-admin/app');
  const { getFirestore, Timestamp } = req('firebase-admin/firestore');
  const { getAuth } = req('firebase-admin/auth');
  const { getStorage } = req('firebase-admin/storage');
  const { default: sharp } = await import('sharp');
  const app = initializeApp({ projectId: proyecto, storageBucket: bucket });
  try {
    const db = getFirestore(app);
    const auth = getAuth(app);
    const archivos = getStorage(app).bucket(bucket);
    const fecha = Timestamp.fromDate(new Date('2026-12-24T04:55:00.000Z'));
    let importe = 0;
    for (const { id, efectivo, transferencia, stock, base, color } of negocios) {
      const uid = ensayo + '-' + id;
      const email = uid.toLowerCase() + '@restauracion.invalid';
      const ruta = 'transferencias/' + id + '/' + ensayo + '.png';
      const imagen = await sharp({ create: { width: 16, height: 8, channels: 3, background: color } }).png().toBuffer();
      const archivo = archivos.file(ruta);
      const documentos = {
        negocios: [[id, { id, nombre: id, estado: 'activo' }]],
        usuarios_negocio: [[uid, { uid, email, rol: 'admin', activo: true }]],
        ventas: [
          [uid + '-efectivo', { total: efectivo, metodoPago: 'efectivo', estado: 'completada', origen: 'pos' }],
          [uid + '-transferencia', { total: transferencia, metodoPago: 'transferencia',
            estado: 'completada', origen: 'pos', fotoTransferenciaPath: ruta }],
        ],
        inventario: [[uid, { nombre: 'Insumo de prueba', stockActual: stock, unidad: 'unidad' }]],
        cajas: [[uid, { montoInicial: base, ingresos: efectivo, egresos: 0 }]],
      };
      if (fase === 'sembrar') {
        await auth.createUser({ uid, email, emailVerified: true });
        const lote = db.batch();
        for (const [tabla, filas] of Object.entries(documentos)) {
          for (const [clave, datos] of filas) {
            lote.create(db.collection(tabla).doc(clave), { negocioId: id, ensayo, fecha, ...datos });
          }
        }
        await lote.commit();
        await archivo.save(imagen, { resumable: false, contentType: 'image/png', metadata: { cacheControl: 'no-store' } });
        continue;
      }

      const usuario = await auth.getUser(uid);
      assert.equal(usuario.email, email);
      assert.equal(usuario.emailVerified, true);
      let monto = 0;
      for (const [tabla, filas] of Object.entries(documentos)) {
        const snap = await db.collection(tabla).where('negocioId', '==', id).get();
        assert.equal(snap.size, filas.length, id + ' · conteo de ' + tabla);
        for (const [clave, datos] of filas) {
          const fila = snap.docs.find(d => d.id === clave);
          assert.ok(fila, 'Falta ' + tabla + '/' + clave);
          assert.deepEqual(fila.data(), { negocioId: id, ensayo, fecha, ...datos });
          if (tabla === 'ventas') monto += fila.get('total');
        }
      }
      assert.equal(monto, efectivo + transferencia);
      importe += monto;
      const [objetos] = await archivos.getFiles({ prefix: 'transferencias/' + id + '/' });
      assert.deepEqual(objetos.map(o => o.name), [ruta]);
      const [metadata] = await archivo.getMetadata();
      assert.equal(metadata.contentType, 'image/png');
      const [recuperada] = await archivo.download();
      assert.deepEqual(recuperada, imagen, 'La imagen restaurada cambió en ' + id);
      const url = process.env.STORAGE_EMULATOR_HOST + '/v0/b/' + bucket + '/o/' + encodeURIComponent(ruta) + '?alt=media';
      const anonima = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
      await anonima.body?.cancel();
      assert.ok([401, 403].includes(anonima.status), 'Revisar privacidad del comprobante en ' + id);
      console.log(id, '· 1 usuario, 2 ventas por', monto, 'COP, 1 caja, stock', stock, 'y 1 PNG privado verificados.');
    }
    if (fase === 'reconciliar') {
      assert.equal(importe, 76000);
      console.log('Total reconciliado', importe, 'COP.');
    }
  } finally {
    await deleteApp(app);
  }
}

const fase = process.argv[2];
if (fase === undefined) await ejecutar();
else if (fase === 'sembrar' || fase === 'reconciliar') await procesar(fase);
else throw new Error('Ejecuta node scripts/ensayo-restauracion.mjs sin parámetros.');
