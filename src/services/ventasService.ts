// src/services/ventasService.ts
import {
  collection,
  runTransaction,
  doc,
  getDocs,
  orderBy,
  query,
  where,
  limit,
  Timestamp,
  type Transaction,
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getBlob } from 'firebase/storage';
import { db } from '@/services/firebase';
import type { ItemVenta, Venta, MetodoPago, TipoEntrega, DatosAnulacionVenta } from '@/types';
import { requireTenantId } from '@/security/tenantScope';
import { getCajaHoy } from '@/services/cajaService';
import { getMovimientosCajaHoy } from '@/services/movimientosCajaService';
import { recaudoVenta } from '@/utils/recaudo';
import { getAbonosCartera } from '@/services/recaudoService';
import { calcularEfectivoEsperadoTurno } from '@/utils/movimientosCajaUtils';
import { getDomiciliosActivos } from '@/services/domiciliosService';
import { getTodosGastos } from '@/services/gastosService';
import { toValidAdminDate } from '@/utils/adminAnalytics';
import type { SarinOperationalSnapshot } from '@/utils/sarinVoicePos';
import { prepararEfectosVenta, prepararReversionVenta, type VentaConTraza } from './efectosVenta';
import {
  registrarMermaPorAnulacionSinReversion,
  revertirStockInsumosPorVenta,
} from '@/services/inventarioService';
import { calcularConsumoInsumos } from '@/utils/recetasEscandallo';
import { resolverCanalServicio } from '@/utils/empaquesUtils';
import type { CanalEmpaque } from '@/types';
import { getProductos, getCombos } from '@/services/productosService';
import { formatearMotivoAnulacion } from '@/utils/anulacionVentasUtils';
import { registrarEventoAuditoria } from '@/services/auditoriaService';
import type { Producto, Combo } from '@/types';

/**
 * Registra una nueva venta en Firestore
 */
export async function uploadFotoTransferencia(file: File, negocioId: string): Promise<string> {
  try {
    const tenantId = requireTenantId(negocioId);
    const extensionByType: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
    };
    const extension = extensionByType[file.type];
    if (!extension || file.size >= 5 * 1024 * 1024) {
      throw new Error('El comprobante debe ser una imagen menor de 5 MiB');
    }
    const storage = getStorage();
    const timestamp = Date.now();
    const filename = `transferencias/${tenantId}/${timestamp}_${crypto.randomUUID()}.${extension}`;
    const storageRef = ref(storage, filename);

    const snapshot = await uploadBytes(storageRef, file);
    return snapshot.ref.fullPath;
  } catch (error) {
    console.error('Error uploading transfer photo:', error);
    throw error;
  }
}

export async function registrarVenta(
  negocioId: string,
  items: ItemVenta[],
  total: number,
  metodoPago: MetodoPago,
  direccion?: string,
  clienteTelefono?: string,
  fotoTransferenciaPath?: string,
  tipoEntrega: TipoEntrega = 'mostrador',
  clienteNombre?: string,
  barrio?: string,
  _catalogo?: { productos?: Producto[]; combos?: Combo[] },
  opcionesExtra?: {
    transaccion?: Transaction;
    operacionId?: string;
    fechaCobroIso?: string;
    anulacionPorVoz?: string;
    subtotal?: number;
    propina?: number;
    descuento?: number;
    descuentoMotivo?: string;
    cuentaMesaId?: string;
    mesaNombre?: string;
    esPagoParcial?: boolean;
    meseroId?: string;
    meseroNombre?: string;
    comisionMesero?: number;
    promocionId?: string;
    codigoCupon?: string;
    consecutivoFiscal?: string;
    baseGravable?: number;
    valorImpuesto?: number;
    tarifaImpuesto?: number;
    tipoImpuesto?: 'inc' | 'iva' | 'ninguno';
    resolucionDian?: string;
    bonoId?: string;
    bonoCodigo?: string;
    montoBonoRedimido?: number;
    montoExcedentePagado?: number;
    tipoServicio?: CanalEmpaque;
    costoEmpaque?: number;
  }
): Promise<string> {
  const tenantId = requireTenantId(negocioId);
  const operacionId = opcionesExtra?.operacionId || crypto.randomUUID();
  if (!/^[A-Za-z0-9-]{1,128}$/.test(operacionId)) throw new Error('Identificador de venta inválido.');
  if (!Number.isSafeInteger(total) || total < 0 || !items.length) throw new Error('Revisa el total y los artículos.');
  const fechaCobro = opcionesExtra?.fechaCobroIso ? new Date(opcionesExtra.fechaCobroIso) : new Date();
  if (!Number.isFinite(fechaCobro.getTime())) throw new Error('Fecha de cobro inválida.');
  const ventaBase: VentaConTraza = {
    negocioId: tenantId,
    items,
    total,
    metodoPago,
    tipoEntrega,
    origen: 'pos',
    fecha: Timestamp.fromDate(fechaCobro),
    ...(direccion && { direccion }),
    ...(barrio && { barrio }),
    ...(clienteTelefono && { clienteTelefono }),
    ...(clienteNombre && { clienteNombre }),
    ...(fotoTransferenciaPath && { fotoTransferenciaPath }),
    ...(typeof opcionesExtra?.subtotal === 'number' && { subtotal: opcionesExtra.subtotal }),
    ...(typeof opcionesExtra?.descuento === 'number' && { descuento: opcionesExtra.descuento }),
    ...(opcionesExtra?.descuentoMotivo && { descuentoMotivo: opcionesExtra.descuentoMotivo }),
    ...(opcionesExtra?.promocionId && { promocionId: opcionesExtra.promocionId }),
    ...(opcionesExtra?.codigoCupon && { codigoCupon: opcionesExtra.codigoCupon }),
    ...(typeof opcionesExtra?.propina === 'number' && { propina: opcionesExtra.propina }),
    ...(opcionesExtra?.cuentaMesaId && { cuentaMesaId: opcionesExtra.cuentaMesaId }),
    ...(opcionesExtra?.mesaNombre && { mesaNombre: opcionesExtra.mesaNombre }),
    ...(typeof opcionesExtra?.esPagoParcial === 'boolean' && { esPagoParcial: opcionesExtra.esPagoParcial }),
    ...(opcionesExtra?.meseroId && { meseroId: opcionesExtra.meseroId }),
    ...(opcionesExtra?.meseroNombre && { meseroNombre: opcionesExtra.meseroNombre }),
    ...(typeof opcionesExtra?.comisionMesero === 'number' && { comisionMesero: opcionesExtra.comisionMesero }),
    ...(typeof opcionesExtra?.baseGravable === 'number' && { baseGravable: opcionesExtra.baseGravable }),
    ...(typeof opcionesExtra?.valorImpuesto === 'number' && { valorImpuesto: opcionesExtra.valorImpuesto }),
    ...(typeof opcionesExtra?.tarifaImpuesto === 'number' && { tarifaImpuesto: opcionesExtra.tarifaImpuesto }),
    ...(opcionesExtra?.tipoImpuesto && { tipoImpuesto: opcionesExtra.tipoImpuesto }),
    ...(opcionesExtra?.resolucionDian && { resolucionDian: opcionesExtra.resolucionDian }),
    ...(opcionesExtra?.bonoId && { bonoId: opcionesExtra.bonoId }),
    ...(opcionesExtra?.bonoCodigo && { bonoCodigo: opcionesExtra.bonoCodigo }),
    ...(typeof opcionesExtra?.montoBonoRedimido === 'number' && {
      montoBonoRedimido: opcionesExtra.montoBonoRedimido,
    }),
    ...(typeof opcionesExtra?.montoExcedentePagado === 'number' && {
      montoExcedentePagado: opcionesExtra.montoExcedentePagado,
    }),
    ...(opcionesExtra?.tipoServicio && { tipoServicio: opcionesExtra.tipoServicio }),
    ...(typeof opcionesExtra?.costoEmpaque === 'number' && {
      costoEmpaque: opcionesExtra.costoEmpaque,
    }),
  };

  const docRef = doc(db, 'ventas', 'pos_' + tenantId + '_' + operacionId);
  const registrar = async (tx: Transaction) => {
    const registrado = (await tx.get(docRef)).data();
    if (registrado) {
      // Un reintento posterior al commit no puede volver a descontar ni revivir una venta anulada.
      const misma = registrado.negocioId === tenantId && registrado.total === total &&
        registrado.metodoPago === metodoPago &&
        (!opcionesExtra?.fechaCobroIso || registrado.fecha?.toMillis() === ventaBase.fecha.toMillis()) &&
        registrado.items?.length === items.length && items.every((item, i) => {
          const previo = registrado.items[i];
          return previo.referenciaId === item.referenciaId && previo.tipo === item.tipo &&
            previo.cantidad === item.cantidad && previo.precioUnitario === item.precioUnitario;
        });
      if (!misma) throw new Error('El identificador ya fue usado por una venta diferente.');
      if (opcionesExtra?.anulacionPorVoz) {
        await aplicarAnulacion(tx, docRef.id, registrado as VentaConTraza, datosVoz(opcionesExtra.anulacionPorVoz));
      }
      return docRef.id;
    }

    const venta = { ...ventaBase };
    if (opcionesExtra?.anulacionPorVoz) {
      // Nunca se descontó esta venta offline. Registrar la anulación y su bitácora sin mover stock.
      await aplicarAnulacion(tx, docRef.id, venta, datosVoz(opcionesExtra.anulacionPorVoz), undefined, true);
      return docRef.id;
    }
    const aplicar = await prepararEfectosVenta(tx, venta, docRef.id, true);
    aplicar();
    tx.set(docRef, venta);

    // Si la venta incluye cortesía o descuento comercial, emite registro inmutable de auditoría
    if (typeof opcionesExtra?.descuento === 'number' && opcionesExtra.descuento > 0) {
      const subtotalBruto = opcionesExtra.subtotal ?? total + opcionesExtra.descuento;
      const esCortesia100 = total === 0 || opcionesExtra.descuento >= subtotalBruto;
      await registrarEventoAuditoria({
        negocioId: tenantId,
        categoria: 'cortesia_descuento',
        titulo: esCortesia100
          ? `Cortesía 100% en Ticket #${docRef.id.slice(-6).toUpperCase()}`
          : `Descuento Comercial en Ticket #${docRef.id.slice(-6).toUpperCase()}`,
        descripcion: `Descuento de $${opcionesExtra.descuento.toLocaleString('es-CO')} aplicado en ${opcionesExtra.mesaNombre || 'Mostrador POS'}.`,
        motivo: opcionesExtra.descuentoMotivo || (esCortesia100 ? 'Cortesía de la Casa (100%)' : 'Descuento comercial'),
        montoImpacto: opcionesExtra.descuento,
        responsableNombre: 'Cajero POS',
        responsableRol: 'cajero',
        entidadTipo: 'venta',
        referenciaId: docRef.id,
        detallesForenses: {
          subtotalBruto,
          descuentoCOP: opcionesExtra.descuento,
          totalCobrado: total,
          metodoPago,
        },
      }, tx);
    }
    return docRef.id;
  };
  return opcionesExtra?.transaccion ? registrar(opcionesExtra.transaccion) : runTransaction(db, registrar);
}

export async function getFotoTransferenciaObjectUrl(
  storagePath: string,
  negocioId: string
): Promise<string> {
  const tenantId = requireTenantId(negocioId);
  const expectedPrefix = `transferencias/${tenantId}/`;
  if (!storagePath.startsWith(expectedPrefix)) {
    throw new Error('El comprobante no pertenece al negocio activo');
  }
  const blob = await getBlob(ref(getStorage(), storagePath), 5 * 1024 * 1024);
  return URL.createObjectURL(blob);
}

/**
 * Anula una venta recién registrada por voz en el POS validando pertenencia al tenant.
 */
export async function anularVentaPorVoz(ventaId: string, negocioId: string, usuarioNombre?: string): Promise<void> {
  await anularVentaConAuditoria(negocioId, ventaId, datosVoz(usuarioNombre));
}

function datosVoz(usuarioNombre?: string): DatosAnulacionVenta {
  return {
    motivo: 'error_digitacion',
    notas: 'Deshacer venta registrada por voz',
    revertirStock: true,
    usuarioNombre,
  };
}

/**
 * Anula una venta de forma controlada y auditada conservando el registro histórico
 * y revirtiendo opcionalmente insumos deducidos de bodega y métricas de cliente.
 */
export async function anularVentaConAuditoria(
  negocioId: string,
  ventaId: string,
  datosAnulacion: DatosAnulacionVenta,
  catalogo?: { productos?: Producto[]; combos?: Combo[] }
): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  const ventaRef = doc(db, 'ventas', ventaId);
  await runTransaction(db, async tx => {
    const snapshot = await tx.get(ventaRef);

    if (!snapshot.exists() || snapshot.data().negocioId !== tenantId) {
      throw new Error('La venta no pertenece al negocio activo');
    }

    await aplicarAnulacion(tx, ventaId, snapshot.data() as VentaConTraza, datosAnulacion, catalogo);
  });
}

async function aplicarAnulacion(
  tx: Transaction,
  ventaId: string,
  ventaActual: VentaConTraza,
  datosAnulacion: DatosAnulacionVenta,
  catalogo?: { productos?: Producto[]; combos?: Combo[] },
  anuladaAntesDelEnvio = false
) {
  const tenantId = ventaActual.negocioId;
  const ventaRef = doc(db, 'ventas', ventaId);
  if (ventaActual.estado === 'anulada') {
    return;
  }

  const motivoFormateado = formatearMotivoAnulacion(
    datosAnulacion.motivo,
    datosAnulacion.motivoPersonalizado
  );

  const updates: Partial<Venta> = {
    estado: 'anulada',
    anuladaEn: Timestamp.now(),
    anuladaPor: (datosAnulacion.usuarioNombre || 'Administrador').trim(),
    motivoAnulacion: motivoFormateado,
    notasAnulacion: (datosAnulacion.notas || '').trim(),
    revertirStock: Boolean(datosAnulacion.revertirStock),
  };

  if (anuladaAntesDelEnvio) {
    tx.set(ventaRef, { ...ventaActual, ...updates, efectos: { consumos: [], porciones: [], lotes: [] } });
  } else {
    const aplicar = await prepararReversionVenta(tx, ventaActual, updates.revertirStock === true);
    // Para ventas anteriores a la traza persistida se conserva el cálculo de recetas histórico.
    const consumos = ventaActual.efectos?.consumos ?? calcularConsumoInsumos(
      ventaActual.items, catalogo?.productos ?? await getProductos(tenantId),
      catalogo?.combos ?? await getCombos(tenantId), {
        canalServicio: resolverCanalServicio(ventaActual.tipoEntrega, ventaActual.tipoServicio),
        incluirEmpaques: true,
      }
    );
    if (datosAnulacion.revertirStock) {
      await revertirStockInsumosPorVenta(tenantId, consumos,
        'Reversión por anulación Venta #' + ventaId.slice(-6), tx, ventaActual.efectos?.lotes);
    } else {
      await registrarMermaPorAnulacionSinReversion(tenantId, consumos,
        'Merma por anulación Venta #' + ventaId.slice(-6), {
          motivoAnulacion: datosAnulacion.motivo, responsable: datosAnulacion.usuarioNombre,
          ventaId, notas: datosAnulacion.notas,
        }, tx);
    }
    aplicar();
    tx.update(ventaRef, updates);
  }

  await registrarEventoAuditoria({
    negocioId: tenantId,
    categoria: 'anulacion_venta',
    titulo: `Venta Anulada #${ventaId.slice(-6).toUpperCase()}`,
    descripcion: `Baja controlada de venta por $${(ventaActual.total || 0).toLocaleString('es-CO')}.`,
    motivo: motivoFormateado,
    montoImpacto: ventaActual.total || 0,
    responsableNombre: (datosAnulacion.usuarioNombre || 'Administrador').trim(),
    responsableRol: 'admin',
    entidadTipo: 'venta',
    referenciaId: ventaId,
    detallesForenses: {
      metodoPago: ventaActual.metodoPago,
      origen: ventaActual.origen || 'pos',
      revertirStock: Boolean(datosAnulacion.revertirStock),
      notas: (datosAnulacion.notas || '').trim(),
    },
  }, tx);
}

/**
 * Obtiene en tiempo real el pulso operativo del turno (ventas de hoy, caja y domicilios activos)
 * estrictamente acotado por negocioId para responder consultas de voz de Sarin.
 */
export async function getSarinOperationalSnapshot(
  negocioId: string
): Promise<SarinOperationalSnapshot> {
  const tenantId = requireTenantId(negocioId);
  const inicioHoy = new Date();
  inicioHoy.setHours(0, 0, 0, 0);
  const finHoy = new Date(inicioHoy);
  finHoy.setHours(23, 59, 59, 999);

  const ventasQuery = query(
    collection(db, 'ventas'),
    where('negocioId', '==', tenantId),
    where('fecha', '>=', Timestamp.fromDate(inicioHoy)),
    where('fecha', '<=', Timestamp.fromDate(finHoy)),
    orderBy('fecha', 'desc')
  );

  const [ventasSnap, cajaHoy, todosGastos, domiciliosActivos, movimientosCajaHoy, abonos] = await Promise.all([
    getDocs(ventasQuery).catch(() => null),
    getCajaHoy(tenantId).catch(() => null),
    getTodosGastos(tenantId).catch(() => []),
    getDomiciliosActivos(tenantId).catch(() => []),
    getMovimientosCajaHoy(tenantId).catch(() => []),
    getAbonosCartera(tenantId, inicioHoy, finHoy),
  ]);

  let ventasHoyTotal = 0;
  let ventasHoyCantidad = 0;
  let ventasEfectivoHoy = 0;
  let ventasTransferenciaHoy = 0;

  if (ventasSnap) {
    ventasSnap.docs.forEach((saleDoc) => {
      const data = saleDoc.data() as Venta;
      if (data.estado === 'anulada') return; // Excluir ventas anuladas del pulso operativo

      const monto = Number.isFinite(data.total) ? data.total : 0;
      ventasHoyTotal += monto;
      ventasHoyCantidad += 1;
      if (data.metodoPago === 'efectivo') {
        ventasEfectivoHoy += recaudoVenta(data, saleDoc.id);
      } else if (data.metodoPago === 'transferencia') {
        ventasTransferenciaHoy += recaudoVenta(data, saleDoc.id);
      }
    });
  }

  for (const abono of abonos) {
    if (abono.metodoPago === 'efectivo') ventasEfectivoHoy += abono.monto;
    else ventasTransferenciaHoy += abono.monto;
  }

  const gastosHoy = todosGastos
    .filter((gasto) => {
      const fechaGasto = toValidAdminDate(gasto.fecha);
      if (!fechaGasto) return false;
      const normalizada = new Date(fechaGasto);
      normalizada.setHours(0, 0, 0, 0);
      return normalizada.getTime() === inicioHoy.getTime();
    })
    .reduce((sum, gasto) => sum + (Number.isFinite(gasto.monto) ? gasto.monto : 0), 0);

  const cajaAbierta = Boolean(cajaHoy);
  const montoInicialCaja = cajaHoy?.montoInicial || 0;
  const saldoCajaEfectivo = cajaHoy
    ? calcularEfectivoEsperadoTurno({
        montoInicialCaja: cajaHoy.montoInicial,
        ingresosDirectosCaja: cajaHoy.ingresos,
        egresosDirectosCaja: cajaHoy.egresos,
        ventasEfectivo: ventasEfectivoHoy,
        totalGastos: gastosHoy,
        movimientos: movimientosCajaHoy,
      })
    : ventasEfectivoHoy;

  const domiciliosPendientes = domiciliosActivos.filter((d) => d.estado === 'pendiente').length;
  const domiciliosEnPreparacion = domiciliosActivos.filter(
    (d) => d.estado === 'en_preparacion'
  ).length;
  const domiciliosEnCamino = domiciliosActivos.filter((d) => d.estado === 'en_camino').length;

  return {
    ventasHoyTotal,
    ventasHoyCantidad,
    ventasEfectivoHoy,
    ventasTransferenciaHoy,
    cajaAbierta,
    saldoCajaEfectivo,
    montoInicialCaja,
    domiciliosPendientes,
    domiciliosEnPreparacion,
    domiciliosEnCamino,
    domiciliosActivosTotal: domiciliosActivos.length,
  };
}

/**
 * Consulta ventas recientes del negocio acotadas por negocioId.
 */
export async function getVentasRecientes(
  negocioId: string,
  maxRegistros: number = 200
): Promise<Venta[]> {
  const tenantId = requireTenantId(negocioId);
  try {
    const q = query(
      collection(db, 'ventas'),
      where('negocioId', '==', tenantId),
      orderBy('fecha', 'desc'),
      limit(maxRegistros)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...d.data(),
      id: d.id,
    })) as Venta[];
  } catch (error) {
    console.error('Error al consultar ventas recientes:', error);
    return [];
  }
}

/**
 * Consulta el historial de ventas de los últimos N días calendario acotado estrictamente por negocioId.
 * Utiliza el índice compuesto existente (negocioId ASC, fecha DESC).
 */
export async function getVentasUltimosDias(
  negocioId: string,
  dias: number = 56
): Promise<Venta[]> {
  const tenantId = requireTenantId(negocioId);
  const diasSeguros = Math.max(1, Math.min(180, Math.round(Number(dias) || 56)));
  const inicio = new Date();
  inicio.setDate(inicio.getDate() - diasSeguros);
  inicio.setHours(0, 0, 0, 0);

  const q = query(
    collection(db, 'ventas'),
    where('negocioId', '==', tenantId),
    where('fecha', '>=', Timestamp.fromDate(inicio)),
    orderBy('fecha', 'desc')
  );

  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    ...d.data(),
    id: d.id,
  })) as Venta[];
}

