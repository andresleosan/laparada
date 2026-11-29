import type {
  DiaSemanaIndex,
  DireccionTendenciaDemanda,
  EstadoCoberturaInsumo,
  EstacionCocina,
  FuentePrecioPronostico,
  GrupoOrdenCompraPronostico,
  HorizontePronosticoDias,
  Insumo,
  ItemOrdenCompra,
  ItemVenta,
  ListaMercadoInsumo,
  NivelConfianzaPronostico,
  OrigenSugerenciaCompra,
  ParametrosPronosticoDemanda,
  PlanProduccionProductoItem,
  PlanProduccionSubRecetaItem,
  ProductoPronosticoDia,
  PronosticoDiaSemana,
  Proveedor,
  ResultadoPronosticoDemanda,
  ResumenPronosticoDemanda,
  Venta,
} from '@/types';
import { toValidAdminDate } from './adminAnalytics';
import { calcularConsumoEmpaques, esInsumoEmpaque } from './empaquesUtils';
import {
  construirCatalogoCocinaLookup,
  ESTACIONES_COCINA_META,
  resolverEstacionItem,
} from './estacionesCocinaUtils';
import { formatCOP } from './formatCOP';
import {
  obtenerFechaIsoColombia,
  sumarDiasAFechaIso,
  ZONA_HORARIA_BOGOTA,
} from './lotesInventarioUtils';
import {
  construirMapaUltimaCompraKardex,
  encontrarProveedorCoincidente,
} from './ordenesCompraYConteoUtils';
import { esInsumoSubReceta } from './produccionCocinaUtils';
import {
  buildInsumosMap,
  calcularConsumoInsumos,
  evaluarEstadoStockCombo,
  evaluarEstadoStockProducto,
} from './recetasEscandallo';
import {
  DIAS_SEMANA_META,
  redondear1Decimal,
  sanitizarCeldaCsv,
} from './tiemposServicioUtils';

export const VENTANA_HISTORICA_DEFAULT_DIAS = 56;
export const MARGEN_SEGURIDAD_DEFAULT_PCT = 15;
const MAX_PROFUNDIDAD_SUBRECETA = 3;

const COLOMBIA_DATE_HOUR_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA_BOGOTA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hour12: false,
});

function extraerComponentesColombia(fecha: Date): {
  fechaIso: string;
  diaIndex: DiaSemanaIndex;
  hora: number;
} {
  const parts = COLOMBIA_DATE_HOUR_FORMATTER.formatToParts(fecha);
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  const hRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const hora = Number.isFinite(hRaw) ? hRaw % 24 : 0;
  const fechaIso = `${y}-${m}-${d}`;
  const diaIndex = diaSemanaDesdeIso(fechaIso);
  return { fechaIso, diaIndex, hora };
}

export function diaSemanaDesdeIso(fechaIso: string): DiaSemanaIndex {
  const [y, m, d] = fechaIso.split('-').map(Number);
  const utc = new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1));
  const jsDay = utc.getUTCDay();
  return (jsDay === 0 ? 6 : jsDay - 1) as DiaSemanaIndex;
}

function diferenciaDiasIso(desdeIso: string, hastaIso: string): number {
  const [y1, m1, d1] = desdeIso.split('-').map(Number);
  const [y2, m2, d2] = hastaIso.split('-').map(Number);
  const t1 = Date.UTC(y1 || 1970, (m1 || 1) - 1, d1 || 1);
  const t2 = Date.UTC(y2 || 1970, (m2 || 1) - 1, d2 || 1);
  return Math.round((t2 - t1) / 86_400_000);
}

function normalizarClaveTexto(texto: string): string {
  return (texto || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function esUnidadDiscreta(unidad?: string): boolean {
  const norm = normalizarClaveTexto(unidad || '');
  return /\b(unid|unidad|unidades|und|uds|paq|paquete|paquetes|caja|cajas|bolsa|bolsas|botella|botellas|lata|latas|docena|docenas|porcion|porciones|pieza|piezas)\b/.test(
    norm
  );
}

export function redondearCantidadCompra(cantidad: number, unidad?: string): number {
  if (!Number.isFinite(cantidad) || cantidad <= 0) return 0;
  if (esUnidadDiscreta(unidad)) {
    return Math.ceil(cantidad);
  }
  const ceilDec = Math.ceil(cantidad * 10 - 1e-6) / 10;
  return Number(Math.max(0.1, ceilDec).toFixed(2));
}

function esVentaParaLlevarODomicilio(venta: Venta): boolean {
  if (venta.tipoServicio === 'domicilio' || venta.tipoServicio === 'para_llevar') {
    return true;
  }
  if (venta.tipoEntrega === 'domicilio') {
    return true;
  }
  return venta.origen === 'whatsapp' || venta.origen === 'web';
}

interface VentaNormalizada {
  venta: Venta;
  fechaIso: string;
  diaIndex: DiaSemanaIndex;
  hora: number;
  totalCOP: number;
}

export interface ResultadoTendenciaDemanda {
  tendenciaPct: number;
  factorTendencia: number;
  direccionTendencia: DireccionTendenciaDemanda;
}

/**
 * Calcula la tendencia reciente de demanda comparando el tramo reciente vs el tramo previo.
 * Acota el factor multiplicador al rango [0.75, 1.35] para evitar sobre-reacciones extremas.
 */
export function calcularTendenciaVentas(
  ventasNorm: VentaNormalizada[],
  hoyIso: string
): ResultadoTendenciaDemanda {
  if (ventasNorm.length === 0) {
    return { tendenciaPct: 0, factorTendencia: 1, direccionTendencia: 'estable' };
  }

  let minFechaIso = hoyIso;
  for (const v of ventasNorm) {
    if (v.fechaIso < minFechaIso) minFechaIso = v.fechaIso;
  }

  const spanDias = diferenciaDiasIso(minFechaIso, hoyIso) + 1;
  if (spanDias < 10) {
    return { tendenciaPct: 0, factorTendencia: 1, direccionTendencia: 'estable' };
  }

  const diasBloque = spanDias >= 20 ? 14 : 7;
  const inicioActual = sumarDiasAFechaIso(hoyIso, -(diasBloque - 1));
  const finPrevio = sumarDiasAFechaIso(inicioActual, -1);
  const inicioPrevio = sumarDiasAFechaIso(finPrevio, -(diasBloque - 1));

  let ordenesAct = 0;
  let ingresosAct = 0;
  let ordenesPrev = 0;
  let ingresosPrev = 0;

  for (const v of ventasNorm) {
    if (v.fechaIso >= inicioActual && v.fechaIso <= hoyIso) {
      ordenesAct += 1;
      ingresosAct += v.totalCOP;
    } else if (v.fechaIso >= inicioPrevio && v.fechaIso <= finPrevio) {
      ordenesPrev += 1;
      ingresosPrev += v.totalCOP;
    }
  }

  if (ordenesPrev === 0 && ingresosPrev === 0) {
    return { tendenciaPct: 0, factorTendencia: 1, direccionTendencia: 'estable' };
  }

  const varOrdenes = ordenesPrev > 0 ? (ordenesAct - ordenesPrev) / ordenesPrev : 0;
  const varIngresos = ingresosPrev > 0 ? (ingresosAct - ingresosPrev) / ingresosPrev : 0;
  const tendenciaRaw = (varOrdenes * 0.5 + varIngresos * 0.5) * 100;
  const tendenciaPct = Number(tendenciaRaw.toFixed(1));
  const factorTendencia = Number(
    Math.min(1.35, Math.max(0.75, 1 + tendenciaRaw / 100)).toFixed(4)
  );

  let direccionTendencia: DireccionTendenciaDemanda = 'estable';
  if (tendenciaPct > 3) direccionTendencia = 'creciente';
  else if (tendenciaPct < -3) direccionTendencia = 'decreciente';

  return { tendenciaPct, factorTendencia, direccionTendencia };
}

function evaluarNivelConfianza(
  totalVentas: number,
  diasConVentas: number
): NivelConfianzaPronostico {
  if (totalVentas <= 0 || diasConVentas <= 0) return 'sin_datos';
  if (diasConVentas >= 14 && totalVentas >= 30) return 'alta';
  if (diasConVentas >= 5 && totalVentas >= 10) return 'media';
  return 'baja';
}

interface AcumuladorProductoDia {
  referenciaId: string;
  tipo: 'producto' | 'combo';
  nombre: string;
  categoria: string;
  estacionCocina: EstacionCocina;
  cantidad: number;
  ingresosCOP: number;
}

/**
 * Motor integral de Pronóstico de Demanda Semanal, Planificación de Producción Diaria
 * y Lista de Mercado con sugerencia al Mejor Proveedor.
 */
export function calcularPronosticoDemanda(
  params: ParametrosPronosticoDemanda
): ResultadoPronosticoDemanda {
  const {
    ventas = [],
    productos = [],
    combos = [],
    insumos = [],
    proveedores = [],
    comparativasPrecios = {},
    movimientosKardex = [],
    horizonteDias = 7,
    margenSeguridadPct = MARGEN_SEGURIDAD_DEFAULT_PCT,
    incluirEmpaques = true,
    fechaReferencia = new Date(),
    ventanaHistoricaDias = VENTANA_HISTORICA_DEFAULT_DIAS,
  } = params;

  const horizonteSeguro: HorizontePronosticoDias =
    horizonteDias === 1 || horizonteDias === 3 ? horizonteDias : 7;
  const margenSeguro = Number.isFinite(margenSeguridadPct)
    ? Math.min(100, Math.max(0, Number(margenSeguridadPct)))
    : MARGEN_SEGURIDAD_DEFAULT_PCT;
  const ventanaSegura = Math.max(7, Math.min(180, Math.round(ventanaHistoricaDias || 56)));

  const hoyIso = obtenerFechaIsoColombia(fechaReferencia);
  const ventanaInicioIso = sumarDiasAFechaIso(hoyIso, -(ventanaSegura - 1));

  const productosMap = new Map(productos.map((p) => [p.id, p]));
  const combosMap = new Map(combos.map((c) => [c.id, c]));
  const insumosMap = buildInsumosMap(insumos);
  const catalogoLookup = construirCatalogoCocinaLookup(productos, combos);
  const proveedoresActivos = proveedores.filter((p) => p.activo !== false);
  const proveedorPorId = new Map(proveedoresActivos.map((p) => [p.id, p]));
  const mapaUltimaCompraKardex = construirMapaUltimaCompraKardex(movimientosKardex);

  // 1. Filtrar ventas válidas dentro de la ventana histórica
  const ventasValidas: VentaNormalizada[] = [];
  const diasUnicosConVentas = new Set<string>();
  let primeraFechaVentaIso = hoyIso;
  let ventasParaLlevarCount = 0;

  for (const venta of ventas) {
    if (!venta || venta.estado === 'anulada') continue;
    const fechaDt = toValidAdminDate(venta.fecha);
    if (!fechaDt) continue;
    const comp = extraerComponentesColombia(fechaDt);
    if (comp.fechaIso < ventanaInicioIso || comp.fechaIso > hoyIso) continue;

    const totalCOP = Number.isFinite(venta.total) ? Math.max(0, venta.total) : 0;
    ventasValidas.push({
      venta,
      fechaIso: comp.fechaIso,
      diaIndex: comp.diaIndex,
      hora: comp.hora,
      totalCOP,
    });
    diasUnicosConVentas.add(comp.fechaIso);
    if (comp.fechaIso < primeraFechaVentaIso) {
      primeraFechaVentaIso = comp.fechaIso;
    }
    if (esVentaParaLlevarODomicilio(venta)) {
      ventasParaLlevarCount += 1;
    }
  }

  const proporcionParaLlevarDomicilio =
    ventasValidas.length > 0
      ? Number((ventasParaLlevarCount / ventasValidas.length).toFixed(3))
      : 0;

  const { tendenciaPct, factorTendencia, direccionTendencia } = calcularTendenciaVentas(
    ventasValidas,
    hoyIso
  );

  // 2. Calcular ocurrencias reales por día de semana en el rango efectivo [primeraFecha, hoy]
  const ocurrenciasCalendarioPorDia: Record<DiaSemanaIndex, number> = {
    0: 0,
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
  };
  if (ventasValidas.length > 0) {
    const fechaInicioEfectiva =
      primeraFechaVentaIso > ventanaInicioIso ? primeraFechaVentaIso : ventanaInicioIso;
    const totalDiasRango = Math.max(0, diferenciaDiasIso(fechaInicioEfectiva, hoyIso));
    for (let i = 0; i <= totalDiasRango; i += 1) {
      const iso = sumarDiasAFechaIso(fechaInicioEfectiva, i);
      const dIdx = diaSemanaDesdeIso(iso);
      ocurrenciasCalendarioPorDia[dIdx] += 1;
    }
  }

  // 3. Agrupar histórico por Día de Semana × Hora y por Producto/Combo
  const statsPorDia = new Map<
    DiaSemanaIndex,
    {
      ordenes: number;
      ingresosCOP: number;
      unidades: number;
      diasConActividad: Set<string>;
      horas: number[];
      productos: Map<string, AcumuladorProductoDia>;
    }
  >();

  for (const meta of DIAS_SEMANA_META) {
    statsPorDia.set(meta.diaIndex, {
      ordenes: 0,
      ingresosCOP: 0,
      unidades: 0,
      diasConActividad: new Set<string>(),
      horas: Array.from({ length: 24 }, () => 0),
      productos: new Map<string, AcumuladorProductoDia>(),
    });
  }

  for (const vNorm of ventasValidas) {
    const bucket = statsPorDia.get(vNorm.diaIndex)!;
    bucket.ordenes += 1;
    bucket.ingresosCOP += vNorm.totalCOP;
    bucket.diasConActividad.add(vNorm.fechaIso);
    bucket.horas[vNorm.hora] += 1;

    for (const item of vNorm.venta.items || []) {
      const cantidad = Number.isFinite(item.cantidad) ? Math.max(0, item.cantidad) : 0;
      if (cantidad <= 0) continue;
      bucket.unidades += cantidad;

      const refId = (item.referenciaId || item.nombre || 'item').trim();
      const tipo: 'producto' | 'combo' = item.tipo === 'combo' ? 'combo' : 'producto';
      const key = `${tipo}:${refId}`;
      const prodRef = tipo === 'producto' ? productosMap.get(refId) : undefined;
      const comboRef = tipo === 'combo' ? combosMap.get(refId) : undefined;
      const nombre = (prodRef?.nombre || comboRef?.nombre || item.nombre || 'Ítem').trim();
      const categoria =
        prodRef?.categoria ||
        comboRef?.categoria ||
        (tipo === 'combo' ? 'Combos' : 'General');
      const estacionCocina = resolverEstacionItem(item, catalogoLookup);
      const itemIngreso =
        Number.isFinite(item.subtotal) && item.subtotal > 0
          ? item.subtotal
          : cantidad * (Number.isFinite(item.precioUnitario) ? Math.max(0, item.precioUnitario) : 0);

      const existente = bucket.productos.get(key);
      if (existente) {
        existente.cantidad += cantidad;
        existente.ingresosCOP += itemIngreso;
      } else {
        bucket.productos.set(key, {
          referenciaId: refId,
          tipo,
          nombre,
          categoria,
          estacionCocina,
          cantidad,
          ingresosCOP: itemIngreso,
        });
      }
    }
  }

  // 4. Construir Proyección Semanal de 7 días (Hoy .. +6d)
  const factorMargen = 1 + margenSeguro / 100;
  const pronosticoSemanal: PronosticoDiaSemana[] = [];

  for (let offset = 0; offset < 7; offset += 1) {
    const fechaIso = sumarDiasAFechaIso(hoyIso, offset);
    const diaIndex = diaSemanaDesdeIso(fechaIso);
    const meta = DIAS_SEMANA_META[diaIndex];
    const bucket = statsPorDia.get(diaIndex)!;

    const tieneActividadDia = bucket.diasConActividad.size > 0;
    const divisor = tieneActividadDia
      ? Math.max(1, ocurrenciasCalendarioPorDia[diaIndex] || bucket.diasConActividad.size)
      : 0;

    const ordenesProyectadas =
      divisor > 0 ? redondear1Decimal((bucket.ordenes / divisor) * factorTendencia) : 0;
    const unidadesProyectadas =
      divisor > 0 ? redondear1Decimal((bucket.unidades / divisor) * factorTendencia) : 0;
    const ingresosProyectadosCOP =
      divisor > 0 ? Math.round((bucket.ingresosCOP / divisor) * factorTendencia) : 0;

    const franjasPico =
      divisor > 0 && bucket.ordenes > 0
        ? bucket.horas
            .map((conteo, hora) => ({
              hora,
              horaLabel: `${String(hora).padStart(2, '0')}:00`,
              ordenesProyectadas: redondear1Decimal((conteo / divisor) * factorTendencia),
              participacionPct: Math.round((conteo / bucket.ordenes) * 100),
              conteo,
            }))
            .filter((h) => h.conteo > 0)
            .sort((a, b) => b.conteo - a.conteo)
            .slice(0, 3)
            .map(({ hora, horaLabel, ordenesProyectadas: ordH, participacionPct }) => ({
              hora,
              horaLabel,
              ordenesProyectadas: ordH,
              participacionPct,
            }))
        : [];

    const topProductos: ProductoPronosticoDia[] =
      divisor > 0
        ? Array.from(bucket.productos.values())
            .map((p) => {
              const unidadesBase = redondear1Decimal((p.cantidad / divisor) * factorTendencia);
              const unidadesConMargen =
                unidadesBase > 0 ? Math.ceil(unidadesBase * factorMargen) : 0;
              return {
                referenciaId: p.referenciaId,
                tipo: p.tipo,
                nombre: p.nombre,
                categoria: p.categoria,
                estacionCocina: p.estacionCocina,
                unidadesBase,
                unidadesConMargen,
                ingresosProyectadosCOP: Math.round((p.ingresosCOP / divisor) * factorTendencia),
              };
            })
            .filter((p) => p.unidadesBase > 0)
            .sort((a, b) => b.unidadesBase - a.unidadesBase)
            .slice(0, 8)
        : [];

    pronosticoSemanal.push({
      fechaIso,
      diaIndex,
      diaLabel: meta.label,
      diaCorto: meta.corto,
      esHoy: offset === 0,
      esFinDeSemana: diaIndex === 5 || diaIndex === 6,
      ordenesProyectadas,
      unidadesProyectadas,
      ingresosProyectadosCOP,
      franjasPico,
      topProductos,
    });
  }

  // 5. Consolidar Plan de Producción del Horizonte (1, 3 o 7 días)
  const diasHorizonte = pronosticoSemanal.slice(0, horizonteSeguro);
  const acumuladoProductos = new Map<
    string,
    {
      referenciaId: string;
      tipo: 'producto' | 'combo';
      nombre: string;
      categoria: string;
      estacionCocina: EstacionCocina;
      unidadesBase: number;
      ingresosCOP: number;
    }
  >();

  for (const dia of diasHorizonte) {
    const bucket = statsPorDia.get(dia.diaIndex)!;
    const divisor =
      bucket.diasConActividad.size > 0
        ? Math.max(1, ocurrenciasCalendarioPorDia[dia.diaIndex] || bucket.diasConActividad.size)
        : 0;
    if (divisor <= 0) continue;

    for (const [key, prod] of bucket.productos.entries()) {
      const unidadesDia = (prod.cantidad / divisor) * factorTendencia;
      const ingresosDia = (prod.ingresosCOP / divisor) * factorTendencia;
      const prev = acumuladoProductos.get(key);
      if (prev) {
        prev.unidadesBase += unidadesDia;
        prev.ingresosCOP += ingresosDia;
      } else {
        acumuladoProductos.set(key, {
          referenciaId: prod.referenciaId,
          tipo: prod.tipo,
          nombre: prod.nombre,
          categoria: prod.categoria,
          estacionCocina: prod.estacionCocina,
          unidadesBase: unidadesDia,
          ingresosCOP: ingresosDia,
        });
      }
    }
  }

  const totalUnidadesHorizonte = Array.from(acumuladoProductos.values()).reduce(
    (sum, p) => sum + p.unidadesBase,
    0
  );

  const planProduccionProductos: PlanProduccionProductoItem[] = Array.from(
    acumuladoProductos.values()
  )
    .map((p) => {
      const unidadesProyectadasBase = redondear1Decimal(p.unidadesBase);
      const unidadesConMargen =
        unidadesProyectadasBase > 0 ? Math.ceil(unidadesProyectadasBase * factorMargen) : 0;
      const prodObj = p.tipo === 'producto' ? productosMap.get(p.referenciaId) : undefined;
      const comboObj = p.tipo === 'combo' ? combosMap.get(p.referenciaId) : undefined;

      let tieneRecetaConfigurada = false;
      let porcionesPreparablesStock: number | undefined;
      if (prodObj?.receta && prodObj.receta.length > 0) {
        tieneRecetaConfigurada = true;
        porcionesPreparablesStock = evaluarEstadoStockProducto(
          prodObj.receta,
          insumosMap
        ).porcionesDisponibles;
      } else if (comboObj) {
        const tieneDirecta = Boolean(comboObj.receta?.length);
        const tieneEnItems = Boolean(
          comboObj.items?.some((ci) => (productosMap.get(ci.productoId)?.receta?.length ?? 0) > 0)
        );
        if (tieneDirecta || tieneEnItems) {
          tieneRecetaConfigurada = true;
          porcionesPreparablesStock = evaluarEstadoStockCombo(
            comboObj,
            productos,
            insumosMap
          ).porcionesDisponibles;
        }
      }

      const alcanzaStockActual =
        !tieneRecetaConfigurada || porcionesPreparablesStock === undefined
          ? true
          : porcionesPreparablesStock >= unidadesConMargen;

      return {
        referenciaId: p.referenciaId,
        tipo: p.tipo,
        nombre: p.nombre,
        categoria: p.categoria,
        estacionCocina: p.estacionCocina,
        promedioDiarioHistorico: redondear1Decimal(p.unidadesBase / horizonteSeguro),
        unidadesProyectadasBase,
        unidadesConMargen,
        ingresosProyectadosCOP: Math.round(p.ingresosCOP),
        participacionPct:
          totalUnidadesHorizonte > 0
            ? Math.round((p.unidadesBase / totalUnidadesHorizonte) * 100)
            : 0,
        porcionesPreparablesStock,
        alcanzaStockActual,
        tieneRecetaConfigurada,
      };
    })
    .filter((p) => p.unidadesConMargen > 0)
    .sort((a, b) => b.unidadesConMargen - a.unidadesConMargen);

  // 6. Explosión de Recetas (Nivel 1: Productos/Combos + Empaques)
  const itemsParaExplosionBase: ItemVenta[] = planProduccionProductos.map((p) => ({
    tipo: p.tipo,
    referenciaId: p.referenciaId,
    nombre: p.nombre,
    cantidad: p.unidadesProyectadasBase,
    precioUnitario: 0,
    subtotal: 0,
  }));

  const itemsParaExplosionMargen: ItemVenta[] = planProduccionProductos.map((p) => ({
    tipo: p.tipo,
    referenciaId: p.referenciaId,
    nombre: p.nombre,
    cantidad: p.unidadesConMargen,
    precioUnitario: 0,
    subtotal: 0,
  }));

  const consumosNivel1Base = calcularConsumoInsumos(itemsParaExplosionBase, productos, combos);
  const consumosNivel1Margen = calcularConsumoInsumos(itemsParaExplosionMargen, productos, combos);

  // Empaques ponderados por proporción histórica de pedidos para llevar / domicilio
  const empaquesNivel1Base =
    incluirEmpaques && proporcionParaLlevarDomicilio > 0
      ? calcularConsumoEmpaques(itemsParaExplosionBase, productos, combos, 'domicilio')
      : [];
  const empaquesNivel1Margen =
    incluirEmpaques && proporcionParaLlevarDomicilio > 0
      ? calcularConsumoEmpaques(itemsParaExplosionMargen, productos, combos, 'domicilio')
      : [];

  const demandaBasePorInsumo = new Map<string, number>();
  const demandaMargenPorInsumo = new Map<string, number>();
  const usadoEnSubRecetasSet = new Set<string>();

  const acumularDemanda = (
    mapa: Map<string, number>,
    insumoId: string,
    cantidad: number
  ) => {
    if (!insumoId || !Number.isFinite(cantidad) || cantidad <= 0) return;
    mapa.set(insumoId, Number(((mapa.get(insumoId) || 0) + cantidad).toFixed(4)));
  };

  for (const c of consumosNivel1Base) {
    acumularDemanda(demandaBasePorInsumo, c.insumoId, c.cantidadTotal);
  }
  for (const c of consumosNivel1Margen) {
    acumularDemanda(demandaMargenPorInsumo, c.insumoId, c.cantidadTotal);
  }
  for (const e of empaquesNivel1Base) {
    acumularDemanda(
      demandaBasePorInsumo,
      e.insumoId,
      e.cantidadTotal * proporcionParaLlevarDomicilio
    );
  }
  for (const e of empaquesNivel1Margen) {
    acumularDemanda(
      demandaMargenPorInsumo,
      e.insumoId,
      e.cantidadTotal * proporcionParaLlevarDomicilio
    );
  }

  // 7. Plan de Producción de Sub-Recetas + Explosión Recursiva del Déficit a Insumos Primarios
  const subRecetasCatalogo = insumos.filter((ins) => esInsumoSubReceta(ins));
  const planProduccionSubRecetas: PlanProduccionSubRecetaItem[] = [];

  const explotarSubRecetaRecursivo = (
    subReceta: Insumo,
    cantidadLotesAProducir: number,
    profundidad: number,
    visitados: Set<string>
  ) => {
    if (
      profundidad > MAX_PROFUNDIDAD_SUBRECETA ||
      visitados.has(subReceta.id) ||
      cantidadLotesAProducir <= 0
    ) {
      return;
    }

    const receta = Array.isArray(subReceta.recetaInsumos) ? subReceta.recetaInsumos : [];
    if (receta.length === 0) return;

    const nuevosVisitados = new Set(visitados);
    nuevosVisitados.add(subReceta.id);

    for (const ing of receta) {
      if (!ing.insumoId || !Number.isFinite(ing.cantidad) || ing.cantidad <= 0) continue;
      const cantidadIng = ing.cantidad * cantidadLotesAProducir;
      const hijo = insumosMap.get(ing.insumoId);

      if (hijo && esInsumoSubReceta(hijo)) {
        const rendimientoHijo =
          hijo.rendimientoLote && hijo.rendimientoLote > 0 ? hijo.rendimientoLote : 1;
        explotarSubRecetaRecursivo(
          hijo,
          cantidadIng / rendimientoHijo,
          profundidad + 1,
          nuevosVisitados
        );
      } else {
        acumularDemanda(demandaBasePorInsumo, ing.insumoId, cantidadIng);
        acumularDemanda(demandaMargenPorInsumo, ing.insumoId, cantidadIng);
        usadoEnSubRecetasSet.add(ing.insumoId);
      }
    }
  };

  for (const sub of subRecetasCatalogo) {
    const demandaProyectada = Number((demandaMargenPorInsumo.get(sub.id) || 0).toFixed(2));
    const stockActual = typeof sub.stockActual === 'number' ? Math.max(0, sub.stockActual) : 0;
    const stockMinimo = typeof sub.stockMinimo === 'number' ? Math.max(0, sub.stockMinimo) : 0;
    const requierePorDemandaOMinimo = demandaProyectada > 0 || (stockMinimo > 0 && stockActual < stockMinimo);

    const stockObjetivo = requierePorDemandaOMinimo ? demandaProyectada + stockMinimo : 0;
    const deficitCantidad = Math.max(0, Number((stockObjetivo - stockActual).toFixed(4)));
    const rendimientoLote =
      typeof sub.rendimientoLote === 'number' && sub.rendimientoLote > 0
        ? sub.rendimientoLote
        : 1;
    const lotesSugeridosProducir =
      deficitCantidad > 0 ? Math.ceil(deficitCantidad / rendimientoLote) : 0;
    const cantidadAProducir = Number((lotesSugeridosProducir * rendimientoLote).toFixed(4));
    const requiereProduccion = lotesSugeridosProducir > 0;

    if (requiereProduccion) {
      explotarSubRecetaRecursivo(sub, lotesSugeridosProducir, 1, new Set<string>());
    }

    if (demandaProyectada > 0 || requiereProduccion) {
      planProduccionSubRecetas.push({
        subRecetaId: sub.id,
        nombre: sub.nombre,
        unidad: sub.unidad || 'unidades',
        categoriaSubReceta: sub.categoriaSubReceta,
        demandaProyectada,
        stockActual,
        stockMinimo,
        deficitCantidad: Number(deficitCantidad.toFixed(2)),
        rendimientoLote,
        lotesSugeridosProducir,
        cantidadAProducir: Number(cantidadAProducir.toFixed(2)),
        requiereProduccion,
        tiempoEstimadoMin:
          lotesSugeridosProducir *
          (typeof sub.tiempoPreparacionMin === 'number' && sub.tiempoPreparacionMin > 0
            ? sub.tiempoPreparacionMin
            : 30),
      });
    }
  }

  planProduccionSubRecetas.sort((a, b) => {
    if (a.requiereProduccion !== b.requiereProduccion) {
      return a.requiereProduccion ? -1 : 1;
    }
    return b.deficitCantidad - a.deficitCantidad;
  });

  // 8. Lista de Mercado de Insumos Primarios + Mejor Proveedor Comparado
  const listaMercado: ListaMercadoInsumo[] = [];

  for (const insumo of insumos) {
    if (esInsumoSubReceta(insumo)) continue;

    const esEmpaque = esInsumoEmpaque(insumo);

    const demandaBase = Number((demandaBasePorInsumo.get(insumo.id) || 0).toFixed(2));
    const demandaConMargen = Number((demandaMargenPorInsumo.get(insumo.id) || 0).toFixed(2));
    const stockActual =
      typeof insumo.stockActual === 'number' && Number.isFinite(insumo.stockActual)
        ? Math.max(0, insumo.stockActual)
        : 0;
    const stockMinimo =
      typeof insumo.stockMinimo === 'number' && Number.isFinite(insumo.stockMinimo)
        ? Math.max(0, insumo.stockMinimo)
        : 0;

    const enQuiebreMinimo = stockMinimo > 0 && stockActual <= stockMinimo;
    const tieneDemanda = demandaConMargen > 0;

    if (!tieneDemanda && !enQuiebreMinimo) {
      continue;
    }

    const stockObjetivo = Number((demandaConMargen + stockMinimo).toFixed(2));
    const deficitDemanda = Math.max(0, Number((stockObjetivo - stockActual).toFixed(4)));
    const cantidadSugeridaComprar =
      deficitDemanda > 0 ? redondearCantidadCompra(deficitDemanda, insumo.unidad) : 0;

    const consumoDiarioPromedio =
      demandaConMargen > 0 ? Number((demandaConMargen / horizonteSeguro).toFixed(2)) : 0;
    const coberturaDias =
      consumoDiarioPromedio > 0
        ? Number((stockActual / consumoDiarioPromedio).toFixed(1))
        : null;

    let estadoCobertura: EstadoCoberturaInsumo = 'cubierto';
    if (cantidadSugeridaComprar > 0) {
      if (stockActual <= 0 || (coberturaDias !== null && coberturaDias < 1)) {
        estadoCobertura = 'critico';
      } else if (coberturaDias !== null && coberturaDias < horizonteSeguro * 0.65) {
        estadoCobertura = 'insuficiente';
      } else {
        estadoCobertura = 'ajustado';
      }
    } else if (coberturaDias !== null && coberturaDias < horizonteSeguro + 1) {
      estadoCobertura = 'ajustado';
    }

    const origenSugerencia: OrigenSugerenciaCompra =
      tieneDemanda && enQuiebreMinimo
        ? 'ambos'
        : tieneDemanda
          ? 'demanda_proyectada'
          : 'quiebre_minimo';

    // Resolución de Mejor Proveedor y Costo Unitario
    const comparativa = comparativasPrecios[insumo.id];
    const mejorOferta = comparativa?.mejorProveedor || null;
    const infoKardex = mapaUltimaCompraKardex.get(insumo.id);

    let proveedorSugeridoId: string | undefined;
    let proveedorSugeridoNombre = 'Por asignar proveedor';
    let proveedorSugeridoTelefono: string | undefined;
    let esMejorProveedorComparado = false;
    let costoUnitarioEstimadoCOP = 0;
    let ahorroPotencialUnitario = 0;
    let fuentePrecio: FuentePrecioPronostico = 'sin_costo';

    if (mejorOferta && mejorOferta.ultimoCostoCOP > 0) {
      const provMatch =
        (mejorOferta.proveedorId ? proveedorPorId.get(mejorOferta.proveedorId) : undefined) ||
        encontrarProveedorCoincidente(mejorOferta.proveedorNombre, proveedoresActivos);
      proveedorSugeridoId = provMatch?.id || mejorOferta.proveedorId;
      proveedorSugeridoNombre = provMatch?.nombre || mejorOferta.proveedorNombre;
      proveedorSugeridoTelefono = provMatch?.telefono;
      costoUnitarioEstimadoCOP = Math.round(mejorOferta.ultimoCostoCOP);
      esMejorProveedorComparado = true;
      ahorroPotencialUnitario = Math.max(0, comparativa?.ahorroPotencialUnitarioCOP || 0);
      fuentePrecio = 'mejor_comparador';
    } else {
      const provRefNombre = insumo.proveedor || infoKardex?.proveedorNombre;
      const provMatch = encontrarProveedorCoincidente(provRefNombre, proveedoresActivos);
      if (provMatch) {
        proveedorSugeridoId = provMatch.id;
        proveedorSugeridoNombre = provMatch.nombre;
        proveedorSugeridoTelefono = provMatch.telefono;
      } else if (provRefNombre && provRefNombre.trim()) {
        proveedorSugeridoNombre = provRefNombre.trim();
      }

      if (typeof insumo.costoUnitario === 'number' && insumo.costoUnitario > 0) {
        costoUnitarioEstimadoCOP = Math.round(insumo.costoUnitario);
        fuentePrecio = 'catalogo';
      } else if (infoKardex && infoKardex.costoUnitario > 0) {
        costoUnitarioEstimadoCOP = Math.round(infoKardex.costoUnitario);
        fuentePrecio = 'kardex';
      }
    }

    const subtotalEstimadoCOP = Math.round(cantidadSugeridaComprar * costoUnitarioEstimadoCOP);
    const ahorroEstimadoMejorProveedorCOP = Math.round(
      cantidadSugeridaComprar * ahorroPotencialUnitario
    );

    listaMercado.push({
      insumoId: insumo.id,
      insumoNombre: insumo.nombre,
      unidad: insumo.unidad || 'unidades',
      esEmpaque,
      demandaBase,
      demandaConMargen,
      consumoDiarioPromedio,
      stockActual,
      stockMinimo,
      stockObjetivo,
      deficitDemanda: Number(deficitDemanda.toFixed(2)),
      cantidadSugeridaComprar,
      coberturaDias,
      estadoCobertura,
      origenSugerencia,
      proveedorSugeridoId,
      proveedorSugeridoNombre,
      proveedorSugeridoTelefono,
      esMejorProveedorComparado,
      costoUnitarioEstimadoCOP,
      subtotalEstimadoCOP,
      ahorroEstimadoMejorProveedorCOP,
      fuentePrecio,
      usadoEnSubRecetas: usadoEnSubRecetasSet.has(insumo.id),
    });
  }

  const pesoCobertura: Record<EstadoCoberturaInsumo, number> = {
    critico: 0,
    insuficiente: 1,
    ajustado: 2,
    cubierto: 3,
  };

  listaMercado.sort((a, b) => {
    const diffEstado = pesoCobertura[a.estadoCobertura] - pesoCobertura[b.estadoCobertura];
    if (diffEstado !== 0) return diffEstado;
    if (b.subtotalEstimadoCOP !== a.subtotalEstimadoCOP) {
      return b.subtotalEstimadoCOP - a.subtotalEstimadoCOP;
    }
    return b.cantidadSugeridaComprar - a.cantidadSugeridaComprar;
  });

  // 9. Agrupar compras necesarias por Proveedor para emisión en 1 clic
  const gruposCompraPorProveedor = agruparListaMercadoPorProveedor(
    listaMercado,
    proveedoresActivos
  );

  // 10. Resumen Ejecutivo
  const ordenesProyectadasHorizonte = redondear1Decimal(
    diasHorizonte.reduce((sum, d) => sum + d.ordenesProyectadas, 0)
  );
  const unidadesProyectadasHorizonte = redondear1Decimal(
    diasHorizonte.reduce((sum, d) => sum + d.unidadesProyectadas, 0)
  );
  const ingresosProyectadosHorizonteCOP = diasHorizonte.reduce(
    (sum, d) => sum + d.ingresosProyectadosCOP,
    0
  );

  const diasConOrdenes = pronosticoSemanal.filter((d) => d.ordenesProyectadas > 0);
  const diaPicoProyectado =
    diasConOrdenes.length > 0
      ? diasConOrdenes.reduce((best, cur) =>
          cur.ordenesProyectadas > best.ordenesProyectadas ||
          (cur.ordenesProyectadas === best.ordenesProyectadas &&
            cur.ingresosProyectadosCOP > best.ingresosProyectadosCOP)
            ? cur
            : best
        )
      : null;

  const insumosConDeficit = listaMercado.filter((i) => i.cantidadSugeridaComprar > 0);
  const insumosCriticosCount = listaMercado.filter(
    (i) => i.estadoCobertura === 'critico' && i.cantidadSugeridaComprar > 0
  ).length;
  const presupuestoCompraTotalCOP = insumosConDeficit.reduce(
    (sum, i) => sum + i.subtotalEstimadoCOP,
    0
  );
  const ahorroEstimadoMejorProveedorCOP = insumosConDeficit.reduce(
    (sum, i) => sum + i.ahorroEstimadoMejorProveedorCOP,
    0
  );

  const resumen: ResumenPronosticoDemanda = {
    horizonteDias: horizonteSeguro,
    margenSeguridadPct: margenSeguro,
    incluirEmpaques,
    totalVentasHistoricas: ventasValidas.length,
    diasHistoricosConVentas: diasUnicosConVentas.size,
    nivelConfianza: evaluarNivelConfianza(ventasValidas.length, diasUnicosConVentas.size),
    direccionTendencia,
    tendenciaPct,
    factorTendencia,
    proporcionParaLlevarDomicilio,
    ordenesProyectadasHorizonte,
    unidadesProyectadasHorizonte,
    ingresosProyectadosHorizonteCOP,
    diaPicoProyectado,
    insumosEvaluadosCount: listaMercado.length,
    insumosConDeficitCount: insumosConDeficit.length,
    insumosCriticosCount,
    subRecetasARealizarCount: planProduccionSubRecetas.filter((s) => s.requiereProduccion)
      .length,
    presupuestoCompraTotalCOP,
    ahorroEstimadoMejorProveedorCOP,
  };

  return {
    generadoEnIso: hoyIso,
    resumen,
    pronosticoSemanal,
    planProduccionProductos,
    planProduccionSubRecetas,
    listaMercado,
    gruposCompraPorProveedor,
  };
}

/**
 * Agrupa los insumos con déficit de la lista de mercado por proveedor sugerido.
 */
export function agruparListaMercadoPorProveedor(
  listaMercado: ListaMercadoInsumo[],
  proveedores: Proveedor[] = []
): GrupoOrdenCompraPronostico[] {
  const proveedorPorId = new Map(proveedores.map((p) => [p.id, p]));
  const grupos = new Map<string, GrupoOrdenCompraPronostico>();

  for (const item of listaMercado) {
    if (item.cantidadSugeridaComprar <= 0) continue;

    const provMatch = item.proveedorSugeridoId
      ? proveedorPorId.get(item.proveedorSugeridoId)
      : encontrarProveedorCoincidente(item.proveedorSugeridoNombre, proveedores);

    const proveedorKey = provMatch
      ? `id:${provMatch.id}`
      : item.proveedorSugeridoNombre !== 'Por asignar proveedor'
        ? `nom:${normalizarClaveTexto(item.proveedorSugeridoNombre)}`
        : '__sin_proveedor__';

    if (!grupos.has(proveedorKey)) {
      grupos.set(proveedorKey, {
        proveedorKey,
        proveedorId: provMatch?.id || '',
        proveedorNombre: provMatch?.nombre || item.proveedorSugeridoNombre,
        proveedorTelefono: provMatch?.telefono || item.proveedorSugeridoTelefono,
        esProveedorCatalogo: Boolean(provMatch),
        incluyeMejorPrecioComparado: false,
        items: [],
        totalEstimadoCOP: 0,
        ahorroPotencialTotalCOP: 0,
        insumosCriticosCount: 0,
      });
    }

    const grupo = grupos.get(proveedorKey)!;
    grupo.items.push(item);
    grupo.totalEstimadoCOP += item.subtotalEstimadoCOP;
    grupo.ahorroPotencialTotalCOP += item.ahorroEstimadoMejorProveedorCOP;
    if (item.esMejorProveedorComparado) {
      grupo.incluyeMejorPrecioComparado = true;
    }
    if (item.estadoCobertura === 'critico') {
      grupo.insumosCriticosCount += 1;
    }
  }

  return Array.from(grupos.values()).sort((a, b) => {
    if (a.esProveedorCatalogo !== b.esProveedorCatalogo) {
      return a.esProveedorCatalogo ? -1 : 1;
    }
    if (b.insumosCriticosCount !== a.insumosCriticosCount) {
      return b.insumosCriticosCount - a.insumosCriticosCount;
    }
    return b.totalEstimadoCOP - a.totalEstimadoCOP;
  });
}

/**
 * Convierte ítems sugeridos de la lista de mercado al formato de Orden de Compra (`ItemOrdenCompra`).
 */
export function convertirGrupoPronosticoAItemsOrden(
  items: ListaMercadoInsumo[]
): ItemOrdenCompra[] {
  return items
    .filter((i) => i.cantidadSugeridaComprar > 0)
    .map((i) => {
      const cantidad = i.cantidadSugeridaComprar;
      const costo = Math.max(0, Math.round(i.costoUnitarioEstimadoCOP || 0));
      return {
        insumoId: i.insumoId,
        insumoNombre: i.insumoNombre,
        unidad: i.unidad,
        stockActualSnapshot: i.stockActual,
        stockMinimoSnapshot: i.stockMinimo,
        cantidadSolicitada: cantidad,
        costoUnitarioEstimado: costo,
        subtotalEstimado: Math.round(cantidad * costo),
      };
    });
}

function filaCsv(celdas: Array<string | number | null | undefined>): string {
  return celdas.map((c) => sanitizarCeldaCsv(c)).join(',');
}

/**
 * Genera el reporte completo en CSV (UTF-8 con BOM) de Pronóstico, Plan de Producción y Lista de Mercado.
 */
export function generarCsvPronosticoDemanda(
  resultado: ResultadoPronosticoDemanda,
  nombreNegocio: string = 'La Parada'
): string {
  const { resumen } = resultado;
  const lineas: string[] = [];

  lineas.push(filaCsv(['PRONÓSTICO DE DEMANDA, PRODUCCIÓN Y LISTA DE MERCADO', nombreNegocio]));
  lineas.push(filaCsv(['Fecha base', resultado.generadoEnIso]));
  lineas.push(filaCsv(['Horizonte (días)', resumen.horizonteDias]));
  lineas.push(filaCsv(['Margen de seguridad (%)', `${resumen.margenSeguridadPct}%`]));
  lineas.push(
    filaCsv([
      'Tendencia vs período previo',
      `${resumen.tendenciaPct > 0 ? '+' : ''}${resumen.tendenciaPct}% (${resumen.direccionTendencia})`,
    ])
  );
  lineas.push(filaCsv(['Confianza estadística', resumen.nivelConfianza]));
  lineas.push(filaCsv(['Pedidos proyectados horizonte', resumen.ordenesProyectadasHorizonte]));
  lineas.push(filaCsv(['Unidades proyectadas horizonte', resumen.unidadesProyectadasHorizonte]));
  lineas.push(filaCsv(['Ingresos proyectados (COP)', resumen.ingresosProyectadosHorizonteCOP]));
  lineas.push(filaCsv(['Presupuesto compra sugerido (COP)', resumen.presupuestoCompraTotalCOP]));
  lineas.push(
    filaCsv(['Ahorro estimado mejor proveedor (COP)', resumen.ahorroEstimadoMejorProveedorCOP])
  );
  lineas.push('');

  lineas.push(filaCsv(['PROYECCIÓN SEMANAL (7 DÍAS)']));
  lineas.push(
    filaCsv([
      'Fecha',
      'Día',
      'Pedidos Proy.',
      'Unidades Proy.',
      'Ingresos Proy. (COP)',
      'Horas Pico',
    ])
  );
  for (const dia of resultado.pronosticoSemanal) {
    const picos = dia.franjasPico.map((f) => `${f.horaLabel} (${f.ordenesProyectadas})`).join(' | ');
    lineas.push(
      filaCsv([
        dia.fechaIso,
        dia.diaLabel,
        dia.ordenesProyectadas,
        dia.unidadesProyectadas,
        dia.ingresosProyectadosCOP,
        picos || 'Sin datos',
      ])
    );
  }
  lineas.push('');

  lineas.push(filaCsv(['PLAN DE PRODUCCIÓN DIARIA / HORIZONTE (PLATOS Y COMBOS)']));
  lineas.push(
    filaCsv([
      'Producto / Combo',
      'Estación',
      'Prom. Diario',
      'Proy. Base',
      'Con Margen',
      'Preparables Stock',
      'Alcanza Stock',
    ])
  );
  for (const prod of resultado.planProduccionProductos) {
    lineas.push(
      filaCsv([
        prod.nombre,
        ESTACIONES_COCINA_META[prod.estacionCocina]?.shortLabel || prod.estacionCocina,
        prod.promedioDiarioHistorico,
        prod.unidadesProyectadasBase,
        prod.unidadesConMargen,
        prod.porcionesPreparablesStock ?? 'Sin receta',
        prod.alcanzaStockActual ? 'Sí' : 'Déficit',
      ])
    );
  }
  lineas.push('');

  if (resultado.planProduccionSubRecetas.length > 0) {
    lineas.push(filaCsv(['PLAN DE PREPARACIÓN DE SUB-RECETAS EN COCINA']));
    lineas.push(
      filaCsv([
        'Sub-Receta',
        'Unidad',
        'Demanda Proy.',
        'Stock Actual',
        'Déficit',
        'Lotes a Producir',
        'Cantidad a Producir',
      ])
    );
    for (const sub of resultado.planProduccionSubRecetas) {
      lineas.push(
        filaCsv([
          sub.nombre,
          sub.unidad,
          sub.demandaProyectada,
          sub.stockActual,
          sub.deficitCantidad,
          sub.lotesSugeridosProducir,
          sub.cantidadAProducir,
        ])
      );
    }
    lineas.push('');
  }

  lineas.push(filaCsv(['LISTA DE MERCADO INTELIGENTE (POR MEJOR PROVEEDOR)']));
  lineas.push(
    filaCsv([
      'Insumo',
      'Unidad',
      'Demanda c/ Margen',
      'Stock Actual',
      'Stock Mínimo',
      'Cobertura (días)',
      'Estado',
      'Cantidad a Comprar',
      'Proveedor Sugerido',
      'Mejor Precio Comparado',
      'Costo Unit. (COP)',
      'Subtotal (COP)',
      'Ahorro Estimado (COP)',
    ])
  );
  for (const item of resultado.listaMercado) {
    lineas.push(
      filaCsv([
        item.insumoNombre,
        item.unidad,
        item.demandaConMargen,
        item.stockActual,
        item.stockMinimo,
        item.coberturaDias ?? 'N/A',
        item.estadoCobertura,
        item.cantidadSugeridaComprar,
        item.proveedorSugeridoNombre,
        item.esMejorProveedorComparado ? 'Sí' : 'No',
        item.costoUnitarioEstimadoCOP,
        item.subtotalEstimadoCOP,
        item.ahorroEstimadoMejorProveedorCOP,
      ])
    );
  }

  return `\uFEFF${lineas.join('\n')}`;
}

export function descargarCsvPronosticoDemanda(
  resultado: ResultadoPronosticoDemanda,
  nombreNegocio: string = 'La Parada'
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const csv = generarCsvPronosticoDemanda(resultado, nombreNegocio);
  const slugNegocio = nombreNegocio
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `pronostico_compras_${slugNegocio || 'laparada'}_${resultado.generadoEnIso}.csv`;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  URL.revokeObjectURL(url);
}

/**
 * Genera el resumen accionable de lista de mercado y plan de producción para WhatsApp.
 */
export function generarResumenPronosticoWhatsApp(
  resultado: ResultadoPronosticoDemanda,
  nombreNegocio: string = 'La Parada'
): string {
  const { resumen } = resultado;
  const lineas: string[] = [
    `📈 *Pronóstico y Lista de Mercado — ${nombreNegocio}*`,
    `🗓️ Horizonte: *${resumen.horizonteDias} día(s)* (Margen +${resumen.margenSeguridadPct}%)`,
    `🛒 Demanda estimada: *${resumen.ordenesProyectadasHorizonte} pedidos* (${formatCOP(resumen.ingresosProyectadosHorizonteCOP)})`,
  ];

  if (resumen.diaPicoProyectado) {
    lineas.push(
      `🔥 Día pico: *${resumen.diaPicoProyectado.diaLabel}* (~${resumen.diaPicoProyectado.ordenesProyectadas} pedidos)`
    );
  }

  const pendientesCompra = resultado.listaMercado.filter((i) => i.cantidadSugeridaComprar > 0);
  if (pendientesCompra.length > 0) {
    lineas.push('');
    lineas.push(`🛍️ *Top Insumos a Comprar (${pendientesCompra.length} total):*`);
    for (const item of pendientesCompra.slice(0, 8)) {
      const icono = item.estadoCobertura === 'critico' ? '🔴' : '🟡';
      const mejorTag = item.esMejorProveedorComparado ? ' ⭐Mejor' : '';
      lineas.push(
        `${icono} *${item.insumoNombre}*: ${item.cantidadSugeridaComprar} ${item.unidad} · ${item.proveedorSugeridoNombre}${mejorTag} (${formatCOP(item.subtotalEstimadoCOP)})`
      );
    }
    lineas.push(`💰 *Presupuesto Total:* ${formatCOP(resumen.presupuestoCompraTotalCOP)}`);
    if (resumen.ahorroEstimadoMejorProveedorCOP > 0) {
      lineas.push(
        `✨ *Ahorro con Mejor Proveedor:* ${formatCOP(resumen.ahorroEstimadoMejorProveedorCOP)}`
      );
    }
  } else {
    lineas.push('');
    lineas.push('✅ Stock de bodega cubierto para el horizonte seleccionado.');
  }

  return lineas.join('\n');
}

export function construirUrlWhatsAppPronostico(
  resultado: ResultadoPronosticoDemanda,
  nombreNegocio: string = 'La Parada'
): string {
  const texto = generarResumenPronosticoWhatsApp(resultado, nombreNegocio);
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}
