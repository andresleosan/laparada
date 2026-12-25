import { describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import { normalizarCobrosTransferencia } from '../fuentesTransferencias';

const desde = new Date('2026-12-24T05:00:00Z');
const hasta = new Date('2026-12-26T05:00:00Z');
const tenant = 'laparada';
const imagen = 'transferencias/laparada/recibo.png';
const fecha = Timestamp.fromDate(desde);
const base = { negocioId: tenant, fecha, metodoPago: 'transferencia' };
const venta = (id: string, datos: Record<string, unknown> = {}) =>
  ({ id, datos: { ...base, total: 19000, ...datos } });
const abono = { id: 'v', datos: {
  ...base, tipo: 'abono', monto: 6000, codigoComprobante: 'ABN-42', referenciaTransferencia: ' 012345 ',
} };

describe('Fuentes de conciliación bancaria', () => {
  it('distingue ventas, abonos parciales de la misma mesa y cartera sin duplicar el mismo documento', () => {
    const pos = venta('v', { fotoTransferenciaPath: imagen, consecutivoFiscal: 'POS-3' });
    const ventas = [
      pos, pos, venta('d', { domicilioId: 'd1' }), venta('m', { cuentaMesaId: 'm1', esPagoParcial: true }),
      venta('saldo', { cuentaMesaId: 'm1', mesaNombre: 'Mesa 4' }),
    ];
    const cobros = normalizarCobrosTransferencia(tenant, desde, hasta, ventas, [abono, abono], []);
    expect(cobros).toHaveLength(5);
    expect(cobros[0]).toMatchObject({ canal: 'pos', detalle: 'POS-3', fotoTransferenciaPath: imagen });
    expect(cobros[1]).toMatchObject({ canal: 'domicilio' });
    expect(cobros[2]).toMatchObject({ canal: 'mesa', detalle: 'Abono parcial' });
    expect(cobros[3]).toMatchObject({ canal: 'mesa', detalle: 'Mesa 4' });
    expect(cobros[4]).toMatchObject({
      canal: 'cartera', fuente: 'movimientos_cartera', monto: 6000, referencia: '012345', detalle: 'ABN-42',
    });
  });

  it('incluye solo transferencias activas del negocio y el intervalo [desde, hasta)', () => {
    const ventas = [
      venta('fechaAnterior', { fecha: Timestamp.fromMillis(+desde - 1) }),
      venta('fin', { fecha: Timestamp.fromDate(hasta) }),
      venta('cancelada', { estado: 'anulada' }),
      venta('efectivo', { metodoPago: 'efectivo' }),
      venta('otro', { negocioId: 'otra' }),
      venta('vigente', { fotoTransferenciaPath: 'transferencias/otro/archivo.png', fotoTransferenciaUrl: 'https://ejemplo.com' }),
    ];
    const cartera = [{ ...abono, datos: { ...abono.datos, tipo: 'consumo_credito' } }];
    const cobros = normalizarCobrosTransferencia(tenant, desde, hasta, ventas, cartera, []);
    expect(cobros.map(c => c.fuenteId)).toEqual(['vigente']);
    expect(cobros[0]).not.toHaveProperty('fotoTransferenciaPath');
    expect(cobros[0]).not.toHaveProperty('fotoTransferenciaUrl');
  });

  it('separa el saldo de un anticipo, el excedente de un bono y los extras de una tiquetera', () => {
    const ventas = [
      venta('evento', { anticipoAplicado: 12000, fotoTransferenciaPath: imagen }),
      venta('bono', { montoBonoRedimido: 5000, montoExcedentePagado: 14000 }),
      venta('cubierta', { montoBonoRedimido: 19000, montoExcedentePagado: 0 }),
      venta('plan', { tiqueteraId: 't', total: 4000 }),
    ];
    const cobros = normalizarCobrosTransferencia(tenant, desde, hasta, ventas, [], []);
    expect(cobros.map(c => c.monto)).toEqual([7000, 14000, 4000]);
    expect(cobros[0]).not.toHaveProperty('fotoTransferenciaPath');
  });

  it('asigna el tramo de caja por corte X del negocio y reinicia a medianoche colombiana', () => {
    const corte = new Timestamp(fecha.seconds + 300, 12000);
    const cortes = [
      { id: 'a', datos: { negocioId: tenant, fecha: corte } },
      { id: 'b', datos: { negocioId: 'otro', fecha } },
    ];
    const ventas = [
      venta('despues', { fecha: corte, numeroTurno: 'K-052' }),
      venta('antes', { fecha: new Timestamp(corte.seconds, 11000) }),
      venta('siguiente', { fecha: Timestamp.fromDate(new Date('2026-12-25T05:00:00Z')) }),
    ];
    const cobros = normalizarCobrosTransferencia(tenant, desde, hasta, ventas, [], cortes);
    expect(cobros.map(c => c.turno)).toEqual([
      '2026-12-25 · Turno 1', '2026-12-24 · Turno 2', '2026-12-24 · Turno 1',
    ]);
    expect(cobros[1].fechaFuente.isEqual(corte)).toBe(true);
  });

  it.each([
    { total: -1 }, { total: 1.5 }, { total: '124' }, { total: Number.MAX_SAFE_INTEGER + 1 },
    { anticipoAplicado: 20000 }, { montoBonoRedimido: -500 }, { montoExcedentePagado: 500 },
  ])('rechaza montos incoherentes sin presentar una suma parcial %j', datos => {
    expect(() => normalizarCobrosTransferencia(tenant, desde, hasta, [venta('v', datos)], [abono], []))
      .toThrow('Revisa los importes');
  });

  it('rechaza un abono sin monto válido', () => {
    const invalido = { ...abono, datos: { ...abono.datos, monto: 0 } };
    expect(() => normalizarCobrosTransferencia(tenant, desde, hasta, [], [invalido], []))
      .toThrow('Revisa el importe');
  });
});
