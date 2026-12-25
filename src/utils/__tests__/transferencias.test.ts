import { describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import type { CobroTransferencia } from '../fuentesTransferencias';
import {
  conciliar, csvTransferencias, normalizarReferencia, rangoColombia, resumenFilas, validarDestino,
  type Cuenta, type Revision,
} from '../transferencias';

const fecha = Timestamp.fromMillis(Date.parse('2026-12-10T06:00:00Z'));
const cobro: CobroTransferencia = {
  negocioId: 't', fuente: 'ventas', fuenteId: 'a', fecha: fecha.toDate(),
  fechaFuente: fecha, monto: 23000, canal: 'pos', turno: 'Turno 1', detalle: 'Venta',
};
const cuenta: Cuenta = {
  id: 'Nequi_3100123456', negocioId: 't', entidad: 'Nequi', destino: '3100123456', alias: 'Local', activa: true,
};
const revision: Revision = {
  negocioId: 't', fuente: 'ventas', fuenteId: 'a', fecha, esperado: 23000,
  cuentaId: cuenta.id, referencia: 'AB123', recibido: 23000, nota: '',
  version: 1, uid: 'admin', revisadoEn: fecha,
};
const cruzar = (cobros: CobroTransferencia[], cambios: Partial<Revision> = {}) =>
  conciliar(cobros, new Map([['ventas_a', { ...revision, ...cambios }]]), [cuenta]);

describe('Conciliación manual de abonos', () => {
  it('respeta medianoche colombiana, fin inclusivo y límite de consulta', () => {
    const { desde, hasta } = rangoColombia('2026-12-01', '2026-12-31');
    expect(desde.toISOString()).toBe('2026-12-01T05:00:00.000Z');
    expect(hasta.toISOString()).toBe('2027-01-01T05:00:00.000Z');
    expect(() => rangoColombia('2026-12-02', '2026-12-01')).toThrow();
    expect(() => rangoColombia('2026-12-01', '2027-01-01')).toThrow();
  });

  it('valida los cuatro destinos y normaliza referencias equivalentes', () => {
    expect(validarDestino('Bre-B', 'MiLlave@Banco.co')).toBe('millave@banco.co');
    expect(validarDestino('Nequi', '3100000000')).toBe('3100000000');
    expect(validarDestino('Bancolombia', '000000123')).toBe('000000123');
    expect(() => validarDestino('Daviplata', '555')).toThrow();
    expect(() => validarDestino('Bre-B', '../otra')).toThrow();
    expect(normalizarReferencia(' aB-1 23 ')).toBe('AB123');
  });

  it('mantiene pendientes separados del dinero realmente recibido', () => {
    const filas = cruzar([cobro, { ...cobro, fuenteId: 'b' }]);
    expect(filas.map(f => f.estado)).toEqual(['Acreditada', 'Pendiente']);
    expect(resumenFilas(filas)).toEqual({ esperado: 46000, recibido: 23000, pendientes: 1, discrepancias: 0 });
  });

  it.each([[0, 'Faltante'], [22000, 'Faltante'], [25000, 'Sobrante']] as const)('señala un abono de %s', (recibido, motivo) => {
    expect(cruzar([cobro], { recibido })[0]).toMatchObject({
      estado: 'Discrepancia', motivo, diferencia: recibido - 23000,
    });
  });

  it('compara la referencia declarada y mantiene visible una venta anulada tras su revisión', () => {
    expect(cruzar([{ ...cobro, referencia: 'AB-123' }])[0].estado).toBe('Acreditada');
    expect(cruzar([{ ...cobro, referencia: 'OTRA' }])[0].motivo).toBe('Referencia distinta');
    expect(cruzar([{ ...cobro, monto: 500 }])[0].motivo).toBe('Cobro modificado');
    expect(cruzar([])[0]).toMatchObject({ estado: 'Discrepancia', diferencia: 23000 });
  });

  it('exporta importes con signo y neutraliza fórmulas sin revelar la cuenta completa', () => {
    const csv = csvTransferencias(cruzar([cobro], { recibido: 22000, nota: ' =SUM(1;2)\n"abc"' }));
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(';23000;22000;-1000;');
    expect(csv).toContain('"' + "' =SUM(1;2)" + ' ""abc"""');
    expect(csv).not.toContain(cuenta.destino);
    expect(csv.split('\r\n')).toHaveLength(2);
  });
});
