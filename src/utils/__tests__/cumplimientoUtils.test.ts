import { describe, expect, it } from 'vitest';
import type {
  CarnetManipulacionPersonal,
  CertificadoFumigacion,
  DocumentoCumplimientoLegal,
} from '@/types/cumplimiento';
import type { EmpleadoPersonal } from '@/types/personal';
import {
  calcularResumenCumplimientoLegal,
  construirAlertasCumplimientoOperativas,
  detectarEmpleadosSinCarnet,
  DOCUMENTOS_CUMPLIMIENTO_PLANTILLA_DEFAULT,
  evaluarCarnetManipulacion,
  evaluarDocumentoCumplimiento,
  evaluarFumigacionCumplimiento,
  evaluarSemaforoCumplimiento,
  filtrarCarnetsManipulacion,
  filtrarDocumentosCumplimiento,
  generarCodigoCumplimiento,
  generarCsvCarpetaCumplimiento,
  generarResumenCumplimientoWhatsApp,
  sanitizarCostoCumplimiento,
  sanitizarUrlSoporte,
  sugerirProximaFechaFumigacion,
} from '../cumplimientoUtils';

const FECHA_HOY = '2026-12-07';

const crearDocumentoBase = (
  overrides: Partial<DocumentoCumplimientoLegal> = {}
): DocumentoCumplimientoLegal => ({
  id: 'doc-1',
  negocioId: 'laparada',
  codigoDocumento: 'CUM-001',
  nombre: 'Concepto Sanitario Favorable',
  categoria: 'sanitario_invima',
  entidadEmisora: 'Secretaría de Salud',
  esPermanente: false,
  obligatorioInspeccion: true,
  estadoTramite: 'vigente',
  fechaEmisionIso: '2026-01-10',
  fechaVencimientoIso: '2027-02-15',
  activo: true,
  creadoEn: new Date('2026-01-10T12:00:00Z'),
  actualizadoEn: new Date('2026-01-10T12:00:00Z'),
  ...overrides,
});

const crearFumigacionBase = (
  overrides: Partial<CertificadoFumigacion> = {}
): CertificadoFumigacion => ({
  id: 'fum-1',
  negocioId: 'laparada',
  codigoCertificado: 'FUM-001',
  empresaFumigadora: 'FumiControl Norte S.A.S.',
  tecnicoAplicador: 'Carlos Méndez',
  tipoServicio: 'integral',
  fechaEjecucionIso: '2026-10-01',
  proximaFumigacionIso: '2027-01-20',
  frecuenciaDias: 90,
  areasTratadas: ['Cocina caliente y freidoras', 'Bodega de insumos secos'],
  hallazgosPlagas: 'sin_evidencia',
  costoCOP: 180000,
  conciliadoConGasto: true,
  responsableNombre: 'Andrés',
  creadoEn: new Date('2026-10-01T12:00:00Z'),
  actualizadoEn: new Date('2026-10-01T12:00:00Z'),
  ...overrides,
});

const crearCarnetBase = (
  overrides: Partial<CarnetManipulacionPersonal> = {}
): CarnetManipulacionPersonal => ({
  id: 'carnet-1',
  negocioId: 'laparada',
  empleadoId: 'emp-1',
  empleadoNombre: 'María Fernanda Gómez',
  documentoIdentidad: '1090444555',
  cargo: 'Cocinera',
  entidadCapacitadora: 'SENA / Secretaría de Salud',
  fechaCursoIso: '2026-03-01',
  fechaVencimientoCarnetIso: '2027-03-01',
  examenesMedicosVigentes: true,
  fechaExamenMedicoIso: '2026-03-01',
  fechaVencimientoExamenIso: '2027-03-01',
  aptoManipulacion: true,
  requiereCarnet: true,
  activo: true,
  creadoEn: new Date('2026-03-01T12:00:00Z'),
  actualizadoEn: new Date('2026-03-01T12:00:00Z'),
  ...overrides,
});

const crearEmpleadoBase = (
  overrides: Partial<EmpleadoPersonal> = {}
): EmpleadoPersonal => ({
  id: 'emp-1',
  negocioId: 'laparada',
  nombre: 'María Fernanda Gómez',
  documento: '1090444555',
  telefono: '3001234567',
  cargo: 'cocinero',
  modalidadPago: 'por_turno',
  tarifaTurno: 55000,
  participaPropinas: true,
  activo: true,
  creadoEn: new Date('2026-01-01T12:00:00Z') as unknown as EmpleadoPersonal['creadoEn'],
  actualizadoEn: new Date('2026-01-01T12:00:00Z') as unknown as EmpleadoPersonal['actualizadoEn'],
  ...overrides,
});

describe('cumplimientoUtils', () => {
  it('incluye 8 permisos base en la plantilla colombiana de restaurantes', () => {
    expect(DOCUMENTOS_CUMPLIMIENTO_PLANTILLA_DEFAULT).toHaveLength(8);
    expect(
      DOCUMENTOS_CUMPLIMIENTO_PLANTILLA_DEFAULT.some((d) =>
        d.nombre.includes('Concepto Sanitario')
      )
    ).toBe(true);
    expect(
      DOCUMENTOS_CUMPLIMIENTO_PLANTILLA_DEFAULT.some((d) =>
        d.nombre.includes('Bomberos')
      )
    ).toBe(true);
  });

  it('evalúa umbrales exactos de semáforo (vencido, 0d, 15d, 16d, 30d, 31d y permanente)', () => {
    expect(
      evaluarSemaforoCumplimiento('2026-12-06', { fechaHoyIso: FECHA_HOY })
    ).toEqual({ semaforo: 'vencido', diasParaVencer: -1 });

    expect(
      evaluarSemaforoCumplimiento('2026-12-07', { fechaHoyIso: FECHA_HOY })
    ).toEqual({ semaforo: 'critico_15d', diasParaVencer: 0 });

    expect(
      evaluarSemaforoCumplimiento('2026-12-22', { fechaHoyIso: FECHA_HOY })
    ).toEqual({ semaforo: 'critico_15d', diasParaVencer: 15 });

    expect(
      evaluarSemaforoCumplimiento('2026-12-23', { fechaHoyIso: FECHA_HOY })
    ).toEqual({ semaforo: 'proximo_30d', diasParaVencer: 16 });

    expect(
      evaluarSemaforoCumplimiento('2027-01-06', { fechaHoyIso: FECHA_HOY })
    ).toEqual({ semaforo: 'proximo_30d', diasParaVencer: 30 });

    expect(
      evaluarSemaforoCumplimiento('2027-01-07', { fechaHoyIso: FECHA_HOY })
    ).toEqual({ semaforo: 'vigente', diasParaVencer: 31 });

    expect(
      evaluarSemaforoCumplimiento(undefined, {
        fechaHoyIso: FECHA_HOY,
        esPermanente: true,
      })
    ).toEqual({ semaforo: 'vigente', diasParaVencer: null });

    expect(
      evaluarSemaforoCumplimiento(undefined, { fechaHoyIso: FECHA_HOY })
    ).toEqual({ semaforo: 'sin_fecha', diasParaVencer: null });
  });

  it('evalúa documentos permanentes pendientes como sin_fecha y vigentes como vigente', () => {
    const pendiente = evaluarDocumentoCumplimiento(
      crearDocumentoBase({
        esPermanente: true,
        fechaVencimientoIso: undefined,
        estadoTramite: 'pendiente_tramite',
      }),
      FECHA_HOY
    );
    expect(pendiente.semaforo).toBe('sin_fecha');

    const emitido = evaluarDocumentoCumplimiento(
      crearDocumentoBase({
        esPermanente: true,
        fechaVencimientoIso: undefined,
        estadoTramite: 'vigente',
      }),
      FECHA_HOY
    );
    expect(emitido.semaforo).toBe('vigente');
  });

  it('evalúa doble vencimiento en carnet de manipulación y exámenes médicos', () => {
    // Carnet vigente hasta marzo 2027, pero examen médico vence en 8 días (<= 15d)
    const carnetExamenProximo = crearCarnetBase({
      fechaVencimientoCarnetIso: '2027-03-01',
      fechaVencimientoExamenIso: '2026-12-15',
    });
    const evalProximo = evaluarCarnetManipulacion(carnetExamenProximo, FECHA_HOY);
    expect(evalProximo.semaforo).toBe('critico_15d');
    expect(evalProximo.semaforoCarnet).toBe('vigente');
    expect(evalProximo.semaforoExamen).toBe('critico_15d');
    expect(evalProximo.fechaVencimientoCriticaIso).toBe('2026-12-15');
    expect(evalProximo.diasParaVencer).toBe(8);

    // Colaborador marcado no apto siempre queda en estado vencido/crítico rojo
    const carnetNoApto = crearCarnetBase({ aptoManipulacion: false });
    expect(evaluarCarnetManipulacion(carnetNoApto, FECHA_HOY).semaforo).toBe(
      'vencido'
    );
  });

  it('detecta empleados activos sin carnet por ID, nombre normalizado o documento', () => {
    const emp1 = crearEmpleadoBase({ id: 'emp-1', nombre: 'María Fernanda Gómez' });
    const emp2 = crearEmpleadoBase({
      id: 'emp-2',
      nombre: 'José Pérez',
      documento: '88123456',
    });
    const emp3 = crearEmpleadoBase({
      id: 'emp-3',
      nombre: 'Laura Díaz',
      documento: '1090888999',
    });
    const empInactivo = crearEmpleadoBase({
      id: 'emp-4',
      nombre: 'Inactivo',
      activo: false,
    });

    const carnetPorId = crearCarnetBase({ empleadoId: 'emp-1' });
    const carnetPorNombreSinTilde = crearCarnetBase({
      id: 'carnet-2',
      empleadoId: undefined,
      empleadoNombre: 'jose perez',
      documentoIdentidad: undefined,
    });

    const faltantes = detectarEmpleadosSinCarnet(
      [emp1, emp2, emp3, empInactivo],
      [carnetPorId, carnetPorNombreSinTilde]
    );

    expect(faltantes).toHaveLength(1);
    expect(faltantes[0].id).toBe('emp-3');
  });

  it('calcula score de inspección, semáforo global y alertas priorizadas', () => {
    const docVigente = crearDocumentoBase();
    const docVencido = crearDocumentoBase({
      id: 'doc-2',
      codigoDocumento: 'CUM-002',
      nombre: 'Certificado Bomberos',
      fechaVencimientoIso: '2026-11-30',
    });
    const fumVigente = crearFumigacionBase();
    const carnet30d = crearCarnetBase({
      fechaVencimientoCarnetIso: '2027-01-02',
      fechaVencimientoExamenIso: undefined,
    });
    const empFaltante = crearEmpleadoBase({
      id: 'emp-99',
      nombre: 'Pedro Rojas',
      documento: '99999',
    });

    const resumen = calcularResumenCumplimientoLegal({
      documentos: [docVigente, docVencido],
      fumigaciones: [fumVigente],
      carnets: [carnet30d],
      empleados: [crearEmpleadoBase(), empFaltante],
      fechaHoyIso: FECHA_HOY,
    });

    expect(resumen.documentosVigentesCount).toBe(1);
    expect(resumen.documentosVencidosCount).toBe(1);
    expect(resumen.carnetsProximos30dCount).toBe(1);
    expect(resumen.empleadosSinCarnetCount).toBe(1);
    expect(resumen.totalVencidosGlobal).toBe(1);
    expect(resumen.estadoGlobal).toBe('riesgo_sancion');
    expect(resumen.scoreInspeccionPct).toBeGreaterThan(0);
    expect(resumen.scoreInspeccionPct).toBeLessThan(100);

    const alertas = construirAlertasCumplimientoOperativas({
      documentosEvaluados: [docVigente, docVencido].map((d) =>
        evaluarDocumentoCumplimiento(d, FECHA_HOY)
      ),
      ultimaFumigacionEvaluada: evaluarFumigacionCumplimiento(fumVigente, FECHA_HOY),
      carnetsEvaluados: [evaluarCarnetManipulacion(carnet30d, FECHA_HOY)],
      empleadosSinCarnet: [empFaltante],
    });

    expect(alertas[0].origen).toBe('documento');
    expect(alertas[0].urgencia).toBe('critica');
    expect(alertas.some((a) => a.origen === 'personal_sin_carnet')).toBe(true);
  });

  it('filtra documentos y carnets y exporta CSV seguro contra inyección de fórmulas', () => {
    const doc = crearDocumentoBase({
      nombre: '=CMD("calc") Permiso Especial',
      entidadEmisora: '+Secretaria',
    });
    const evalDoc = evaluarDocumentoCumplimiento(doc, FECHA_HOY);
    const evalFum = evaluarFumigacionCumplimiento(crearFumigacionBase(), FECHA_HOY);
    const evalCarnet = evaluarCarnetManipulacion(crearCarnetBase(), FECHA_HOY);

    expect(
      filtrarDocumentosCumplimiento([evalDoc], {
        busqueda: 'permiso',
        categoria: 'todas',
        semaforo: 'todos',
        soloObligatorios: true,
      })
    ).toHaveLength(1);

    expect(filtrarCarnetsManipulacion([evalCarnet], 'maría', 'vigente')).toHaveLength(1);

    const csv = generarCsvCarpetaCumplimiento({
      nombreNegocio: 'La Parada',
      documentosEvaluados: [evalDoc],
      fumigacionesEvaluadas: [evalFum],
      carnetsEvaluados: [evalCarnet],
      fechaHoyIso: FECHA_HOY,
    });

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"\'=CMD(""calc"") Permiso Especial"');
    expect(csv).toContain('"\'+Secretaria"');
    expect(csv).toContain('Control de Plagas');
    expect(csv).toContain('Carnets Manipulacion');
  });

  it('sanitiza URLs, costos, códigos y resumen de WhatsApp', () => {
    expect(sanitizarUrlSoporte('javascript:alert(1)')).toBeUndefined();
    expect(sanitizarUrlSoporte('https://drive.google.com/file/123')).toBe(
      'https://drive.google.com/file/123'
    );
    expect(sanitizarCostoCumplimiento(-5000)).toBe(0);
    expect(sanitizarCostoCumplimiento(180000.6)).toBe(180001);
    expect(generarCodigoCumplimiento('CUM', 0)).toBe('CUM-001');
    expect(generarCodigoCumplimiento('FUM', 11)).toBe('FUM-012');
    expect(sugerirProximaFechaFumigacion('2026-12-07', 90)).toBe('2027-03-07');

    const resumen = calcularResumenCumplimientoLegal({
      documentos: [crearDocumentoBase()],
      fumigaciones: [crearFumigacionBase()],
      carnets: [crearCarnetBase()],
      fechaHoyIso: FECHA_HOY,
    });
    expect(resumen.estadoGlobal).toBe('apto_inspeccion');
    expect(resumen.scoreInspeccionPct).toBe(100);

    const wa = decodeURIComponent(
      generarResumenCumplimientoWhatsApp({
        nombreNegocio: 'La Parada',
        resumen,
        alertas: [],
      })
    );
    expect(wa).toContain('APTO PARA INSPECCIÓN');
    expect(wa).toContain('100%');
  });
});
