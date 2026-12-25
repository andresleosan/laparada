import { Timestamp } from 'firebase/firestore';
import { requireTenantId } from '@/security/tenantScope';
import { obtenerFechaIsoColombia } from '@/utils/tiqueterasUtils';

export interface CobroTransferencia {
  negocioId: string;
  fuente: 'ventas' | 'movimientos_cartera';
  fuenteId: string;
  canal: 'pos' | 'domicilio' | 'mesa' | 'cartera';
  fecha: Date;
  fechaFuente: Timestamp;
  monto: number;
  turno: string;
  detalle: string;
  referencia?: string;
  fotoTransferenciaPath?: string;
}

interface Documento {
  id: string;
  datos: Record<string, unknown>;
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

function esImporte(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0;
}

// Los bonos almacenan el valor completo de la venta y las tiqueteras solo el excedente.
// El anticipo de un evento ya se cobró antes de facturar el saldo.
function saldoVenta({ datos, id }: Documento): number {
  const { total, montoBonoRedimido = 0, anticipoAplicado = 0, montoExcedentePagado } = datos;
  if (esImporte(total) && esImporte(montoBonoRedimido) && esImporte(anticipoAplicado)) {
    const saldo = total - montoBonoRedimido - anticipoAplicado;
    if (saldo >= 0 && (montoExcedentePagado === undefined || montoExcedentePagado === saldo)) {
      return saldo;
    }
  }
  throw new Error(`Revisa los importes de la venta ${id} antes de conciliar.`);
}

function canalVenta(datos: Documento['datos']): CobroTransferencia['canal'] {
  if (texto(datos.cuentaMesaId) || texto(datos.mesaNombre)) return 'mesa';
  if (texto(datos.domicilioId) || datos.tipoEntrega === 'domicilio' || datos.tipoServicio === 'domicilio') {
    return 'domicilio';
  }
  return 'pos';
}

function compararFechas(a: Timestamp, b: Timestamp): number {
  return a.seconds - b.seconds || a.nanoseconds - b.nanoseconds;
}

// La venta no tiene ID de turno de caja. numeroTurno pertenece a la cocina.
// La caja empieza cada día en Colombia y cada Corte X delimita otro tramo.
function turnosPorCorte(negocioId: string, cortes: Documento[]) {
  const porDia = new Map<string, Timestamp[]>();
  for (const { datos } of cortes) {
    if (datos.negocioId !== negocioId || !(datos.fecha instanceof Timestamp)) continue;
    const dia = obtenerFechaIsoColombia(datos.fecha.toDate());
    const delDia = porDia.get(dia) ?? [];
    delDia.push(datos.fecha);
    porDia.set(dia, delDia);
  }
  return (fecha: Timestamp) => {
    const dia = obtenerFechaIsoColombia(fecha.toDate());
    const anteriores = porDia.get(dia)?.filter(corte => compararFechas(corte, fecha) <= 0);
    return `${dia} · Turno ${1 + (anteriores?.length ?? 0)}`;
  };
}

/** Los pedidos y las cuentas de mesa ya producen ventas. No se suman de nuevo. */
export function normalizarCobrosTransferencia(
  negocioId: string,
  desde: Date,
  hasta: Date,
  ventas: Documento[],
  cartera: Documento[],
  cortes: Documento[]
): CobroTransferencia[] {
  const tenant = requireTenantId(negocioId);
  const turno = turnosPorCorte(tenant, cortes);
  const cobros = new Map<string, CobroTransferencia>();

  function agregar(fuente: CobroTransferencia['fuente'], doc: Documento) {
    const { id, datos } = doc;
    if (datos.negocioId !== tenant || datos.metodoPago !== 'transferencia') return;
    const venta = fuente === 'ventas';
    if (venta ? datos.estado === 'anulada' : datos.tipo !== 'abono') return;
    const fechaFuente = datos.fecha;
    if (!(fechaFuente instanceof Timestamp)) {
      throw new Error(`Revisa la fecha de ${fuente}/${id} antes de conciliar.`);
    }
    const fecha = fechaFuente.toDate();
    if (fecha < desde || fecha >= hasta) return;
    const monto = venta ? saldoVenta(doc) : datos.monto;
    if (venta && monto === 0) return;
    if (!esImporte(monto) || monto === 0) {
      throw new Error(`Revisa el importe del abono ${id} antes de conciliar.`);
    }

    // En cotizaciones se copia la foto del anticipo, que no acredita el saldo.
    const foto = !datos.anticipoAplicado && !datos.cotizacionId && texto(datos.fotoTransferenciaPath);
    const referencia = texto(datos.referenciaTransferencia);
    const detalle = [
      texto(datos.consecutivoFiscal) || texto(datos.codigoComprobante) || texto(datos.cotizacionCodigo),
      texto(datos.mesaNombre),
      datos.esPagoParcial ? 'Abono parcial' : '',
      texto(datos.clienteNombre),
    ].filter(Boolean).join(' · ');

    cobros.set(`${fuente}/${id}`, {
      negocioId: tenant,
      fuente,
      fuenteId: id,
      canal: venta ? canalVenta(datos) : 'cartera',
      monto,
      fecha,
      fechaFuente,
      turno: turno(fechaFuente),
      detalle: detalle || `${venta ? 'Venta' : 'Abono'} ${id}`,
      ...(referencia && { referencia }),
      ...(foto && foto.startsWith(`transferencias/${tenant}/`) && { fotoTransferenciaPath: foto }),
    });
  }
  ventas.forEach(doc => agregar('ventas', doc));
  cartera.forEach(doc => agregar('movimientos_cartera', doc));
  return [...cobros.values()].sort((a, b) => compararFechas(b.fechaFuente, a.fechaFuente));
}
