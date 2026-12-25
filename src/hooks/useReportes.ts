// src/hooks/useReportes.ts
import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import type {
  AnaliticaTandasConsolidada,
  AnaliticaTiemposServicio,
  CierreCaja,
  Combo,
  Domicilio,
  EstadoResultadosPL,
  Gasto,
  Insumo,
  MovimientoCartera,
  MovimientoKardex,
  Producto,
  RangoFechaReporte,
  ResultadoPronosticoDemanda,
  TandaVitrina,
  TipoPeriodoReporte,
  Venta,
} from '@/types';
import { getAbonosCartera } from '@/services/recaudoService';
import { recaudoVenta } from '@/utils/recaudo';
import { getUltimosCierres } from '@/services/cierreCajaService';
import { getTandasPorFecha } from '@/services/tandaVitrinaService';
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/services/firebase';
import { useNegocio } from '@/context/NegocioContext';
import { buildAdminReportSummary } from '@/utils/adminReports';
import {
  calcularEstadoResultados,
  descargarReportePLCSV,
  obtenerRangoFechaReporte,
} from '@/utils/analiticaFinancieraUtils';
import { calcularAnaliticaTandas, descargarHistorialTandasCsv } from '@/utils/tandaUtils';
import {
  calcularAnaliticaTiemposServicio,
  descargarCsvAnaliticaTiemposServicio,
} from '@/utils/tiemposServicioUtils';
import {
  calcularPronosticoDemanda,
  descargarCsvPronosticoDemanda,
} from '@/utils/pronosticoDemandaUtils';

export const DEFAULT_REPORT_DAYS = 30;

export interface ReporteResumen {
  totalVentas: number;
  ventasEfectivo: number;
  totalGastos: number;
  gananciaNeta: number;
  cantidadVentas: number;
  ventaPromedio: number;
  totalPropinas?: number;
  totalDescuentos?: number;
  cantidadDescuentos?: number;
  totalAnuladas?: number;
  cantidadAnuladas?: number;
  productoMasVendido: { nombre: string; cantidad: number } | null;
  gastosPorCategoria: Record<string, number>;
}

export interface UseReportesResult {
  resumen: ReporteResumen;
  ventas: Venta[];
  domicilios: Domicilio[];
  gastos: Gasto[];
  cierres: CierreCaja[];
  tandas: TandaVitrina[];
  movimientosKardex: MovimientoKardex[];
  productos: Producto[];
  combos: Combo[];
  insumos: Insumo[];
  estadoResultados: EstadoResultadosPL;
  analiticaTandas: AnaliticaTandasConsolidada;
  analiticaTiemposServicio: AnaliticaTiemposServicio;
  pronosticoDemanda: ResultadoPronosticoDemanda;
  tipoPeriodo: TipoPeriodoReporte;
  rangoPeriodo: RangoFechaReporte;
  loading: boolean;
  error: string | null;
  cambiarPeriodo: (tipo: TipoPeriodoReporte, customInicio?: Date, customFin?: Date) => Promise<void>;
  filtrarPorFecha: (inicio: Date, fin: Date) => Promise<void>;
  exportarPLCSV: () => void;
  exportarTandasCSV: () => void;
  exportarTiemposServicioCSV: () => void;
  exportarPronosticoCSV: () => void;
  refresh: () => Promise<void>;
}

/**
 * Hook para cálculos y análisis de reportes y centro de analítica financiera P&L
 */
export function useReportes(): UseReportesResult {
  const { negocioActual } = useNegocio();
  const tenantId = negocioActual.id;

  const [tipoPeriodo, setTipoPeriodo] = useState<TipoPeriodoReporte>('30dias');
  const [rangoPeriodo, setRangoPeriodo] = useState<RangoFechaReporte>(() =>
    obtenerRangoFechaReporte('30dias')
  );

  const [resumen, setResumen] = useState<ReporteResumen>({
    totalVentas: 0,
    ventasEfectivo: 0,
    totalGastos: 0,
    gananciaNeta: 0,
    cantidadVentas: 0,
    ventaPromedio: 0,
    totalPropinas: 0,
    productoMasVendido: null,
    gastosPorCategoria: {},
  });

  const [abonos, setAbonos] = useState<MovimientoCartera[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [domicilios, setDomicilios] = useState<Domicilio[]>([]);
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [cierres, setCierres] = useState<CierreCaja[]>([]);
  const [tandas, setTandas] = useState<TandaVitrina[]>([]);
  const [movimientosKardex, setMovimientosKardex] = useState<MovimientoKardex[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [combos, setCombos] = useState<Combo[]>([]);
  const [insumos, setInsumos] = useState<Insumo[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestGenerationRef = useRef(0);

  /**
   * Cargar datos del período seleccionado con aislamiento estricto multi-tenant
   */
  const cargarDatosPeriodo = useCallback(
    async (rango: RangoFechaReporte) => {
      const generation = ++requestGenerationRef.current;
      setLoading(true);

      try {
        const { inicio, fin } = rango;
        const tsInicio = Timestamp.fromDate(inicio);
        const tsFin = Timestamp.fromDate(fin);

        // Consultas concurrentes acotadas por tenantId y fechas
        const ventasQuery = query(
          collection(db, 'ventas'),
          where('negocioId', '==', tenantId),
          where('fecha', '>=', tsInicio),
          where('fecha', '<=', tsFin),
          orderBy('fecha', 'desc')
        );

        const gastosQuery = query(
          collection(db, 'gastos'),
          where('negocioId', '==', tenantId),
          where('fecha', '>=', tsInicio),
          where('fecha', '<=', tsFin),
          orderBy('fecha', 'desc')
        );

        const movimientosQuery = query(
          collection(db, 'entradas_inventario'),
          where('negocioId', '==', tenantId),
          where('fecha', '>=', tsInicio),
          where('fecha', '<=', tsFin),
          orderBy('fecha', 'desc')
        );

        const productosQuery = query(
          collection(db, 'productos'),
          where('negocioId', '==', tenantId)
        );

        const combosQuery = query(
          collection(db, 'combos'),
          where('negocioId', '==', tenantId)
        );

        const insumosQuery = query(
          collection(db, 'inventario'),
          where('negocioId', '==', tenantId)
        );

        const domiciliosQuery = query(
          collection(db, 'domicilios'),
          where('negocioId', '==', tenantId),
          where('creadoEn', '>=', tsInicio),
          where('creadoEn', '<=', tsFin),
          orderBy('creadoEn', 'desc')
        );

        const [
          ventasSnap,
          gastosSnap,
          movimientosSnap,
          productosSnap,
          combosSnap,
          insumosSnap,
          domiciliosSnap,
          cierresData,
          tandasData,
          abonosData,
        ] = await Promise.all([
          getDocs(ventasQuery),
          getDocs(gastosQuery),
          getDocs(movimientosQuery),
          getDocs(productosQuery),
          getDocs(combosQuery),
          getDocs(insumosQuery),
          getDocs(domiciliosQuery),
          getUltimosCierres(tenantId, 30),
          getTandasPorFecha(tenantId, inicio, fin),
          getAbonosCartera(tenantId, inicio, fin),
        ]);

        if (generation !== requestGenerationRef.current) return;

        const ventasData = ventasSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Venta));
        const gastosData = gastosSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Gasto));
        const movimientosData = movimientosSnap.docs.map(
          (d) => ({ ...d.data(), id: d.id } as MovimientoKardex)
        );
        const productosData = productosSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Producto));
        const combosData = combosSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Combo));
        const insumosData = insumosSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Insumo));
        const domiciliosData = domiciliosSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Domicilio));

        ventasData.filter(v => v.estado !== 'anulada').forEach(v => recaudoVenta(v));
        setAbonos(abonosData);
        setVentas(ventasData);
        setDomicilios(domiciliosData);
        setGastos(gastosData);
        setMovimientosKardex(movimientosData);
        setProductos(productosData);
        setCombos(combosData);
        setInsumos(insumosData);
        setCierres(cierresData);
        setTandas(tandasData);
        setResumen(buildAdminReportSummary(ventasData, gastosData, abonosData));
        setError(null);
      } catch (err) {
        if (generation !== requestGenerationRef.current) return;
        const errMsg = err instanceof Error ? err.message : 'Error desconocido';
        setError(`Error cargando datos: ${errMsg}`);
      } finally {
        if (generation === requestGenerationRef.current) {
          setLoading(false);
        }
      }
    },
    [tenantId]
  );

  useEffect(() => {
    cargarDatosPeriodo(rangoPeriodo);
    return () => {
      requestGenerationRef.current += 1;
    };
  }, [cargarDatosPeriodo, rangoPeriodo]);

  /**
   * Cambia el período de tiempo y actualiza los datos
   */
  const cambiarPeriodo = useCallback(
    async (tipo: TipoPeriodoReporte, customInicio?: Date, customFin?: Date) => {
      const nuevoRango = obtenerRangoFechaReporte(tipo, customInicio, customFin);
      setTipoPeriodo(tipo);
      setRangoPeriodo(nuevoRango);
      await cargarDatosPeriodo(nuevoRango);
    },
    [cargarDatosPeriodo]
  );

  /**
   * Filtrado manual por fechas (compatibilidad con filtros de fecha previos)
   */
  const filtrarPorFecha = useCallback(
    async (inicio: Date, fin: Date) => {
      await cambiarPeriodo('personalizado', inicio, fin);
    },
    [cambiarPeriodo]
  );

  /**
   * Refrescar datos actuales
   */
  const refresh = useCallback(async () => {
    await cargarDatosPeriodo(rangoPeriodo);
  }, [cargarDatosPeriodo, rangoPeriodo]);

  /**
   * Cálculo memoizado del Estado de Resultados (P&L)
   */
  const estadoResultados = useMemo<EstadoResultadosPL>(() => {
    return calcularEstadoResultados({
      abonos,
      ventas,
      gastos,
      movimientosKardex,
      productos,
      combos,
      insumos,
      periodo: rangoPeriodo,
    });
  }, [abonos, ventas, gastos, movimientosKardex, productos, combos, insumos, rangoPeriodo]);

  /**
   * Cálculo memoizado de analítica de tandas de vitrina del período
   */
  const analiticaTandas = useMemo<AnaliticaTandasConsolidada>(
    () => calcularAnaliticaTandas(tandas),
    [tandas]
  );

  /**
   * Cálculo memoizado de analítica de tiempos de servicio, mapa de calor y KDS
   */
  const analiticaTiemposServicio = useMemo<AnaliticaTiemposServicio>(
    () =>
      calcularAnaliticaTiemposServicio({
        domicilios,
        ventas,
        productos,
        combos,
        etiquetaPeriodo: rangoPeriodo.etiqueta,
      }),
    [domicilios, ventas, productos, combos, rangoPeriodo.etiqueta]
  );

  /**
   * Cálculo memoizado de pronóstico semanal de demanda y sugerencias de compra
   */
  const pronosticoDemanda = useMemo<ResultadoPronosticoDemanda>(
    () =>
      calcularPronosticoDemanda({
        ventas,
        productos,
        combos,
        insumos,
        movimientosKardex,
        horizonteDias: 7,
        margenSeguridadPct: 15,
        incluirEmpaques: true,
      }),
    [ventas, productos, combos, insumos, movimientosKardex]
  );

  /**
   * Exporta el Estado de Resultados a archivo CSV estructurado
   */
  const exportarPLCSV = useCallback(() => {
    descargarReportePLCSV(estadoResultados, negocioActual.nombre || 'La Parada');
  }, [estadoResultados, negocioActual.nombre]);

  /**
   * Exporta el historial y rentabilidad de tandas de vitrina a CSV
   */
  const exportarTandasCSV = useCallback(() => {
    descargarHistorialTandasCsv(tandas, negocioActual.nombre || 'La Parada');
  }, [tandas, negocioActual.nombre]);

  /**
   * Exporta analítica de tiempos de servicio, mapa de calor y rendimiento KDS a CSV
   */
  const exportarTiemposServicioCSV = useCallback(() => {
    descargarCsvAnaliticaTiemposServicio(
      analiticaTiemposServicio,
      negocioActual.nombre || 'La Parada'
    );
  }, [analiticaTiemposServicio, negocioActual.nombre]);

  /**
   * Exporta pronóstico de demanda y lista de mercado a CSV
   */
  const exportarPronosticoCSV = useCallback(() => {
    descargarCsvPronosticoDemanda(
      pronosticoDemanda,
      negocioActual.nombre || 'La Parada'
    );
  }, [pronosticoDemanda, negocioActual.nombre]);

  return {
    resumen,
    ventas,
    domicilios,
    gastos,
    cierres,
    tandas,
    movimientosKardex,
    productos,
    combos,
    insumos,
    estadoResultados,
    analiticaTandas,
    analiticaTiemposServicio,
    pronosticoDemanda,
    tipoPeriodo,
    rangoPeriodo,
    loading,
    error,
    cambiarPeriodo,
    filtrarPorFecha,
    exportarPLCSV,
    exportarTandasCSV,
    exportarTiemposServicioCSV,
    exportarPronosticoCSV,
    refresh,
  };
}
