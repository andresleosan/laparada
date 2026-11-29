import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNegocio } from '@/context/NegocioContext';
import { getCombos, getProductos } from '@/services/productosService';
import { getProveedores } from '@/services/proveedoresService';
import { getVentasUltimosDias } from '@/services/ventasService';
import { createScopedRequestGuard } from '@/utils/scopedRequestGuard';
import {
  calcularPronosticoDemanda,
  construirUrlWhatsAppPronostico,
  descargarCsvPronosticoDemanda,
  MARGEN_SEGURIDAD_DEFAULT_PCT,
  VENTANA_HISTORICA_DEFAULT_DIAS,
} from '@/utils/pronosticoDemandaUtils';
import type {
  Combo,
  ComparativaInsumoProveedores,
  HorizontePronosticoDias,
  Insumo,
  MovimientoKardex,
  Producto,
  Proveedor,
  ResultadoPronosticoDemanda,
  Venta,
} from '@/types';

export interface UsePronosticoDemandaOptions {
  insumos?: Insumo[];
  productos?: Producto[];
  combos?: Combo[];
  proveedores?: Proveedor[];
  comparativasPrecios?: Record<string, ComparativaInsumoProveedores>;
  movimientosKardex?: MovimientoKardex[];
  ventasExternas?: Venta[];
  enabled?: boolean;
  ventanaHistoricaDias?: number;
}

export interface UsePronosticoDemandaResult {
  pronostico: ResultadoPronosticoDemanda;
  proveedoresDisponibles: Proveedor[];
  horizonteDias: HorizontePronosticoDias;
  setHorizonteDias: (dias: HorizontePronosticoDias) => void;
  margenSeguridadPct: number;
  setMargenSeguridadPct: (pct: number) => void;
  incluirEmpaques: boolean;
  setIncluirEmpaques: (incluir: boolean) => void;
  diaSeleccionadoIndex: number;
  setDiaSeleccionadoIndex: (idx: number) => void;
  urlWhatsApp: string;
  exportarCsv: (nombreNegocioCustom?: string) => void;
  refresh: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function usePronosticoDemanda(
  options: UsePronosticoDemandaOptions = {}
): UsePronosticoDemandaResult {
  const {
    insumos = [],
    productos: productosProp,
    combos: combosProp,
    proveedores: proveedoresProp,
    comparativasPrecios = {},
    movimientosKardex = [],
    ventasExternas,
    enabled = true,
    ventanaHistoricaDias = VENTANA_HISTORICA_DEFAULT_DIAS,
  } = options;

  let tenantId = 'laparada';
  let nombreNegocio = 'La Parada';
  try {
    const ctx = useNegocio() as {
      negocioActual?: { id?: string; nombre?: string };
      negocio?: { id?: string; nombre?: string };
      negocioId?: string;
    };
    tenantId = ctx?.negocioActual?.id || ctx?.negocio?.id || ctx?.negocioId || 'laparada';
    nombreNegocio = ctx?.negocioActual?.nombre || ctx?.negocio?.nombre || 'La Parada';
  } catch {
    // Fallback seguro en pruebas unitarias sin NegocioProvider
  }

  const [ventasCargadas, setVentasCargadas] = useState<Venta[]>([]);
  const [productosCargados, setProductosCargados] = useState<Producto[]>([]);
  const [combosCargados, setCombosCargados] = useState<Combo[]>([]);
  const [proveedoresCargados, setProveedoresCargados] = useState<Proveedor[]>([]);

  const [horizonteDias, setHorizonteDias] = useState<HorizontePronosticoDias>(7);
  const [margenSeguridadPct, setMargenSeguridadPct] = useState<number>(
    MARGEN_SEGURIDAD_DEFAULT_PCT
  );
  const [incluirEmpaques, setIncluirEmpaques] = useState<boolean>(true);
  const [diaSeleccionadoIndex, setDiaSeleccionadoIndex] = useState<number>(0);

  const [loading, setLoading] = useState<boolean>(Boolean(enabled && !ventasExternas));
  const [error, setError] = useState<string | null>(null);
  const requestGuardRef = useRef(createScopedRequestGuard());

  const cargarDatos = useCallback(async () => {
    if (!enabled || !tenantId) {
      setLoading(false);
      return;
    }

    const token = requestGuardRef.current.begin(tenantId);
    setLoading(true);
    setError(null);

    try {
      const [ventasData, prodsData, combosData, provsData] = await Promise.all([
        ventasExternas !== undefined
          ? Promise.resolve(ventasExternas)
          : getVentasUltimosDias(tenantId, ventanaHistoricaDias),
        productosProp !== undefined
          ? Promise.resolve(productosProp)
          : getProductos(tenantId),
        combosProp !== undefined ? Promise.resolve(combosProp) : getCombos(tenantId),
        proveedoresProp !== undefined
          ? Promise.resolve(proveedoresProp)
          : getProveedores(tenantId),
      ]);

      if (!requestGuardRef.current.isCurrent(token, tenantId)) return;
      if (ventasExternas === undefined) setVentasCargadas(ventasData);
      if (productosProp === undefined) setProductosCargados(prodsData);
      if (combosProp === undefined) setCombosCargados(combosData);
      if (proveedoresProp === undefined) setProveedoresCargados(provsData);
      setError(null);
    } catch (err) {
      if (!requestGuardRef.current.isCurrent(token, tenantId)) return;
      const msg = err instanceof Error ? err.message : 'Error cargando historial para pronóstico';
      setError(msg);
    } finally {
      if (requestGuardRef.current.isCurrent(token, tenantId)) {
        setLoading(false);
      }
    }
  }, [
    enabled,
    tenantId,
    ventanaHistoricaDias,
    ventasExternas,
    productosProp,
    combosProp,
    proveedoresProp,
  ]);

  useEffect(() => {
    void cargarDatos();
    return () => {
      requestGuardRef.current.invalidate();
    };
  }, [cargarDatos]);

  const ventasActivas = ventasExternas ?? ventasCargadas;
  const productosActivos = productosProp ?? productosCargados;
  const combosActivos = combosProp ?? combosCargados;
  const proveedoresActivos = proveedoresProp ?? proveedoresCargados;

  const pronostico = useMemo<ResultadoPronosticoDemanda>(
    () =>
      calcularPronosticoDemanda({
        ventas: ventasActivas,
        productos: productosActivos,
        combos: combosActivos,
        insumos,
        proveedores: proveedoresActivos,
        comparativasPrecios,
        movimientosKardex,
        horizonteDias,
        margenSeguridadPct,
        incluirEmpaques,
        ventanaHistoricaDias,
      }),
    [
      ventasActivas,
      productosActivos,
      combosActivos,
      insumos,
      proveedoresActivos,
      comparativasPrecios,
      movimientosKardex,
      horizonteDias,
      margenSeguridadPct,
      incluirEmpaques,
      ventanaHistoricaDias,
    ]
  );

  const urlWhatsApp = useMemo(
    () => construirUrlWhatsAppPronostico(pronostico, nombreNegocio),
    [pronostico, nombreNegocio]
  );

  const exportarCsv = useCallback(
    (nombreNegocioCustom?: string) => {
      descargarCsvPronosticoDemanda(pronostico, nombreNegocioCustom || nombreNegocio);
    },
    [pronostico, nombreNegocio]
  );

  return {
    pronostico,
    proveedoresDisponibles: proveedoresActivos,
    horizonteDias,
    setHorizonteDias,
    margenSeguridadPct,
    setMargenSeguridadPct,
    incluirEmpaques,
    setIncluirEmpaques,
    diaSeleccionadoIndex,
    setDiaSeleccionadoIndex,
    urlWhatsApp,
    exportarCsv,
    refresh: cargarDatos,
    loading,
    error,
  };
}
