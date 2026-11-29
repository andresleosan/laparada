import type {
  CategoriaSubReceta,
  Combo,
  ComparativaInsumoProveedores,
  DiaSemanaIndex,
  EstacionCocina,
  Insumo,
  MovimientoKardex,
  Producto,
  Proveedor,
  Venta,
} from './index';

export type HorizontePronosticoDias = 1 | 3 | 7;

export type NivelConfianzaPronostico = 'alta' | 'media' | 'baja' | 'sin_datos';

export type DireccionTendenciaDemanda = 'creciente' | 'estable' | 'decreciente';

export type EstadoCoberturaInsumo = 'critico' | 'insuficiente' | 'ajustado' | 'cubierto';

export type OrigenSugerenciaCompra = 'demanda_proyectada' | 'quiebre_minimo' | 'ambos';

export type FuentePrecioPronostico = 'mejor_comparador' | 'catalogo' | 'kardex' | 'sin_costo';

export interface FranjaPicoPronostico {
  hora: number;
  horaLabel: string;
  ordenesProyectadas: number;
  participacionPct: number;
}

export interface ProductoPronosticoDia {
  referenciaId: string;
  tipo: 'producto' | 'combo';
  nombre: string;
  categoria: string;
  estacionCocina: EstacionCocina;
  unidadesBase: number;
  unidadesConMargen: number;
  ingresosProyectadosCOP: number;
}

export interface PronosticoDiaSemana {
  fechaIso: string;
  diaIndex: DiaSemanaIndex;
  diaLabel: string;
  diaCorto: string;
  esHoy: boolean;
  esFinDeSemana: boolean;
  ordenesProyectadas: number;
  unidadesProyectadas: number;
  ingresosProyectadosCOP: number;
  franjasPico: FranjaPicoPronostico[];
  topProductos: ProductoPronosticoDia[];
}

export interface PlanProduccionProductoItem {
  referenciaId: string;
  tipo: 'producto' | 'combo';
  nombre: string;
  categoria: string;
  estacionCocina: EstacionCocina;
  promedioDiarioHistorico: number;
  unidadesProyectadasBase: number;
  unidadesConMargen: number;
  ingresosProyectadosCOP: number;
  participacionPct: number;
  porcionesPreparablesStock?: number;
  alcanzaStockActual: boolean;
  tieneRecetaConfigurada: boolean;
}

export interface PlanProduccionSubRecetaItem {
  subRecetaId: string;
  nombre: string;
  unidad: string;
  categoriaSubReceta?: CategoriaSubReceta;
  demandaProyectada: number;
  stockActual: number;
  stockMinimo: number;
  deficitCantidad: number;
  rendimientoLote: number;
  lotesSugeridosProducir: number;
  cantidadAProducir: number;
  requiereProduccion: boolean;
  tiempoEstimadoMin: number;
}

export interface ListaMercadoInsumo {
  insumoId: string;
  insumoNombre: string;
  unidad: string;
  esEmpaque: boolean;
  demandaBase: number;
  demandaConMargen: number;
  consumoDiarioPromedio: number;
  stockActual: number;
  stockMinimo: number;
  stockObjetivo: number;
  deficitDemanda: number;
  cantidadSugeridaComprar: number;
  coberturaDias: number | null;
  estadoCobertura: EstadoCoberturaInsumo;
  origenSugerencia: OrigenSugerenciaCompra;
  proveedorSugeridoId?: string;
  proveedorSugeridoNombre: string;
  proveedorSugeridoTelefono?: string;
  esMejorProveedorComparado: boolean;
  costoUnitarioEstimadoCOP: number;
  subtotalEstimadoCOP: number;
  ahorroEstimadoMejorProveedorCOP: number;
  fuentePrecio: FuentePrecioPronostico;
  usadoEnSubRecetas: boolean;
}

export interface GrupoOrdenCompraPronostico {
  proveedorKey: string;
  proveedorId: string;
  proveedorNombre: string;
  proveedorTelefono?: string;
  esProveedorCatalogo: boolean;
  incluyeMejorPrecioComparado: boolean;
  items: ListaMercadoInsumo[];
  totalEstimadoCOP: number;
  ahorroPotencialTotalCOP: number;
  insumosCriticosCount: number;
}

export interface ResumenPronosticoDemanda {
  horizonteDias: HorizontePronosticoDias;
  margenSeguridadPct: number;
  incluirEmpaques: boolean;
  totalVentasHistoricas: number;
  diasHistoricosConVentas: number;
  nivelConfianza: NivelConfianzaPronostico;
  direccionTendencia: DireccionTendenciaDemanda;
  tendenciaPct: number;
  factorTendencia: number;
  proporcionParaLlevarDomicilio: number;
  ordenesProyectadasHorizonte: number;
  unidadesProyectadasHorizonte: number;
  ingresosProyectadosHorizonteCOP: number;
  diaPicoProyectado: PronosticoDiaSemana | null;
  insumosEvaluadosCount: number;
  insumosConDeficitCount: number;
  insumosCriticosCount: number;
  subRecetasARealizarCount: number;
  presupuestoCompraTotalCOP: number;
  ahorroEstimadoMejorProveedorCOP: number;
}

export interface ResultadoPronosticoDemanda {
  generadoEnIso: string;
  resumen: ResumenPronosticoDemanda;
  pronosticoSemanal: PronosticoDiaSemana[];
  planProduccionProductos: PlanProduccionProductoItem[];
  planProduccionSubRecetas: PlanProduccionSubRecetaItem[];
  listaMercado: ListaMercadoInsumo[];
  gruposCompraPorProveedor: GrupoOrdenCompraPronostico[];
}

export interface ParametrosPronosticoDemanda {
  ventas: Venta[];
  productos: Producto[];
  combos: Combo[];
  insumos: Insumo[];
  proveedores?: Proveedor[];
  comparativasPrecios?: Record<string, ComparativaInsumoProveedores>;
  movimientosKardex?: MovimientoKardex[];
  horizonteDias?: HorizontePronosticoDias;
  margenSeguridadPct?: number;
  incluirEmpaques?: boolean;
  fechaReferencia?: Date;
  ventanaHistoricaDias?: number;
}
