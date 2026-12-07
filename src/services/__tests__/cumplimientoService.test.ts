import { beforeEach, describe, expect, it, vi } from 'vitest';

const firestoreMocks = vi.hoisted(() => ({
  addDoc: vi.fn(),
  deleteDoc: vi.fn(),
  doc: vi.fn((_db: unknown, _col: string, id: string) => ({ id })),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  onSnapshot: vi.fn(),
  updateDoc: vi.fn(),
}));

const gastosMocks = vi.hoisted(() => ({
  registrarGastoDetallado: vi.fn(),
}));

const auditMocks = vi.hoisted(() => ({
  registrarEventoAuditoriaSilencioso: vi.fn(),
}));

const notifMocks = vi.hoisted(() => ({
  crearAlertaSilenciosa: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  addDoc: firestoreMocks.addDoc,
  collection: vi.fn(() => ({})),
  deleteDoc: firestoreMocks.deleteDoc,
  doc: firestoreMocks.doc,
  getDoc: firestoreMocks.getDoc,
  getDocs: firestoreMocks.getDocs,
  limit: vi.fn(() => ({})),
  onSnapshot: firestoreMocks.onSnapshot,
  orderBy: vi.fn(() => ({})),
  query: vi.fn(() => ({})),
  Timestamp: {
    now: vi.fn(() => ({ seconds: 1796600000, nanoseconds: 0 })),
  },
  updateDoc: firestoreMocks.updateDoc,
  where: vi.fn(() => ({})),
}));

vi.mock('../firebase', () => ({ db: {} }));

vi.mock('@/services/gastosService', () => ({
  registrarGastoDetallado: gastosMocks.registrarGastoDetallado,
}));

vi.mock('@/services/auditoriaService', () => ({
  registrarEventoAuditoriaSilencioso: auditMocks.registrarEventoAuditoriaSilencioso,
}));

vi.mock('@/services/notificacionesService', () => ({
  crearAlertaSilenciosa: notifMocks.crearAlertaSilenciosa,
}));

import {
  actualizarDocumentoCumplimiento,
  crearCarnetManipulacion,
  crearDocumentoCumplimiento,
  eliminarCarnetManipulacion,
  inicializarPlantillaCumplimientoLegal,
  registrarCertificadoFumigacion,
  renovarDocumentoCumplimiento,
} from '../cumplimientoService';

describe('cumplimientoService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('crea documento legal validado sin campo id embebido y rechaza fechas o URLs inválidas', async () => {
    await expect(
      crearDocumentoCumplimiento({
        negocioId: 'laparada',
        nombre: 'Certificado Bomberos',
        categoria: 'seguridad_bomberos',
        entidadEmisora: 'Cuerpo de Bomberos',
        fechaVencimientoIso: '2026/12/31',
      })
    ).rejects.toThrow(/YYYY-MM-DD/i);

    await expect(
      crearDocumentoCumplimiento({
        negocioId: 'laparada',
        nombre: 'Certificado Bomberos',
        categoria: 'seguridad_bomberos',
        entidadEmisora: 'Cuerpo de Bomberos',
        enlaceSoporte: 'javascript:alert(1)',
      })
    ).rejects.toThrow(/https?:\/\//i);

    firestoreMocks.addDoc.mockResolvedValueOnce({ id: 'doc-123' });
    const creado = await crearDocumentoCumplimiento(
      {
        negocioId: 'laparada',
        nombre: 'Concepto Sanitario',
        categoria: 'sanitario_invima',
        entidadEmisora: 'Secretaría de Salud',
        fechaEmisionIso: '2026-06-01',
        fechaVencimientoIso: '2027-06-01',
        enlaceSoporte: 'https://drive.google.com/archivo',
      },
      2
    );

    expect(creado.id).toBe('doc-123');
    expect(creado.codigoDocumento).toBe('CUM-003');
    const payload = firestoreMocks.addDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(payload).not.toHaveProperty('id');
    expect(payload.negocioId).toBe('laparada');
  });

  it('bloquea actualización o eliminación cross-tenant', async () => {
    firestoreMocks.getDoc.mockResolvedValueOnce({
      exists: () => true,
      id: 'doc-otro',
      data: () => ({ negocioId: 'otro-tenant', nombre: 'Otro' }),
    });

    await expect(
      actualizarDocumentoCumplimiento('laparada', 'doc-otro', { nombre: 'Hack' })
    ).rejects.toThrow(/otro negocio/i);

    firestoreMocks.getDoc.mockResolvedValueOnce({
      exists: () => true,
      id: 'carnet-otro',
      data: () => ({ negocioId: 'otro-tenant', empleadoNombre: 'Otro' }),
    });

    await expect(
      eliminarCarnetManipulacion('laparada', 'carnet-otro')
    ).rejects.toThrow(/otro negocio/i);
  });

  it('renueva permiso conciliando gasto offline en /gastos y auditando', async () => {
    firestoreMocks.getDoc.mockResolvedValueOnce({
      exists: () => true,
      id: 'doc-1',
      data: () => ({
        negocioId: 'laparada',
        codigoDocumento: 'CUM-002',
        nombre: 'Certificado Bomberos',
        entidadEmisora: 'Cuerpo Oficial de Bomberos',
        esPermanente: false,
        periodicidadDias: 365,
      }),
    });
    gastosMocks.registrarGastoDetallado.mockResolvedValueOnce({ id: 'gasto-99' });
    firestoreMocks.updateDoc.mockResolvedValueOnce(undefined);

    const res = await renovarDocumentoCumplimiento('laparada', 'doc-1', {
      fechaEmisionIso: '2026-12-07',
      fechaVencimientoIso: '2027-12-07',
      numeroRadicado: 'BOMB-2026-44',
      costoRenovacionCOP: 120000,
      conciliarEnGastos: true,
      origenFondoGasto: 'caja_turno',
      metodoPagoGasto: 'efectivo',
      responsableNombre: 'Andrés',
    });

    expect(res.gastoId).toBe('gasto-99');
    expect(gastosMocks.registrarGastoDetallado).toHaveBeenCalledWith(
      expect.objectContaining({
        negocioId: 'laparada',
        monto: 120000,
        metodoPago: 'efectivo',
      })
    );
    expect(firestoreMocks.updateDoc).toHaveBeenCalled();
    expect(auditMocks.registrarEventoAuditoriaSilencioso).toHaveBeenCalled();
  });

  it('inicializa plantilla de cumplimiento de forma idempotente sin duplicar existentes', async () => {
    firestoreMocks.getDocs.mockResolvedValueOnce({
      docs: [
        {
          id: 'doc-exist',
          data: () => ({
            negocioId: 'laparada',
            nombre: 'Concepto Sanitario Favorable',
          }),
        },
        {
          id: 'doc-exist-2',
          data: () => ({
            negocioId: 'laparada',
            nombre: 'Certificado de Seguridad Bomberos',
          }),
        },
      ],
    });
    firestoreMocks.addDoc.mockResolvedValue({ id: 'nuevo' });

    const res = await inicializarPlantillaCumplimientoLegal('laparada', 'Admin');
    expect(res.creadosCount).toBe(6);
    expect(firestoreMocks.addDoc).toHaveBeenCalledTimes(6);
  });

  it('registra certificado de fumigación con gasto offline en categoría aseo y alerta en hallazgo crítico', async () => {
    gastosMocks.registrarGastoDetallado.mockResolvedValueOnce({ id: 'gasto-fum-1' });
    firestoreMocks.addDoc.mockResolvedValueOnce({ id: 'fum-1' });

    const cert = await registrarCertificadoFumigacion({
      negocioId: 'laparada',
      empresaFumigadora: 'FumiNorte SAS',
      tecnicoAplicador: 'Luis Vega',
      tipoServicio: 'integral',
      fechaEjecucionIso: '2026-12-07',
      frecuenciaDias: 90,
      areasTratadas: ['Cocina caliente y freidoras'],
      hallazgosPlagas: 'critico',
      recomendaciones: 'Sellar rejilla inferior de bodega',
      costoCOP: 220000,
      conciliarEnGastos: true,
      origenFondoGasto: 'caja_menor',
      metodoPagoGasto: 'transferencia',
      responsableNombre: 'Andrés',
    });

    expect(cert.id).toBe('fum-1');
    expect(cert.proximaFumigacionIso).toBe('2027-03-07');
    expect(cert.conciliadoConGasto).toBe(true);
    expect(cert.gastoId).toBe('gasto-fum-1');
    expect(gastosMocks.registrarGastoDetallado).toHaveBeenCalledWith(
      expect.objectContaining({
        categoria: 'aseo',
        metodoPago: 'transferencia',
      })
    );
    expect(notifMocks.crearAlertaSilenciosa).toHaveBeenCalledWith(
      'laparada',
      expect.objectContaining({
        urgencia: 'critica',
        enlace: '/cumplimiento',
      })
    );
  });

  it('emite alerta operativa si se crea carnet marcado no apto', async () => {
    firestoreMocks.addDoc.mockResolvedValueOnce({ id: 'carnet-1' });

    await crearCarnetManipulacion({
      negocioId: 'laparada',
      empleadoNombre: 'Carlos Ruiz',
      cargo: 'Auxiliar',
      entidadCapacitadora: 'SENA',
      fechaVencimientoCarnetIso: '2027-06-01',
      aptoManipulacion: false,
    });

    expect(notifMocks.crearAlertaSilenciosa).toHaveBeenCalledWith(
      'laparada',
      expect.objectContaining({
        urgencia: 'critica',
        enlace: '/cumplimiento',
      })
    );
  });
});
