// src/hooks/useOfflineSync.ts
import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  CanalEmpaque,
  MetodoPago,
  SyncResult,
  TipoEntrega,
  ItemVenta,
  VentaPendienteOffline,
} from '@/types';
import {
  contarVentasPendientes,
  guardarVentaOffline,
  enviarVentaPendiente,
  solicitarAnulacionOffline,
  obtenerVentasPendientes,
  sincronizarVentasPendientes,
  eliminarVentaPendiente,
} from '@/services/offlineSyncService';
import { anularVentaPorVoz } from '@/services/ventasService';

export interface GuardarVentaParams {
  items: ItemVenta[];
  total: number;
  subtotal?: number;
  descuento?: number;
  descuentoMotivo?: string;
  propina?: number;
  metodoPago: MetodoPago;
  tipoEntrega?: TipoEntrega;
  tipoServicio?: CanalEmpaque;
  costoEmpaque?: number;
  direccion?: string;
  barrio?: string;
  clienteTelefono?: string;
  clienteNombre?: string;
  fotoTransferenciaPath?: string;
  baseGravable?: number;
  valorImpuesto?: number;
  tarifaImpuesto?: number;
  tipoImpuesto?: 'inc' | 'iva' | 'ninguno';
  resolucionDian?: string;
}

export type GuardarVentaResultado =
  | { guardadoEn: 'nube'; ventaId: string }
  | { guardadoEn: 'offline'; ventaOffline: VentaPendienteOffline };

// Persistir primero permite recuperar el mismo cobro si se cierra la pestaña durante el commit.
export async function guardarCobro(negocioId: string, params: GuardarVentaParams): Promise<GuardarVentaResultado> {
  const ventaOffline = await guardarVentaOffline(negocioId, { ...params, tipoEntrega: params.tipoEntrega || 'mostrador' });
  if (!navigator.onLine) return { guardadoEn: 'offline', ventaOffline };

  let ventaId: string;
  try {
    ventaId = await enviarVentaPendiente(ventaOffline);
  } catch (error) {
    const codigo = (error as { code?: string })?.code;
    const transitorio = ['unavailable', 'deadline-exceeded', 'aborted', 'cancelled', 'internal', 'unknown', 'resource-exhausted'];
    if (!navigator.onLine || (codigo && transitorio.includes(codigo)) ||
        (error instanceof Error && /network|offline|timeout|failed to fetch/i.test(error.message))) {
      return { guardadoEn: 'offline', ventaOffline };
    }
    // Un rechazo de validación o permisos no equivale a un cobro exitoso.
    await eliminarVentaPendiente(ventaOffline.id, negocioId);
    throw error;
  }
  try {
    await eliminarVentaPendiente(ventaOffline.id, negocioId);
  } catch {
    // El servidor confirmó el cobro. La siguiente sincronización reconciliará el mismo ID.
    console.warn('Venta confirmada con limpieza local pendiente.');
  }
  return { guardadoEn: 'nube', ventaId };
}

export function useOfflineSync(negocioId: string) {
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  });
  const [ventasPendientes, setVentasPendientes] = useState<VentaPendienteOffline[]>([]);
  const [sincronizando, setSincronizando] = useState<boolean>(false);
  const [ultimoResultado, setUltimoResultado] = useState<SyncResult | null>(null);

  const syncLockRef = useRef<boolean>(false);

  // Recarga la lista de ventas pendientes desde IndexedDB
  const refrescarPendientes = useCallback(async () => {
    if (!negocioId) return;
    try {
      const pendientes = await obtenerVentasPendientes(negocioId);
      setVentasPendientes(pendientes);
    } catch (error) {
      console.warn('No se pudieron leer ventas pendientes de IndexedDB:', error);
    }
  }, [negocioId]);

  // Sincronización manual o automática de ventas pendientes
  const sincronizarAhora = useCallback(async (): Promise<SyncResult> => {
    if (!negocioId || syncLockRef.current) {
      return { exitosas: 0, fallidas: 0, errores: [] };
    }

    syncLockRef.current = true;
    setSincronizando(true);

    try {
      const res = await sincronizarVentasPendientes(negocioId);
      setUltimoResultado(res);
      await refrescarPendientes();
      return res;
    } catch (error) {
      console.error('Error durante la sincronización offline:', error);
      const resFallback: SyncResult = {
        exitosas: 0,
        fallidas: 1,
        errores: [{ id: 'general', error: error instanceof Error ? error.message : 'Error de sincronización' }],
      };
      setUltimoResultado(resFallback);
      return resFallback;
    } finally {
      syncLockRef.current = false;
      setSincronizando(false);
    }
  }, [negocioId, refrescarPendientes]);

  // Descartar una venta pendiente de la cola
  const descartarVentaPendiente = useCallback(
    async (id: string) => {
      if (!negocioId) return;
      try {
        await eliminarVentaPendiente(id, negocioId);
        await refrescarPendientes();
      } catch (error) {
        console.error('Error descartando venta pendiente:', error);
        throw error;
      }
    },
    [negocioId, refrescarPendientes]
  );

  const guardarVentaConFallback = useCallback(
    async (params: GuardarVentaParams): Promise<GuardarVentaResultado> => {
      const resultado = await guardarCobro(negocioId, params);
      await refrescarPendientes();
      return resultado;
    },
    [negocioId, refrescarPendientes]
  );

  const anularCobroPorVoz = useCallback(
    async (id: string, nombre?: string): Promise<boolean> => {
      const esLocal = !id.startsWith('pos_');
      if (esLocal && await solicitarAnulacionOffline(id, negocioId, nombre || 'Administrador')) {
        await refrescarPendientes();
        if (navigator.onLine) {
          await sincronizarAhora();
          return (await obtenerVentasPendientes(negocioId)).some(v => v.id === id);
        }
        return true;
      }
      // Si ya salió de la cola, usar el mismo ID determinista de Firestore.
      await anularVentaPorVoz(esLocal ? 'pos_' + negocioId + '_' + id : id, negocioId, nombre);
      return false;
    },
    [negocioId, refrescarPendientes, sincronizarAhora]
  );

  // Listener de eventos online/offline del navegador
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      // Al volver la conexión, intentar sincronizar si hay pendientes
      contarVentasPendientes(negocioId)
        .then((total) => {
          if (total > 0) {
            void sincronizarAhora();
          } else {
            setVentasPendientes([]);
          }
        })
        .catch(() => {});
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Una recarga online no genera por sí sola un evento de reconexión.
    if (negocioId && navigator.onLine) handleOnline();
    else void refrescarPendientes();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [negocioId, refrescarPendientes, sincronizarAhora]);

  return {
    isOnline,
    ventasPendientes,
    cantidadPendientes: ventasPendientes.length,
    sincronizando,
    ultimoResultado,
    sincronizarAhora,
    guardarVentaConFallback,
    descartarVentaPendiente,
    anularCobroPorVoz,
    refrescarPendientes,
  };
}
