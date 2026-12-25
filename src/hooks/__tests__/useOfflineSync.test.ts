import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import * as offline from '@/services/offlineSyncService';
import { guardarCobro, type GuardarVentaParams } from '../useOfflineSync';
import type { VentaPendienteOffline } from '@/types';

describe('guardarCobro en useOfflineSync', () => {
  const parametros: GuardarVentaParams = {
    items: [{
      tipo: 'producto', referenciaId: 'p1', nombre: 'Panceroti de Pollo',
      cantidad: 1, precioUnitario: 8000, subtotal: 8000,
    }],
    total: 8000,
    metodoPago: 'efectivo',
  };
  const venta: VentaPendienteOffline = {
    ...parametros, tipoEntrega: 'mostrador', id: 'off-1', negocioId: 'laparada',
    fechaCreacion: '2026-11-03T11:00:00.000Z', estadoSync: 'pendiente', intentos: 0,
  };

  beforeEach(() => {
    vi.stubGlobal('navigator', { onLine: true });
    vi.spyOn(offline, 'guardarVentaOffline').mockResolvedValue(venta);
    vi.spyOn(offline, 'enviarVentaPendiente').mockResolvedValue('pos_laparada_off-1');
    vi.spyOn(offline, 'eliminarVentaPendiente').mockResolvedValue();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('persiste el cobro antes del envío y solo lo retira después de confirmarlo', async () => {
    expect(await guardarCobro('laparada', parametros)).toEqual({ guardadoEn: 'nube', ventaId: 'pos_laparada_off-1' });
    expect(offline.guardarVentaOffline).toHaveBeenCalledBefore(vi.mocked(offline.enviarVentaPendiente));
    expect(offline.enviarVentaPendiente).toHaveBeenCalledWith(venta);
    expect(offline.enviarVentaPendiente).toHaveBeenCalledBefore(vi.mocked(offline.eliminarVentaPendiente));
    expect(offline.eliminarVentaPendiente).toHaveBeenCalledWith(venta.id, venta.negocioId);
  });

  it('una respuesta incierta conserva el mismo ID local sin volver a encolar', async () => {
    vi.mocked(offline.enviarVentaPendiente).mockRejectedValueOnce({ code: 'deadline-exceeded' });
    expect(await guardarCobro('laparada', parametros)).toEqual({ guardadoEn: 'offline', ventaOffline: venta });
    expect(offline.guardarVentaOffline).toHaveBeenCalledTimes(1);
    expect(offline.eliminarVentaPendiente).not.toHaveBeenCalled();
  });

  it('guarda directamente en IndexedDB cuando el dispositivo no tiene red', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(await guardarCobro('laparada', parametros)).toEqual({ guardadoEn: 'offline', ventaOffline: venta });
    expect(offline.enviarVentaPendiente).not.toHaveBeenCalled();
    expect(offline.eliminarVentaPendiente).not.toHaveBeenCalled();
  });

  it('no informa un cobro exitoso si el servidor lo rechazó por falta de stock', async () => {
    vi.mocked(offline.enviarVentaPendiente).mockRejectedValueOnce(new Error('Stock insuficiente'));
    await expect(guardarCobro('laparada', parametros)).rejects.toThrow('Stock insuficiente');
    expect(offline.eliminarVentaPendiente).toHaveBeenCalledWith(venta.id, venta.negocioId);
  });

  it('un error de limpieza local tras el commit no vuelve a cobrar', async () => {
    vi.mocked(offline.eliminarVentaPendiente).mockRejectedValueOnce(new Error('IndexedDB'));
    expect(await guardarCobro('laparada', parametros)).toMatchObject({ guardadoEn: 'nube' });
    expect(offline.enviarVentaPendiente).toHaveBeenCalledTimes(1);
    expect(offline.guardarVentaOffline).toHaveBeenCalledTimes(1);
  });
});
