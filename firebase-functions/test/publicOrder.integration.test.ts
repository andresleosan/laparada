import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { guardarRondaMesaPublica } from '../src/orders/crearRondaMesaPublica';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  createPublicOrderInFirestore,
  parsePublicOrderInput,
  registrarIntentoPublico,
  RATE_LIMIT_WINDOW_MS,
} from '../src/orders/publicOrder';

const PROJECT_ID = 'demo-la-parada-rules-test';
const EMULATOR_AVAILABLE = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const TEST_COLLECTIONS = [
  'negocios',
  'productos',
  'combos',
  'mesas', 'cuentas_mesas', '_idempotencia_rondas', 'notificaciones_operativas',
  'negocios/laparada/cuentas_transferencia', 'configuraciones_zonas_domicilio', 'promociones',
  'domicilios', 'clientes', 'ventas', 'usuarios_negocio', 'inventario',
  '_idempotencia_pedidos_publicos',
  '_limites_pedidos_publicos',
];

let app: App;
let db: Firestore;

beforeAll(() => {
  if (!EMULATOR_AVAILABLE) return;
  app = initializeApp({ projectId: PROJECT_ID }, 'public-order-integration');
  db = getFirestore(app);
});

beforeEach(async () => {
  for (const collectionName of TEST_COLLECTIONS) {
    const snapshot = await db.collection(collectionName).get();
    if (snapshot.empty) continue;
    const batch = db.batch();
    snapshot.docs.forEach((document) => batch.delete(document.ref));
    await batch.commit();
  }
});

afterAll(async () => {
  if (app) await deleteApp(app);
});

describe.runIf(EMULATOR_AVAILABLE)('integración del backend de pedidos públicos', () => {
  const baseInput = (overrides: Record<string, unknown> = {}) =>
    parsePublicOrderInput({
      negocioId: 'laparada',
      idempotencyKey: 'pedido_integracion_123456',
      items: [{ tipo: 'producto', referenciaId: 'producto-seguro', cantidad: 2 }],
      clienteNombre: 'Cliente Integración',
      clienteTelefono: '3001234567',
      direccion: 'Calle 10 # 20-30',
      barrio: 'Centro',
      metodoPago: 'efectivo',
      ...overrides,
    });

  async function seedPublicProduct(
    id = 'producto-seguro',
    overrides: Record<string, unknown> = {}
  ) {
    await db.collection('productos').doc(id).set({
      nombre: 'Producto seguro',
      negocioId: 'laparada',
      disponible: true,
      precio: 12_000,
      ...overrides,
    });
  }

  it('crea una sola orden y devuelve la misma referencia ante un reintento', async () => {
    await seedPublicProduct();
    const input = baseInput();

    const first = await createPublicOrderInFirestore(db, input, 'cliente-integracion');
    const retry = await createPublicOrderInFirestore(db, input, 'cliente-integracion');
    const orders = await db.collection('domicilios').get();

    expect(first).toMatchObject({ total: 24_000, reused: false });
    expect(first.rastreoToken).toMatch(/^[a-f0-9]{32}$/);
    expect(retry).toEqual({
      codigo: first.codigo,
      total: 24_000,
      reused: true,
      rastreoToken: first.rastreoToken,
    });
    expect(orders.size).toBe(1);
    expect(orders.docs[0].data()).toMatchObject({
      total: 24_000,
      subtotal: 24_000,
      negocioId: 'laparada',
      metodoPago: 'efectivo',
      estado: 'pendiente',
      rastreoToken: first.rastreoToken,
    });
  });

  it('rechaza reutilizar la clave idempotente con otro contenido', async () => {
    await seedPublicProduct();
    await createPublicOrderInFirestore(db, baseInput(), 'cliente-integracion');

    await expect(
      createPublicOrderInFirestore(
        db,
        baseInput({ metodoPago: 'transferencia' }),
        'cliente-integracion'
      )
    ).rejects.toThrow(/idempotencia/);
    expect((await db.collection('domicilios').get()).size).toBe(1);
  });

  it('rechaza catálogo de otro tenant sin crear una orden parcial', async () => {
    await db.collection('negocios').doc('tenant-a').set({ estado: 'activo' });
    await seedPublicProduct('producto-seguro', { negocioId: 'tenant-b' });

    await expect(
      createPublicOrderInFirestore(
        db,
        baseInput({ negocioId: 'tenant-a' }),
        'cliente-integracion'
      )
    ).rejects.toThrow(/no pertenece/);
    expect((await db.collection('domicilios').get()).empty).toBe(true);
    expect((await db.collection('_idempotencia_pedidos_publicos').get()).empty).toBe(true);
  });

  it('limita el volumen por cliente y ventana', async () => {
    await seedPublicProduct();

    for (let index = 0; index < 10; index += 1) {
      await createPublicOrderInFirestore(
        db,
        baseInput({ idempotencyKey: `pedido_rate_limit_${index}` }),
        'cliente-limitado',
        { nowMs: 1_000_000 }
      );
    }

    await expect(
      createPublicOrderInFirestore(
        db,
        baseInput({ idempotencyKey: 'pedido_rate_limit_10' }),
        'cliente-limitado',
        { nowMs: 1_000_000 }
      )
    ).rejects.toThrow(/Demasiados pedidos/);
    expect((await db.collection('domicilios').get()).size).toBe(10);
    const limites = db.collection('_limites_pedidos_publicos');
    const inicial = await limites.get();
    expect(inicial.size).toBe(1);
    expect(inicial.docs[0].id).not.toContain('cliente-limitado');
    const nuevaVentana = 1_000_000 + RATE_LIMIT_WINDOW_MS;
    await registrarIntentoPublico(db, 'laparada', 'cliente-limitado', nuevaVentana);
    const vigente = await limites.get();
    expect(vigente.size).toBe(1);
    expect(vigente.docs[0].id).toBe(inicial.docs[0].id);
    expect(vigente.docs[0].get('count')).toBe(1);
    expect(vigente.docs[0].get('ventanaIniciaEn').toMillis()).toBe(nuevaVentana);
    await registrarIntentoPublico(db, 'otro-negocio', 'cliente-limitado', nuevaVentana);
    expect((await limites.get()).size).toBe(2);
  });

  it('recalcula tarifa y descuento, limita usos y exige efectivo suficiente para el total', async () => {
    await seedPublicProduct();
    await db.collection('configuraciones_zonas_domicilio').doc('laparada').set({
      negocioId: 'laparada', habilitarTarifaAutomatica: true, tarifaPorDefecto: 9000, tiempoEstimadoPorDefectoMin: 45,
      zonas: [{ nombre: 'Centro', barrios: ['Centro'], activa: true, tarifaEnvio: 4000, pedidoMinimo: 10000 }],
    });
    const promo = db.collection('promociones').doc('descuento10');
    await promo.set({
      negocioId: 'laparada', activo: true, tipo: 'cupon_descuento', codigoCupon: 'DIEZ',
      canales: ['storefront'], tipoDescuento: 'porcentaje', valorDescuento: 10, limiteUsos: 1, usosActuales: 0,
    });
    const cupon = { promocionId: 'descuento10', codigo: 'diez' };
    const enviar = (overrides: Record<string, unknown>) =>
      createPublicOrderInFirestore(db, baseInput({ cupon, montoConfirmadoCOP: 25600, ...overrides }), 'cliente-zonas');
    await expect(enviar({ montoConfirmadoCOP: 21600 })).rejects.toThrow(/importe/);
    await expect(enviar({ pagaCon: 25000 })).rejects.toThrow(/efectivo/);
    await expect(enviar({ cupon: { ...cupon, codigo: 'FALSO' } })).rejects.toThrow(/cupón/i);
    expect((await promo.get()).get('usosActuales')).toBe(0);
    await expect(enviar({})).resolves.toMatchObject({ total: 25600, reused: false });
    await expect(enviar({})).resolves.toMatchObject({ total: 25600, reused: true });
    await expect(enviar({ idempotencyKey: 'otro-pedido-12345678' })).rejects.toThrow(/cupón/i);
    expect((await promo.get()).get('usosActuales')).toBe(1);
    const pedidos = await db.collection('domicilios').get();
    expect(pedidos.size).toBe(1);
    expect(pedidos.docs[0].data()).toMatchObject({
      subtotal: 24000, costoEnvio: 4000, descuento: 2400, total: 25600, envioPorConfirmar: false,
    });
  });

  it('admite transferencia solo con cuenta activa propia y marca tarifa ausente por confirmar', async () => {
    await seedPublicProduct();
    const ref = db.doc('negocios/laparada/cuentas_transferencia/prueba');
    const enviar = () => createPublicOrderInFirestore(db, baseInput({ metodoPago: 'transferencia' }), 'cliente-banco');
    await expect(enviar()).rejects.toThrow(/Transferencia/);
    await ref.set({ negocioId: 'otro', activa: true });
    await expect(enviar()).rejects.toThrow(/Transferencia/);
    await ref.set({ negocioId: 'laparada', activa: false });
    await expect(enviar()).rejects.toThrow(/Transferencia/);
    await ref.update({ activa: true });
    await expect(enviar()).resolves.toMatchObject({ total: 24000 });
    const pedidos = await db.collection('domicilios').get();
    expect(pedidos.docs[0].data()).toMatchObject({ envioPorConfirmar: true, metodoPago: 'transferencia' });
  });

  it('QR rechaza mesas inexistentes, ajenas y precios vencidos sin abrir cuentas', async () => {
    await seedPublicProduct();
    const enviar = () => guardarRondaMesaPublica(db, {
      negocioId: 'laparada', mesaId: 'qr1', items: baseInput().items,
      idempotencyKey: 'una-ronda-de-prueba-1234', montoConfirmadoCOP: 1,
    }, 'cliente-qr');
    await expect(enviar()).rejects.toThrow(/Mesa no disponible/);
    const ref = db.doc('mesas/qr1');
    await ref.set({ estado: 'libre', negocioId: 'otro', numero: 1, nombre: 'Mesa 1' });
    await expect(enviar()).rejects.toThrow(/Mesa no disponible/);
    await ref.update({ negocioId: 'laparada' });
    await expect(enviar()).rejects.toThrow(/importe/);
    expect((await db.collection('cuentas_mesas').get()).empty).toBe(true);
    expect((await db.collection('domicilios').get()).empty).toBe(true);
  });

  it('QR concurrente conserva dos rondas distintas, abre una sola cuenta y descarta reintentos', async () => {
    await seedPublicProduct();
    const ref = db.doc('mesas/qr1');
    await ref.set({ estado: 'libre', negocioId: 'laparada', numero: 1, nombre: 'Mesa 1' });
    const enviar = (clave: string) => guardarRondaMesaPublica(db, {
      negocioId: 'laparada', mesaId: 'qr1', items: baseInput().items,
      idempotencyKey: 'una-ronda-de-prueba-' + clave, montoConfirmadoCOP: 24000,
    }, 'cliente-qr');
    const [primera, otra] = await Promise.all([enviar('a'), enviar('b')]);
    expect(primera.id).not.toBe(otra.id);
    await expect(enviar('a')).resolves.toEqual(primera);
    const cuentas = await db.collection('cuentas_mesas').get();
    expect(cuentas.size).toBe(1);
    expect(cuentas.docs[0].get('rondas')).toHaveLength(2);
    expect((await ref.get()).data()).toMatchObject({ cuentaActivaId: cuentas.docs[0].id, totalActual: 48000 });
    expect((await db.collection('domicilios').get()).size).toBe(2);
    expect((await db.collection('notificaciones_operativas').get()).size).toBe(2);
    const limites = db.collection('_limites_pedidos_publicos');
    const cuotas = await limites.get();
    expect(cuotas.size).toBe(1);
    expect(cuotas.docs[0].get('count')).toBe(2);
    await createPublicOrderInFirestore(db, baseInput(), 'cliente-qr');
    expect((await cuotas.docs[0].ref.get()).get('count')).toBe(3);
    await cuotas.docs[0].ref.update({ expiraEn: new Date(0) });
    await enviar('c');
    expect((await limites.get()).size).toBe(1);
    expect((await cuotas.docs[0].ref.get()).get('count')).toBe(1);
  }, 15000);

  it('crea un pedido web y lo despacha y entrega con las reglas reales, registrando venta y consumos una vez', async () => {
    const env = await initializeTestEnvironment({
      projectId: PROJECT_ID, firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    });
    try {
      const negocioId = 'laparada';
      await db.doc('negocios/laparada').set({ estado: 'activo', id: negocioId, plan: 'basico' });
      await db.doc('usuarios_negocio/admin-web').set({
        uid: 'admin-web', negocioId, rol: 'admin', activo: true, email: 'admin-web@example.com',
      });
      await seedPublicProduct('producto-seguro', {
        receta: [{ insumoId: 'harina-web', nombreSnapshot: 'Harina', cantidad: 1 }],
        control86: { contadorActivo: true, porcionesDisponibles: 6, auto86AlLlegarACero: true, agotado86: false },
      });
      await db.doc('inventario/harina-web').set({ negocioId, nombre: 'Harina', stockActual: 10 });
      await db.doc('configuraciones_zonas_domicilio/laparada').set({
        negocioId, habilitarTarifaAutomatica: false, tarifaPorDefecto: 3000, zonas: [],
      });
      const entrada = baseInput({ montoConfirmadoCOP: 27000, pagaCon: 30000 });
      const pedido = await createPublicOrderInFirestore(db, entrada, 'flujo-web');
      const pedidos = await db.collection('domicilios').get();
      expect(pedidos.size).toBe(1);
      const id = pedidos.docs[0].id;
      expect(pedidos.docs[0].data()).toMatchObject({ codigoPublico: pedido.codigo, total: 27000, estado: 'pendiente' });
      const cliente = env.authenticatedContext('admin-web', { email: 'admin-web@example.com' }).firestore();
      vi.doMock('../../src/services/firebase', () => ({ db: cliente }));
      const servicio = await import('../../src/services/domiciliosService');
      await servicio.updateDomicilioEstado(id, 'en_preparacion', negocioId);
      await servicio.asignarRepartidorDomicilio(id, negocioId, 'moto', 'Moto 1');
      const ventaId = await servicio.finalizarDomicilio(id, negocioId);
      expect(await servicio.finalizarDomicilio(id, negocioId)).toBe(ventaId);
      expect((await db.doc('domicilios/' + id).get()).data()).toMatchObject({ estado: 'entregado', ventaId });
      const ventas = await db.collection('ventas').get();
      expect(ventas.size).toBe(1);
      expect(ventas.docs[0].data()).toMatchObject({
        negocioId, domicilioId: id, origen: 'web', subtotal: 24000, costoEnvio: 3000, total: 27000,
      });
      expect((await db.doc('inventario/harina-web').get()).get('stockActual')).toBe(8);
      expect((await db.doc('productos/producto-seguro').get()).get('control86.porcionesDisponibles')).toBe(4);
      expect((await db.collection('clientes').get()).docs.map(c => c.get('totalPedidos'))).toEqual([1]);
      expect((await servicio.getDomiciliosEntregados(negocioId)).map(d => d.id)).toEqual([id]);
    } finally {
      vi.doUnmock('../../src/services/firebase');
      await env.cleanup();
    }
  }, 20000);
});
