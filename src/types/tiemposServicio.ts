import type { EstacionCocina, EstadoDomicilio, OrigenVenta } from './index';

/**
 * Índice de día operativo semanal: 0 = Lunes ... 6 = Domingo.
 */
export type DiaSemanaIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type MetricaMapaCalor = 'ordenes' | 'ingresos' | 'tiempo_cocina';

export type EstadoSaludSla = 'optimo' | 'atencion' | 'critico' | 'sin_datos';

export type EstadoEstacionRendimiento =
  | 'optimo'
  | 'atencion'
  | 'cuello_botella'
  | 'sin_datos';

export type SeveridadCuelloBotella = 'critica' | 'alta' | 'media';

export type TipoCuelloBotella =
  | 'estacion'
  | 'producto'
  | 'franja_pico'
  | 'despacho'
  | 'cola';

export type NivelRefuerzoTurno = 'pico_critico' | 'pico_alto' | 'moderado';

/**
 * Tiempos medidos por comanda KDS / domicilio (en minutos).
 */
export interface TiemposComandaMedidos {
  comandaId: string;
  origen: OrigenVenta;
  estado: EstadoDomicilio;
  tiempoObjetivoMin: number;
  tiempoEsperaColaMin: number | null;
  tiempoCocinaMin: number | null;
  tiempoDespachoMin: number | null;
  tiempoCicloTotalMin: number | null;
  cumpleSlaCocina: boolean | null;
  cumpleSlaEntrega: boolean | null;
  estacionPrincipal: EstacionCocina;
  tieneMarcasKdsExactas: boolean;
}

/**
 * Celda individual del Mapa de Calor (Día de la semana × Hora del día).
 */
export interface CeldaMapaCalor {
  diaIndex: DiaSemanaIndex;
  diaLabel: string;
  diaCorto: string;
  hora: number;
  horaLabel: string;
  ordenes: number;
  ingresosCOP: number;
  unidades: number;
  comandasKds: number;
  tiempoCocinaPromedioMin: number | null;
  intensidadOrdenes: number;
  intensidadIngresos: number;
  intensidadTiempo: number;
  estacionDominante: EstacionCocina | null;
}

/**
 * Rendimiento operativo consolidado por estación de cocina KDS.
 */
export interface RendimientoEstacionKds {
  estacion: EstacionCocina;
  label: string;
  shortLabel: string;
  emoji: string;
  comandasCount: number;
  unidadesTotal: number;
  tiempoPromedioMin: number | null;
  tiempoP90Min: number | null;
  tiempoObjetivoPromedioMin: number;
  desviacionMin: number | null;
  tasaCumplimientoSlaPct: number | null;
  comandasEnSla: number;
  comandasExcedidas: number;
  estado: EstadoEstacionRendimiento;
}

/**
 * Rendimiento por producto o combo en comandas KDS.
 */
export interface RendimientoProductoKds {
  referenciaKey: string;
  nombre: string;
  estacion: EstacionCocina;
  unidadesTotal: number;
  comandasCount: number;
  tiempoObjetivoMin: number;
  tiempoPromedioMin: number | null;
  desviacionMin: number | null;
  tasaCumplimientoSlaPct: number | null;
  esCuelloBotella: boolean;
}

/**
 * Cuello de botella operativo detectado con métricas y acción sugerida.
 */
export interface CuelloBotellaOperativo {
  id: string;
  tipo: TipoCuelloBotella;
  severidad: SeveridadCuelloBotella;
  titulo: string;
  descripcion: string;
  metricaClave: string;
  accionSugerida: string;
  estacion?: EstacionCocina;
}

/**
 * Recomendación accionable de refuerzo de turno basada en franjas pico.
 */
export interface RecomendacionRefuerzoTurno {
  id: string;
  diaIndex: DiaSemanaIndex;
  diaLabel: string;
  horaInicio: number;
  horaFin: number;
  franjaLabel: string;
  nivel: NivelRefuerzoTurno;
  ordenesPromedioHora: number;
  ordenesPicoFranja: number;
  factorSobrePromedio: number;
  ingresosFranjaCOP: number;
  tiempoCocinaPromedioMin: number | null;
  estacionCritica: EstacionCocina | null;
  rolSugerido: string;
  motivo: string;
}

/**
 * Resumen compacto del rendimiento en vivo para la pantalla KDS de Cocina.
 */
export interface ResumenRendimientoTurnoKds {
  comandasCompletadasHoy: number;
  comandasActivas: number;
  activasSobreObjetivo: number;
  tiempoPromedioCocinaMin: number | null;
  tasaSlaCocinaPct: number | null;
  estadoSla: EstadoSaludSla;
  estacionCuelloBotella: RendimientoEstacionKds | null;
  rendimientoEstaciones: RendimientoEstacionKds[];
  cuellosBotella: CuelloBotellaOperativo[];
}

/**
 * Analítica consolidada de tiempos de servicio, mapa de calor y desempeño KDS/despacho.
 */
export interface AnaliticaTiemposServicio {
  etiquetaPeriodo: string;
  totalVentasAnalizadas: number;
  totalComandasAnalizadas: number;
  comandasConTiempoCocina: number;
  comandasConTiempoTotal: number;
  comandasConMarcasExactas: number;
  tiempoEsperaColaPromedioMin: number | null;
  tiempoCocinaPromedioMin: number | null;
  tiempoCocinaP90Min: number | null;
  tiempoObjetivoPromedioMin: number;
  tiempoDespachoPromedioMin: number | null;
  tiempoCicloTotalPromedioMin: number | null;
  tasaCumplimientoSlaCocinaPct: number | null;
  tasaCumplimientoSlaEntregaPct: number | null;
  comandasEnSla: number;
  comandasExcedidas: number;
  estadoSaludSla: EstadoSaludSla;
  horasVisibles: number[];
  mapaCalor: CeldaMapaCalor[];
  horaPicoPrincipal: CeldaMapaCalor | null;
  diaMasFuerte: {
    diaIndex: DiaSemanaIndex;
    diaLabel: string;
    ordenes: number;
    ingresosCOP: number;
  } | null;
  rendimientoEstaciones: RendimientoEstacionKds[];
  rendimientoProductos: RendimientoProductoKds[];
  cuellosBotella: CuelloBotellaOperativo[];
  recomendacionesRefuerzo: RecomendacionRefuerzoTurno[];
  distribucionPorCanal: Array<{
    canal: string;
    comandas: number;
    tiempoPromedioMin: number | null;
    tasaSlaPct: number | null;
  }>;
}
