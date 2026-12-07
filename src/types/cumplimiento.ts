import type { Timestamp } from 'firebase/firestore';
import type { MetodoPagoGasto, OrigenFondoGasto } from './gasto';

export type EstadoSemaforoCumplimiento =
  | 'vencido'
  | 'critico_15d'
  | 'proximo_30d'
  | 'vigente'
  | 'sin_fecha';

export type EstadoGlobalCumplimiento =
  | 'apto_inspeccion'
  | 'atencion_requerida'
  | 'riesgo_sancion';

export type CategoriaDocumentoCumplimiento =
  | 'sanitario_invima'
  | 'municipal_comercial'
  | 'seguridad_bomberos'
  | 'derechos_autor'
  | 'tributario_legal'
  | 'ambiental_residuos'
  | 'otro';

export type EstadoTramiteCumplimiento =
  | 'vigente'
  | 'en_renovacion'
  | 'pendiente_tramite'
  | 'no_aplica';

export type TipoServicioPlagas =
  | 'desinsectacion'
  | 'desratizacion'
  | 'desinfeccion'
  | 'integral';

export type NivelHallazgoPlagas =
  | 'sin_evidencia'
  | 'leve'
  | 'moderado'
  | 'critico';

export interface DocumentoCumplimientoLegal {
  id: string;
  negocioId: string;
  codigoDocumento: string;
  nombre: string;
  categoria: CategoriaDocumentoCumplimiento;
  entidadEmisora: string;
  numeroRadicado?: string;
  fechaEmisionIso?: string;
  fechaVencimientoIso?: string;
  esPermanente: boolean;
  periodicidadDias?: number;
  obligatorioInspeccion: boolean;
  estadoTramite: EstadoTramiteCumplimiento;
  responsableNombre?: string;
  costoRenovacionCOP?: number;
  enlaceSoporte?: string;
  ubicacionFisica?: string;
  notas?: string;
  activo: boolean;
  creadoPor?: string;
  creadoEn: Timestamp | Date;
  actualizadoEn: Timestamp | Date;
}

export interface CertificadoFumigacion {
  id: string;
  negocioId: string;
  codigoCertificado: string;
  empresaFumigadora: string;
  nitEmpresa?: string;
  conceptoSanitarioEmpresa?: string;
  tecnicoAplicador: string;
  telefonoEmpresa?: string;
  tipoServicio: TipoServicioPlagas;
  fechaEjecucionIso: string;
  proximaFumigacionIso: string;
  frecuenciaDias: number;
  areasTratadas: string[];
  productosQuimicos?: string;
  numeroCertificado?: string;
  hallazgosPlagas: NivelHallazgoPlagas;
  recomendaciones?: string;
  costoCOP: number;
  conciliadoConGasto: boolean;
  gastoId?: string;
  origenFondoGasto?: OrigenFondoGasto;
  metodoPagoGasto?: MetodoPagoGasto;
  responsableNombre: string;
  notas?: string;
  creadoEn: Timestamp | Date;
  actualizadoEn: Timestamp | Date;
}

export interface CarnetManipulacionPersonal {
  id: string;
  negocioId: string;
  empleadoId?: string;
  empleadoNombre: string;
  documentoIdentidad?: string;
  cargo: string;
  telefono?: string;
  numeroCarnet?: string;
  entidadCapacitadora: string;
  fechaCursoIso?: string;
  fechaVencimientoCarnetIso: string;
  examenesMedicosVigentes: boolean;
  fechaExamenMedicoIso?: string;
  fechaVencimientoExamenIso?: string;
  aptoManipulacion: boolean;
  requiereCarnet: boolean;
  activo: boolean;
  notas?: string;
  creadoPor?: string;
  creadoEn: Timestamp | Date;
  actualizadoEn: Timestamp | Date;
}

export interface CrearDocumentoCumplimientoInput {
  negocioId: string;
  codigoDocumento?: string;
  nombre: string;
  categoria: CategoriaDocumentoCumplimiento;
  entidadEmisora: string;
  numeroRadicado?: string;
  fechaEmisionIso?: string;
  fechaVencimientoIso?: string;
  esPermanente?: boolean;
  periodicidadDias?: number;
  obligatorioInspeccion?: boolean;
  estadoTramite?: EstadoTramiteCumplimiento;
  responsableNombre?: string;
  costoRenovacionCOP?: number;
  enlaceSoporte?: string;
  ubicacionFisica?: string;
  notas?: string;
  creadoPor?: string;
}

export interface ActualizarDocumentoCumplimientoInput {
  codigoDocumento?: string;
  nombre?: string;
  categoria?: CategoriaDocumentoCumplimiento;
  entidadEmisora?: string;
  numeroRadicado?: string;
  fechaEmisionIso?: string;
  fechaVencimientoIso?: string;
  esPermanente?: boolean;
  periodicidadDias?: number;
  obligatorioInspeccion?: boolean;
  estadoTramite?: EstadoTramiteCumplimiento;
  responsableNombre?: string;
  costoRenovacionCOP?: number;
  enlaceSoporte?: string;
  ubicacionFisica?: string;
  notas?: string;
  activo?: boolean;
}

export interface RenovarDocumentoCumplimientoInput {
  fechaEmisionIso: string;
  fechaVencimientoIso?: string;
  esPermanente?: boolean;
  numeroRadicado?: string;
  costoRenovacionCOP?: number;
  conciliarEnGastos?: boolean;
  origenFondoGasto?: OrigenFondoGasto;
  metodoPagoGasto?: MetodoPagoGasto;
  enlaceSoporte?: string;
  responsableNombre: string;
  notas?: string;
}

export interface RegistrarFumigacionInput {
  negocioId: string;
  codigoCertificado?: string;
  empresaFumigadora: string;
  nitEmpresa?: string;
  conceptoSanitarioEmpresa?: string;
  tecnicoAplicador: string;
  telefonoEmpresa?: string;
  tipoServicio: TipoServicioPlagas;
  fechaEjecucionIso: string;
  proximaFumigacionIso?: string;
  frecuenciaDias?: number;
  areasTratadas: string[];
  productosQuimicos?: string;
  numeroCertificado?: string;
  hallazgosPlagas: NivelHallazgoPlagas;
  recomendaciones?: string;
  costoCOP: number;
  conciliarEnGastos?: boolean;
  origenFondoGasto?: OrigenFondoGasto;
  metodoPagoGasto?: MetodoPagoGasto;
  responsableNombre: string;
  notas?: string;
}

export interface ActualizarFumigacionInput {
  empresaFumigadora?: string;
  nitEmpresa?: string;
  conceptoSanitarioEmpresa?: string;
  tecnicoAplicador?: string;
  telefonoEmpresa?: string;
  tipoServicio?: TipoServicioPlagas;
  fechaEjecucionIso?: string;
  proximaFumigacionIso?: string;
  frecuenciaDias?: number;
  areasTratadas?: string[];
  productosQuimicos?: string;
  numeroCertificado?: string;
  hallazgosPlagas?: NivelHallazgoPlagas;
  recomendaciones?: string;
  costoCOP?: number;
  notas?: string;
}

export interface CrearCarnetManipulacionInput {
  negocioId: string;
  empleadoId?: string;
  empleadoNombre: string;
  documentoIdentidad?: string;
  cargo: string;
  telefono?: string;
  numeroCarnet?: string;
  entidadCapacitadora: string;
  fechaCursoIso?: string;
  fechaVencimientoCarnetIso: string;
  examenesMedicosVigentes?: boolean;
  fechaExamenMedicoIso?: string;
  fechaVencimientoExamenIso?: string;
  aptoManipulacion?: boolean;
  requiereCarnet?: boolean;
  notas?: string;
  creadoPor?: string;
}

export interface ActualizarCarnetManipulacionInput {
  empleadoId?: string;
  empleadoNombre?: string;
  documentoIdentidad?: string;
  cargo?: string;
  telefono?: string;
  numeroCarnet?: string;
  entidadCapacitadora?: string;
  fechaCursoIso?: string;
  fechaVencimientoCarnetIso?: string;
  examenesMedicosVigentes?: boolean;
  fechaExamenMedicoIso?: string;
  fechaVencimientoExamenIso?: string;
  aptoManipulacion?: boolean;
  requiereCarnet?: boolean;
  activo?: boolean;
  notas?: string;
}

export interface RenovarCarnetManipulacionInput {
  numeroCarnet?: string;
  entidadCapacitadora?: string;
  fechaCursoIso: string;
  fechaVencimientoCarnetIso: string;
  examenesMedicosVigentes?: boolean;
  fechaExamenMedicoIso?: string;
  fechaVencimientoExamenIso?: string;
  aptoManipulacion?: boolean;
  responsableNombre: string;
  notas?: string;
}

export interface DocumentoCumplimientoEvaluado {
  documento: DocumentoCumplimientoLegal;
  semaforo: EstadoSemaforoCumplimiento;
  diasParaVencer: number | null;
  motivoSemaforo: string;
}

export interface FumigacionEvaluada {
  certificado: CertificadoFumigacion;
  semaforo: EstadoSemaforoCumplimiento;
  diasParaVencer: number | null;
  motivoSemaforo: string;
}

export interface CarnetManipulacionEvaluado {
  carnet: CarnetManipulacionPersonal;
  semaforo: EstadoSemaforoCumplimiento;
  semaforoCarnet: EstadoSemaforoCumplimiento;
  semaforoExamen: EstadoSemaforoCumplimiento;
  fechaVencimientoCriticaIso: string | null;
  diasParaVencer: number | null;
  motivoSemaforo: string;
}

export interface ResumenCumplimientoLegal {
  fechaHoyIso: string;
  totalDocumentos: number;
  documentosObligatoriosCount: number;
  documentosVigentesCount: number;
  documentosProximos30dCount: number;
  documentosCriticos15dCount: number;
  documentosVencidosCount: number;
  documentosSinFechaCount: number;
  totalFumigaciones: number;
  semaforoFumigacion: EstadoSemaforoCumplimiento;
  diasProximaFumigacion: number | null;
  gastoFumigacionAnioCOP: number;
  hallazgosPlagasActivosCount: number;
  totalCarnetsActivos: number;
  carnetsVigentesCount: number;
  carnetsProximos30dCount: number;
  carnetsCriticos15dCount: number;
  carnetsVencidosCount: number;
  carnetsNoAptosCount: number;
  empleadosSinCarnetCount: number;
  totalVencidosGlobal: number;
  totalCriticos15dGlobal: number;
  totalProximos30dGlobal: number;
  scoreInspeccionPct: number;
  estadoGlobal: EstadoGlobalCumplimiento;
}

export interface FiltrosCumplimientoLegal {
  busqueda: string;
  categoria: CategoriaDocumentoCumplimiento | 'todas';
  semaforo: EstadoSemaforoCumplimiento | 'todos';
  soloObligatorios: boolean;
}

export interface AlertaCumplimientoOperativa {
  clave: string;
  origen: 'documento' | 'fumigacion' | 'carnet' | 'personal_sin_carnet';
  referenciaId: string;
  titulo: string;
  mensaje: string;
  urgencia: 'critica' | 'alta' | 'media';
  semaforo: EstadoSemaforoCumplimiento;
}
