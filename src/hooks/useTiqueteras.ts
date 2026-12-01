import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CambiarEstadoTiqueteraInput,
  Combo,
  EmitirTiqueteraInput,
  MovimientoTiquetera,
  Producto,
  RedimirTiqueteraInput,
  RenovarTiqueteraInput,
  TiqueteraDigital,
} from '@/types';
import {
  cambiarEstadoTiquetera,
  emitirTiqueteraDigital,
  redimirCreditoTiqueteraDirecto,
  redimirDomicilioExistenteConTiquetera,
  registrarRecordatorioWhatsAppTiquetera,
  registrarVentaConTiqueteraAtomica,
  renovarTiqueteraDigital,
  suscribirMovimientosTiqueteras,
  suscribirTiqueteras,
  type RegistrarVentaConTiqueteraParams,
} from '@/services/tiqueterasService';
import {
  calcularMetricasTiqueteras,
  construirFilasTiqueteras,
  construirListaDiariaCocina,
  evaluarEstadoTiquetera,
  normalizarCodigoTiquetera,
} from '@/utils/tiqueterasUtils';
import { normalizarTelefono } from '@/utils/clienteUtils';

export function useTiqueteras(negocioId: string | undefined) {
  const [tiqueteras, setTiqueteras] = useState<TiqueteraDigital[]>([]);
  const [movimientos, setMovimientos] = useState<MovimientoTiquetera[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(negocioId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!negocioId) {
      setTiqueteras([]);
      setMovimientos([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    let tiqueterasCargadas = false;
    let movimientosCargados = false;
    const finalizarCarga = () => {
      if (tiqueterasCargadas && movimientosCargados) {
        setLoading(false);
      }
    };

    const unsubTiq = suscribirTiqueteras(
      negocioId,
      (lista) => {
        setTiqueteras(lista);
        tiqueterasCargadas = true;
        finalizarCarga();
      },
      (err) => {
        setError(err.message || 'No se pudieron cargar las tiqueteras digitales');
        tiqueterasCargadas = true;
        finalizarCarga();
      }
    );

    const unsubMovs = suscribirMovimientosTiqueteras(
      negocioId,
      (lista) => {
        setMovimientos(lista);
        movimientosCargados = true;
        finalizarCarga();
      },
      (err) => {
        setError(err.message || 'No se pudo cargar el libro de movimientos de tiqueteras');
        movimientosCargados = true;
        finalizarCarga();
      }
    );

    return () => {
      unsubTiq();
      unsubMovs();
    };
  }, [negocioId]);

  const filas = useMemo(
    () => construirFilasTiqueteras(tiqueteras, movimientos),
    [tiqueteras, movimientos]
  );

  const metricas = useMemo(
    () => calcularMetricasTiqueteras(filas, movimientos),
    [filas, movimientos]
  );

  const listaDiariaCocina = useMemo(
    () => construirListaDiariaCocina(filas, movimientos),
    [filas, movimientos]
  );

  const tiqueterasActivas = useMemo(
    () =>
      tiqueteras.filter((t) => {
        const ev = evaluarEstadoTiquetera(t);
        return ev.puedeRedimir && t.creditosDisponibles > 0;
      }),
    [tiqueteras]
  );

  const tiqueteraPorCodigo = useMemo(() => {
    const map = new Map<string, TiqueteraDigital>();
    for (const t of tiqueteras) {
      map.set(normalizarCodigoTiquetera(t.codigo), t);
    }
    return map;
  }, [tiqueteras]);

  const buscarTiqueterasDeCliente = useCallback(
    (clienteId?: string, telefono?: string): TiqueteraDigital[] => {
      const telNorm = telefono ? normalizarTelefono(telefono) : '';
      return tiqueteras.filter((t) => {
        if (clienteId && t.clienteId === clienteId) return true;
        if (telNorm && t.titularTelefono && normalizarTelefono(t.titularTelefono) === telNorm) {
          return true;
        }
        return false;
      });
    },
    [tiqueteras]
  );

  const emitirTiquetera = useCallback(
    async (input: EmitirTiqueteraInput) => {
      if (!negocioId) throw new Error('Negocio no disponible');
      return emitirTiqueteraDigital(negocioId, input);
    },
    [negocioId]
  );

  const renovarTiquetera = useCallback(
    async (input: RenovarTiqueteraInput) => {
      if (!negocioId) throw new Error('Negocio no disponible');
      return renovarTiqueteraDigital(negocioId, input);
    },
    [negocioId]
  );

  const redimirCreditoDirecto = useCallback(
    async (input: RedimirTiqueteraInput) => {
      if (!negocioId) throw new Error('Negocio no disponible');
      return redimirCreditoTiqueteraDirecto(negocioId, input);
    },
    [negocioId]
  );

  const registrarVentaConTiquetera = useCallback(
    async (
      params: RegistrarVentaConTiqueteraParams,
      catalogo?: { productos?: Producto[]; combos?: Combo[] }
    ) => {
      if (!negocioId) throw new Error('Negocio no disponible');
      return registrarVentaConTiqueteraAtomica(negocioId, params, catalogo);
    },
    [negocioId]
  );

  const redimirDomicilioConTiquetera = useCallback(
    async (
      params: {
        domicilioId: string;
        tiqueteraId: string;
        creditosARedimir?: number;
        excedenteCOP?: number;
        metodoPagoExcedente?: 'efectivo' | 'transferencia';
        responsableNombre?: string;
      },
      catalogo?: { productos?: Producto[]; combos?: Combo[] }
    ) => {
      if (!negocioId) throw new Error('Negocio no disponible');
      return redimirDomicilioExistenteConTiquetera(negocioId, params, catalogo);
    },
    [negocioId]
  );

  const cambiarEstado = useCallback(
    async (input: CambiarEstadoTiqueteraInput) => {
      if (!negocioId) throw new Error('Negocio no disponible');
      return cambiarEstadoTiquetera(negocioId, input);
    },
    [negocioId]
  );

  const marcarRecordatorioWhatsApp = useCallback(
    async (tiqueteraId: string) => {
      if (!negocioId) throw new Error('Negocio no disponible');
      return registrarRecordatorioWhatsAppTiquetera(negocioId, tiqueteraId);
    },
    [negocioId]
  );

  return {
    tiqueteras,
    movimientos,
    filas,
    metricas,
    listaDiariaCocina,
    tiqueterasActivas,
    tiqueteraPorCodigo,
    buscarTiqueterasDeCliente,
    loading,
    error,
    emitirTiquetera,
    renovarTiquetera,
    redimirCreditoDirecto,
    registrarVentaConTiquetera,
    redimirDomicilioConTiquetera,
    cambiarEstado,
    marcarRecordatorioWhatsApp,
  };
}
