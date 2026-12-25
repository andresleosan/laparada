import { collection, doc, Timestamp, type Transaction } from 'firebase/firestore';
import { db } from '@/services/firebase';
import { requireTenantId } from '@/security/tenantScope';
import { getClientePorTelefono } from './clientesService';
import { normalizarTelefono } from '@/utils/clienteUtils';
import { sanitizarControl86 } from '@/utils/control86Utils';
import { calcularConsumoInsumos, type ConsumoInsumoCalculado } from '@/utils/recetasEscandallo';
import { resolverCanalServicio } from '@/utils/empaquesUtils';
import { descontarStockInsumosPorVenta, type LoteVenta } from './inventarioService';
import type { Combo, ItemVenta, Producto, Venta } from '@/types';

interface Porcion {
  tipo: ItemVenta['tipo'];
  referenciaId: string;
  cantidad: number;
}

interface TrazaVenta {
  consumos: ConsumoInsumoCalculado[];
  lotes: LoteVenta[];
  porciones: Porcion[];
  clienteId?: string;
}

export type VentaConTraza = Omit<Venta, 'id'> & { efectos?: TrazaVenta };

function documento(coleccion: string, id: string) {
  if (!id || id.includes('/')) throw new Error('Referencia de venta inválida.');
  return doc(db, coleccion, id);
}

// Las consultas por teléfono encuentran también fichas históricas de ID aleatorio.
// La lectura transaccional de la ficha canónica serializa dos primeras compras.
async function prepararCliente(tx: Transaction, venta: VentaConTraza, anular: boolean) {
  const telefono = normalizarTelefono(venta.clienteTelefono ?? '');
  if (!telefono) return;
  const { negocioId } = venta;
  const original = anular ? venta.efectos?.clienteId : undefined;
  const anterior = original ?? (await getClientePorTelefono(negocioId, telefono))?.id;
  const id = anterior || 'cli_' + negocioId + '_' + telefono;
  const ref = documento('clientes', id);
  const snap = await tx.get(ref);
  const d = snap.data();
  if (d && (d.negocioId !== negocioId || d.telefono !== telefono)) {
    throw new Error('La ficha del cliente no corresponde a la venta.');
  }
  const actualizadoEn = Timestamp.now();
  const meta = Math.max(1, d?.metaSellos || 6);
  const sellos = d?.sellosActuales || 0;
  const premios = d?.recompensasDisponibles || 0;
  if (anular) {
    if (!d) return;
    const deshacerPremio = sellos === 0 && premios > 0;
    return { id, aplicar: () => tx.update(ref, {
      totalPedidos: Math.max(0, (d.totalPedidos ?? 0) - 1),
      totalConsumido: Math.max(0, (d.totalConsumido ?? 0) - venta.total),
      sellosActuales: deshacerPremio ? meta - 1 : Math.max(0, sellos - 1),
      recompensasDisponibles: deshacerPremio ? premios - 1 : premios,
      actualizadoEn,
    }) };
  }

  const fecha = venta.fecha;
  const reciente = !d?.ultimoPedidoEn || fecha.toMillis() >= d.ultimoPedidoEn.toMillis();
  const nombre = venta.clienteNombre?.trim() || 'Cliente ' + telefono.slice(-4);
  const direcciones = new Set<string>(d?.direcciones || []);
  if (venta.direccion?.trim()) direcciones.add(venta.direccion.trim());
  return { id, aplicar: () => tx.set(ref, {
    negocioId, telefono, actualizadoEn, direcciones: [...direcciones].slice(-5),
    nombre: d?.nombre && !d.nombre.startsWith('Cliente ') ? d.nombre : nombre,
    totalPedidos: (d?.totalPedidos || 0) + 1,
    totalConsumido: (d?.totalConsumido || 0) + venta.total,
    metaSellos: meta,
    sellosActuales: (sellos + 1) % meta,
    recompensasDisponibles: premios + Math.floor((sellos + 1) / meta),
    ...(!d ? { creadoEn: actualizadoEn, origenRegistro: venta.origen, recompensasRedimidas: 0 } : {}),
    ...(!d?.primerPedidoEn || fecha.toMillis() < d.primerPedidoEn.toMillis() ? { primerPedidoEn: fecha } : {}),
    ...(reciente ? {
      ultimoPedidoEn: fecha,
      barrio: venta.barrio?.trim() || d?.barrio || '',
      loDeSiempre: { items: venta.items, total: venta.total, origen: venta.origen, actualizadoEn: fecha },
    } : {}),
  }, { merge: true }) };
}

function agrupar(items: ItemVenta[]) {
  const agrupados = new Map<string, Porcion>();
  for (const { tipo, referenciaId, cantidad } of items) {
    if (!['producto', 'combo'].includes(tipo) || !Number.isSafeInteger(cantidad) || cantidad <= 0) {
      throw new Error('Revisa el artículo y su cantidad antes de registrar la venta.');
    }
    const clave = tipo + ':' + referenciaId;
    agrupados.set(clave, { tipo, referenciaId, cantidad: (agrupados.get(clave)?.cantidad ?? 0) + cantidad });
  }
  return [...agrupados.values()];
}

async function leerArticulo(tx: Transaction, negocioId: string, item: Porcion) {
  const ref = documento(item.tipo === 'producto' ? 'productos' : 'combos', item.referenciaId);
  const snap = await tx.get(ref);
  const data = snap.data();
  if (!data || data.negocioId !== negocioId) throw new Error('El artículo no pertenece al catálogo del negocio.');
  return { ref, item, data: { ...data, id: item.referenciaId } as Producto | Combo };
}

function prepararContadores(
  tx: Transaction, negocioId: string, articulos: Awaited<ReturnType<typeof leerArticulo>>[],
  ventaId: string, origen: string
) {
  const porciones: Porcion[] = [];
  const escrituras: Array<() => void> = [];
  const ahora = Timestamp.now();
  const ahoraIso = ahora.toDate().toISOString();
  for (const { item, data, ref } of articulos) {
    const ctrl = data.control86;
    if (!ctrl?.contadorActivo || typeof ctrl.porcionesDisponibles !== 'number') continue;
    const restantes = ctrl.porcionesDisponibles - item.cantidad;
    if (restantes < 0) throw new Error('Porciones insuficientes de ' + data.nombre + '. Revisa el contador en cocina.');
    const agotado = restantes === 0 && ctrl.auto86AlLlegarACero !== false;
    const control86 = sanitizarControl86({
      ...ctrl, porcionesDisponibles: restantes, actualizadoEnIso: ahoraIso,
      actualizadoPor: origen,
      ...(agotado ? { agotado86: true, motivo86: 'produccion_agotada' } : {}),
    });
    porciones.push(item);
    escrituras.push(() => tx.update(ref, { control86, actualizadoEn: ahora, ...(agotado && { disponible: false }) }));
    const umbral = control86.umbralAlertaPorciones ?? 0;
    if (agotado || (restantes > 0 && restantes <= umbral && ctrl.porcionesDisponibles > umbral)) {
      escrituras.push(() => tx.set(doc(collection(db, 'notificaciones_operativas')), {
        negocioId, modulo: 'cocina', tipo: agotado ? 'control_86_agotado' : 'ultimas_porciones_86',
        titulo: (agotado ? '86 automático · ' : 'Últimas porciones · ') + data.nombre,
        mensaje: 'Quedan ' + restantes + ' porciones tras la venta #' + ventaId.slice(-6),
        urgencia: agotado ? 'alta' : 'media', enlace: '/cocina', origen: 'automatico', fecha: ahoraIso, leida: false,
      }));
    }
  }
  return { porciones, aplicar: () => escrituras.forEach(escribir => escribir()) };
}

/** Los domicilios reservan las porciones al tomar el pedido, antes de cobrarlo. */
export async function prepararPorcionesVenta(
  tx: Transaction, negocioId: string, items: ItemVenta[], ventaId: string
): Promise<() => void> {
  const tenantId = requireTenantId(negocioId);
  const articulos = await Promise.all(agrupar(items).map(item => leerArticulo(tx, tenantId, item)));
  return prepararContadores(tx, tenantId, articulos, ventaId, 'Domicilio POS').aplicar;
}

// Solo hay efectos internos a la transacción. Un reintento de Firestore reconstruye el plan.
export async function prepararEfectosVenta(
  tx: Transaction, venta: VentaConTraza, ventaId: string, consumir86: boolean
): Promise<() => void> {
  const negocioId = requireTenantId(venta.negocioId);
  // Un abono de mesa usa una línea contable, no un producto del catálogo.
  const articulos = await Promise.all(agrupar(venta.esPagoParcial ? [] : venta.items).map(it => leerArticulo(tx, negocioId, it)));
  const productos: Producto[] = [];
  const combos: Combo[] = [];
  for (const { item, data } of articulos) {
    if (item.tipo === 'producto') productos.push(data as Producto);
    else combos.push(data as Combo);
  }
  const { porciones, aplicar } = prepararContadores(
    tx, negocioId, consumir86 ? articulos : [], ventaId, 'Venta ' + venta.origen
  );
  const componentes = new Set<string>();
  for (const combo of combos) {
    for (const parte of combo.items ?? []) componentes.add(parte.productoId);
    for (const linea of venta.items.filter(it => it.referenciaId === combo.id && it.tipo === 'combo')) {
      if (!linea.eleccionesCombo?.length) {
        for (const grupo of combo.gruposEleccion ?? []) {
          for (const opcion of grupo.opciones ?? []) {
            if (opcion.porDefecto && opcion.productoId) componentes.add(opcion.productoId);
          }
        }
      }
      for (const eleccion of linea.eleccionesCombo ?? []) {
        const grupo = combo.gruposEleccion?.find(g => g.id === eleccion.grupoId);
        const id = eleccion.productoId || grupo?.opciones.find(o => o.id === eleccion.opcionId)?.productoId;
        if (id) componentes.add(id);
      }
    }
  }
  for (const p of productos) componentes.delete(p.id);
  for (const referenciaId of componentes) {
    const art = await leerArticulo(tx, negocioId, { referenciaId, cantidad: 1, tipo: 'producto' });
    productos.push(art.data as Producto);
  }
  const consumos = calcularConsumoInsumos(venta.items, productos, combos, {
    canalServicio: resolverCanalServicio(venta.tipoEntrega, venta.tipoServicio), incluirEmpaques: true,
  }).map(c => ({
    insumoId: c.insumoId, cantidadTotal: c.cantidadTotal, nombreSnapshot: c.nombreSnapshot || c.insumoId,
    ...(c.unidadSnapshot ? { unidadSnapshot: c.unidadSnapshot } : {}),
  }));
  const cliente = await prepararCliente(tx, venta, false);
  const lotes: LoteVenta[] = [];
  // Última fase de lecturas. El Kardex queda en la misma transacción que venta y cliente.
  await descontarStockInsumosPorVenta(negocioId, consumos, 'Venta #' + ventaId.slice(-6), tx, lotes);
  return () => {
    venta.efectos = { consumos, lotes, porciones, ...(cliente ? { clienteId: cliente.id } : {}) };
    cliente?.aplicar();
    aplicar();
  };
}

export async function prepararReversionVenta(tx: Transaction, venta: VentaConTraza, reintegrar: boolean) {
  const cliente = await prepararCliente(tx, venta, true);
  const escrituras: Array<() => void> = [];
  if (reintegrar) {
    for (const item of venta.efectos?.porciones ?? []) {
      const { ref, data } = await leerArticulo(tx, venta.negocioId, item);
      const ctrl = data.control86;
      if (!ctrl?.contadorActivo || typeof ctrl.porcionesDisponibles !== 'number') continue;
      const automatico = ctrl.agotado86 && ctrl.motivo86 === 'produccion_agotada';
      const control86 = sanitizarControl86({
        ...ctrl, porcionesDisponibles: ctrl.porcionesDisponibles + item.cantidad,
        ...(automatico ? { agotado86: false, motivo86: undefined } : {}),
        actualizadoEnIso: new Date().toISOString(), actualizadoPor: 'Anulación POS',
      });
      escrituras.push(() => tx.update(ref, {
        control86, actualizadoEn: Timestamp.now(), ...(automatico ? { disponible: true } : {}),
      }));
    }
  }
  return () => {
    cliente?.aplicar();
    escrituras.forEach(escribir => escribir());
  };
}
