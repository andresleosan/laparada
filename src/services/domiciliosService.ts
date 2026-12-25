import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  getDoc,
  doc,
  onSnapshot,
  setDoc,
  runTransaction,
  Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  AlergiasComensal,
  ConfiguracionZonasDomicilio,
  Domicilio,
  EstadoDomicilio,
  ItemVenta,
  MetodoPago,
  Venta,
} from '../types';
import { requireTenantId } from '@/security/tenantScope';
import { assertDeliveryTransition, getDeliverySaleId } from '@/utils/deliveryTransitions';
import { validarTarifario } from '@/utils/tarifarioDomicilios';
import { prepararEfectosVenta, prepararPorcionesVenta } from '@/services/efectosVenta';
import { rangoColombia } from '@/utils/transferencias';
import { obtenerFechaIsoColombia } from '@/utils/tiqueterasUtils';
import {
  generarTokenRastreoCliente,
  getConfiguracionZonasDefault,
} from '@/utils/despachoDomiciliosUtils';
import { calcularTiempoObjetivoItems } from '@/utils/estacionesCocinaUtils';
import { sanitizarAlergiasComensal } from '@/utils/alergenosUtils';

/**
 * Obtener domicilios activos (no entregados)
 */
export async function getDomiciliosActivos(negocioId: string): Promise<Domicilio[]> {
  try {
    const tenantId = requireTenantId(negocioId);
    const domsRef = collection(db, 'domicilios');
    const q = query(
      domsRef,
      where('negocioId', '==', tenantId),
      where('estado', 'in', ['pendiente', 'en_preparacion', 'en_camino']),
      orderBy('creadoEn', 'desc')
    );
    const snapshot = await getDocs(q);

    return snapshot.docs.map((doc) => ({
      ...doc.data(),
      id: doc.id,
    } as Domicilio));
  } catch (error) {
    console.error('Error fetching domicilios activos:', error);
    throw error;
  }
}

/** Entregas de hoy en Colombia. No usar la creación de la comanda para liquidar el turno. */
export async function getDomiciliosEntregados(negocioId: string): Promise<Domicilio[]> {
  try {
    const tenantId = requireTenantId(negocioId);
    const domsRef = collection(db, 'domicilios');
    const dia = obtenerFechaIsoColombia();
    const { desde, hasta } = rangoColombia(dia, dia);

    const q = query(
      domsRef,
      where('negocioId', '==', tenantId),
      where('estado', '==', 'entregado'),
      where('entregadoEn', '>=', Timestamp.fromDate(desde)),
      where('entregadoEn', '<', Timestamp.fromDate(hasta)),
      orderBy('entregadoEn', 'desc')
    );
    const snapshot = await getDocs(q);

    return snapshot.docs.map((doc) => ({
      ...doc.data(),
      id: doc.id,
    } as Domicilio));
  } catch (error) {
    console.error('Error fetching domicilios entregados:', error);
    throw error;
  }
}

/**
 * Obtener un domicilio por ID
 */
export async function getDomicilioById(id: string, negocioId: string): Promise<Domicilio | null> {
  try {
    const tenantId = requireTenantId(negocioId);
    const docRef = doc(db, 'domicilios', id);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists() && docSnap.data().negocioId === tenantId) {
      return {
        ...docSnap.data(),
        id: docSnap.id,
      } as Domicilio;
    }
    return null;
  } catch (error) {
    console.error('Error fetching domicilio:', error);
    return null;
  }
}

/**
 * Actualizar estado del domicilio
 * Flujo: pendiente → en_preparacion → en_camino → entregado
 */
export async function updateDomicilioEstado(
  id: string,
  nuevoEstado: EstadoDomicilio,
  negocioId: string
): Promise<void> {
  if (nuevoEstado === 'entregado') {
    await finalizarDomicilio(id, negocioId);
    return;
  }

  try {
    const tenantId = requireTenantId(negocioId);
    const docRef = doc(db, 'domicilios', id);
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(docRef);
      if (!snapshot.exists() || snapshot.data().negocioId !== tenantId) {
        throw new Error('El domicilio no pertenece al negocio activo');
      }

      const domicilio = { ...snapshot.data(), id: snapshot.id } as Domicilio;
      assertDeliveryTransition(domicilio.estado, nuevoEstado);
      const ahoraTs = Timestamp.now();
      const updates: Record<string, unknown> = {
        estado: nuevoEstado,
        actualizadoEn: ahoraTs,
      };
      if (nuevoEstado === 'en_preparacion' && !domicilio.enPreparacionEn) {
        updates.enPreparacionEn = ahoraTs;
      }
      if (nuevoEstado === 'en_camino' && !domicilio.listoCocinaEn) {
        updates.listoCocinaEn = ahoraTs;
      }
      transaction.update(docRef, updates);
    });
  } catch (error) {
    console.error('Error updating domicilio estado:', error);
    throw error;
  }
}

/**
 * Listener en tiempo real para domicilios activos
 * Se ejecuta cuando hay cambios en domicilios no entregados
 */
export function onDomiciliosActivosChange(
  negocioId: string,
  callback: (domicilios: Domicilio[]) => void,
  onError?: (error: Error) => void
): () => void {
  const domsRef = collection(db, 'domicilios');
  const q = query(
    domsRef,
    where('negocioId', '==', requireTenantId(negocioId)),
    where('estado', 'in', ['pendiente', 'en_preparacion', 'en_camino']),
    orderBy('creadoEn', 'desc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const domicilios = snapshot.docs.map((doc) => ({
        ...doc.data(),
        id: doc.id,
      } as Domicilio));
      callback(domicilios);
    },
    (error) => {
      console.error('Error listening to active domicilios:', error);
      if (onError) onError(error);
      callback([]);
    }
  );
}

/**
 * Listener para detectar NUEVOS domicilios (Fase 3: alerta sonora)
 * Útil para reproducir sonido cuando llega pedido nuevo
 */
export function onNuevoDomicilio(
  negocioId: string,
  callback: (domicilio: Domicilio) => void
): () => void {
  const domsRef = collection(db, 'domicilios');
  const ahora = new Date();
  ahora.setSeconds(ahora.getSeconds() - 10); // últimos 10 segundos

  const q = query(
    domsRef,
    where('negocioId', '==', requireTenantId(negocioId)),
    where('estado', '==', 'pendiente'),
    where('creadoEn', '>=', Timestamp.fromDate(ahora))
  );

  return onSnapshot(q, (snapshot) => {
    snapshot.docChanges().forEach((change) => {
      if (change.type === 'added') {
        const domicilio = {
          ...change.doc.data(),
          id: change.doc.id,
        } as Domicilio;
        callback(domicilio);
      }
    });
  });
}

/**
 * Finaliza un domicilio y crea su venta exactly-once en una sola transacción.
 * El id determinista evita duplicados ante doble clic, reintento o concurrencia.
 */
export interface FinalizarDomicilioOptions {
  metodoPago?: MetodoPago;
  notasEntrega?: string;
  domiciliarioId?: string;
  domiciliarioNombre?: string;
  fotoTransferenciaPath?: string;
}

export async function finalizarDomicilio(
  id: string,
  negocioId: string,
  options?: FinalizarDomicilioOptions
): Promise<string> {
  try {
    const tenantId = requireTenantId(negocioId);
    const domicilioRef = doc(db, 'domicilios', id);

    return await runTransaction(db, async (transaction) => {
      const domicilioSnapshot = await transaction.get(domicilioRef);
      if (!domicilioSnapshot.exists() || domicilioSnapshot.data().negocioId !== tenantId) {
        throw new Error('El domicilio no pertenece al negocio activo');
      }

      const domicilio = {
        ...domicilioSnapshot.data(),
        id: domicilioSnapshot.id,
      } as Domicilio & Pick<Venta, 'subtotal' | 'descuento' | 'promocionId' | 'codigoCupon'>;
      assertDeliveryTransition(domicilio.estado, 'entregado');

      const metodoPagoFinal: MetodoPago = options?.metodoPago || domicilio.metodoPago || 'efectivo';
      if (domicilio.estado === 'entregado' && domicilio.ventaId) return domicilio.ventaId;
      const fecha = Timestamp.now();
      // Una comanda de mesa sale de cocina sin generar una segunda venta aparte de su cuenta.
      if (domicilio.tipoServicio === 'salon' && domicilio.mesaNumero && !domicilio.ventaId) {
        if (domicilio.estado !== 'entregado') {
          transaction.update(domicilioRef, { estado: 'entregado', entregadoEn: fecha, actualizadoEn: fecha });
        }
        return '';
      }
      const ventaId = domicilio.ventaId || getDeliverySaleId(domicilio.id);
      const ventaRef = doc(db, 'ventas', ventaId);
      if (!domicilio.ventaId) {
        const venta: Omit<Venta, 'id'> & { costoEnvio?: number } = {
          negocioId: tenantId,
          items: domicilio.items,
          ...(typeof domicilio.subtotal === 'number' && { subtotal: domicilio.subtotal }),
          ...(typeof domicilio.costoEnvio === 'number' && { costoEnvio: domicilio.costoEnvio }),
          ...(typeof domicilio.descuento === 'number' && { descuento: domicilio.descuento }),
          ...(domicilio.promocionId && { promocionId: domicilio.promocionId }),
          ...(domicilio.codigoCupon && { codigoCupon: domicilio.codigoCupon }),
          ...(domicilio.barrio && { barrio: domicilio.barrio }),
          total: domicilio.total,
          metodoPago: metodoPagoFinal,
          tipoEntrega: 'domicilio',
          origen: domicilio.origen,
          // Hora real en que se cerró la entrega.
          fecha,
          domicilioId: domicilio.id,
          direccion: domicilio.direccion,
          clienteTelefono: domicilio.clienteTelefono,
          clienteNombre: domicilio.clienteNombre,
          ...(options?.fotoTransferenciaPath || domicilio.fotoTransferenciaPath
            ? { fotoTransferenciaPath: options?.fotoTransferenciaPath || domicilio.fotoTransferenciaPath }
            : {}),
        };
        const aplicar = await prepararEfectosVenta(transaction, venta, ventaId, false);
        aplicar();
        transaction.set(ventaRef, venta);
      }

      const updates: Record<string, unknown> = {
        estado: 'entregado',
        ventaId,
        metodoPago: metodoPagoFinal,
        actualizadoEn: fecha,
        entregadoEn: fecha,
      };

      if (options?.notasEntrega && options.notasEntrega.trim()) {
        updates.notasEntrega = options.notasEntrega.trim();
      }
      if (options?.domiciliarioId) {
        updates.domiciliarioId = options.domiciliarioId;
      }
      if (options?.domiciliarioNombre) {
        updates.domiciliarioNombre = options.domiciliarioNombre;
      }
      if (options?.fotoTransferenciaPath) {
        updates.fotoTransferenciaPath = options.fotoTransferenciaPath;
      }

      transaction.update(domicilioRef, updates);

      return ventaId;
    });
  } catch (error) {
    console.error('Error finalizando domicilio:', error);
    throw error;
  }
}

/**
 * Permite a un repartidor tomar un domicilio y cambiar su estado a "en_camino".
 */
export async function tomarDomicilioParaEntrega(
  id: string,
  negocioId: string,
  domiciliarioId: string,
  domiciliarioNombre: string
): Promise<void> {
  try {
    const tenantId = requireTenantId(negocioId);
    const docRef = doc(db, 'domicilios', id);

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(docRef);
      if (!snapshot.exists() || snapshot.data().negocioId !== tenantId) {
        throw new Error('El domicilio no pertenece al negocio activo');
      }

      const data = snapshot.data();
      if (data.estado === 'entregado') {
        throw new Error('El pedido ya fue entregado');
      }

      const ahoraTs = Timestamp.now();
      const updates: Record<string, unknown> = {
        estado: 'en_camino',
        domiciliarioId,
        domiciliarioNombre: domiciliarioNombre.trim(),
        actualizadoEn: ahoraTs,
      };
      if (!data.listoCocinaEn) {
        updates.listoCocinaEn = ahoraTs;
      }
      transaction.update(docRef, updates);
    });
  } catch (error) {
    console.error('Error tomando domicilio para entrega:', error);
    throw error;
  }
}

/**
 * Asigna (o reasigna) un repartidor a un domicilio activo y opcionalmente lo despacha a ruta.
 */
export async function asignarRepartidorDomicilio(
  id: string,
  negocioId: string,
  domiciliarioId: string,
  domiciliarioNombre: string,
  despacharEnCamino: boolean = true
): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  const nombreLimpio = domiciliarioNombre.trim();
  if (!nombreLimpio) {
    throw new Error('El nombre del repartidor es obligatorio');
  }
  const idLimpio = domiciliarioId.trim() || 'domiciliario-asignado';
  const docRef = doc(db, 'domicilios', id);

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(docRef);
    if (!snapshot.exists() || snapshot.data().negocioId !== tenantId) {
      throw new Error('El domicilio no pertenece al negocio activo');
    }

    const data = snapshot.data();
    if (data.estado === 'entregado') {
      throw new Error('El pedido ya fue entregado');
    }

    const ahoraTs = Timestamp.now();
    const updates: Record<string, unknown> = {
      domiciliarioId: idLimpio,
      domiciliarioNombre: nombreLimpio,
      actualizadoEn: ahoraTs,
    };

    if (despacharEnCamino) {
      updates.estado = 'en_camino';
      if (!data.listoCocinaEn) {
        updates.listoCocinaEn = ahoraTs;
      }
    }

    transaction.update(docRef, updates);
  });
}

/**
 * Despacha múltiples domicilios en lote asignándolos al mismo repartidor.
 */
export async function despacharLoteDomicilios(
  ids: string[],
  negocioId: string,
  domiciliarioId: string,
  domiciliarioNombre: string
): Promise<number> {
  const tenantId = requireTenantId(negocioId);
  const unicos = Array.from(new Set(ids.map((item) => item.trim()).filter(Boolean)));
  let despachados = 0;

  for (const id of unicos) {
    await asignarRepartidorDomicilio(id, tenantId, domiciliarioId, domiciliarioNombre, true);
    despachados += 1;
  }

  return despachados;
}

const ZONAS_DOMICILIO_COLLECTION = 'configuraciones_zonas_domicilio';

function mapConfiguracionZonas(
  tenantId: string,
  rawData: Record<string, unknown> | undefined
): ConfiguracionZonasDomicilio {
  const defaults = getConfiguracionZonasDefault(tenantId);
  if (!rawData) return defaults;

  return {
    ...defaults,
    ...(rawData as Partial<ConfiguracionZonasDomicilio>),
    id: tenantId,
    negocioId: tenantId,
    zonas: Array.isArray(rawData.zonas)
      ? (rawData.zonas as ConfiguracionZonasDomicilio['zonas'])
      : defaults.zonas,
  };
}

/**
 * Obtiene el tarifario de zonas de cobertura de domicilios del negocio.
 */
export async function leerTarifarioPublico(negocioId: string): Promise<ConfiguracionZonasDomicilio | null> {
  const id = requireTenantId(negocioId);
  const snap = await getDoc(doc(db, ZONAS_DOMICILIO_COLLECTION, id));
  if (!snap.exists()) return null;
  if (snap.data().negocioId !== id) throw new Error('Tarifario no disponible');
  return mapConfiguracionZonas(id, snap.data());
}

export async function getConfiguracionZonasDomicilio(
  negocioId: string
): Promise<ConfiguracionZonasDomicilio> {
  const tenantId = requireTenantId(negocioId);
  const snap = await getDoc(doc(db, ZONAS_DOMICILIO_COLLECTION, tenantId));
  if (!snap.exists()) {
    return getConfiguracionZonasDefault(tenantId);
  }
  return mapConfiguracionZonas(snap.id, snap.data() as Record<string, unknown>);
}

/**
 * Suscripción en tiempo real al tarifario de zonas de domicilios del negocio.
 */
export function onConfiguracionZonasDomicilioChange(
  negocioId: string,
  callback: (config: ConfiguracionZonasDomicilio) => void,
  onError?: () => void
): () => void {
  const tenantId = requireTenantId(negocioId);
  const ref = doc(db, ZONAS_DOMICILIO_COLLECTION, tenantId);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        callback(getConfiguracionZonasDefault(tenantId));
        return;
      }
      callback(mapConfiguracionZonas(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      console.warn('Error leyendo el tarifario de domicilio:', error);
      if (onError) return onError();
      callback(getConfiguracionZonasDefault(tenantId));
    }
  );
}

/**
 * Guarda la configuración de zonas y tarifas de domicilio del negocio.
 */
export async function guardarConfiguracionZonasDomicilio(
  negocioId: string,
  input: Omit<ConfiguracionZonasDomicilio, 'id' | 'negocioId' | 'actualizadoEn'>
): Promise<ConfiguracionZonasDomicilio> {
  const tenantId = requireTenantId(negocioId);
  const error = validarTarifario(input);
  if (error) throw new Error(error);
  const zonasSanitizadas = (input.zonas || []).map((zona, idx) => ({
    id: (zona.id || `zona-${idx + 1}`).trim(),
    nombre: (zona.nombre || `Zona ${idx + 1}`).trim(),
    barrios: (zona.barrios || []).map((b) => b.trim()).filter(Boolean),
    tarifaEnvio: Math.max(0, Math.round(Number(zona.tarifaEnvio) || 0)),
    tiempoEstimadoMin: Math.max(10, Math.round(Number(zona.tiempoEstimadoMin) || 30)),
    pedidoMinimo: Math.max(0, Math.round(Number(zona.pedidoMinimo) || 0)),
    activa: Boolean(zona.activa),
  }));

  const payload = {
    negocioId: tenantId,
    habilitarTarifaAutomatica: Boolean(input.habilitarTarifaAutomatica),
    tarifaPorDefecto: Math.max(0, Math.round(Number(input.tarifaPorDefecto) || 0)),
    tiempoEstimadoPorDefectoMin: Math.max(
      10,
      Math.round(Number(input.tiempoEstimadoPorDefectoMin) || 30)
    ),
    envioGratisDesdeMonto: Math.max(0, Math.round(Number(input.envioGratisDesdeMonto) || 0)),
    zonas: zonasSanitizadas,
    actualizadoEn: Timestamp.now(),
  };

  await setDoc(doc(db, ZONAS_DOMICILIO_COLLECTION, tenantId), payload, { merge: true });

  return {
    ...payload,
    id: tenantId,
  };
}

export interface OpcionesEnvioPosDomicilio {
  operacionId?: string;
  costoEnvio?: number;
  zonaDomicilioNombre?: string;
  tiempoEstimadoMin?: number;
  notas?: string;
  alergiasComensal?: AlergiasComensal;
}

/**
 * Crear un domicilio desde POS con los items del carrito y datos del cliente
 */
export async function crearDomicilioDesdePos(
  negocioId: string,
  items: ItemVenta[],
  total: number,
  metodoPago: MetodoPago,
  clienteNombre: string,
  clienteApellido: string,
  clienteTelefono: string,
  direccion: string,
  barrio: string,
  opcionesEnvio?: OpcionesEnvioPosDomicilio
): Promise<string> {
  try {
    const tenantId = requireTenantId(negocioId);
    const domiciliosRef = collection(db, 'domicilios');
    const alergiasComensal = sanitizarAlergiasComensal(opcionesEnvio?.alergiasComensal);
    const domicilio: Omit<Domicilio, 'id'> = {
      negocioId: tenantId,
      clienteNombre: `${clienteNombre} ${clienteApellido}`.trim(),
      clienteTelefono,
      direccion,
      barrio,
      items,
      total,
      metodoPago,
      origen: 'pos',
      estado: 'pendiente',
      rastreoToken: generarTokenRastreoCliente(),
      envioPorConfirmar: opcionesEnvio?.costoEnvio === undefined,
      ...(typeof opcionesEnvio?.costoEnvio === 'number' && opcionesEnvio.costoEnvio >= 0
        ? { costoEnvio: Math.round(opcionesEnvio.costoEnvio) }
        : {}),
      ...(opcionesEnvio?.zonaDomicilioNombre
        ? { zonaDomicilioNombre: opcionesEnvio.zonaDomicilioNombre }
        : {}),
      ...(typeof opcionesEnvio?.tiempoEstimadoMin === 'number' && opcionesEnvio.tiempoEstimadoMin > 0
        ? { tiempoEstimadoMin: Math.round(opcionesEnvio.tiempoEstimadoMin) }
        : {}),
      ...(opcionesEnvio?.notas?.trim() ? { notas: opcionesEnvio.notas.trim() } : {}),
      ...(alergiasComensal ? { alergiasComensal } : {}),
      tiempoObjetivoMin: calcularTiempoObjetivoItems(items),
      creadoEn: Timestamp.now(),
      actualizadoEn: Timestamp.now(),
    };

    const operacionId = opcionesEnvio?.operacionId;
    if (operacionId && !/^[A-Za-z0-9-]{1,128}$/.test(operacionId)) throw new Error('Identificador de pedido inválido.');
    if (!items.length || !Number.isSafeInteger(total) || total < 0) throw new Error('Revisa los artículos y el importe del domicilio.');
    const docRef = operacionId
      ? doc(db, 'domicilios', 'dompos_' + tenantId + '_' + operacionId)
      : doc(domiciliosRef);
    return await runTransaction(db, async tx => {
      if (operacionId) {
        const registrado = (await tx.get(docRef)).data();
        if (registrado) {
          const coincide = registrado.negocioId === tenantId && registrado.origen === 'pos' &&
            registrado.total === total && registrado.metodoPago === metodoPago &&
            registrado.clienteTelefono === clienteTelefono && registrado.direccion === direccion &&
            registrado.barrio === barrio && registrado.items?.length === items.length &&
            items.every((item, i) => {
              const anterior = registrado.items[i];
              return anterior.tipo === item.tipo && anterior.referenciaId === item.referenciaId &&
                anterior.cantidad === item.cantidad && anterior.precioUnitario === item.precioUnitario;
            });
          if (!coincide) throw new Error('Identificador usado por otro pedido.');
          return docRef.id;
        }
      }
      const aplicar = await prepararPorcionesVenta(tx, tenantId, items, docRef.id);
      aplicar();
      tx.set(docRef, domicilio);
      return docRef.id;
    });
  } catch (error) {
    console.error('Error creating domicilio from POS:', error);
    throw error;
  }
}
