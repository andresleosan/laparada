import type {
  Combo,
  EstacionCocina,
  FichaTecnicaCocina,
  FiltrosRecetario,
  GuardarFichaTecnicaInput,
  IngredienteEscalado,
  Insumo,
  InsumoReceta,
  ItemCatalogoRecetario,
  ItemVenta,
  MovimientoKardex,
  NivelDificultadCocina,
  PasoPreparacionSop,
  Producto,
  ResultadoEscaladoFicha,
  ResumenRecetario,
  TipoEntidadFichaTecnica,
} from '@/types';
import {
  construirLookupPerfilDietetico,
  formatearAlergenos,
  PERFIL_DIETETICO_VACIO,
} from './alergenosUtils';
import {
  ESTACIONES_COCINA_META,
  inferirEstacionPorCategoriaONombre,
} from './estacionesCocinaUtils';
import { formatCOP } from './formatCOP';
import {
  calcularCostoReceta,
  construirMapaCostosInsumos,
} from './ingenieriaMenuUtils';
import {
  CATEGORIAS_SUB_RECETA_MAP,
  esInsumoSubReceta,
  filtrarSubRecetas,
} from './produccionCocinaUtils';
import { buildInsumosMap } from './recetasEscandallo';

export const ESCALAS_PORCION_RAPIDAS = [1, 2, 4, 5, 10, 15, 20] as const;
export const MIN_ESCALA_PORCIONES = 1;
export const MAX_ESCALA_PORCIONES = 20;

export const DIFICULTAD_COCINA_META: Record<
  NivelDificultadCocina,
  {
    id: NivelDificultadCocina;
    label: string;
    badgeClass: string;
  }
> = {
  basica: {
    id: 'basica',
    label: 'Básica',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  intermedia: {
    id: 'intermedia',
    label: 'Intermedia',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  avanzada: {
    id: 'avanzada',
    label: 'Avanzada',
    badgeClass: 'border-red-500/40 bg-red-500/15 text-red-300',
  },
};

export const EQUIPOS_COCINA_SUGERIDOS: readonly string[] = [
  'Freidora',
  'Plancha / Parrilla',
  'Horno',
  'Licuadora',
  'Termómetro digital',
  'Gramera / Báscula',
  'Pinzas',
  'Espátula',
  'Cuchillo chef',
  'Tabla de corte',
  'Bowl acero',
  'Sartén',
];

export const FILTROS_RECETARIO_DEFAULT: FiltrosRecetario = {
  busqueda: '',
  tipoEntidad: 'todos',
  estacion: 'todas',
  estadoSop: 'todos',
  categoria: 'todas',
};

function safeNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizarTexto(texto?: string): string {
  return (texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function limpiarSegmentoId(segmento: string): string {
  return segmento
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '_')
    .slice(0, 80);
}

/**
 * Construye un ID determinístico y seguro para documentos de `/fichas_tecnicas_cocina`.
 */
export function construirIdFichaTecnica(
  negocioId: string,
  tipoEntidad: TipoEntidadFichaTecnica,
  entidadId: string
): string {
  const tenantClean = limpiarSegmentoId(negocioId) || 'tenant';
  const entityClean = limpiarSegmentoId(entidadId) || 'item';
  return `${tenantClean}__${tipoEntidad}__${entityClean}`.slice(0, 180);
}

/**
 * Acota el multiplicador de porciones al rango operativo [1, 20].
 */
export function sanitizarFactorEscala(factor: unknown): number {
  const num = Math.round(safeNumber(factor, MIN_ESCALA_PORCIONES));
  return Math.min(MAX_ESCALA_PORCIONES, Math.max(MIN_ESCALA_PORCIONES, num));
}

/**
 * Escala una cantidad base por el factor de porciones conservando precisión decimal limpia.
 */
export function escalarCantidadIngrediente(
  cantidadBase: number,
  factor: number
): number {
  const base = safeNumber(cantidadBase, 0);
  if (base <= 0) return 0;
  const f = sanitizarFactorEscala(factor);
  return Number((base * f).toFixed(4));
}

function formatearNumeroDecimal(valor: number): string {
  if (!Number.isFinite(valor) || valor <= 0) return '0';
  if (Math.abs(valor - Math.round(valor)) < 0.0005) {
    return String(Math.round(valor));
  }
  return Number(valor.toFixed(3)).toString();
}

/**
 * Formatea una cantidad escalada y añade equivalencia en gramos o mililitros cuando aporta claridad en cocina.
 */
export function formatearCantidadEscalada(cantidad: number, unidad: string): string {
  const unidadLimpia = (unidad || 'unid').trim();
  const unidadNorm = normalizarTexto(unidadLimpia);
  const cantStr = formatearNumeroDecimal(cantidad);

  if ((unidadNorm === 'kg' || unidadNorm === 'kilogramo' || unidadNorm === 'kilogramos') && cantidad > 0 && cantidad < 1) {
    const gramos = Math.round(cantidad * 1000);
    return `${cantStr} ${unidadLimpia} (${gramos} g)`;
  }

  if (
    (unidadNorm === 'l' || unidadNorm === 'lt' || unidadNorm === 'litro' || unidadNorm === 'litros') &&
    cantidad > 0 &&
    cantidad < 1
  ) {
    const ml = Math.round(cantidad * 1000);
    return `${cantStr} ${unidadLimpia} (${ml} mL)`;
  }

  return `${cantStr} ${unidadLimpia}`;
}

/**
 * Calcula los ingredientes, empaques, verificación de stock en bodega y costo total escalado (1x–20x).
 */
export function escalarIngredientesFicha(params: {
  item: Pick<
    ItemCatalogoRecetario,
    | 'ingredientesBase'
    | 'empaquesBase'
    | 'fichaTecnica'
    | 'rendimientoDefault'
    | 'unidadRendimientoDefault'
  >;
  factor: number;
  insumos: Insumo[];
  movimientosKardex?: MovimientoKardex[];
}): ResultadoEscaladoFicha {
  const factor = sanitizarFactorEscala(params.factor);
  const insumosMap = buildInsumosMap(params.insumos);
  const costosMap = construirMapaCostosInsumos(
    params.insumos,
    params.movimientosKardex ?? []
  );

  const porcionesBase =
    params.item.fichaTecnica?.porcionesBase && params.item.fichaTecnica.porcionesBase > 0
      ? params.item.fichaTecnica.porcionesBase
      : params.item.rendimientoDefault > 0
        ? params.item.rendimientoDefault
        : 1;
  const unidadRendimiento =
    params.item.fichaTecnica?.unidadRendimiento ||
    params.item.unidadRendimientoDefault ||
    'porciones';

  const mapearLineas = (
    lista: InsumoReceta[],
    esEmpaque: boolean
  ): { lineas: IngredienteEscalado[]; costoTotalExacto: number; faltantes: number } => {
    const lineas: IngredienteEscalado[] = [];
    let costoTotalExacto = 0;
    let faltantes = 0;

    for (const ing of lista) {
      const cantidadBase = safeNumber(ing.cantidad, 0);
      if (!ing.insumoId || cantidadBase <= 0) continue;

      const insumo = insumosMap.get(ing.insumoId);
      const cantidadEscalada = escalarCantidadIngrediente(cantidadBase, factor);
      const stockActual = insumo ? safeNumber(insumo.stockActual, 0) : undefined;
      const alcanzaStock = stockActual === undefined ? true : stockActual + 0.0001 >= cantidadEscalada;
      if (!alcanzaStock) {
        faltantes += 1;
      }

      const costoUnitarioCOP = costosMap.get(ing.insumoId)?.costoUnitario ?? 0;
      const subtotalExacto = cantidadEscalada * costoUnitarioCOP;
      costoTotalExacto += subtotalExacto;

      lineas.push({
        insumoId: ing.insumoId,
        nombre: insumo?.nombre || ing.nombreSnapshot || 'Insumo',
        cantidadBase,
        cantidadEscalada,
        unidad: insumo?.unidad || ing.unidadSnapshot || 'unid',
        esEmpaque,
        esSubReceta: insumo ? esInsumoSubReceta(insumo) : false,
        stockActual,
        alcanzaStock,
        costoUnitarioCOP,
        subtotalCostoEscaladoCOP: Math.round(subtotalExacto),
      });
    }

    return { lineas, costoTotalExacto, faltantes };
  };

  const resIngredientes = mapearLineas(params.item.ingredientesBase, false);
  const resEmpaques = mapearLineas(params.item.empaquesBase, true);
  const costoTotalIngredientesCOP = Math.round(resIngredientes.costoTotalExacto);
  const costoTotalEmpaquesCOP = Math.round(resEmpaques.costoTotalExacto);

  return {
    factor,
    rendimientoTotal: Number((porcionesBase * factor).toFixed(2)),
    unidadRendimiento,
    ingredientes: resIngredientes.lineas,
    empaques: resEmpaques.lineas,
    costoTotalIngredientesCOP,
    costoTotalEmpaquesCOP,
    costoTotalEscaladoCOP: costoTotalIngredientesCOP + costoTotalEmpaquesCOP,
    insumosFaltantesCount: resIngredientes.faltantes + resEmpaques.faltantes,
  };
}

export function calcularTiempoTotalFicha(
  ficha: Pick<FichaTecnicaCocina, 'tiempoMiseEnPlaceMin' | 'tiempoCoccionMin'>
): number {
  return Math.max(
    0,
    Math.round(safeNumber(ficha.tiempoMiseEnPlaceMin, 0) + safeNumber(ficha.tiempoCoccionMin, 0))
  );
}

export function formatearRangoTemperatura(minC?: number, maxC?: number): string {
  const tieneMin = typeof minC === 'number' && Number.isFinite(minC);
  const tieneMax = typeof maxC === 'number' && Number.isFinite(maxC);
  if (tieneMin && tieneMax) {
    if (minC === maxC) return `${Math.round(minC)} °C`;
    return `${Math.round(minC)}–${Math.round(maxC)} °C`;
  }
  if (tieneMin) return `≥ ${Math.round(minC)} °C`;
  if (tieneMax) return `≤ ${Math.round(maxC)} °C`;
  return 'Temperatura ambiente / estándar';
}

function clampOpcional(valor: unknown, min: number, max: number): number | undefined {
  if (valor === null || valor === undefined || valor === '') return undefined;
  const num = safeNumber(valor, Number.NaN);
  if (!Number.isFinite(num)) return undefined;
  return Math.min(max, Math.max(min, Math.round(num * 10) / 10));
}

function sanitizarPasoSop(paso: PasoPreparacionSop, index: number): PasoPreparacionSop {
  const duracion = clampOpcional(paso.duracionMin, 0, 600);
  const temperatura = clampOpcional(paso.temperaturaC, -40, 300);
  const notaControl = (paso.notaControl || '').trim().slice(0, 240);

  return {
    orden: index + 1,
    titulo: (paso.titulo || '').trim().slice(0, 120),
    instruccion: (paso.instruccion || '').trim().slice(0, 800),
    ...(duracion !== undefined && duracion > 0 ? { duracionMin: duracion } : {}),
    ...(temperatura !== undefined ? { temperaturaC: temperatura } : {}),
    ...(paso.puntoCriticoControl ? { puntoCriticoControl: true } : {}),
    ...(notaControl ? { notaControl } : {}),
  };
}

/**
 * Normaliza y acota todos los campos del payload antes de validar o persistir en Firestore.
 */
export function sanitizarFichaTecnicaInput(
  input: GuardarFichaTecnicaInput
): GuardarFichaTecnicaInput {
  const equiposSet = new Set<string>();
  const equiposLimpios: string[] = [];
  for (const raw of input.equiposUtensilios || []) {
    const limpio = String(raw || '').trim().slice(0, 80);
    if (limpio && !equiposSet.has(limpio.toLowerCase())) {
      equiposSet.add(limpio.toLowerCase());
      equiposLimpios.push(limpio);
    }
    if (equiposLimpios.length >= 25) break;
  }

  const pasosLimpios = (input.pasos || [])
    .map((p, idx) => sanitizarPasoSop(p, idx))
    .filter((p) => p.titulo.length > 0 || p.instruccion.length > 0)
    .slice(0, 30)
    .map((p, idx) => ({ ...p, orden: idx + 1 }));

  const tempMin = clampOpcional(input.temperaturaCoccionMinC, -40, 300);
  const tempMax = clampOpcional(input.temperaturaCoccionMaxC, -40, 300);
  const tempConservacion = clampOpcional(input.temperaturaConservacionC, -40, 100);
  const vidaUtil = clampOpcional(input.vidaUtilHoras, 0, 720);
  const tempServicio = clampOpcional(input.emplatado?.temperaturaServicioC, -40, 300);
  const pesoPorcion = clampOpcional(input.emplatado?.pesoPorcionGramos, 1, 50000);

  const vajillaSalon = (input.emplatado?.vajillaEmpaqueSalon || '').trim().slice(0, 300);
  const empaqueDom = (input.emplatado?.empaqueDomicilio || '').trim().slice(0, 300);
  const guarnicion = (input.emplatado?.guarnicionDecoracion || '').trim().slice(0, 300);
  const notasPres = (input.emplatado?.notasPresentacion || '').trim().slice(0, 800);
  const puntosClave = (input.puntosClaveChef || '').trim().slice(0, 1500);
  const actualizadoPor = (input.actualizadoPor || '').trim().slice(0, 120);

  return {
    tipoEntidad: input.tipoEntidad,
    entidadId: (input.entidadId || '').trim().slice(0, 160),
    entidadNombre: (input.entidadNombre || '').trim().slice(0, 180),
    ...(input.estacionCocina ? { estacionCocina: input.estacionCocina } : {}),
    dificultad: input.dificultad || 'basica',
    porcionesBase: Math.min(500, Math.max(0.1, Number(safeNumber(input.porcionesBase, 1).toFixed(2)))),
    unidadRendimiento: ((input.unidadRendimiento || '').trim() || 'porciones').slice(0, 40),
    tiempoMiseEnPlaceMin: Math.min(600, Math.max(0, Math.round(safeNumber(input.tiempoMiseEnPlaceMin, 0)))),
    tiempoCoccionMin: Math.min(600, Math.max(0, Math.round(safeNumber(input.tiempoCoccionMin, 0)))),
    ...(tempMin !== undefined ? { temperaturaCoccionMinC: tempMin } : {}),
    ...(tempMax !== undefined ? { temperaturaCoccionMaxC: tempMax } : {}),
    ...(tempConservacion !== undefined ? { temperaturaConservacionC: tempConservacion } : {}),
    ...(vidaUtil !== undefined ? { vidaUtilHoras: vidaUtil } : {}),
    equiposUtensilios: equiposLimpios,
    pasos: pasosLimpios,
    emplatado: {
      ...(vajillaSalon ? { vajillaEmpaqueSalon: vajillaSalon } : {}),
      ...(empaqueDom ? { empaqueDomicilio: empaqueDom } : {}),
      ...(guarnicion ? { guarnicionDecoracion: guarnicion } : {}),
      ...(tempServicio !== undefined ? { temperaturaServicioC: tempServicio } : {}),
      ...(pesoPorcion !== undefined ? { pesoPorcionGramos: pesoPorcion } : {}),
      ...(notasPres ? { notasPresentacion: notasPres } : {}),
    },
    ...(puntosClave ? { puntosClaveChef: puntosClave } : {}),
    ...(actualizadoPor ? { actualizadoPor } : {}),
  };
}

export function validarFichaTecnicaInput(
  input: GuardarFichaTecnicaInput
): { valida: boolean; errores: string[] } {
  const errores: string[] = [];

  if (!input.entidadId?.trim()) {
    errores.push('La ficha técnica debe estar vinculada a un ítem válido del catálogo.');
  }
  if (!input.entidadNombre?.trim()) {
    errores.push('El nombre del plato o preparación es obligatorio.');
  }
  if (!Number.isFinite(input.porcionesBase) || input.porcionesBase <= 0 || input.porcionesBase > 500) {
    errores.push('El rendimiento base debe ser mayor a 0 y máximo 500.');
  }
  if (!input.unidadRendimiento?.trim()) {
    errores.push('Indica la unidad de rendimiento (ej: porciones, litros, kg).');
  }
  if (
    input.temperaturaCoccionMinC !== undefined &&
    input.temperaturaCoccionMaxC !== undefined &&
    input.temperaturaCoccionMinC > input.temperaturaCoccionMaxC
  ) {
    errores.push('La temperatura mínima de cocción no puede superar a la máxima.');
  }
  if (!Array.isArray(input.pasos) || input.pasos.length === 0) {
    errores.push('Agrega al menos 1 paso en el procedimiento SOP.');
  } else {
    input.pasos.forEach((paso, idx) => {
      if (!paso.titulo?.trim()) {
        errores.push(`El paso ${idx + 1} requiere un título corto.`);
      }
      if (!paso.instruccion?.trim()) {
        errores.push(`El paso ${idx + 1} requiere una instrucción clara para cocina.`);
      }
    });
  }

  return {
    valida: errores.length === 0,
    errores,
  };
}

/**
 * Genera una plantilla SOP inicial contextualizada según la estación de cocina o tipo de preparación.
 */
export function generarPlantillaSopSugerida(
  item: Pick<
    ItemCatalogoRecetario,
    | 'tipoEntidad'
    | 'entidadId'
    | 'nombre'
    | 'estacionCocina'
    | 'tiempoObjetivoMin'
    | 'rendimientoDefault'
    | 'unidadRendimientoDefault'
    | 'ingredientesBase'
  >
): GuardarFichaTecnicaInput {
  const prepMin = item.tipoEntidad === 'sub_receta' ? 10 : 2;
  const coccionMin = Math.max(1, item.tiempoObjetivoMin - prepMin);

  if (item.tipoEntidad === 'sub_receta') {
    return {
      tipoEntidad: 'sub_receta',
      entidadId: item.entidadId,
      entidadNombre: item.nombre,
      estacionCocina: item.estacionCocina,
      dificultad: 'intermedia',
      porcionesBase: item.rendimientoDefault > 0 ? item.rendimientoDefault : 1,
      unidadRendimiento: item.unidadRendimientoDefault || 'litros',
      tiempoMiseEnPlaceMin: prepMin,
      tiempoCoccionMin: coccionMin,
      temperaturaConservacionC: 4,
      vidaUtilHoras: 48,
      equiposUtensilios: ['Gramera / Báscula', 'Bowl acero', 'Termómetro digital'],
      pasos: [
        {
          orden: 1,
          titulo: 'Alistamiento y pesaje exacto',
          instruccion: `Pesar cada ingrediente de ${item.nombre} con gramera y verificar frescura y fechas de lote PEPS.`,
          duracionMin: prepMin,
        },
        {
          orden: 2,
          titulo: 'Cocción / emulsión controlada',
          instruccion: 'Procesar o cocinar según fórmula estándar evitando sobrecalentamiento o grumos.',
          duracionMin: coccionMin,
          puntoCriticoControl: true,
          notaControl: 'Verificar punto de cocción y consistencia homogénea antes de enfriar.',
        },
        {
          orden: 3,
          titulo: 'Enfriamiento, rotulado y refrigeración',
          instruccion: 'Envasar en recipiente grado alimenticio, rotular fecha de lote y vencimiento y llevar a refrigeración.',
          temperaturaC: 4,
        },
      ],
      emplatado: {
        vajillaEmpaqueSalon: 'Gastronorm hermético rotulado',
        temperaturaServicioC: 4,
        notasPresentacion: 'Mantener tapado y utilizar cucharón limpio exclusivo.',
      },
      puntosClaveChef: 'Nunca mezclar lote nuevo con saldo de lote anterior.',
    };
  }

  switch (item.estacionCocina) {
    case 'fritura':
      return {
        tipoEntidad: item.tipoEntidad,
        entidadId: item.entidadId,
        entidadNombre: item.nombre,
        estacionCocina: 'fritura',
        dificultad: 'basica',
        porcionesBase: 1,
        unidadRendimiento: 'porciones',
        tiempoMiseEnPlaceMin: 2,
        tiempoCoccionMin: Math.max(2, coccionMin),
        temperaturaCoccionMinC: 175,
        temperaturaCoccionMaxC: 185,
        temperaturaConservacionC: 4,
        equiposUtensilios: ['Freidora', 'Pinzas', 'Termómetro digital'],
        pasos: [
          {
            orden: 1,
            titulo: 'Verificación de aceite y carga',
            instruccion: 'Confirmar aceite limpio entre 175 °C y 185 °C antes de sumergir el producto.',
            temperaturaC: 180,
          },
          {
            orden: 2,
            titulo: 'Fritura hasta dorado parejo',
            instruccion: `Freír ${item.nombre} sin saturar la canasta hasta lograr corteza crocante uniforme.`,
            duracionMin: Math.max(2, coccionMin),
            temperaturaC: 180,
            puntoCriticoControl: true,
            notaControl: 'Centro del producto ≥ 74 °C, sin zonas frías ni aceite quemado.',
          },
          {
            orden: 3,
            titulo: 'Escurrido y emplatado inmediato',
            instruccion: 'Escurrir 15–20 segundos sobre rejilla o papel antigrasa y despachar de inmediato.',
            duracionMin: 1,
          },
        ],
        emplatado: {
          vajillaEmpaqueSalon: 'Canasta o plato con papel antigrasa',
          empaqueDomicilio: 'Caja kraft ventilada (evitar condensación)',
          guarnicionDecoracion: 'Salsa de la casa en copa de 30 mL aparte',
          temperaturaServicioC: 70,
        },
        puntosClaveChef: 'No tapar herméticamente en caliente para conservar crocancia.',
      };

    case 'plancha':
      return {
        tipoEntidad: item.tipoEntidad,
        entidadId: item.entidadId,
        entidadNombre: item.nombre,
        estacionCocina: 'plancha',
        dificultad: 'intermedia',
        porcionesBase: 1,
        unidadRendimiento: 'porciones',
        tiempoMiseEnPlaceMin: 2,
        tiempoCoccionMin: Math.max(4, coccionMin),
        temperaturaCoccionMinC: 190,
        temperaturaCoccionMaxC: 210,
        temperaturaConservacionC: 4,
        equiposUtensilios: ['Plancha / Parrilla', 'Espátula', 'Termómetro digital', 'Pinzas'],
        pasos: [
          {
            orden: 1,
            titulo: 'Sellado en plancha precalentada',
            instruccion: 'Colocar proteína sobre plancha limpia y sellar sin presionar en exceso para conservar jugos.',
            duracionMin: 3,
            temperaturaC: 200,
          },
          {
            orden: 2,
            titulo: 'Control de cocción y fundido',
            instruccion: 'Voltear una sola vez, agregar queso/toppings y verificar término solicitado en comanda.',
            duracionMin: Math.max(2, coccionMin - 3),
            temperaturaC: 74,
            puntoCriticoControl: true,
            notaControl: 'Temperatura interna mínima 74 °C en carne molida o pollo.',
          },
          {
            orden: 3,
            titulo: 'Tostado de pan y ensamble final',
            instruccion: 'Tostar pan en mantequilla, armar capas en orden estándar y verificar modificadores de la comanda.',
            duracionMin: 1,
          },
        ],
        emplatado: {
          vajillaEmpaqueSalon: 'Tabla o plato caliente con papel parafinado',
          empaqueDomicilio: 'Envoltura térmica + caja antigrasa sellada',
          guarnicionDecoracion: 'Salsas dosificadas y servilleta doble',
          temperaturaServicioC: 68,
        },
        puntosClaveChef: 'Usar utensilios dedicados si la comanda reporta alergias.',
      };

    case 'bebidas_barra':
      return {
        tipoEntidad: item.tipoEntidad,
        entidadId: item.entidadId,
        entidadNombre: item.nombre,
        estacionCocina: 'bebidas_barra',
        dificultad: 'basica',
        porcionesBase: 1,
        unidadRendimiento: 'vasos',
        tiempoMiseEnPlaceMin: 1,
        tiempoCoccionMin: Math.max(1, coccionMin),
        temperaturaConservacionC: 4,
        equiposUtensilios: ['Licuadora', 'Gramera / Báscula'],
        pasos: [
          {
            orden: 1,
            titulo: 'Dosificación de base e hielo',
            instruccion: `Medir exactamente la base de ${item.nombre} y hielo limpio con pala exclusiva.`,
            duracionMin: 1,
            puntoCriticoControl: true,
            notaControl: 'Usar hielo inocuo manipulado únicamente con pala, nunca con el vaso.',
          },
          {
            orden: 2,
            titulo: 'Mezcla / servido frío',
            instruccion: 'Licuar o mezclar según estándar y servir sin derrames en el borde.',
            duracionMin: Math.max(1, coccionMin),
            temperaturaC: 5,
          },
        ],
        emplatado: {
          vajillaEmpaqueSalon: 'Vaso frío de barra',
          empaqueDomicilio: 'Vaso con tapa hermética y sello antiderrame',
          temperaturaServicioC: 5,
        },
        puntosClaveChef: 'Confirmar nivel de azúcar o hielo si la comanda tiene nota especial.',
      };

    default:
      return {
        tipoEntidad: item.tipoEntidad,
        entidadId: item.entidadId,
        entidadNombre: item.nombre,
        estacionCocina: item.estacionCocina,
        dificultad: 'basica',
        porcionesBase: 1,
        unidadRendimiento: 'porciones',
        tiempoMiseEnPlaceMin: 2,
        tiempoCoccionMin: Math.max(2, coccionMin),
        temperaturaConservacionC: 4,
        equiposUtensilios: ['Pinzas', 'Tabla de corte'],
        pasos: [
          {
            orden: 1,
            titulo: 'Alistamiento de estación y porcionado',
            instruccion: `Revisar comanda, modificadores y alérgenos antes de armar ${item.nombre}.`,
            duracionMin: 2,
          },
          {
            orden: 2,
            titulo: 'Preparación / ensamble estándar',
            instruccion: 'Integrar ingredientes en las cantidades exactas del escandallo manteniendo orden y limpieza.',
            duracionMin: Math.max(2, coccionMin),
            puntoCriticoControl: true,
            notaControl: 'Validar que no falte ningún complemento ni salsa del pedido.',
          },
        ],
        emplatado: {
          vajillaEmpaqueSalon: 'Vajilla estándar de salón',
          empaqueDomicilio: 'Empaque sellado y etiquetado con número de comanda',
          temperaturaServicioC: 65,
        },
        puntosClaveChef: 'Revisar ticket completo antes de marcar ¡Comanda Lista! en KDS.',
      };
  }
}

function consolidarIngredientesCombo(
  combo: Combo,
  productosMap: Map<string, Producto>
): InsumoReceta[] {
  const acumulado = new Map<string, InsumoReceta>();

  const sumar = (lista: InsumoReceta[] | undefined, multiplicador: number) => {
    if (!Array.isArray(lista)) return;
    for (const ing of lista) {
      const cant = safeNumber(ing.cantidad, 0) * multiplicador;
      if (!ing.insumoId || cant <= 0) continue;
      const prev = acumulado.get(ing.insumoId);
      if (prev) {
        prev.cantidad = Number((prev.cantidad + cant).toFixed(4));
      } else {
        acumulado.set(ing.insumoId, {
          insumoId: ing.insumoId,
          nombreSnapshot: ing.nombreSnapshot,
          cantidad: Number(cant.toFixed(4)),
          unidadSnapshot: ing.unidadSnapshot,
        });
      }
    }
  };

  sumar(combo.receta, 1);
  for (const item of combo.items || []) {
    const prod = productosMap.get(item.productoId);
    if (prod) {
      sumar(prod.receta, Math.max(1, safeNumber(item.cantidad, 1)));
    }
  }

  return Array.from(acumulado.values());
}

/**
 * Unifica productos, combos y sub-recetas del negocio junto con su ficha técnica SOP (si existe),
 * perfil de alérgenos, estación KDS y costo unitario calculado.
 */
export function construirCatalogoRecetario(params: {
  productos: Producto[];
  combos: Combo[];
  insumos: Insumo[];
  movimientosKardex?: MovimientoKardex[];
  fichas: FichaTecnicaCocina[];
}): ItemCatalogoRecetario[] {
  const { productos, combos, insumos, movimientosKardex = [], fichas } = params;
  const insumosMap = buildInsumosMap(insumos);
  const costosMap = construirMapaCostosInsumos(insumos, movimientosKardex);
  const productosMap = new Map(productos.map((p) => [p.id, p]));
  const perfilLookup = construirLookupPerfilDietetico(productos, combos);
  const fichasPorClave = new Map<string, FichaTecnicaCocina>();

  for (const ficha of fichas) {
    fichasPorClave.set(`${ficha.tipoEntidad}:${ficha.entidadId}`, ficha);
  }

  const resultado: ItemCatalogoRecetario[] = [];

  for (const prod of productos) {
    const clave = `producto:${prod.id}`;
    const ficha = fichasPorClave.get(clave) ?? null;
    const estacion =
      ficha?.estacionCocina ||
      prod.estacionCocina ||
      inferirEstacionPorCategoriaONombre(prod.categoria, prod.nombre);
    const metaEst = ESTACIONES_COCINA_META[estacion];
    const ingredientesBase = prod.receta || [];
    const empaquesBase = prod.recetaEmpaque || [];
    const costoCalc = calcularCostoReceta(ingredientesBase, insumosMap, costosMap);
    const costoUnitarioCOP =
      costoCalc.costoTotalCOP > 0
        ? costoCalc.costoTotalCOP
        : Math.round(safeNumber(prod.costoReferencia, 0));

    resultado.push({
      clave,
      tipoEntidad: 'producto',
      entidadId: prod.id,
      nombre: prod.nombre,
      categoria: prod.categoria?.trim() || 'Sin categoría',
      descripcion: prod.descripcion || '',
      imagenUrl: prod.imagenUrl,
      disponible: prod.disponible !== false,
      estacionCocina: estacion,
      tiempoObjetivoMin: prod.tiempoPreparacionMin ?? metaEst.tiempoDefaultMin,
      ingredientesBase,
      empaquesBase,
      perfilDietetico: perfilLookup.get(prod.id) ?? PERFIL_DIETETICO_VACIO,
      precioVentaCOP: prod.precio,
      costoUnitarioCOP,
      fichaTecnica: ficha,
      tieneSopCompleto: Boolean(ficha && ficha.pasos.length > 0),
      cantidadPasos: ficha?.pasos.length ?? 0,
      tienePcc: Boolean(ficha?.pasos.some((p) => p.puntoCriticoControl)),
      rendimientoDefault: ficha?.porcionesBase ?? 1,
      unidadRendimientoDefault: ficha?.unidadRendimiento || 'porciones',
    });
  }

  for (const combo of combos) {
    const clave = `combo:${combo.id}`;
    const ficha = fichasPorClave.get(clave) ?? null;
    const estacion =
      ficha?.estacionCocina ||
      combo.estacionCocina ||
      inferirEstacionPorCategoriaONombre(combo.categoria || 'Combos', combo.nombre);
    const metaEst = ESTACIONES_COCINA_META[estacion];
    const ingredientesBase = consolidarIngredientesCombo(combo, productosMap);
    const empaquesBase = combo.recetaEmpaque || [];
    const costoCalc = calcularCostoReceta(ingredientesBase, insumosMap, costosMap);
    const costoUnitarioCOP =
      costoCalc.costoTotalCOP > 0
        ? costoCalc.costoTotalCOP
        : Math.round(safeNumber(combo.costoReferencia, 0));

    resultado.push({
      clave,
      tipoEntidad: 'combo',
      entidadId: combo.id,
      nombre: combo.nombre,
      categoria: combo.categoria?.trim() || 'Combos',
      descripcion: combo.descripcion || '',
      imagenUrl: combo.imagenUrl,
      disponible: combo.disponible !== false,
      estacionCocina: estacion,
      tiempoObjetivoMin: combo.tiempoPreparacionMin ?? metaEst.tiempoDefaultMin,
      ingredientesBase,
      empaquesBase,
      componentesCombo: (combo.items || []).map((ci) => ({
        productoId: ci.productoId,
        nombre: productosMap.get(ci.productoId)?.nombre || ci.nombreSnapshot,
        cantidad: ci.cantidad,
      })),
      perfilDietetico: perfilLookup.get(combo.id) ?? PERFIL_DIETETICO_VACIO,
      precioVentaCOP: combo.precioEspecial,
      costoUnitarioCOP,
      fichaTecnica: ficha,
      tieneSopCompleto: Boolean(ficha && ficha.pasos.length > 0),
      cantidadPasos: ficha?.pasos.length ?? 0,
      tienePcc: Boolean(ficha?.pasos.some((p) => p.puntoCriticoControl)),
      rendimientoDefault: ficha?.porcionesBase ?? 1,
      unidadRendimientoDefault: ficha?.unidadRendimiento || 'combos',
    });
  }

  for (const sub of filtrarSubRecetas(insumos)) {
    const clave = `sub_receta:${sub.id}`;
    const ficha = fichasPorClave.get(clave) ?? null;
    const catMeta = sub.categoriaSubReceta
      ? CATEGORIAS_SUB_RECETA_MAP[sub.categoriaSubReceta]
      : undefined;
    const estacion: EstacionCocina =
      ficha?.estacionCocina ||
      (sub.categoriaSubReceta === 'carnes_marinadas' ? 'plancha' : 'general');
    const ingredientesBase = sub.recetaInsumos || [];
    const costoCalc = calcularCostoReceta(ingredientesBase, insumosMap, costosMap);
    const rendimiento = sub.rendimientoLote && sub.rendimientoLote > 0 ? sub.rendimientoLote : 1;

    resultado.push({
      clave,
      tipoEntidad: 'sub_receta',
      entidadId: sub.id,
      nombre: sub.nombre,
      categoria: catMeta?.label || 'Preparación Base',
      descripcion: sub.instruccionesPreparacion || catMeta?.descripcion || '',
      disponible: true,
      estacionCocina: estacion,
      tiempoObjetivoMin: sub.tiempoPreparacionMin ?? 30,
      ingredientesBase,
      empaquesBase: [],
      perfilDietetico: PERFIL_DIETETICO_VACIO,
      costoUnitarioCOP: costoCalc.costoTotalCOP,
      fichaTecnica: ficha,
      tieneSopCompleto: Boolean(ficha && ficha.pasos.length > 0),
      cantidadPasos: ficha?.pasos.length ?? 0,
      tienePcc: Boolean(ficha?.pasos.some((p) => p.puntoCriticoControl)),
      rendimientoDefault: ficha?.porcionesBase ?? rendimiento,
      unidadRendimientoDefault: ficha?.unidadRendimiento || sub.unidad || 'lote',
    });
  }

  return resultado.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-CO'));
}

export function calcularResumenRecetario(
  items: ItemCatalogoRecetario[]
): ResumenRecetario {
  const totalItemsCatalogo = items.length;
  const conFicha = items.filter((i) => i.tieneSopCompleto);
  const totalConFichaTecnica = conFicha.length;
  const totalSinFichaTecnica = Math.max(0, totalItemsCatalogo - totalConFichaTecnica);
  const coberturaSopPct =
    totalItemsCatalogo > 0
      ? Math.round((totalConFichaTecnica / totalItemsCatalogo) * 100)
      : 0;

  return {
    totalItemsCatalogo,
    totalConFichaTecnica,
    totalSinFichaTecnica,
    coberturaSopPct,
    totalProductosConSop: conFicha.filter((i) => i.tipoEntidad === 'producto').length,
    totalCombosConSop: conFicha.filter((i) => i.tipoEntidad === 'combo').length,
    totalSubRecetasConSop: conFicha.filter((i) => i.tipoEntidad === 'sub_receta').length,
    totalConPuntosCriticosPcc: conFicha.filter((i) => i.tienePcc).length,
    totalSinAlergenosDeclarados: items.filter(
      (i) => i.tipoEntidad !== 'sub_receta' && !i.perfilDietetico.declarado
    ).length,
  };
}

export function filtrarItemsRecetario(
  items: ItemCatalogoRecetario[],
  filtros: FiltrosRecetario
): ItemCatalogoRecetario[] {
  const q = normalizarTexto(filtros.busqueda);

  return items.filter((item) => {
    if (filtros.tipoEntidad !== 'todos' && item.tipoEntidad !== filtros.tipoEntidad) {
      return false;
    }
    if (filtros.estacion !== 'todas' && item.estacionCocina !== filtros.estacion) {
      return false;
    }
    if (filtros.estadoSop === 'con_sop' && !item.tieneSopCompleto) {
      return false;
    }
    if (filtros.estadoSop === 'sin_sop' && item.tieneSopCompleto) {
      return false;
    }
    if (
      filtros.categoria !== 'todas' &&
      normalizarTexto(item.categoria) !== normalizarTexto(filtros.categoria)
    ) {
      return false;
    }
    if (!q) return true;

    const hayTexto =
      normalizarTexto(item.nombre).includes(q) ||
      normalizarTexto(item.categoria).includes(q) ||
      normalizarTexto(item.descripcion).includes(q) ||
      item.ingredientesBase.some((ing) => normalizarTexto(ing.nombreSnapshot).includes(q)) ||
      Boolean(
        item.fichaTecnica?.pasos.some(
          (p) =>
            normalizarTexto(p.titulo).includes(q) ||
            normalizarTexto(p.instruccion).includes(q)
        )
      );

    return hayTexto;
  });
}

/**
 * Resuelve la ficha del recetario correspondiente a un ítem de comanda KDS.
 */
export function resolverItemRecetarioParaComandaItem(
  itemVenta: Pick<ItemVenta, 'tipo' | 'referenciaId' | 'nombre'>,
  itemsRecetario: ItemCatalogoRecetario[]
): ItemCatalogoRecetario | null {
  const exacto = itemsRecetario.find(
    (it) => it.tipoEntidad === itemVenta.tipo && it.entidadId === itemVenta.referenciaId
  );
  if (exacto) return exacto;

  const nombreBuscado = normalizarTexto(itemVenta.nombre);
  if (!nombreBuscado) return null;

  return (
    itemsRecetario.find((it) => normalizarTexto(it.nombre) === nombreBuscado) ??
    itemsRecetario.find((it) => normalizarTexto(it.nombre).includes(nombreBuscado)) ??
    null
  );
}

/**
 * Genera el resumen operativo de una ficha de cocina escalada para compartir por WhatsApp.
 */
export function generarTextoFichaCocinaWhatsApp(
  item: ItemCatalogoRecetario,
  resultadoEscalado: ResultadoEscaladoFicha,
  nombreNegocio = 'La Parada'
): string {
  const estacionMeta = ESTACIONES_COCINA_META[item.estacionCocina];
  const lineas: string[] = [
    `*FICHA TÉCNICA COCINA · ${nombreNegocio.toUpperCase()}*`,
    `🍽️ *${item.nombre}* (${resultadoEscalado.factor}× · ${resultadoEscalado.rendimientoTotal} ${resultadoEscalado.unidadRendimiento})`,
    `${estacionMeta.emoji} Estación: ${estacionMeta.label} · ⏱️ Obj: ${item.tiempoObjetivoMin} min`,
  ];

  if (item.fichaTecnica) {
    lineas.push(
      `🔥 Cocción: ${formatearRangoTemperatura(item.fichaTecnica.temperaturaCoccionMinC, item.fichaTecnica.temperaturaCoccionMaxC)} · Versión SOP v${item.fichaTecnica.version}`
    );
  }

  if (item.perfilDietetico.alergenos.length > 0) {
    lineas.push(`⚠️ Alérgenos: ${formatearAlergenos(item.perfilDietetico.alergenos)}`);
  }

  if (resultadoEscalado.ingredientes.length > 0) {
    lineas.push('', '*Ingredientes escalados:*');
    for (const ing of resultadoEscalado.ingredientes) {
      lineas.push(`• ${ing.nombre}: ${formatearCantidadEscalada(ing.cantidadEscalada, ing.unidad)}`);
    }
  }

  if (item.fichaTecnica?.pasos.length) {
    lineas.push('', '*Procedimiento SOP:*');
    for (const paso of item.fichaTecnica.pasos) {
      const pcc = paso.puntoCriticoControl ? ' [PCC]' : '';
      lineas.push(`${paso.orden}. *${paso.titulo}*${pcc}: ${paso.instruccion}`);
    }
  }

  if (item.fichaTecnica?.emplatado.vajillaEmpaqueSalon) {
    lineas.push('', `✨ *Emplatado:* ${item.fichaTecnica.emplatado.vajillaEmpaqueSalon}`);
  }

  return lineas.join('\n');
}

function escaparCeldaCsv(valor: string | number | undefined): string {
  const texto = String(valor ?? '');
  const protegido = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return `"${protegido.replace(/"/g, '""')}"`;
}

/**
 * Exporta el catálogo unificado de fichas técnicas y SOPs en CSV UTF-8 BOM seguro contra inyección de fórmulas.
 */
export function generarCsvRecetario(items: ItemCatalogoRecetario[]): string {
  const encabezados = [
    'Tipo',
    'Nombre',
    'Categoria',
    'Estacion_KDS',
    'Tiene_SOP',
    'Version_SOP',
    'Dificultad',
    'Pasos_SOP',
    'Tiene_PCC',
    'Rendimiento_Base',
    'Unidad_Rendimiento',
    'Tiempo_MiseEnPlace_Min',
    'Tiempo_Coccion_Min',
    'Temp_Coccion',
    'Alergenos',
    'Insumos_Escandallo',
    'Costo_Unitario_COP',
    'Precio_Venta_COP',
  ];

  const lineas = items.map((it) => {
    const ficha = it.fichaTecnica;
    const estacionLabel = ESTACIONES_COCINA_META[it.estacionCocina].label;
    const alergenosTxt = it.perfilDietetico.declarado
      ? it.perfilDietetico.alergenos.length > 0
        ? formatearAlergenos(it.perfilDietetico.alergenos)
        : 'Sin alérgenos'
      : 'Sin declarar';

    return [
      it.tipoEntidad === 'sub_receta'
        ? 'Sub-receta'
        : it.tipoEntidad === 'combo'
          ? 'Combo'
          : 'Producto',
      it.nombre,
      it.categoria,
      estacionLabel,
      it.tieneSopCompleto ? 'SI' : 'NO',
      ficha ? `v${ficha.version}` : '-',
      ficha ? DIFICULTAD_COCINA_META[ficha.dificultad].label : '-',
      it.cantidadPasos,
      it.tienePcc ? 'SI' : 'NO',
      it.rendimientoDefault,
      it.unidadRendimientoDefault,
      ficha?.tiempoMiseEnPlaceMin ?? 0,
      ficha?.tiempoCoccionMin ?? it.tiempoObjetivoMin,
      ficha
        ? formatearRangoTemperatura(ficha.temperaturaCoccionMinC, ficha.temperaturaCoccionMaxC)
        : '-',
      alergenosTxt,
      it.ingredientesBase.length,
      it.costoUnitarioCOP > 0 ? formatCOP(it.costoUnitarioCOP) : '$0',
      it.precioVentaCOP ? formatCOP(it.precioVentaCOP) : '-',
    ]
      .map(escaparCeldaCsv)
      .join(',');
  });

  return `\uFEFF${[encabezados.join(','), ...lineas].join('\n')}`;
}

export function descargarCsvRecetario(
  items: ItemCatalogoRecetario[],
  nombreNegocio = 'la-parada'
): void {
  const csv = generarCsvRecetario(items);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = normalizarTexto(nombreNegocio).replace(/[^a-z0-9]+/g, '-') || 'la-parada';
  const fecha = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `recetario-sop-${slug}-${fecha}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
