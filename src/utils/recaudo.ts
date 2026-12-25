import type { MovimientoCartera } from '@/types';

interface ImportesVenta {
  id?: string;
  total?: unknown;
  anticipoAplicado?: unknown;
  montoBonoRedimido?: unknown;
  montoExcedentePagado?: unknown;
}

export function esImporte(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0;
}

// Las tiqueteras ya guardan solo el excedente. Bonos y eventos guardan la venta completa.
export function recaudoVenta(datos: ImportesVenta, id = datos.id): number {
  const { total, montoBonoRedimido = 0, anticipoAplicado = 0, montoExcedentePagado } = datos;
  if (esImporte(total) && esImporte(montoBonoRedimido) && esImporte(anticipoAplicado)) {
    const saldo = total - montoBonoRedimido - anticipoAplicado;
    if (saldo >= 0 && (montoExcedentePagado === undefined || montoExcedentePagado === saldo)) {
      return saldo;
    }
  }
  throw new Error(`Revisa los importes de la venta ${id} antes de conciliar.`);
}

export function esAbono(movimiento: MovimientoCartera):
  movimiento is MovimientoCartera & { metodoPago: 'efectivo' | 'transferencia' } {
  if (movimiento.tipo !== 'abono') return false;
  if ((movimiento.metodoPago !== 'efectivo' && movimiento.metodoPago !== 'transferencia') ||
      !esImporte(movimiento.monto) || !movimiento.monto) {
    throw new Error(`Revisa el importe y método del abono ${movimiento.id} antes de conciliar.`);
  }
  return true;
}
