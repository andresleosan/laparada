import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import { leerFuentesTransferencias } from '../fuentesTransferencias';

const { leer } = vi.hoisted(() => ({ leer: vi.fn() }));
vi.mock('@/services/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', async importOriginal => ({
  ...await importOriginal<typeof import('firebase/firestore')>(),
  collection: (_db: unknown, nombre: string) => nombre,
  query: (...partes: unknown[]) => partes,
  where: (...partes: unknown[]) => partes,
  orderBy: (...partes: unknown[]) => partes,
  getDocsFromServer: leer,
}));

const desde = new Date('2026-12-24T13:00:00Z');
const hasta = new Date('2026-12-24T18:00:00Z');

describe('leerFuentesTransferencias', () => {
  beforeEach(() => {
    leer.mockReset().mockResolvedValue({ docs: [] });
  });

  it('consulta al servidor con el negocio y los límites de tiempo, incluyendo cortes previos del día', async () => {
    const fecha = Timestamp.fromDate(desde);
    leer.mockResolvedValueOnce({ docs: [{
      id: 'v1', data: () => ({ negocioId: 'n', fecha, metodoPago: 'transferencia', total: 6400 }),
    }] });
    const cobros = await leerFuentesTransferencias('n', desde, hasta);
    expect(cobros[0]).toMatchObject({ fuenteId: 'v1', monto: 6400 });
    const negocio = ['negocioId', '==', 'n'];
    const fin = ['fecha', '<', Timestamp.fromDate(hasta)];
    const inicio = ['fecha', '>=', fecha];
    expect(leer.mock.calls).toEqual([
      [['ventas', negocio, ['metodoPago', '==', 'transferencia'], inicio, fin, ['fecha', 'asc']]],
      [['movimientos_cartera', negocio, inicio, fin, ['fecha', 'desc']]],
      [['cortes_x', negocio, ['fecha', '>=', Timestamp.fromDate(new Date('2026-12-24T05:00:00Z'))], fin, ['fecha', 'desc']]],
    ]);
  });

  it('no consulta sin negocio o con rango inválido', async () => {
    await expect(leerFuentesTransferencias(' ', desde, hasta)).rejects.toThrow();
    await expect(leerFuentesTransferencias('n', hasta, desde)).rejects.toThrow();
    await expect(leerFuentesTransferencias('n', new Date(NaN), hasta)).rejects.toThrow();
    expect(leer).not.toHaveBeenCalled();
  });

  it('no devuelve una conciliación parcial cuando falla una consulta', async () => {
    leer.mockRejectedValueOnce(new Error('Sin conexión'));
    await expect(leerFuentesTransferencias('n', desde, hasta)).rejects.toThrow('Sin conexión');
  });
});
