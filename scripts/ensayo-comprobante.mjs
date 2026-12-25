// Ensayo local. La cuenta de prueba ya debe existir y la venta SYN-0001 estar acreditada.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { expect } from '@playwright/test';

const req = createRequire(new URL('../firebase-functions/package.json', import.meta.url));

export async function probarComprobante(page, app) {
  const project = 'demo-la-parada-rules-test';
  const bucket = project + '.appspot.com';
  assert.equal(app.options.projectId, project);
  assert.equal(process.env.GCLOUD_PROJECT, project);
  assert.equal(process.env.VITE_FIREBASE_STORAGE_BUCKET, bucket);
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
  assert.equal(process.env.FIREBASE_STORAGE_EMULATOR_HOST, '127.0.0.1:9199');
  if (process.env.STORAGE_EMULATOR_HOST) {
    assert.equal(process.env.STORAGE_EMULATOR_HOST, 'http://127.0.0.1:9199');
  }
  assert.equal(new URL(page.url()).origin, 'http://127.0.0.1:4174');

  const venta = req('firebase-admin/firestore').getFirestore(app).doc('ventas/laparada');
  const documento = await venta.get();
  assert.equal(documento.get('negocioId'), 'laparada');
  assert.equal(documento.get('consecutivoFiscal'), 'SYN-0001');
  assert.equal(documento.get('total'), 50000);
  const ruta = 'transferencias/laparada/ensayo-SYN-0001.png';

  // Marcador PNG con dimensiones y píxel conocidos para descartar una imagen rota o distinta.
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 90;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2864c8';
    ctx.fillRect(0, 0, 240, 90);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('ENSAYO · SYN-0001', 15, 35);
    ctx.fillText('SIN VALOR', 15, 65);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const archivo = req('firebase-admin/storage').getStorage(app).bucket(bucket).file(ruta);
  await archivo.save(Buffer.from(base64, 'base64'), {
    resumable: false, contentType: 'image/png', metadata: { cacheControl: 'no-store' },
  });
  await venta.update({ fotoTransferenciaPath: ruta });

  await page.locator('a[href="/admin"]:visible').first().click();
  await page.waitForURL('**/admin');
  await page.locator('a[href="/transferencias"]:visible').first().click();
  const fila = page.locator('li').filter({ hasText: 'SYN-0001' });
  await fila.getByRole('button', { name: 'Revisar', exact: true }).click();
  const foto = page.getByRole('img', { name: 'Comprobante de transferencia', exact: true });
  await expect(foto).toBeVisible({ timeout: 15000 });
  await expect(foto).toHaveAttribute('src', /^blob:/);
  const resultado = await foto.evaluate(async img => {
    await img.decode();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return [img.naturalWidth, img.naturalHeight, ...ctx.getImageData(1, 1, 1, 1).data];
  });
  assert.deepEqual(resultado, [240, 90, 40, 100, 200, 255]);
  await page.getByRole('button', { name: 'Cerrar modal', exact: true }).click();
  await expect(foto).toHaveCount(0);
  console.log('Comprobante privado del emulador verificado por contenido en /transferencias.');
}
