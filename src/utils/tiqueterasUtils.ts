import type {
  DiaSemanaTiquetera,
  EstadoEfectivoTiquetera,
  EvaluacionEstadoTiquetera,
  EvaluacionRedencionTiquetera,
  FilaTiquetera,
  FiltrosTiqueteras,
  ItemListaDiariaCocina,
  MetricasTiqueteras,
  ModalidadEntregaHabitual,
  ModalidadPlanTiquetera,
  MovimientoTiquetera,
  PlantillaPlanTiquetera,
  ResumenListaDiariaCocina,
  TipoMovimientoTiquetera,
  TiqueteraDigital,
} from '@/types';
import { normalizarTelefono } from '@/utils/clienteUtils';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ALFABETO_TIQUETERA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const UMBRAL_CREDITOS_POR_RENOVAR = 3;
export const UMBRAL_DIAS_POR_VENCER = 5;

export const PLANTILLAS_TIQUETERA_DEFAULT: readonly PlantillaPlanTiquetera[] = [
  {
    id: 'plan_10',
    nombre: 'Plan Semanal / 10 Almuerzos',
    modalidad: 'semanal',
    cantidadComidas: 10,
    precioCOP: 145000,
    vigenciaDias: 20,
    descripcion: 'Ideal para 2 semanas laborales. Ahorro frente al menú diario.',
  },
  {
    id: 'plan_15',
    nombre: 'Plan Quincenal / 15 Almuerzos',
    modalidad: 'quincenal',
    cantidadComidas: 15,
    precioCOP: 210000,
    vigenciaDias: 30,
    descripcion: 'Cobertura quincenal flexible con vigencia de 30 días.',
  },
  {
    id: 'plan_20',
    nombre: 'Plan Mensual Laboral / 20 Almuerzos',
    modalidad: 'mensual',
    cantidadComidas: 20,
    precioCOP: 270000,
    vigenciaDias: 35,
    descripcion: 'El más elegido para oficinas y clientes frecuentes de lunes a viernes.',
    destacado: true,
  },
  {
    id: 'plan_30',
    nombre: 'Plan Mensual Full / 30 Almuerzos',
    modalidad: 'mensual',
    cantidadComidas: 30,
    precioCOP: 390000,
    vigenciaDias: 45,
    descripcion: 'Almuerzos diarios todo el mes con el mejor costo por comida.',
  },
] as const;

export const DIAS_SEMANA_TIQUETERA_META: ReadonlyArray<{
  id: DiaSemanaTiquetera;
  corto: string;
  nombre: string;
}> = [
  { id: 'lun', corto: 'L', nombre: 'Lunes' },
  { id: 'mar', corto: 'M', nombre: 'Martes' },
  { id: 'mie', corto: 'X', nombre: 'Miércoles' },
  { id: 'jue', corto: 'J', nombre: 'Jueves' },
  { id: 'vie', corto: 'V', nombre: 'Viernes' },
  { id: 'sab', corto: 'S', nombre: 'Sábado' },
  { id: 'dom', corto: 'D', nombre: 'Domingo' },
] as const;

/**
 * Normaliza un texto para búsqueda insensible a tildes y mayúsculas.
 */
function normalizarTextoBusqueda(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Obtiene fecha YYYY-MM-DD en zona horaria de Colombia (America/Bogota).
 */
export function obtenerFechaIsoColombia(fecha: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(fecha);

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Obtiene el identificador de día de la semana en Colombia ('lun' .. 'dom').
 */
export function obtenerDiaSemanaColombia(fecha: Date = new Date()): DiaSemanaTiquetera {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    weekday: 'short',
  })
    .format(fecha)
    .toLowerCase();

  if (weekday.startsWith('mon')) return 'lun';
  if (weekday.startsWith('tue')) return 'mar';
  if (weekday.startsWith('wed')) return 'mie';
  if (weekday.startsWith('thu')) return 'jue';
  if (weekday.startsWith('fri')) return 'vie';
  if (weekday.startsWith('sat')) return 'sab';
  return 'dom';
}

/**
 * Convierte cualquier valor de fecha (Timestamp, Date, string o number) a Date válido.
 */
export function parseFechaTiquetera(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    const parsed = (val as { toDate: () => Date }).toDate();
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof val === 'string' || typeof val === 'number') {
    const parsed = new Date(val);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/**
 * Normaliza montos en COP a entero >= 0.
 */
export function sanitizarMontoTiqueteraCOP(valor: number): number {
  if (!Number.isFinite(valor) || valor <= 0) return 0;
  return Math.round(valor);
}

/**
 * Normaliza cantidad de comidas/créditos a entero >= 0.
 */
export function sanitizarCreditosTiquetera(valor: number): number {
  if (!Number.isFinite(valor) || valor <= 0) return 0;
  return Math.round(valor);
}

/**
 * Calcula el valor unitario de referencia por comida del plan en COP.
 */
export function calcularValorUnitarioComida(
  precioPlanCOP: number,
  cantidadComidas: number
): number {
  const precio = sanitizarMontoTiqueteraCOP(precioPlanCOP);
  const comidas = sanitizarCreditosTiquetera(cantidadComidas);
  if (precio <= 0 || comidas <= 0) return 0;
  return Math.round(precio / comidas);
}

/**
 * Normaliza un código alfanumérico de tiquetera.
 */
export function normalizarCodigoTiquetera(codigo: string): string {
  return codigo
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9_-]/g, '');
}

/**
 * Genera código único legible para tiqueteras digitales (TIQ-YYYY-XXXXXX).
 */
export function generarCodigoUnicoTiquetera(ahora: Date = new Date()): string {
  const anio = ahora.getFullYear();
  let sufijo = '';
  for (let i = 0; i < 6; i++) {
    const idx = Math.floor(Math.random() * ALFABETO_TIQUETERA.length);
    sufijo += ALFABETO_TIQUETERA[idx];
  }
  return `TIQ-${anio}-${sufijo}`;
}

/**
 * Genera código único de comprobante para movimientos de tiquetera.
 */
export function generarCodigoComprobanteTiquetera(
  tipo: TipoMovimientoTiquetera,
  ahora: Date = new Date()
): string {
  const prefijoMap: Record<TipoMovimientoTiquetera, string> = {
    emision: 'TEI',
    redencion: 'TER',
    renovacion: 'TEN',
    pausa: 'TPA',
    reactivacion: 'TRE',
    extension_vigencia: 'TEX',
    anulacion: 'TAN',
  };
  const prefijo = prefijoMap[tipo];
  const anio = ahora.getFullYear();
  let sufijo = '';
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(Math.random() * ALFABETO_TIQUETERA.length);
    sufijo += ALFABETO_TIQUETERA[idx];
  }
  return `${prefijo}-${anio}-${sufijo}`;
}

/**
 * Calcula la fecha de vencimiento (fin del día) dada una fecha base y días de vigencia.
 */
export function calcularFechaVencimientoTiquetera(
  fechaBase: Date,
  vigenciaDias: number
): Date {
  const dias = Math.max(1, Math.min(365, Math.round(vigenciaDias || 30)));
  const venc = new Date(fechaBase.getTime() + dias * MS_PER_DAY);
  venc.setHours(23, 59, 59, 999);
  return venc;
}

/**
 * Evalúa el estado operativo real de una tiquetera según su estado almacenado, créditos y vigencia.
 */
export function evaluarEstadoTiquetera(
  tiquetera: TiqueteraDigital,
  ahora: Date = new Date()
): EvaluacionEstadoTiquetera {
  const totales = Math.max(1, sanitizarCreditosTiquetera(tiquetera.creditosTotales));
  const disponibles = Math.max(
    0,
    Math.min(totales, sanitizarCreditosTiquetera(tiquetera.creditosDisponibles))
  );
  const consumidos = Math.max(0, totales - disponibles);
  const porcentajeConsumido = Math.min(100, Math.round((consumidos / totales) * 100));
  const porcentajeDisponible = Math.max(0, 100 - porcentajeConsumido);

  const fechaVenc =
    parseFechaTiquetera(tiquetera.fechaVencimiento) ||
    calcularFechaVencimientoTiquetera(ahora, 30);

  const diffMs = fechaVenc.getTime() - ahora.getTime();
  const estaVencida = diffMs < 0;
  const diasParaVencer = estaVencida ? 0 : Math.ceil(diffMs / MS_PER_DAY);
  const diasVencida = estaVencida ? Math.max(1, Math.ceil(Math.abs(diffMs) / MS_PER_DAY)) : 0;

  if (tiquetera.estado === 'anulada') {
    return {
      estadoEfectivo: 'anulada',
      estaVencida,
      diasParaVencer,
      diasVencida,
      porcentajeConsumido,
      porcentajeDisponible,
      puedeRedimir: false,
      puedeRenovar: false,
      necesitaRecordatorioRenovacion: false,
      motivoInhabilitacion: tiquetera.motivoEstado || 'Tiquetera anulada administrativamente.',
    };
  }

  if (tiquetera.estado === 'pausada') {
    return {
      estadoEfectivo: 'pausada',
      estaVencida,
      diasParaVencer,
      diasVencida,
      porcentajeConsumido,
      porcentajeDisponible,
      puedeRedimir: false,
      puedeRenovar: true,
      necesitaRecordatorioRenovacion: false,
      motivoInhabilitacion: tiquetera.motivoEstado || 'Tiquetera pausada temporalmente.',
    };
  }

  if (disponibles <= 0 || tiquetera.estado === 'agotada') {
    return {
      estadoEfectivo: 'agotada',
      estaVencida,
      diasParaVencer,
      diasVencida,
      porcentajeConsumido: 100,
      porcentajeDisponible: 0,
      puedeRedimir: false,
      puedeRenovar: true,
      necesitaRecordatorioRenovacion: true,
      motivoInhabilitacion: 'No quedan comidas disponibles en el plan actual. Renueva la tiquetera.',
    };
  }

  if (estaVencida) {
    return {
      estadoEfectivo: 'vencida',
      estaVencida: true,
      diasParaVencer: 0,
      diasVencida,
      porcentajeConsumido,
      porcentajeDisponible,
      puedeRedimir: false,
      puedeRenovar: true,
      necesitaRecordatorioRenovacion: true,
      motivoInhabilitacion: `Plan vencido hace ${diasVencida} día(s). Extiende la vigencia o renueva.`,
    };
  }

  if (disponibles <= UMBRAL_CREDITOS_POR_RENOVAR) {
    return {
      estadoEfectivo: 'por_renovar',
      estaVencida: false,
      diasParaVencer,
      diasVencida: 0,
      porcentajeConsumido,
      porcentajeDisponible,
      puedeRedimir: true,
      puedeRenovar: true,
      necesitaRecordatorioRenovacion: true,
    };
  }

  if (diasParaVencer <= UMBRAL_DIAS_POR_VENCER) {
    return {
      estadoEfectivo: 'por_vencer',
      estaVencida: false,
      diasParaVencer,
      diasVencida: 0,
      porcentajeConsumido,
      porcentajeDisponible,
      puedeRedimir: true,
      puedeRenovar: true,
      necesitaRecordatorioRenovacion: true,
    };
  }

  return {
    estadoEfectivo: 'activa',
    estaVencida: false,
    diasParaVencer,
    diasVencida: 0,
    porcentajeConsumido,
    porcentajeDisponible,
    puedeRedimir: true,
    puedeRenovar: true,
    necesitaRecordatorioRenovacion: false,
  };
}

/**
 * Valida la redención de comidas sobre una tiquetera antes de ejecutar la transacción.
 */
export function evaluarRedencionTiquetera(
  tiquetera: TiqueteraDigital,
  creditosSolicitados: number = 1,
  ahora: Date = new Date()
): EvaluacionRedencionTiquetera {
  const evaluacion = evaluarEstadoTiquetera(tiquetera, ahora);
  const solicitados = sanitizarCreditosTiquetera(creditosSolicitados);

  if (solicitados <= 0) {
    return {
      valido: false,
      creditosARedimir: 0,
      creditosRestantes: tiquetera.creditosDisponibles,
      valorReferenciaCOP: 0,
      requiereRenovacionPronto: evaluacion.necesitaRecordatorioRenovacion,
      motivoRechazo: 'Debes redimir al menos 1 comida.',
    };
  }

  if (!evaluacion.puedeRedimir) {
    return {
      valido: false,
      creditosARedimir: 0,
      creditosRestantes: tiquetera.creditosDisponibles,
      valorReferenciaCOP: 0,
      requiereRenovacionPronto: evaluacion.necesitaRecordatorioRenovacion,
      motivoRechazo:
        evaluacion.motivoInhabilitacion || 'Esta tiquetera no permite redenciones en su estado actual.',
    };
  }

  if (solicitados > tiquetera.creditosDisponibles) {
    return {
      valido: false,
      creditosARedimir: 0,
      creditosRestantes: tiquetera.creditosDisponibles,
      valorReferenciaCOP: 0,
      requiereRenovacionPronto: true,
      motivoRechazo: `Solo quedan ${tiquetera.creditosDisponibles} comida(s) disponible(s) en ${tiquetera.codigo}.`,
    };
  }

  const creditosRestantes = tiquetera.creditosDisponibles - solicitados;
  const valorUnit =
    tiquetera.valorUnitarioComidaCOP > 0
      ? tiquetera.valorUnitarioComidaCOP
      : calcularValorUnitarioComida(tiquetera.precioPlanCOP, tiquetera.creditosTotales);

  return {
    valido: true,
    creditosARedimir: solicitados,
    creditosRestantes,
    valorReferenciaCOP: valorUnit * solicitados,
    requiereRenovacionPronto: creditosRestantes <= UMBRAL_CREDITOS_POR_RENOVAR,
  };
}

/**
 * Combina tiqueteras, evaluación en tiempo real y consumo del día actual en Colombia.
 */
export function construirFilasTiqueteras(
  tiqueteras: TiqueteraDigital[],
  movimientos: MovimientoTiquetera[] = [],
  ahora: Date = new Date()
): FilaTiquetera[] {
  const hoyIso = obtenerFechaIsoColombia(ahora);
  const creditosHoyMap = new Map<string, number>();

  for (const mov of movimientos) {
    if (mov.tipo !== 'redencion') continue;
    const movFechaIso =
      mov.fechaIso ||
      (parseFechaTiquetera(mov.fecha) ? obtenerFechaIsoColombia(parseFechaTiquetera(mov.fecha) as Date) : '');
    if (movFechaIso !== hoyIso) continue;
    creditosHoyMap.set(
      mov.tiqueteraId,
      (creditosHoyMap.get(mov.tiqueteraId) || 0) + Math.max(0, mov.creditosCantidad)
    );
  }

  return tiqueteras.map((tiquetera) => {
    const evaluacion = evaluarEstadoTiquetera(tiquetera, ahora);
    const creditosMovHoy = creditosHoyMap.get(tiquetera.id) || 0;
    const redimidaPorUltima = tiquetera.ultimaRedencionFechaIso === hoyIso;
    const creditosRedimidosHoy =
      creditosMovHoy > 0 ? creditosMovHoy : redimidaPorUltima ? 1 : 0;

    return {
      tiquetera,
      evaluacion,
      redimidaHoy: creditosMovHoy > 0 || redimidaPorUltima,
      creditosRedimidosHoy,
    };
  });
}

/**
 * Calcula los KPIs ejecutivos de tiqueteras y planes de almuerzo.
 */
export function calcularMetricasTiqueteras(
  filas: FilaTiquetera[],
  movimientos: MovimientoTiquetera[] = [],
  ahora: Date = new Date()
): MetricasTiqueteras {
  const hoyIso = obtenerFechaIsoColombia(ahora);
  const mesPrefijo = hoyIso.slice(0, 7);

  let tiqueterasActivas = 0;
  let tiqueterasPorRenovar = 0;
  let tiqueterasPorVencer = 0;
  let tiqueterasAgotadas = 0;
  let tiqueterasVencidas = 0;
  let tiqueterasPausadasOAnuladas = 0;
  let creditosCirculantes = 0;
  let valorDiferidoPendienteCOP = 0;
  let totalCreditosHist = 0;
  let totalConsumidosHist = 0;
  let totalRecaudadoHistoricoCOP = 0;

  for (const { tiquetera, evaluacion } of filas) {
    totalCreditosHist += Math.max(0, tiquetera.creditosTotalesHistorico || tiquetera.creditosTotales);
    totalConsumidosHist += Math.max(
      0,
      tiquetera.creditosConsumidosHistorico || tiquetera.creditosConsumidos
    );
    totalRecaudadoHistoricoCOP += Math.max(
      0,
      tiquetera.totalRecaudadoHistoricoCOP || tiquetera.precioPlanCOP
    );

    if (evaluacion.estadoEfectivo === 'activa') {
      tiqueterasActivas += 1;
    } else if (evaluacion.estadoEfectivo === 'por_renovar') {
      tiqueterasActivas += 1;
      tiqueterasPorRenovar += 1;
    } else if (evaluacion.estadoEfectivo === 'por_vencer') {
      tiqueterasActivas += 1;
      tiqueterasPorVencer += 1;
    } else if (evaluacion.estadoEfectivo === 'agotada') {
      tiqueterasAgotadas += 1;
    } else if (evaluacion.estadoEfectivo === 'vencida') {
      tiqueterasVencidas += 1;
    } else {
      tiqueterasPausadasOAnuladas += 1;
    }

    if (evaluacion.puedeRedimir && tiquetera.creditosDisponibles > 0) {
      creditosCirculantes += tiquetera.creditosDisponibles;
      const valorUnit =
        tiquetera.valorUnitarioComidaCOP > 0
          ? tiquetera.valorUnitarioComidaCOP
          : calcularValorUnitarioComida(tiquetera.precioPlanCOP, tiquetera.creditosTotales);
      valorDiferidoPendienteCOP += tiquetera.creditosDisponibles * valorUnit;
    }
  }

  let comidasRedimidasHoy = 0;
  let comidasRedimidasMes = 0;
  let recaudoMesCOP = 0;
  let recaudoMesEfectivoCOP = 0;
  let recaudoMesTransferenciaCOP = 0;

  for (const mov of movimientos) {
    const movFechaIso =
      mov.fechaIso ||
      (parseFechaTiquetera(mov.fecha) ? obtenerFechaIsoColombia(parseFechaTiquetera(mov.fecha) as Date) : '');

    if (mov.tipo === 'redencion') {
      if (movFechaIso === hoyIso) {
        comidasRedimidasHoy += Math.max(0, mov.creditosCantidad);
      }
      if (movFechaIso.startsWith(mesPrefijo)) {
        comidasRedimidasMes += Math.max(0, mov.creditosCantidad);
      }
    }

    if ((mov.tipo === 'emision' || mov.tipo === 'renovacion') && movFechaIso.startsWith(mesPrefijo)) {
      const monto = Math.max(0, mov.montoCOP);
      recaudoMesCOP += monto;
      if (mov.metodoPago === 'transferencia') {
        recaudoMesTransferenciaCOP += monto;
      } else {
        recaudoMesEfectivoCOP += monto;
      }
    }
  }

  const tasaConsumoPorcentaje =
    totalCreditosHist > 0
      ? Math.min(100, Math.round((totalConsumidosHist / totalCreditosHist) * 100))
      : 0;

  return {
    totalTiqueteras: filas.length,
    tiqueterasActivas,
    tiqueterasPorRenovar,
    tiqueterasPorVencer,
    tiqueterasAgotadas,
    tiqueterasVencidas,
    tiqueterasPausadasOAnuladas,
    creditosCirculantes,
    valorDiferidoPendienteCOP,
    comidasRedimidasHoy,
    comidasRedimidasMes,
    recaudoMesCOP,
    recaudoMesEfectivoCOP,
    recaudoMesTransferenciaCOP,
    totalRecaudadoHistoricoCOP,
    tasaConsumoPorcentaje,
  };
}

/**
 * Filtra filas de tiqueteras por búsqueda, estado efectivo y modalidad.
 */
export function filtrarFilasTiqueteras(
  filas: FilaTiquetera[],
  filtros: FiltrosTiqueteras
): FilaTiquetera[] {
  const term = normalizarTextoBusqueda(filtros.busqueda);

  return filas.filter(({ tiquetera, evaluacion }) => {
    if (filtros.modalidad !== 'todos' && tiquetera.modalidad !== filtros.modalidad) {
      return false;
    }

    if (filtros.estado === 'con_creditos') {
      if (!evaluacion.puedeRedimir || tiquetera.creditosDisponibles <= 0) return false;
    } else if (filtros.estado === 'requiere_atencion') {
      if (
        evaluacion.estadoEfectivo !== 'por_renovar' &&
        evaluacion.estadoEfectivo !== 'por_vencer' &&
        evaluacion.estadoEfectivo !== 'agotada' &&
        evaluacion.estadoEfectivo !== 'vencida'
      ) {
        return false;
      }
    } else if (filtros.estado !== 'todos' && evaluacion.estadoEfectivo !== filtros.estado) {
      return false;
    }

    if (!term) return true;

    const haystack = normalizarTextoBusqueda(
      [
        tiquetera.codigo,
        tiquetera.titularNombre,
        tiquetera.titularTelefono || '',
        tiquetera.empresa || '',
        tiquetera.nombrePlan,
        tiquetera.preferenciasDieteticas || '',
      ].join(' ')
    );

    return haystack.includes(term);
  });
}

/**
 * Construye la Lista Diaria de Cocina con los comensales esperados hoy y sus preferencias.
 */
export function construirListaDiariaCocina(
  filas: FilaTiquetera[],
  _movimientos: MovimientoTiquetera[] = [],
  ahora: Date = new Date()
): {
  items: ItemListaDiariaCocina[];
  resumen: ResumenListaDiariaCocina;
} {
  const hoyIso = obtenerFechaIsoColombia(ahora);
  const diaHoy = obtenerDiaSemanaColombia(ahora);

  const items: ItemListaDiariaCocina[] = [];

  for (const fila of filas) {
    const { tiquetera, evaluacion, redimidaHoy, creditosRedimidosHoy } = fila;

    if (tiquetera.incluyeEnListaDiariaCocina === false) continue;

    const aplicaHoyPorDia =
      !Array.isArray(tiquetera.diasHabituales) ||
      tiquetera.diasHabituales.length === 0 ||
      tiquetera.diasHabituales.includes(diaHoy);

    const esOperableHoy =
      (evaluacion.puedeRedimir && tiquetera.creditosDisponibles > 0 && aplicaHoyPorDia) ||
      redimidaHoy;

    if (!esOperableHoy) continue;

    items.push({
      tiquetera,
      evaluacion,
      servidoHoy: redimidaHoy,
      creditosRedimidosHoy,
      modalidadEntrega: tiquetera.modalidadEntregaHabitual || 'salon',
      horarioHabitual: tiquetera.horarioAlmuerzoHabitual?.trim() || '12:30 PM',
      preferencias: tiquetera.preferenciasDieteticas?.trim() || undefined,
    });
  }

  items.sort((a, b) => {
    if (a.servidoHoy !== b.servidoHoy) {
      return a.servidoHoy ? 1 : -1;
    }
    const horaCmp = a.horarioHabitual.localeCompare(b.horarioHabitual, 'es');
    if (horaCmp !== 0) return horaCmp;
    return a.tiquetera.titularNombre.localeCompare(b.tiquetera.titularNombre, 'es');
  });

  const resumen: ResumenListaDiariaCocina = {
    fechaIso: hoyIso,
    totalEsperadas: items.length,
    totalServidasHoy: items.filter((i) => i.servidoHoy).length,
    totalPendientesHoy: items.filter((i) => !i.servidoHoy).length,
    enSalon: items.filter((i) => i.modalidadEntrega === 'salon').length,
    paraLlevar: items.filter((i) => i.modalidadEntrega === 'para_llevar').length,
    aDomicilio: items.filter((i) => i.modalidadEntrega === 'domicilio').length,
    conPreferenciasEspeciales: items.filter((i) => Boolean(i.preferencias)).length,
    porRenovar: items.filter((i) => i.evaluacion.necesitaRecordatorioRenovacion).length,
  };

  return { items, resumen };
}

/**
 * Etiqueta legible de modalidad del plan.
 */
export function getEtiquetaModalidadTiquetera(modalidad: ModalidadPlanTiquetera): string {
  switch (modalidad) {
    case 'semanal':
      return 'Semanal';
    case 'quincenal':
      return 'Quincenal';
    case 'mensual':
      return 'Mensual';
    case 'personalizado':
    default:
      return 'Personalizado';
  }
}

/**
 * Etiqueta legible de entrega habitual.
 */
export function getEtiquetaEntregaHabitual(modalidad: ModalidadEntregaHabitual): string {
  switch (modalidad) {
    case 'domicilio':
      return 'Domicilio';
    case 'para_llevar':
      return 'Para llevar';
    case 'salon':
    default:
      return 'En salón';
  }
}

/**
 * Metadatos visuales y estilos por estado efectivo.
 */
export function getBadgeEstadoTiquetera(estado: EstadoEfectivoTiquetera): {
  label: string;
  badgeCls: string;
} {
  switch (estado) {
    case 'activa':
      return {
        label: 'Activa',
        badgeCls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
      };
    case 'por_renovar':
      return {
        label: 'Por Renovar',
        badgeCls: 'border-amber-400/50 bg-amber-500/20 text-amber-300',
      };
    case 'por_vencer':
      return {
        label: 'Por Vencer',
        badgeCls: 'border-orange-500/50 bg-orange-500/20 text-orange-300',
      };
    case 'agotada':
      return {
        label: 'Agotada (0)',
        badgeCls: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
      };
    case 'vencida':
      return {
        label: 'Vencida',
        badgeCls: 'border-red-500/50 bg-red-500/20 text-red-300',
      };
    case 'pausada':
      return {
        label: 'Pausada',
        badgeCls: 'border-neutral-600 bg-neutral-800 text-neutral-300',
      };
    case 'anulada':
    default:
      return {
        label: 'Anulada',
        badgeCls: 'border-red-800 bg-red-950/60 text-red-400',
      };
  }
}

/**
 * Genera el mensaje de resumen de tiquetera digital para enviar por WhatsApp.
 */
export function generarMensajeTiqueteraWhatsApp(
  tiquetera: TiqueteraDigital,
  negocioNombre: string
): string {
  const fechaVenc = parseFechaTiquetera(tiquetera.fechaVencimiento);
  const fechaVencTexto = fechaVenc
    ? fechaVenc.toLocaleDateString('es-CO', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Vigente';

  return [
    `Hola ${tiquetera.titularNombre} 👋`,
    `Este es el estado de tu *Tiquetera Digital* en *${negocioNombre || 'La Parada'}*:`,
    '',
    `🎟️ Código: *${tiquetera.codigo}*`,
    `🍱 Plan: *${tiquetera.nombrePlan}*`,
    `✅ Comidas disponibles: *${tiquetera.creditosDisponibles} de ${tiquetera.creditosTotales}*`,
    `🍽️ Consumidas: ${tiquetera.creditosConsumidos}`,
    `📅 Vigente hasta: *${fechaVencTexto}*`,
    `📍 Modalidad habitual: ${getEtiquetaEntregaHabitual(tiquetera.modalidadEntregaHabitual)}`,
    tiquetera.preferenciasDieteticas
      ? `📝 Preferencias: _${tiquetera.preferenciasDieteticas}_`
      : null,
    '',
    'Solo indica tu nombre o código al pedir en mostrador, salón o domicilio. ¡Te esperamos!',
  ]
    .filter((l): l is string => l !== null)
    .join('\n');
}

/**
 * Genera el mensaje de recordatorio amable de renovación de tiquetera por WhatsApp (100 % offline).
 */
export function generarMensajeRecordatorioRenovacionWhatsApp(
  tiquetera: TiqueteraDigital,
  evaluacion: EvaluacionEstadoTiquetera,
  negocioNombre: string
): string {
  const estadoTexto =
    tiquetera.creditosDisponibles <= 0
      ? 'tu tiquetera actual ya completó todas sus comidas'
      : evaluacion.estaVencida
        ? `tu plan venció hace ${evaluacion.diasVencida} día(s)`
        : evaluacion.diasParaVencer <= UMBRAL_DIAS_POR_VENCER
          ? `tu plan vence en ${evaluacion.diasParaVencer} día(s) y te quedan ${tiquetera.creditosDisponibles} comida(s)`
          : `solo te quedan *${tiquetera.creditosDisponibles} comida(s)* disponibles`;

  return [
    `Hola ${tiquetera.titularNombre} 👋`,
    `Te saludamos desde *${negocioNombre || 'La Parada'}* para recordarte que ${estadoTexto} en tu tiquetera *${tiquetera.codigo}*.`,
    '',
    '🔄 *Renueva hoy y mantén tu almuerzo asegurado sin hacer fila:*',
    '• 10 comidas: $145.000 COP',
    '• 15 comidas: $210.000 COP',
    '• 20 comidas: $270.000 COP',
    '• 30 comidas: $390.000 COP',
    '',
    '💵 Puedes pagar en *efectivo* en caja/domicilio o por *transferencia* directa enviándonos el comprobante por este chat.',
    '¿Con cuál plan te gustaría renovar?',
  ].join('\n');
}

/**
 * Genera URL segura `wa.me` con prefijo Colombia (+57) para teléfonos de 10 dígitos.
 */
export function generarUrlWhatsAppTiquetera(
  telefono: string | undefined,
  mensaje: string
): string {
  const limpio = normalizarTelefono(telefono || '').replace(/\D/g, '');
  const conPais = limpio.length === 10 ? `57${limpio}` : limpio;
  const encoded = encodeURIComponent(mensaje);
  return conPais ? `https://wa.me/${conPais}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Formatea la Lista Diaria de Cocina para compartir por WhatsApp o imprimir/copiar.
 */
export function generarListaDiariaCocinaTexto(
  items: ItemListaDiariaCocina[],
  resumen: ResumenListaDiariaCocina,
  negocioNombre: string,
  fechaIso: string = resumen.fechaIso
): string {
  const lineas: string[] = [
    `🍳 *LISTA DIARIA DE ALMUERZOS — ${(negocioNombre || 'LA PARADA').toUpperCase()}*`,
    `📅 Fecha: *${fechaIso}*`,
    `📊 Total: ${resumen.totalEsperadas} (Pendientes: ${resumen.totalPendientesHoy} · Servidos: ${resumen.totalServidasHoy})`,
    `📍 Salón: ${resumen.enSalon} | Para llevar: ${resumen.paraLlevar} | Domicilio: ${resumen.aDomicilio}`,
    '────────────────────────',
  ];

  if (items.length === 0) {
    lineas.push('Sin comensales de tiquetera programados para hoy.');
    return lineas.join('\n');
  }

  for (const item of items) {
    const check = item.servidoHoy ? '✅' : '⏳';
    const entrega = getEtiquetaEntregaHabitual(item.modalidadEntrega);
    const dir =
      item.modalidadEntrega === 'domicilio' && item.tiquetera.direccionHabitual
        ? ` (${item.tiquetera.direccionHabitual}${item.tiquetera.barrioHabitual ? `, ${item.tiquetera.barrioHabitual}` : ''})`
        : '';
    lineas.push(
      `${check} *${item.horarioHabitual}* · ${item.tiquetera.titularNombre} [${item.tiquetera.codigo}] · ${entrega}${dir} · Restan: ${item.tiquetera.creditosDisponibles}`
    );
    if (item.preferencias) {
      lineas.push(`   ⚠️ Pref: _${item.preferencias}_`);
    }
  }

  return lineas.join('\n');
}

/**
 * Sanitiza celdas CSV contra inyección de fórmulas en Excel (`=`, `+`, `-`, `@`, tab, CR).
 */
export function escaparCeldaCsvTiquetera(
  valor: string | number | undefined | null
): string {
  const str = valor === undefined || valor === null ? '' : String(valor);
  const protegido = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r;]/.test(protegido)) {
    return `"${protegido.replace(/"/g, '""')}"`;
  }
  return protegido;
}

/**
 * Exporta las tiqueteras digitales y su saldo de comidas en CSV con UTF-8 BOM.
 */
export function generarCsvTiqueteras(filas: FilaTiquetera[]): string {
  const encabezados = [
    'Codigo',
    'Titular',
    'Telefono',
    'Empresa',
    'Plan',
    'Modalidad',
    'Estado',
    'Comidas_Totales',
    'Comidas_Consumidas',
    'Comidas_Disponibles',
    'Precio_Plan_COP',
    'Valor_Unitario_COP',
    'Total_Recaudado_COP',
    'Entrega_Habitual',
    'Horario_Habitual',
    'Preferencias_Dieteticas',
    'Fecha_Inicio',
    'Fecha_Vencimiento',
  ];

  const lineas = filas.map(({ tiquetera, evaluacion }) => {
    const fInicio =
      parseFechaTiquetera(tiquetera.fechaInicio)?.toISOString().slice(0, 10) || '';
    const fVenc =
      parseFechaTiquetera(tiquetera.fechaVencimiento)?.toISOString().slice(0, 10) || '';

    return [
      tiquetera.codigo,
      tiquetera.titularNombre,
      tiquetera.titularTelefono || '',
      tiquetera.empresa || '',
      tiquetera.nombrePlan,
      getEtiquetaModalidadTiquetera(tiquetera.modalidad),
      getBadgeEstadoTiquetera(evaluacion.estadoEfectivo).label,
      tiquetera.creditosTotales,
      tiquetera.creditosConsumidos,
      tiquetera.creditosDisponibles,
      tiquetera.precioPlanCOP,
      tiquetera.valorUnitarioComidaCOP,
      tiquetera.totalRecaudadoHistoricoCOP,
      getEtiquetaEntregaHabitual(tiquetera.modalidadEntregaHabitual),
      tiquetera.horarioAlmuerzoHabitual || '',
      tiquetera.preferenciasDieteticas || '',
      fInicio,
      fVenc,
    ]
      .map(escaparCeldaCsvTiquetera)
      .join(',');
  });

  return `\uFEFF${[encabezados.join(','), ...lineas].join('\n')}`;
}

/**
 * Exporta el libro inmutable de movimientos de tiqueteras en CSV con UTF-8 BOM.
 */
export function generarCsvMovimientosTiqueteras(
  movimientos: MovimientoTiquetera[]
): string {
  const encabezados = [
    'Fecha_ISO',
    'Comprobante',
    'Codigo_Tiquetera',
    'Titular',
    'Tipo_Movimiento',
    'Creditos_Cantidad',
    'Creditos_Previos',
    'Creditos_Resultantes',
    'Monto_COP',
    'Canal_o_Metodo',
    'Referencia',
    'Notas',
    'Responsable',
  ];

  const lineas = movimientos.map((mov) => {
    const canalOMetodo = mov.metodoPago
      ? mov.metodoPago === 'transferencia'
        ? 'Transferencia'
        : 'Efectivo'
      : mov.mesaNombre
        ? `Mesa ${mov.mesaNombre}`
        : mov.canal || 'Sistema';

    return [
      mov.fechaIso,
      mov.codigoComprobante,
      mov.tiqueteraCodigo,
      mov.titularNombre,
      mov.tipo,
      mov.creditosCantidad,
      mov.creditosPrevios,
      mov.creditosResultantes,
      mov.montoCOP,
      canalOMetodo,
      mov.referenciaTransferencia || '',
      mov.notas || '',
      mov.responsableNombre || '',
    ]
      .map(escaparCeldaCsvTiquetera)
      .join(',');
  });

  return `\uFEFF${[encabezados.join(','), ...lineas].join('\n')}`;
}
