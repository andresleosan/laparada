import { descuentoWeb, type CuponWeb } from './cuponStorefront';
import { resolverTarifaPorBarrio, type ConfiguracionZonasDomicilio } from './tarifaEnvio';
import { createHash } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { generateTrackingToken, isValidTrackingToken } from './orderTracking';
import { evaluarDisponibilidadNegocio } from '../utils/horariosOperativos';
import {
  construirUpdateDecrementoControl86,
  evaluarControl86Servidor,
} from '../utils/control86Server';

export const MAX_DISTINCT_ITEMS = 20;
export const MAX_TOTAL_ITEMS = 50;
export const MAX_QUANTITY_PER_ITEM = 20;
export const MAX_ORDER_TOTAL_COP = 20_000_000;
export const RATE_LIMIT_MAX_ORDERS = 10;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

const DEFAULT_TENANT_ID = 'laparada';
const ALLOWED_ORDER_KEYS = new Set([
  'negocioId',
  'idempotencyKey',
  'items',
  'clienteNombre',
  'clienteTelefono',
  'direccion',
  'barrio',
  'notas',
  'metodoPago',
  'pagaCon',
  'cupon',
  'montoConfirmadoCOP',
]);
const ALLOWED_ITEM_KEYS = new Set(['tipo', 'referenciaId', 'cantidad', 'elecciones']);

export type MetodoPagoOffline = 'efectivo' | 'transferencia';
export type TipoItemPedido = 'producto' | 'combo';

interface OpcionSolicitada {
  grupoId: string;
  opcionId: string;
}

interface GrupoPublico {
  id: string;
  nombre: string;
  obligatorio?: boolean;
  minSelecciones?: number;
  maxSelecciones?: number;
  opciones: { id: string; nombre: string; disponible?: boolean; productoId?: string }[];
}

interface EleccionValidada extends OpcionSolicitada {
  grupoNombre: string;
  opcionNombre: string;
  productoId?: string;
  cantidad: 1;
  recargoCOP: 0;
}

export interface PublicOrderItemInput {
  tipo: TipoItemPedido;
  referenciaId: string;
  cantidad: number;
  elecciones?: OpcionSolicitada[];
}

export interface PublicOrderInput {
  negocioId: string;
  idempotencyKey: string;
  items: PublicOrderItemInput[];
  clienteNombre: string;
  clienteTelefono: string;
  direccion: string;
  barrio: string;
  notas?: string;
  metodoPago: MetodoPagoOffline;
  pagaCon?: number;
  cupon?: { promocionId: string; codigo: string };
  montoConfirmadoCOP?: number;
}

export interface CatalogItemData {
  nombre?: unknown;
  categoria?: unknown;
  esPersonalizable?: boolean;
  gruposEleccion?: GrupoPublico[];
  negocioId?: unknown;
  disponible?: unknown;
  precio?: unknown;
  precioEspecial?: unknown;
  control86?: unknown;
  especialDelDia?: unknown;
}

export interface CalculatedOrderItem {
  tipo: TipoItemPedido;
  referenciaId: string;
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  eleccionesCombo?: EleccionValidada[];
}

export interface PublicOrderResult {
  codigo: string;
  total: number;
  reused: boolean;
  /** Token público para `/rastreo/:token`; ausente solo en registros idempotentes heredados. */
  rastreoToken?: string;
}

export type PublicOrderErrorCode =
  | 'invalid-argument'
  | 'failed-precondition'
  | 'not-found'
  | 'resource-exhausted';

export class PublicOrderError extends Error {
  constructor(
    public readonly code: PublicOrderErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'PublicOrderError';
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function assertOnlyKeys(value: Record<string, unknown>, allowed: Set<string>, label: string): void {
  const unknownKey = Object.keys(value).find((key) => !allowed.has(key));
  if (unknownKey) {
    throw new PublicOrderError('invalid-argument', `${label} contiene el campo no permitido ${unknownKey}`);
  }
}

export function normalizeText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') {
    throw new PublicOrderError('invalid-argument', `${label} debe ser texto`);
  }

  const normalized = value.normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (normalized.length < min || normalized.length > max || /[\u0000-\u001f\u007f]/.test(normalized)) {
    throw new PublicOrderError('invalid-argument', `${label} no cumple el formato permitido`);
  }
  return normalized;
}

function normalizePhone(value: unknown): string {
  if (typeof value !== 'string') {
    throw new PublicOrderError('invalid-argument', 'clienteTelefono debe ser texto');
  }
  const normalized = value.trim().replace(/[\s().-]/g, '');
  if (!/^\+?\d{10,15}$/.test(normalized)) {
    throw new PublicOrderError('invalid-argument', 'clienteTelefono no cumple el formato permitido');
  }
  return normalized;
}

export function parseOrderContents(data: Record<string, unknown>) {
  const negocioId = normalizeText(data.negocioId, 'negocioId', 2, 64).toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(negocioId)) {
    throw new PublicOrderError('invalid-argument', 'negocioId no cumple el formato permitido');
  }

  const idempotencyKey = normalizeText(data.idempotencyKey, 'idempotencyKey', 16, 128);
  if (!/^[A-Za-z0-9_-]+$/.test(idempotencyKey)) {
    throw new PublicOrderError('invalid-argument', 'idempotencyKey no cumple el formato permitido');
  }

  if (!Array.isArray(data.items) || data.items.length === 0 || data.items.length > MAX_DISTINCT_ITEMS) {
    throw new PublicOrderError(
      'invalid-argument',
      `items debe contener entre 1 y ${MAX_DISTINCT_ITEMS} referencias`
    );
  }

  const seen = new Set<string>();
  let totalQuantity = 0;
  const items = data.items.map((rawItem, index): PublicOrderItemInput => {
    if (!isRecord(rawItem)) {
      throw new PublicOrderError('invalid-argument', `items[${index}] debe ser un objeto`);
    }
    assertOnlyKeys(rawItem, ALLOWED_ITEM_KEYS, `items[${index}]`);

    if (rawItem.tipo !== 'producto' && rawItem.tipo !== 'combo') {
      throw new PublicOrderError('invalid-argument', `items[${index}].tipo no es válido`);
    }
    const referenciaId = normalizeText(rawItem.referenciaId, `items[${index}].referenciaId`, 1, 128);
    if (!/^[A-Za-z0-9_-]+$/.test(referenciaId)) {
      throw new PublicOrderError('invalid-argument', `items[${index}].referenciaId no es válido`);
    }
    if (!Number.isInteger(rawItem.cantidad) || (rawItem.cantidad as number) < 1 || (rawItem.cantidad as number) > MAX_QUANTITY_PER_ITEM) {
      throw new PublicOrderError(
        'invalid-argument',
        `items[${index}].cantidad debe estar entre 1 y ${MAX_QUANTITY_PER_ITEM}`
      );
    }

    const uniqueKey = `${rawItem.tipo}:${referenciaId}`;
    if (seen.has(uniqueKey)) {
      throw new PublicOrderError('invalid-argument', `La referencia ${uniqueKey} está duplicada`);
    }
    seen.add(uniqueKey);
    totalQuantity += rawItem.cantidad as number;

    let elecciones: OpcionSolicitada[] | undefined;
    if (rawItem.elecciones !== undefined) {
      if (rawItem.tipo !== 'combo' || !Array.isArray(rawItem.elecciones) || rawItem.elecciones.length > 30) {
        throw new PublicOrderError('invalid-argument', 'Selección de combo inválida');
      }
      const elegidas = new Set<string>();
      elecciones = rawItem.elecciones.map(eleccion => {
        if (!isRecord(eleccion)) throw new PublicOrderError('invalid-argument', 'Elección inválida');
        assertOnlyKeys(eleccion, new Set(['grupoId', 'opcionId']), 'Elección de combo');
        const grupoId = normalizeText(eleccion.grupoId, 'grupoId', 1, 128);
        const opcionId = normalizeText(eleccion.opcionId, 'opcionId', 1, 128);
        const clave = JSON.stringify([grupoId, opcionId]);
        if (elegidas.has(clave)) throw new PublicOrderError('invalid-argument', 'Opción duplicada');
        elegidas.add(clave);
        return { grupoId, opcionId };
      });
    }
    return {
      tipo: rawItem.tipo,
      ...(elecciones && { elecciones }),
      referenciaId,
      cantidad: rawItem.cantidad as number,
    };
  });

  if (totalQuantity > MAX_TOTAL_ITEMS) {
    throw new PublicOrderError('invalid-argument', `El pedido supera ${MAX_TOTAL_ITEMS} unidades`);
  }
  return { negocioId, items, idempotencyKey };
}

export function parsePublicOrderInput(data: unknown): PublicOrderInput {
  if (!isRecord(data)) {
    throw new PublicOrderError('invalid-argument', 'El pedido debe ser un objeto');
  }
  assertOnlyKeys(data, ALLOWED_ORDER_KEYS, 'El pedido');

  const { negocioId, items, idempotencyKey } = parseOrderContents(data);
  if (data.metodoPago !== 'efectivo' && data.metodoPago !== 'transferencia') {
    throw new PublicOrderError('invalid-argument', 'metodoPago debe ser offline');
  }
  let pagaCon: number | undefined;
  if (data.pagaCon !== undefined && data.pagaCon !== null) {
    if (data.metodoPago !== 'efectivo' || !Number.isSafeInteger(data.pagaCon) || (data.pagaCon as number) <= 0 || (data.pagaCon as number) > 50_000_000) {
      throw new PublicOrderError('invalid-argument', 'pagaCon solo admite un monto entero para efectivo');
    }
    pagaCon = data.pagaCon as number;
  }

  let cupon: PublicOrderInput['cupon'];
  if (data.cupon !== undefined) {
    if (!isRecord(data.cupon)) throw new PublicOrderError('invalid-argument', 'Cupón inválido');
    assertOnlyKeys(data.cupon, new Set(['promocionId', 'codigo']), 'cupon');
    const promocionId = normalizeText(data.cupon.promocionId, 'promocionId', 1, 128);
    if (!/^[A-Za-z0-9_-]+$/.test(promocionId)) throw new PublicOrderError('invalid-argument', 'Cupón inválido');
    cupon = { promocionId, codigo: normalizeText(data.cupon.codigo, 'codigo', 1, 64).toUpperCase() };
  }
  const montoConfirmadoCOP = data.montoConfirmadoCOP;
  if (montoConfirmadoCOP !== undefined && (typeof montoConfirmadoCOP !== 'number' ||
    !Number.isSafeInteger(montoConfirmadoCOP) || montoConfirmadoCOP <= 0 || montoConfirmadoCOP > MAX_ORDER_TOTAL_COP)) {
    throw new PublicOrderError('invalid-argument', 'Confirmación de importe inválida');
  }
  const notas = data.notas === undefined || data.notas === ''
    ? undefined
    : normalizeText(data.notas, 'notas', 1, 300);

  return {
    negocioId,
    idempotencyKey,
    items,
    clienteNombre: normalizeText(data.clienteNombre, 'clienteNombre', 2, 80),
    clienteTelefono: normalizePhone(data.clienteTelefono),
    direccion: normalizeText(data.direccion, 'direccion', 5, 180),
    barrio: normalizeText(data.barrio, 'barrio', 2, 80),
    ...(notas && { notas }),
    ...(cupon && { cupon }),
    ...(typeof montoConfirmadoCOP === 'number' && { montoConfirmadoCOP }),
    metodoPago: data.metodoPago,
    ...(pagaCon !== undefined && { pagaCon }),
  };
}

function validarOpcionesCombo(item: CatalogItemData, solicitud: PublicOrderItemInput) {
  const grupos = solicitud.tipo === 'combo' && item.esPersonalizable && Array.isArray(item.gruposEleccion)
    ? item.gruposEleccion : [];
  const solicitadas = solicitud.elecciones ?? [];
  const validadas: EleccionValidada[] = [];
  for (const grupo of grupos) {
    const elegidas = solicitadas.filter(e => e.grupoId === grupo.id);
    const minimo = Math.max(grupo.obligatorio ? 1 : 0, grupo.minSelecciones || 0);
    const maximo = Math.max(minimo, grupo.maxSelecciones || 1);
    if (elegidas.length < minimo || elegidas.length > maximo) {
      throw new PublicOrderError('failed-precondition', 'Revisa las opciones del combo');
    }
    for (const elegida of elegidas) {
      const opcion = grupo.opciones.find(o => o.id === elegida.opcionId);
      if (!opcion || opcion.disponible === false) {
        throw new PublicOrderError('failed-precondition', 'Opción de combo no disponible');
      }
      // En menú web y QR el precio publicado incluye las opciones habilitadas.
      validadas.push({
        grupoId: grupo.id, grupoNombre: grupo.nombre, opcionId: opcion.id, opcionNombre: opcion.nombre,
        ...(opcion.productoId && { productoId: opcion.productoId }), cantidad: 1, recargoCOP: 0,
      });
    }
  }
  if (validadas.length !== solicitadas.length) {
    throw new PublicOrderError('failed-precondition', 'El grupo de opciones no corresponde al combo');
  }
  return validadas;
}

export function calculateOrderItems(
  input: Pick<PublicOrderInput, 'negocioId' | 'items' | 'cupon' | 'pagaCon'>,
  catalogByReference: ReadonlyMap<string, CatalogItemData>,
  nowMs: number = Date.now()
): { items: CalculatedOrderItem[]; total: number } {
  let total = 0;
  const items = input.items.map((requested): CalculatedOrderItem => {
    const key = `${requested.tipo}:${requested.referenciaId}`;
    const catalogItem = catalogByReference.get(key);
    if (!catalogItem) {
      throw new PublicOrderError('not-found', 'Uno o más productos ya no existen');
    }

    const belongsToTenant = input.negocioId === DEFAULT_TENANT_ID
      ? catalogItem.negocioId === undefined || catalogItem.negocioId === DEFAULT_TENANT_ID
      : catalogItem.negocioId === input.negocioId;
    if (!belongsToTenant) {
      throw new PublicOrderError('failed-precondition', 'El producto no pertenece al negocio solicitado');
    }
    const eval86 = evaluarControl86Servidor(catalogItem, requested.cantidad, nowMs);
    if (!eval86.permitido) {
      throw new PublicOrderError(
        'failed-precondition',
        eval86.motivo || 'Uno o más productos no están disponibles'
      );
    }
    const rawPrice = requested.tipo === 'producto' ? catalogItem.precio : catalogItem.precioEspecial;
    if (!Number.isSafeInteger(rawPrice) || (rawPrice as number) <= 0) {
      throw new PublicOrderError('failed-precondition', 'El catálogo contiene un precio inválido');
    }
    const nombre = normalizeText(catalogItem.nombre, 'nombre de catálogo', 1, 120);
    const subtotal = (rawPrice as number) * requested.cantidad;
    if (!Number.isSafeInteger(subtotal)) {
      throw new PublicOrderError('failed-precondition', 'El subtotal calculado no es válido');
    }
    total += subtotal;

    const eleccionesCombo = validarOpcionesCombo(catalogItem, requested);
    return {
      tipo: requested.tipo,
      ...(eleccionesCombo.length > 0 && { eleccionesCombo }),
      referenciaId: requested.referenciaId,
      nombre,
      cantidad: requested.cantidad,
      precioUnitario: rawPrice as number,
      subtotal,
    };
  });

  if (!Number.isSafeInteger(total) || total <= 0 || total > MAX_ORDER_TOTAL_COP) {
    throw new PublicOrderError('failed-precondition', 'El total calculado está fuera del límite permitido');
  }
  if (!input.cupon && input.pagaCon !== undefined && input.pagaCon < total) {
    throw new PublicOrderError('failed-precondition', 'El monto indicado para efectivo es menor al total');
  }

  return { items, total };
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function createOrderFingerprint(input: PublicOrderInput): string {
  return hash(JSON.stringify(input));
}

export function createPublicClientKey(appId: string | undefined, ip: string | undefined): string {
  return hash(`${appId || 'sin-app'}:${ip || 'sin-ip'}`).slice(0, 40);
}

function resultFromIdempotency(data: FirebaseFirestore.DocumentData, fingerprint: string): PublicOrderResult {
  if (data.fingerprint !== fingerprint) {
    throw new PublicOrderError(
      'failed-precondition',
      'La clave de idempotencia ya fue usada con un pedido diferente'
    );
  }
  if (typeof data.codigo !== 'string' || !Number.isSafeInteger(data.total)) {
    throw new PublicOrderError('failed-precondition', 'El registro idempotente existente no es válido');
  }
  return {
    codigo: data.codigo,
    total: data.total,
    reused: true,
    ...(isValidTrackingToken(data.rastreoToken) && { rastreoToken: data.rastreoToken }),
  };
}

export async function loadPublicCatalog(
  db: Firestore, transaction: FirebaseFirestore.Transaction,
  input: Pick<PublicOrderInput, 'negocioId' | 'items'>, nowMs: number
) {
  const tenantRef = db.collection('negocios').doc(input.negocioId);
  const tenantSnapshot = await transaction.get(tenantRef);
  if (input.negocioId !== DEFAULT_TENANT_ID && (!tenantSnapshot.exists || tenantSnapshot.data()?.estado !== 'activo')) {
    throw new PublicOrderError('failed-precondition', 'El negocio no está habilitado');
  }
  if (input.negocioId === DEFAULT_TENANT_ID && tenantSnapshot.exists && tenantSnapshot.data()?.estado !== 'activo') {
    throw new PublicOrderError('failed-precondition', 'El negocio no está habilitado');
  }
  if (tenantSnapshot.exists) {
    const disponibilidad = evaluarDisponibilidadNegocio(
      tenantSnapshot.data()?.configHorarios,
      nowMs
    );
    if (!disponibilidad.disponible) {
      throw new PublicOrderError('failed-precondition', disponibilidad.motivo);
    }
  }

  const catalogRefs = input.items.map((item) =>
    db.collection(item.tipo === 'producto' ? 'productos' : 'combos').doc(item.referenciaId)
  );
  const catalogSnapshots = await Promise.all(catalogRefs.map((ref) => transaction.get(ref)));
  const catalog = new Map<string, CatalogItemData>();
  catalogSnapshots.forEach((snapshot, index) => {
    if (snapshot.exists) {
      const requested = input.items[index];
      catalog.set(`${requested.tipo}:${requested.referenciaId}`, snapshot.data() || {});
    }
  });

  return { tenantRef, catalog, catalogRefs };
}

/** Una cuota compartida por canal web y QR. La clave no incluye IP sin procesar ni marca de tiempo. */
export async function registrarIntentoPublico(db: Firestore, negocioId: string, clientKey: string, nowMs: number) {
  const ref = db.collection('_limites_pedidos_publicos').doc(hash(negocioId + ':' + clientKey));
  await db.runTransaction(async tx => {
    const registro = (await tx.get(ref)).data();
    const vigente = registro?.expiraEn instanceof Timestamp && registro.expiraEn.toMillis() > nowMs;
    const count = vigente && Number.isSafeInteger(registro?.count) ? registro?.count : 0;
    if (count >= RATE_LIMIT_MAX_ORDERS) {
      throw new PublicOrderError('resource-exhausted', 'Demasiados pedidos; intenta más tarde');
    }
    tx.set(ref, {
      negocioId, count: count + 1,
      ventanaIniciaEn: vigente ? registro?.ventanaIniciaEn : Timestamp.fromMillis(nowMs),
      expiraEn: vigente ? registro?.expiraEn : Timestamp.fromMillis(nowMs + RATE_LIMIT_WINDOW_MS),
    });
  });
}

export async function createPublicOrderInFirestore(
  db: Firestore,
  input: PublicOrderInput,
  clientKey: string,
  context: { authUid?: string; appId?: string; nowMs?: number } = {}
): Promise<PublicOrderResult> {
  const nowMs = context.nowMs ?? Date.now();
  const fingerprint = createOrderFingerprint(input);
  const idempotencyId = hash(`${input.negocioId}:${input.idempotencyKey}`);
  const idempotencyRef = db.collection('_idempotencia_pedidos_publicos').doc(idempotencyId);

  const existing = await idempotencyRef.get();
  if (existing.exists) {
    return resultFromIdempotency(existing.data() || {}, fingerprint);
  }

  await registrarIntentoPublico(db, input.negocioId, clientKey, nowMs);

  return db.runTransaction(async (transaction): Promise<PublicOrderResult> => {
    const idempotencySnapshot = await transaction.get(idempotencyRef);
    if (idempotencySnapshot.exists) {
      return resultFromIdempotency(idempotencySnapshot.data() || {}, fingerprint);
    }

    const { tenantRef, catalog, catalogRefs } = await loadPublicCatalog(db, transaction, input, nowMs);
    const calculated = calculateOrderItems(input, catalog, nowMs);
    // Solo el servidor fija importes. La confirmación del comprador detecta cambios de catálogo,
    // tarifa o vigencia entre la presentación del resumen y la confirmación.
    if (input.metodoPago === 'transferencia') {
      const cuentas = await transaction.get(tenantRef.collection('cuentas_transferencia')
        .where('negocioId', '==', input.negocioId).where('activa', '==', true).limit(1));
      if (cuentas.empty) throw new PublicOrderError('failed-precondition', 'Transferencia no disponible');
    }
    const zonas = await transaction.get(db.collection('configuraciones_zonas_domicilio').doc(input.negocioId));
    let descuento = 0;
    let promoRef: FirebaseFirestore.DocumentReference | undefined;
    if (input.cupon) {
      promoRef = db.collection('promociones').doc(input.cupon.promocionId);
      const promo = (await transaction.get(promoRef)).data() as CuponWeb | undefined;
      if (!promo || promo.negocioId !== input.negocioId) {
        throw new PublicOrderError('failed-precondition', 'Cupón inválido');
      }
      const categorias = new Map<string, string>();
      if (promo.categoriaIds?.length) {
        const cats = await transaction.get(db.collection('categorias').where('negocioId', '==', input.negocioId));
        cats.docs.forEach(c => categorias.set(String(c.get('nombre')).trim().toLowerCase(), c.id));
      }
      descuento = descuentoWeb(promo, input.negocioId, input.cupon.codigo, calculated.items.map(i => ({
        ...i, categoriaId: categorias.get(String(catalog.get(i.tipo + ':' + i.referenciaId)?.categoria || '').trim().toLowerCase()),
      })), nowMs);
      if (!descuento) throw new PublicOrderError('failed-precondition', 'El cupón no es aplicable');
    }

    const neto = calculated.total - descuento;
    const config = zonas.data() as ConfiguracionZonasDomicilio | undefined;
    if (config && (config.negocioId !== input.negocioId || !Array.isArray(config.zonas) ||
      !Number.isSafeInteger(config.tarifaPorDefecto) || config.tarifaPorDefecto < 0 ||
      config.zonas.some(z => !Number.isSafeInteger(z.tarifaEnvio) || z.tarifaEnvio < 0))) {
      throw new PublicOrderError('failed-precondition', 'Tarifario inválido');
    }
    const envio = config ? resolverTarifaPorBarrio(input.barrio, config, neto) : null;
    if (envio && neto < envio.pedidoMinimo) throw new PublicOrderError('failed-precondition', 'Compra mínima de la zona no alcanzada');
    const costoDomicilio = envio?.tarifaEnvio ?? 0;
    const total = neto + costoDomicilio;
    if (!Number.isSafeInteger(total) || total <= 0 || total > MAX_ORDER_TOTAL_COP ||
      ((input.montoConfirmadoCOP !== undefined || costoDomicilio || descuento) && input.montoConfirmadoCOP !== total)) {
      throw new PublicOrderError('failed-precondition', 'El importe del pedido cambió. Revisa el resumen.');
    }
    if (input.pagaCon !== undefined && input.pagaCon < total) {
      throw new PublicOrderError('failed-precondition', 'El monto indicado para efectivo es menor al total');
    }
    if (promoRef) transaction.update(promoRef, { usosActuales: FieldValue.increment(1) });
    const orderRef = db.collection('domicilios').doc();
    const codigo = `LP-${orderRef.id.slice(-8).toUpperCase()}`;
    const rastreoToken = generateTrackingToken();
    const timestamp = FieldValue.serverTimestamp();

    // Decremento atómico de porciones disponibles (Control 86)
    input.items.forEach((requested, index) => {
      const catalogItem = catalog.get(`${requested.tipo}:${requested.referenciaId}`);
      const refDoc = catalogRefs[index];
      if (!catalogItem || !refDoc) return;
      const eval86 = evaluarControl86Servidor(catalogItem, requested.cantidad, nowMs);
      const updatePayload = construirUpdateDecrementoControl86(catalogItem, eval86, timestamp, nowMs);
      if (updatePayload) {
        transaction.update(refDoc, updatePayload);
      }
    });

    transaction.create(orderRef, {
      negocioId: input.negocioId,
      clienteNombre: input.clienteNombre,
      clienteTelefono: input.clienteTelefono,
      direccion: input.direccion,
      barrio: input.barrio,
      ...(input.notas && { notas: input.notas }),
      items: calculated.items,
      subtotal: calculated.total,
      costoDomicilio,
      costoEnvio: costoDomicilio,
      envioPorConfirmar: !envio,
      ...(envio && { tiempoEstimadoMin: envio.tiempoEstimadoMin }),
      ...(envio?.zona && { zonaDomicilioNombre: envio.zona.nombre }),
      descuento,
      ...(input.cupon && { codigoCupon: input.cupon.codigo, promocionId: input.cupon.promocionId }),
      total,
      metodoPago: input.metodoPago,
      tipoEntrega: 'domicilio',
      origen: 'web',
      estado: 'pendiente',
      ...(input.pagaCon !== undefined && { pagaCon: input.pagaCon }),
      ...(context.authUid && { clienteUid: context.authUid }),
      ...(context.appId && { appId: context.appId }),
      idempotencyHash: idempotencyId,
      codigoPublico: codigo,
      rastreoToken,
      creadoEn: timestamp,
      actualizadoEn: timestamp,
    });
    transaction.create(idempotencyRef, {
      negocioId: input.negocioId,
      fingerprint,
      pedidoId: orderRef.id,
      codigo,
      total,
      rastreoToken,
      creadoEn: timestamp,
    });

    return { codigo, total, reused: false, rastreoToken };
  });
}
