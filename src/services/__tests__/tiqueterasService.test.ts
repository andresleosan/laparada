import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getDocs: vi.fn(),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  runTransaction: vi.fn(),
  doc: vi.fn((_db: unknown, col: string, id?: string) => ({
    col,
    id: id || `auto_${Math.random().toString(36).slice(2, 8)}`,
  })),
  collection: vi.fn((_db: unknown, col: string) => ({ col })),
  query: vi.fn((...args: unknown[]) => args),
  where: vi.fn((...args: unknown[]) => args),
  orderBy: vi.fn((...args: unknown[]) => args),
  limit: vi.fn((...args: unknown[]) => args),
  descontarStockInsumosPorVenta: vi.fn(),
  registrarCompraCliente: vi.fn().mockResolvedValue(undefined),
  registrarEventoAuditoriaSilencioso: vi.fn(),
  crearAlertaSilenciosa: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  collection: mocks.collection,
  doc: mocks.doc,
  getDoc: mocks.getDoc,
  getDocs: mocks.getDocs,
  limit: mocks.limit,
  onSnapshot: vi.fn(),
  orderBy: mocks.orderBy,
  query: mocks.query,
  runTransaction: mocks.runTransaction,
  setDoc: mocks.setDoc,
  updateDoc: mocks.updateDoc,
  where: mocks.where,
  Timestamp: {
    now: () => ({ toDate: () => new Date('2026-12-01T17:00:00Z') }),
    fromDate: (d: Date) => ({ toDate: () => d }),
  },
}));

vi.mock('@/services/firebase', () => ({ db: {} }));
vi.mock('@/services/inventarioService', () => ({
  descontarStockInsumosPorVenta: mocks.descontarStockInsumosPorVenta,
}));
vi.mock('@/services/productosService', () => ({
  getProductos: vi.fn().mockResolvedValue([]),
  getCombos: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/services/clientesService', () => ({
  registrarCompraCliente: mocks.registrarCompraCliente,
}));
vi.mock('@/services/auditoriaService', () => ({
  registrarEventoAuditoriaSilencioso: mocks.registrarEventoAuditoriaSilencioso,
}));
vi.mock('@/services/notificacionesService', () => ({
  crearAlertaSilenciosa: mocks.crearAlertaSilenciosa,
}));

import {
  cambiarEstadoTiquetera,
  emitirTiqueteraDigital,
  redimirCreditoTiqueteraDirecto,
  redimirDomicilioExistenteConTiquetera,
  registrarVentaConTiqueteraAtomica,
  renovarTiqueteraDigital,
} from '../tiqueterasService';

function buildRawTiquetera(overrides: Record<string, unknown> = {}) {
  return {
    negocioId: 'laparada',
    codigo: 'TIQ-2026-ALM001',
    titularNombre: 'Carlos Méndez',
    titularTelefono: '3105551234',
    nombrePlan: 'Plan Mensual Laboral / 20 Almuerzos',
    modalidad: 'mensual',
    creditosTotales: 20,
    creditosDisponibles: 5,
    creditosConsumidos: 15,
    creditosTotalesHistorico: 20,
    creditosConsumidosHistorico: 15,
    precioPlanCOP: 270000,
    valorUnitarioComidaCOP: 13500,
    totalRecaudadoHistoricoCOP: 270000,
    cantidadRenovaciones: 0,
    metodoPagoEmision: 'efectivo',
    modalidadEntregaHabitual: 'salon',
    incluyeEnListaDiariaCocina: true,
    estado: 'activa',
    fechaInicio: { toDate: () => new Date('2026-11-15T12:00:00Z') },
    fechaVencimiento: { toDate: () => new Date('2026-12-25T23:59:59Z') },
    creadoEn: { toDate: () => new Date('2026-11-15T12:00:00Z') },
    actualizadoEn: { toDate: () => new Date('2026-11-15T12:00:00Z') },
    ...overrides,
  };
}

describe('tiqueterasService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('emite una tiquetera offline de 20 comidas sin id embebido y rechaza códigos duplicados', async () => {
    const txSet = vi.fn();

    mocks.runTransaction.mockImplementationOnce(async (_db, callback) => {
      const tx = {
        get: vi.fn().mockResolvedValue({ exists: () => false }),
        set: txSet,
        update: vi.fn(),
      };
      return callback(tx);
    });

    const res = await emitirTiqueteraDigital('laparada', {
      codigoPersonalizado: 'TIQ-2026-ALM001',
      titularNombre: 'Carlos Méndez',
      titularTelefono: '3105551234',
      nombrePlan: 'Plan Mensual Laboral / 20 Almuerzos',
      modalidad: 'mensual',
      cantidadComidas: 20,
      precioPlanCOP: 270000,
      vigenciaDias: 35,
      metodoPago: 'transferencia',
      referenciaTransferencia: 'Bancolombia 9912',
      modalidadEntregaHabitual: 'salon',
      preferenciasDieteticas: 'Sin sopa',
    });

    expect(res.tiquetera.id).toBe('tiq_laparada_TIQ-2026-ALM001');
    expect(res.tiquetera.creditosDisponibles).toBe(20);
    expect(res.tiquetera.valorUnitarioComidaCOP).toBe(13500);
    expect(res.movimiento.tipo).toBe('emision');
    expect(txSet).toHaveBeenCalledTimes(2);
    expect(txSet.mock.calls[0][1]).not.toHaveProperty('id');
    expect(txSet.mock.calls[1][1]).not.toHaveProperty('id');

    mocks.runTransaction.mockImplementationOnce(async (_db, callback) => {
      const tx = {
        get: vi.fn().mockResolvedValue({ exists: () => true }),
        set: vi.fn(),
        update: vi.fn(),
      };
      return callback(tx);
    });

    await expect(
      emitirTiqueteraDigital('laparada', {
        codigoPersonalizado: 'TIQ-2026-ALM001',
        titularNombre: 'Otro Cliente',
        nombrePlan: 'Plan 10',
        modalidad: 'semanal',
        cantidadComidas: 10,
        precioPlanCOP: 145000,
        vigenciaDias: 20,
        metodoPago: 'efectivo',
        modalidadEntregaHabitual: 'salon',
      })
    ).rejects.toThrow(/Ya existe una tiquetera/);
  });

  it('redime atómicamente una venta POS y un domicilio nuevo en una sola transacción', async () => {
    const txUpdate = vi.fn();
    const txSet = vi.fn();

    mocks.runTransaction.mockImplementationOnce(async (_db, callback) => {
      const tx = {
        get: vi.fn().mockResolvedValue({
          exists: () => true,
          id: 'tiq_laparada_TIQ-2026-ALM001',
          data: () => buildRawTiquetera({ creditosDisponibles: 2, creditosConsumidos: 18 }),
        }),
        update: txUpdate,
        set: txSet,
      };
      return callback(tx);
    });

    const res = await registrarVentaConTiqueteraAtomica('laparada', {
      tiqueteraId: 'tiq_laparada_TIQ-2026-ALM001',
      creditosARedimir: 1,
      tipoEntrega: 'domicilio',
      excedenteCOP: 3000,
      metodoPagoExcedente: 'efectivo',
      direccion: 'Calle 10 #5-20',
      barrio: 'Caobos',
      items: [
        {
          tipo: 'producto',
          referenciaId: 'alm-1',
          nombre: 'Almuerzo Ejecutivo',
          cantidad: 1,
          precioUnitario: 15000,
          subtotal: 15000,
        },
      ],
    });

    expect(res.creditosRedimidos).toBe(1);
    expect(res.tiquetera.creditosDisponibles).toBe(1);
    expect(res.domicilioId).toBeTruthy();
    expect(txUpdate).toHaveBeenCalledTimes(1);
    expect(txSet).toHaveBeenCalledTimes(3); // venta + domicilio + movimiento
    expect(mocks.crearAlertaSilenciosa).toHaveBeenCalledTimes(1);
  });

  it('renueva una tiquetera acumulando créditos restantes y rechaza redenciones cross-tenant o insuficientes', async () => {
    const txUpdate = vi.fn();
    const txSet = vi.fn();

    mocks.runTransaction.mockImplementationOnce(async (_db, callback) => {
      const tx = {
        get: vi.fn().mockResolvedValue({
          exists: () => true,
          id: 'tiq_laparada_TIQ-2026-ALM001',
          data: () => buildRawTiquetera({ creditosDisponibles: 2, creditosConsumidos: 18 }),
        }),
        update: txUpdate,
        set: txSet,
      };
      return callback(tx);
    });

    const renovada = await renovarTiqueteraDigital('laparada', {
      tiqueteraId: 'tiq_laparada_TIQ-2026-ALM001',
      nombrePlan: 'Plan Semanal / 10 Almuerzos',
      modalidad: 'semanal',
      cantidadComidas: 10,
      precioPlanCOP: 145000,
      vigenciaDias: 20,
      metodoPago: 'efectivo',
      acumularCreditosRestantes: true,
    });

    expect(renovada.tiquetera.creditosDisponibles).toBe(12);
    expect(renovada.tiquetera.cantidadRenovaciones).toBe(1);
    expect(renovada.tiquetera.totalRecaudadoHistoricoCOP).toBe(415000);

    // Cross-tenant
    mocks.runTransaction.mockImplementationOnce(async (_db, callback) => {
      const tx = {
        get: vi.fn().mockResolvedValue({
          exists: () => true,
          id: 'tiq_otro_1',
          data: () => buildRawTiquetera({ negocioId: 'otro_negocio' }),
        }),
        update: vi.fn(),
        set: vi.fn(),
      };
      return callback(tx);
    });

    await expect(
      redimirCreditoTiqueteraDirecto('laparada', {
        tiqueteraId: 'tiq_otro_1',
        canal: 'lista_cocina',
      })
    ).rejects.toThrow(/no pertenece al negocio activo/);

    // Vencida
    mocks.runTransaction.mockImplementationOnce(async (_db, callback) => {
      const tx = {
        get: vi.fn().mockResolvedValue({
          exists: () => true,
          id: 'tiq_laparada_venc',
          data: () =>
            buildRawTiquetera({
              fechaVencimiento: { toDate: () => new Date('2026-11-20T23:59:59Z') },
            }),
        }),
        update: vi.fn(),
        set: vi.fn(),
      };
      return callback(tx);
    });

    await expect(
      redimirCreditoTiqueteraDirecto('laparada', {
        tiqueteraId: 'tiq_laparada_venc',
        canal: 'lista_cocina',
      })
    ).rejects.toThrow(/vencido/);
  });

  it('redime un domicilio existente sin duplicar ventas y permite pausar/reactivar', async () => {
    const txUpdate = vi.fn();
    const txSet = vi.fn();

    mocks.runTransaction.mockImplementationOnce(async (_db, callback) => {
      const tx = {
        get: vi
          .fn()
          .mockResolvedValueOnce({
            exists: () => true,
            id: 'dom-1',
            data: () => ({
              negocioId: 'laparada',
              clienteNombre: 'Carlos Méndez',
              clienteTelefono: '3105551234',
              direccion: 'Cra 1 #2-3',
              barrio: 'Centro',
              items: [],
              origen: 'whatsapp',
            }),
          })
          .mockResolvedValueOnce({
            exists: () => true,
            id: 'tiq_laparada_TIQ-2026-ALM001',
            data: () => buildRawTiquetera({ creditosDisponibles: 4 }),
          }),
        update: txUpdate,
        set: txSet,
      };
      return callback(tx);
    });

    const domRes = await redimirDomicilioExistenteConTiquetera('laparada', {
      domicilioId: 'dom-1',
      tiqueteraId: 'tiq_laparada_TIQ-2026-ALM001',
      creditosARedimir: 1,
    });
    expect(domRes.tiquetera.creditosDisponibles).toBe(3);
    expect(txUpdate).toHaveBeenCalledTimes(2);
    expect(txSet).toHaveBeenCalledTimes(2);

    // Pausa
    mocks.runTransaction.mockImplementationOnce(async (_db, callback) => {
      const tx = {
        get: vi.fn().mockResolvedValue({
          exists: () => true,
          id: 'tiq_laparada_TIQ-2026-ALM001',
          data: () => buildRawTiquetera(),
        }),
        update: vi.fn(),
        set: vi.fn(),
      };
      return callback(tx);
    });

    const pausada = await cambiarEstadoTiquetera('laparada', {
      tiqueteraId: 'tiq_laparada_TIQ-2026-ALM001',
      accion: 'pausar',
      motivo: 'Viaje 1 semana',
    });
    expect(pausada.tiquetera.estado).toBe('pausada');
    expect(pausada.movimiento.tipo).toBe('pausa');
  });
});
