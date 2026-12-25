import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getBytes, ref, uploadBytes } from 'firebase/storage';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const PROJECT_ID = 'demo-la-parada-rules-test';
const SUPER_ADMIN_EMAIL = 'andres.san1404@gmail.com';
const EMULATORS_AVAILABLE = Boolean(
  process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_STORAGE_EMULATOR_HOST
);

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  if (!EMULATORS_AVAILABLE) return;

  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(resolve('firestore.rules'), 'utf8'),
    },
    storage: {
      rules: readFileSync(resolve('storage.rules'), 'utf8'),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.clearStorage();
});

afterAll(async () => {
  if (testEnv) await testEnv.cleanup();
});

async function seedTenant(
  negocioId: string,
  uid: string,
  email: string,
  estado: 'activo' | 'pendiente' = 'activo',
  rol: 'admin' | 'cajero' | 'cocinero' | 'domiciliario' = 'admin'
) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    await setDoc(doc(db, 'negocios', negocioId), {
      id: negocioId,
      nombre: `Negocio ${negocioId}`,
      propietarioEmail: email,
      estado,
      plan: 'basico',
      creadoEn: new Date(0),
    });

    await setDoc(doc(db, 'usuarios_negocio', uid), {
      uid,
      email,
      nombre: `Usuario ${uid}`,
      negocioId,
      rol,
      activo: true,
      creadoEn: new Date(0),
    });
  });
}

describe.runIf(EMULATORS_AVAILABLE)('Apertura de sede y perfiles antiguos', () => {
  it('permite comprobar una mesa inexistente solo al miembro del negocio correspondiente', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const admin = testEnv.authenticatedContext('admin-a', { email: 'admin-a@example.com' }).firestore();
    const cliente = testEnv.unauthenticatedContext().firestore();
    const propia = 'mesas/mesa_tenantA_1';
    expect((await assertSucceeds(getDoc(doc(admin, propia)))).exists()).toBe(false);
    await assertFails(getDoc(doc(admin, 'mesas/mesa_tenantB_1')));
    await assertFails(getDoc(doc(admin, 'mesas/otra_tenantA_1')));
    await assertFails(getDoc(doc(cliente, propia)));
    await assertSucceeds(setDoc(doc(admin, propia), { negocioId: 'tenantA', numero: 1, estado: 'libre' }));
    await assertSucceeds(getDoc(doc(cliente, propia)));
  });

  it('la colección users no concede acceso ni admite lectura, edición o borrado desde la app', async () => {
    const ruta = 'users/antiguo';
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), ruta), { uid: 'antiguo', active: true, roleIds: ['admin'] });
    });
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const antiguo = testEnv.authenticatedContext('antiguo', { email: 'antiguo@example.com' }).firestore();
    await assertFails(getDoc(doc(antiguo, 'mesas/mesa_tenantA_1')));
    for (const db of [antiguo, testEnv.unauthenticatedContext().firestore(),
      testEnv.authenticatedContext('admin-a', { email: 'admin-a@example.com' }).firestore(),
      testEnv.authenticatedContext('super', { email: SUPER_ADMIN_EMAIL, email_verified: true }).firestore()]) {
      await assertFails(getDoc(doc(db, ruta)));
      await assertFails(getDocs(collection(db, 'users')));
      await assertFails(updateDoc(doc(db, ruta), { negocioId: 'tenantA' }));
      await assertFails(deleteDoc(doc(db, ruta)));
    }
  });
});

function buildValidSale(negocioId: string) {
  return {
    negocioId,
    items: [
      {
        tipo: 'producto',
        referenciaId: 'producto-a',
        nombre: 'Producto A',
        cantidad: 1,
        precioUnitario: 1000,
        subtotal: 1000,
      },
    ],
    total: 1000,
    metodoPago: 'efectivo',
    tipoEntrega: 'mostrador',
    origen: 'pos',
    fecha: new Date(0),
  };
}

describe.runIf(EMULATORS_AVAILABLE)('Conciliación bancaria y configuración inicial del bot', () => {
  const negocioId = 'tenantA';
  const cuentaId = 'Nequi_3100000000';
  const base = 'negocios/tenantA';
  const cuenta = `${base}/cuentas_transferencia/${cuentaId}`;
  const revisiones = `${base}/conciliaciones_transferencias`;
  const revision = `${revisiones}/ventas_pos1`;
  const reserva = (ref: string) => `${base}/referencias_bancarias/${cuentaId}_${ref}`;
  const usuario = (uid: string) =>
    testEnv.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore();
  const datosCuenta = (uid: string) => ({
    negocioId, uid, entidad: 'Nequi', destino: '3100000000', alias: 'Principal',
    activa: true, revisadoEn: serverTimestamp(),
  });
  const primera = {
    negocioId, fuente: 'ventas', fuenteId: 'pos1', fecha: new Date(0),
    esperado: 700, recibido: 700, cuentaId, referencia: 'AB123', nota: '', version: 1, uid: 'admin-a',
  };

  // Reproduce las escrituras atómicas del servicio. Omitir una pieza permite
  // comprobar que las reglas protegen el contrato incluso sin la interfaz.
  function registrar(
    db: ReturnType<typeof usuario>,
    cambios: Partial<typeof primera> = {},
    opciones: { sinHistorial?: boolean; sinReserva?: boolean; liberar?: string } = {}
  ) {
    const datos = { ...primera, ...cambios, revisadoEn: serverTimestamp() };
    const cobroId = `${datos.fuente}_${datos.fuenteId}`;
    const ref = doc(db, revisiones, cobroId);
    const lote = writeBatch(db);
    lote.set(ref, datos);
    if (!opciones.sinHistorial) lote.set(doc(ref, 'historial', String(datos.version)), datos);
    if (!opciones.sinReserva) lote.set(doc(db, reserva(datos.referencia)), { negocioId, cobroId });
    if (opciones.liberar) lote.delete(doc(db, reserva(opciones.liberar)));
    return lote.commit();
  }

  beforeEach(async () => {
    await seedTenant(negocioId, 'admin-a', 'admin-a@example.com');
    await seedTenant(negocioId, 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com');
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      const venta = { ...buildValidSale(negocioId), metodoPago: 'transferencia', montoBonoRedimido: 300 };
      await setDoc(doc(db, 'ventas/pos1'), venta);
      await setDoc(doc(db, 'ventas/ajena'), { ...venta, negocioId: 'tenantB' });
      await setDoc(doc(db, 'ventas/efectivo'), { ...venta, metodoPago: 'efectivo' });
      await setDoc(doc(db, 'ventas/anulada'), { ...venta, estado: 'anulada' });
      await setDoc(doc(db, 'movimientos_cartera/abono1'), {
        negocioId, tipo: 'abono', metodoPago: 'transferencia', monto: 700, fecha: primera.fecha,
      });
    });
  });

  it('distingue un mes sin metas de un acceso a otro negocio', async () => {
    const ruta = 'metas_presupuestos/tenantA_2026-12';
    const propia = await assertSucceeds(getDoc(doc(usuario('cajero-a'), ruta)));
    expect(propia.exists()).toBe(false);
    await assertFails(getDoc(doc(usuario('admin-b'), ruta)));
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), ruta)));
    await assertFails(getDoc(doc(usuario('admin-a'), 'metas_presupuestos/tenantA_2026-13')));
  });

  it('permite consultar la configuración ausente únicamente al administrador del negocio', async () => {
    const ruta = 'configuracion/tenantA';
    const propia = await assertSucceeds(getDoc(doc(usuario('admin-a'), ruta)));
    expect(propia.exists()).toBe(false);
    await assertFails(getDoc(doc(usuario('cajero-a'), ruta)));
    await assertFails(getDoc(doc(usuario('admin-b'), ruta)));
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), ruta)));
  });

  it('restringe cuentas, cobros, referencias e historial al administrador propio', async () => {
    const admin = usuario('admin-a');
    await assertSucceeds(setDoc(doc(admin, cuenta), datosCuenta('admin-a')));
    await assertSucceeds(getDocs(collection(admin, base, 'cuentas_transferencia')));
    await assertSucceeds(getDoc(doc(admin, reserva('AB123'))));
    for (const uid of ['admin-b', 'cajero-a', '']) {
      const db = uid ? usuario(uid) : testEnv.unauthenticatedContext().firestore();
      await assertFails(getDoc(doc(db, cuenta)));
      await assertFails(setDoc(doc(db, cuenta), datosCuenta(uid)));
      await assertFails(registrar(db, { uid }));
    }
    await assertSucceeds(registrar(admin));
    for (const db of [usuario('admin-b'), usuario('cajero-a'), testEnv.unauthenticatedContext().firestore()]) {
      await assertFails(getDoc(doc(db, revision)));
      await assertFails(getDoc(doc(db, revision, 'historial', '1')));
      await assertFails(getDoc(doc(db, reserva('AB123'))));
    }
  });

  it('valida titular, identidad de la cuenta y estado activo al conciliar', async () => {
    const db = usuario('admin-a');
    const ref = doc(db, cuenta);
    await assertFails(setDoc(ref, datosCuenta('admin-b')));
    await assertFails(setDoc(ref, { ...datosCuenta('admin-a'), negocioId: 'tenantB' }));
    await assertFails(setDoc(ref, { ...datosCuenta('admin-a'), destino: '3100000001' }));
    await assertSucceeds(setDoc(ref, datosCuenta('admin-a')));
    await assertSucceeds(updateDoc(ref, { activa: false, revisadoEn: serverTimestamp() }));
    await assertFails(registrar(db));
    await assertFails(deleteDoc(ref));
    await assertSucceeds(updateDoc(ref, { activa: true, revisadoEn: serverTimestamp() }));
    await assertSucceeds(registrar(db));
  });

  it('exige un origen válido y el saldo real después de aplicar el bono', async () => {
    const db = usuario('admin-a');
    await assertSucceeds(setDoc(doc(db, cuenta), datosCuenta('admin-a')));
    for (const fuenteId of ['inexistente', 'ajena', 'anulada', 'efectivo']) {
      await assertFails(registrar(db, { fuenteId }));
    }
    await assertFails(registrar(db, { fecha: new Date(1000) }));
    await assertFails(registrar(db, { esperado: 1000, recibido: 1000 }));
    await assertFails(registrar(db, { recibido: -1, nota: 'Diferencia' }));
    await assertFails(registrar(db, { recibido: 699.5, nota: 'Diferencia' }));
    await assertFails(registrar(db, { recibido: 600 }));
    await assertSucceeds(registrar(db, { recibido: 600, nota: 'Faltan 100 pesos' }));
  });

  it('exige revisión, reserva exclusiva e historial idéntico en el mismo lote', async () => {
    const db = usuario('admin-a');
    await assertSucceeds(setDoc(doc(db, cuenta), datosCuenta('admin-a')));
    await assertFails(registrar(db, {}, { sinHistorial: true }));
    await assertFails(registrar(db, {}, { sinReserva: true }));
    await assertFails(setDoc(doc(db, reserva('AB123')), { negocioId, cobroId: 'ventas_pos1' }));
    expect((await getDoc(doc(db, revision))).exists()).toBe(false);
    await assertSucceeds(registrar(db));
    const abono = { fuente: 'movimientos_cartera', fuenteId: 'abono1' };
    await assertFails(registrar(db, abono));
    await assertFails(registrar(db, abono, { sinReserva: true }));
    await assertSucceeds(registrar(db, { ...abono, referencia: 'AB124' }));
    await assertFails(deleteDoc(doc(db, reserva('AB123'))));
    await assertFails(updateDoc(doc(db, revision, 'historial', '1'), { recibido: 1 }));
    await assertFails(deleteDoc(doc(db, revision)));
  });

  it('conserva versiones y libera la referencia previa al corregirla', async () => {
    const db = usuario('admin-a');
    await assertSucceeds(setDoc(doc(db, cuenta), datosCuenta('admin-a')));
    await assertSucceeds(registrar(db));
    const mismaReserva = { sinReserva: true };
    await assertFails(registrar(db, { version: 2 }, mismaReserva));
    await assertFails(registrar(db, { version: 3, nota: 'Salto de versión' }, mismaReserva));
    await assertSucceeds(registrar(db, { version: 2, recibido: 0, nota: 'Sin acreditar' }, mismaReserva));
    const correccion = { version: 3, referencia: 'CD456', nota: 'Referencia corregida' };
    await assertFails(registrar(db, correccion));
    await assertSucceeds(registrar(db, correccion, { liberar: 'AB123' }));
    expect((await getDoc(doc(db, reserva('AB123')))).exists()).toBe(false);
    expect((await getDoc(doc(db, reserva('CD456')))).data()?.cobroId).toBe('ventas_pos1');
    expect((await getDoc(doc(db, revision, 'historial', '2'))).data()?.recibido).toBe(0);
    expect((await getDocs(collection(db, revision, 'historial'))).size).toBe(3);
  });
});

describe.runIf(EMULATORS_AVAILABLE)('Firestore rules multi-tenant del menú', () => {
  it('mantiene público el menú', async () => {
    const db = testEnv.unauthenticatedContext().firestore();

    await assertSucceeds(getDoc(doc(db, 'productos', 'publico')));
    await assertSucceeds(getDoc(doc(db, 'categorias', 'publica')));
  });

  it('permite crear producto y categoría en el tenant propio', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const db = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();

    await assertSucceeds(
      setDoc(doc(db, 'productos', 'producto-a'), {
        nombre: 'Producto A',
        negocioId: 'tenantA',
      })
    );
    await assertSucceeds(
      setDoc(doc(db, 'categorias', 'categoria-a'), {
        nombre: 'Categoría A',
        activo: true,
        negocioId: 'tenantA',
      })
    );
  });

  it('impide escribir en otro tenant o cambiar el tenant de un documento', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const db = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const productoRef = doc(db, 'productos', 'producto-a');

    await assertFails(
      setDoc(productoRef, { nombre: 'Intruso', negocioId: 'tenantB' })
    );

    await assertSucceeds(
      setDoc(productoRef, { nombre: 'Propio', negocioId: 'tenantA' })
    );

    await assertFails(updateDoc(productoRef, { negocioId: 'tenantB' }));
  });

  it('bloquea usuarios sin perfil y negocios pendientes', async () => {
    const sinPerfil = testEnv
      .authenticatedContext('sin-perfil', { email: 'nadie@example.com' })
      .firestore();
    await assertFails(
      setDoc(doc(sinPerfil, 'productos', 'sin-perfil'), {
        nombre: 'No permitido',
        negocioId: 'tenantA',
      })
    );

    await seedTenant(
      'tenantPendiente',
      'admin-pendiente',
      'pendiente@example.com',
      'pendiente'
    );
    const pendiente = testEnv
      .authenticatedContext('admin-pendiente', {
        email: 'pendiente@example.com',
      })
      .firestore();
    await assertFails(
      setDoc(doc(pendiente, 'productos', 'pendiente'), {
        nombre: 'No permitido',
        negocioId: 'tenantPendiente',
      })
    );
  });

  it('autoriza al superadmin autenticado para La Parada', async () => {
    const db = testEnv
      .authenticatedContext('superadmin', { email: SUPER_ADMIN_EMAIL })
      .firestore();

    await assertSucceeds(
      setDoc(doc(db, 'productos', 'laparada'), {
        nombre: 'Producto La Parada',
        negocioId: 'laparada',
      })
    );
  });

  it('permite el alta de negocios en estado pendiente y bloquea el alta activa directa', async () => {
    const owner = testEnv
      .authenticatedContext('owner-nuevo', { email: 'owner@example.com' })
      .firestore();
    const negocioRef = doc(owner, 'negocios', 'tenantNuevo');

    // Bloquea crear directamente en estado activo
    await assertFails(
      setDoc(negocioRef, {
        id: 'tenantNuevo',
        propietarioEmail: 'owner@example.com',
        estado: 'activo',
        plan: 'basico',
        creadoEn: new Date(0),
      })
    );

    // Bloquea crear con email ajeno
    await assertFails(
      setDoc(negocioRef, {
        id: 'tenantNuevo',
        propietarioEmail: 'otro@example.com',
        estado: 'pendiente',
        plan: 'basico',
        creadoEn: new Date(0),
      })
    );

    // Permite crear en estado pendiente por el propietario autenticado
    await assertSucceeds(
      setDoc(negocioRef, {
        id: 'tenantNuevo',
        propietarioEmail: 'owner@example.com',
        estado: 'pendiente',
        plan: 'basico',
        creadoEn: new Date(0),
      })
    );
  });

  it('permite el registro del perfil inicial de propietario y bloquea perfiles ajenos o roles no autorizados', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'negocios', 'tenantNuevo'), {
        id: 'tenantNuevo',
        propietarioEmail: 'owner@example.com',
        estado: 'pendiente',
        plan: 'basico',
        creadoEn: new Date(0),
      });
    });
    const owner = testEnv
      .authenticatedContext('owner-nuevo', { email: 'owner@example.com' })
      .firestore();

    // Bloquea crear perfil para otro UID
    await assertFails(
      setDoc(doc(owner, 'usuarios_negocio', 'otro-uid'), {
        uid: 'otro-uid',
        email: 'owner@example.com',
        nombre: 'Owner',
        negocioId: 'tenantNuevo',
        rol: 'admin',
        activo: true,
        creadoEn: new Date(0),
      })
    );

    // Bloquea crear perfil con email ajeno
    await assertFails(
      setDoc(doc(owner, 'usuarios_negocio', 'owner-nuevo'), {
        uid: 'owner-nuevo',
        email: 'otro@example.com',
        nombre: 'Owner',
        negocioId: 'tenantNuevo',
        rol: 'admin',
        activo: true,
        creadoEn: new Date(0),
      })
    );

    // Bloquea rol no autorizado en auto-registro
    await assertFails(
      setDoc(doc(owner, 'usuarios_negocio', 'owner-nuevo'), {
        uid: 'owner-nuevo',
        email: 'owner@example.com',
        nombre: 'Owner',
        negocioId: 'tenantNuevo',
        rol: 'cajero',
        activo: true,
        creadoEn: new Date(0),
      })
    );

    // Permite registrar el perfil propio inicial como admin
    await assertSucceeds(
      setDoc(doc(owner, 'usuarios_negocio', 'owner-nuevo'), {
        uid: 'owner-nuevo',
        email: 'owner@example.com',
        nombre: 'Owner',
        negocioId: 'tenantNuevo',
        rol: 'admin',
        activo: true,
        creadoEn: new Date(0),
      })
    );
  });

  it('autoriza al superadmin a crear y eliminar negocios y lo restringe a otros usuarios', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const db = testEnv
      .authenticatedContext('superadmin', { email: SUPER_ADMIN_EMAIL })
      .firestore();
    const adminA = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();

    // Un admin normal no puede eliminar un negocio
    await assertFails(deleteDoc(doc(adminA, 'negocios', 'tenantA')));

    // El superadmin puede crear negocios
    await assertSucceeds(
      setDoc(doc(db, 'negocios', 'tenantNuevo'), {
        id: 'tenantNuevo',
        propietarioEmail: SUPER_ADMIN_EMAIL,
        estado: 'activo',
        plan: 'enterprise',
        creadoEn: new Date(0),
      })
    );

    // El superadmin puede eliminar negocios
    await assertSucceeds(deleteDoc(doc(db, 'negocios', 'tenantA')));
  });

  it.each<[string, unknown]>([
    ['estado', 'suspendido'],
    ['plan', 'enterprise'],
    ['id', 'otro-tenant'],
    ['propietarioEmail', 'otro@example.com'],
    ['propietarioNombre', 'Otro propietario'],
    ['creadoEn', new Date(1)],
    ['aprobadoEn', new Date(1)],
    ['notasAdmin', 'Nueva suscripción'],
    ['suscripcion', { activa: true }],
  ])('reserva %s a la administración de SuperAdmin e impide que el admin de tenant lo modifique', async (field, value) => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const admin = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const superadmin = testEnv
      .authenticatedContext('superadmin', { email: SUPER_ADMIN_EMAIL })
      .firestore();

    // El admin de tenant no puede alterar campos protegidos
    await assertFails(updateDoc(doc(admin, 'negocios', 'tenantA'), { [field]: value }));

    // El superadmin sí está autorizado para gestionar estos campos
    await assertSucceeds(updateDoc(doc(superadmin, 'negocios', 'tenantA'), { [field]: value }));
  });

  it('mantiene la edición operativa del negocio para admin y superadmin', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const admin = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const superadmin = testEnv
      .authenticatedContext('superadmin', { email: SUPER_ADMIN_EMAIL })
      .firestore();
    const operationalUpdate = {
      nombre: 'Nombre actualizado',
      telefono: '3001234567',
      ciudad: 'Cúcuta',
      direccion: 'Calle 1',
      logoUrl: null,
      actualizadoEn: new Date(1),
    };

    await assertSucceeds(updateDoc(doc(admin, 'negocios', 'tenantA'), operationalUpdate));
    await assertSucceeds(
      updateDoc(doc(superadmin, 'negocios', 'tenantA'), { nombre: 'Nombre corregido' })
    );
  });

  it('bloquea la edición operativa de otro negocio o desde un cajero', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    await seedTenant('tenantB', 'cajero-b', 'cajero-b@example.com', 'activo', 'cajero');
    const admin = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const cashier = testEnv
      .authenticatedContext('cajero-b', { email: 'cajero-b@example.com' })
      .firestore();

    await assertFails(updateDoc(doc(admin, 'negocios', 'tenantB'), { nombre: 'Intruso' }));
    await assertFails(updateDoc(doc(cashier, 'negocios', 'tenantB'), { nombre: 'Intruso' }));
  });

  it('impide que un admin de tenant se autoapruebe', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const db = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();

    await assertFails(
      updateDoc(doc(db, 'negocios', 'tenantA'), { estado: 'suspendido' })
    );
    await assertSucceeds(
      updateDoc(doc(db, 'negocios', 'tenantA'), { nombre: 'Nombre actualizado' })
    );
  });

  it('no expone domicilios a cualquier usuario autenticado', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'domicilios', 'pedido-1'), {
        clienteNombre: 'Cliente',
      });
    });

    const usuarioComun = testEnv
      .authenticatedContext('usuario-comun', { email: 'comun@example.com' })
      .firestore();
    await assertFails(getDoc(doc(usuarioComun, 'domicilios', 'pedido-1')));

    const empleadoLegacy = testEnv
      .authenticatedContext('empleado', { role: 'employee' })
      .firestore();
    await assertFails(getDoc(doc(empleadoLegacy, 'domicilios', 'pedido-1')));
  });

  it('limita el catálogo al admin y conserva la operación del cajero en su tenant', async () => {
    await seedTenant('tenantA', 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    const cajero = testEnv
      .authenticatedContext('cajero-a', { email: 'cajero-a@example.com' })
      .firestore();

    await assertFails(
      setDoc(doc(cajero, 'productos', 'producto-a'), {
        negocioId: 'tenantA',
        nombre: 'No autorizado',
      })
    );
    await assertFails(
      setDoc(doc(cajero, 'inventario', 'insumo-a'), {
        negocioId: 'tenantA',
        nombre: 'Harina',
      })
    );
    await assertSucceeds(
      setDoc(doc(cajero, 'entradas_inventario', 'entrada-a'), {
        negocioId: 'tenantA',
        insumoId: 'insumo-a',
      })
    );
    await assertFails(
      setDoc(doc(cajero, 'entradas_inventario', 'entrada-b'), {
        negocioId: 'tenantB',
        insumoId: 'insumo-b',
      })
    );
    await assertFails(
      updateDoc(doc(cajero, 'entradas_inventario', 'entrada-a'), {
        cantidad: 99,
      })
    );
    await assertFails(deleteDoc(doc(cajero, 'entradas_inventario', 'entrada-a')));
    await assertSucceeds(
      setDoc(doc(cajero, 'ventas', 'venta-a'), {
        negocioId: 'tenantA',
        total: 1000,
      })
    );
    await assertFails(
      setDoc(doc(cajero, 'ventas', 'venta-b'), {
        negocioId: 'tenantB',
        total: 1000,
      })
    );
  });

  it('rechaza una identidad persistida en ventas sin bloquear una venta legítima', async () => {
    await seedTenant('tenantA', 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    const cajero = testEnv
      .authenticatedContext('cajero-a', { email: 'cajero-a@example.com' })
      .firestore();

    await assertFails(
      setDoc(doc(cajero, 'ventas', 'venta-con-id'), {
        ...buildValidSale('tenantA'),
        id: 'venta-forjada',
      })
    );
    await assertSucceeds(
      setDoc(doc(cajero, 'ventas', 'venta-legitima'), buildValidSale('tenantA'))
    );
  });

  it('impide agregar una identidad persistida al actualizar una venta', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const admin = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const ventaRef = doc(admin, 'ventas', 'venta-a');

    await assertSucceeds(setDoc(ventaRef, buildValidSale('tenantA')));
    await assertFails(updateDoc(ventaRef, { id: 'venta-forjada' }));
  });

  it('conserva la venta y protege el folio del servidor', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'usuarios_negocio', 'cajero-a'), {
        uid: 'cajero-a',
        email: 'cajero-a@example.com',
        nombre: 'Cajero A',
        negocioId: 'tenantA',
        rol: 'cajero',
        activo: true,
        creadoEn: new Date(0),
      });
      await setDoc(doc(db, 'ventas', 'venta-a'), buildValidSale('tenantA'));
    });

    const cajero = testEnv
      .authenticatedContext('cajero-a', { email: 'cajero-a@example.com' })
      .firestore();
    const admin = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();

    await assertFails(deleteDoc(doc(cajero, 'ventas', 'venta-a')));
    await assertFails(deleteDoc(doc(admin, 'ventas', 'venta-a')));
    await assertSucceeds(getDoc(doc(cajero, 'ventas', 'pos_tenantA_operacion123')));
    await assertFails(getDoc(doc(cajero, 'ventas', 'pos_tenantB_operacion123')));
    await assertSucceeds(getDoc(doc(cajero, 'clientes', 'cli_tenantA_3101112222')));
    await assertFails(getDoc(doc(cajero, 'clientes', 'cli_tenantB_3101112222')));
    await assertSucceeds(getDoc(doc(cajero, 'configuraciones_fiscales', 'tenantA')));
    await assertFails(setDoc(doc(admin, 'ventas', 'folio'), {
      ...buildValidSale('tenantA'), consecutivoFiscal: 'POS-1',
    }));
    await assertFails(updateDoc(doc(admin, 'ventas', 'venta-a'), { emisionFiscal: true }));
    await assertSucceeds(updateDoc(doc(admin, 'ventas', 'venta-a'), { estado: 'anulada' }));
  });

  it('impide que un admin cree directamente el perfil de otra identidad', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const db = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();

    await assertFails(
      setDoc(doc(db, 'usuarios_negocio', 'cajero-nuevo'), {
        uid: 'cajero-nuevo',
        email: 'cajero-nuevo@example.com',
        nombre: 'Cajero Nuevo',
        negocioId: 'tenantA',
        rol: 'cajero',
        activo: true,
        creadoEn: new Date(0),
      })
    );
  });

  it('bloquea toda escritura directa de domicilios desde clientes públicos', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'domicilios', 'pedido-existente'), {
        negocioId: 'tenantA',
        clienteNombre: 'Cliente',
        estado: 'pendiente',
      });
    });

    const publicDb = testEnv.unauthenticatedContext().firestore();
    const customerDb = testEnv
      .authenticatedContext('cliente', { email: 'cliente@example.com' })
      .firestore();

    await assertFails(setDoc(doc(publicDb, 'domicilios', 'pedido-falso'), { total: 1 }));
    await assertFails(setDoc(doc(customerDb, 'domicilios', 'pedido-falso'), { total: 1 }));
    await assertFails(updateDoc(doc(customerDb, 'domicilios', 'pedido-existente'), { total: 1 }));
    await assertFails(deleteDoc(doc(customerDb, 'domicilios', 'pedido-existente')));
  });

  it('permite lectura pública de rastreo_pedidos pero bloquea toda escritura desde clientes', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'rastreo_pedidos', 'token-valido-123'), {
        codigo: 'LP-TEST12',
        estado: 'en_camino',
        negocioId: 'tenantA',
      });
    });

    const publicDb = testEnv.unauthenticatedContext().firestore();
    const customerDb = testEnv
      .authenticatedContext('cliente', { email: 'cliente@example.com' })
      .firestore();

    await assertSucceeds(getDoc(doc(publicDb, 'rastreo_pedidos', 'token-valido-123')));
    await assertFails(setDoc(doc(publicDb, 'rastreo_pedidos', 'token-intruso'), { total: 1 }));
    await assertFails(updateDoc(doc(customerDb, 'rastreo_pedidos', 'token-valido-123'), { estado: 'entregado' }));
    await assertFails(deleteDoc(doc(customerDb, 'rastreo_pedidos', 'token-valido-123')));
  });

  it('rechaza el cruce de tenant y permite el alta del POS solo en el tenant propio', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    await seedTenant('tenantB', 'cajero-b', 'cajero-b@example.com', 'activo', 'cajero');
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'domicilios', 'pedido-a'), {
        negocioId: 'tenantA',
        estado: 'pendiente',
      });
    });

    const otroTenant = testEnv
      .authenticatedContext('cajero-b', { email: 'cajero-b@example.com' })
      .firestore();
    await assertFails(getDoc(doc(otroTenant, 'domicilios', 'pedido-a')));
    await assertFails(updateDoc(doc(otroTenant, 'domicilios', 'pedido-a'), { estado: 'entregado' }));
    await assertSucceeds(
      setDoc(doc(otroTenant, 'domicilios', 'pedido-b'), {
        negocioId: 'tenantB',
        origen: 'pos',
      })
    );

    const empleadoLegacy = testEnv
      .authenticatedContext('empleado', { role: 'employee' })
      .firestore();
    await assertFails(
      setDoc(doc(empleadoLegacy, 'domicilios', 'pedido-pos'), {
        negocioId: 'laparada',
        origen: 'pos',
      })
    );
  });

  it('aísla las colecciones operativas entre dos tenants y exige queries acotadas', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com');
    const adminA = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const adminB = testEnv
      .authenticatedContext('admin-b', { email: 'admin-b@example.com' })
      .firestore();
    const collections = [
      'ventas',
      'domicilios',
      'inventario',
      'entradas_inventario',
      'gastos',
      'cierres_caja',
      'cajas',
    ];

    const basePayload = (negocioId: string, collectionName: string) =>
      collectionName === 'gastos'
        ? {
            negocioId,
            monto: 10000,
            concepto: 'Gasto de prueba',
            categoria: 'insumos',
          }
        : { negocioId };

    for (const collectionName of collections) {
      await assertSucceeds(
        setDoc(doc(adminA, collectionName, `${collectionName}-a`), basePayload('tenantA', collectionName))
      );
      await assertSucceeds(
        setDoc(doc(adminB, collectionName, `${collectionName}-b`), basePayload('tenantB', collectionName))
      );
      await assertSucceeds(
        getDocs(query(collection(adminA, collectionName), where('negocioId', '==', 'tenantA')))
      );
      await assertFails(getDocs(collection(adminA, collectionName)));
      await assertFails(getDoc(doc(adminA, collectionName, `${collectionName}-b`)));
      await assertFails(
        updateDoc(doc(adminA, collectionName, `${collectionName}-b`), { alterado: true })
      );
      await assertFails(
        setDoc(doc(adminA, collectionName, `${collectionName}-intruso`), {
          negocioId: 'tenantB',
        })
      );
    }
  });

  it('permite al superadmin cambiar de tenant sin mezclar resultados', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'ventas', 'venta-a'), {
        negocioId: 'tenantA',
        total: 1000,
      });
      await setDoc(doc(context.firestore(), 'ventas', 'venta-b'), {
        negocioId: 'tenantB',
        total: 2000,
      });
    });
    const superadmin = testEnv
      .authenticatedContext('superadmin', { email: SUPER_ADMIN_EMAIL })
      .firestore();

    const tenantA = await assertSucceeds(
      getDocs(query(collection(superadmin, 'ventas'), where('negocioId', '==', 'tenantA')))
    );
    const tenantB = await assertSucceeds(
      getDocs(query(collection(superadmin, 'ventas'), where('negocioId', '==', 'tenantB')))
    );

    expect(tenantA.docs.map((item) => item.id)).toEqual(['venta-a']);
    expect(tenantB.docs.map((item) => item.id)).toEqual(['venta-b']);
  });

  it('aísla configuración y fotos de transferencia por ruta de tenant', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com');
    const adminA = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' });
    const firestoreA = adminA.firestore();
    const storageA = adminA.storage();

    await assertSucceeds(
      setDoc(doc(firestoreA, 'configuracion', 'tenantA'), {
        negocioId: 'tenantA',
        activo: true,
      })
    );
    await assertFails(
      setDoc(doc(firestoreA, 'configuracion', 'tenantB'), {
        negocioId: 'tenantB',
        activo: true,
      })
    );
    await assertSucceeds(
      uploadBytes(ref(storageA, 'transferencias/tenantA/comprobante.jpg'), new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), {
        contentType: 'image/jpeg',
      })
    );
    await assertFails(
      uploadBytes(ref(storageA, 'transferencias/tenantB/comprobante.jpg'), new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), {
        contentType: 'image/jpeg',
      })
    );
    await assertFails(
      uploadBytes(ref(storageA, 'transferencias/comprobante-legado.jpg'), new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), {
        contentType: 'image/jpeg',
      })
    );
  });

  it('mantiene mensajes y eventos de proveedor bajo autoridad del backend', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com');
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'mensajes_whatsapp', 'mensaje-a'), {
        negocioId: 'tenantA',
        telefono: '3000000000',
        tipo: 'entrada',
        contenido: 'Hola',
        estado: 'entregado',
        creadoEn: new Date(0),
      });
      await setDoc(doc(context.firestore(), 'mensajes_whatsapp', 'mensaje-a', 'eventos_entrega', 'evento-a'), {
        negocioId: 'tenantA',
        tipo: 'entregado',
      });
    });
    const adminA = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const adminB = testEnv
      .authenticatedContext('admin-b', { email: 'admin-b@example.com' })
      .firestore();
    const mensajeA = doc(adminA, 'mensajes_whatsapp', 'mensaje-a');
    const eventoA = doc(adminA, 'mensajes_whatsapp', 'mensaje-a', 'eventos_entrega', 'evento-a');
    const eventoB = doc(adminB, 'mensajes_whatsapp', 'mensaje-a', 'eventos_entrega', 'evento-b');

    await assertSucceeds(getDoc(eventoA));
    await assertSucceeds(updateDoc(mensajeA, { estado: 'leido', actualizadoEn: new Date() }));
    await assertFails(updateDoc(mensajeA, { contenido: 'alterado' }));
    await assertFails(setDoc(doc(adminA, 'mensajes_whatsapp', 'mensaje-falso'), {
      negocioId: 'tenantA',
      telefono: '3000000000',
      tipo: 'salida',
      contenido: 'Mensaje falso',
      estado: 'enviado',
    }));
    await assertFails(setDoc(doc(adminA, 'mensajes_whatsapp', 'mensaje-a', 'eventos_entrega', 'evento-falso'), {
      negocioId: 'tenantA',
      tipo: 'leido',
    }));
    await assertFails(getDoc(doc(adminB, 'mensajes_whatsapp', 'mensaje-a', 'eventos_entrega', 'evento-a')));
    await assertFails(setDoc(eventoB, { estado: 'leido' }));
  });

  it('mantiene los eventos internos de webhooks fuera del alcance del cliente', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'webhook_eventos', 'evento-1'), {
        proveedor: 'externo',
        negocioId: 'tenantA',
      });
    });

    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const adminDb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const publicDb = testEnv.unauthenticatedContext().firestore();

    await assertFails(getDoc(doc(adminDb, 'webhook_eventos', 'evento-1')));
    await assertFails(
      setDoc(doc(adminDb, 'webhook_eventos', 'evento-falso'), {
        proveedor: 'externo',
      })
    );
    await assertFails(getDoc(doc(publicDb, 'webhook_eventos', 'evento-1')));
  });

  it('conserva las colecciones históricas de pagos cerradas a todos los clientes', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'transacciones_pago', 'historica-1'), {
        estado: 'archivada',
      });
      await setDoc(doc(context.firestore(), 'sesiones_pago', 'historica-1'), {
        estado: 'archivada',
      });
    });

    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const adminDb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const publicDb = testEnv.unauthenticatedContext().firestore();

    await assertFails(getDoc(doc(adminDb, 'transacciones_pago', 'historica-1')));
    await assertFails(setDoc(doc(adminDb, 'transacciones_pago', 'nueva'), { monto: 1000 }));
    await assertFails(getDoc(doc(adminDb, 'sesiones_pago', 'historica-1')));
    await assertFails(setDoc(doc(publicDb, 'sesiones_pago', 'nueva'), { estado: 'activa' }));
  });

  it('mantiene privados los controles internos del endpoint de pedidos', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const adminDb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const publicDb = testEnv.unauthenticatedContext().firestore();

    await assertFails(getDoc(doc(adminDb, '_idempotencia_pedidos_publicos', 'registro-1')));
    await assertFails(
      setDoc(doc(adminDb, '_idempotencia_pedidos_publicos', 'registro-1'), { ok: true })
    );
    await assertFails(getDoc(doc(publicDb, '_limites_pedidos_publicos', 'registro-1')));
    await assertFails(
      setDoc(doc(publicDb, '_limites_pedidos_publicos', 'registro-1'), { count: 1 })
    );
    await assertFails(getDoc(doc(adminDb, '_ordenes_whatsapp_activas', 'registro-1')));
    await assertFails(
      setDoc(doc(adminDb, '_ordenes_whatsapp_activas', 'registro-1'), {
        negocioId: 'tenantA',
        ordenId: 'orden-1',
      })
    );
  });

  it('aísla metas_presupuestos por tenant y restringe edición a administradores', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'usuarios_negocio', 'cajero-a'), {
        uid: 'cajero-a',
        email: 'cajero-a@example.com',
        nombre: 'Cajero A',
        negocioId: 'tenantA',
        rol: 'cajero',
        activo: true,
        creadoEn: new Date(0),
      });
    });

    const adminADb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const cajeroADb = testEnv
      .authenticatedContext('cajero-a', { email: 'cajero-a@example.com' })
      .firestore();
    const adminBDb = testEnv
      .authenticatedContext('admin-b', { email: 'admin-b@example.com' })
      .firestore();

    await assertSucceeds(
      setDoc(doc(adminADb, 'metas_presupuestos', 'tenantA_2026-11'), {
        negocioId: 'tenantA',
        mesKey: '2026-11',
        metaVentasMensualCOP: 20000000,
      })
    );

    await assertSucceeds(getDoc(doc(cajeroADb, 'metas_presupuestos', 'tenantA_2026-11')));
    await assertFails(
      setDoc(doc(cajeroADb, 'metas_presupuestos', 'tenantA_2026-12'), {
        negocioId: 'tenantA',
        mesKey: '2026-12',
        metaVentasMensualCOP: 25000000,
      })
    );
    await assertFails(getDoc(doc(adminBDb, 'metas_presupuestos', 'tenantA_2026-11')));
  });

  it('permite lectura pública de promociones solo si están activas y aísla escritura administrativa', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'promociones', 'promo-activa-a'), {
        negocioId: 'tenantA',
        nombre: 'Happy Hour Activo',
        activo: true,
        usosActuales: 0,
      });
      await setDoc(doc(db, 'promociones', 'promo-inactiva-a'), {
        negocioId: 'tenantA',
        nombre: 'Promo Pausada',
        activo: false,
        usosActuales: 0,
      });
    });

    const publicDb = testEnv.unauthenticatedContext().firestore();
    const adminADb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const adminBDb = testEnv
      .authenticatedContext('admin-b', { email: 'admin-b@example.com' })
      .firestore();

    await assertSucceeds(getDoc(doc(publicDb, 'promociones', 'promo-activa-a')));
    await assertFails(getDoc(doc(publicDb, 'promociones', 'promo-inactiva-a')));
    await assertSucceeds(getDoc(doc(adminADb, 'promociones', 'promo-inactiva-a')));
    await assertFails(getDoc(doc(adminBDb, 'promociones', 'promo-inactiva-a')));
    await assertFails(
      setDoc(doc(adminBDb, 'promociones', 'promo-forjada-a'), {
        negocioId: 'tenantA',
        nombre: 'Promo Forjada',
        activo: true,
        usosActuales: 0,
      })
    );
    await assertFails(deleteDoc(doc(adminBDb, 'promociones', 'promo-activa-a')));
  });

  it('endurece las escrituras públicas de menú QR en mesas, cuentas_mesas y domicilios', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'mesas', 'mesa-1'), {
        negocioId: 'tenantA',
        numero: 1,
        nombre: 'Mesa 1',
        capacidad: 4,
        zona: 'Salón',
        estado: 'libre',
        totalActual: 0,
      });
      await setDoc(doc(db, 'cuentas_mesas', 'cuenta-1'), {
        negocioId: 'tenantA',
        mesaId: 'mesa-1',
        estado: 'abierta',
        total: 25000,
        rondas: [],
        items: [],
      });
    });

    const publicDb = testEnv.unauthenticatedContext().firestore();

    // Llamado al mesero en mesa libre sin cambiar estado o metadatos de mesa
    await assertSucceeds(
      updateDoc(doc(publicDb, 'mesas', 'mesa-1'), {
        negocioId: 'tenantA',
        llamadoPendiente: { id: 'notif-1', tipo: 'llamado', motivo: 'Servilletas', atendido: false },
        actualizadoEn: new Date(1),
      })
    );
    await assertFails(
      updateDoc(doc(publicDb, 'mesas', 'mesa-1'), {
        nombre: 'Mesa Hackeada',
        capacidad: 99,
      })
    );

    // Las cuentas de mesa se abren en servidor
    await assertFails(
      setDoc(doc(publicDb, 'cuentas_mesas', 'cuenta-falsa'), {
        negocioId: 'tenantA',
        mesaId: 'mesa-1',
        estado: 'cobrada',
        total: 0,
      })
    );
    await assertFails(
      setDoc(doc(publicDb, 'cuentas_mesas', 'cuenta-nueva'), {
        negocioId: 'tenantA',
        mesaId: 'mesa-1',
        estado: 'abierta',
        total: 0,
      })
    );

    // Actualización de cuenta pública no puede reducir total ni marcar cobrada ni inyectar descuento
    await assertFails(
      updateDoc(doc(publicDb, 'cuentas_mesas', 'cuenta-1'), {
        total: 1000,
      })
    );
    await assertFails(
      updateDoc(doc(publicDb, 'cuentas_mesas', 'cuenta-1'), {
        estado: 'cobrada',
      })
    );
    await assertFails(
      updateDoc(doc(publicDb, 'cuentas_mesas', 'cuenta-1'), {
        descuento: 20000,
      })
    );
    await assertSucceeds(
      updateDoc(doc(publicDb, 'cuentas_mesas', 'cuenta-1'), {
        estado: 'por_cobrar',
        actualizadoEn: new Date(2),
      })
    );

    // Toda comanda pública requiere validación de servidor
    await assertFails(setDoc(doc(publicDb, 'domicilios', 'directa'), {
      negocioId: 'tenantA', origen: 'pos', estado: 'pendiente', items: [], total: 12000,
    }));
    await assertFails(
      setDoc(doc(publicDb, 'domicilios', 'comanda-invalida'), {
        negocioId: 'tenantA',
        origen: 'pos',
        estado: 'entregado',
        items: [],
        total: 10000,
      })
    );
    await assertFails(
      setDoc(doc(publicDb, 'domicilios', 'comanda-negativa'), {
        negocioId: 'tenantA',
        origen: 'pos',
        estado: 'pendiente',
        items: [],
        total: -500,
      })
    );
  });

  it('protege el tarifario de zonas de domicilio por tenant y restringe escritura a admin', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com');
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'usuarios_negocio', 'cajero-a'), {
        uid: 'cajero-a',
        email: 'cajero-a@example.com',
        negocioId: 'tenantA',
        rol: 'cajero',
        activo: true,
      });
    });

    const adminA = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const cajeroA = testEnv
      .authenticatedContext('cajero-a', { email: 'cajero-a@example.com' })
      .firestore();
    const publicDb = testEnv.unauthenticatedContext().firestore();

    await assertSucceeds(
      setDoc(doc(adminA, 'configuraciones_zonas_domicilio', 'tenantA'), {
        negocioId: 'tenantA',
        habilitarTarifaAutomatica: true,
        tarifaPorDefecto: 5000,
        tiempoEstimadoPorDefectoMin: 30,
        zonas: [],
      })
    );

    await assertFails(
      setDoc(doc(cajeroA, 'configuraciones_zonas_domicilio', 'tenantA'), {
        negocioId: 'tenantA',
        habilitarTarifaAutomatica: true,
        tarifaPorDefecto: 5000,
        tiempoEstimadoPorDefectoMin: 30,
        zonas: [],
      })
    );

    await assertFails(
      setDoc(doc(adminA, 'configuraciones_zonas_domicilio', 'tenantB'), {
        negocioId: 'tenantB',
        habilitarTarifaAutomatica: true,
        tarifaPorDefecto: 5000,
        tiempoEstimadoPorDefectoMin: 30,
        zonas: [],
      })
    );

    await assertSucceeds(getDoc(doc(publicDb, 'configuraciones_zonas_domicilio', 'tenantA')));
    await assertFails(
      setDoc(doc(publicDb, 'configuraciones_zonas_domicilio', 'tenantA'), {
        negocioId: 'tenantA',
        tarifaPorDefecto: 0,
      })
    );
  });
});

describe.runIf(EMULATORS_AVAILABLE)('Storage rules multi-tenant de fotos', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

  it('permite una imagen del tenant propio', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const storage = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .storage();

    await assertSucceeds(
      uploadBytes(ref(storage, 'productos/tenantA/item/foto.jpg'), jpeg, {
        contentType: 'image/jpeg',
      })
    );

    const publicStorage = testEnv.unauthenticatedContext().storage();
    await assertSucceeds(
      getBytes(ref(publicStorage, 'productos/tenantA/item/foto.jpg'))
    );
  });

  it('bloquea otro tenant, usuarios sin perfil y negocios pendientes', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const storage = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .storage();
    await assertFails(
      uploadBytes(ref(storage, 'productos/tenantB/item/foto.jpg'), jpeg, {
        contentType: 'image/jpeg',
      })
    );

    const sinPerfil = testEnv
      .authenticatedContext('sin-perfil', { email: 'nadie@example.com' })
      .storage();
    await assertFails(
      uploadBytes(ref(sinPerfil, 'productos/tenantA/item/foto.jpg'), jpeg, {
        contentType: 'image/jpeg',
      })
    );

    await seedTenant(
      'tenantPendiente',
      'admin-pendiente',
      'pendiente@example.com',
      'pendiente'
    );
    const pendiente = testEnv
      .authenticatedContext('admin-pendiente', {
        email: 'pendiente@example.com',
      })
      .storage();
    await assertFails(
      uploadBytes(
        ref(pendiente, 'productos/tenantPendiente/item/foto.jpg'),
        jpeg,
        { contentType: 'image/jpeg' }
      )
    );
  });

  it('rechaza contenido que no sea imagen', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const storage = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .storage();

    await assertFails(
      uploadBytes(ref(storage, 'productos/tenantA/item/datos.txt'), jpeg, {
        contentType: 'text/plain',
      })
    );
  });

  it('rechaza imágenes de 2 MiB o más', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com');
    const storage = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .storage();

    await assertFails(
      uploadBytes(
        ref(storage, 'productos/tenantA/item/grande.jpg'),
        new Uint8Array(2 * 1024 * 1024),
        { contentType: 'image/jpeg' }
      )
    );
  });

  it('autoriza la foto de La Parada al superadmin autenticado', async () => {
    const storage = testEnv
      .authenticatedContext('superadmin', { email: SUPER_ADMIN_EMAIL })
      .storage();

    await assertSucceeds(
      uploadBytes(ref(storage, 'productos/laparada/item/foto.jpg'), jpeg, {
        contentType: 'image/jpeg',
      })
    );
  });
});

describe.runIf(EMULATORS_AVAILABLE)('Firestore rules multi-tenant de cotizaciones y catering', () => {
  it('aísla lectura, creación y actualización por negocioId e impide inyectar campo id o borrar por cajero', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');

    const adminADb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const cajeroADb = testEnv
      .authenticatedContext('cajero-a', { email: 'cajero-a@example.com' })
      .firestore();
    const adminBDb = testEnv
      .authenticatedContext('admin-b', { email: 'admin-b@example.com' })
      .firestore();

    const cotRefA = doc(cajeroADb, 'cotizaciones', 'cot-a1');
    // Rechaza si intenta incluir campo mutable id
    await assertFails(
      setDoc(cotRefA, {
        id: 'spoof',
        negocioId: 'tenantA',
        codigo: 'COT-2026-001',
        totalCotizado: 200000,
      })
    );

    // Permite crear cotización válida en el tenant propio
    await assertSucceeds(
      setDoc(cotRefA, {
        negocioId: 'tenantA',
        codigo: 'COT-2026-001',
        totalCotizado: 200000,
        estado: 'borrador',
      })
    );

    // Bloquea lectura/escritura cross-tenant
    await assertFails(getDoc(doc(adminBDb, 'cotizaciones', 'cot-a1')));
    await assertFails(updateDoc(doc(adminBDb, 'cotizaciones', 'cot-a1'), { estado: 'aprobada' }));

    // Bloquea cambio de negocioId y eliminación por cajero; permite eliminar al admin
    await assertFails(updateDoc(cotRefA, { negocioId: 'tenantB' }));
    await assertFails(deleteDoc(cotRefA));
    await assertSucceeds(deleteDoc(doc(adminADb, 'cotizaciones', 'cot-a1')));
  });
});

describe.runIf(EMULATORS_AVAILABLE)('Firestore rules multi-tenant de bonos de regalo y tarjetas prepago', () => {
  it('protege aislamiento por negocioId, saldo >= 0, inmutabilidad de codigo/montoInicial y ledger inmutable', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');

    const adminADb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const cajeroADb = testEnv
      .authenticatedContext('cajero-a', { email: 'cajero-a@example.com' })
      .firestore();
    const adminBDb = testEnv
      .authenticatedContext('admin-b', { email: 'admin-b@example.com' })
      .firestore();

    const bonoRefA = doc(cajeroADb, 'bonos_prepago', 'bono_tenantA_BON-2026-TEST01');

    // Rechaza saldo negativo o inyección de id
    await assertFails(
      setDoc(bonoRefA, {
        id: 'fake-id',
        negocioId: 'tenantA',
        codigo: 'BON-2026-TEST01',
        tipo: 'bono_regalo',
        estado: 'activo',
        metodoPagoEmision: 'efectivo',
        montoInicial: 50000,
        saldoActual: 50000,
      })
    );
    await assertFails(
      setDoc(bonoRefA, {
        negocioId: 'tenantA',
        codigo: 'BON-2026-TEST01',
        tipo: 'bono_regalo',
        estado: 'activo',
        metodoPagoEmision: 'efectivo',
        montoInicial: 50000,
        saldoActual: -100,
      })
    );

    // Permite creación válida
    await assertSucceeds(
      setDoc(bonoRefA, {
        negocioId: 'tenantA',
        codigo: 'BON-2026-TEST01',
        tipo: 'bono_regalo',
        estado: 'activo',
        metodoPagoEmision: 'efectivo',
        montoInicial: 50000,
        saldoActual: 50000,
      })
    );

    // Rechaza alteración de código o montoInicial o saldo negativo
    await assertFails(updateDoc(bonoRefA, { codigo: 'OTRO-9999' }));
    await assertFails(updateDoc(bonoRefA, { montoInicial: 999999 }));
    await assertFails(updateDoc(bonoRefA, { saldoActual: -1 }));

    // Permite redención válida en tenantA
    await assertSucceeds(updateDoc(bonoRefA, { saldoActual: 20000 }));

    // Bloquea lectura/escritura desde tenantB y borrado por cajero
    await assertFails(getDoc(doc(adminBDb, 'bonos_prepago', 'bono_tenantA_BON-2026-TEST01')));
    await assertFails(
      updateDoc(doc(adminBDb, 'bonos_prepago', 'bono_tenantA_BON-2026-TEST01'), {
        saldoActual: 0,
      })
    );
    await assertFails(deleteDoc(bonoRefA));

    // Ledger inmutable movimientos_bonos
    const movRefA = doc(cajeroADb, 'movimientos_bonos', 'mov-bono-1');
    await assertSucceeds(
      setDoc(movRefA, {
        negocioId: 'tenantA',
        bonoId: 'bono_tenantA_BON-2026-TEST01',
        tipo: 'emision',
        monto: 50000,
        saldoPrevio: 0,
        saldoResultante: 50000,
      })
    );
    await assertFails(updateDoc(movRefA, { monto: 1000 }));
    await assertFails(getDoc(doc(adminBDb, 'movimientos_bonos', 'mov-bono-1')));
    await assertSucceeds(deleteDoc(doc(adminADb, 'bonos_prepago', 'bono_tenantA_BON-2026-TEST01')));
  });
});

describe.runIf(EMULATORS_AVAILABLE)('Firestore rules multi-tenant de movimientos de caja y cortes X', () => {
  it('protege aislamiento por negocioId, montos > 0 e inmutabilidad del ledger de caja y cortes X', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');

    const adminADb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const cajeroADb = testEnv
      .authenticatedContext('cajero-a', { email: 'cajero-a@example.com' })
      .firestore();
    const adminBDb = testEnv
      .authenticatedContext('admin-b', { email: 'admin-b@example.com' })
      .firestore();

    const movRefA = doc(cajeroADb, 'movimientos_caja', 'mov-caja-a1');

    // Rechaza monto <= 0 o inyección de id
    await assertFails(
      setDoc(movRefA, {
        id: 'fake-id',
        negocioId: 'tenantA',
        tipo: 'sangria_caja_fuerte',
        monto: 100000,
        motivo: 'Retiro a caja fuerte',
      })
    );
    await assertFails(
      setDoc(movRefA, {
        negocioId: 'tenantA',
        tipo: 'sangria_caja_fuerte',
        monto: 0,
        motivo: 'Retiro en cero',
      })
    );

    // Permite creación válida por cajero en su tenant
    await assertSucceeds(
      setDoc(movRefA, {
        negocioId: 'tenantA',
        tipo: 'sangria_caja_fuerte',
        monto: 200000,
        motivo: 'Retiro a caja fuerte por exceso de efectivo',
      })
    );

    // Ledger inmutable: prohíbe update y borrado por cajero o acceso cross-tenant
    await assertFails(updateDoc(movRefA, { monto: 50000 }));
    await assertFails(deleteDoc(movRefA));
    await assertFails(getDoc(doc(adminBDb, 'movimientos_caja', 'mov-caja-a1')));
    await assertSucceeds(deleteDoc(doc(adminADb, 'movimientos_caja', 'mov-caja-a1')));

    // Cortes X inmutables
    const corteRefA = doc(cajeroADb, 'cortes_x', 'corte-x-a1');
    await assertSucceeds(
      setDoc(corteRefA, {
        negocioId: 'tenantA',
        cajeroSaliente: 'Cajero Turno A',
        efectivoEsperado: 150000,
      })
    );
    await assertFails(updateDoc(corteRefA, { efectivoEsperado: 0 }));
    await assertFails(getDoc(doc(adminBDb, 'cortes_x', 'corte-x-a1')));
    await assertSucceeds(deleteDoc(doc(adminADb, 'cortes_x', 'corte-x-a1')));
  });
});

describe.runIf(EMULATORS_AVAILABLE)('Firestore rules multi-tenant de lotes_inventario (PEPS / FIFO)', () => {
  it('protege aislamiento por negocioId, inmutabilidad de codigoLote/cantidadInicial y rangos sanitarios', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');

    const adminADb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const cajeroADb = testEnv
      .authenticatedContext('cajero-a', { email: 'cajero-a@example.com' })
      .firestore();
    const adminBDb = testEnv
      .authenticatedContext('admin-b', { email: 'admin-b@example.com' })
      .firestore();

    const loteRefA = doc(cajeroADb, 'lotes_inventario', 'lote-a1');

    // Rechaza inyección de campo id, cantidadDisponible > cantidadInicial o fecha inválida
    await assertFails(
      setDoc(loteRefA, {
        id: 'fake-id',
        negocioId: 'tenantA',
        insumoId: 'ins-queso',
        insumoNombre: 'Queso Costeño',
        codigoLote: 'LOT-20261123-AA01',
        cantidadInicial: 10,
        cantidadDisponible: 10,
        cantidadConsumida: 0,
        costoUnitario: 18000,
        estado: 'activo',
        fechaVencimiento: '2026-11-30',
      })
    );
    await assertFails(
      setDoc(loteRefA, {
        negocioId: 'tenantA',
        insumoId: 'ins-queso',
        insumoNombre: 'Queso Costeño',
        codigoLote: 'LOT-20261123-AA01',
        cantidadInicial: 10,
        cantidadDisponible: 12,
        cantidadConsumida: 0,
        costoUnitario: 18000,
        estado: 'activo',
      })
    );
    await assertFails(
      setDoc(loteRefA, {
        negocioId: 'tenantA',
        insumoId: 'ins-queso',
        insumoNombre: 'Queso Costeño',
        codigoLote: 'LOT-20261123-AA01',
        cantidadInicial: 10,
        cantidadDisponible: 10,
        cantidadConsumida: 0,
        costoUnitario: 18000,
        estado: 'activo',
        fechaVencimiento: '30/11/2026',
      })
    );

    // Creación válida dentro del tenant
    await assertSucceeds(
      setDoc(loteRefA, {
        negocioId: 'tenantA',
        insumoId: 'ins-queso',
        insumoNombre: 'Queso Costeño',
        codigoLote: 'LOT-20261123-AA01',
        cantidadInicial: 10,
        cantidadDisponible: 10,
        cantidadConsumida: 0,
        costoUnitario: 18000,
        estado: 'activo',
        fechaVencimiento: '2026-11-30',
      })
    );

    // Consumo operativo permitido para miembro del tenant
    await assertSucceeds(
      updateDoc(loteRefA, {
        cantidadDisponible: 6,
        cantidadConsumida: 4,
      })
    );

    // Prohíbe alterar codigoLote, cantidadInicial o dejar cantidadDisponible negativa
    await assertFails(updateDoc(loteRefA, { codigoLote: 'LOT-ALTERADO' }));
    await assertFails(updateDoc(loteRefA, { cantidadInicial: 99 }));
    await assertFails(updateDoc(loteRefA, { cantidadDisponible: -1 }));

    // Aislamiento cross-tenant y delete exclusivo para admin
    await assertFails(getDoc(doc(adminBDb, 'lotes_inventario', 'lote-a1')));
    await assertFails(deleteDoc(loteRefA));
    await assertSucceeds(deleteDoc(doc(adminADb, 'lotes_inventario', 'lote-a1')));
  });
});

describe.runIf(EMULATORS_AVAILABLE)('Firestore rules multi-tenant de Bitácora Sanitaria BPM', () => {
  it('protege aislamiento por negocioId, rangos térmicos, inmutabilidad de aceite y cierre de checklists', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cocinero-a', 'cocinero-a@example.com', 'activo', 'cocinero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');

    const adminADb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const cocineroADb = testEnv
      .authenticatedContext('cocinero-a', { email: 'cocinero-a@example.com' })
      .firestore();
    const adminBDb = testEnv
      .authenticatedContext('admin-b', { email: 'admin-b@example.com' })
      .firestore();

    // Config BPM solo writable por admin del tenant
    const cfgRefA = doc(adminADb, 'configuraciones_bpm', 'tenantA');
    const cfgRefCocinero = doc(cocineroADb, 'configuraciones_bpm', 'tenantA');
    await assertFails(
      setDoc(cfgRefCocinero, {
        negocioId: 'tenantA',
        equiposFrio: [],
        freidoras: [],
        plantillaApertura: [],
        plantillaCierre: [],
      })
    );
    await assertSucceeds(
      setDoc(cfgRefA, {
        negocioId: 'tenantA',
        equiposFrio: [{ id: 'eq-1', nombre: 'Nevera 1' }],
        freidoras: [{ id: 'fre-1', nombre: 'Freidora 1' }],
        plantillaApertura: [{ id: 'ap-1', titulo: 'Lavado manos' }],
        plantillaCierre: [{ id: 'ci-1', titulo: 'Limpieza' }],
      })
    );
    await assertSucceeds(getDoc(cfgRefCocinero));
    await assertFails(getDoc(doc(adminBDb, 'configuraciones_bpm', 'tenantA')));

    // Temperaturas BPM: validación de rango e inmutabilidad de medición al resolver desvío
    const tempRefA = doc(cocineroADb, 'registros_temperatura_bpm', 'temp-a1');
    await assertFails(
      setDoc(tempRefA, {
        negocioId: 'tenantA',
        equipoId: 'eq-1',
        equipoNombre: 'Nevera 1',
        tipoEquipo: 'refrigeracion',
        temperaturaC: 400,
        estadoConformidad: 'critico',
        franja: 'apertura',
        fechaIso: '2026-11-24',
        responsableNombre: 'Cocinero A',
      })
    );
    await assertSucceeds(
      setDoc(tempRefA, {
        negocioId: 'tenantA',
        equipoId: 'eq-1',
        equipoNombre: 'Nevera 1',
        tipoEquipo: 'refrigeracion',
        temperaturaC: 8.5,
        estadoConformidad: 'critico',
        franja: 'apertura',
        fechaIso: '2026-11-24',
        responsableNombre: 'Cocinero A',
        resuelto: false,
      })
    );
    await assertSucceeds(
      updateDoc(tempRefA, {
        accionCorrectiva: 'Se ajustó empaque y bajó a 2.5 °C',
        resuelto: true,
        resueltoPor: 'Cocinero A',
      })
    );
    await assertFails(updateDoc(tempRefA, { temperaturaC: 2.0 }));
    await assertFails(getDoc(doc(adminBDb, 'registros_temperatura_bpm', 'temp-a1')));

    // Aceite de freidoras: historial inmutable
    const oilRefA = doc(cocineroADb, 'registros_aceite_bpm', 'oil-a1');
    await assertSucceeds(
      setDoc(oilRefA, {
        negocioId: 'tenantA',
        freidoraId: 'fre-1',
        freidoraNombre: 'Freidora #1',
        tipoEvento: 'cambio_completo',
        colorAceite: 'claro_optimo',
        estadoAceite: 'optimo',
        fechaIso: '2026-11-24',
        litrosCambiados: 15,
        responsableNombre: 'Cocinero A',
      })
    );
    await assertFails(updateDoc(oilRefA, { litrosCambiados: 20 }));

    // Checklists BPM: tipo y fechaIso inmutables en update
    const chkRefA = doc(cocineroADb, 'checklists_bpm', 'tenantA_2026-11-24_apertura');
    await assertSucceeds(
      setDoc(chkRefA, {
        negocioId: 'tenantA',
        tipo: 'apertura',
        estado: 'en_progreso',
        fechaIso: '2026-11-24',
        items: [{ id: 'ap-1', estado: 'cumple' }],
        totalItems: 1,
        porcentajeCumplimiento: 100,
        responsableNombre: 'Cocinero A',
      })
    );
    await assertSucceeds(
      updateDoc(chkRefA, {
        estado: 'completado',
        porcentajeCumplimiento: 100,
      })
    );
    await assertFails(updateDoc(chkRefA, { tipo: 'cierre' }));
    await assertFails(deleteDoc(chkRefA));
    await assertSucceeds(deleteDoc(doc(adminADb, 'checklists_bpm', 'tenantA_2026-11-24_apertura')));
  });
});

describe.runIf(EMULATORS_AVAILABLE)('Firestore rules multi-tenant de Mantenimiento Preventivo y Fallas KDS', () => {
  it('protege aislamiento por negocioId, inmutabilidad de órdenes y reporte de fallas desde cocina', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cocinero-a', 'cocinero-a@example.com', 'activo', 'cocinero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');

    const adminADb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const cocineroADb = testEnv
      .authenticatedContext('cocinero-a', { email: 'cocinero-a@example.com' })
      .firestore();
    const adminBDb = testEnv
      .authenticatedContext('admin-b', { email: 'admin-b@example.com' })
      .firestore();

    const eqRefA = doc(adminADb, 'equipos_mantenimiento', 'eq-mant-a1');
    const eqRefCocinero = doc(cocineroADb, 'equipos_mantenimiento', 'eq-mant-a1');

    // Cocinero no puede crear activos nuevos; admin sí
    await assertFails(
      setDoc(eqRefCocinero, {
        negocioId: 'tenantA',
        codigoActivo: 'COC-001',
        nombre: 'Freidora #1',
        categoria: 'coccion',
        estadoOperativo: 'operativo',
        frecuenciaPreventivoDias: 90,
        costoAcumuladoCOP: 0,
        totalIntervenciones: 0,
        activo: true,
      })
    );
    await assertSucceeds(
      setDoc(eqRefA, {
        negocioId: 'tenantA',
        codigoActivo: 'COC-001',
        nombre: 'Freidora #1',
        categoria: 'coccion',
        estadoOperativo: 'operativo',
        frecuenciaPreventivoDias: 90,
        costoAcumuladoCOP: 0,
        totalIntervenciones: 0,
        activo: true,
      })
    );
    await assertFails(getDoc(doc(adminBDb, 'equipos_mantenimiento', 'eq-mant-a1')));

    // Cocinero puede reportar falla y marcar estadoOperativo con_falla/fuera_servicio únicamente
    const fallaRefA = doc(cocineroADb, 'reportes_falla_equipos', 'falla-a1');
    await assertSucceeds(
      setDoc(fallaRefA, {
        negocioId: 'tenantA',
        equipoId: 'eq-mant-a1',
        equipoNombre: 'Freidora #1',
        categoriaEquipo: 'coccion',
        severidad: 'critica',
        detieneOperacion: true,
        descripcion: 'No enciende quemador piloto',
        estado: 'abierta',
        origenReporte: 'cocina_kds',
        fechaIso: '2026-11-24',
        reportadoPor: 'Cocinero A',
      })
    );
    await assertSucceeds(
      updateDoc(eqRefCocinero, {
        estadoOperativo: 'fuera_servicio',
      })
    );
    await assertFails(updateDoc(eqRefCocinero, { nombre: 'Alterado por cocinero' }));

    // Órdenes de mantenimiento: solo admin crea, historial inmutable
    const ordenRefA = doc(adminADb, 'ordenes_mantenimiento', 'ord-mant-a1');
    await assertSucceeds(
      setDoc(ordenRefA, {
        negocioId: 'tenantA',
        equipoId: 'eq-mant-a1',
        equipoNombre: 'Freidora #1',
        categoriaEquipo: 'coccion',
        tipo: 'correctivo',
        descripcionTrabajo: 'Cambio de termopila y limpieza',
        fechaIso: '2026-11-24',
        tecnicoNombre: 'TecniCocinas',
        costoCOP: 120000,
        conciliadoConGasto: true,
        responsableNombre: 'Admin A',
        estadoEquipoResultante: 'operativo',
      })
    );
    await assertFails(updateDoc(ordenRefA, { costoCOP: 0 }));
    await assertFails(getDoc(doc(adminBDb, 'ordenes_mantenimiento', 'ord-mant-a1')));

    // Resolución controlada de falla y limpieza admin
    await assertSucceeds(
      updateDoc(fallaRefA, {
        estado: 'resuelta',
        resueltoPor: 'Admin A',
        ordenMantenimientoId: 'ord-mant-a1',
      })
    );
    await assertSucceeds(deleteDoc(ordenRefA));
    await assertSucceeds(deleteDoc(doc(adminADb, 'reportes_falla_equipos', 'falla-a1')));
    await assertSucceeds(deleteDoc(eqRefA));
  });
});

describe.runIf(EMULATORS_AVAILABLE)('Firestore rules multi-tenant de Reclamos, PQRS y Garantías', () => {
  it('protege aislamiento por negocioId, estado inicial, campos inmutables y delete exclusivo admin', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');

    const adminADb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const cajeroADb = testEnv
      .authenticatedContext('cajero-a', { email: 'cajero-a@example.com' })
      .firestore();
    const adminBDb = testEnv
      .authenticatedContext('admin-b', { email: 'admin-b@example.com' })
      .firestore();

    const recRefA = doc(cajeroADb, 'reclamos_pqrs', 'rec-a1');

    // Prohíbe crear reclamo ya resuelto o con id embebido
    await assertFails(
      setDoc(recRefA, {
        negocioId: 'tenantA',
        codigoRadicado: 'PQR-20261124-001',
        tipo: 'reclamo',
        canal: 'domicilio',
        causaRaiz: 'demora_entrega',
        prioridad: 'alta',
        estado: 'resuelto',
        slaObjetivoMin: 60,
        clienteNombre: 'Cliente Prueba',
        montoPedidoCOP: 30000,
        descripcion: 'Demora superior a 60 minutos en la entrega',
        fechaIso: '2026-11-24',
        registradoPor: 'Cajero A',
      })
    );

    // Creación válida por cajero del tenant
    await assertSucceeds(
      setDoc(recRefA, {
        negocioId: 'tenantA',
        codigoRadicado: 'PQR-20261124-001',
        tipo: 'garantia_pedido',
        canal: 'domicilio',
        causaRaiz: 'pedido_incompleto',
        prioridad: 'critica',
        estado: 'abierto',
        slaObjetivoMin: 30,
        clienteNombre: 'Cliente Prueba',
        montoPedidoCOP: 30000,
        descripcion: 'Faltaron salsas y bebida en pedido a domicilio',
        fechaIso: '2026-11-24',
        registradoPor: 'Cajero A',
      })
    );

    // Cross-tenant prohibido
    await assertFails(getDoc(doc(adminBDb, 'reclamos_pqrs', 'rec-a1')));

    // Update controlado permitido, pero prohíbe mutar codigoRadicado o registradoPor
    await assertSucceeds(
      updateDoc(recRefA, {
        estado: 'resuelto',
        tipoResolucion: 'bono_cortesia',
        montoCompensacionCOP: 15000,
        resolucionNotas: 'Vale de cortesía emitido',
        resueltoPor: 'Cajero A',
        bonoCortesiaCodigo: 'VAL-2026-001',
        cumplioSla: true,
        tiempoResolucionMin: 12,
      })
    );
    await assertFails(updateDoc(recRefA, { codigoRadicado: 'PQR-ALTERADO' }));
    await assertFails(updateDoc(recRefA, { montoCompensacionCOP: -500 }));

    // Delete exclusivo admin
    await assertFails(deleteDoc(recRefA));
    await assertSucceeds(deleteDoc(doc(adminADb, 'reclamos_pqrs', 'rec-a1')));
  });
});

describe.runIf(EMULATORS_AVAILABLE)('Firestore rules multi-tenant de Histórico de Precios de Proveedores', () => {
  it('protege aislamiento por negocioId, costo positivo, inmutabilidad y delete exclusivo admin', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');

    const adminADb = testEnv
      .authenticatedContext('admin-a', { email: 'admin-a@example.com' })
      .firestore();
    const cajeroADb = testEnv
      .authenticatedContext('cajero-a', { email: 'cajero-a@example.com' })
      .firestore();
    const adminBDb = testEnv
      .authenticatedContext('admin-b', { email: 'admin-b@example.com' })
      .firestore();

    const precioRefA = doc(cajeroADb, 'historial_precios_insumos', 'precio-a1');

    // Prohíbe costo <= 0 o id embebido
    await assertFails(
      setDoc(precioRefA, {
        negocioId: 'tenantA',
        insumoId: 'ins-1',
        insumoNombre: 'Carne Molida',
        unidad: 'kg',
        proveedorNombre: 'Carnes Norte',
        costoUnitarioCOP: 0,
        origen: 'cotizacion_manual',
        fechaIso: '2026-11-25',
        registradoPor: 'Cajero A',
      })
    );
    await assertFails(
      setDoc(precioRefA, {
        id: 'precio-a1',
        negocioId: 'tenantA',
        insumoId: 'ins-1',
        insumoNombre: 'Carne Molida',
        unidad: 'kg',
        proveedorNombre: 'Carnes Norte',
        costoUnitarioCOP: 28000,
        origen: 'cotizacion_manual',
        fechaIso: '2026-11-25',
        registradoPor: 'Cajero A',
      })
    );

    // Creación válida por miembro del tenant
    await assertSucceeds(
      setDoc(precioRefA, {
        negocioId: 'tenantA',
        insumoId: 'ins-1',
        insumoNombre: 'Carne Molida',
        unidad: 'kg',
        proveedorNombre: 'Carnes Norte',
        costoUnitarioCOP: 28000,
        costoAnteriorCOP: 24000,
        variacionPct: 16.7,
        esAlzaCritica: true,
        origen: 'orden_compra',
        fechaIso: '2026-11-25',
        registradoPor: 'Cajero A',
      })
    );

    // Cross-tenant prohibido
    await assertFails(getDoc(doc(adminBDb, 'historial_precios_insumos', 'precio-a1')));

    // Historial inmutable: prohíbe update
    await assertFails(updateDoc(precioRefA, { costoUnitarioCOP: 25000 }));

    // Delete exclusivo admin
    await assertFails(deleteDoc(precioRefA));
    await assertSucceeds(deleteDoc(doc(adminADb, 'historial_precios_insumos', 'precio-a1')));
  });

  it('autoriza a roles operativos del tenant actualizar Control 86 y porciones en productos/combos sin alterar precios ni especiales', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    await seedTenant('tenantB', 'cajero-b', 'cajero-b@example.com', 'activo', 'cajero');

    const adminADb = testEnv.authenticatedContext('admin-a', { email: 'admin-a@example.com' }).firestore();
    const cajeroADb = testEnv.authenticatedContext('cajero-a', { email: 'cajero-a@example.com' }).firestore();
    const cajeroBDb = testEnv.authenticatedContext('cajero-b', { email: 'cajero-b@example.com' }).firestore();

    await assertSucceeds(
      setDoc(doc(adminADb, 'productos', 'prod-86'), {
        negocioId: 'tenantA',
        nombre: 'Costilla BBQ',
        precio: 32000,
        disponible: true,
      })
    );

    // Cajero/Cocina puede marcar 86 y actualizar contador válido
    await assertSucceeds(
      updateDoc(doc(cajeroADb, 'productos', 'prod-86'), {
        disponible: false,
        control86: {
          agotado86: true,
          motivo86: 'sin_insumos',
          nota86: 'Se agotó la salsa',
          contadorActivo: true,
          porcionesDisponibles: 0,
          umbralAlertaPorciones: 5,
          auto86AlLlegarACero: true,
          actualizadoPor: 'Cajero A',
          actualizadoEnIso: '2026-11-28T17:00:00.000Z',
        },
        actualizadoEn: new Date(1000),
      })
    );

    // Cajero NO puede modificar precio, nombre ni especialDelDia
    await assertFails(
      updateDoc(doc(cajeroADb, 'productos', 'prod-86'), {
        disponible: true,
        precio: 1000,
      })
    );
    await assertFails(
      updateDoc(doc(cajeroADb, 'productos', 'prod-86'), {
        disponible: true,
        especialDelDia: { activo: true, diasSemana: [] },
      })
    );
    // Cajero NO puede escribir porciones negativas ni motivo inválido
    await assertFails(
      updateDoc(doc(cajeroADb, 'productos', 'prod-86'), {
        disponible: true,
        control86: {
          agotado86: false,
          contadorActivo: true,
          porcionesDisponibles: -3,
        },
      })
    );
    // Cross-tenant prohibido
    await assertFails(
      updateDoc(doc(cajeroBDb, 'productos', 'prod-86'), {
        disponible: false,
        control86: { agotado86: true, contadorActivo: false },
      })
    );
  });

  it('protege /configuraciones_tablero_tv permitiendo lectura pública a tenant activo y escritura solo a admin del tenant', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');

    const anonDb = testEnv.unauthenticatedContext().firestore();
    const adminADb = testEnv.authenticatedContext('admin-a', { email: 'admin-a@example.com' }).firestore();
    const cajeroADb = testEnv.authenticatedContext('cajero-a', { email: 'cajero-a@example.com' }).firestore();
    const adminBDb = testEnv.authenticatedContext('admin-b', { email: 'admin-b@example.com' }).firestore();

    const validPayload = {
      negocioId: 'tenantA',
      activo: true,
      orientacion: 'horizontal_16_9',
      tema: 'gourmet_oscuro',
      densidad: 'equilibrado',
      rotacionAutomatica: true,
      intervaloRotacionSeg: 12,
      mostrarFotos: true,
      mostrarDescripciones: true,
      mostrarCombos: true,
      mostrarEspecialesDelDia: true,
      mostrarHappyHour: true,
      mostrarAlergenos: true,
      modoControl86: 'mostrar_agotado',
      mostrarUltimasPorciones: true,
      mostrarReloj: true,
      mostrarQrAutopedido: true,
      destinoQr: 'tienda',
      qrTitulo: 'Pide desde tu celular',
      qrSubtitulo: 'Escanea para ver carta y ordenar',
      categoriasIncluidas: ['Tequeños'],
    };

    // Admin del tenant puede crear y actualizar configuración válida
    await assertSucceeds(setDoc(doc(adminADb, 'configuraciones_tablero_tv', 'tenantA'), validPayload));

    // Pantalla TV pública (sin auth) puede leer la configuración del tenant activo
    await assertSucceeds(getDoc(doc(anonDb, 'configuraciones_tablero_tv', 'tenantA')));

    // Cajero y admin de otro tenant no pueden escribir
    await assertFails(setDoc(doc(cajeroADb, 'configuraciones_tablero_tv', 'tenantA'), validPayload));
    await assertFails(setDoc(doc(adminBDb, 'configuraciones_tablero_tv', 'tenantA'), validPayload));

    // Bloquea intervalo fuera de rango, id embebido o campos inválidos
    await assertFails(
      setDoc(doc(adminADb, 'configuraciones_tablero_tv', 'tenantA'), {
        ...validPayload,
        intervaloRotacionSeg: 999,
      })
    );
    await assertFails(
      setDoc(doc(adminADb, 'configuraciones_tablero_tv', 'tenantA'), {
        ...validPayload,
        id: 'tenantA',
      })
    );
  });

  it('protege /tiqueteras_comidas y /movimientos_tiqueteras con aislamiento por tenant, validación de créditos e inmutabilidad del libro', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');

    const adminADb = testEnv.authenticatedContext('admin-a', { email: 'admin-a@example.com' }).firestore();
    const cajeroADb = testEnv.authenticatedContext('cajero-a', { email: 'cajero-a@example.com' }).firestore();
    const adminBDb = testEnv.authenticatedContext('admin-b', { email: 'admin-b@example.com' }).firestore();

    const baseTiquetera = {
      negocioId: 'tenantA',
      codigo: 'TIQ-2026-ABC123',
      titularNombre: 'Carlos Méndez',
      nombrePlan: 'Plan Mensual Laboral / 20 Almuerzos',
      modalidad: 'mensual',
      creditosTotales: 20,
      creditosDisponibles: 20,
      creditosConsumidos: 0,
      creditosTotalesHistorico: 20,
      creditosConsumidosHistorico: 0,
      precioPlanCOP: 270000,
      valorUnitarioComidaCOP: 13500,
      totalRecaudadoHistoricoCOP: 270000,
      cantidadRenovaciones: 0,
      metodoPagoEmision: 'efectivo',
      modalidadEntregaHabitual: 'salon',
      incluyeEnListaDiariaCocina: true,
      estado: 'activa',
      fechaInicio: new Date('2026-12-01T12:00:00Z'),
      fechaVencimiento: new Date('2027-01-05T23:59:59Z'),
      creadoEn: new Date('2026-12-01T12:00:00Z'),
      actualizadoEn: new Date('2026-12-01T12:00:00Z'),
    };

    const tiqRefA = doc(cajeroADb, 'tiqueteras_comidas', 'tiq-a1');

    // Rechaza id embebido, creditosDisponibles != creditosTotales al crear, o pago no offline
    await assertFails(setDoc(tiqRefA, { ...baseTiquetera, id: 'tiq-a1' }));
    await assertFails(setDoc(tiqRefA, { ...baseTiquetera, creditosDisponibles: 15 }));
    await assertFails(setDoc(tiqRefA, { ...baseTiquetera, metodoPagoEmision: 'tarjeta' }));

    // Creación válida por miembro del tenant
    await assertSucceeds(setDoc(tiqRefA, baseTiquetera));

    // Redención válida de 1 comida
    await assertSucceeds(
      updateDoc(tiqRefA, {
        creditosDisponibles: 19,
        creditosConsumidos: 1,
        creditosConsumidosHistorico: 1,
        ultimaRedencionFechaIso: '2026-12-01',
        actualizadoEn: new Date('2026-12-01T13:00:00Z'),
      })
    );

    // Prohíbe alterar código, bajar históricos o acceso cross-tenant
    await assertFails(updateDoc(tiqRefA, { codigo: 'TIQ-FAKE-999' }));
    await assertFails(updateDoc(tiqRefA, { creditosConsumidosHistorico: 0 }));
    await assertFails(getDoc(doc(adminBDb, 'tiqueteras_comidas', 'tiq-a1')));
    await assertFails(
      updateDoc(doc(adminBDb, 'tiqueteras_comidas', 'tiq-a1'), {
        creditosDisponibles: 18,
      })
    );

    // Libro de movimientos inmutable
    const movRefA = doc(cajeroADb, 'movimientos_tiqueteras', 'mov-tiq-a1');
    await assertSucceeds(
      setDoc(movRefA, {
        negocioId: 'tenantA',
        tiqueteraId: 'tiq-a1',
        tiqueteraCodigo: 'TIQ-2026-ABC123',
        titularNombre: 'Carlos Méndez',
        tipo: 'emision',
        creditosCantidad: 20,
        creditosPrevios: 0,
        creditosResultantes: 20,
        montoCOP: 270000,
        codigoComprobante: 'TEI-2026-1234',
        metodoPago: 'efectivo',
        fechaIso: '2026-12-01',
        fecha: new Date('2026-12-01T12:00:00Z'),
      })
    );

    await assertFails(updateDoc(movRefA, { montoCOP: 0 }));
    await assertFails(getDoc(doc(adminBDb, 'movimientos_tiqueteras', 'mov-tiq-a1')));
    await assertFails(deleteDoc(movRefA));
    await assertSucceeds(deleteDoc(doc(adminADb, 'movimientos_tiqueteras', 'mov-tiq-a1')));
    await assertFails(deleteDoc(tiqRefA));
    await assertSucceeds(deleteDoc(doc(adminADb, 'tiqueteras_comidas', 'tiq-a1')));
  });

  it('protege /fichas_tecnicas_cocina con lectura por miembros del tenant (incluido cocinero), escritura solo admin y versionado monotónico', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cocinero-a', 'cocinero-a@example.com', 'activo', 'cocinero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');

    const adminADb = testEnv.authenticatedContext('admin-a', { email: 'admin-a@example.com' }).firestore();
    const cocineroADb = testEnv.authenticatedContext('cocinero-a', { email: 'cocinero-a@example.com' }).firestore();
    const adminBDb = testEnv.authenticatedContext('admin-b', { email: 'admin-b@example.com' }).firestore();
    const anonDb = testEnv.unauthenticatedContext().firestore();

    const baseFicha = {
      negocioId: 'tenantA',
      tipoEntidad: 'producto',
      entidadId: 'prod-tequeno',
      entidadNombre: 'Tequeño Tradicional x6',
      estacionCocina: 'fritura',
      dificultad: 'basica',
      porcionesBase: 1,
      unidadRendimiento: 'porciones',
      tiempoMiseEnPlaceMin: 3,
      tiempoCoccionMin: 5,
      temperaturaCoccionMinC: 175,
      temperaturaCoccionMaxC: 185,
      temperaturaConservacionC: 4,
      vidaUtilHoras: 24,
      equiposUtensilios: ['Freidora', 'Pinzas'],
      pasos: [
        {
          orden: 1,
          titulo: 'Fritura controlada',
          instruccion: 'Sumergir en aceite a 180 °C hasta dorar parejo.',
          duracionMin: 4,
          temperaturaC: 180,
          puntoCriticoControl: true,
          notaControl: 'Verificar temperatura interna >= 74 °C',
        },
      ],
      emplatado: {
        vajillaEmpaqueSalon: 'Canasta metálica con papel antigrasa',
        empaqueDomicilio: 'Caja kraft ventilada',
        guarnicionDecoracion: 'Salsa tártara aparte 30 g',
        temperaturaServicioC: 70,
        pesoPorcionGramos: 240,
      },
      puntosClaveChef: 'Escurrir 20 segundos antes de servir.',
      version: 1,
      actualizadoPor: 'Admin A',
      creadoEn: new Date('2026-12-01T12:00:00Z'),
      actualizadoEn: new Date('2026-12-01T12:00:00Z'),
    };

    const fichaRefA = doc(adminADb, 'fichas_tecnicas_cocina', 'tenantA__producto__prod-tequeno');
    const fichaRefCocinero = doc(cocineroADb, 'fichas_tecnicas_cocina', 'tenantA__producto__prod-tequeno');

    // Cocinero no puede crear; admin sí
    await assertFails(setDoc(fichaRefCocinero, baseFicha));
    await assertFails(setDoc(fichaRefA, { ...baseFicha, id: 'ficha-fake' }));
    await assertFails(setDoc(fichaRefA, { ...baseFicha, tipoEntidad: 'invalido' }));
    await assertSucceeds(setDoc(fichaRefA, baseFicha));

    // Cocinero puede leer su propia ficha; otro tenant y anónimo no pueden leer ni escribir
    await assertSucceeds(getDoc(fichaRefCocinero));
    await assertFails(getDoc(doc(adminBDb, 'fichas_tecnicas_cocina', 'tenantA__producto__prod-tequeno')));
    await assertFails(getDoc(doc(anonDb, 'fichas_tecnicas_cocina', 'tenantA__producto__prod-tequeno')));
    await assertFails(setDoc(doc(adminBDb, 'fichas_tecnicas_cocina', 'tenantA__producto__prod-tequeno'), baseFicha));

    // Actualización por admin incrementa versión; prohíbe bajar versión o alterar entidadId; cocinero no puede actualizar ni eliminar
    await assertSucceeds(
      updateDoc(fichaRefA, {
        version: 2,
        tiempoCoccionMin: 6,
        actualizadoEn: new Date('2026-12-01T13:00:00Z'),
      })
    );
    await assertFails(updateDoc(fichaRefA, { version: 1 }));
    await assertFails(updateDoc(fichaRefA, { entidadId: 'otro-producto', version: 3 }));
    await assertFails(updateDoc(fichaRefCocinero, { version: 3, tiempoCoccionMin: 7 }));
    await assertFails(deleteDoc(fichaRefCocinero));
    await assertSucceeds(deleteDoc(fichaRefA));
  });

  it('protege /documentos_cumplimiento, /certificados_fumigacion y /carnets_manipulacion por tenant, lectura operativa, escritura admin e integridad de esquema', async () => {
    await seedTenant('tenantA', 'admin-a', 'admin-a@example.com', 'activo', 'admin');
    await seedTenant('tenantA', 'cajero-a', 'cajero-a@example.com', 'activo', 'cajero');
    await seedTenant('tenantB', 'admin-b', 'admin-b@example.com', 'activo', 'admin');

    const adminADb = testEnv.authenticatedContext('admin-a', { email: 'admin-a@example.com' }).firestore();
    const cajeroADb = testEnv.authenticatedContext('cajero-a', { email: 'cajero-a@example.com' }).firestore();
    const adminBDb = testEnv.authenticatedContext('admin-b', { email: 'admin-b@example.com' }).firestore();
    const anonDb = testEnv.unauthenticatedContext().firestore();

    const docBase = {
      negocioId: 'tenantA',
      codigoDocumento: 'CUM-001',
      nombre: 'Concepto Sanitario Favorable',
      categoria: 'sanitario_invima',
      entidadEmisora: 'Secretaría de Salud',
      fechaEmisionIso: '2026-06-01',
      fechaVencimientoIso: '2027-06-01',
      esPermanente: false,
      periodicidadDias: 365,
      obligatorioInspeccion: true,
      estadoTramite: 'vigente',
      costoRenovacionCOP: 0,
      enlaceSoporte: 'https://drive.google.com/doc-sanitario',
      activo: true,
      creadoEn: new Date('2026-06-01T12:00:00Z'),
      actualizadoEn: new Date('2026-06-01T12:00:00Z'),
    };

    const docRefA = doc(adminADb, 'documentos_cumplimiento', 'doc-cum-a1');
    const docRefCajero = doc(cajeroADb, 'documentos_cumplimiento', 'doc-cum-a1');

    await assertFails(setDoc(docRefCajero, docBase));
    await assertFails(setDoc(docRefA, { ...docBase, id: 'embebido' }));
    await assertFails(setDoc(docRefA, { ...docBase, categoria: 'invalida' }));
    await assertFails(setDoc(docRefA, { ...docBase, fechaVencimientoIso: '2027/06/01' }));
    await assertFails(setDoc(docRefA, { ...docBase, enlaceSoporte: 'javascript:alert(1)' }));
    await assertSucceeds(setDoc(docRefA, docBase));

    await assertSucceeds(getDoc(docRefCajero));
    await assertFails(getDoc(doc(adminBDb, 'documentos_cumplimiento', 'doc-cum-a1')));
    await assertFails(getDoc(doc(anonDb, 'documentos_cumplimiento', 'doc-cum-a1')));

    await assertSucceeds(updateDoc(docRefA, { estadoTramite: 'en_renovacion', actualizadoEn: new Date('2026-12-01T12:00:00Z') }));
    await assertFails(updateDoc(docRefA, { negocioId: 'tenantB' }));
    await assertFails(updateDoc(docRefCajero, { estadoTramite: 'vigente' }));

    const fumBase = {
      negocioId: 'tenantA',
      codigoCertificado: 'FUM-001',
      empresaFumigadora: 'FumiNorte SAS',
      tecnicoAplicador: 'Carlos Méndez',
      tipoServicio: 'integral',
      fechaEjecucionIso: '2026-12-01',
      proximaFumigacionIso: '2027-03-01',
      frecuenciaDias: 90,
      areasTratadas: ['Cocina caliente', 'Bodega'],
      hallazgosPlagas: 'sin_evidencia',
      costoCOP: 180000,
      conciliadoConGasto: false,
      responsableNombre: 'Admin A',
      creadoEn: new Date('2026-12-01T12:00:00Z'),
      actualizadoEn: new Date('2026-12-01T12:00:00Z'),
    };

    const fumRefA = doc(adminADb, 'certificados_fumigacion', 'fum-a1');
    await assertFails(setDoc(fumRefA, { ...fumBase, costoCOP: -100 }));
    await assertFails(setDoc(fumRefA, { ...fumBase, areasTratadas: [] }));
    await assertSucceeds(setDoc(fumRefA, fumBase));
    await assertSucceeds(getDoc(doc(cajeroADb, 'certificados_fumigacion', 'fum-a1')));
    await assertFails(getDoc(doc(adminBDb, 'certificados_fumigacion', 'fum-a1')));

    const carnetBase = {
      negocioId: 'tenantA',
      empleadoNombre: 'María Gómez',
      cargo: 'Cocinera',
      entidadCapacitadora: 'SENA',
      fechaVencimientoCarnetIso: '2027-06-01',
      examenesMedicosVigentes: true,
      aptoManipulacion: true,
      requiereCarnet: true,
      activo: true,
      creadoEn: new Date('2026-06-01T12:00:00Z'),
      actualizadoEn: new Date('2026-06-01T12:00:00Z'),
    };

    const carnetRefA = doc(adminADb, 'carnets_manipulacion', 'carnet-a1');
    await assertFails(setDoc(doc(cajeroADb, 'carnets_manipulacion', 'carnet-a1'), carnetBase));
    await assertFails(setDoc(carnetRefA, { ...carnetBase, fechaVencimientoCarnetIso: 'invalida' }));
    await assertSucceeds(setDoc(carnetRefA, carnetBase));
    await assertSucceeds(getDoc(doc(cajeroADb, 'carnets_manipulacion', 'carnet-a1')));
    await assertFails(getDoc(doc(adminBDb, 'carnets_manipulacion', 'carnet-a1')));

    await assertSucceeds(deleteDoc(docRefA));
    await assertSucceeds(deleteDoc(fumRefA));
    await assertSucceeds(deleteDoc(carnetRefA));
  });
});
describe.runIf(EMULATORS_AVAILABLE)('Separación de caja y preparación', () => {
  it('la numeración solo puede configurarse bajo el ID del propio negocio', async () => {
    const email = 'admin@turno.invalid';
    await seedTenant('sedeA','administrador',email);
    const db = testEnv.authenticatedContext('administrador',{email}).firestore();
    const datos = {negocioId:'sedeA', habilitado:false};
    await assertFails(setDoc(doc(db,'configuraciones_fiscales','sedeB'), datos));
    await assertSucceeds(setDoc(doc(db,'configuraciones_fiscales','sedeA'), datos));
  });
  it.each(['cocinero', 'domiciliario'] as const)('restringe la contabilidad de %s y permite su entrega', async rol => {
    const email = rol + '@turno.invalid';
    const negocioId = 'negocioTurno';
    await seedTenant(negocioId, rol, email, 'activo', rol);
    const db = testEnv.authenticatedContext(rol,{email}).firestore();
    await testEnv.withSecurityRulesDisabled(async ctx => {
      for (const col of ['ventas','cajas','cierres_caja']) {
        await setDoc(doc(ctx.firestore(), col, 'cierre'),{negocioId,total:1000});
      }
    });
    for (const col of ['ventas','cajas','cierres_caja']) {
      await assertFails(getDoc(doc(db,col,'cierre')));
    }
    await assertFails(setDoc(doc(db,'ventas','pos_invalido'),{negocioId,total:1000}));
    await assertFails(setDoc(doc(db,'cajas','caja2'),{negocioId,total:1000}));
    const ventaId = 'domicilio_pedido';
    await setDoc(doc(db,'domicilios','pedido'),{negocioId,estado:'entregado',ventaId,total:1000});
    const venta = {negocioId,tipoEntrega:'domicilio',domicilioId:'pedido',total:1000};
    await assertFails(setDoc(doc(db,'ventas',ventaId),{...venta,total:1001}));
    await assertSucceeds(setDoc(doc(db,'ventas',ventaId), venta));
  });
});
