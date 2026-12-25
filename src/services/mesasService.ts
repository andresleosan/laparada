import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  type Transaction,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { requireTenantId } from '@/security/tenantScope';
import type {
  CuentaMesa,
  Mesa,
  PagoParcialMesa,
  RondaComanda,
} from '@/types/mesa';
import type {
  AlergiasComensal,
  ItemVenta,
  MetodoPago,
  TicketVentaData,
  LlamadoPendienteMesa,
} from '@/types';
import {
  calcularConsolidadoItems,
  calcularTotalCuenta,
  validarMesaFisica,
} from '@/utils/mesasUtils';
import {
  validarTrasladoMesa,
  crearEventoTraslado,
  validarFusionMesas,
  combinarCuentasMesas,
} from '@/utils/mesasTransferenciaYFusion';
import { calcularSaldoPendienteCuenta } from '@/utils/propinasYModificadores';
import { sanitizarAlergiasComensal } from '@/utils/alergenosUtils';
import { registrarVenta } from './ventasService';

/**
 * Obtiene todas las mesas de un negocio ordenadas por número ascendente.
 */
export async function getMesas(negocioId: string): Promise<Mesa[]> {
  const tenantId = requireTenantId(negocioId);
  const mesasRef = collection(db, 'mesas');
  const q = query(
    mesasRef,
    where('negocioId', '==', tenantId),
    orderBy('numero', 'asc')
  );

  const snapshot = await getDocs(q);
  return snapshot.docs.map((docSnap) => ({
    ...(docSnap.data() as Omit<Mesa, 'id'>),
    id: docSnap.id,
  }));
}

/**
 * Escucha en tiempo real todas las mesas de un negocio.
 */
export function onMesasChange(
  negocioId: string,
  onUpdate: (mesas: Mesa[]) => void,
  onError?: (err: Error) => void
): () => void {
  const tenantId = requireTenantId(negocioId);
  const mesasRef = collection(db, 'mesas');
  const q = query(
    mesasRef,
    where('negocioId', '==', tenantId),
    orderBy('numero', 'asc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const mesas: Mesa[] = snapshot.docs.map((docSnap) => ({
        ...(docSnap.data() as Omit<Mesa, 'id'>),
        id: docSnap.id,
      }));
      onUpdate(mesas);
    },
    (err) => {
      console.error('Error al escuchar mesas:', err);
      if (onError) onError(err);
    }
  );
}

/**
 * Registra una nueva mesa en el salón.
 */
export async function crearMesa(
  negocioId: string,
  data: {
    numero: number;
    nombre: string;
    capacidad: number;
    zona: string;
  }
): Promise<string> {
  const tenantId = requireTenantId(negocioId);

  const error = validarMesaFisica(data);
  if (error) throw new Error(error);
  const { numero, capacidad } = data;
  const nombre = data.nombre.trim();
  const zona = data.zona.trim();
  // Las mesas antiguas usan identificadores aleatorios. Conservamos sus QR por número.
  if (await getMesaPorNumero(tenantId, numero)) throw new Error('El número de mesa ya está registrado.');
  const nuevaMesa: Omit<Mesa, 'id'> = {
    numero,
    nombre,
    capacidad,
    zona,
    estado: 'libre',
    negocioId: tenantId,
    totalActual: 0,
    creadoEn: Timestamp.now(),
    actualizadoEn: Timestamp.now(),
  };

  const ref = doc(db, 'mesas', 'mesa_' + tenantId + '_' + numero);
  return runTransaction(db, async tx => {
    if ((await tx.get(ref)).exists()) throw new Error('El número de mesa ya está registrado.');
    tx.set(ref, nuevaMesa);
    return ref.id;
  });
}

/**
 * Actualiza datos descriptivos de una mesa (nombre, capacidad, zona, número).
 */
export async function actualizarMesa(
  negocioId: string,
  mesaId: string,
  updates: Partial<Pick<Mesa, 'nombre' | 'capacidad' | 'zona' | 'numero'>>
): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  if (!mesaId?.trim()) throw new Error('ID de mesa no válido.');

  const mesaRef = doc(db, 'mesas', mesaId);
  const mesaSnap = await getDoc(mesaRef);
  if (!mesaSnap.exists() || mesaSnap.data()?.negocioId !== tenantId) {
    throw new Error('La mesa no pertenece al negocio activo.');
  }

  const patch: Record<string, unknown> = {
    actualizadoEn: Timestamp.now(),
  };

  if (updates.nombre !== undefined) patch.nombre = updates.nombre.trim();
  if (updates.zona !== undefined) patch.zona = updates.zona.trim();
  if (updates.capacidad !== undefined) patch.capacidad = Math.max(1, Math.floor(updates.capacidad));
  if (updates.numero !== undefined && updates.numero !== mesaSnap.data().numero) {
    if (!Number.isSafeInteger(updates.numero) || updates.numero < 1) throw new Error('Número de mesa no válido.');
    if (await getMesaPorNumero(tenantId, updates.numero)) throw new Error('El número de mesa ya está registrado.');
    patch.numero = updates.numero;
  }

  await updateDoc(mesaRef, patch);
}

/**
 * Elimina una mesa de Firestore siempre que se encuentre libre.
 */
export async function eliminarMesa(negocioId: string, mesaId: string): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  if (!mesaId?.trim()) throw new Error('ID de mesa no válido.');

  const mesaRef = doc(db, 'mesas', mesaId);
  const mesaSnap = await getDoc(mesaRef);
  if (!mesaSnap.exists() || mesaSnap.data()?.negocioId !== tenantId) {
    throw new Error('La mesa no pertenece al negocio activo.');
  }

  const estado = mesaSnap.data()?.estado;
  if (estado === 'ocupada' || estado === 'por_cobrar') {
    throw new Error('No puedes eliminar una mesa con cuenta activa o comensales sentados.');
  }

  await deleteDoc(mesaRef);
}

/**
 * Obtiene la cuenta activa de una mesa por su ID.
 */
export async function getCuentaActivaMesa(
  negocioId: string,
  cuentaId: string
): Promise<CuentaMesa | null> {
  const tenantId = requireTenantId(negocioId);
  if (!cuentaId?.trim()) return null;

  const cuentaRef = doc(db, 'cuentas_mesas', cuentaId);
  const cuentaSnap = await getDoc(cuentaRef);
  if (!cuentaSnap.exists() || cuentaSnap.data()?.negocioId !== tenantId) {
    return null;
  }

  return {
    ...(cuentaSnap.data() as Omit<CuentaMesa, 'id'>),
    id: cuentaSnap.id,
  };
}

/**
 * Escucha en tiempo real la cuenta activa de una mesa.
 */
export function onCuentaMesaChange(
  negocioId: string,
  cuentaId: string,
  onUpdate: (cuenta: CuentaMesa | null) => void,
  onError?: (err: Error) => void
): () => void {
  const tenantId = requireTenantId(negocioId);
  if (!cuentaId?.trim()) {
    onUpdate(null);
    return () => {};
  }

  const cuentaRef = doc(db, 'cuentas_mesas', cuentaId);
  return onSnapshot(
    cuentaRef,
    (snap) => {
      if (!snap.exists() || snap.data()?.negocioId !== tenantId) {
        onUpdate(null);
        return;
      }
      onUpdate({
        ...(snap.data() as Omit<CuentaMesa, 'id'>),
        id: snap.id,
      });
    },
    (err) => {
      console.error('Error al escuchar cuenta de mesa:', err);
      if (onError) onError(err);
    }
  );
}

/**
 * Abre una nueva cuenta para una mesa libre y la marca como ocupada.
 */
export async function abrirCuentaMesa(
  negocioId: string,
  params: {
    mesaId: string;
    comensales: number;
    mesero?: string;
    meseroId?: string;
    meseroNombre?: string;
    clienteNombre?: string;
    clienteTelefono?: string;
    notas?: string;
  }
): Promise<string> {
  const tenantId = requireTenantId(negocioId);
  const mesaRef = doc(db, 'mesas', params.mesaId);
  const cuentaDocRef = doc(collection(db, 'cuentas_mesas'));
  return runTransaction(db, async tx => {
    const mesaSnap = await tx.get(mesaRef);

    if (!mesaSnap.exists() || mesaSnap.data()?.negocioId !== tenantId) {
      throw new Error('La mesa no pertenece al negocio activo.');
    }

    const mesaData = mesaSnap.data() as Mesa;
    if (mesaData.estado !== 'libre' || mesaData.cuentaActivaId) {
      throw new Error('La mesa ya se encuentra ocupada con una cuenta abierta.');
    }

    const ahora = Timestamp.now();
    const comensales = Math.max(1, Math.floor(Number(params.comensales) || 1));
    const meseroNombre = params.meseroNombre?.trim() || params.mesero?.trim() || undefined;
    const meseroId = params.meseroId?.trim() || undefined;
    const clienteNombre = params.clienteNombre?.trim() || undefined;
    const clienteTelefono = params.clienteTelefono?.trim() || undefined;
    const notas = params.notas?.trim() || undefined;

    // 1. Crear documento en cuentas_mesas
    const nuevaCuenta: Omit<CuentaMesa, 'id'> = {
      mesaId: params.mesaId,
      mesaNumero: mesaData.numero,
      mesaNombre: mesaData.nombre,
      negocioId: tenantId,
      estado: 'abierta',
      comensales,
      ...(meseroNombre ? { mesero: meseroNombre, meseroNombre } : {}),
      ...(meseroId ? { meseroId } : {}),
      ...(clienteNombre ? { clienteNombre } : {}),
      ...(clienteTelefono ? { clienteTelefono } : {}),
      ...(notas ? { notas } : {}),
      rondas: [],
      items: [],
      total: 0,
      apertura: ahora,
    };

    tx.set(cuentaDocRef, nuevaCuenta);

    // 2. Actualizar estado de la mesa
    tx.update(mesaRef, {
      estado: 'ocupada',
      cuentaActivaId: cuentaDocRef.id,
      comensales,
      ...(meseroNombre ? { mesero: meseroNombre, meseroNombre } : {}),
      ...(meseroId ? { meseroId } : {}),
      totalActual: 0,
      apertura: ahora,
      actualizadoEn: ahora,
    });

    return cuentaDocRef.id;
  });
}

/**
 * Reasigna o transfiere la atención de una mesa a un mesero en servicio activo.
 */
export async function reasignarMeseroMesa(
  negocioId: string,
  mesaId: string,
  mesero: { id?: string; nombre: string }
): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  const mesaRef = doc(db, 'mesas', mesaId);
  const mesaSnap = await getDoc(mesaRef);

  if (!mesaSnap.exists() || mesaSnap.data()?.negocioId !== tenantId) {
    throw new Error('La mesa no pertenece al negocio activo.');
  }

  const mesaData = mesaSnap.data() as Mesa;
  const meseroNombre = mesero.nombre.trim();
  const meseroId = mesero.id?.trim() || undefined;
  const ahora = Timestamp.now();

  // Actualizar mesa
  await updateDoc(mesaRef, {
    mesero: meseroNombre,
    meseroNombre,
    ...(meseroId ? { meseroId } : {}),
    actualizadoEn: ahora,
  });

  // Si tiene cuenta activa, actualizar también la cuenta
  if (mesaData.cuentaActivaId) {
    const cuentaRef = doc(db, 'cuentas_mesas', mesaData.cuentaActivaId);
    await updateDoc(cuentaRef, {
      mesero: meseroNombre,
      meseroNombre,
      ...(meseroId ? { meseroId } : {}),
      actualizadoEn: ahora,
    });
  }
}

/**
 * Agrega una nueva ronda de comanda a una cuenta abierta y opcionalmente la despacha al KDS de Cocina.
 */
export async function agregarRondaACuenta(
  negocioId: string,
  cuentaId: string,
  params: {
    items: ItemVenta[];
    notas?: string;
    enviarAKDS?: boolean;
    idempotencyKey?: string;
    alergiasComensal?: AlergiasComensal;
  }
): Promise<RondaComanda> {
  const tenantId = requireTenantId(negocioId);
  if (!Array.isArray(params.items) || params.items.length === 0) {
    throw new Error('Debes agregar al menos un ítem a la ronda.');
  }

  const cuentaRef = doc(db, 'cuentas_mesas', cuentaId);
  const domRef = doc(collection(db, 'domicilios'));
  const rondaId = params.idempotencyKey || domRef.id;
  return runTransaction(db, async tx => {
    const cuentaSnap = await tx.get(cuentaRef);

    if (!cuentaSnap.exists() || cuentaSnap.data()?.negocioId !== tenantId) {
      throw new Error('La cuenta no pertenece al negocio activo.');
    }

    const cuenta = cuentaSnap.data() as CuentaMesa;
    const anterior = cuenta.rondas?.find(ronda => ronda.id === rondaId);
    if (anterior) return anterior;
    const mesaRef = doc(db, 'mesas', cuenta.mesaId);
    const mesa = (await tx.get(mesaRef)).data();
    if (!mesa || mesa.negocioId !== tenantId || mesa.cuentaActivaId !== cuentaId || mesa.estado !== 'ocupada' || cuenta.estado !== 'abierta') {
      throw new Error('No se pueden agregar rondas a una cuenta cerrada o cancelada.');
    }

    const ahora = Timestamp.now();
    const rondasActuales = cuenta.rondas || [];
    const numeroRonda = rondasActuales.length + 1;
    const totalRonda = calcularTotalCuenta(params.items);
    const alergias = sanitizarAlergiasComensal(params.alergiasComensal);

    let comandaId: string | undefined;

    // Despacho a Cocina (KDS) mediante la colección de comandas/domicilios
    if (params.enviarAKDS) {
      const comandaData = {
        negocioId: tenantId,
        clienteNombre: `${cuenta.mesaNombre} · Ronda ${numeroRonda}`,
        direccion: `Salón - ${cuenta.mesaNombre}`,
        barrio: `Mesa ${cuenta.mesaNumero}`,
        clienteTelefono: cuenta.clienteTelefono || '',
        tipoServicio: 'salon', mesaNumero: String(cuenta.mesaNumero), cuentaMesaId: cuentaId,
        items: params.items,
        total: totalRonda,
        metodoPago: 'efectivo' as MetodoPago,
        origen: 'pos' as const,
        estado: 'pendiente' as const,
        notas: params.notas ? `Comanda Mesa: ${params.notas}` : 'Comanda para Mesa en Salón',
        ...(alergias ? { alergiasComensal: alergias } : {}),
        creadoEn: ahora,
        actualizadoEn: ahora,
      };

      tx.set(domRef, comandaData);
      comandaId = domRef.id;
    }

    const nuevaRonda: RondaComanda = {
      id: rondaId,
      numero: numeroRonda,
      enviadoEn: ahora,
      items: params.items,
      total: totalRonda,
      enviadoCocina: Boolean(params.enviarAKDS),
      ...(params.notas ? { notas: params.notas.trim() } : {}),
      ...(comandaId ? { comandaId } : {}),
      ...(alergias ? { alergiasComensal: alergias } : {}),
    };

    const todasLasRondas = [...rondasActuales, nuevaRonda];
    const itemsConsolidados = calcularConsolidadoItems(todasLasRondas);
    const totalGeneral = calcularTotalCuenta(itemsConsolidados);

    const saldo = typeof cuenta.saldoPendiente === 'number'
      ? { saldoPendiente: cuenta.saldoPendiente + totalRonda } : {};

    // Actualizar cuenta en Firestore
    tx.update(cuentaRef, {
      rondas: todasLasRondas,
      items: itemsConsolidados,
      total: totalGeneral,
      ...saldo,
      actualizadoEn: ahora,
    });

    // Sincronizar total acumulado en la mesa
    tx.update(mesaRef, {
      totalActual: totalGeneral,
      ...saldo,
      actualizadoEn: ahora,
    });

    return nuevaRonda;
  });
}

/**
 * Solicita el pre-cierre de la mesa (cambia su estado a 'por_cobrar' y emite la cuenta de control).
 */
export async function solicitarPrecierreMesa(
  negocioId: string,
  mesaId: string,
  cuentaId: string
): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  const mesaRef = doc(db, 'mesas', mesaId);
  const cuentaRef = doc(db, 'cuentas_mesas', cuentaId);

  await runTransaction(db, async tx => {
    const mesa = (await tx.get(mesaRef)).data();
    const cuenta = (await tx.get(cuentaRef)).data();
    if (!mesa || mesa.negocioId !== tenantId || mesa.cuentaActivaId !== cuentaId ||
      !cuenta || cuenta.negocioId !== tenantId || cuenta.mesaId !== mesaId) {
      throw new Error('La mesa y la cuenta no coinciden con el negocio activo.');
    }
    if (mesa.estado === 'por_cobrar' && cuenta.estado === 'por_cobrar') return;
    if (mesa.estado !== 'ocupada' || cuenta.estado !== 'abierta') throw new Error('La cuenta no está abierta.');
    const cambios = { estado: 'por_cobrar', actualizadoEn: Timestamp.now() };
    tx.update(mesaRef, cambios);
    tx.update(cuentaRef, cambios);
  });
}

/** Comprueba el vínculo inverso antes de modificar una cuenta, incluso tras reintentos. */
async function leerMesaConCuenta(tx: Transaction, tenantId: string, mesaId: string, cuentaId: string) {
  const mesaRef = doc(db, 'mesas', mesaId);
  const cuentaRef = doc(db, 'cuentas_mesas', cuentaId);
  const [mesaSnap, cuentaSnap] = await Promise.all([tx.get(mesaRef), tx.get(cuentaRef)]);
  const mesa = mesaSnap.data() as Mesa | undefined;
  const cuenta = cuentaSnap.data() as CuentaMesa | undefined;
  if (!mesa || !cuenta || mesa.negocioId !== tenantId || cuenta.negocioId !== tenantId || cuenta.mesaId !== mesaId) {
    throw new Error('La mesa y la cuenta no corresponden al negocio.');
  }
  if (cuenta.estado !== 'cobrada' && (mesa.cuentaActivaId !== cuentaId ||
    !['abierta', 'por_cobrar'].includes(cuenta.estado) || !['ocupada', 'por_cobrar'].includes(mesa.estado))) {
    throw new Error('La mesa ya no tiene esta cuenta abierta.');
  }
  return { mesa, cuenta, mesaRef, cuentaRef };
}

async function prepararCierreComandas(tx: Transaction, cuenta: CuentaMesa) {
  const ids = [...new Set((cuenta.rondas || []).map(ronda => ronda.comandaId).filter((id): id is string => !!id))];
  const comandas = await Promise.all(ids.map(async id => {
    const ref = doc(db, 'domicilios', id);
    const datos = (await tx.get(ref)).data();
    if (!datos || datos.negocioId !== cuenta.negocioId || datos.ventaId) {
      throw new Error('Revisa la comanda de la mesa. Puede tener un cobro anterior.');
    }
    return { ref, entregadoEn: datos.entregadoEn };
  }));
  return (ventaId: string, ahora: Timestamp) => {
    for (const comanda of comandas) {
      tx.update(comanda.ref, {
        estado: 'entregado', ventaId, entregadoEn: comanda.entregadoEn ?? ahora, actualizadoEn: ahora,
        tipoServicio: 'salon', mesaNumero: String(cuenta.mesaNumero),
      });
    }
  };
}

function liberarMesa(ahora: Timestamp) {
  return {
    estado: 'libre', cuentaActivaId: null, comensales: null, mesero: null, meseroId: null, meseroNombre: null,
    totalActual: 0, saldoPendiente: 0, apertura: null, llamadoPendiente: null, actualizadoEn: ahora,
  };
}

/**
 * Cobra y finaliza la cuenta de una mesa: registra la venta en Firestore,
 * finaliza las comandas de cocina asociadas, libera la mesa a 'libre' y
 * retorna el comprobante TicketVentaData listo para impresión o envío por WhatsApp.
 */
export async function cobrarYFinalizarMesa(
  negocioId: string,
  params: {
    mesaId: string;
    cuentaId: string;
    saldoConfirmado?: number;
    metodoPago: MetodoPago;
    propina?: number;
    descuento?: number;
    descuentoMotivo?: string;
    montoRecibido?: number;
    fotoTransferenciaPath?: string;
    clienteNombre?: string;
    clienteTelefono?: string;
    negocioNombre?: string;
    negocioSlug?: string;
    negocioDireccion?: string;
    negocioTelefono?: string;
  }
): Promise<TicketVentaData> {
  const tenantId = requireTenantId(negocioId);
  return runTransaction(db, async (tx): Promise<TicketVentaData> => {
    const { mesa, cuenta, mesaRef, cuentaRef } = await leerMesaConCuenta(tx, tenantId, params.mesaId, params.cuentaId);
    if (!cuenta.items.length) throw new Error('No se puede cobrar una cuenta vacía sin consumos.');
    const propina = Math.max(0, Math.round(params.propina || 0));
    const operacionId = 'mesa-' + params.cuentaId.replace(/-/g, '--').replace(/_/g, '-u');
    const cobrada = cuenta.estado === 'cobrada';
    const subtotalCobro = cobrada ? cuenta.subtotal ?? cuenta.total : cuenta.saldoPendiente ?? cuenta.total;
    if (params.saldoConfirmado !== undefined && subtotalCobro !== params.saldoConfirmado) {
      throw new Error('El saldo cambió. Revisa las rondas y abonos antes de cobrar.');
    }
    const descuentoSeguro = Math.min(subtotalCobro, Math.max(0, Math.round(params.descuento || 0)));
    const total = subtotalCobro - descuentoSeguro + propina;
    const clienteNombre = params.clienteNombre?.trim() || cuenta.clienteNombre;
    const clienteTelefono = params.clienteTelefono?.trim() || cuenta.clienteTelefono;
    let ventaId: string;
    if (cobrada) {
      if (cuenta.ventaId !== 'pos_' + tenantId + '_' + operacionId || cuenta.metodoPago !== params.metodoPago ||
        (cuenta.propina ?? 0) !== propina || (cuenta.descuento ?? 0) !== descuentoSeguro) {
        throw new Error('Esta cuenta ya fue cobrada.');
      }
      ventaId = cuenta.ventaId;
    } else {
      if (params.metodoPago === 'efectivo' && params.montoRecibido !== undefined && params.montoRecibido < total) {
        throw new Error('El monto recibido es inferior al total de la cuenta.');
      }
      const cerrarComandas = await prepararCierreComandas(tx, cuenta);
      ventaId = await registrarVenta(
        tenantId, cuenta.items, total, params.metodoPago, undefined, clienteTelefono, params.fotoTransferenciaPath,
        'mostrador', clienteNombre, undefined, undefined, {
          operacionId, transaccion: tx, tipoServicio: 'salon', subtotal: subtotalCobro,
          descuento: descuentoSeguro || undefined, descuentoMotivo: params.descuentoMotivo || undefined,
          propina: propina || undefined, cuentaMesaId: params.cuentaId, mesaNombre: cuenta.mesaNombre,
          meseroId: cuenta.meseroId || mesa.meseroId,
          meseroNombre: cuenta.meseroNombre || cuenta.mesero || mesa.meseroNombre || mesa.mesero,
        }
      );
      const ahora = Timestamp.now();
      cerrarComandas(ventaId, ahora);
      tx.update(cuentaRef, {
        estado: 'cobrada', cierre: ahora, ventaId, metodoPago: params.metodoPago, subtotal: subtotalCobro,
        propina, descuento: descuentoSeguro, totalPagado: (cuenta.totalPagado ?? 0) + total,
        saldoPendiente: 0, actualizadoEn: ahora,
      });
      tx.update(mesaRef, liberarMesa(ahora));
    }
    // Preparar y retornar comprobante térmico digital
    const cambio =
      typeof params.montoRecibido === 'number' && params.montoRecibido >= total
        ? params.montoRecibido - total
        : undefined;

    return {
      ventaId,
      negocioNombre: params.negocioNombre || 'La Parada',
      negocioSlug: params.negocioSlug,
      negocioDireccion: params.negocioDireccion,
      negocioTelefono: params.negocioTelefono,
      fecha: new Date(),
      items: [...cuenta.items],
      subtotal: subtotalCobro,
      descuento: descuentoSeguro > 0 ? descuentoSeguro : undefined,
      descuentoMotivo: params.descuentoMotivo || undefined,
      propina: propina > 0 ? propina : undefined,
      total,
      metodoPago: params.metodoPago,
      tipoEntrega: 'mostrador',
      montoRecibido: params.montoRecibido,
      cambio,
      clienteNombre,
      clienteTelefono,
      mesaNombre: cuenta.mesaNombre,
    };
  });
}

/**
 * Registra un cobro parcial / abono para una mesa de salón.
 * Emite una venta contable en Firestore con su ticket para el comensal que paga,
 * actualiza el saldo pendiente de la cuenta, y si la cuenta queda saldada,
 * finaliza la mesa automáticamente.
 */
export async function registrarPagoParcialMesa(
  negocioId: string,
  params: {
    mesaId: string;
    cuentaId: string;
    operacionId?: string;
    saldoConfirmado?: number;
    monto: number;
    metodoPago: MetodoPago;
    propina?: number;
    clienteNombre?: string;
    notas?: string;
    cajeroNombre?: string;
    montoRecibido?: number;
    negocioNombre?: string;
    negocioSlug?: string;
    negocioDireccion?: string;
    negocioTelefono?: string;
  }
): Promise<{
  ticket: TicketVentaData;
  estaSaldada: boolean;
  saldoRestante: number;
}> {
  const tenantId = requireTenantId(negocioId);
  const operacionId = params.operacionId || crypto.randomUUID();
  const montoAbono = Math.round(params.monto);
  if (!Number.isSafeInteger(montoAbono) || montoAbono <= 0) {
    throw new Error('El monto del abono debe ser mayor a 0 COP.');
  }
  const propinaAbono = Math.max(0, Math.round(params.propina || 0));
  const totalCobrado = montoAbono + propinaAbono;
  if (params.metodoPago === 'efectivo' && params.montoRecibido !== undefined && params.montoRecibido < totalCobrado) {
    throw new Error('El monto recibido es inferior al abono.');
  }
  return runTransaction(db, async tx => {
    const { mesa, cuenta, mesaRef, cuentaRef } = await leerMesaConCuenta(tx, tenantId, params.mesaId, params.cuentaId);
    const pagos = cuenta.pagosParciales ?? [];
    const previo = pagos.find(p => p.id === operacionId);
    const saldo = cuenta.saldoPendiente ?? cuenta.total;
    if (previo && (previo.monto !== montoAbono || previo.metodoPago !== params.metodoPago ||
      (previo.propina ?? 0) !== propinaAbono || !previo.ventaId)) throw new Error('El identificador del abono ya se usó.');
    if (!previo && (cuenta.estado === 'cobrada' || saldo < montoAbono ||
      (params.saldoConfirmado !== undefined && saldo !== params.saldoConfirmado))) {
      throw new Error('Revisa el saldo de la cuenta antes de abonar.');
    }
    const ahora = Timestamp.now();
    const itemAbono: ItemVenta = {
      tipo: 'producto', referenciaId: 'abono_' + params.cuentaId + '_' + operacionId,
      nombre: 'Abono parcial · ' + cuenta.mesaNombre, cantidad: 1, precioUnitario: montoAbono, subtotal: montoAbono,
      ...(params.notas ? { notas: params.notas.trim() } : {}),
    };
    const nuevoPago: PagoParcialMesa = {
      id: operacionId, monto: montoAbono, metodoPago: params.metodoPago, fecha: ahora,
      ...(propinaAbono > 0 ? { propina: propinaAbono } : {}),
      ...(params.clienteNombre ? { clienteNombre: params.clienteNombre.trim() } : {}),
      ...(params.notas ? { notas: params.notas.trim() } : {}),
      ...(params.cajeroNombre ? { cajeroNombre: params.cajeroNombre } : {}),
    };
    const pagosActuales = previo ? pagos : [...pagos, nuevoPago];
    const saldoInfo = calcularSaldoPendienteCuenta(cuenta.total, pagosActuales, cuenta.propina || 0);
    let ventaId: string;
    if (previo?.ventaId) {
      ventaId = previo.ventaId;
    } else {
      // Solo el pago que salda la mesa lleva los consumos reales para descontar las recetas y porciones una vez.
      const cerrarComandas = saldoInfo.estaSaldada ? await prepararCierreComandas(tx, cuenta) : undefined;
      ventaId = await registrarVenta(
        tenantId, saldoInfo.estaSaldada ? cuenta.items : [itemAbono], totalCobrado,
        params.metodoPago, undefined, undefined, undefined, 'mostrador',
        params.clienteNombre || 'Comensal · ' + cuenta.mesaNombre, undefined, undefined, {
          transaccion: tx, operacionId: 'abono-' + operacionId, tipoServicio: 'salon',
          subtotal: montoAbono, propina: propinaAbono || undefined, cuentaMesaId: params.cuentaId,
          mesaNombre: cuenta.mesaNombre, esPagoParcial: !saldoInfo.estaSaldada,
          meseroId: cuenta.meseroId || mesa.meseroId,
          meseroNombre: cuenta.meseroNombre || cuenta.mesero || mesa.meseroNombre || mesa.mesero,
        }
      );
      nuevoPago.ventaId = ventaId;
      cerrarComandas?.(ventaId, ahora);
      tx.update(cuentaRef, {
        pagosParciales: pagosActuales, totalPagado: saldoInfo.totalAbonado, saldoPendiente: saldoInfo.saldoRestante,
        ...(saldoInfo.estaSaldada && { estado: 'cobrada', cierre: ahora, ventaId, metodoPago: params.metodoPago }),
        actualizadoEn: ahora,
      });
      tx.update(mesaRef, saldoInfo.estaSaldada ? liberarMesa(ahora) : {
        saldoPendiente: saldoInfo.saldoRestante, actualizadoEn: ahora,
      });
    }

    const cambio =
      typeof params.montoRecibido === 'number' && params.montoRecibido >= totalCobrado
        ? params.montoRecibido - totalCobrado
        : undefined;

    const ticket: TicketVentaData = {
      ventaId,
      negocioNombre: params.negocioNombre || 'La Parada',
      negocioSlug: params.negocioSlug,
      negocioDireccion: params.negocioDireccion,
      negocioTelefono: params.negocioTelefono,
      fecha: new Date(),
      items: [itemAbono],
      subtotal: montoAbono,
      propina: propinaAbono > 0 ? propinaAbono : undefined,
      total: totalCobrado,
      metodoPago: params.metodoPago,
      tipoEntrega: 'mostrador',
      montoRecibido: params.montoRecibido,
      cambio,
      clienteNombre: params.clienteNombre,
      mesaNombre: cuenta.mesaNombre,
      esPagoParcial: true,
      saldoPendiente: saldoInfo.saldoRestante,
      abonoNumero: previo ? pagos.indexOf(previo) + 1 : pagosActuales.length,
    };

    return {
      ticket,
      estaSaldada: saldoInfo.estaSaldada,
      saldoRestante: saldoInfo.saldoRestante,
    };
  });
}

/**
 * Cancela una cuenta abierta y libera la mesa inmediatamente.
 */
export async function cancelarCuentaMesa(
  negocioId: string,
  mesaId: string,
  cuentaId: string,
  motivo?: string
): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  await runTransaction(db, async tx => {
    const { cuenta, mesaRef, cuentaRef } = await leerMesaConCuenta(tx, tenantId, mesaId, cuentaId);
    if (cuenta.estado === 'cobrada' || cuenta.pagosParciales?.length) {
      throw new Error('No se puede cancelar una cuenta que ya recibió pagos.');
    }
    const ahora = Timestamp.now();
    tx.update(cuentaRef, {
      estado: 'cancelada', cierre: ahora,
      ...(motivo ? { notasCancelacion: motivo.trim() } : {}),
      actualizadoEn: ahora,
    });
    tx.update(mesaRef, liberarMesa(ahora));
  });
}

/**
 * Traslada la cuenta de una mesa origen a una mesa destino libre.
 * Actualiza la cuenta, transfiere el estado a la nueva mesa, libera la mesa anterior
 * y sincroniza las comandas activas enviadas a cocina (KDS).
 */
export async function transferirCuentaMesa(
  negocioId: string,
  params: {
    mesaOrigenId: string;
    mesaDestinoId: string;
    cuentaId: string;
    motivo?: string;
    operador?: string;
  }
): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  const mesaOrigenRef = doc(db, 'mesas', params.mesaOrigenId);
  const mesaDestinoRef = doc(db, 'mesas', params.mesaDestinoId);
  const cuentaRef = doc(db, 'cuentas_mesas', params.cuentaId);

  const [mesaOrigenSnap, mesaDestinoSnap, cuentaSnap] = await Promise.all([
    getDoc(mesaOrigenRef),
    getDoc(mesaDestinoRef),
    getDoc(cuentaRef),
  ]);

  if (!mesaOrigenSnap.exists() || !mesaDestinoSnap.exists() || !cuentaSnap.exists()) {
    throw new Error('No se encontraron los documentos requeridos para el traslado.');
  }

  const mesaOrigen = { ...(mesaOrigenSnap.data() as Omit<Mesa, 'id'>), id: mesaOrigenSnap.id };
  const mesaDestino = { ...(mesaDestinoSnap.data() as Omit<Mesa, 'id'>), id: mesaDestinoSnap.id };
  const cuenta = { ...(cuentaSnap.data() as Omit<CuentaMesa, 'id'>), id: cuentaSnap.id };

  if (mesaOrigen.negocioId !== tenantId || mesaDestino.negocioId !== tenantId || cuenta.negocioId !== tenantId) {
    throw new Error('Los documentos no pertenecen al negocio activo.');
  }

  const validacion = validarTrasladoMesa(mesaOrigen, mesaDestino, cuenta);
  if (!validacion.valido) {
    throw new Error(validacion.error || 'Traslado no permitido.');
  }

  const ahora = Timestamp.now();
  const eventoTraslado = crearEventoTraslado(mesaOrigen, mesaDestino, params.motivo, params.operador);
  const trasladosActuales = cuenta.traslados || [];

  // 1. Actualizar cuenta con la nueva mesa y agregar evento de auditoría
  await updateDoc(cuentaRef, {
    mesaId: mesaDestino.id,
    mesaNumero: mesaDestino.numero,
    mesaNombre: mesaDestino.nombre,
    traslados: [...trasladosActuales, eventoTraslado],
    actualizadoEn: ahora,
  });

  // 2. Liberar mesa origen
  await updateDoc(mesaOrigenRef, {
    estado: 'libre',
    cuentaActivaId: null,
    totalActual: 0,
    saldoPendiente: 0,
    comensales: null,
    mesero: null,
    apertura: null,
    actualizadoEn: ahora,
  });

  // 3. Ocupar mesa destino con los datos de la comanda
  await updateDoc(mesaDestinoRef, {
    estado: mesaOrigen.estado,
    cuentaActivaId: cuenta.id,
    totalActual: mesaOrigen.totalActual || cuenta.total || 0,
    saldoPendiente: typeof cuenta.saldoPendiente === 'number' ? cuenta.saldoPendiente : cuenta.total || 0,
    comensales: mesaOrigen.comensales || cuenta.comensales || 1,
    mesero: mesaOrigen.mesero || cuenta.mesero || null,
    apertura: mesaOrigen.apertura || cuenta.apertura || ahora,
    actualizadoEn: ahora,
  });

  // 4. Sincronizar comandas de cocina en domicilios si existen
  if (cuenta.rondas && cuenta.rondas.length > 0) {
    for (const ronda of cuenta.rondas) {
      if (ronda.comandaId) {
        try {
          const comandaRef = doc(db, 'domicilios', ronda.comandaId);
          await updateDoc(comandaRef, {
            clienteNombre: `${mesaDestino.nombre} · Ronda ${ronda.numero}`,
            direccion: `Salón - ${mesaDestino.nombre}`,
            barrio: `Mesa ${mesaDestino.numero}`,
            actualizadoEn: ahora,
          });
        } catch (err) {
          console.warn(`No se pudo sincronizar comanda ${ronda.comandaId} tras traslado:`, err);
        }
      }
    }
  }
}

/**
 * Une dos mesas ocupadas: consolida rondas, ítems, comensales y abonos en la mesa principal,
 * registra el evento de auditoría en la cuenta principal, marca la cuenta secundaria como 'fusionada'
 * y libera la mesa secundaria para nuevos comensales.
 */
export async function unirCuentasMesas(
  negocioId: string,
  params: {
    mesaPrincipalId: string;
    mesaSecundariaId: string;
    cuentaPrincipalId: string;
    cuentaSecundariaId: string;
    motivo?: string;
    operador?: string;
  }
): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  const mesaPrincipalRef = doc(db, 'mesas', params.mesaPrincipalId);
  const mesaSecundariaRef = doc(db, 'mesas', params.mesaSecundariaId);
  const cuentaPrincipalRef = doc(db, 'cuentas_mesas', params.cuentaPrincipalId);
  const cuentaSecundariaRef = doc(db, 'cuentas_mesas', params.cuentaSecundariaId);

  const [mesaPPrincipalSnap, mesaSecundariaSnap, cuentaPrincipalSnap, cuentaSecundariaSnap] =
    await Promise.all([
      getDoc(mesaPrincipalRef),
      getDoc(mesaSecundariaRef),
      getDoc(cuentaPrincipalRef),
      getDoc(cuentaSecundariaRef),
    ]);

  if (
    !mesaPPrincipalSnap.exists() ||
    !mesaSecundariaSnap.exists() ||
    !cuentaPrincipalSnap.exists() ||
    !cuentaSecundariaSnap.exists()
  ) {
    throw new Error('No se encontraron todos los documentos requeridos para la unión de mesas.');
  }

  const mesaPrincipal = {
    ...(mesaPPrincipalSnap.data() as Omit<Mesa, 'id'>),
    id: mesaPPrincipalSnap.id,
  };
  const mesaSecundaria = {
    ...(mesaSecundariaSnap.data() as Omit<Mesa, 'id'>),
    id: mesaSecundariaSnap.id,
  };
  const cuentaPrincipal = {
    ...(cuentaPrincipalSnap.data() as Omit<CuentaMesa, 'id'>),
    id: cuentaPrincipalSnap.id,
  };
  const cuentaSecundaria = {
    ...(cuentaSecundariaSnap.data() as Omit<CuentaMesa, 'id'>),
    id: cuentaSecundariaSnap.id,
  };

  if (
    mesaPrincipal.negocioId !== tenantId ||
    mesaSecundaria.negocioId !== tenantId ||
    cuentaPrincipal.negocioId !== tenantId ||
    cuentaSecundaria.negocioId !== tenantId
  ) {
    throw new Error('Las mesas y cuentas no pertenecen al negocio activo.');
  }

  const validacion = validarFusionMesas(
    mesaPrincipal,
    mesaSecundaria,
    cuentaPrincipal,
    cuentaSecundaria
  );
  if (!validacion.valido) {
    throw new Error(validacion.error || 'Unión de mesas no permitida.');
  }

  const resultado = combinarCuentasMesas(
    cuentaPrincipal,
    cuentaSecundaria,
    params.motivo,
    params.operador
  );

  const ahora = Timestamp.now();
  const fusionesActuales = cuentaPrincipal.fusiones || [];

  // 1. Actualizar cuenta principal con los datos consolidados
  await updateDoc(cuentaPrincipalRef, {
    rondas: resultado.rondasCombinadas,
    items: resultado.itemsConsolidados,
    total: resultado.nuevoTotal,
    comensales: resultado.nuevosComensales,
    pagosParciales: resultado.pagosParcialesCombinados,
    totalPagado: resultado.totalPagadoCombinado,
    saldoPendiente: resultado.saldoPendienteCombinado,
    fusiones: [...fusionesActuales, resultado.eventoFusion],
    actualizadoEn: ahora,
  });

  // 2. Actualizar mesa principal con el nuevo total y comensales
  await updateDoc(mesaPrincipalRef, {
    totalActual: resultado.nuevoTotal,
    saldoPendiente: resultado.saldoPendienteCombinado,
    comensales: resultado.nuevosComensales,
    actualizadoEn: ahora,
  });

  // 3. Marcar cuenta secundaria como 'fusionada'
  await updateDoc(cuentaSecundariaRef, {
    estado: 'fusionada',
    fusionadaConCuentaId: cuentaPrincipal.id,
    fusionadaConMesaNombre: mesaPrincipal.nombre,
    cierre: ahora,
    actualizadoEn: ahora,
  });

  // 4. Liberar mesa secundaria
  await updateDoc(mesaSecundariaRef, {
    estado: 'libre',
    cuentaActivaId: null,
    totalActual: 0,
    saldoPendiente: 0,
    comensales: null,
    mesero: null,
    apertura: null,
    actualizadoEn: ahora,
  });

  // 5. Actualizar comandas pendientes en cocina de la mesa secundaria
  if (cuentaSecundaria.rondas && cuentaSecundaria.rondas.length > 0) {
    for (const ronda of cuentaSecundaria.rondas) {
      if (ronda.comandaId) {
        try {
          const comandaRef = doc(db, 'domicilios', ronda.comandaId);
          await updateDoc(comandaRef, {
            clienteNombre: `${mesaPrincipal.nombre} (Antes ${mesaSecundaria.nombre}) · Ronda ${ronda.numero}`,
            direccion: `Salón - ${mesaPrincipal.nombre}`,
            barrio: `Mesa ${mesaPrincipal.numero}`,
            actualizadoEn: ahora,
          });
        } catch (err) {
          console.warn(`No se pudo sincronizar comanda ${ronda.comandaId} tras fusión:`, err);
        }
      }
    }
  }
}

/**
 * Obtiene una mesa por su número identificador dentro de un negocio.
 */
export async function getMesaPorNumero(
  negocioId: string,
  numero: number
): Promise<Mesa | null> {
  const tenantId = requireTenantId(negocioId);
  if (!Number.isSafeInteger(numero) || numero < 1) return null;
  const num = numero;
  const q = query(
    collection(db, 'mesas'),
    where('negocioId', '==', tenantId),
    where('numero', '==', num)
  );

  const snapshot = await getDocs(q);
  if (snapshot.empty) return null;
  if (snapshot.docs.length !== 1) throw new Error('Hay más de una mesa registrada con este número. Revisa el salón.');
  const docSnap = snapshot.docs[0];
  return {
    ...(docSnap.data() as Omit<Mesa, 'id'>),
    id: docSnap.id,
  };
}

/**
 * Escucha en tiempo real los cambios de una mesa individual.
 */
export function onMesaChange(
  negocioId: string,
  mesaId: string,
  onUpdate: (mesa: Mesa | null) => void,
  onError?: (err: Error) => void
): () => void {
  const tenantId = requireTenantId(negocioId);
  if (!mesaId?.trim()) {
    onUpdate(null);
    return () => {};
  }

  const mesaRef = doc(db, 'mesas', mesaId);
  return onSnapshot(
    mesaRef,
    (snap) => {
      if (!snap.exists() || snap.data()?.negocioId !== tenantId) {
        onUpdate(null);
        return;
      }
      onUpdate({
        ...(snap.data() as Omit<Mesa, 'id'>),
        id: snap.id,
      });
    },
    (err) => {
      console.error('Error al escuchar mesa:', err);
      if (onError) onError(err);
    }
  );
}

/**
 * Actualiza el registro de llamado pendiente de atención en una mesa.
 */
export async function actualizarLlamadoMesa(
  negocioId: string,
  mesaId: string,
  llamado: LlamadoPendienteMesa | null
): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  if (!mesaId?.trim()) throw new Error('ID de mesa no válido.');

  const mesaRef = doc(db, 'mesas', mesaId);
  const ahora = Timestamp.now();
  await updateDoc(mesaRef, {
    negocioId: tenantId,
    llamadoPendiente: llamado,
    actualizadoEn: ahora,
  });
}

/**
 * Despeja el llamado pendiente de una mesa al ser atendida por el mesero o cajero.
 */
export async function despejarLlamadoMesa(negocioId: string, mesaId: string): Promise<void> {
  await actualizarLlamadoMesa(negocioId, mesaId, null);
}

