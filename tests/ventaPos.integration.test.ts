import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ItemVenta } from '../src/types';

const negocioId = 'tenantA';
const ventaId = 'pos_tenantA_app-1';
const clienteId = 'cli_tenantA_3001234567';
// 23:55 del día anterior en Colombia. El reintento puede producirse días después.
const fechaCobroIso = '2026-12-24T04:55:00.000Z';
const items: ItemVenta[] = [{
  tipo: 'producto', referenciaId: 'pan', nombre: 'Pan', cantidad: 2, precioUnitario: 3000, subtotal: 6000,
}];

describe.runIf(Boolean(process.env.FIRESTORE_EMULATOR_HOST))('venta POS y efectos atómicos', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: 'demo-la-parada-rules-test',
      firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    });
  });
  afterAll(async () => { await env?.cleanup(); });
  afterEach(() => {
    vi.doUnmock('../src/services/firebase');
    vi.resetModules();
  });
  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'negocios', negocioId), { id: negocioId, estado: 'activo', plan: 'basico' });
      for (const uid of ['admin', 'cajero']) {
        await setDoc(doc(db, 'usuarios_negocio', uid), {
          negocioId, uid, email: uid + '@example.org', rol: uid, activo: true,
        });
      }
      await setDoc(doc(db, 'productos', 'pan'), {
        negocioId, nombre: 'Pan', precio: 3000, disponible: true,
        receta: [{ insumoId: 'harina', nombreSnapshot: 'Harina', cantidad: 1 }],
        control86: { contadorActivo: true, porcionesDisponibles: 2, auto86AlLlegarACero: true, agotado86: false },
      });
      await setDoc(doc(db, 'inventario', 'harina'), { negocioId, nombre: 'Harina', stockActual: 10 });
      await setDoc(doc(db, 'lotes_inventario', 'lote1'), {
        negocioId, insumoId: 'harina', insumoNombre: 'Harina', estado: 'activo', codigoLote: 'A1',
        cantidadInicial: 10, cantidadConsumida: 0, cantidadDisponible: 10, costoUnitario: 1,
      });
    });
  });

  async function cargar(uid: string) {
    const db = env.authenticatedContext(uid, { email: uid + '@example.org' }).firestore();
    vi.resetModules();
    vi.doMock('../src/services/firebase', () => ({ db }));
    const { registrarVenta, anularVentaPorVoz } = await import('../src/services/ventasService');
    const cobrar = (monto = 6000, anulacionPorVoz?: string) => registrarVenta(
      negocioId, items, monto, 'efectivo', undefined, '3001234567', undefined, 'mostrador',
      'Cliente prueba', undefined, undefined,
      { operacionId: 'app-1', fechaCobroIso, consecutivoFiscal: 'ANTIGUO', anulacionPorVoz }
    );
    const leer = async (tabla: string, id: string) => (await getDoc(doc(db, tabla, id))).data();
    const contar = async (tabla: string) => (await getDocs(query(
      collection(db, tabla), where('negocioId', '==', negocioId)
    ))).size;
    return { db, cobrar, leer, contar, anularVentaPorVoz };
  }

  it('dos pestañas, reintento posterior al commit y anulación por voz producen un solo movimiento por sentido', async () => {
    const a = await cargar('cajero');
    const b = await cargar('cajero');
    expect(await Promise.all([a.cobrar(), b.cobrar()])).toEqual([ventaId, ventaId]);
    expect(await a.cobrar()).toBe(ventaId);
    await expect(b.cobrar(5000)).rejects.toThrow('diferente');
    expect(await a.contar('ventas')).toBe(1);
    const venta = await a.leer('ventas', ventaId);
    expect(venta?.fecha.toDate().toISOString()).toBe(fechaCobroIso);
    expect(venta).not.toHaveProperty('consecutivoFiscal');
    expect(await a.leer('productos', 'pan')).toMatchObject({ disponible: false, control86: { porcionesDisponibles: 0 } });
    expect(await a.leer('inventario', 'harina')).toMatchObject({ stockActual: 8 });
    expect(await a.leer('lotes_inventario', 'lote1')).toMatchObject({ cantidadDisponible: 8 });
    expect(await a.leer('clientes', clienteId)).toMatchObject({ totalPedidos: 1, totalConsumido: 6000, sellosActuales: 1 });
    expect(await a.contar('entradas_inventario')).toBe(1);
    await expect(a.anularVentaPorVoz(ventaId, negocioId, 'Cajero')).rejects.toMatchObject({ code: 'permission-denied' });
    expect(await a.contar('bitacora_auditoria')).toBe(0);

    const admin = await cargar('admin');
    // Una edición posterior de la receta no puede alterar la devolución.
    await updateDoc(doc(admin.db, 'productos', 'pan'), { receta: [] });
    await admin.anularVentaPorVoz(ventaId, negocioId, 'Admin');
    await admin.anularVentaPorVoz(ventaId, negocioId, 'Admin');
    await admin.cobrar();
    expect(await admin.leer('ventas', ventaId)).toMatchObject({ estado: 'anulada', anuladaPor: 'Admin' });
    expect(await admin.leer('productos', 'pan')).toMatchObject({ disponible: true, control86: { porcionesDisponibles: 2 } });
    expect(await admin.leer('inventario', 'harina')).toMatchObject({ stockActual: 10 });
    expect(await admin.leer('lotes_inventario', 'lote1')).toMatchObject({ cantidadDisponible: 10 });
    expect(await admin.leer('clientes', clienteId)).toMatchObject({ totalPedidos: 0, totalConsumido: 0, sellosActuales: 0 });
    expect(await admin.contar('entradas_inventario')).toBe(2);
    expect(await admin.contar('bitacora_auditoria')).toBe(1);
  }, 30000);

  it('consulta la preparación del negocio desde el servidor y no suma registros de otro local', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'productos', 'externo'), { negocioId: 'tenantB', nombre: 'Sin receta' });
      await setDoc(doc(db, 'inventario', 'externo'), { negocioId: 'tenantB', stockActual: 0 });
      await setDoc(doc(db, 'mesas', 'externa'), { negocioId: 'tenantB', capacidad: 4 });
      await setDoc(doc(db, 'configuraciones_zonas_domicilio', negocioId), {
        negocioId, tarifaPorDefecto: 0, tiempoEstimadoPorDefectoMin: 20, habilitarTarifaAutomatica: false, zonas: [],
      });
      await setDoc(doc(db, 'negocios', negocioId, 'cuentas_transferencia', 'Nequi_3001234567'), {
        negocioId, entidad: 'Nequi', alias: 'Caja', destino: '3001234567', activa: true,
      });
    });
    const admin = await cargar('admin');
    const { consultarAlistamiento } = await import('../src/services/alistamientoService');
    const controles = await consultarAlistamiento(negocioId);
    expect(controles).toHaveLength(12);
    expect(controles.find(c => c.destino === '/domicilios?zonas=1')?.detalle).toContain('Tarifa fija');
    expect(controles.find(c => c.titulo === 'Acreditaciones de hoy')?.detalle).toContain('0 de 1');
    expect(controles.filter(c => c.estado === 'sin_datos')).toEqual([]);
    expect(controles.filter(c => c.estado === 'listo').map(c => c.destino)).toEqual([
      'usuarios', '/productos', '/domicilios?zonas=1', '/inventario', '/recetario', '/transferencias',
    ]);
    expect(controles.find(c => c.destino === 'usuarios')?.detalle).toContain('1 en caja');
    expect(controles.find(c => c.destino === '/productos')?.detalle).toContain('1 de 1');
    expect(JSON.stringify(controles)).not.toContain('3001234567');
    expect(await admin.contar('ventas')).toBe(0);
    expect(await admin.contar('mesas')).toBe(0);
  }, 15000);

  it('sincroniza un cobro deshecho antes de reconectar, conservando la venta y la anulación sin mover stock', async () => {
    const admin = await cargar('admin');
    expect(await admin.cobrar(6000, 'Admin')).toBe(ventaId);
    await admin.cobrar();
    await admin.cobrar(6000, 'Admin');
    expect(await admin.leer('ventas', ventaId)).toMatchObject({ estado: 'anulada', anuladaPor: 'Admin' });
    expect(await admin.contar('bitacora_auditoria')).toBe(1);
    expect(await admin.contar('clientes')).toBe(0);
    expect(await admin.contar('entradas_inventario')).toBe(0);
    expect(await admin.leer('productos', 'pan')).toMatchObject({ control86: { porcionesDisponibles: 2 } });
  });

  it('no deja efectos parciales si falta stock y admite el mismo cobro tras reponerlo', async () => {
    const a = await cargar('admin');
    const ref = doc(a.db, 'inventario', 'harina');
    await updateDoc(ref, { stockActual: 0 });
    await expect(a.cobrar()).rejects.toThrow('Stock insuficiente');
    for (const tabla of ['ventas', 'clientes', 'entradas_inventario', 'notificaciones_operativas']) {
      expect(await a.contar(tabla)).toBe(0);
    }
    expect(await a.leer('productos', 'pan')).toMatchObject({ control86: { porcionesDisponibles: 2 } });
    await updateDoc(ref, { stockActual: 10 });
    expect(await a.cobrar()).toBe(ventaId);
    expect(await a.contar('entradas_inventario')).toBe(1);
  }, 15000);
});
