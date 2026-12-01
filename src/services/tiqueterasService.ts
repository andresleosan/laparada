import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/services/firebase';
import { requireTenantId } from '@/security/tenantScope';
import type {
  CambiarEstadoTiqueteraInput,
  CanalConsumoTiquetera,
  Combo,
  CuentaMesa,
  DiaSemanaTiquetera,
  EmitirTiqueteraInput,
  EstadoTiqueteraAlmacenado,
  ItemVenta,
  Mesa,
  MetodoPago,
  ModalidadEntregaHabitual,
  ModalidadPlanTiquetera,
  MovimientoTiquetera,
  Producto,
  RedimirTiqueteraInput,
  RenovarTiqueteraInput,
  TicketVentaData,
  TiqueteraDigital,
} from '@/types';
import type { DatosFiscalesTicket } from '@/types/facturacion';
import {
  calcularFechaVencimientoTiquetera,
  calcularValorUnitarioComida,
  evaluarEstadoTiquetera,
  evaluarRedencionTiquetera,
  generarCodigoComprobanteTiquetera,
  generarCodigoUnicoTiquetera,
  normalizarCodigoTiquetera,
  obtenerFechaIsoColombia,
  parseFechaTiquetera,
  sanitizarCreditosTiquetera,
  sanitizarMontoTiqueteraCOP,
} from '@/utils/tiqueterasUtils';
import { normalizarTelefono } from '@/utils/clienteUtils';
import { calcularConsumoInsumos } from '@/utils/recetasEscandallo';
import { descontarStockInsumosPorVenta } from '@/services/inventarioService';
import { getCombos, getProductos } from '@/services/productosService';
import { registrarCompraCliente } from '@/services/clientesService';
import { registrarEventoAuditoriaSilencioso } from '@/services/auditoriaService';
import { crearAlertaSilenciosa } from '@/services/notificacionesService';
import { generarTokenRastreoCliente } from '@/utils/despachoDomiciliosUtils';
import { calcularTiempoObjetivoItems } from '@/utils/estacionesCocinaUtils';

const COL_TIQUETERAS = 'tiqueteras_comidas';
const COL_MOVIMIENTOS = 'movimientos_tiqueteras';

const MODALIDADES_VALIDAS: ReadonlySet<ModalidadPlanTiquetera> = new Set([
  'semanal',
  'quincenal',
  'mensual',
  'personalizado',
]);

const ENTREGAS_VALIDAS: ReadonlySet<ModalidadEntregaHabitual> = new Set([
  'salon',
  'para_llevar',
  'domicilio',
]);

const DIAS_VALIDOS: ReadonlySet<DiaSemanaTiquetera> = new Set([
  'lun',
  'mar',
  'mie',
  'jue',
  'vie',
  'sab',
  'dom',
]);

function mapTiqueteraDoc(id: string, data: Record<string, unknown>): TiqueteraDigital {
  const modRaw = data.modalidad as ModalidadPlanTiquetera;
  const modalidad: ModalidadPlanTiquetera = MODALIDADES_VALIDAS.has(modRaw)
    ? modRaw
    : 'mensual';

  const entRaw = data.modalidadEntregaHabitual as ModalidadEntregaHabitual;
  const modalidadEntregaHabitual: ModalidadEntregaHabitual = ENTREGAS_VALIDAS.has(entRaw)
    ? entRaw
    : 'salon';

  const estRaw = data.estado;
  const estado: EstadoTiqueteraAlmacenado =
    estRaw === 'agotada' || estRaw === 'pausada' || estRaw === 'anulada'
      ? estRaw
      : 'activa';

  const metodoPagoEmision: MetodoPago =
    data.metodoPagoEmision === 'transferencia' ? 'transferencia' : 'efectivo';

  const creditosTotales = Math.max(1, sanitizarCreditosTiquetera(Number(data.creditosTotales || 10)));
  const creditosDisponibles = Math.max(
    0,
    Math.min(creditosTotales, sanitizarCreditosTiquetera(Number(data.creditosDisponibles ?? 0)))
  );
  const creditosConsumidos = Math.max(
    0,
    Math.min(
      creditosTotales,
      sanitizarCreditosTiquetera(
        Number(data.creditosConsumidos ?? creditosTotales - creditosDisponibles)
      )
    )
  );
  const precioPlanCOP = sanitizarMontoTiqueteraCOP(Number(data.precioPlanCOP || 0));
  const valorUnitarioComidaCOP =
    sanitizarMontoTiqueteraCOP(Number(data.valorUnitarioComidaCOP || 0)) ||
    calcularValorUnitarioComida(precioPlanCOP, creditosTotales);

  const diasHabituales = Array.isArray(data.diasHabituales)
    ? data.diasHabituales.filter((d): d is DiaSemanaTiquetera =>
        DIAS_VALIDOS.has(d as DiaSemanaTiquetera)
      )
    : undefined;

  return {
    negocioId: String(data.negocioId || ''),
    codigo: String(data.codigo || ''),
    clienteId:
      typeof data.clienteId === 'string' && data.clienteId ? data.clienteId : undefined,
    titularNombre: String(data.titularNombre || 'Titular sin nombre'),
    titularTelefono:
      typeof data.titularTelefono === 'string' && data.titularTelefono
        ? data.titularTelefono
        : undefined,
    empresa: typeof data.empresa === 'string' && data.empresa ? data.empresa : undefined,
    nombrePlan: String(data.nombrePlan || 'Plan de Almuerzos'),
    modalidad,
    creditosTotales,
    creditosDisponibles,
    creditosConsumidos,
    creditosTotalesHistorico: Math.max(
      creditosTotales,
      sanitizarCreditosTiquetera(Number(data.creditosTotalesHistorico ?? creditosTotales))
    ),
    creditosConsumidosHistorico: Math.max(
      creditosConsumidos,
      sanitizarCreditosTiquetera(Number(data.creditosConsumidosHistorico ?? creditosConsumidos))
    ),
    precioPlanCOP,
    valorUnitarioComidaCOP,
    totalRecaudadoHistoricoCOP: Math.max(
      precioPlanCOP,
      sanitizarMontoTiqueteraCOP(Number(data.totalRecaudadoHistoricoCOP ?? precioPlanCOP))
    ),
    cantidadRenovaciones: Math.max(
      0,
      Math.round(Number(data.cantidadRenovaciones || 0))
    ),
    metodoPagoEmision,
    referenciaTransferenciaEmision:
      typeof data.referenciaTransferenciaEmision === 'string' &&
      data.referenciaTransferenciaEmision
        ? data.referenciaTransferenciaEmision
        : undefined,
    modalidadEntregaHabitual,
    direccionHabitual:
      typeof data.direccionHabitual === 'string' && data.direccionHabitual
        ? data.direccionHabitual
        : undefined,
    barrioHabitual:
      typeof data.barrioHabitual === 'string' && data.barrioHabitual
        ? data.barrioHabitual
        : undefined,
    horarioAlmuerzoHabitual:
      typeof data.horarioAlmuerzoHabitual === 'string' && data.horarioAlmuerzoHabitual
        ? data.horarioAlmuerzoHabitual
        : undefined,
    preferenciasDieteticas:
      typeof data.preferenciasDieteticas === 'string' && data.preferenciasDieteticas
        ? data.preferenciasDieteticas
        : undefined,
    incluyeEnListaDiariaCocina: data.incluyeEnListaDiariaCocina !== false,
    ...(diasHabituales && diasHabituales.length > 0 ? { diasHabituales } : {}),
    estado,
    motivoEstado:
      typeof data.motivoEstado === 'string' && data.motivoEstado
        ? data.motivoEstado
        : undefined,
    fechaInicio: parseFechaTiquetera(data.fechaInicio) || new Date(),
    fechaVencimiento:
      parseFechaTiquetera(data.fechaVencimiento) ||
      calcularFechaVencimientoTiquetera(new Date(), 30),
    ultimaRedencionEn: parseFechaTiquetera(data.ultimaRedencionEn) || undefined,
    ultimaRedencionFechaIso:
      typeof data.ultimaRedencionFechaIso === 'string' && data.ultimaRedencionFechaIso
        ? data.ultimaRedencionFechaIso
        : undefined,
    ultimaRenovacionEn: parseFechaTiquetera(data.ultimaRenovacionEn) || undefined,
    recordatorioWhatsAppEn:
      parseFechaTiquetera(data.recordatorioWhatsAppEn) || undefined,
    notas: typeof data.notas === 'string' && data.notas ? data.notas : undefined,
    creadoPor:
      typeof data.creadoPor === 'string' && data.creadoPor ? data.creadoPor : undefined,
    creadoEn: parseFechaTiquetera(data.creadoEn) || new Date(),
    actualizadoEn: parseFechaTiquetera(data.actualizadoEn) || new Date(),
    id,
  };
}

function mapMovimientoTiqueteraDoc(
  id: string,
  data: Record<string, unknown>
): MovimientoTiquetera {
  const fechaParsed = parseFechaTiquetera(data.fecha) || new Date();
  return {
    negocioId: String(data.negocioId || ''),
    tiqueteraId: String(data.tiqueteraId || ''),
    tiqueteraCodigo: String(data.tiqueteraCodigo || ''),
    titularNombre: String(data.titularNombre || ''),
    tipo: (data.tipo as MovimientoTiquetera['tipo']) || 'emision',
    creditosCantidad: sanitizarCreditosTiquetera(Number(data.creditosCantidad || 0)),
    creditosPrevios: sanitizarCreditosTiquetera(Number(data.creditosPrevios || 0)),
    creditosResultantes: sanitizarCreditosTiquetera(Number(data.creditosResultantes || 0)),
    montoCOP: sanitizarMontoTiqueteraCOP(Number(data.montoCOP || 0)),
    valorReferenciaCOP:
      typeof data.valorReferenciaCOP === 'number'
        ? sanitizarMontoTiqueteraCOP(data.valorReferenciaCOP)
        : undefined,
    codigoComprobante: String(
      data.codigoComprobante || `TIQ-${id.slice(-6).toUpperCase()}`
    ),
    canal: data.canal as CanalConsumoTiquetera | undefined,
    metodoPago:
      data.metodoPago === 'efectivo' || data.metodoPago === 'transferencia'
        ? data.metodoPago
        : undefined,
    referenciaTransferencia:
      typeof data.referenciaTransferencia === 'string' && data.referenciaTransferencia
        ? data.referenciaTransferencia
        : undefined,
    ventaId: typeof data.ventaId === 'string' && data.ventaId ? data.ventaId : undefined,
    domicilioId:
      typeof data.domicilioId === 'string' && data.domicilioId
        ? data.domicilioId
        : undefined,
    cuentaMesaId:
      typeof data.cuentaMesaId === 'string' && data.cuentaMesaId
        ? data.cuentaMesaId
        : undefined,
    mesaNombre:
      typeof data.mesaNombre === 'string' && data.mesaNombre ? data.mesaNombre : undefined,
    items: Array.isArray(data.items) ? (data.items as ItemVenta[]) : undefined,
    fechaIso:
      typeof data.fechaIso === 'string' && data.fechaIso
        ? data.fechaIso
        : obtenerFechaIsoColombia(fechaParsed),
    fecha: fechaParsed,
    notas: typeof data.notas === 'string' && data.notas ? data.notas : undefined,
    responsableNombre:
      typeof data.responsableNombre === 'string' && data.responsableNombre
        ? data.responsableNombre
        : undefined,
    id,
  };
}

function notificarAlertaBajaTiquetera(
  tenantId: string,
  tiquetera: TiqueteraDigital
): void {
  if (tiquetera.creditosDisponibles > 2) return;
  const esAgotada = tiquetera.creditosDisponibles === 0;
  crearAlertaSilenciosa(tenantId, {
    modulo: 'pedidos',
    tipo: esAgotada ? 'tiquetera_agotada' : 'tiquetera_por_renovar',
    titulo: esAgotada
      ? `Tiquetera agotada · ${tiquetera.titularNombre}`
      : `Tiquetera por renovar (${tiquetera.creditosDisponibles} rest.)`,
    mensaje: `${tiquetera.codigo} (${tiquetera.nombrePlan}) de ${tiquetera.titularNombre} tiene ${tiquetera.creditosDisponibles} comida(s) disponible(s).`,
    urgencia: esAgotada ? 'alta' : 'media',
    enlace: '/tiqueteras?tab=renovaciones',
    origen: 'automatico',
  });
}

/**
 * Suscripción en tiempo real a todas las tiqueteras digitales del negocio activo.
 */
export function suscribirTiqueteras(
  negocioId: string,
  onData: (tiqueteras: TiqueteraDigital[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const tenantId = requireTenantId(negocioId);
  const colRef = collection(db, COL_TIQUETERAS);
  const q = query(colRef, where('negocioId', '==', tenantId), orderBy('creadoEn', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const lista = snapshot.docs.map((docSnap) =>
        mapTiqueteraDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      onData(lista);
    },
    (err) => {
      console.warn('Fallback en suscripción de tiqueteras:', err);
      const qFallback = query(colRef, where('negocioId', '==', tenantId));
      onSnapshot(
        qFallback,
        (snap) => {
          const lista = snap.docs
            .map((docSnap) =>
              mapTiqueteraDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
            )
            .sort((a, b) => {
              const fa = parseFechaTiquetera(a.creadoEn)?.getTime() || 0;
              const fb = parseFechaTiquetera(b.creadoEn)?.getTime() || 0;
              return fb - fa;
            });
          onData(lista);
        },
        (fallbackErr) => {
          onError?.(
            fallbackErr instanceof Error ? fallbackErr : new Error(String(fallbackErr))
          );
        }
      );
    }
  );
}

/**
 * Suscripción en tiempo real al libro de movimientos de tiqueteras del negocio activo.
 */
export function suscribirMovimientosTiqueteras(
  negocioId: string,
  onData: (movimientos: MovimientoTiquetera[]) => void,
  onError?: (error: Error) => void,
  opciones?: { limite?: number }
): Unsubscribe {
  const tenantId = requireTenantId(negocioId);
  const maxDocs = opciones?.limite ?? 250;
  const colRef = collection(db, COL_MOVIMIENTOS);
  const q = query(
    colRef,
    where('negocioId', '==', tenantId),
    orderBy('fecha', 'desc'),
    limit(maxDocs)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const movs = snapshot.docs.map((docSnap) =>
        mapMovimientoTiqueteraDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      onData(movs);
    },
    (err) => {
      console.warn('Fallback en suscripción de movimientos de tiqueteras:', err);
      const qFallback = query(colRef, where('negocioId', '==', tenantId), limit(maxDocs));
      onSnapshot(
        qFallback,
        (snap) => {
          const movs = snap.docs
            .map((docSnap) =>
              mapMovimientoTiqueteraDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
            )
            .sort((a, b) => {
              const fa = parseFechaTiquetera(a.fecha)?.getTime() || 0;
              const fb = parseFechaTiquetera(b.fecha)?.getTime() || 0;
              return fb - fa;
            });
          onData(movs);
        },
        (fallbackErr) => {
          onError?.(
            fallbackErr instanceof Error ? fallbackErr : new Error(String(fallbackErr))
          );
        }
      );
    }
  );
}

/**
 * Emite una nueva tiquetera digital de comidas prepagadas offline de forma transaccional.
 */
export async function emitirTiqueteraDigital(
  negocioId: string,
  input: EmitirTiqueteraInput
): Promise<{ tiquetera: TiqueteraDigital; movimiento: MovimientoTiquetera }> {
  const tenantId = requireTenantId(negocioId);
  const titularNombre = input.titularNombre.trim();
  const nombrePlan = input.nombrePlan.trim();
  const cantidadComidas = sanitizarCreditosTiquetera(input.cantidadComidas);
  const precioPlanCOP = sanitizarMontoTiqueteraCOP(input.precioPlanCOP);
  const vigenciaDias = Math.max(1, Math.min(365, Math.round(input.vigenciaDias || 30)));

  if (titularNombre.length < 2) {
    throw new Error('El nombre del titular es obligatorio (mínimo 2 caracteres).');
  }
  if (nombrePlan.length < 2) {
    throw new Error('El nombre del plan es obligatorio.');
  }
  if (cantidadComidas < 1 || cantidadComidas > 365) {
    throw new Error('La cantidad de comidas debe estar entre 1 y 365.');
  }
  if (precioPlanCOP <= 0) {
    throw new Error('El precio del plan debe ser mayor a $0 COP.');
  }
  if (input.metodoPago !== 'efectivo' && input.metodoPago !== 'transferencia') {
    throw new Error('Solo se admite pago offline en efectivo o transferencia.');
  }

  const ahora = Timestamp.now();
  const ahoraDate = ahora.toDate();
  const hoyIso = obtenerFechaIsoColombia(ahoraDate);
  const codigo = input.codigoPersonalizado?.trim()
    ? normalizarCodigoTiquetera(input.codigoPersonalizado)
    : generarCodigoUnicoTiquetera(ahoraDate);

  if (codigo.length < 4 || codigo.length > 40) {
    throw new Error('El código de la tiquetera debe tener entre 4 y 40 caracteres.');
  }

  const tiqueteraId = `tiq_${tenantId}_${codigo}`;
  const tiqRef = doc(db, COL_TIQUETERAS, tiqueteraId);
  const movRef = doc(collection(db, COL_MOVIMIENTOS));
  const codigoComprobante = generarCodigoComprobanteTiquetera('emision', ahoraDate);
  const fechaVencimientoDate = calcularFechaVencimientoTiquetera(ahoraDate, vigenciaDias);
  const fechaVencimientoTs = Timestamp.fromDate(fechaVencimientoDate);
  const valorUnitarioComidaCOP = calcularValorUnitarioComida(precioPlanCOP, cantidadComidas);
  const telefonoNorm = input.titularTelefono
    ? normalizarTelefono(input.titularTelefono) || input.titularTelefono.trim()
    : '';
  const diasHabituales = Array.isArray(input.diasHabituales)
    ? input.diasHabituales.filter((d) => DIAS_VALIDOS.has(d))
    : [];

  const resultado = await runTransaction(db, async (tx) => {
    const existente = await tx.get(tiqRef);
    if (existente.exists()) {
      throw new Error(`Ya existe una tiquetera registrada con el código ${codigo}.`);
    }

    const tiqData: Record<string, unknown> = {
      negocioId: tenantId,
      codigo,
      ...(input.clienteId?.trim() ? { clienteId: input.clienteId.trim() } : {}),
      titularNombre,
      ...(telefonoNorm ? { titularTelefono: telefonoNorm } : {}),
      ...(input.empresa?.trim() ? { empresa: input.empresa.trim() } : {}),
      nombrePlan,
      modalidad: input.modalidad,
      creditosTotales: cantidadComidas,
      creditosDisponibles: cantidadComidas,
      creditosConsumidos: 0,
      creditosTotalesHistorico: cantidadComidas,
      creditosConsumidosHistorico: 0,
      precioPlanCOP,
      valorUnitarioComidaCOP,
      totalRecaudadoHistoricoCOP: precioPlanCOP,
      cantidadRenovaciones: 0,
      metodoPagoEmision: input.metodoPago,
      ...(input.referenciaTransferencia?.trim()
        ? { referenciaTransferenciaEmision: input.referenciaTransferencia.trim() }
        : {}),
      modalidadEntregaHabitual: input.modalidadEntregaHabitual,
      ...(input.direccionHabitual?.trim()
        ? { direccionHabitual: input.direccionHabitual.trim() }
        : {}),
      ...(input.barrioHabitual?.trim()
        ? { barrioHabitual: input.barrioHabitual.trim() }
        : {}),
      ...(input.horarioAlmuerzoHabitual?.trim()
        ? { horarioAlmuerzoHabitual: input.horarioAlmuerzoHabitual.trim() }
        : {}),
      ...(input.preferenciasDieteticas?.trim()
        ? { preferenciasDieteticas: input.preferenciasDieteticas.trim() }
        : {}),
      incluyeEnListaDiariaCocina: input.incluyeEnListaDiariaCocina !== false,
      ...(diasHabituales.length > 0 ? { diasHabituales } : {}),
      estado: 'activa',
      fechaInicio: ahora,
      fechaVencimiento: fechaVencimientoTs,
      ...(input.notas?.trim() ? { notas: input.notas.trim() } : {}),
      ...(input.responsableNombre?.trim()
        ? { creadoPor: input.responsableNombre.trim() }
        : {}),
      creadoEn: ahora,
      actualizadoEn: ahora,
    };

    const movData: Record<string, unknown> = {
      negocioId: tenantId,
      tiqueteraId,
      tiqueteraCodigo: codigo,
      titularNombre,
      tipo: 'emision',
      creditosCantidad: cantidadComidas,
      creditosPrevios: 0,
      creditosResultantes: cantidadComidas,
      montoCOP: precioPlanCOP,
      valorReferenciaCOP: precioPlanCOP,
      codigoComprobante,
      metodoPago: input.metodoPago,
      ...(input.referenciaTransferencia?.trim()
        ? { referenciaTransferencia: input.referenciaTransferencia.trim() }
        : {}),
      fechaIso: hoyIso,
      fecha: ahora,
      ...(input.notas?.trim() ? { notas: input.notas.trim() } : {}),
      ...(input.responsableNombre?.trim()
        ? { responsableNombre: input.responsableNombre.trim() }
        : {}),
    };

    tx.set(tiqRef, tiqData);
    tx.set(movRef, movData);

    return {
      tiquetera: mapTiqueteraDoc(tiqueteraId, tiqData),
      movimiento: mapMovimientoTiqueteraDoc(movRef.id, movData),
    };
  });

  registrarEventoAuditoriaSilencioso({
    negocioId: tenantId,
    categoria: 'acceso_personal',
    severidad: 'informativa',
    titulo: `Emisión Tiquetera ${codigo} · ${titularNombre}`,
    descripcion: `${nombrePlan} (${cantidadComidas} comidas) por $${precioPlanCOP.toLocaleString('es-CO')} en ${input.metodoPago}.`,
    montoImpacto: precioPlanCOP,
    responsableNombre: input.responsableNombre || 'Cajero POS',
    responsableRol: 'cajero',
    entidadTipo: 'caja',
    referenciaId: resultado.tiquetera.id,
  });

  return resultado;
}

/**
 * Renueva o recarga un nuevo ciclo de comidas en una tiquetera existente (100 % offline).
 */
export async function renovarTiqueteraDigital(
  negocioId: string,
  input: RenovarTiqueteraInput
): Promise<{ tiquetera: TiqueteraDigital; movimiento: MovimientoTiquetera }> {
  const tenantId = requireTenantId(negocioId);
  const cantidadComidas = sanitizarCreditosTiquetera(input.cantidadComidas);
  const precioPlanCOP = sanitizarMontoTiqueteraCOP(input.precioPlanCOP);
  const vigenciaDias = Math.max(1, Math.min(365, Math.round(input.vigenciaDias || 30)));

  if (cantidadComidas < 1 || cantidadComidas > 365) {
    throw new Error('La cantidad de comidas para renovar debe estar entre 1 y 365.');
  }
  if (precioPlanCOP <= 0) {
    throw new Error('El precio de renovación debe ser mayor a $0 COP.');
  }
  if (input.metodoPago !== 'efectivo' && input.metodoPago !== 'transferencia') {
    throw new Error('Método de pago no permitido. Solo efectivo o transferencia.');
  }

  const tiqRef = doc(db, COL_TIQUETERAS, input.tiqueteraId);
  const movRef = doc(collection(db, COL_MOVIMIENTOS));
  const ahora = Timestamp.now();
  const ahoraDate = ahora.toDate();
  const hoyIso = obtenerFechaIsoColombia(ahoraDate);
  const codigoComprobante = generarCodigoComprobanteTiquetera('renovacion', ahoraDate);

  const resultado = await runTransaction(db, async (tx) => {
    const snap = await tx.get(tiqRef);
    if (!snap.exists()) {
      throw new Error('La tiquetera seleccionada no existe.');
    }
    const raw = snap.data() as Record<string, unknown>;
    if (raw.negocioId !== tenantId) {
      throw new Error('La tiquetera no pertenece al negocio activo.');
    }

    const actual = mapTiqueteraDoc(snap.id, raw);
    if (actual.estado === 'anulada') {
      throw new Error('Una tiquetera anulada no puede renovarse.');
    }

    const acumular = input.acumularCreditosRestantes !== false;
    const creditosPrevios = actual.creditosDisponibles;
    const nuevosDisponibles = Math.min(
      730,
      acumular ? creditosPrevios + cantidadComidas : cantidadComidas
    );
    const nuevosTotales = Math.min(730, Math.max(nuevosDisponibles, cantidadComidas + (acumular ? creditosPrevios : 0)));
    const nuevaFechaVencDate = calcularFechaVencimientoTiquetera(ahoraDate, vigenciaDias);
    const nuevaFechaVencTs = Timestamp.fromDate(nuevaFechaVencDate);
    const valorUnit = calcularValorUnitarioComida(precioPlanCOP, cantidadComidas);
    const nombrePlanFinal = input.nombrePlan.trim() || actual.nombrePlan;

    const updates: Record<string, unknown> = {
      nombrePlan: nombrePlanFinal,
      modalidad: input.modalidad,
      creditosTotales: nuevosTotales,
      creditosDisponibles: nuevosDisponibles,
      creditosConsumidos: 0,
      creditosTotalesHistorico: actual.creditosTotalesHistorico + cantidadComidas,
      precioPlanCOP,
      valorUnitarioComidaCOP: valorUnit,
      totalRecaudadoHistoricoCOP: actual.totalRecaudadoHistoricoCOP + precioPlanCOP,
      cantidadRenovaciones: actual.cantidadRenovaciones + 1,
      estado: 'activa',
      fechaVencimiento: nuevaFechaVencTs,
      ultimaRenovacionEn: ahora,
      actualizadoEn: ahora,
    };

    const movData: Record<string, unknown> = {
      negocioId: tenantId,
      tiqueteraId: actual.id,
      tiqueteraCodigo: actual.codigo,
      titularNombre: actual.titularNombre,
      tipo: 'renovacion',
      creditosCantidad: cantidadComidas,
      creditosPrevios,
      creditosResultantes: nuevosDisponibles,
      montoCOP: precioPlanCOP,
      valorReferenciaCOP: precioPlanCOP,
      codigoComprobante,
      metodoPago: input.metodoPago,
      ...(input.referenciaTransferencia?.trim()
        ? { referenciaTransferencia: input.referenciaTransferencia.trim() }
        : {}),
      fechaIso: hoyIso,
      fecha: ahora,
      notas:
        input.notas?.trim() ||
        `Renovación ${nombrePlanFinal} (+${cantidadComidas} comidas).`,
      ...(input.responsableNombre?.trim()
        ? { responsableNombre: input.responsableNombre.trim() }
        : {}),
    };

    tx.update(tiqRef, updates);
    tx.set(movRef, movData);

    const actualizada: TiqueteraDigital = {
      ...actual,
      nombrePlan: nombrePlanFinal,
      modalidad: input.modalidad,
      creditosTotales: nuevosTotales,
      creditosDisponibles: nuevosDisponibles,
      creditosConsumidos: 0,
      creditosTotalesHistorico: actual.creditosTotalesHistorico + cantidadComidas,
      precioPlanCOP,
      valorUnitarioComidaCOP: valorUnit,
      totalRecaudadoHistoricoCOP: actual.totalRecaudadoHistoricoCOP + precioPlanCOP,
      cantidadRenovaciones: actual.cantidadRenovaciones + 1,
      estado: 'activa',
      fechaVencimiento: nuevaFechaVencDate,
      ultimaRenovacionEn: ahoraDate,
      actualizadoEn: ahoraDate,
    };

    return {
      tiquetera: actualizada,
      movimiento: mapMovimientoTiqueteraDoc(movRef.id, movData),
    };
  });

  registrarEventoAuditoriaSilencioso({
    negocioId: tenantId,
    categoria: 'acceso_personal',
    severidad: 'informativa',
    titulo: `Renovación Tiquetera ${resultado.tiquetera.codigo} · ${resultado.tiquetera.titularNombre}`,
    descripcion: `+${cantidadComidas} comidas por $${precioPlanCOP.toLocaleString('es-CO')} (${input.metodoPago}). Disponibles: ${resultado.tiquetera.creditosDisponibles}.`,
    montoImpacto: precioPlanCOP,
    responsableNombre: input.responsableNombre || 'Cajero POS',
    responsableRol: 'cajero',
    entidadTipo: 'caja',
    referenciaId: resultado.movimiento.id,
  });

  return resultado;
}

/**
 * Redime 1 o más comidas directamente desde `/tiqueteras` o la Lista Diaria de Cocina,
 * opcionalmente despachando la comanda a Cocina (KDS).
 */
export async function redimirCreditoTiqueteraDirecto(
  negocioId: string,
  input: RedimirTiqueteraInput
): Promise<{
  tiquetera: TiqueteraDigital;
  movimiento: MovimientoTiquetera;
  comandaId?: string;
}> {
  const tenantId = requireTenantId(negocioId);
  const creditosSolicitados = sanitizarCreditosTiquetera(input.creditosARedimir ?? 1);
  if (creditosSolicitados < 1) {
    throw new Error('Debes redimir al menos 1 comida.');
  }

  const tiqRef = doc(db, COL_TIQUETERAS, input.tiqueteraId);
  const movRef = doc(collection(db, COL_MOVIMIENTOS));
  const comandaRef = input.enviarComandaCocina ? doc(collection(db, 'domicilios')) : null;
  const ahora = Timestamp.now();
  const ahoraDate = ahora.toDate();
  const hoyIso = obtenerFechaIsoColombia(ahoraDate);
  const codigoComprobante = generarCodigoComprobanteTiquetera('redencion', ahoraDate);

  const resultado = await runTransaction(db, async (tx) => {
    const snap = await tx.get(tiqRef);
    if (!snap.exists()) {
      throw new Error('La tiquetera seleccionada no existe.');
    }
    const raw = snap.data() as Record<string, unknown>;
    if (raw.negocioId !== tenantId) {
      throw new Error('La tiquetera no pertenece al negocio activo.');
    }

    const actual = mapTiqueteraDoc(snap.id, raw);
    const evalRed = evaluarRedencionTiquetera(actual, creditosSolicitados, ahoraDate);
    if (!evalRed.valido) {
      throw new Error(evalRed.motivoRechazo || 'No se pudo redimir la comida.');
    }

    const nuevosDisponibles = evalRed.creditosRestantes;
    const nuevosConsumidos = Math.min(
      actual.creditosTotales,
      actual.creditosConsumidos + evalRed.creditosARedimir
    );
    const nuevoEstado: EstadoTiqueteraAlmacenado =
      nuevosDisponibles <= 0 ? 'agotada' : 'activa';

    tx.update(tiqRef, {
      creditosDisponibles: nuevosDisponibles,
      creditosConsumidos: nuevosConsumidos,
      creditosConsumidosHistorico:
        actual.creditosConsumidosHistorico + evalRed.creditosARedimir,
      estado: nuevoEstado,
      ultimaRedencionEn: ahora,
      ultimaRedencionFechaIso: hoyIso,
      actualizadoEn: ahora,
    });

    if (comandaRef) {
      const itemsComanda: ItemVenta[] =
        input.items && input.items.length > 0
          ? input.items
          : [
              {
                tipo: 'producto',
                referenciaId: `tiquetera_${actual.id}`,
                nombre: `Almuerzo Tiquetera (${actual.nombrePlan})`,
                cantidad: evalRed.creditosARedimir,
                precioUnitario: 0,
                subtotal: 0,
                notas: actual.preferenciasDieteticas || undefined,
              },
            ];

      const tipoServicio =
        actual.modalidadEntregaHabitual === 'domicilio'
          ? 'domicilio'
          : actual.modalidadEntregaHabitual === 'para_llevar'
            ? 'para_llevar'
            : 'salon';

      const notasCocina = [
        `Tiquetera ${actual.codigo}`,
        actual.preferenciasDieteticas ? `Pref: ${actual.preferenciasDieteticas}` : '',
        input.notas?.trim() || '',
      ]
        .filter(Boolean)
        .join(' · ');

      tx.set(comandaRef, {
        negocioId: tenantId,
        clienteNombre: actual.titularNombre,
        clienteTelefono: actual.titularTelefono || '',
        direccion:
          actual.modalidadEntregaHabitual === 'domicilio'
            ? actual.direccionHabitual || 'Domicilio Tiquetera'
            : tipoServicio === 'para_llevar'
              ? 'Mostrador / Para llevar'
              : 'Salón / Comedor',
        barrio: actual.barrioHabitual || 'Tiquetera',
        items: itemsComanda,
        total: 0,
        metodoPago: actual.metodoPagoEmision,
        origen: 'pos',
        estado: 'pendiente',
        tipoServicio,
        pagado: true,
        tiqueteraId: actual.id,
        tiqueteraCodigo: actual.codigo,
        creditosTiqueteraRedimidos: evalRed.creditosARedimir,
        rastreoToken: generarTokenRastreoCliente(),
        ...(notasCocina ? { notas: notasCocina } : {}),
        tiempoObjetivoMin: calcularTiempoObjetivoItems(itemsComanda),
        creadoEn: ahora,
        actualizadoEn: ahora,
      });
    }

    const movData: Record<string, unknown> = {
      negocioId: tenantId,
      tiqueteraId: actual.id,
      tiqueteraCodigo: actual.codigo,
      titularNombre: actual.titularNombre,
      tipo: 'redencion',
      creditosCantidad: evalRed.creditosARedimir,
      creditosPrevios: actual.creditosDisponibles,
      creditosResultantes: nuevosDisponibles,
      montoCOP: 0,
      valorReferenciaCOP: evalRed.valorReferenciaCOP,
      codigoComprobante,
      canal: input.canal,
      ...(input.ventaId ? { ventaId: input.ventaId } : {}),
      ...(comandaRef
        ? { domicilioId: comandaRef.id }
        : input.domicilioId
          ? { domicilioId: input.domicilioId }
          : {}),
      ...(input.cuentaMesaId ? { cuentaMesaId: input.cuentaMesaId } : {}),
      ...(input.mesaNombre ? { mesaNombre: input.mesaNombre } : {}),
      ...(input.items && input.items.length > 0 ? { items: input.items } : {}),
      fechaIso: hoyIso,
      fecha: ahora,
      ...(input.notas?.trim() ? { notas: input.notas.trim() } : {}),
      ...(input.responsableNombre?.trim()
        ? { responsableNombre: input.responsableNombre.trim() }
        : {}),
    };

    tx.set(movRef, movData);

    const actualizada: TiqueteraDigital = {
      ...actual,
      creditosDisponibles: nuevosDisponibles,
      creditosConsumidos: nuevosConsumidos,
      creditosConsumidosHistorico:
        actual.creditosConsumidosHistorico + evalRed.creditosARedimir,
      estado: nuevoEstado,
      ultimaRedencionEn: ahoraDate,
      ultimaRedencionFechaIso: hoyIso,
      actualizadoEn: ahoraDate,
    };

    return {
      tiquetera: actualizada,
      movimiento: mapMovimientoTiqueteraDoc(movRef.id, movData),
      ...(comandaRef ? { comandaId: comandaRef.id } : {}),
    };
  });

  notificarAlertaBajaTiquetera(tenantId, resultado.tiquetera);

  registrarEventoAuditoriaSilencioso({
    negocioId: tenantId,
    categoria: 'acceso_personal',
    severidad: 'informativa',
    titulo: `Redención Tiquetera ${resultado.tiquetera.codigo} · ${resultado.tiquetera.titularNombre}`,
    descripcion: `-${creditosSolicitados} comida(s) en ${input.canal}. Disponibles: ${resultado.tiquetera.creditosDisponibles}.`,
    montoImpacto: resultado.movimiento.valorReferenciaCOP || 0,
    responsableNombre: input.responsableNombre || 'Cajero POS',
    responsableRol: 'cajero',
    entidadTipo: 'venta',
    referenciaId: resultado.comandaId || resultado.movimiento.id,
  });

  return resultado;
}

export interface RegistrarVentaConTiqueteraParams {
  tiqueteraId: string;
  creditosARedimir?: number;
  items: ItemVenta[];
  excedenteCOP?: number;
  metodoPagoExcedente?: MetodoPago;
  fotoTransferenciaPath?: string;
  tipoEntrega?: 'mostrador' | 'domicilio';
  canal?: CanalConsumoTiquetera;
  clienteNombre?: string;
  clienteTelefono?: string;
  direccion?: string;
  barrio?: string;
  cuentaMesaId?: string;
  mesaNombre?: string;
  meseroId?: string;
  meseroNombre?: string;
  responsableNombre?: string;
  notas?: string;
  datosFiscales?: DatosFiscalesTicket & {
    consecutivoFiscal?: string;
    baseGravable?: number;
    valorImpuesto?: number;
    tarifaImpuesto?: number;
    tipoImpuesto?: 'inc' | 'iva' | 'ninguno';
    resolucionDian?: string;
  };
}

/**
 * Registra de forma atómica en una transacción:
 * 1) Validación y descuento de comidas en `tiqueteras_comidas/{tiqueteraId}`
 * 2) Emisión de la venta en `ventas/{ventaId}`
 * 3) Comanda en `domicilios/{domId}` si es domicilio
 * 4) Registro inmutable en `movimientos_tiqueteras/{movId}`
 */
export async function registrarVentaConTiqueteraAtomica(
  negocioId: string,
  params: RegistrarVentaConTiqueteraParams,
  catalogo?: { productos?: Producto[]; combos?: Combo[] }
): Promise<{
  ventaId: string;
  domicilioId?: string;
  tiquetera: TiqueteraDigital;
  movimiento: MovimientoTiquetera;
  creditosRedimidos: number;
  excedentePagado: number;
}> {
  const tenantId = requireTenantId(negocioId);
  if (!Array.isArray(params.items) || params.items.length === 0) {
    throw new Error('No se puede registrar una redención sin ítems.');
  }

  const creditosSolicitados = sanitizarCreditosTiquetera(params.creditosARedimir ?? 1);
  if (creditosSolicitados < 1) {
    throw new Error('Debes redimir al menos 1 comida.');
  }

  const excedenteCOP = sanitizarMontoTiqueteraCOP(params.excedenteCOP ?? 0);
  const metodoPagoFinal: MetodoPago =
    params.metodoPagoExcedente === 'transferencia' ? 'transferencia' : 'efectivo';
  const tipoEntregaFinal = params.tipoEntrega === 'domicilio' ? 'domicilio' : 'mostrador';
  const canalFinal: CanalConsumoTiquetera =
    params.canal || (tipoEntregaFinal === 'domicilio' ? 'domicilios' : 'pos');

  const tiqRef = doc(db, COL_TIQUETERAS, params.tiqueteraId);
  const ventaRef = doc(collection(db, 'ventas'));
  const movRef = doc(collection(db, COL_MOVIMIENTOS));
  const domicilioRef =
    tipoEntregaFinal === 'domicilio' ? doc(collection(db, 'domicilios')) : null;
  const ahora = Timestamp.now();
  const ahoraDate = ahora.toDate();
  const hoyIso = obtenerFechaIsoColombia(ahoraDate);
  const codigoComprobante = generarCodigoComprobanteTiquetera('redencion', ahoraDate);

  const txResult = await runTransaction(db, async (tx) => {
    const snap = await tx.get(tiqRef);
    if (!snap.exists()) {
      throw new Error('La tiquetera seleccionada no existe.');
    }
    const raw = snap.data() as Record<string, unknown>;
    if (raw.negocioId !== tenantId) {
      throw new Error('La tiquetera no pertenece al negocio activo.');
    }

    const actual = mapTiqueteraDoc(snap.id, raw);
    const evalRed = evaluarRedencionTiquetera(actual, creditosSolicitados, ahoraDate);
    if (!evalRed.valido) {
      throw new Error(evalRed.motivoRechazo || 'No es posible aplicar la tiquetera.');
    }

    const nuevosDisponibles = evalRed.creditosRestantes;
    const nuevosConsumidos = Math.min(
      actual.creditosTotales,
      actual.creditosConsumidos + evalRed.creditosARedimir
    );
    const nuevoEstado: EstadoTiqueteraAlmacenado =
      nuevosDisponibles <= 0 ? 'agotada' : 'activa';

    const clienteNombreFinal = params.clienteNombre?.trim() || actual.titularNombre;
    const clienteTelFinal = params.clienteTelefono?.trim() || actual.titularTelefono;
    const direccionFinal = params.direccion?.trim() || actual.direccionHabitual || '';
    const barrioFinal = params.barrio?.trim() || actual.barrioHabitual || '';

    const ventaData: Record<string, unknown> = {
      negocioId: tenantId,
      items: params.items,
      subtotal: excedenteCOP,
      total: excedenteCOP,
      metodoPago: metodoPagoFinal,
      tipoEntrega: tipoEntregaFinal,
      origen: 'pos',
      fecha: ahora,
      tiqueteraId: actual.id,
      tiqueteraCodigo: actual.codigo,
      creditosTiqueteraRedimidos: evalRed.creditosARedimir,
      creditosTiqueteraRestantes: nuevosDisponibles,
      ...(domicilioRef ? { domicilioId: domicilioRef.id } : {}),
      ...(clienteNombreFinal ? { clienteNombre: clienteNombreFinal } : {}),
      ...(clienteTelFinal ? { clienteTelefono: clienteTelFinal } : {}),
      ...(tipoEntregaFinal === 'domicilio' && direccionFinal
        ? { direccion: direccionFinal }
        : {}),
      ...(tipoEntregaFinal === 'domicilio' && barrioFinal ? { barrio: barrioFinal } : {}),
      ...(params.fotoTransferenciaPath
        ? { fotoTransferenciaPath: params.fotoTransferenciaPath }
        : {}),
      ...(params.cuentaMesaId ? { cuentaMesaId: params.cuentaMesaId } : {}),
      ...(params.mesaNombre ? { mesaNombre: params.mesaNombre } : {}),
      ...(params.meseroId ? { meseroId: params.meseroId } : {}),
      ...(params.meseroNombre ? { meseroNombre: params.meseroNombre } : {}),
      ...(params.datosFiscales?.consecutivoFiscal
        ? {
            consecutivoFiscal: params.datosFiscales.consecutivoFiscal,
            baseGravable: params.datosFiscales.baseGravable,
            valorImpuesto: params.datosFiscales.valorImpuesto,
            tarifaImpuesto: params.datosFiscales.tarifaImpuesto,
            tipoImpuesto: params.datosFiscales.tipoImpuesto,
            resolucionDian: params.datosFiscales.resolucionDian,
          }
        : {}),
    };

    if (domicilioRef) {
      const notasDom = [
        `Tiquetera ${actual.codigo} (-${evalRed.creditosARedimir} comida)`,
        actual.preferenciasDieteticas ? `Pref: ${actual.preferenciasDieteticas}` : '',
        params.notas?.trim() || '',
      ]
        .filter(Boolean)
        .join(' · ');

      tx.set(domicilioRef, {
        negocioId: tenantId,
        clienteNombre: clienteNombreFinal,
        clienteTelefono: clienteTelFinal || '',
        direccion: direccionFinal || 'Domicilio Tiquetera',
        barrio: barrioFinal || 'N/A',
        items: params.items,
        total: excedenteCOP,
        metodoPago: metodoPagoFinal,
        origen: 'pos',
        estado: 'pendiente',
        tipoServicio: 'domicilio',
        pagado: true,
        ventaId: ventaRef.id,
        tiqueteraId: actual.id,
        tiqueteraCodigo: actual.codigo,
        creditosTiqueteraRedimidos: evalRed.creditosARedimir,
        rastreoToken: generarTokenRastreoCliente(),
        ...(notasDom ? { notas: notasDom } : {}),
        tiempoObjetivoMin: calcularTiempoObjetivoItems(params.items),
        creadoEn: ahora,
        actualizadoEn: ahora,
      });
    }

    const movData: Record<string, unknown> = {
      negocioId: tenantId,
      tiqueteraId: actual.id,
      tiqueteraCodigo: actual.codigo,
      titularNombre: actual.titularNombre,
      tipo: 'redencion',
      creditosCantidad: evalRed.creditosARedimir,
      creditosPrevios: actual.creditosDisponibles,
      creditosResultantes: nuevosDisponibles,
      montoCOP: excedenteCOP,
      valorReferenciaCOP: evalRed.valorReferenciaCOP,
      codigoComprobante,
      canal: canalFinal,
      ...(excedenteCOP > 0 ? { metodoPago: metodoPagoFinal } : {}),
      ventaId: ventaRef.id,
      ...(domicilioRef ? { domicilioId: domicilioRef.id } : {}),
      ...(params.cuentaMesaId ? { cuentaMesaId: params.cuentaMesaId } : {}),
      ...(params.mesaNombre ? { mesaNombre: params.mesaNombre } : {}),
      items: params.items,
      fechaIso: hoyIso,
      fecha: ahora,
      notas:
        params.notas?.trim() ||
        (excedenteCOP > 0
          ? `Redención ${evalRed.creditosARedimir} comida(s) + excedente $${excedenteCOP.toLocaleString('es-CO')} (${metodoPagoFinal}).`
          : `Cubierto con tiquetera (-${evalRed.creditosARedimir} comida).`),
      ...(params.responsableNombre?.trim()
        ? { responsableNombre: params.responsableNombre.trim() }
        : {}),
    };

    tx.update(tiqRef, {
      creditosDisponibles: nuevosDisponibles,
      creditosConsumidos: nuevosConsumidos,
      creditosConsumidosHistorico:
        actual.creditosConsumidosHistorico + evalRed.creditosARedimir,
      estado: nuevoEstado,
      ultimaRedencionEn: ahora,
      ultimaRedencionFechaIso: hoyIso,
      actualizadoEn: ahora,
    });
    tx.set(ventaRef, ventaData);
    tx.set(movRef, movData);

    const actualizada: TiqueteraDigital = {
      ...actual,
      creditosDisponibles: nuevosDisponibles,
      creditosConsumidos: nuevosConsumidos,
      creditosConsumidosHistorico:
        actual.creditosConsumidosHistorico + evalRed.creditosARedimir,
      estado: nuevoEstado,
      ultimaRedencionEn: ahoraDate,
      ultimaRedencionFechaIso: hoyIso,
      actualizadoEn: ahoraDate,
    };

    return {
      ventaId: ventaRef.id,
      ...(domicilioRef ? { domicilioId: domicilioRef.id } : {}),
      tiquetera: actualizada,
      movimiento: mapMovimientoTiqueteraDoc(movRef.id, movData),
      creditosRedimidos: evalRed.creditosARedimir,
      excedentePagado: excedenteCOP,
    };
  });

  // Descuento de inventario por escandallo (best-effort)
  (async () => {
    try {
      const prods = catalogo?.productos || (await getProductos(tenantId));
      const cmbs = catalogo?.combos || (await getCombos(tenantId));
      const consumos = calcularConsumoInsumos(params.items, prods, cmbs);
      if (consumos.length > 0) {
        await descontarStockInsumosPorVenta(
          tenantId,
          consumos,
          `Tiquetera ${txResult.tiquetera.codigo} · Venta #${txResult.ventaId.slice(-6)}`
        );
      }
    } catch (err) {
      console.warn('No se pudo descontar inventario al redimir tiquetera:', err);
    }
  })();

  const telCliente = params.clienteTelefono || txResult.tiquetera.titularTelefono;
  if (telCliente) {
    registrarCompraCliente(tenantId, {
      telefono: telCliente,
      nombre: params.clienteNombre || txResult.tiquetera.titularNombre,
      monto: excedenteCOP,
      items: params.items,
      origen: 'pos',
    }).catch((err) => {
      console.warn('No se pudo actualizar historial de cliente al redimir tiquetera:', err);
    });
  }

  notificarAlertaBajaTiquetera(tenantId, txResult.tiquetera);

  registrarEventoAuditoriaSilencioso({
    negocioId: tenantId,
    categoria: 'acceso_personal',
    severidad: 'informativa',
    titulo: `Venta con Tiquetera ${txResult.tiquetera.codigo} · #${txResult.ventaId.slice(-6).toUpperCase()}`,
    descripcion: `-${txResult.creditosRedimidos} comida(s) en ${canalFinal}. Excedente $${txResult.excedentePagado.toLocaleString('es-CO')}.`,
    montoImpacto: txResult.movimiento.valorReferenciaCOP || txResult.excedentePagado,
    responsableNombre: params.responsableNombre || 'Cajero POS',
    responsableRol: 'cajero',
    entidadTipo: 'venta',
    referenciaId: txResult.ventaId,
  });

  return txResult;
}

/**
 * Cobra y finaliza la cuenta de una mesa de salón redimiendo comidas de una tiquetera digital.
 */
export async function cobrarMesaConTiquetera(
  negocioId: string,
  params: {
    mesaId: string;
    cuentaId: string;
    tiqueteraId: string;
    creditosARedimir?: number;
    excedenteCOP?: number;
    metodoPagoExcedente?: MetodoPago;
    montoRecibido?: number;
    responsableNombre?: string;
    negocioNombre?: string;
    negocioSlug?: string;
    negocioDireccion?: string;
    negocioTelefono?: string;
  },
  catalogo?: { productos?: Producto[]; combos?: Combo[] }
): Promise<TicketVentaData> {
  const tenantId = requireTenantId(negocioId);
  const mesaRef = doc(db, 'mesas', params.mesaId);
  const cuentaRef = doc(db, 'cuentas_mesas', params.cuentaId);

  const [mesaSnap, cuentaSnap] = await Promise.all([getDoc(mesaRef), getDoc(cuentaRef)]);
  if (!mesaSnap.exists() || mesaSnap.data()?.negocioId !== tenantId) {
    throw new Error('La mesa no pertenece al negocio activo.');
  }
  if (!cuentaSnap.exists() || cuentaSnap.data()?.negocioId !== tenantId) {
    throw new Error('La cuenta no pertenece al negocio activo.');
  }

  const mesa = mesaSnap.data() as Mesa;
  const cuenta = cuentaSnap.data() as CuentaMesa;
  if (!cuenta.items || cuenta.items.length === 0) {
    throw new Error('No se puede cobrar una cuenta de mesa vacía.');
  }

  const excedenteCOP = sanitizarMontoTiqueteraCOP(params.excedenteCOP ?? 0);
  const metodoPagoFinal: MetodoPago =
    params.metodoPagoExcedente === 'transferencia' ? 'transferencia' : 'efectivo';
  const meseroNombre =
    cuenta.meseroNombre || cuenta.mesero || mesa.meseroNombre || mesa.mesero;
  const meseroId = cuenta.meseroId || mesa.meseroId;

  const res = await registrarVentaConTiqueteraAtomica(
    tenantId,
    {
      tiqueteraId: params.tiqueteraId,
      creditosARedimir: params.creditosARedimir ?? 1,
      items: cuenta.items,
      excedenteCOP,
      metodoPagoExcedente: metodoPagoFinal,
      tipoEntrega: 'mostrador',
      canal: 'mesas',
      clienteNombre: cuenta.clienteNombre,
      clienteTelefono: cuenta.clienteTelefono,
      cuentaMesaId: params.cuentaId,
      mesaNombre: cuenta.mesaNombre,
      meseroId,
      meseroNombre,
      responsableNombre: params.responsableNombre,
    },
    catalogo
  );

  const ahora = Timestamp.now();

  if (Array.isArray(cuenta.rondas)) {
    for (const r of cuenta.rondas) {
      if (r.comandaId) {
        try {
          await updateDoc(doc(db, 'domicilios', r.comandaId), {
            estado: 'entregado',
            ventaId: res.ventaId,
            actualizadoEn: ahora,
          });
        } catch {
          // Ignorar si ya fue finalizada en KDS
        }
      }
    }
  }

  await Promise.all([
    updateDoc(cuentaRef, {
      estado: 'cobrada',
      cierre: ahora,
      ventaId: res.ventaId,
      metodoPago: metodoPagoFinal,
      tiqueteraId: res.tiquetera.id,
      tiqueteraCodigo: res.tiquetera.codigo,
      creditosTiqueteraRedimidos: res.creditosRedimidos,
      totalPagado: excedenteCOP,
      saldoPendiente: 0,
      actualizadoEn: ahora,
    }),
    updateDoc(mesaRef, {
      estado: 'libre',
      cuentaActivaId: null,
      comensales: null,
      mesero: null,
      totalActual: 0,
      saldoPendiente: 0,
      apertura: null,
      actualizadoEn: ahora,
    }),
  ]);

  const cambio =
    metodoPagoFinal === 'efectivo' &&
    typeof params.montoRecibido === 'number' &&
    params.montoRecibido >= res.excedentePagado
      ? params.montoRecibido - res.excedentePagado
      : undefined;

  return {
    ventaId: res.ventaId,
    negocioNombre: params.negocioNombre || 'La Parada',
    negocioSlug: params.negocioSlug,
    negocioDireccion: params.negocioDireccion,
    negocioTelefono: params.negocioTelefono,
    fecha: new Date(),
    items: [...cuenta.items],
    subtotal: excedenteCOP,
    total: excedenteCOP,
    metodoPago: metodoPagoFinal,
    tipoEntrega: 'mostrador',
    montoRecibido: res.excedentePagado > 0 ? params.montoRecibido : undefined,
    cambio,
    clienteNombre: cuenta.clienteNombre || res.tiquetera.titularNombre,
    clienteTelefono: cuenta.clienteTelefono || res.tiquetera.titularTelefono,
    mesaNombre: cuenta.mesaNombre,
    tiqueteraCodigo: res.tiquetera.codigo,
    tiqueteraPlanNombre: res.tiquetera.nombrePlan,
    creditosTiqueteraRedimidos: res.creditosRedimidos,
    creditosTiqueteraRestantes: res.tiquetera.creditosDisponibles,
    montoExcedentePagado: res.excedentePagado,
  };
}

/**
 * Redime una tiquetera digital en 1 toque sobre un domicilio activo existente en `/domicilios`,
 * evitando duplicar ventas al finalizar la entrega.
 */
export async function redimirDomicilioExistenteConTiquetera(
  negocioId: string,
  params: {
    domicilioId: string;
    tiqueteraId: string;
    creditosARedimir?: number;
    excedenteCOP?: number;
    metodoPagoExcedente?: MetodoPago;
    responsableNombre?: string;
  },
  catalogo?: { productos?: Producto[]; combos?: Combo[] }
): Promise<{
  ventaId: string;
  tiquetera: TiqueteraDigital;
  movimiento: MovimientoTiquetera;
  creditosRedimidos: number;
}> {
  const tenantId = requireTenantId(negocioId);
  const creditosSolicitados = sanitizarCreditosTiquetera(params.creditosARedimir ?? 1);
  if (creditosSolicitados < 1) {
    throw new Error('Debes redimir al menos 1 comida.');
  }

  const excedenteCOP = sanitizarMontoTiqueteraCOP(params.excedenteCOP ?? 0);
  const metodoPagoFinal: MetodoPago =
    params.metodoPagoExcedente === 'transferencia' ? 'transferencia' : 'efectivo';

  const domRef = doc(db, 'domicilios', params.domicilioId);
  const tiqRef = doc(db, COL_TIQUETERAS, params.tiqueteraId);
  const ventaRef = doc(collection(db, 'ventas'));
  const movRef = doc(collection(db, COL_MOVIMIENTOS));
  const ahora = Timestamp.now();
  const ahoraDate = ahora.toDate();
  const hoyIso = obtenerFechaIsoColombia(ahoraDate);
  const codigoComprobante = generarCodigoComprobanteTiquetera('redencion', ahoraDate);

  const txResult = await runTransaction(db, async (tx) => {
    const [domSnap, tiqSnap] = await Promise.all([tx.get(domRef), tx.get(tiqRef)]);
    if (!domSnap.exists() || domSnap.data()?.negocioId !== tenantId) {
      throw new Error('El domicilio no pertenece al negocio activo.');
    }
    if (!tiqSnap.exists() || tiqSnap.data()?.negocioId !== tenantId) {
      throw new Error('La tiquetera no pertenece al negocio activo.');
    }

    const domRaw = domSnap.data() as Record<string, unknown>;
    if (domRaw.ventaId || domRaw.tiqueteraId) {
      throw new Error('Este domicilio ya fue cubierto o asociado a una venta.');
    }

    const actual = mapTiqueteraDoc(tiqSnap.id, tiqSnap.data() as Record<string, unknown>);
    const evalRed = evaluarRedencionTiquetera(actual, creditosSolicitados, ahoraDate);
    if (!evalRed.valido) {
      throw new Error(evalRed.motivoRechazo || 'No es posible aplicar la tiquetera.');
    }

    const nuevosDisponibles = evalRed.creditosRestantes;
    const nuevosConsumidos = Math.min(
      actual.creditosTotales,
      actual.creditosConsumidos + evalRed.creditosARedimir
    );
    const nuevoEstado: EstadoTiqueteraAlmacenado =
      nuevosDisponibles <= 0 ? 'agotada' : 'activa';

    const itemsDom = Array.isArray(domRaw.items) ? (domRaw.items as ItemVenta[]) : [];

    tx.update(tiqRef, {
      creditosDisponibles: nuevosDisponibles,
      creditosConsumidos: nuevosConsumidos,
      creditosConsumidosHistorico:
        actual.creditosConsumidosHistorico + evalRed.creditosARedimir,
      estado: nuevoEstado,
      ultimaRedencionEn: ahora,
      ultimaRedencionFechaIso: hoyIso,
      actualizadoEn: ahora,
    });

    tx.set(ventaRef, {
      negocioId: tenantId,
      items: itemsDom,
      subtotal: excedenteCOP,
      total: excedenteCOP,
      metodoPago: metodoPagoFinal,
      tipoEntrega: 'domicilio',
      origen: (domRaw.origen as 'pos' | 'whatsapp' | 'web' | 'kiosco') || 'pos',
      fecha: ahora,
      domicilioId: domSnap.id,
      direccion: String(domRaw.direccion || ''),
      barrio: String(domRaw.barrio || ''),
      clienteNombre: String(domRaw.clienteNombre || actual.titularNombre),
      clienteTelefono: String(domRaw.clienteTelefono || actual.titularTelefono || ''),
      tiqueteraId: actual.id,
      tiqueteraCodigo: actual.codigo,
      creditosTiqueteraRedimidos: evalRed.creditosARedimir,
      creditosTiqueteraRestantes: nuevosDisponibles,
    });

    tx.update(domRef, {
      pagado: true,
      ventaId: ventaRef.id,
      total: excedenteCOP,
      metodoPago: metodoPagoFinal,
      tiqueteraId: actual.id,
      tiqueteraCodigo: actual.codigo,
      creditosTiqueteraRedimidos: evalRed.creditosARedimir,
      actualizadoEn: ahora,
    });

    const movData: Record<string, unknown> = {
      negocioId: tenantId,
      tiqueteraId: actual.id,
      tiqueteraCodigo: actual.codigo,
      titularNombre: actual.titularNombre,
      tipo: 'redencion',
      creditosCantidad: evalRed.creditosARedimir,
      creditosPrevios: actual.creditosDisponibles,
      creditosResultantes: nuevosDisponibles,
      montoCOP: excedenteCOP,
      valorReferenciaCOP: evalRed.valorReferenciaCOP,
      codigoComprobante,
      canal: 'domicilios',
      ...(excedenteCOP > 0 ? { metodoPago: metodoPagoFinal } : {}),
      ventaId: ventaRef.id,
      domicilioId: domSnap.id,
      ...(itemsDom.length > 0 ? { items: itemsDom } : {}),
      fechaIso: hoyIso,
      fecha: ahora,
      notas: `Domicilio #${domSnap.id.slice(-6).toUpperCase()} cubierto con tiquetera.`,
      ...(params.responsableNombre?.trim()
        ? { responsableNombre: params.responsableNombre.trim() }
        : {}),
    };

    tx.set(movRef, movData);

    const actualizada: TiqueteraDigital = {
      ...actual,
      creditosDisponibles: nuevosDisponibles,
      creditosConsumidos: nuevosConsumidos,
      creditosConsumidosHistorico:
        actual.creditosConsumidosHistorico + evalRed.creditosARedimir,
      estado: nuevoEstado,
      ultimaRedencionEn: ahoraDate,
      ultimaRedencionFechaIso: hoyIso,
      actualizadoEn: ahoraDate,
    };

    return {
      ventaId: ventaRef.id,
      itemsDom,
      tiquetera: actualizada,
      movimiento: mapMovimientoTiqueteraDoc(movRef.id, movData),
      creditosRedimidos: evalRed.creditosARedimir,
    };
  });

  if (txResult.itemsDom.length > 0) {
    (async () => {
      try {
        const prods = catalogo?.productos || (await getProductos(tenantId));
        const cmbs = catalogo?.combos || (await getCombos(tenantId));
        const consumos = calcularConsumoInsumos(txResult.itemsDom, prods, cmbs, {
          canalServicio: 'domicilio',
          incluirEmpaques: true,
        });
        if (consumos.length > 0) {
          await descontarStockInsumosPorVenta(
            tenantId,
            consumos,
            `Domicilio Tiquetera ${txResult.tiquetera.codigo}`
          );
        }
      } catch (err) {
        console.warn('No se pudo descontar inventario al redimir domicilio con tiquetera:', err);
      }
    })();
  }

  notificarAlertaBajaTiquetera(tenantId, txResult.tiquetera);

  registrarEventoAuditoriaSilencioso({
    negocioId: tenantId,
    categoria: 'acceso_personal',
    severidad: 'informativa',
    titulo: `Domicilio con Tiquetera ${txResult.tiquetera.codigo}`,
    descripcion: `-${txResult.creditosRedimidos} comida(s) aplicada al domicilio #${params.domicilioId.slice(-6).toUpperCase()}.`,
    montoImpacto: txResult.movimiento.valorReferenciaCOP || 0,
    responsableNombre: params.responsableNombre || 'Cajero POS',
    responsableRol: 'cajero',
    entidadTipo: 'venta',
    referenciaId: txResult.ventaId,
  });

  return {
    ventaId: txResult.ventaId,
    tiquetera: txResult.tiquetera,
    movimiento: txResult.movimiento,
    creditosRedimidos: txResult.creditosRedimidos,
  };
}

/**
 * Cambia el estado administrativo de una tiquetera (pausar, reactivar, extender vigencia o anular).
 */
export async function cambiarEstadoTiquetera(
  negocioId: string,
  input: CambiarEstadoTiqueteraInput
): Promise<{ tiquetera: TiqueteraDigital; movimiento: MovimientoTiquetera }> {
  const tenantId = requireTenantId(negocioId);
  const tiqRef = doc(db, COL_TIQUETERAS, input.tiqueteraId);
  const movRef = doc(collection(db, COL_MOVIMIENTOS));
  const ahora = Timestamp.now();
  const ahoraDate = ahora.toDate();
  const hoyIso = obtenerFechaIsoColombia(ahoraDate);

  const tipoMovMap: Record<CambiarEstadoTiqueteraInput['accion'], MovimientoTiquetera['tipo']> = {
    pausar: 'pausa',
    reactivar: 'reactivacion',
    extender_vigencia: 'extension_vigencia',
    anular: 'anulacion',
  };
  const tipoMov = tipoMovMap[input.accion];
  const codigoComprobante = generarCodigoComprobanteTiquetera(tipoMov, ahoraDate);

  const resultado = await runTransaction(db, async (tx) => {
    const snap = await tx.get(tiqRef);
    if (!snap.exists()) {
      throw new Error('La tiquetera no existe.');
    }
    const raw = snap.data() as Record<string, unknown>;
    if (raw.negocioId !== tenantId) {
      throw new Error('La tiquetera no pertenece al negocio activo.');
    }

    const actual = mapTiqueteraDoc(snap.id, raw);
    if (actual.estado === 'anulada') {
      throw new Error('Una tiquetera anulada no puede modificarse.');
    }

    let nuevoEstado: EstadoTiqueteraAlmacenado = actual.estado;
    let motivoEstado = actual.motivoEstado || '';
    let fechaVencDate =
      parseFechaTiquetera(actual.fechaVencimiento) ||
      calcularFechaVencimientoTiquetera(ahoraDate, 30);
    let fechaVencTs: Timestamp | undefined = undefined;
    let notaMov = input.motivo?.trim() || '';

    if (input.accion === 'pausar') {
      nuevoEstado = 'pausada';
      motivoEstado = input.motivo?.trim() || 'Pausada temporalmente por viaje/ausencia';
      notaMov = motivoEstado;
    } else if (input.accion === 'reactivar') {
      nuevoEstado = actual.creditosDisponibles > 0 ? 'activa' : 'agotada';
      motivoEstado = '';
      notaMov = input.motivo?.trim() || 'Tiquetera reactivada';
    } else if (input.accion === 'anular') {
      nuevoEstado = 'anulada';
      motivoEstado = input.motivo?.trim() || 'Anulación administrativa';
      notaMov = motivoEstado;
    } else if (input.accion === 'extender_vigencia') {
      const dias = Math.max(1, Math.min(180, Math.round(input.diasExtension || 15)));
      const base =
        fechaVencDate.getTime() > ahoraDate.getTime() ? fechaVencDate : ahoraDate;
      fechaVencDate = calcularFechaVencimientoTiquetera(base, dias);
      fechaVencTs = Timestamp.fromDate(fechaVencDate);
      if (actual.estado !== 'pausada') {
        nuevoEstado = actual.creditosDisponibles > 0 ? 'activa' : 'agotada';
      }
      notaMov = input.motivo?.trim() || `Vigencia extendida +${dias} días`;
    }

    tx.update(tiqRef, {
      estado: nuevoEstado,
      motivoEstado,
      ...(fechaVencTs ? { fechaVencimiento: fechaVencTs } : {}),
      actualizadoEn: ahora,
    });

    const movData: Record<string, unknown> = {
      negocioId: tenantId,
      tiqueteraId: actual.id,
      tiqueteraCodigo: actual.codigo,
      titularNombre: actual.titularNombre,
      tipo: tipoMov,
      creditosCantidad: 0,
      creditosPrevios: actual.creditosDisponibles,
      creditosResultantes: actual.creditosDisponibles,
      montoCOP: 0,
      codigoComprobante,
      fechaIso: hoyIso,
      fecha: ahora,
      ...(notaMov ? { notas: notaMov } : {}),
      ...(input.responsableNombre?.trim()
        ? { responsableNombre: input.responsableNombre.trim() }
        : {}),
    };

    tx.set(movRef, movData);

    const actualizada: TiqueteraDigital = {
      ...actual,
      estado: nuevoEstado,
      motivoEstado: motivoEstado || undefined,
      fechaVencimiento: fechaVencDate,
      actualizadoEn: ahoraDate,
    };

    return {
      tiquetera: actualizada,
      movimiento: mapMovimientoTiqueteraDoc(movRef.id, movData),
    };
  });

  registrarEventoAuditoriaSilencioso({
    negocioId: tenantId,
    categoria: input.accion === 'anular' ? 'anulacion_venta' : 'acceso_personal',
    severidad: input.accion === 'anular' ? 'alta' : 'media',
    titulo: `Tiquetera ${resultado.tiquetera.codigo} · ${input.accion.replace('_', ' ')}`,
    descripcion: resultado.movimiento.notas || `Acción ${input.accion} ejecutada.`,
    montoImpacto:
      resultado.tiquetera.creditosDisponibles * resultado.tiquetera.valorUnitarioComidaCOP,
    responsableNombre: input.responsableNombre || 'Administrador',
    responsableRol: 'admin',
    entidadTipo: 'caja',
    referenciaId: resultado.tiquetera.id,
  });

  return resultado;
}

/**
 * Registra la marca temporal de recordatorio de renovación enviado por WhatsApp.
 */
export async function registrarRecordatorioWhatsAppTiquetera(
  negocioId: string,
  tiqueteraId: string
): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  const tiqRef = doc(db, COL_TIQUETERAS, tiqueteraId);
  const snap = await getDoc(tiqRef);
  if (!snap.exists() || snap.data()?.negocioId !== tenantId) {
    throw new Error('La tiquetera no pertenece al negocio activo.');
  }
  const ahora = Timestamp.now();
  await updateDoc(tiqRef, {
    recordatorioWhatsAppEn: ahora,
    actualizadoEn: ahora,
  });
}

export { evaluarEstadoTiquetera };
