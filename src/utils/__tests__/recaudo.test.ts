import { describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import type { MovimientoCartera, Venta } from '@/types';
import { recaudoVenta } from '../recaudo';
import { normalizarCobrosTransferencia } from '../fuentesTransferencias';
import { generarComprobanteZ, getConfiguracionFiscalDefault } from '../facturacionUtils';
import { buildAdminReportSummary } from '../adminReports';
import {
  calcularConciliacionVentasVsCaja, generarAsientosContablesVentas,
  generarLibroFiscalDiario, getMapeoPucDefault, getRangoFechaContable,
} from '../contabilidadUtils';

const negocioId = 'laparada';
const fecha = Timestamp.fromDate(new Date('2026-03-15T12:00:00-05:00'));
const periodo = getRangoFechaContable('mes_actual', fecha.toDate());
const venta = (id: string, campos: Partial<Venta>): Venta => ({
  id, negocioId, fecha, origen: 'pos', tipoEntrega: 'mostrador', items: [],
  metodoPago: 'transferencia', total: 50000, ...campos,
});
const abono = (id: string, monto: number, metodoPago: 'efectivo' | 'transferencia'): MovimientoCartera => ({
  id, negocioId, fecha, monto, metodoPago, clienteId: 'cli', cuentaCorrienteId: 'cta',
  codigoComprobante: id, clienteNombre: 'Cliente', clienteTelefono: '', tipo: 'abono',
  saldoPrevio: monto, saldoResultante: 0,
});
const ventas = [
  venta('bono', { montoBonoRedimido: 30000, montoExcedentePagado: 20000 }),
  venta('pagada', { montoBonoRedimido: 50000, montoExcedentePagado: 0 }),
  venta('anticipo', { metodoPago: 'efectivo', anticipoAplicado: 15000 }),
  venta('anulada', { estado: 'anulada' }),
];
const abonos: MovimientoCartera[] = [
  abono('ab1', 7000, 'transferencia'), abono('ab2', 10000, 'efectivo'),
  { ...abono('consumo', 11000, 'efectivo'), tipo: 'consumo_credito' },
];

describe('Recaudo por medio de pago', () => {
  it('descuenta anticipos y bonos, conserva el excedente de tiqueteras y rechaza inconsistencias', () => {
    expect(recaudoVenta(ventas[0])).toBe(20000);
    expect(recaudoVenta(ventas[1])).toBe(0);
    expect(recaudoVenta(ventas[2])).toBe(35000);
    expect(recaudoVenta(venta('t', { tiqueteraId: 'plan', total: 900 }))).toBe(900);
    expect(() => recaudoVenta({ ...ventas[0], montoExcedentePagado: 50000 })).toThrow(/importes/);
    expect(() => recaudoVenta({ ...ventas[2], anticipoAplicado: 50001 })).toThrow(/importes/);
  });

  it('cuadra libro, caja, reporte y transferencias sin convertir los abonos en ventas', () => {
    const libro = generarLibroFiscalDiario(ventas, [], periodo, null, abonos);
    const caja = calcularConciliacionVentasVsCaja(ventas, [], [], periodo, abonos);
    const banco = normalizarCobrosTransferencia(negocioId, periodo.inicio, periodo.fin,
      ventas.map(v => ({ id: v.id, datos: { ...v } })),
      abonos.map(a => ({ id: a.id, datos: { ...a } })), []);
    const corte = generarComprobanteZ(ventas, getConfiguracionFiscalDefault(negocioId), '2026-03-15');
    expect(corte.totalCobrado).toBe(55000);
    expect(buildAdminReportSummary(ventas, [], abonos).ventasEfectivo).toBe(45000);
    expect(libro.acumuladoVentasNetas).toBe(150000);
    expect(libro.acumuladoEfectivo).toBe(45000);
    expect(libro.acumuladoTransferencia).toBe(27000);
    expect(caja.totalVentasSistema).toBe(150000);
    expect(caja.totalCobradoEfectivo).toBe(45000);
    expect(caja.totalCobradoTransferencia).toBe(27000);
    expect(banco.reduce((total, c) => total + c.monto, 0)).toBe(caja.totalCobradoTransferencia);
  });

  it('incluye días sin ventas y descarta movimientos fuera del período', () => {
    const movimientos = [...abonos, { ...abonos[0], fecha: new Date('2025-03-15T16:00Z') }];
    const caja = calcularConciliacionVentasVsCaja([], [], [], periodo, movimientos);
    expect(caja.totalVentasSistema).toBe(0);
    expect(caja.totalCobradoTransferencia).toBe(7000);
    expect(caja.porcentajeEfectivo + caja.porcentajeTransferencia).toBe(100);
    expect(generarLibroFiscalDiario([], [], periodo, null, movimientos).acumuladoEfectivo).toBe(10000);
  });

  it('mantiene partida doble y separa el recaudo del anticipo y de la cartera', () => {
    const puc = { ...getMapeoPucDefault(), cuentaAnticiposClientes: 'ANT' };
    const asientos = generarAsientosContablesVentas(ventas, puc, 'Local', abonos);
    const neto = (cuenta?: string) => asientos.filter(a => !cuenta || a.cuentaContable === cuenta)
      .reduce((sum, a) => sum + a.debito - a.credito, 0);
    expect(neto()).toBe(0);
    expect(neto(puc.cuentaCaja)).toBe(45000);
    expect(neto(puc.cuentaBancos)).toBe(27000);
    expect(neto(puc.cuentaAnticiposClientes)).toBe(95000);
    expect(neto(puc.cuentaCuentasPorCobrar)).toBe(-17000);
    expect(asientos.filter(a => a.cuentaContable === puc.cuentaBancos)).toHaveLength(2);
  });
});
