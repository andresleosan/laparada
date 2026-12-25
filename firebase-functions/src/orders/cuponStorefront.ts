/** Política compartida por el resumen web y el recálculo del pedido en el servidor. */
export interface CuponWeb {
  negocioId: string;
  activo: boolean;
  tipo: string;
  canales: string[];
  codigoCupon?: string;
  valorDescuento: number;
  tipoDescuento: string;
  limiteUsos?: number;
  usosActuales?: number;
  diasSemana?: number[];
  horaInicio?: string;
  horaFin?: string;
  fechaInicio?: string;
  fechaFin?: string;
  montoMinimoSubtotal?: number;
  topeDescuentoMaximoCOP?: number;
  categoriaIds?: string[];
  productoIds?: string[];
}

export function descuentoWeb(
  promo: CuponWeb, negocioId: string, codigo: string,
  items: { referenciaId: string; subtotal: number; categoriaId?: string }[],
  ahoraMs: number
): number {
  if (promo.negocioId !== negocioId || promo.tipo !== 'cupon_descuento' || promo.activo !== true ||
    !codigo || promo.codigoCupon?.trim().toUpperCase() !== codigo.trim().toUpperCase() ||
    !Array.isArray(promo.canales) || !promo.canales.some(c => c === 'todos' || c === 'storefront') ||
    !['porcentaje', 'monto_fijo'].includes(promo.tipoDescuento) ||
    !Number.isFinite(promo.valorDescuento) || promo.valorDescuento <= 0 ||
    ((promo.limiteUsos ?? 0) > 0 && (promo.usosActuales ?? 0) >= (promo.limiteUsos ?? 0))) return 0;
  // Colombia mantiene UTC-05:00 todo el año. Nunca usar el huso horario del dispositivo.
  const local = new Date(ahoraMs - 5 * 3600000);
  const fecha = local.toISOString().slice(0, 10);
  const hora = local.toISOString().slice(11, 16);
  const desde = promo.horaInicio || '00:00';
  const hasta = promo.horaFin || '23:59';
  if ((promo.fechaInicio && fecha < promo.fechaInicio) || (promo.fechaFin && fecha > promo.fechaFin) ||
    (promo.diasSemana?.length && !promo.diasSemana.includes(local.getUTCDay())) ||
    (desde <= hasta ? hora < desde || hora > hasta : hora < desde && hora > hasta)) return 0;
  const total = items.reduce((sum, i) => sum + i.subtotal, 0);
  if (total < (promo.montoMinimoSubtotal ?? 0)) return 0;
  const restringido = promo.productoIds?.length || promo.categoriaIds?.length;
  const elegible = items.filter(i => !restringido || promo.productoIds?.includes(i.referenciaId) ||
    (i.categoriaId && promo.categoriaIds?.includes(i.categoriaId))).reduce((sum, i) => sum + i.subtotal, 0);
  const valor = promo.tipoDescuento === 'porcentaje'
    ? Math.round(elegible * Math.min(100, promo.valorDescuento) / 100)
    : Math.round(promo.valorDescuento);
  const tope = promo.topeDescuentoMaximoCOP ?? 0;
  const descuento = Math.min(elegible, valor, tope > 0 ? tope : elegible);
  return Number.isSafeInteger(descuento) && descuento > 0 ? descuento : 0;
}
