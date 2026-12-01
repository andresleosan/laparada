import type { Timestamp } from 'firebase/firestore';
import type { ItemVenta, MetodoPago } from './index';

/**
 * Modalidades de planes de almuerzos y comidas prepagadas offline
 */
export type ModalidadPlanTiquetera =
  | 'semanal'
  | 'quincenal'
  | 'mensual'
  | 'personalizado';

/**
 * Estado administrativo almacenado de la tiquetera en Firestore
 */
export type EstadoTiqueteraAlmacenado =
  | 'activa'
  | 'agotada'
  | 'pausada'
  | 'anulada';

/**
 * Estado operativo efectivo evaluado en tiempo real según saldo de comidas y vigencia
 */
export type EstadoEfectivoTiquetera =
  | 'activa'
  | 'por_renovar'
  | 'por_vencer'
  | 'agotada'
  | 'vencida'
  | 'pausada'
  | 'anulada';

/**
 * Canal donde se redimió la comida de la tiquetera
 */
export type CanalConsumoTiquetera =
  | 'pos'
  | 'mesas'
  | 'domicilios'
  | 'lista_cocina';

/**
 * Modalidad de entrega habitual para la Lista Diaria de Cocina
 */
export type ModalidadEntregaHabitual = 'salon' | 'para_llevar' | 'domicilio';

/**
 * Días de la semana para programación habitual de almuerzos
 */
export type DiaSemanaTiquetera =
  | 'lun'
  | 'mar'
  | 'mie'
  | 'jue'
  | 'vie'
  | 'sab'
  | 'dom';

/**
 * Tipos de movimiento en el libro contable inmutable `movimientos_tiqueteras`
 */
export type TipoMovimientoTiquetera =
  | 'emision'
  | 'redencion'
  | 'renovacion'
  | 'pausa'
  | 'reactivacion'
  | 'extension_vigencia'
  | 'anulacion';

/**
 * Plantilla preconfigurada de planes de almuerzos prepagados (10, 15, 20 o 30 comidas)
 */
export interface PlantillaPlanTiquetera {
  id: string;
  nombre: string;
  modalidad: ModalidadPlanTiquetera;
  cantidadComidas: number;
  precioCOP: number;
  vigenciaDias: number;
  descripcion: string;
  destacado?: boolean;
}

/**
 * Documento multi-tenant de Tiquetera Digital y Plan de Almuerzos Prepagados
 */
export interface TiqueteraDigital {
  id: string;
  negocioId: string;
  codigo: string;
  clienteId?: string;
  titularNombre: string;
  titularTelefono?: string;
  empresa?: string;
  nombrePlan: string;
  modalidad: ModalidadPlanTiquetera;
  creditosTotales: number;
  creditosDisponibles: number;
  creditosConsumidos: number;
  creditosTotalesHistorico: number;
  creditosConsumidosHistorico: number;
  precioPlanCOP: number;
  valorUnitarioComidaCOP: number;
  totalRecaudadoHistoricoCOP: number;
  cantidadRenovaciones: number;
  metodoPagoEmision: MetodoPago;
  referenciaTransferenciaEmision?: string;
  modalidadEntregaHabitual: ModalidadEntregaHabitual;
  direccionHabitual?: string;
  barrioHabitual?: string;
  horarioAlmuerzoHabitual?: string;
  preferenciasDieteticas?: string;
  incluyeEnListaDiariaCocina: boolean;
  diasHabituales?: DiaSemanaTiquetera[];
  estado: EstadoTiqueteraAlmacenado;
  motivoEstado?: string;
  fechaInicio: Timestamp | Date;
  fechaVencimiento: Timestamp | Date;
  ultimaRedencionEn?: Timestamp | Date;
  ultimaRedencionFechaIso?: string;
  ultimaRenovacionEn?: Timestamp | Date;
  recordatorioWhatsAppEn?: Timestamp | Date;
  notas?: string;
  creadoPor?: string;
  creadoEn: Timestamp | Date;
  actualizadoEn: Timestamp | Date;
}

/**
 * Registro inmutable en el libro contable `movimientos_tiqueteras`
 */
export interface MovimientoTiquetera {
  id: string;
  negocioId: string;
  tiqueteraId: string;
  tiqueteraCodigo: string;
  titularNombre: string;
  tipo: TipoMovimientoTiquetera;
  creditosCantidad: number;
  creditosPrevios: number;
  creditosResultantes: number;
  montoCOP: number;
  valorReferenciaCOP?: number;
  codigoComprobante: string;
  canal?: CanalConsumoTiquetera;
  metodoPago?: MetodoPago;
  referenciaTransferencia?: string;
  ventaId?: string;
  domicilioId?: string;
  cuentaMesaId?: string;
  mesaNombre?: string;
  items?: ItemVenta[];
  fechaIso: string;
  fecha: Timestamp | Date;
  notas?: string;
  responsableNombre?: string;
}

/**
 * Input para emitir una nueva tiquetera digital offline
 */
export interface EmitirTiqueteraInput {
  clienteId?: string;
  titularNombre: string;
  titularTelefono?: string;
  empresa?: string;
  nombrePlan: string;
  modalidad: ModalidadPlanTiquetera;
  cantidadComidas: number;
  precioPlanCOP: number;
  vigenciaDias: number;
  metodoPago: MetodoPago;
  referenciaTransferencia?: string;
  modalidadEntregaHabitual: ModalidadEntregaHabitual;
  direccionHabitual?: string;
  barrioHabitual?: string;
  horarioAlmuerzoHabitual?: string;
  preferenciasDieteticas?: string;
  incluyeEnListaDiariaCocina?: boolean;
  diasHabituales?: DiaSemanaTiquetera[];
  codigoPersonalizado?: string;
  notas?: string;
  responsableNombre?: string;
}

/**
 * Input para renovar o recargar un ciclo de comidas en una tiquetera
 */
export interface RenovarTiqueteraInput {
  tiqueteraId: string;
  nombrePlan: string;
  modalidad: ModalidadPlanTiquetera;
  cantidadComidas: number;
  precioPlanCOP: number;
  vigenciaDias: number;
  metodoPago: MetodoPago;
  referenciaTransferencia?: string;
  acumularCreditosRestantes?: boolean;
  notas?: string;
  responsableNombre?: string;
}

/**
 * Input para redimir comidas de la tiquetera en 1 toque
 */
export interface RedimirTiqueteraInput {
  tiqueteraId: string;
  creditosARedimir?: number;
  canal: CanalConsumoTiquetera;
  ventaId?: string;
  domicilioId?: string;
  cuentaMesaId?: string;
  mesaNombre?: string;
  items?: ItemVenta[];
  enviarComandaCocina?: boolean;
  notas?: string;
  responsableNombre?: string;
}

/**
 * Input para pausar, reactivar, extender vigencia o anular una tiquetera
 */
export interface CambiarEstadoTiqueteraInput {
  tiqueteraId: string;
  accion: 'pausar' | 'reactivar' | 'extender_vigencia' | 'anular';
  motivo?: string;
  diasExtension?: number;
  responsableNombre?: string;
}

/**
 * Evaluación en tiempo real del estado operativo y de renovación de una tiquetera
 */
export interface EvaluacionEstadoTiquetera {
  estadoEfectivo: EstadoEfectivoTiquetera;
  estaVencida: boolean;
  diasParaVencer: number;
  diasVencida: number;
  porcentajeConsumido: number;
  porcentajeDisponible: number;
  puedeRedimir: boolean;
  puedeRenovar: boolean;
  necesitaRecordatorioRenovacion: boolean;
  motivoInhabilitacion?: string;
}

/**
 * Resultado de validación previa antes de redimir comidas en POS, Mesas o Domicilios
 */
export interface EvaluacionRedencionTiquetera {
  valido: boolean;
  creditosARedimir: number;
  creditosRestantes: number;
  valorReferenciaCOP: number;
  requiereRenovacionPronto: boolean;
  motivoRechazo?: string;
}

/**
 * Fila combinada de tiquetera + evaluación en vivo + estado del día
 */
export interface FilaTiquetera {
  tiquetera: TiqueteraDigital;
  evaluacion: EvaluacionEstadoTiquetera;
  redimidaHoy: boolean;
  creditosRedimidosHoy: number;
}

/**
 * Entrada operativa de la Lista Diaria de Cocina para almuerzos prepagados
 */
export interface ItemListaDiariaCocina {
  tiquetera: TiqueteraDigital;
  evaluacion: EvaluacionEstadoTiquetera;
  servidoHoy: boolean;
  creditosRedimidosHoy: number;
  modalidadEntrega: ModalidadEntregaHabitual;
  horarioHabitual: string;
  preferencias?: string;
}

/**
 * Resumen consolidado de la Lista Diaria de Cocina
 */
export interface ResumenListaDiariaCocina {
  fechaIso: string;
  totalEsperadas: number;
  totalServidasHoy: number;
  totalPendientesHoy: number;
  enSalon: number;
  paraLlevar: number;
  aDomicilio: number;
  conPreferenciasEspeciales: number;
  porRenovar: number;
}

/**
 * KPIs consolidados del módulo `/tiqueteras`
 */
export interface MetricasTiqueteras {
  totalTiqueteras: number;
  tiqueterasActivas: number;
  tiqueterasPorRenovar: number;
  tiqueterasPorVencer: number;
  tiqueterasAgotadas: number;
  tiqueterasVencidas: number;
  tiqueterasPausadasOAnuladas: number;
  creditosCirculantes: number;
  valorDiferidoPendienteCOP: number;
  comidasRedimidasHoy: number;
  comidasRedimidasMes: number;
  recaudoMesCOP: number;
  recaudoMesEfectivoCOP: number;
  recaudoMesTransferenciaCOP: number;
  totalRecaudadoHistoricoCOP: number;
  tasaConsumoPorcentaje: number;
}

/**
 * Filtros de la vista principal de tiqueteras
 */
export interface FiltrosTiqueteras {
  busqueda: string;
  estado: EstadoEfectivoTiquetera | 'todos' | 'con_creditos' | 'requiere_atencion';
  modalidad: ModalidadPlanTiquetera | 'todos';
}
