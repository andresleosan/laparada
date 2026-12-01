import type { Timestamp } from 'firebase/firestore';
import type { PerfilDietetico } from './alergenos';
import type { EstacionCocina, EstacionFiltro } from './cocina';
import type { InsumoReceta } from './receta';

/**
 * Tipo de entidad del catálogo a la que pertenece una ficha técnica de cocina
 */
export type TipoEntidadFichaTecnica = 'producto' | 'combo' | 'sub_receta';

/**
 * Nivel de dificultad operativa en estación de cocina
 */
export type NivelDificultadCocina = 'basica' | 'intermedia' | 'avanzada';

/**
 * Paso individual dentro del Procedimiento Operativo Estándar (SOP)
 */
export interface PasoPreparacionSop {
  orden: number;
  titulo: string;
  instruccion: string;
  duracionMin?: number;
  temperaturaC?: number;
  puntoCriticoControl?: boolean;
  notaControl?: string;
}

/**
 * Estándar de emplatado, despacho y presentación del plato
 */
export interface EstandarEmplatado {
  vajillaEmpaqueSalon?: string;
  empaqueDomicilio?: string;
  guarnicionDecoracion?: string;
  temperaturaServicioC?: number;
  pesoPorcionGramos?: number;
  notasPresentacion?: string;
}

/**
 * Ficha técnica operativa y SOP persistida en Firestore (`/fichas_tecnicas_cocina`)
 */
export interface FichaTecnicaCocina {
  id: string;
  negocioId: string;
  tipoEntidad: TipoEntidadFichaTecnica;
  entidadId: string;
  entidadNombre: string;
  estacionCocina?: EstacionCocina;
  dificultad: NivelDificultadCocina;
  porcionesBase: number;
  unidadRendimiento: string;
  tiempoMiseEnPlaceMin: number;
  tiempoCoccionMin: number;
  temperaturaCoccionMinC?: number;
  temperaturaCoccionMaxC?: number;
  temperaturaConservacionC?: number;
  vidaUtilHoras?: number;
  equiposUtensilios: string[];
  pasos: PasoPreparacionSop[];
  emplatado: EstandarEmplatado;
  puntosClaveChef?: string;
  version: number;
  actualizadoPor?: string;
  creadoEn?: Timestamp;
  actualizadoEn?: Timestamp;
}

/**
 * Payload de entrada para crear o actualizar una ficha técnica SOP
 */
export type GuardarFichaTecnicaInput = Omit<
  FichaTecnicaCocina,
  'id' | 'negocioId' | 'version' | 'creadoEn' | 'actualizadoEn'
>;

/**
 * Línea de ingrediente o empaque calculada según el factor de escala (1x–20x)
 */
export interface IngredienteEscalado {
  insumoId: string;
  nombre: string;
  cantidadBase: number;
  cantidadEscalada: number;
  unidad: string;
  esEmpaque?: boolean;
  esSubReceta?: boolean;
  stockActual?: number;
  alcanzaStock: boolean;
  costoUnitarioCOP: number;
  subtotalCostoEscaladoCOP: number;
}

/**
 * Resultado consolidado del escalado de porciones de una ficha técnica
 */
export interface ResultadoEscaladoFicha {
  factor: number;
  rendimientoTotal: number;
  unidadRendimiento: string;
  ingredientes: IngredienteEscalado[];
  empaques: IngredienteEscalado[];
  costoTotalIngredientesCOP: number;
  costoTotalEmpaquesCOP: number;
  costoTotalEscaladoCOP: number;
  insumosFaltantesCount: number;
}

/**
 * Proyección unificada de producto, combo o sub-receta dentro del recetario digital
 */
export interface ItemCatalogoRecetario {
  clave: string;
  tipoEntidad: TipoEntidadFichaTecnica;
  entidadId: string;
  nombre: string;
  categoria: string;
  descripcion: string;
  imagenUrl?: string;
  disponible: boolean;
  estacionCocina: EstacionCocina;
  tiempoObjetivoMin: number;
  ingredientesBase: InsumoReceta[];
  empaquesBase: InsumoReceta[];
  componentesCombo?: Array<{
    productoId: string;
    nombre: string;
    cantidad: number;
  }>;
  perfilDietetico: PerfilDietetico;
  precioVentaCOP?: number;
  costoUnitarioCOP: number;
  fichaTecnica: FichaTecnicaCocina | null;
  tieneSopCompleto: boolean;
  cantidadPasos: number;
  tienePcc: boolean;
  rendimientoDefault: number;
  unidadRendimientoDefault: string;
}

/**
 * Métricas ejecutivas de cobertura del recetario y cumplimiento SOP
 */
export interface ResumenRecetario {
  totalItemsCatalogo: number;
  totalConFichaTecnica: number;
  totalSinFichaTecnica: number;
  coberturaSopPct: number;
  totalProductosConSop: number;
  totalCombosConSop: number;
  totalSubRecetasConSop: number;
  totalConPuntosCriticosPcc: number;
  totalSinAlergenosDeclarados: number;
}

/**
 * Estado de filtros activos en `/recetario`
 */
export interface FiltrosRecetario {
  busqueda: string;
  tipoEntidad: 'todos' | TipoEntidadFichaTecnica;
  estacion: EstacionFiltro;
  estadoSop: 'todos' | 'con_sop' | 'sin_sop';
  categoria: string;
}
