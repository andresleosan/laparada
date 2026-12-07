import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CumplimientoLegalPage } from '../CumplimientoLegalPage';
import {
  calcularResumenCumplimientoLegal,
  construirAlertasCumplimientoOperativas,
  evaluarCarnetManipulacion,
  evaluarDocumentoCumplimiento,
  evaluarFumigacionCumplimiento,
} from '@/utils/cumplimientoUtils';
import type {
  CarnetManipulacionPersonal,
  CertificadoFumigacion,
  DocumentoCumplimientoLegal,
} from '@/types/cumplimiento';

const docSample: DocumentoCumplimientoLegal = {
  id: 'doc-1',
  negocioId: 'laparada',
  codigoDocumento: 'CUM-001',
  nombre: 'Concepto Sanitario Favorable',
  categoria: 'sanitario_invima',
  entidadEmisora: 'Secretaría de Salud',
  numeroRadicado: 'ACTA-2026-99',
  fechaEmisionIso: '2026-06-01',
  fechaVencimientoIso: '2027-06-01',
  esPermanente: false,
  obligatorioInspeccion: true,
  estadoTramite: 'vigente',
  activo: true,
  creadoEn: new Date('2026-06-01T12:00:00Z'),
  actualizadoEn: new Date('2026-06-01T12:00:00Z'),
};

const fumSample: CertificadoFumigacion = {
  id: 'fum-1',
  negocioId: 'laparada',
  codigoCertificado: 'FUM-001',
  empresaFumigadora: 'FumiControl Norte SAS',
  tecnicoAplicador: 'Carlos Méndez',
  tipoServicio: 'integral',
  fechaEjecucionIso: '2026-11-01',
  proximaFumigacionIso: '2027-02-01',
  frecuenciaDias: 90,
  areasTratadas: ['Cocina caliente y freidoras'],
  hallazgosPlagas: 'sin_evidencia',
  costoCOP: 180000,
  conciliadoConGasto: true,
  responsableNombre: 'Andrés',
  creadoEn: new Date('2026-11-01T12:00:00Z'),
  actualizadoEn: new Date('2026-11-01T12:00:00Z'),
};

const carnetSample: CarnetManipulacionPersonal = {
  id: 'carnet-1',
  negocioId: 'laparada',
  empleadoNombre: 'María Gómez',
  cargo: 'Cocinera',
  entidadCapacitadora: 'SENA',
  fechaVencimientoCarnetIso: '2027-03-01',
  examenesMedicosVigentes: true,
  aptoManipulacion: true,
  requiereCarnet: true,
  activo: true,
  creadoEn: new Date('2026-03-01T12:00:00Z'),
  actualizadoEn: new Date('2026-03-01T12:00:00Z'),
};

const docEvaluado = evaluarDocumentoCumplimiento(docSample, '2026-12-07');
const fumEvaluada = evaluarFumigacionCumplimiento(fumSample, '2026-12-07');
const carnetEvaluado = evaluarCarnetManipulacion(carnetSample, '2026-12-07');

let mockHook = {
  documentos: [docSample],
  fumigaciones: [fumSample],
  carnets: [carnetSample],
  empleados: [],
  documentosEvaluados: [docEvaluado],
  documentosFiltrados: [docEvaluado],
  fumigacionesEvaluadas: [fumEvaluada],
  ultimaFumigacionEvaluada: fumEvaluada,
  carnetsEvaluados: [carnetEvaluado],
  carnetsFiltrados: [carnetEvaluado],
  empleadosSinCarnet: [],
  resumen: calcularResumenCumplimientoLegal({
    documentos: [docSample],
    fumigaciones: [fumSample],
    carnets: [carnetSample],
    fechaHoyIso: '2026-12-07',
  }),
  alertasOperativas: construirAlertasCumplimientoOperativas({
    documentosEvaluados: [docEvaluado],
    ultimaFumigacionEvaluada: fumEvaluada,
    carnetsEvaluados: [carnetEvaluado],
    empleadosSinCarnet: [],
  }),
  loading: false,
  error: null as string | null,
  filtros: {
    busqueda: '',
    categoria: 'todas' as const,
    semaforo: 'todos' as const,
    soloObligatorios: false,
  },
  setFiltros: vi.fn(),
  resetFiltros: vi.fn(),
  busquedaCarnets: '',
  setBusquedaCarnets: vi.fn(),
  semaforoCarnets: 'todos' as const,
  setSemaforoCarnets: vi.fn(),
  crearDocumento: vi.fn(),
  actualizarDocumento: vi.fn(),
  renovarDocumento: vi.fn(),
  eliminarDocumento: vi.fn(),
  inicializarPlantilla: vi.fn(),
  registrarFumigacion: vi.fn(),
  actualizarFumigacion: vi.fn(),
  eliminarFumigacion: vi.fn(),
  crearCarnet: vi.fn(),
  actualizarCarnet: vi.fn(),
  renovarCarnet: vi.fn(),
  eliminarCarnet: vi.fn(),
  enviarAlertasABandeja: vi.fn(),
  exportarCarpetaCsv: vi.fn(),
  refresh: vi.fn(),
};

vi.mock('@/hooks/useCumplimientoLegal', () => ({
  useCumplimientoLegal: () => mockHook,
}));

vi.mock('@/context/NegocioContext', () => ({
  useNegocio: () => ({
    negocioActual: { id: 'laparada', nombre: 'La Parada' },
    esSuperAdmin: false,
    usuarioNegocio: { rol: 'admin', nombre: 'Andrés' },
  }),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { displayName: 'Andrés', email: 'andres@laparada.co' },
  }),
}));

describe('CumplimientoLegalPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renderiza cabecera, 4 KPIs, pestañas y tarjeta de permiso evaluado', () => {
    const html = renderToStaticMarkup(<CumplimientoLegalPage />);

    expect(html).toContain('Cumplimiento Legal &amp; Inspecciones');
    expect(html).toContain('Índice de Inspección');
    expect(html).toContain('Semáforo de Vencimientos');
    expect(html).toContain('Control de Plagas (MIP)');
    expect(html).toContain('Carnets de Manipulación');
    expect(html).toContain('Permisos y Licencias (1)');
    expect(html).toContain('Concepto Sanitario Favorable');
    expect(html).toContain('Carpeta Auditoría');
    expect(html).toContain('Exportar CSV');
  });

  it('muestra EmptyState con Reintentar cuando falla la consulta', () => {
    const backup = mockHook;
    mockHook = {
      ...backup,
      documentos: [],
      loading: false,
      error: 'Error de red Firestore',
    };

    const html = renderToStaticMarkup(<CumplimientoLegalPage />);
    expect(html).toContain('No pudimos cargar el módulo de Cumplimiento Legal');
    expect(html).toContain('Reintentar');

    mockHook = backup;
  });
});
