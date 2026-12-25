import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { emitirFolio } from '../src/fiscal/asignarFolioPos';

describe.runIf(!!process.env.FIRESTORE_EMULATOR_HOST)('Folios POS por venta confirmada', () => {
  let app: App;
  let db: Firestore;
  const tenant = 'folio-test';
  const cajero = { uid: 'folio-cajero' };
  const otro = { uid: 'folio-segundo' };
  const config = 'configuraciones_fiscales/' + tenant;
  const venta = { negocioId: tenant, total: 10800, fecha: Timestamp.now() };
  beforeAll(() => {
    app = initializeApp({ projectId: 'demo-la-parada-rules-test' }, 'fiscal-integration');
    db = getFirestore(app);
  });
  afterAll(async () => { if (app) await deleteApp(app); });

  beforeEach(async () => {
    const batch = db.batch();
    for (const n of ['00001', '00002']) batch.delete(db.doc('negocios/' + tenant + '/folios_pos/QA-' + n));
    batch.set(db.doc('negocios/' + tenant), { estado: 'activo' });
    for (const { uid } of [cajero, otro]) {
      batch.set(db.doc('usuarios_negocio/' + uid), { negocioId: tenant, rol: 'cajero', activo: true });
    }
    batch.set(db.doc(config), {
      negocioId: tenant, habilitado: true, nit: '12345678', dv: '1',
      razonSocial: 'Pruebas', direccionFiscal: 'Dirección QA', municipio: 'Ciudad',
      regimenFiscal: 'responsable_inc', responsabilidad: 'INC',
      preciosIncluyenImpuesto: true, tarifaDefault: { porcentaje: 8, tipo: 'inc' },
      resolucion: {
        prefijo: 'QA', numeroResolucion: '3333', rangoInicial: 1, rangoFinal: 2,
        consecutivoActual: 1, fechaExpedicion: '2020-01-01', fechaVencimiento: '2099-01-01',
      },
    });
    for (const id of ['venta-a', 'venta-b', 'venta-c']) batch.set(db.doc('ventas/' + id), venta);
    await batch.commit();
  });

  it('serializa dos cajeros y reutiliza el resultado sin agotar folios por reintentos', async () => {
    const [a, b, a2] = await Promise.all([
      emitirFolio(db, cajero, tenant, 'venta-a'), emitirFolio(db, otro, tenant, 'venta-b'),
      emitirFolio(db, otro, tenant, 'venta-a'),
    ]);
    expect(a2).toEqual(a);
    expect(a.baseGravable).toBe(10000);
    expect([a.consecutivoFiscal, b.consecutivoFiscal].sort()).toEqual(['QA-00001', 'QA-00002']);
    await expect(emitirFolio(db, cajero, tenant, 'venta-c')).rejects.toMatchObject({ code: 'failed-precondition' });
    expect((await db.doc(config).get()).get('resolucion.consecutivoActual')).toBe(3);
    await db.doc(config).update({ 'resolucion.consecutivoActual': 1 });
    await expect(emitirFolio(db, cajero, tenant, 'venta-c')).rejects.toMatchObject({ code: 'failed-precondition' });
  });

  it('no reutiliza un consecutivo de una venta antigua aunque no exista la reserva', async () => {
    await db.doc('ventas/venta-a').update({ consecutivoFiscal: 'QA-00001' });
    await expect(emitirFolio(db, otro, tenant, 'venta-b')).rejects.toMatchObject({ code: 'failed-precondition' });
    expect((await db.doc(config).get()).get('resolucion.consecutivoActual')).toBe(1);
  });

  it('impide emisión sin configuración, con resolución vencida, con valores de ejemplo o con otro perfil', async () => {
    await expect(emitirFolio(db, cajero, 'otro', 'venta-a')).rejects.toMatchObject({ code: 'permission-denied' });
    await db.doc('usuarios_negocio/' + otro.uid).update({ rol: 'cocinero' });
    await expect(emitirFolio(db, otro, tenant, 'venta-b')).rejects.toMatchObject({ code: 'permission-denied' });
    await db.doc(config).update({ nit: '901.845.123' });
    await expect(emitirFolio(db, cajero, tenant, 'venta-a')).rejects.toMatchObject({ code: 'failed-precondition' });
    await db.doc(config).update({ nit: '12345678', 'resolucion.fechaVencimiento': '2020-01-02' });
    await expect(emitirFolio(db, cajero, tenant, 'venta-a')).rejects.toMatchObject({ code: 'failed-precondition' });
    await db.doc(config).delete();
    await expect(emitirFolio(db, cajero, tenant, 'venta-a')).rejects.toMatchObject({ code: 'failed-precondition' });
    expect((await db.doc('ventas/venta-a').get()).get('consecutivoFiscal')).toBeUndefined();
  });
});
