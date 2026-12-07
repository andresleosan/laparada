import type {
  AlertaCumplimientoOperativa,
  CarnetManipulacionEvaluado,
  CarnetManipulacionPersonal,
  CategoriaDocumentoCumplimiento,
  CertificadoFumigacion,
  CrearDocumentoCumplimientoInput,
  DocumentoCumplimientoEvaluado,
  DocumentoCumplimientoLegal,
  EstadoGlobalCumplimiento,
  EstadoSemaforoCumplimiento,
  EstadoTramiteCumplimiento,
  FiltrosCumplimientoLegal,
  FumigacionEvaluada,
  NivelHallazgoPlagas,
  ResumenCumplimientoLegal,
  TipoServicioPlagas,
} from '@/types/cumplimiento';
import type { EmpleadoPersonal } from '@/types/personal';
import { formatCOP } from './formatCOP';
import {
  calcularDiasParaVencer,
  escapeCsvSeguro,
  esFechaIsoValida,
  obtenerFechaIsoColombia,
  sumarDiasAFechaIso,
} from './lotesInventarioUtils';

export const SEMAFORO_CUMPLIMIENTO_META: Record<
  EstadoSemaforoCumplimiento,
  {
    id: EstadoSemaforoCumplimiento;
    label: string;
    shortLabel: string;
    descripcion: string;
    badgeClass: string;
    dotClass: string;
    textClass: string;
    borderClass: string;
    prioridad: number;
  }
> = {
  vencido: {
    id: 'vencido',
    label: 'Vencido · Acción Inmediata',
    shortLabel: 'Vencido',
    descripcion: 'Documento o certificado expirado. Riesgo directo de sanción o sellamiento.',
    badgeClass: 'border-red-500/60 bg-red-500/15 text-red-300',
    dotClass: 'bg-red-500',
    textClass: 'text-red-400',
    borderClass: 'border-red-500/40',
    prioridad: 4,
  },
  critico_15d: {
    id: 'critico_15d',
    label: 'Crítico (≤ 15 días)',
    shortLabel: '≤ 15 días',
    descripcion: 'Vence en 15 días o menos. Gestionar renovación o visita técnica de inmediato.',
    badgeClass: 'border-orange-500/60 bg-orange-500/15 text-orange-300',
    dotClass: 'bg-orange-500',
    textClass: 'text-orange-400',
    borderClass: 'border-orange-500/40',
    prioridad: 3,
  },
  proximo_30d: {
    id: 'proximo_30d',
    label: 'Próximo (16–30 días)',
    shortLabel: '16–30 días',
    descripcion: 'Vence en los próximos 30 días. Programar trámite de renovación.',
    badgeClass: 'border-amber-500/60 bg-amber-500/15 text-amber-300',
    dotClass: 'bg-amber-400',
    textClass: 'text-amber-300',
    borderClass: 'border-amber-500/40',
    prioridad: 2,
  },
  vigente: {
    id: 'vigente',
    label: 'Vigente (> 30 días)',
    shortLabel: 'Vigente',
    descripcion: 'Al día para inspecciones sanitarias, municipales y de seguridad.',
    badgeClass: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300',
    dotClass: 'bg-emerald-400',
    textClass: 'text-emerald-400',
    borderClass: 'border-emerald-500/30',
    prioridad: 1,
  },
  sin_fecha: {
    id: 'sin_fecha',
    label: 'Sin fecha de vigencia',
    shortLabel: 'Sin fecha',
    descripcion: 'No tiene fecha de vencimiento registrada. Verificar o definir periodicidad.',
    badgeClass: 'border-neutral-700 bg-neutral-800/80 text-neutral-300',
    dotClass: 'bg-neutral-500',
    textClass: 'text-neutral-300',
    borderClass: 'border-neutral-700',
    prioridad: 2,
  },
};

export const CATEGORIA_DOCUMENTO_CUMPLIMIENTO_ORDEN: CategoriaDocumentoCumplimiento[] = [
  'sanitario_invima',
  'municipal_comercial',
  'seguridad_bomberos',
  'derechos_autor',
  'tributario_legal',
  'ambiental_residuos',
  'otro',
];

export const CATEGORIA_DOCUMENTO_CUMPLIMIENTO_META: Record<
  CategoriaDocumentoCumplimiento,
  {
    id: CategoriaDocumentoCumplimiento;
    label: string;
    shortLabel: string;
    badgeClass: string;
  }
> = {
  sanitario_invima: {
    id: 'sanitario_invima',
    label: 'Sanitario / Sec. Salud / INVIMA',
    shortLabel: 'Sanitario',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  },
  municipal_comercial: {
    id: 'municipal_comercial',
    label: 'Municipal / Cámara / Uso de Suelo',
    shortLabel: 'Municipal',
    badgeClass: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
  },
  seguridad_bomberos: {
    id: 'seguridad_bomberos',
    label: 'Bomberos / Seguridad Humana',
    shortLabel: 'Bomberos',
    badgeClass: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
  },
  derechos_autor: {
    id: 'derechos_autor',
    label: 'Derechos de Autor (Sayco/Acinpro)',
    shortLabel: 'Derechos Autor',
    badgeClass: 'border-purple-500/40 bg-purple-500/10 text-purple-300',
  },
  tributario_legal: {
    id: 'tributario_legal',
    label: 'Tributario / DIAN / RUT',
    shortLabel: 'Tributario',
    badgeClass: 'border-gold-400/40 bg-gold-400/10 text-gold-300',
  },
  ambiental_residuos: {
    id: 'ambiental_residuos',
    label: 'Ambiental / Aceites / Tanques',
    shortLabel: 'Ambiental',
    badgeClass: 'border-teal-500/40 bg-teal-500/10 text-teal-300',
  },
  otro: {
    id: 'otro',
    label: 'Otro Permiso Legal',
    shortLabel: 'Otro',
    badgeClass: 'border-neutral-700 bg-neutral-800/80 text-neutral-300',
  },
};

export const ESTADO_TRAMITE_CUMPLIMIENTO_META: Record<
  EstadoTramiteCumplimiento,
  { id: EstadoTramiteCumplimiento; label: string; badgeClass: string }
> = {
  vigente: {
    id: 'vigente',
    label: 'Vigente / Emitido',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  },
  en_renovacion: {
    id: 'en_renovacion',
    label: 'En renovación',
    badgeClass: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  },
  pendiente_tramite: {
    id: 'pendiente_tramite',
    label: 'Pendiente de trámite',
    badgeClass: 'border-red-500/40 bg-red-500/10 text-red-300',
  },
  no_aplica: {
    id: 'no_aplica',
    label: 'No aplica',
    badgeClass: 'border-neutral-700 bg-neutral-800/80 text-neutral-300',
  },
};

export const TIPO_SERVICIO_PLAGAS_META: Record<
  TipoServicioPlagas,
  { id: TipoServicioPlagas; label: string; badgeClass: string }
> = {
  integral: {
    id: 'integral',
    label: 'Control Integral (MIP)',
    badgeClass: 'border-gold-400/40 bg-gold-400/10 text-gold-300',
  },
  desinsectacion: {
    id: 'desinsectacion',
    label: 'Desinsectación (Rastreros/Voladores)',
    badgeClass: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  },
  desratizacion: {
    id: 'desratizacion',
    label: 'Desratización (Roedores)',
    badgeClass: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
  },
  desinfeccion: {
    id: 'desinfeccion',
    label: 'Desinfección de Áreas',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  },
};

export const NIVEL_HALLAZGO_PLAGAS_META: Record<
  NivelHallazgoPlagas,
  { id: NivelHallazgoPlagas; label: string; badgeClass: string }
> = {
  sin_evidencia: {
    id: 'sin_evidencia',
    label: 'Sin evidencia de plagas',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  },
  leve: {
    id: 'leve',
    label: 'Hallazgo leve (preventivo)',
    badgeClass: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  },
  moderado: {
    id: 'moderado',
    label: 'Hallazgo moderado (seguimiento)',
    badgeClass: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
  },
  critico: {
    id: 'critico',
    label: 'Hallazgo crítico (choque inmediato)',
    badgeClass: 'border-red-500/50 bg-red-500/15 text-red-300',
  },
};

export const AREAS_FUMIGACION_SUGERIDAS: string[] = [
  'Cocina caliente y freidoras',
  'Bodega de insumos secos',
  'Cuarto frío / Neveras',
  'Salón y barra de atención',
  'Zona de residuos / basuras',
  'Baños y vestier de personal',
];

export const DOCUMENTOS_CUMPLIMIENTO_PLANTILLA_DEFAULT: Array<
  Omit<CrearDocumentoCumplimientoInput, 'negocioId'>
> = [
  {
    codigoDocumento: 'CUM-001',
    nombre: 'Concepto Sanitario Favorable',
    categoria: 'sanitario_invima',
    entidadEmisora: 'Secretaría de Salud Municipal / IDS',
    esPermanente: false,
    periodicidadDias: 365,
    obligatorioInspeccion: true,
    estadoTramite: 'pendiente_tramite',
    ubicacionFisica: 'Carpeta Inspección · Mostrador',
    notas: 'Acta de visita higiénico-sanitaria bajo Resolución 2674 de 2013.',
  },
  {
    codigoDocumento: 'CUM-002',
    nombre: 'Certificado de Seguridad Bomberos',
    categoria: 'seguridad_bomberos',
    entidadEmisora: 'Cuerpo Oficial de Bomberos',
    esPermanente: false,
    periodicidadDias: 365,
    obligatorioInspeccion: true,
    estadoTramite: 'pendiente_tramite',
    ubicacionFisica: 'Carpeta Inspección · Mostrador',
    notas: 'Inspección anual de extintores, red de gas y señalización de evacuación.',
  },
  {
    codigoDocumento: 'CUM-003',
    nombre: 'Matrícula Mercantil Cámara de Comercio',
    categoria: 'municipal_comercial',
    entidadEmisora: 'Cámara de Comercio',
    esPermanente: false,
    periodicidadDias: 365,
    obligatorioInspeccion: true,
    estadoTramite: 'pendiente_tramite',
    ubicacionFisica: 'Archivo Administrativo',
    notas: 'Renovación anual antes del 31 de marzo.',
  },
  {
    codigoDocumento: 'CUM-004',
    nombre: 'Certificado de Uso de Suelo',
    categoria: 'municipal_comercial',
    entidadEmisora: 'Planeación Municipal / Curaduría',
    esPermanente: true,
    obligatorioInspeccion: true,
    estadoTramite: 'pendiente_tramite',
    ubicacionFisica: 'Carpeta Inspección · Mostrador',
    notas: 'Concepto de viabilidad comercial para expendio de comidas preparadas.',
  },
  {
    codigoDocumento: 'CUM-005',
    nombre: 'Paz y Salvo Derechos de Autor (Sayco & Acinpro / No Uso)',
    categoria: 'derechos_autor',
    entidadEmisora: 'Sayco & Acinpro / Entidad Recaudadora',
    esPermanente: false,
    periodicidadDias: 365,
    obligatorioInspeccion: true,
    estadoTramite: 'pendiente_tramite',
    ubicacionFisica: 'Carpeta Inspección · Mostrador',
    notas: 'Requisito Ley 232 / Código de Policía Art. 87 para música en el local.',
  },
  {
    codigoDocumento: 'CUM-006',
    nombre: 'RUT Actualizado (Actividad Económica 5611 / 5613)',
    categoria: 'tributario_legal',
    entidadEmisora: 'DIAN',
    esPermanente: true,
    obligatorioInspeccion: true,
    estadoTramite: 'vigente',
    ubicacionFisica: 'Archivo Contable / Digital',
    notas: 'Registro Único Tributario visible para proveedores y auditorías.',
  },
  {
    codigoDocumento: 'CUM-007',
    nombre: 'Plan de Saneamiento Básico (PSB)',
    categoria: 'sanitario_invima',
    entidadEmisora: 'Elaboración Interna / Asesoría Sanitaria',
    esPermanente: false,
    periodicidadDias: 365,
    obligatorioInspeccion: true,
    estadoTramite: 'pendiente_tramite',
    ubicacionFisica: 'Carpeta BPM Cocina',
    notas: 'Incluye programas de limpieza, residuos sólidos, control de plagas y agua potable.',
  },
  {
    codigoDocumento: 'CUM-008',
    nombre: 'Certificado Limpieza y Desinfección de Tanque de Agua',
    categoria: 'ambiental_residuos',
    entidadEmisora: 'Empresa Autorizada de Lavado de Tanques',
    esPermanente: false,
    periodicidadDias: 180,
    obligatorioInspeccion: true,
    estadoTramite: 'pendiente_tramite',
    ubicacionFisica: 'Carpeta BPM Cocina',
    notas: 'Lavado obligatorio cada 6 meses según Decreto 1575 / Res. 2674.',
  },
];

function fechaIsoToDateNoonUtc(fechaIso?: string): Date {
  if (fechaIso && esFechaIsoValida(fechaIso)) {
    return new Date(`${fechaIso}T12:00:00Z`);
  }
  return new Date();
}

export function sanitizarUrlSoporte(url?: string): string | undefined {
  const limpio = (url || '').trim();
  if (!limpio) return undefined;
  if (!/^https?:\/\//i.test(limpio)) {
    return undefined;
  }
  return limpio.slice(0, 500);
}

export function sanitizarCostoCumplimiento(valor: number): number {
  if (!Number.isFinite(valor) || valor < 0) return 0;
  return Math.min(500_000_000, Math.round(valor));
}

export function sanitizarFrecuenciaCumplimiento(
  valor: number | undefined,
  fallback = 90,
  max = 3650
): number {
  if (valor === undefined || !Number.isFinite(valor) || valor < 1) {
    return fallback;
  }
  return Math.min(max, Math.max(1, Math.trunc(valor)));
}

export function generarCodigoCumplimiento(
  prefijo: 'CUM' | 'FUM',
  existentesCount: number
): string {
  const siguiente = Math.max(1, Math.trunc(existentesCount) + 1);
  return `${prefijo}-${String(siguiente).padStart(3, '0')}`;
}

export function evaluarSemaforoCumplimiento(
  fechaVencimientoIso?: string | null,
  options?: {
    fechaHoyIso?: string;
    esPermanente?: boolean;
    estadoTramite?: EstadoTramiteCumplimiento;
  }
): {
  semaforo: EstadoSemaforoCumplimiento;
  diasParaVencer: number | null;
} {
  if (options?.esPermanente || options?.estadoTramite === 'no_aplica') {
    return { semaforo: 'vigente', diasParaVencer: null };
  }

  if (!fechaVencimientoIso || !esFechaIsoValida(fechaVencimientoIso)) {
    return { semaforo: 'sin_fecha', diasParaVencer: null };
  }

  const refDate = fechaIsoToDateNoonUtc(options?.fechaHoyIso);
  const dias = calcularDiasParaVencer(fechaVencimientoIso, refDate);
  if (dias === null) {
    return { semaforo: 'sin_fecha', diasParaVencer: null };
  }

  if (dias < 0) {
    return { semaforo: 'vencido', diasParaVencer: dias };
  }
  if (dias <= 15) {
    return { semaforo: 'critico_15d', diasParaVencer: dias };
  }
  if (dias <= 30) {
    return { semaforo: 'proximo_30d', diasParaVencer: dias };
  }
  return { semaforo: 'vigente', diasParaVencer: dias };
}

function describirDiasSemaforo(
  semaforo: EstadoSemaforoCumplimiento,
  diasParaVencer: number | null,
  contexto: string
): string {
  if (semaforo === 'vencido' && diasParaVencer !== null) {
    return `${contexto} vencido hace ${Math.abs(diasParaVencer)} día(s)`;
  }
  if (semaforo === 'critico_15d' && diasParaVencer !== null) {
    return diasParaVencer === 0
      ? `${contexto} vence HOY`
      : `${contexto} vence en ${diasParaVencer} día(s) (≤ 15d)`;
  }
  if (semaforo === 'proximo_30d' && diasParaVencer !== null) {
    return `${contexto} vence en ${diasParaVencer} día(s) (≤ 30d)`;
  }
  if (semaforo === 'vigente' && diasParaVencer !== null) {
    return `Vigente · ${diasParaVencer} día(s) restantes`;
  }
  return SEMAFORO_CUMPLIMIENTO_META[semaforo].descripcion;
}

export function evaluarDocumentoCumplimiento(
  documento: DocumentoCumplimientoLegal,
  fechaHoyIso: string = obtenerFechaIsoColombia()
): DocumentoCumplimientoEvaluado {
  if (documento.esPermanente) {
    const esPendiente = documento.estadoTramite === 'pendiente_tramite';
    return {
      documento,
      semaforo: esPendiente ? 'sin_fecha' : 'vigente',
      diasParaVencer: null,
      motivoSemaforo: esPendiente
        ? 'Documento permanente pendiente de radicación o archivo'
        : 'Documento permanente sin fecha de caducidad',
    };
  }

  if (documento.estadoTramite === 'no_aplica') {
    return {
      documento,
      semaforo: 'vigente',
      diasParaVencer: null,
      motivoSemaforo: 'Marcado como No aplica para este establecimiento',
    };
  }

  const { semaforo, diasParaVencer } = evaluarSemaforoCumplimiento(
    documento.fechaVencimientoIso,
    {
      fechaHoyIso,
      esPermanente: documento.esPermanente,
      estadoTramite: documento.estadoTramite,
    }
  );

  const motivoSemaforo =
    semaforo === 'sin_fecha'
      ? documento.estadoTramite === 'pendiente_tramite'
        ? 'Pendiente de trámite · sin fecha de vencimiento registrada'
        : 'Sin fecha de vencimiento definida'
      : describirDiasSemaforo(semaforo, diasParaVencer, 'Permiso');

  return {
    documento,
    semaforo,
    diasParaVencer,
    motivoSemaforo,
  };
}

export function evaluarFumigacionCumplimiento(
  certificado: CertificadoFumigacion,
  fechaHoyIso: string = obtenerFechaIsoColombia()
): FumigacionEvaluada {
  const { semaforo, diasParaVencer } = evaluarSemaforoCumplimiento(
    certificado.proximaFumigacionIso,
    { fechaHoyIso }
  );

  const motivoSemaforo =
    semaforo === 'sin_fecha'
      ? 'Sin fecha programada para próxima fumigación'
      : describirDiasSemaforo(semaforo, diasParaVencer, 'Control de plagas');

  return {
    certificado,
    semaforo,
    diasParaVencer,
    motivoSemaforo,
  };
}

export function evaluarCarnetManipulacion(
  carnet: CarnetManipulacionPersonal,
  fechaHoyIso: string = obtenerFechaIsoColombia()
): CarnetManipulacionEvaluado {
  if (!carnet.requiereCarnet || !carnet.activo) {
    return {
      carnet,
      semaforo: 'vigente',
      semaforoCarnet: 'vigente',
      semaforoExamen: 'vigente',
      fechaVencimientoCriticaIso: null,
      diasParaVencer: null,
      motivoSemaforo: !carnet.activo
        ? 'Colaborador marcado inactivo'
        : 'No manipula alimentos directamente',
    };
  }

  const evalCarnet = evaluarSemaforoCumplimiento(carnet.fechaVencimientoCarnetIso, {
    fechaHoyIso,
  });

  const evalExamen = carnet.fechaVencimientoExamenIso
    ? evaluarSemaforoCumplimiento(carnet.fechaVencimientoExamenIso, { fechaHoyIso })
    : {
        semaforo: (carnet.examenesMedicosVigentes ? 'vigente' : 'vencido') as EstadoSemaforoCumplimiento,
        diasParaVencer: null,
      };

  const prioCarnet = SEMAFORO_CUMPLIMIENTO_META[evalCarnet.semaforo].prioridad;
  const prioExamen = SEMAFORO_CUMPLIMIENTO_META[evalExamen.semaforo].prioridad;

  let semaforoFinal: EstadoSemaforoCumplimiento =
    prioExamen > prioCarnet ? evalExamen.semaforo : evalCarnet.semaforo;
  let fechaCritica: string | null = carnet.fechaVencimientoCarnetIso;
  let diasCriticos: number | null = evalCarnet.diasParaVencer;
  let fuente = 'Carnet de manipulación';

  if (
    prioExamen > prioCarnet ||
    (prioExamen === prioCarnet &&
      evalExamen.diasParaVencer !== null &&
      evalCarnet.diasParaVencer !== null &&
      evalExamen.diasParaVencer < evalCarnet.diasParaVencer)
  ) {
    fechaCritica = carnet.fechaVencimientoExamenIso || null;
    diasCriticos = evalExamen.diasParaVencer;
    fuente = 'Exámenes médicos (KOH / Coprológico / Frotis)';
  }

  let motivoSemaforo = describirDiasSemaforo(semaforoFinal, diasCriticos, fuente);

  if (!carnet.aptoManipulacion) {
    semaforoFinal = 'vencido';
    motivoSemaforo = 'Marcado NO APTO para manipulación directa de alimentos';
  } else if (!carnet.examenesMedicosVigentes && semaforoFinal !== 'vencido') {
    semaforoFinal = 'critico_15d';
    motivoSemaforo = 'Exámenes médicos marcados como pendientes o no vigentes';
  }

  return {
    carnet,
    semaforo: semaforoFinal,
    semaforoCarnet: evalCarnet.semaforo,
    semaforoExamen: evalExamen.semaforo,
    fechaVencimientoCriticaIso: fechaCritica,
    diasParaVencer: diasCriticos,
    motivoSemaforo,
  };
}

function normalizarClaveTexto(valor?: string): string {
  return (valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function detectarEmpleadosSinCarnet(
  empleados: EmpleadoPersonal[],
  carnets: CarnetManipulacionPersonal[]
): EmpleadoPersonal[] {
  const carnetsActivos = carnets.filter((c) => c.activo);
  const idsCubiertos = new Set(
    carnetsActivos.map((c) => c.empleadoId?.trim()).filter(Boolean)
  );
  const nombresCubiertos = new Set(
    carnetsActivos.map((c) => normalizarClaveTexto(c.empleadoNombre)).filter(Boolean)
  );
  const docsCubiertos = new Set(
    carnetsActivos.map((c) => normalizarClaveTexto(c.documentoIdentidad)).filter(Boolean)
  );

  return empleados.filter((emp) => {
    if (!emp.activo) return false;
    if (idsCubiertos.has(emp.id)) return false;
    if (nombresCubiertos.has(normalizarClaveTexto(emp.nombre))) return false;
    if (emp.documento && docsCubiertos.has(normalizarClaveTexto(emp.documento))) {
      return false;
    }
    return true;
  });
}

export function calcularResumenCumplimientoLegal(params: {
  documentos: DocumentoCumplimientoLegal[];
  fumigaciones: CertificadoFumigacion[];
  carnets: CarnetManipulacionPersonal[];
  empleados?: EmpleadoPersonal[];
  fechaHoyIso?: string;
}): ResumenCumplimientoLegal {
  const fechaHoyIso = params.fechaHoyIso || obtenerFechaIsoColombia();
  const docsActivos = params.documentos.filter((d) => d.activo !== false);
  const docsEvaluados = docsActivos.map((d) => evaluarDocumentoCumplimiento(d, fechaHoyIso));

  const documentosObligatoriosCount = docsEvaluados.filter(
    (d) => d.documento.obligatorioInspeccion
  ).length;
  const documentosVigentesCount = docsEvaluados.filter(
    (d) => d.semaforo === 'vigente'
  ).length;
  const documentosProximos30dCount = docsEvaluados.filter(
    (d) => d.semaforo === 'proximo_30d'
  ).length;
  const documentosCriticos15dCount = docsEvaluados.filter(
    (d) => d.semaforo === 'critico_15d'
  ).length;
  const documentosVencidosCount = docsEvaluados.filter(
    (d) => d.semaforo === 'vencido'
  ).length;
  const documentosSinFechaCount = docsEvaluados.filter(
    (d) => d.semaforo === 'sin_fecha'
  ).length;

  const fumigacionesOrdenadas = [...params.fumigaciones].sort((a, b) =>
    b.fechaEjecucionIso.localeCompare(a.fechaEjecucionIso)
  );
  const ultimaFumigacion = fumigacionesOrdenadas[0];
  const evalFumigacion = ultimaFumigacion
    ? evaluarFumigacionCumplimiento(ultimaFumigacion, fechaHoyIso)
    : null;

  const anioActual = fechaHoyIso.slice(0, 4);
  const gastoFumigacionAnioCOP = params.fumigaciones
    .filter((f) => f.fechaEjecucionIso.startsWith(anioActual))
    .reduce((acc, f) => acc + sanitizarCostoCumplimiento(f.costoCOP), 0);

  const hallazgosPlagasActivosCount = ultimaFumigacion
    ? ultimaFumigacion.hallazgosPlagas === 'moderado' ||
      ultimaFumigacion.hallazgosPlagas === 'critico'
      ? 1
      : 0
    : 0;

  const carnetsActivos = params.carnets.filter((c) => c.activo && c.requiereCarnet);
  const carnetsEvaluados = carnetsActivos.map((c) =>
    evaluarCarnetManipulacion(c, fechaHoyIso)
  );

  const carnetsVigentesCount = carnetsEvaluados.filter(
    (c) => c.semaforo === 'vigente'
  ).length;
  const carnetsProximos30dCount = carnetsEvaluados.filter(
    (c) => c.semaforo === 'proximo_30d'
  ).length;
  const carnetsCriticos15dCount = carnetsEvaluados.filter(
    (c) => c.semaforo === 'critico_15d'
  ).length;
  const carnetsVencidosCount = carnetsEvaluados.filter(
    (c) => c.semaforo === 'vencido'
  ).length;
  const carnetsNoAptosCount = carnetsActivos.filter((c) => !c.aptoManipulacion).length;

  const empleadosSinCarnetCount = params.empleados
    ? detectarEmpleadosSinCarnet(params.empleados, params.carnets).length
    : 0;

  const fumVencida = evalFumigacion?.semaforo === 'vencido' ? 1 : 0;
  const fumCritica15d = evalFumigacion?.semaforo === 'critico_15d' ? 1 : 0;
  const fumProxima30d = evalFumigacion?.semaforo === 'proximo_30d' ? 1 : 0;

  const totalVencidosGlobal =
    documentosVencidosCount + carnetsVencidosCount + fumVencida;
  const totalCriticos15dGlobal =
    documentosCriticos15dCount + carnetsCriticos15dCount + fumCritica15d;
  const totalProximos30dGlobal =
    documentosProximos30dCount + carnetsProximos30dCount + fumProxima30d;

  // Índice de preparación para inspección sanitaria/municipal (0–100%)
  const itemsObligatoriosDocs = docsEvaluados.filter(
    (d) => d.documento.obligatorioInspeccion
  );
  const puntosDocs =
    itemsObligatoriosDocs.length > 0
      ? itemsObligatoriosDocs.reduce((acc, item) => {
          if (item.semaforo === 'vigente' || item.semaforo === 'proximo_30d') {
            return acc + 1;
          }
          if (item.semaforo === 'critico_15d') return acc + 0.5;
          return acc;
        }, 0) / itemsObligatoriosDocs.length
      : docsActivos.length === 0
      ? 0
      : 1;

  const puntosFumigacion = !evalFumigacion
    ? 0
    : evalFumigacion.semaforo === 'vigente' || evalFumigacion.semaforo === 'proximo_30d'
    ? 1
    : evalFumigacion.semaforo === 'critico_15d'
    ? 0.6
    : 0;

  const totalPersonalObjetivo = carnetsEvaluados.length + empleadosSinCarnetCount;
  const puntosCarnets =
    totalPersonalObjetivo > 0
      ? carnetsEvaluados.reduce((acc, item) => {
          if (item.semaforo === 'vigente' || item.semaforo === 'proximo_30d') {
            return acc + 1;
          }
          if (item.semaforo === 'critico_15d') return acc + 0.5;
          return acc;
        }, 0) / totalPersonalObjetivo
      : 0;

  const scoreRaw =
    puntosDocs * 50 + puntosFumigacion * 25 + puntosCarnets * 25;
  const scoreInspeccionPct = Math.max(0, Math.min(100, Math.round(scoreRaw)));

  let estadoGlobal: EstadoGlobalCumplimiento = 'apto_inspeccion';
  if (
    totalVencidosGlobal > 0 ||
    hallazgosPlagasActivosCount > 0 ||
    !evalFumigacion ||
    docsActivos.length === 0
  ) {
    estadoGlobal =
      totalVencidosGlobal > 0 || hallazgosPlagasActivosCount > 0
        ? 'riesgo_sancion'
        : 'atencion_requerida';
  } else if (
    totalCriticos15dGlobal > 0 ||
    totalProximos30dGlobal > 0 ||
    documentosSinFechaCount > 0 ||
    empleadosSinCarnetCount > 0
  ) {
    estadoGlobal = 'atencion_requerida';
  }

  return {
    fechaHoyIso,
    totalDocumentos: docsActivos.length,
    documentosObligatoriosCount,
    documentosVigentesCount,
    documentosProximos30dCount,
    documentosCriticos15dCount,
    documentosVencidosCount,
    documentosSinFechaCount,
    totalFumigaciones: params.fumigaciones.length,
    semaforoFumigacion: evalFumigacion ? evalFumigacion.semaforo : 'sin_fecha',
    diasProximaFumigacion: evalFumigacion ? evalFumigacion.diasParaVencer : null,
    gastoFumigacionAnioCOP,
    hallazgosPlagasActivosCount,
    totalCarnetsActivos: carnetsActivos.length,
    carnetsVigentesCount,
    carnetsProximos30dCount,
    carnetsCriticos15dCount,
    carnetsVencidosCount,
    carnetsNoAptosCount,
    empleadosSinCarnetCount,
    totalVencidosGlobal,
    totalCriticos15dGlobal,
    totalProximos30dGlobal,
    scoreInspeccionPct,
    estadoGlobal,
  };
}

export function filtrarDocumentosCumplimiento(
  evaluados: DocumentoCumplimientoEvaluado[],
  filtros: FiltrosCumplimientoLegal
): DocumentoCumplimientoEvaluado[] {
  const q = filtros.busqueda.trim().toLowerCase();

  return [...evaluados]
    .filter((item) => {
      const doc = item.documento;
      if (filtros.categoria !== 'todas' && doc.categoria !== filtros.categoria) {
        return false;
      }
      if (filtros.semaforo !== 'todos' && item.semaforo !== filtros.semaforo) {
        return false;
      }
      if (filtros.soloObligatorios && !doc.obligatorioInspeccion) {
        return false;
      }
      if (q) {
        const hayMatch =
          doc.nombre.toLowerCase().includes(q) ||
          doc.codigoDocumento.toLowerCase().includes(q) ||
          doc.entidadEmisora.toLowerCase().includes(q) ||
          (doc.numeroRadicado || '').toLowerCase().includes(q);
        if (!hayMatch) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const prioDiff =
        SEMAFORO_CUMPLIMIENTO_META[b.semaforo].prioridad -
        SEMAFORO_CUMPLIMIENTO_META[a.semaforo].prioridad;
      if (prioDiff !== 0) return prioDiff;
      return a.documento.nombre.localeCompare(b.documento.nombre, 'es');
    });
}

export function filtrarCarnetsManipulacion(
  evaluados: CarnetManipulacionEvaluado[],
  busqueda: string,
  semaforoFiltro: EstadoSemaforoCumplimiento | 'todos' = 'todos'
): CarnetManipulacionEvaluado[] {
  const q = busqueda.trim().toLowerCase();
  return [...evaluados]
    .filter((item) => {
      const carnet = item.carnet;
      if (semaforoFiltro !== 'todos' && item.semaforo !== semaforoFiltro) {
        return false;
      }
      if (q) {
        const hayMatch =
          carnet.empleadoNombre.toLowerCase().includes(q) ||
          carnet.cargo.toLowerCase().includes(q) ||
          (carnet.documentoIdentidad || '').toLowerCase().includes(q) ||
          (carnet.numeroCarnet || '').toLowerCase().includes(q) ||
          carnet.entidadCapacitadora.toLowerCase().includes(q);
        if (!hayMatch) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const prioDiff =
        SEMAFORO_CUMPLIMIENTO_META[b.semaforo].prioridad -
        SEMAFORO_CUMPLIMIENTO_META[a.semaforo].prioridad;
      if (prioDiff !== 0) return prioDiff;
      return a.carnet.empleadoNombre.localeCompare(b.carnet.empleadoNombre, 'es');
    });
}

export function construirAlertasCumplimientoOperativas(params: {
  documentosEvaluados: DocumentoCumplimientoEvaluado[];
  ultimaFumigacionEvaluada: FumigacionEvaluada | null;
  carnetsEvaluados: CarnetManipulacionEvaluado[];
  empleadosSinCarnet: EmpleadoPersonal[];
}): AlertaCumplimientoOperativa[] {
  const alertas: AlertaCumplimientoOperativa[] = [];

  for (const item of params.documentosEvaluados) {
    if (
      item.semaforo === 'vencido' ||
      item.semaforo === 'critico_15d' ||
      item.semaforo === 'proximo_30d'
    ) {
      alertas.push({
        clave: `doc_${item.documento.id}_${item.semaforo}`,
        origen: 'documento',
        referenciaId: item.documento.id,
        titulo: `${item.semaforo === 'vencido' ? 'Permiso VENCIDO' : 'Permiso por vencer'}: ${item.documento.nombre}`,
        mensaje: `${item.documento.entidadEmisora} · ${item.motivoSemaforo}.`,
        urgencia:
          item.semaforo === 'vencido'
            ? 'critica'
            : item.semaforo === 'critico_15d'
            ? 'alta'
            : 'media',
        semaforo: item.semaforo,
      });
    }
  }

  if (!params.ultimaFumigacionEvaluada) {
    alertas.push({
      clave: 'fumigacion_sin_registro',
      origen: 'fumigacion',
      referenciaId: 'sin_registro',
      titulo: 'Sin certificado de fumigación registrado',
      mensaje:
        'Registra el certificado vigente de control de plagas para evitar hallazgos en inspección sanitaria.',
      urgencia: 'alta',
      semaforo: 'sin_fecha',
    });
  } else {
    const fum = params.ultimaFumigacionEvaluada;
    if (
      fum.semaforo === 'vencido' ||
      fum.semaforo === 'critico_15d' ||
      fum.semaforo === 'proximo_30d'
    ) {
      alertas.push({
        clave: `fum_${fum.certificado.id}_${fum.semaforo}`,
        origen: 'fumigacion',
        referenciaId: fum.certificado.id,
        titulo: `${
          fum.semaforo === 'vencido'
            ? 'Fumigación VENCIDA'
            : 'Próxima fumigación programada'
        }: ${fum.certificado.empresaFumigadora}`,
        mensaje: `${fum.motivoSemaforo} (próxima visita: ${fum.certificado.proximaFumigacionIso}).`,
        urgencia:
          fum.semaforo === 'vencido'
            ? 'critica'
            : fum.semaforo === 'critico_15d'
            ? 'alta'
            : 'media',
        semaforo: fum.semaforo,
      });
    }
    if (
      fum.certificado.hallazgosPlagas === 'critico' ||
      fum.certificado.hallazgosPlagas === 'moderado'
    ) {
      alertas.push({
        clave: `fum_hallazgo_${fum.certificado.id}`,
        origen: 'fumigacion',
        referenciaId: fum.certificado.id,
        titulo: `Hallazgo de plagas (${NIVEL_HALLAZGO_PLAGAS_META[fum.certificado.hallazgosPlagas].label})`,
        mensaje:
          fum.certificado.recomendaciones ||
          `Revisar recomendaciones de ${fum.certificado.empresaFumigadora}.`,
        urgencia:
          fum.certificado.hallazgosPlagas === 'critico' ? 'critica' : 'alta',
        semaforo: fum.semaforo,
      });
    }
  }

  for (const item of params.carnetsEvaluados) {
    if (!item.carnet.activo || !item.carnet.requiereCarnet) continue;
    if (
      item.semaforo === 'vencido' ||
      item.semaforo === 'critico_15d' ||
      item.semaforo === 'proximo_30d'
    ) {
      alertas.push({
        clave: `carnet_${item.carnet.id}_${item.semaforo}`,
        origen: 'carnet',
        referenciaId: item.carnet.id,
        titulo: `${
          item.semaforo === 'vencido'
            ? 'Carnet de manipulación VENCIDO'
            : 'Carnet de manipulación por vencer'
        }: ${item.carnet.empleadoNombre}`,
        mensaje: `${item.carnet.cargo} · ${item.motivoSemaforo}.`,
        urgencia:
          item.semaforo === 'vencido'
            ? 'critica'
            : item.semaforo === 'critico_15d'
            ? 'alta'
            : 'media',
        semaforo: item.semaforo,
      });
    }
  }

  for (const emp of params.empleadosSinCarnet) {
    alertas.push({
      clave: `sin_carnet_${emp.id}`,
      origen: 'personal_sin_carnet',
      referenciaId: emp.id,
      titulo: `Colaborador sin carnet registrado: ${emp.nombre}`,
      mensaje: `Cargo: ${emp.cargo}. Registra su certificado de manipulación de alimentos y exámenes médicos.`,
      urgencia: 'alta',
      semaforo: 'sin_fecha',
    });
  }

  return alertas.sort(
    (a, b) =>
      SEMAFORO_CUMPLIMIENTO_META[b.semaforo].prioridad -
      SEMAFORO_CUMPLIMIENTO_META[a.semaforo].prioridad
  );
}

export function generarCsvCarpetaCumplimiento(params: {
  nombreNegocio: string;
  documentosEvaluados: DocumentoCumplimientoEvaluado[];
  fumigacionesEvaluadas: FumigacionEvaluada[];
  carnetsEvaluados: CarnetManipulacionEvaluado[];
  fechaHoyIso?: string;
}): string {
  const fechaHoy = params.fechaHoyIso || obtenerFechaIsoColombia();
  const headers = [
    'Negocio',
    'Fecha Corte',
    'Seccion',
    'Codigo',
    'Documento / Colaborador / Empresa',
    'Categoria / Servicio / Cargo',
    'Entidad / Capacitadora',
    'Radicado / Numero',
    'Fecha Emision / Ejecucion',
    'Fecha Vencimiento / Proxima',
    'Semaforo',
    'Dias Restantes',
    'Detalle / Observacion',
  ];

  const filas: string[][] = [];

  for (const item of params.documentosEvaluados) {
    const doc = item.documento;
    filas.push([
      params.nombreNegocio,
      fechaHoy,
      'Permisos y Licencias',
      doc.codigoDocumento,
      doc.nombre,
      CATEGORIA_DOCUMENTO_CUMPLIMIENTO_META[doc.categoria]?.label || doc.categoria,
      doc.entidadEmisora,
      doc.numeroRadicado || 'N/A',
      doc.fechaEmisionIso || 'N/A',
      doc.esPermanente ? 'Permanente' : doc.fechaVencimientoIso || 'Sin fecha',
      SEMAFORO_CUMPLIMIENTO_META[item.semaforo].shortLabel,
      item.diasParaVencer !== null ? String(item.diasParaVencer) : 'N/A',
      item.motivoSemaforo,
    ]);
  }

  for (const item of params.fumigacionesEvaluadas) {
    const cert = item.certificado;
    filas.push([
      params.nombreNegocio,
      fechaHoy,
      'Control de Plagas',
      cert.codigoCertificado,
      cert.empresaFumigadora,
      TIPO_SERVICIO_PLAGAS_META[cert.tipoServicio]?.label || cert.tipoServicio,
      cert.tecnicoAplicador,
      cert.numeroCertificado || 'N/A',
      cert.fechaEjecucionIso,
      cert.proximaFumigacionIso,
      SEMAFORO_CUMPLIMIENTO_META[item.semaforo].shortLabel,
      item.diasParaVencer !== null ? String(item.diasParaVencer) : 'N/A',
      `${NIVEL_HALLAZGO_PLAGAS_META[cert.hallazgosPlagas].label} · Costo ${formatCOP(cert.costoCOP)}`,
    ]);
  }

  for (const item of params.carnetsEvaluados) {
    const carnet = item.carnet;
    filas.push([
      params.nombreNegocio,
      fechaHoy,
      'Carnets Manipulacion',
      carnet.numeroCarnet || carnet.documentoIdentidad || 'N/A',
      carnet.empleadoNombre,
      carnet.cargo,
      carnet.entidadCapacitadora,
      carnet.documentoIdentidad || 'N/A',
      carnet.fechaCursoIso || 'N/A',
      carnet.fechaVencimientoCarnetIso,
      SEMAFORO_CUMPLIMIENTO_META[item.semaforo].shortLabel,
      item.diasParaVencer !== null ? String(item.diasParaVencer) : 'N/A',
      item.motivoSemaforo,
    ]);
  }

  const lines = [
    headers.map(escapeCsvSeguro).join(','),
    ...filas.map((row) => row.map(escapeCsvSeguro).join(',')),
  ];

  return `\uFEFF${lines.join('\r\n')}`;
}

export function descargarCsvCarpetaCumplimiento(params: {
  nombreNegocio: string;
  documentosEvaluados: DocumentoCumplimientoEvaluado[];
  fumigacionesEvaluadas: FumigacionEvaluada[];
  carnetsEvaluados: CarnetManipulacionEvaluado[];
  fechaHoyIso?: string;
}): void {
  const csv = generarCsvCarpetaCumplimiento(params);
  const fechaHoy = params.fechaHoyIso || obtenerFechaIsoColombia();
  const slugNegocio = (params.nombreNegocio || 'laparada')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `cumplimiento-legal-${slugNegocio}-${fechaHoy}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function generarResumenCumplimientoWhatsApp(params: {
  nombreNegocio: string;
  resumen: ResumenCumplimientoLegal;
  alertas: AlertaCumplimientoOperativa[];
}): string {
  const estadoTexto =
    params.resumen.estadoGlobal === 'apto_inspeccion'
      ? 'APTO PARA INSPECCIÓN'
      : params.resumen.estadoGlobal === 'atencion_requerida'
      ? 'ATENCIÓN PREVENTIVA'
      : 'RIESGO DE SANCIÓN';

  const lineas = [
    `📋 *CARPETA DE CUMPLIMIENTO LEGAL — ${params.nombreNegocio}*`,
    `📅 Fecha: ${params.resumen.fechaHoyIso}`,
    `🛡️ Estado Inspección: *${estadoTexto}* (${params.resumen.scoreInspeccionPct}%)`,
    '',
    `📄 Permisos: ${params.resumen.documentosVigentesCount}/${params.resumen.totalDocumentos} vigentes`,
    `🪳 Fumigación: ${SEMAFORO_CUMPLIMIENTO_META[params.resumen.semaforoFumigacion].shortLabel}`,
    `🪪 Carnets Manipulación: ${params.resumen.carnetsVigentesCount}/${params.resumen.totalCarnetsActivos} vigentes`,
    `⚠️ Alertas: ${params.resumen.totalVencidosGlobal} vencido(s) · ${params.resumen.totalCriticos15dGlobal} ≤15d · ${params.resumen.totalProximos30dGlobal} ≤30d`,
  ];

  if (params.alertas.length > 0) {
    lineas.push('', '*Prioridades inmediatas:*');
    for (const alerta of params.alertas.slice(0, 5)) {
      lineas.push(`• ${alerta.titulo}`);
    }
  }

  return encodeURIComponent(lineas.join('\n'));
}

export function generarMensajeWhatsAppRenovacionCarnet(params: {
  nombreNegocio: string;
  carnetEvaluado: CarnetManipulacionEvaluado;
}): string {
  const { carnet, motivoSemaforo } = params.carnetEvaluado;
  const texto = [
    `Hola *${carnet.empleadoNombre}*, te escribimos de *${params.nombreNegocio}* 🍽️`,
    `Tu carnet de manipulación de alimentos (${carnet.fechaVencimientoCarnetIso}) presenta la siguiente novedad:`,
    `📌 *${motivoSemaforo}*`,
    `Por favor programa tu renovación de curso y/o exámenes médicos para mantener el cumplimiento sanitario al día. ¡Gracias!`,
  ].join('\n');
  return encodeURIComponent(texto);
}

export function sugerirProximaFechaFumigacion(
  fechaEjecucionIso: string,
  frecuenciaDias = 90
): string {
  const dias = sanitizarFrecuenciaCumplimiento(frecuenciaDias, 90, 365);
  return sumarDiasAFechaIso(fechaEjecucionIso, dias);
}
