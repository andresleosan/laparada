import type {
  AnaliticaTiemposServicio,
  CatalogoCocinaRef,
  CeldaMapaCalor,
  Combo,
  CuelloBotellaOperativo,
  DiaSemanaIndex,
  Domicilio,
  EstacionCocina,
  EstadoEstacionRendimiento,
  EstadoSaludSla,
  NivelRefuerzoTurno,
  Producto,
  RecomendacionRefuerzoTurno,
  RendimientoEstacionKds,
  RendimientoProductoKds,
  ResumenRendimientoTurnoKds,
  TiemposComandaMedidos,
  Venta,
} from '@/types';
import { formatCOP } from './formatCOP';
import { toValidAdminDate } from './adminAnalytics';
import { getCanalComandaBadge, timestampToMillis } from './kitchenKds';
import {
  calcularTiempoObjetivoComanda,
  construirCatalogoCocinaLookup,
  ESTACIONES_COCINA_META,
  ESTACIONES_COCINA_ORDEN,
  resolverEstacionItem,
  resolverTiempoPreparacionItem,
} from './estacionesCocinaUtils';

export const MAX_DURACION_VALIDA_MIN = 480;
export const SLA_ENTREGA_DEFAULT_MIN = 35;

export const DIAS_SEMANA_META: Array<{
  diaIndex: DiaSemanaIndex;
  label: string;
  corto: string;
}> = [
  { diaIndex: 0, label: 'Lunes', corto: 'Lun' },
  { diaIndex: 1, label: 'Martes', corto: 'Mar' },
  { diaIndex: 2, label: 'Miércoles', corto: 'Mié' },
  { diaIndex: 3, label: 'Jueves', corto: 'Jue' },
  { diaIndex: 4, label: 'Viernes', corto: 'Vie' },
  { diaIndex: 5, label: 'Sábado', corto: 'Sáb' },
  { diaIndex: 6, label: 'Domingo', corto: 'Dom' },
];

export function redondear1Decimal(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 10) / 10;
}

export function formatearMinutosLegibles(min: number | null | undefined): string {
  if (min === null || min === undefined || !Number.isFinite(min)) return '--';
  if (min < 1) return '< 1m';
  if (min < 60) return `${redondear1Decimal(min)}m`;
  const horas = Math.floor(min / 60);
  const resto = Math.round(min % 60);
  return resto > 0 ? `${horas}h ${resto}m` : `${horas}h`;
}

export function calcularPercentil(valores: number[], p: number): number | null {
  const validos = valores.filter((v) => Number.isFinite(v) && v >= 0).sort((a, b) => a - b);
  if (validos.length === 0) return null;
  const pct = Math.min(1, Math.max(0, p));
  const idx = Math.ceil(validos.length * pct) - 1;
  const clampedIdx = Math.min(validos.length - 1, Math.max(0, idx));
  return redondear1Decimal(validos[clampedIdx]);
}

function promedioLista(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const suma = valores.reduce((acc, v) => acc + v, 0);
  return redondear1Decimal(suma / valores.length);
}

function toDiaSemanaIndex(date: Date): DiaSemanaIndex {
  const jsDay = date.getDay(); // 0 = Domingo, 1 = Lunes ... 6 = Sábado
  return (jsDay === 0 ? 6 : jsDay - 1) as DiaSemanaIndex;
}

function extraerFechaDate(valor: unknown): Date | null {
  const fromAdmin = toValidAdminDate(valor);
  if (fromAdmin) return fromAdmin;
  const ms = timestampToMillis(valor, Number.NaN);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  return Number.isFinite(d.getTime()) ? d : null;
}

function calcularMinutosValidos(inicioMs: number, finMs: number): number | null {
  if (!Number.isFinite(inicioMs) || !Number.isFinite(finMs)) return null;
  const diffMin = (finMs - inicioMs) / 60000;
  if (diffMin < 0 || diffMin > MAX_DURACION_VALIDA_MIN) return null;
  return redondear1Decimal(diffMin);
}

function resolverEstacionPrincipalComanda(
  comanda: Pick<Domicilio, 'items'>,
  catalogoLookup?: Map<string, CatalogoCocinaRef>
): EstacionCocina {
  const items = comanda.items || [];
  if (items.length === 0) return 'general';
  let estacionGanadora: EstacionCocina = 'general';
  let mayorTiempo = -1;
  for (const item of items) {
    const est = resolverEstacionItem(item, catalogoLookup);
    const tiempo = resolverTiempoPreparacionItem(item, catalogoLookup);
    if (tiempo > mayorTiempo) {
      mayorTiempo = tiempo;
      estacionGanadora = est;
    }
  }
  return estacionGanadora;
}

/**
 * Mide los tiempos reales de cada etapa de una comanda KDS / domicilio.
 */
export function medirTiemposComanda(
  comanda: Domicilio,
  catalogoLookup?: Map<string, CatalogoCocinaRef>
): TiemposComandaMedidos {
  const creadoMs = timestampToMillis(comanda.creadoEn, Number.NaN);
  const enPrepMs = timestampToMillis(comanda.enPreparacionEn, Number.NaN);
  const listoCocinaMs = timestampToMillis(comanda.listoCocinaEn, Number.NaN);
  const entregadoMs = timestampToMillis(comanda.entregadoEn, Number.NaN);
  const actualizadoMs = timestampToMillis(comanda.actualizadoEn, Number.NaN);

  const tiempoObjetivoMin = calcularTiempoObjetivoComanda(comanda, catalogoLookup);
  const estacionPrincipal = resolverEstacionPrincipalComanda(comanda, catalogoLookup);

  const tieneMarcasKdsExactas =
    Number.isFinite(creadoMs) &&
    Number.isFinite(listoCocinaMs) &&
    listoCocinaMs >= creadoMs;

  const tiempoEsperaColaMin =
    Number.isFinite(creadoMs) && Number.isFinite(enPrepMs)
      ? calcularMinutosValidos(creadoMs, enPrepMs)
      : null;

  let tiempoCocinaMin: number | null = null;
  if (Number.isFinite(creadoMs)) {
    if (Number.isFinite(listoCocinaMs)) {
      const inicioCocinaMs =
        Number.isFinite(enPrepMs) && enPrepMs >= creadoMs && enPrepMs <= listoCocinaMs
          ? enPrepMs
          : creadoMs;
      tiempoCocinaMin = calcularMinutosValidos(inicioCocinaMs, listoCocinaMs);
    } else if (comanda.estado === 'en_camino' && Number.isFinite(actualizadoMs)) {
      tiempoCocinaMin = calcularMinutosValidos(creadoMs, actualizadoMs);
    } else if (comanda.estado === 'entregado') {
      const finFallbackMs = Number.isFinite(entregadoMs) ? entregadoMs : actualizadoMs;
      tiempoCocinaMin = calcularMinutosValidos(creadoMs, finFallbackMs);
    }
  }

  const tiempoDespachoMin =
    Number.isFinite(listoCocinaMs) && Number.isFinite(entregadoMs)
      ? calcularMinutosValidos(listoCocinaMs, entregadoMs)
      : null;

  let tiempoCicloTotalMin: number | null = null;
  if (Number.isFinite(creadoMs)) {
    if (comanda.estado === 'entregado' && Number.isFinite(entregadoMs)) {
      tiempoCicloTotalMin = calcularMinutosValidos(creadoMs, entregadoMs);
    } else if (comanda.estado === 'en_camino') {
      const finListoMs = Number.isFinite(listoCocinaMs) ? listoCocinaMs : actualizadoMs;
      tiempoCicloTotalMin = calcularMinutosValidos(creadoMs, finListoMs);
    } else if (comanda.estado === 'entregado' && Number.isFinite(actualizadoMs)) {
      tiempoCicloTotalMin = calcularMinutosValidos(creadoMs, actualizadoMs);
    }
  }

  const cumpleSlaCocina =
    tiempoCocinaMin !== null ? tiempoCocinaMin <= tiempoObjetivoMin : null;
  const objetivoEntregaMin =
    comanda.tiempoEstimadoMin && comanda.tiempoEstimadoMin > 0
      ? comanda.tiempoEstimadoMin
      : SLA_ENTREGA_DEFAULT_MIN;
  const cumpleSlaEntrega =
    tiempoCicloTotalMin !== null && comanda.estado === 'entregado'
      ? tiempoCicloTotalMin <= objetivoEntregaMin
      : null;

  return {
    comandaId: comanda.id,
    origen: comanda.origen || 'pos',
    estado: comanda.estado,
    tiempoObjetivoMin,
    tiempoEsperaColaMin,
    tiempoCocinaMin,
    tiempoDespachoMin,
    tiempoCicloTotalMin,
    cumpleSlaCocina,
    cumpleSlaEntrega,
    estacionPrincipal,
    tieneMarcasKdsExactas,
  };
}

function determinarEstadoSaludSla(tasaPct: number | null): EstadoSaludSla {
  if (tasaPct === null) return 'sin_datos';
  if (tasaPct >= 85) return 'optimo';
  if (tasaPct >= 70) return 'atencion';
  return 'critico';
}

function determinarEstadoEstacion(
  comandasCount: number,
  tasaSlaPct: number | null,
  desviacionMin: number | null
): EstadoEstacionRendimiento {
  if (comandasCount === 0 || tasaSlaPct === null) return 'sin_datos';
  if (tasaSlaPct < 75 || (desviacionMin !== null && desviacionMin > 2)) {
    return 'cuello_botella';
  }
  if (tasaSlaPct < 88 || (desviacionMin !== null && desviacionMin > 0)) {
    return 'atencion';
  }
  return 'optimo';
}

function calcularHorasVisibles(celdas: CeldaMapaCalor[]): number[] {
  const horasActivas = celdas
    .filter((c) => c.ordenes > 0 || c.comandasKds > 0)
    .map((c) => c.hora);

  if (horasActivas.length === 0) {
    return Array.from({ length: 11 }, (_, idx) => 12 + idx);
  }

  const minHora = Math.min(...horasActivas, 11);
  const maxHora = Math.max(...horasActivas, 22);
  const horas: number[] = [];
  for (let h = minHora; h <= maxHora; h += 1) {
    horas.push(h);
  }
  return horas;
}

function sugerirRolPorEstacion(estacion: EstacionCocina | null): string {
  switch (estacion) {
    case 'fritura':
      return 'Cocinero de Apoyo · Fritura';
    case 'plancha':
      return 'Parrillero de Refuerzo · Plancha';
    case 'bebidas_barra':
      return 'Auxiliar de Barra y Bebidas';
    case 'armado':
      return 'Auxiliar de Armado y Empaque';
    default:
      return 'Refuerzo Operativo de Cocina / Despacho';
  }
}

export interface CalcularAnaliticaTiemposParams {
  domicilios: Domicilio[];
  ventas: Venta[];
  productos?: Producto[];
  combos?: Combo[];
  etiquetaPeriodo?: string;
}

interface AcumuladorCelda {
  ordenes: number;
  ingresosCOP: number;
  unidades: number;
  tiemposCocina: number[];
  estacionesConteo: Record<EstacionCocina, number>;
}

function crearEstacionesConteoVacio(): Record<EstacionCocina, number> {
  return {
    fritura: 0,
    plancha: 0,
    bebidas_barra: 0,
    armado: 0,
    general: 0,
  };
}

/**
 * Calcula toda la analítica de tiempos de servicio, mapa de calor Día × Hora,
 * rendimiento por estación y producto, cuellos de botella y recomendaciones de refuerzo.
 */
export function calcularAnaliticaTiemposServicio({
  domicilios,
  ventas,
  productos = [],
  combos = [],
  etiquetaPeriodo = 'Período activo',
}: CalcularAnaliticaTiemposParams): AnaliticaTiemposServicio {
  const catalogoLookup = construirCatalogoCocinaLookup(productos, combos);
  const ventasValidas = ventas.filter((v) => v.estado !== 'anulada');

  // Inicializar matriz 7 días × 24 horas
  const matriz = new Map<string, AcumuladorCelda>();
  for (const dia of DIAS_SEMANA_META) {
    for (let hora = 0; hora < 24; hora += 1) {
      matriz.set(`${dia.diaIndex}-${hora}`, {
        ordenes: 0,
        ingresosCOP: 0,
        unidades: 0,
        tiemposCocina: [],
        estacionesConteo: crearEstacionesConteoVacio(),
      });
    }
  }

  // Poblar órdenes e ingresos desde ventas válidas
  for (const venta of ventasValidas) {
    const fecha = extraerFechaDate(venta.fecha);
    if (!fecha) continue;
    const diaIdx = toDiaSemanaIndex(fecha);
    const hora = fecha.getHours();
    const acc = matriz.get(`${diaIdx}-${hora}`);
    if (!acc) continue;

    acc.ordenes += 1;
    acc.ingresosCOP += Number.isFinite(venta.total) ? Math.max(0, venta.total) : 0;
    for (const item of venta.items || []) {
      acc.unidades += Number.isFinite(item.cantidad) ? Math.max(0, item.cantidad) : 0;
      const est = resolverEstacionItem(item, catalogoLookup);
      acc.estacionesConteo[est] += 1;
    }
  }

  // Acumuladores de KDS por comanda
  const tiemposCola: number[] = [];
  const tiemposCocina: number[] = [];
  const tiemposDespacho: number[] = [];
  const tiemposCicloTotal: number[] = [];
  const objetivosComandas: number[] = [];

  let comandasConMarcasExactas = 0;
  let comandasEnSla = 0;
  let comandasExcedidas = 0;
  let entregasEnSla = 0;
  let entregasEvaluadas = 0;

  // Acumuladores por estación
  const estacionesStats = new Map<
    EstacionCocina,
    {
      tiempos: number[];
      objetivos: number[];
      unidades: number;
      enSla: number;
      excedidas: number;
    }
  >();
  for (const est of ESTACIONES_COCINA_ORDEN) {
    estacionesStats.set(est, {
      tiempos: [],
      objetivos: [],
      unidades: 0,
      enSla: 0,
      excedidas: 0,
    });
  }

  // Acumuladores por producto
  const productosStats = new Map<
    string,
    {
      referenciaKey: string;
      nombre: string;
      estacion: EstacionCocina;
      unidadesTotal: number;
      tiempos: number[];
      objetivoMin: number;
      enSla: number;
      evaluadas: number;
    }
  >();

  // Acumuladores por canal
  const canalStats = new Map<
    string,
    { comandas: number; tiempos: number[]; enSla: number; evaluadas: number }
  >();

  for (const comanda of domicilios) {
    const medido = medirTiemposComanda(comanda, catalogoLookup);
    objetivosComandas.push(medido.tiempoObjetivoMin);
    if (medido.tieneMarcasKdsExactas) comandasConMarcasExactas += 1;
    if (medido.tiempoEsperaColaMin !== null) tiemposCola.push(medido.tiempoEsperaColaMin);
    if (medido.tiempoCocinaMin !== null) tiemposCocina.push(medido.tiempoCocinaMin);
    if (medido.tiempoDespachoMin !== null) tiemposDespacho.push(medido.tiempoDespachoMin);
    if (medido.tiempoCicloTotalMin !== null) tiemposCicloTotal.push(medido.tiempoCicloTotalMin);

    if (medido.cumpleSlaCocina === true) comandasEnSla += 1;
    if (medido.cumpleSlaCocina === false) comandasExcedidas += 1;

    if (medido.cumpleSlaEntrega !== null) {
      entregasEvaluadas += 1;
      if (medido.cumpleSlaEntrega) entregasEnSla += 1;
    }

    // Ubicar en mapa de calor
    const fechaComanda = extraerFechaDate(comanda.creadoEn);
    if (fechaComanda) {
      const diaIdx = toDiaSemanaIndex(fechaComanda);
      const hora = fechaComanda.getHours();
      const acc = matriz.get(`${diaIdx}-${hora}`);
      if (acc) {
        if (!comanda.ventaId) {
          acc.ordenes += 1;
          acc.ingresosCOP += Number.isFinite(comanda.total) ? Math.max(0, comanda.total) : 0;
          for (const item of comanda.items || []) {
            acc.unidades += Number.isFinite(item.cantidad) ? Math.max(0, item.cantidad) : 0;
            const est = resolverEstacionItem(item, catalogoLookup);
            acc.estacionesConteo[est] += 1;
          }
        }
        if (medido.tiempoCocinaMin !== null) {
          acc.tiemposCocina.push(medido.tiempoCocinaMin);
        }
      }
    }

    // Canal
    const canalMeta = getCanalComandaBadge(medido.origen);
    const canalAcc = canalStats.get(canalMeta.label) || {
      comandas: 0,
      tiempos: [],
      enSla: 0,
      evaluadas: 0,
    };
    canalAcc.comandas += 1;
    if (medido.tiempoCocinaMin !== null) {
      canalAcc.tiempos.push(medido.tiempoCocinaMin);
      canalAcc.evaluadas += 1;
      if (medido.cumpleSlaCocina) canalAcc.enSla += 1;
    }
    canalStats.set(canalMeta.label, canalAcc);

    // Estaciones presentes en la comanda
    const estacionesEnComanda = new Set<EstacionCocina>();
    for (const item of comanda.items || []) {
      const est = resolverEstacionItem(item, catalogoLookup);
      const estStats = estacionesStats.get(est);
      const cantidad = Number.isFinite(item.cantidad) ? Math.max(0, item.cantidad) : 0;
      if (estStats) {
        estStats.unidades += cantidad;
      }
      estacionesEnComanda.add(est);

      const nombre = (item.nombre || 'Ítem sin nombre').trim();
      const refKey = item.referenciaId?.trim() || nombre.toLowerCase();
      const objetivoItem = resolverTiempoPreparacionItem(item, catalogoLookup);
      const prodAcc = productosStats.get(refKey) || {
        referenciaKey: refKey,
        nombre,
        estacion: est,
        unidadesTotal: 0,
        tiempos: [],
        objetivoMin: objetivoItem,
        enSla: 0,
        evaluadas: 0,
      };
      prodAcc.unidadesTotal += cantidad;
      if (medido.tiempoCocinaMin !== null) {
        prodAcc.tiempos.push(medido.tiempoCocinaMin);
        prodAcc.evaluadas += 1;
        if (medido.tiempoCocinaMin <= objetivoItem) {
          prodAcc.enSla += 1;
        }
      }
      productosStats.set(refKey, prodAcc);
    }

    for (const est of estacionesEnComanda) {
      const estStats = estacionesStats.get(est);
      if (!estStats || medido.tiempoCocinaMin === null) continue;
      estStats.tiempos.push(medido.tiempoCocinaMin);
      estStats.objetivos.push(medido.tiempoObjetivoMin);
      if (medido.tiempoCocinaMin <= medido.tiempoObjetivoMin) {
        estStats.enSla += 1;
      } else {
        estStats.excedidas += 1;
      }
    }
  }

  // Normalizar celdas del mapa de calor
  let maxOrdenes = 0;
  let maxIngresos = 0;
  let maxTiempoCocina = 0;

  matriz.forEach((acc) => {
    if (acc.ordenes > maxOrdenes) maxOrdenes = acc.ordenes;
    if (acc.ingresosCOP > maxIngresos) maxIngresos = acc.ingresosCOP;
    const prom = promedioLista(acc.tiemposCocina);
    if (prom !== null && prom > maxTiempoCocina) maxTiempoCocina = prom;
  });

  const mapaCalor: CeldaMapaCalor[] = [];
  for (const dia of DIAS_SEMANA_META) {
    for (let hora = 0; hora < 24; hora += 1) {
      const acc = matriz.get(`${dia.diaIndex}-${hora}`)!;
      const tiempoCocinaProm = promedioLista(acc.tiemposCocina);
      let estacionDominante: EstacionCocina | null = null;
      let maxEstConteo = 0;
      for (const est of ESTACIONES_COCINA_ORDEN) {
        if (acc.estacionesConteo[est] > maxEstConteo) {
          maxEstConteo = acc.estacionesConteo[est];
          estacionDominante = est;
        }
      }

      mapaCalor.push({
        diaIndex: dia.diaIndex,
        diaLabel: dia.label,
        diaCorto: dia.corto,
        hora,
        horaLabel: `${String(hora).padStart(2, '0')}:00`,
        ordenes: acc.ordenes,
        ingresosCOP: Math.round(acc.ingresosCOP),
        unidades: acc.unidades,
        comandasKds: acc.tiemposCocina.length,
        tiempoCocinaPromedioMin: tiempoCocinaProm,
        intensidadOrdenes: maxOrdenes > 0 ? redondear1Decimal(acc.ordenes / maxOrdenes) : 0,
        intensidadIngresos:
          maxIngresos > 0 ? redondear1Decimal(acc.ingresosCOP / maxIngresos) : 0,
        intensidadTiempo:
          maxTiempoCocina > 0 && tiempoCocinaProm !== null
            ? redondear1Decimal(tiempoCocinaProm / maxTiempoCocina)
            : 0,
        estacionDominante,
      });
    }
  }

  const horasVisibles = calcularHorasVisibles(mapaCalor);

  const celdasConOrdenes = mapaCalor.filter((c) => c.ordenes > 0);
  const horaPicoPrincipal =
    celdasConOrdenes.length > 0
      ? celdasConOrdenes.reduce((best, cur) =>
          cur.ordenes > best.ordenes ||
          (cur.ordenes === best.ordenes && cur.ingresosCOP > best.ingresosCOP)
            ? cur
            : best
        )
      : null;

  const diaTotals = DIAS_SEMANA_META.map((dia) => {
    const celdasDia = mapaCalor.filter((c) => c.diaIndex === dia.diaIndex);
    return {
      diaIndex: dia.diaIndex,
      diaLabel: dia.label,
      ordenes: celdasDia.reduce((s, c) => s + c.ordenes, 0),
      ingresosCOP: celdasDia.reduce((s, c) => s + c.ingresosCOP, 0),
    };
  });
  const diaMasFuerteCandidate = diaTotals.reduce((best, cur) =>
    cur.ordenes > best.ordenes ? cur : best
  );
  const diaMasFuerte = diaMasFuerteCandidate.ordenes > 0 ? diaMasFuerteCandidate : null;

  // Rendimiento por estación
  const rendimientoEstaciones: RendimientoEstacionKds[] = ESTACIONES_COCINA_ORDEN.map(
    (est) => {
      const meta = ESTACIONES_COCINA_META[est];
      const st = estacionesStats.get(est)!;
      const comandasCount = st.tiempos.length;
      const tiempoPromedioMin = promedioLista(st.tiempos);
      const tiempoP90Min = calcularPercentil(st.tiempos, 0.9);
      const tiempoObjetivoPromedioMin =
        promedioLista(st.objetivos) ?? meta.tiempoDefaultMin;
      const desviacionMin =
        tiempoPromedioMin !== null
          ? redondear1Decimal(tiempoPromedioMin - tiempoObjetivoPromedioMin)
          : null;
      const tasaCumplimientoSlaPct =
        comandasCount > 0 ? Math.round((st.enSla / comandasCount) * 100) : null;

      return {
        estacion: est,
        label: meta.label,
        shortLabel: meta.shortLabel,
        emoji: meta.emoji,
        comandasCount,
        unidadesTotal: st.unidades,
        tiempoPromedioMin,
        tiempoP90Min,
        tiempoObjetivoPromedioMin,
        desviacionMin,
        tasaCumplimientoSlaPct,
        comandasEnSla: st.enSla,
        comandasExcedidas: st.excedidas,
        estado: determinarEstadoEstacion(
          comandasCount,
          tasaCumplimientoSlaPct,
          desviacionMin
        ),
      };
    }
  );

  // Rendimiento por producto (Top 12)
  const rendimientoProductos: RendimientoProductoKds[] = Array.from(
    productosStats.values()
  )
    .map((p) => {
      const tiempoPromedioMin = promedioLista(p.tiempos);
      const desviacionMin =
        tiempoPromedioMin !== null
          ? redondear1Decimal(tiempoPromedioMin - p.objetivoMin)
          : null;
      const tasaCumplimientoSlaPct =
        p.evaluadas > 0 ? Math.round((p.enSla / p.evaluadas) * 100) : null;
      const esCuelloBotella =
        p.evaluadas >= 2 &&
        ((desviacionMin !== null && desviacionMin > 2) ||
          (tasaCumplimientoSlaPct !== null && tasaCumplimientoSlaPct < 75));

      return {
        referenciaKey: p.referenciaKey,
        nombre: p.nombre,
        estacion: p.estacion,
        unidadesTotal: p.unidadesTotal,
        comandasCount: p.evaluadas,
        tiempoObjetivoMin: p.objetivoMin,
        tiempoPromedioMin,
        desviacionMin,
        tasaCumplimientoSlaPct,
        esCuelloBotella,
      };
    })
    .filter((p) => p.comandasCount > 0 || p.unidadesTotal > 0)
    .sort((a, b) => {
      if (a.esCuelloBotella !== b.esCuelloBotella) return a.esCuelloBotella ? -1 : 1;
      const devA = a.desviacionMin ?? -999;
      const devB = b.desviacionMin ?? -999;
      if (devB !== devA) return devB - devA;
      return b.unidadesTotal - a.unidadesTotal;
    })
    .slice(0, 12);

  // KPIs globales de tiempos
  const comandasEvaluadasSla = comandasEnSla + comandasExcedidas;
  const tasaCumplimientoSlaCocinaPct =
    comandasEvaluadasSla > 0
      ? Math.round((comandasEnSla / comandasEvaluadasSla) * 100)
      : null;
  const tasaCumplimientoSlaEntregaPct =
    entregasEvaluadas > 0 ? Math.round((entregasEnSla / entregasEvaluadas) * 100) : null;

  const tiempoEsperaColaPromedioMin = promedioLista(tiemposCola);
  const tiempoCocinaPromedioMin = promedioLista(tiemposCocina);
  const tiempoCocinaP90Min = calcularPercentil(tiemposCocina, 0.9);
  const tiempoObjetivoPromedioMin = promedioLista(objetivosComandas) ?? 10;
  const tiempoDespachoPromedioMin = promedioLista(tiemposDespacho);
  const tiempoCicloTotalPromedioMin = promedioLista(tiemposCicloTotal);

  // Detección de cuellos de botella
  const cuellosBotella = detectarCuellosDeBotella({
    rendimientoEstaciones,
    rendimientoProductos,
    tiempoEsperaColaPromedioMin,
    tiempoDespachoPromedioMin,
    tasaCumplimientoSlaEntregaPct,
    mapaCalor,
    tiempoObjetivoPromedioMin,
  });

  // Recomendaciones de refuerzo de turno
  const recomendacionesRefuerzo = generarRecomendacionesRefuerzo(mapaCalor, cuellosBotella);

  const distribucionPorCanal = Array.from(canalStats.entries())
    .map(([canal, st]) => ({
      canal,
      comandas: st.comandas,
      tiempoPromedioMin: promedioLista(st.tiempos),
      tasaSlaPct: st.evaluadas > 0 ? Math.round((st.enSla / st.evaluadas) * 100) : null,
    }))
    .sort((a, b) => b.comandas - a.comandas);

  return {
    etiquetaPeriodo,
    totalVentasAnalizadas: ventasValidas.length,
    totalComandasAnalizadas: domicilios.length,
    comandasConTiempoCocina: tiemposCocina.length,
    comandasConTiempoTotal: tiemposCicloTotal.length,
    comandasConMarcasExactas,
    tiempoEsperaColaPromedioMin,
    tiempoCocinaPromedioMin,
    tiempoCocinaP90Min,
    tiempoObjetivoPromedioMin,
    tiempoDespachoPromedioMin,
    tiempoCicloTotalPromedioMin,
    tasaCumplimientoSlaCocinaPct,
    tasaCumplimientoSlaEntregaPct,
    comandasEnSla,
    comandasExcedidas,
    estadoSaludSla: determinarEstadoSaludSla(tasaCumplimientoSlaCocinaPct),
    horasVisibles,
    mapaCalor,
    horaPicoPrincipal,
    diaMasFuerte,
    rendimientoEstaciones,
    rendimientoProductos,
    cuellosBotella,
    recomendacionesRefuerzo,
    distribucionPorCanal,
  };
}

function detectarCuellosDeBotella(params: {
  rendimientoEstaciones: RendimientoEstacionKds[];
  rendimientoProductos: RendimientoProductoKds[];
  tiempoEsperaColaPromedioMin: number | null;
  tiempoDespachoPromedioMin: number | null;
  tasaCumplimientoSlaEntregaPct: number | null;
  mapaCalor: CeldaMapaCalor[];
  tiempoObjetivoPromedioMin: number;
}): CuelloBotellaOperativo[] {
  const hallazgos: CuelloBotellaOperativo[] = [];

  for (const est of params.rendimientoEstaciones) {
    if (est.comandasCount < 2) continue;
    if (est.estado === 'cuello_botella') {
      hallazgos.push({
        id: `estacion-${est.estacion}`,
        tipo: 'estacion',
        severidad:
          (est.tasaCumplimientoSlaPct !== null && est.tasaCumplimientoSlaPct < 60) ||
          (est.desviacionMin !== null && est.desviacionMin >= 5)
            ? 'critica'
            : 'alta',
        titulo: `Cuello de botella en ${est.label}`,
        descripcion: `Promedio real de ${formatearMinutosLegibles(est.tiempoPromedioMin)} frente a objetivo de ${est.tiempoObjetivoPromedioMin}m (P90: ${formatearMinutosLegibles(est.tiempoP90Min)}).`,
        metricaClave: `SLA ${est.tasaCumplimientoSlaPct ?? 0}% · +${est.desviacionMin ?? 0}m`,
        accionSugerida: `Asignar apoyo de mise-en-place o segundo operador en ${est.shortLabel} durante horas pico.`,
        estacion: est.estacion,
      });
    } else if (est.estado === 'atencion') {
      hallazgos.push({
        id: `estacion-atencion-${est.estacion}`,
        tipo: 'estacion',
        severidad: 'media',
        titulo: `Demora moderada en ${est.label}`,
        descripcion: `Cumplimiento SLA de ${est.tasaCumplimientoSlaPct ?? 0}% en ${est.comandasCount} comandas.`,
        metricaClave: `${formatearMinutosLegibles(est.tiempoPromedioMin)} prom.`,
        accionSugerida: `Revisar tiempos de pre-cocción o balancear ítems hacia otra línea.`,
        estacion: est.estacion,
      });
    }
  }

  for (const prod of params.rendimientoProductos.filter((p) => p.esCuelloBotella).slice(0, 2)) {
    hallazgos.push({
      id: `producto-${prod.referenciaKey}`,
      tipo: 'producto',
      severidad: prod.desviacionMin !== null && prod.desviacionMin >= 5 ? 'alta' : 'media',
      titulo: `Plato lento: ${prod.nombre}`,
      descripcion: `Registra ${formatearMinutosLegibles(prod.tiempoPromedioMin)} promedio vs objetivo de ${prod.tiempoObjetivoMin}m (${prod.unidadesTotal} uds).`,
      metricaClave: `+${prod.desviacionMin ?? 0}m · SLA ${prod.tasaCumplimientoSlaPct ?? 0}%`,
      accionSugerida: `Pre-porcionar insumos o ajustar tiempo objetivo en catálogo (${ESTACIONES_COCINA_META[prod.estacion].shortLabel}).`,
      estacion: prod.estacion,
    });
  }

  if (
    params.tiempoEsperaColaPromedioMin !== null &&
    params.tiempoEsperaColaPromedioMin > 5
  ) {
    hallazgos.push({
      id: 'cola-inicio',
      tipo: 'cola',
      severidad: params.tiempoEsperaColaPromedioMin >= 10 ? 'critica' : 'alta',
      titulo: 'Demora al iniciar comandas en cola',
      descripcion: `Los pedidos esperan ${formatearMinutosLegibles(params.tiempoEsperaColaPromedioMin)} en promedio antes de pasar a "En Cocina".`,
      metricaClave: `${formatearMinutosLegibles(params.tiempoEsperaColaPromedioMin)} espera`,
      accionSugerida:
        'Activar alerta sonora KDS y asignar responsable de recepción/cantado de comandas.',
    });
  }

  if (
    (params.tiempoDespachoPromedioMin !== null && params.tiempoDespachoPromedioMin > 18) ||
    (params.tasaCumplimientoSlaEntregaPct !== null &&
      params.tasaCumplimientoSlaEntregaPct < 80)
  ) {
    hallazgos.push({
      id: 'despacho-ruta',
      tipo: 'despacho',
      severidad:
        params.tasaCumplimientoSlaEntregaPct !== null &&
        params.tasaCumplimientoSlaEntregaPct < 65
          ? 'critica'
          : 'alta',
      titulo: 'Retraso en despacho o entrega de domicilios',
      descripcion: `Despacho promedio de ${formatearMinutosLegibles(params.tiempoDespachoPromedioMin)} tras salir de cocina.`,
      metricaClave:
        params.tasaCumplimientoSlaEntregaPct !== null
          ? `SLA entrega ${params.tasaCumplimientoSlaEntregaPct}%`
          : `${formatearMinutosLegibles(params.tiempoDespachoPromedioMin)} despacho`,
      accionSugerida:
        'Despachar pedidos cercanos en lote y reforzar repartidores en franjas de alta demanda.',
    });
  }

  const franjaSaturada = params.mapaCalor
    .filter(
      (c) =>
        c.comandasKds >= 2 &&
        c.tiempoCocinaPromedioMin !== null &&
        c.tiempoCocinaPromedioMin > params.tiempoObjetivoPromedioMin + 3
    )
    .sort(
      (a, b) => (b.tiempoCocinaPromedioMin ?? 0) - (a.tiempoCocinaPromedioMin ?? 0)
    )[0];

  if (franjaSaturada) {
    hallazgos.push({
      id: `franja-${franjaSaturada.diaIndex}-${franjaSaturada.hora}`,
      tipo: 'franja_pico',
      severidad: 'alta',
      titulo: `Saturación en ${franjaSaturada.diaLabel} ${franjaSaturada.horaLabel}`,
      descripcion: `La cocina alcanza ${formatearMinutosLegibles(franjaSaturada.tiempoCocinaPromedioMin)} con ${franjaSaturada.ordenes} pedido(s).`,
      metricaClave: `${franjaSaturada.diaCorto} ${franjaSaturada.horaLabel}`,
      accionSugerida:
        'Programar refuerzo de turno 30 minutos antes de esa franja con base preparada.',
      estacion: franjaSaturada.estacionDominante ?? undefined,
    });
  }

  const pesoSeveridad = { critica: 0, alta: 1, media: 2 };
  return hallazgos
    .sort((a, b) => pesoSeveridad[a.severidad] - pesoSeveridad[b.severidad])
    .slice(0, 6);
}

function generarRecomendacionesRefuerzo(
  mapaCalor: CeldaMapaCalor[],
  cuellosBotella: CuelloBotellaOperativo[]
): RecomendacionRefuerzoTurno[] {
  const activas = mapaCalor.filter((c) => c.ordenes > 0);
  if (activas.length === 0) return [];

  const totalOrdenes = activas.reduce((s, c) => s + c.ordenes, 0);
  const promedioHora = totalOrdenes / activas.length;
  const estacionCriticaGlobal =
    cuellosBotella.find((c) => c.estacion)?.estacion ?? null;

  const candidatas = activas.filter(
    (c) => c.ordenes >= Math.max(2, Math.ceil(promedioHora * 1.2))
  );
  if (candidatas.length === 0) return [];

  // Agrupar horas adyacentes por día en bloques de refuerzo
  const porDia = new Map<DiaSemanaIndex, CeldaMapaCalor[]>();
  for (const celda of candidatas) {
    const lista = porDia.get(celda.diaIndex) || [];
    lista.push(celda);
    porDia.set(celda.diaIndex, lista);
  }

  const recomendaciones: RecomendacionRefuerzoTurno[] = [];

  porDia.forEach((celdasDia, diaIndex) => {
    const ordenadas = [...celdasDia].sort((a, b) => a.hora - b.hora);
    let grupo: CeldaMapaCalor[] = [];

    const cerrarGrupo = () => {
      if (grupo.length === 0) return;
      const horaInicio = grupo[0].hora;
      const horaFin = grupo[grupo.length - 1].hora;
      const ordenesPico = Math.max(...grupo.map((g) => g.ordenes));
      const sumaOrdenes = grupo.reduce((s, g) => s + g.ordenes, 0);
      const promFranja = sumaOrdenes / grupo.length;
      const factor = promedioHora > 0 ? redondear1Decimal(promFranja / promedioHora) : 1;
      const ingresosFranjaCOP = grupo.reduce((s, g) => s + g.ingresosCOP, 0);
      const tiemposGrupo = grupo
        .map((g) => g.tiempoCocinaPromedioMin)
        .filter((t): t is number => t !== null);
      const tiempoCocinaProm = promedioLista(tiemposGrupo);
      const estDominante =
        grupo.find((g) => g.estacionDominante)?.estacionDominante ??
        estacionCriticaGlobal;

      const nivel: NivelRefuerzoTurno =
        factor >= 2 || (tiempoCocinaProm !== null && tiempoCocinaProm >= 15)
          ? 'pico_critico'
          : factor >= 1.5
          ? 'pico_alto'
          : 'moderado';

      const franjaLabel = `${String(horaInicio).padStart(2, '0')}:00 – ${String(horaFin).padStart(2, '0')}:59`;

      recomendaciones.push({
        id: `refuerzo-${diaIndex}-${horaInicio}`,
        diaIndex,
        diaLabel: grupo[0].diaLabel,
        horaInicio,
        horaFin,
        franjaLabel,
        nivel,
        ordenesPromedioHora: redondear1Decimal(promFranja),
        ordenesPicoFranja: ordenesPico,
        factorSobrePromedio: factor,
        ingresosFranjaCOP,
        tiempoCocinaPromedioMin: tiempoCocinaProm,
        estacionCritica: estDominante,
        rolSugerido: sugerirRolPorEstacion(estDominante),
        motivo: `${ordenesPico} pedido(s)/h (${factor}x el promedio operativo) · ${formatCOP(ingresosFranjaCOP)} en la franja.`,
      });
      grupo = [];
    };

    for (const celda of ordenadas) {
      const anterior = grupo[grupo.length - 1];
      if (!anterior || (celda.hora - anterior.hora <= 1 && grupo.length < 4)) {
        grupo.push(celda);
      } else {
        cerrarGrupo();
        grupo.push(celda);
      }
    }
    cerrarGrupo();
  });

  return recomendaciones
    .sort((a, b) => {
      if (b.ordenesPicoFranja !== a.ordenesPicoFranja) {
        return b.ordenesPicoFranja - a.ordenesPicoFranja;
      }
      return b.ingresosFranjaCOP - a.ingresosFranjaCOP;
    })
    .slice(0, 5);
}

/**
 * Calcula un resumen en tiempo real del turno actual para la vista /cocina.
 */
export function calcularResumenTurnoKds(params: {
  activos: Domicilio[];
  entregadosHoy: Domicilio[];
  catalogoLookup?: Map<string, CatalogoCocinaRef>;
  ahoraMs?: number;
}): ResumenRendimientoTurnoKds {
  const ahoraMs = params.ahoraMs ?? Date.now();
  const catalogoLookup = params.catalogoLookup;

  const comandasCerradasCocina = [
    ...params.entregadosHoy,
    ...params.activos.filter((c) => c.estado === 'en_camino'),
  ];

  const tiemposCocinaHoy: number[] = [];
  let enSla = 0;
  let evaluadas = 0;

  const estMap = new Map<
    EstacionCocina,
    { tiempos: number[]; objetivos: number[]; unidades: number; enSla: number; excedidas: number }
  >();
  for (const est of ESTACIONES_COCINA_ORDEN) {
    estMap.set(est, { tiempos: [], objetivos: [], unidades: 0, enSla: 0, excedidas: 0 });
  }

  for (const comanda of comandasCerradasCocina) {
    const medido = medirTiemposComanda(comanda, catalogoLookup);
    if (medido.tiempoCocinaMin !== null) {
      tiemposCocinaHoy.push(medido.tiempoCocinaMin);
      evaluadas += 1;
      if (medido.cumpleSlaCocina) enSla += 1;
    }

    const estacionesPresentes = new Set<EstacionCocina>();
    for (const item of comanda.items || []) {
      const est = resolverEstacionItem(item, catalogoLookup);
      estMap.get(est)!.unidades += item.cantidad || 0;
      estacionesPresentes.add(est);
    }
    for (const est of estacionesPresentes) {
      if (medido.tiempoCocinaMin === null) continue;
      const st = estMap.get(est)!;
      st.tiempos.push(medido.tiempoCocinaMin);
      st.objetivos.push(medido.tiempoObjetivoMin);
      if (medido.tiempoCocinaMin <= medido.tiempoObjetivoMin) {
        st.enSla += 1;
      } else {
        st.excedidas += 1;
      }
    }
  }

  const activasEnCocina = params.activos.filter(
    (c) => c.estado === 'pendiente' || c.estado === 'en_preparacion'
  );
  const activasSobreObjetivo = activasEnCocina.filter((c) => {
    const inicioMs = timestampToMillis(c.creadoEn, ahoraMs);
    const transcurridoMin = Math.max(0, (ahoraMs - inicioMs) / 60000);
    const objetivo = calcularTiempoObjetivoComanda(c, catalogoLookup);
    return transcurridoMin >= objetivo;
  }).length;

  const rendimientoEstaciones: RendimientoEstacionKds[] = ESTACIONES_COCINA_ORDEN.map(
    (est) => {
      const meta = ESTACIONES_COCINA_META[est];
      const st = estMap.get(est)!;
      const count = st.tiempos.length;
      const prom = promedioLista(st.tiempos);
      const p90 = calcularPercentil(st.tiempos, 0.9);
      const objProm = promedioLista(st.objetivos) ?? meta.tiempoDefaultMin;
      const desv = prom !== null ? redondear1Decimal(prom - objProm) : null;
      const tasa = count > 0 ? Math.round((st.enSla / count) * 100) : null;
      return {
        estacion: est,
        label: meta.label,
        shortLabel: meta.shortLabel,
        emoji: meta.emoji,
        comandasCount: count,
        unidadesTotal: st.unidades,
        tiempoPromedioMin: prom,
        tiempoP90Min: p90,
        tiempoObjetivoPromedioMin: objProm,
        desviacionMin: desv,
        tasaCumplimientoSlaPct: tasa,
        comandasEnSla: st.enSla,
        comandasExcedidas: st.excedidas,
        estado: determinarEstadoEstacion(count, tasa, desv),
      };
    }
  );

  const estacionCuelloBotella =
    rendimientoEstaciones.find((e) => e.estado === 'cuello_botella') ??
    rendimientoEstaciones.find((e) => e.estado === 'atencion') ??
    null;

  const tasaSlaCocinaPct =
    evaluadas > 0 ? Math.round((enSla / evaluadas) * 100) : null;

  const cuellosBotella = detectarCuellosDeBotella({
    rendimientoEstaciones,
    rendimientoProductos: [],
    tiempoEsperaColaPromedioMin: null,
    tiempoDespachoPromedioMin: null,
    tasaCumplimientoSlaEntregaPct: null,
    mapaCalor: [],
    tiempoObjetivoPromedioMin: 10,
  });

  return {
    comandasCompletadasHoy: comandasCerradasCocina.length,
    comandasActivas: activasEnCocina.length,
    activasSobreObjetivo,
    tiempoPromedioCocinaMin: promedioLista(tiemposCocinaHoy),
    tasaSlaCocinaPct,
    estadoSla: determinarEstadoSaludSla(tasaSlaCocinaPct),
    estacionCuelloBotella,
    rendimientoEstaciones,
    cuellosBotella,
  };
}

/**
 * Sanitiza una celda CSV contra inyección de fórmulas (=, +, -, @, TAB, CR)
 * conservando números negativos puros.
 */
export function sanitizarCeldaCsv(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined) return '""';
  const str = String(valor);
  const esNumeroNegativoPuro = /^-\d+(\.\d+)?$/.test(str.trim());
  const seguro =
    !esNumeroNegativoPuro && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escapado = seguro.replace(/"/g, '""');
  return `"${escapado}"`;
}

function filaCsv(celdas: Array<string | number | null | undefined>): string {
  return celdas.map((c) => sanitizarCeldaCsv(c)).join(',');
}

/**
 * Genera el reporte completo en CSV (UTF-8 con BOM) de tiempos de servicio,
 * estaciones, productos, mapa de calor Día × Hora, cuellos de botella y refuerzos.
 */
export function generarCsvAnaliticaTiemposServicio(
  analitica: AnaliticaTiemposServicio,
  nombreNegocio: string = 'La Parada'
): string {
  const lineas: string[] = [];

  lineas.push(filaCsv(['REPORTE DE TIEMPOS DE SERVICIO Y HORAS PICO', nombreNegocio]));
  lineas.push(filaCsv(['Período', analitica.etiquetaPeriodo]));
  lineas.push(filaCsv(['Ventas Analizadas', analitica.totalVentasAnalizadas]));
  lineas.push(filaCsv(['Comandas KDS Analizadas', analitica.totalComandasAnalizadas]));
  lineas.push(
    filaCsv([
      'Tiempo Promedio Cocina (min)',
      analitica.tiempoCocinaPromedioMin ?? 'Sin datos',
    ])
  );
  lineas.push(
    filaCsv(['Tiempo P90 Cocina (min)', analitica.tiempoCocinaP90Min ?? 'Sin datos'])
  );
  lineas.push(
    filaCsv([
      'Cumplimiento SLA Cocina (%)',
      analitica.tasaCumplimientoSlaCocinaPct ?? 'Sin datos',
    ])
  );
  lineas.push(
    filaCsv([
      'Tiempo Despacho Promedio (min)',
      analitica.tiempoDespachoPromedioMin ?? 'Sin datos',
    ])
  );
  lineas.push(
    filaCsv([
      'Tiempo Ciclo Total Promedio (min)',
      analitica.tiempoCicloTotalPromedioMin ?? 'Sin datos',
    ])
  );
  lineas.push('');

  lineas.push(filaCsv(['RENDIMIENTO POR ESTACIÓN DE COCINA']));
  lineas.push(
    filaCsv([
      'Estación',
      'Comandas',
      'Unidades',
      'Promedio (min)',
      'P90 (min)',
      'Objetivo (min)',
      'Desviación (min)',
      'SLA (%)',
      'Estado',
    ])
  );
  for (const est of analitica.rendimientoEstaciones) {
    lineas.push(
      filaCsv([
        est.label,
        est.comandasCount,
        est.unidadesTotal,
        est.tiempoPromedioMin ?? 'N/A',
        est.tiempoP90Min ?? 'N/A',
        est.tiempoObjetivoPromedioMin,
        est.desviacionMin ?? 'N/A',
        est.tasaCumplimientoSlaPct ?? 'N/A',
        est.estado,
      ])
    );
  }
  lineas.push('');

  lineas.push(filaCsv(['RENDIMIENTO POR PRODUCTO / COMBO']));
  lineas.push(
    filaCsv([
      'Producto',
      'Estación',
      'Comandas',
      'Unidades',
      'Promedio (min)',
      'Objetivo (min)',
      'Desviación (min)',
      'SLA (%)',
      'Cuello de Botella',
    ])
  );
  for (const prod of analitica.rendimientoProductos) {
    lineas.push(
      filaCsv([
        prod.nombre,
        ESTACIONES_COCINA_META[prod.estacion].shortLabel,
        prod.comandasCount,
        prod.unidadesTotal,
        prod.tiempoPromedioMin ?? 'N/A',
        prod.tiempoObjetivoMin,
        prod.desviacionMin ?? 'N/A',
        prod.tasaCumplimientoSlaPct ?? 'N/A',
        prod.esCuelloBotella ? 'Sí' : 'No',
      ])
    );
  }
  lineas.push('');

  lineas.push(filaCsv(['MAPA DE CALOR DÍA × HORA (SOLO FRANJAS CON ACTIVIDAD)']));
  lineas.push(
    filaCsv([
      'Día',
      'Hora',
      'Pedidos',
      'Ingresos (COP)',
      'Unidades',
      'Tiempo Cocina Prom. (min)',
      'Estación Dominante',
    ])
  );
  for (const celda of analitica.mapaCalor.filter(
    (c) => c.ordenes > 0 || c.comandasKds > 0
  )) {
    lineas.push(
      filaCsv([
        celda.diaLabel,
        celda.horaLabel,
        celda.ordenes,
        celda.ingresosCOP,
        celda.unidades,
        celda.tiempoCocinaPromedioMin ?? 'N/A',
        celda.estacionDominante
          ? ESTACIONES_COCINA_META[celda.estacionDominante].shortLabel
          : 'N/A',
      ])
    );
  }
  lineas.push('');

  lineas.push(filaCsv(['CUELLOS DE BOTELLA DETECTADOS']));
  lineas.push(
    filaCsv(['Severidad', 'Título', 'Métrica Clave', 'Descripción', 'Acción Sugerida'])
  );
  for (const cuello of analitica.cuellosBotella) {
    lineas.push(
      filaCsv([
        cuello.severidad,
        cuello.titulo,
        cuello.metricaClave,
        cuello.descripcion,
        cuello.accionSugerida,
      ])
    );
  }
  lineas.push('');

  lineas.push(filaCsv(['RECOMENDACIONES DE REFUERZO DE TURNO']));
  lineas.push(
    filaCsv([
      'Día',
      'Franja Horaria',
      'Nivel',
      'Pedidos Pico/h',
      'Factor vs Promedio',
      'Rol Sugerido',
      'Motivo',
    ])
  );
  for (const rec of analitica.recomendacionesRefuerzo) {
    lineas.push(
      filaCsv([
        rec.diaLabel,
        rec.franjaLabel,
        rec.nivel,
        rec.ordenesPicoFranja,
        `${rec.factorSobrePromedio}x`,
        rec.rolSugerido,
        rec.motivo,
      ])
    );
  }

  return `\uFEFF${lineas.join('\n')}`;
}

export function descargarCsvAnaliticaTiemposServicio(
  analitica: AnaliticaTiemposServicio,
  nombreNegocio: string = 'La Parada'
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const csv = generarCsvAnaliticaTiemposServicio(analitica, nombreNegocio);
  const slugNegocio = nombreNegocio
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const fecha = new Date().toISOString().slice(0, 10);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `tiempos_servicio_${slugNegocio || 'laparada'}_${fecha}.csv`;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  URL.revokeObjectURL(url);
}

export function generarResumenTiemposServicioWhatsApp(
  analitica: AnaliticaTiemposServicio,
  nombreNegocio: string = 'La Parada'
): string {
  const lineas: string[] = [
    `⏱️ *Analítica de Tiempos y Horas Pico — ${nombreNegocio}*`,
    `📅 Período: ${analitica.etiquetaPeriodo}`,
    `🍳 Cocina Promedio: ${formatearMinutosLegibles(analitica.tiempoCocinaPromedioMin)} (P90: ${formatearMinutosLegibles(analitica.tiempoCocinaP90Min)})`,
    `✅ Cumplimiento SLA Cocina: ${analitica.tasaCumplimientoSlaCocinaPct !== null ? `${analitica.tasaCumplimientoSlaCocinaPct}%` : 'Sin datos'}`,
  ];

  if (analitica.horaPicoPrincipal) {
    lineas.push(
      `🔥 Hora Pico: ${analitica.horaPicoPrincipal.diaLabel} ${analitica.horaPicoPrincipal.horaLabel} (${analitica.horaPicoPrincipal.ordenes} pedidos · ${formatCOP(analitica.horaPicoPrincipal.ingresosCOP)})`
    );
  }

  if (analitica.cuellosBotella.length > 0) {
    lineas.push(`⚠️ Cuello principal: ${analitica.cuellosBotella[0].titulo} (${analitica.cuellosBotella[0].metricaClave})`);
  }

  if (analitica.recomendacionesRefuerzo.length > 0) {
    const topRec = analitica.recomendacionesRefuerzo[0];
    lineas.push(
      `👥 Refuerzo sugerido: ${topRec.diaLabel} ${topRec.franjaLabel} → ${topRec.rolSugerido}`
    );
  }

  return lineas.join('\n');
}

export function construirUrlWhatsAppTiemposServicio(
  analitica: AnaliticaTiemposServicio,
  nombreNegocio: string = 'La Parada'
): string {
  const texto = generarResumenTiemposServicioWhatsApp(analitica, nombreNegocio);
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}
