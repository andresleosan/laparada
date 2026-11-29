import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarRange,
  CheckCircle2,
  ChefHat,
  Clock,
  Download,
  Flame,
  Loader2,
  MessageCircle,
  Package,
  ShoppingCart,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  EstadoCoberturaInsumo,
  EstacionCocina,
  GrupoOrdenCompraPronostico,
  HorizontePronosticoDias,
  Insumo,
  ItemOrdenCompra,
  ListaMercadoInsumo,
  NivelConfianzaPronostico,
  Proveedor,
  ResultadoPronosticoDemanda,
} from '@/types';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatCOP } from '@/utils/formatCOP';
import { ESTACIONES_COCINA_META, ESTACIONES_COCINA_ORDEN } from '@/utils/estacionesCocinaUtils';
import { convertirGrupoPronosticoAItemsOrden } from '@/utils/pronosticoDemandaUtils';

export interface PronosticoDemandaViewProps {
  pronostico: ResultadoPronosticoDemanda;
  insumos: Insumo[];
  proveedores: Proveedor[];
  horizonteDias: HorizontePronosticoDias;
  onCambiarHorizonte: (dias: HorizontePronosticoDias) => void;
  margenSeguridadPct: number;
  onCambiarMargenSeguridad: (pct: number) => void;
  incluirEmpaques: boolean;
  onToggleIncluirEmpaques: (incluir: boolean) => void;
  diaSeleccionadoIndex: number;
  onSeleccionarDia: (idx: number) => void;
  urlWhatsApp: string;
  onExportarCsv: () => void;
  onAbrirProducirSubReceta?: (subReceta: Insumo) => void;
  onAbrirNuevaOrden?: (
    proveedor: Proveedor | null,
    items: ItemOrdenCompra[] | null
  ) => void;
  onCrearOrdenDirecta?: (grupo: GrupoOrdenCompraPronostico) => Promise<void>;
  loading?: boolean;
  error?: string | null;
  onReintentar?: () => void;
  nombreNegocio?: string;
}

type SubTabPronostico = 'proyeccion' | 'produccion' | 'mercado';
type FiltroEstadoMercado = 'comprar' | 'criticos' | 'todos' | 'cubiertos';

const CONFIANZA_META: Record<
  NivelConfianzaPronostico,
  { label: string; badgeClass: string }
> = {
  alta: {
    label: 'Confianza Alta',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  media: {
    label: 'Confianza Media',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  baja: {
    label: 'Confianza Baja',
    badgeClass: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
  },
  sin_datos: {
    label: 'Sin historial reciente',
    badgeClass: 'border-neutral-700 bg-neutral-800 text-neutral-300',
  },
};

const COBERTURA_META: Record<
  EstadoCoberturaInsumo,
  { label: string; badgeClass: string }
> = {
  critico: {
    label: 'Crítico',
    badgeClass: 'border-red-500/50 bg-red-500/15 text-red-300',
  },
  insuficiente: {
    label: 'Insuficiente',
    badgeClass: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
  },
  ajustado: {
    label: 'Ajustado',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  },
  cubierto: {
    label: 'Cubierto',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
};

export function PronosticoDemandaView({
  pronostico,
  insumos,
  proveedores,
  horizonteDias,
  onCambiarHorizonte,
  margenSeguridadPct,
  onCambiarMargenSeguridad,
  incluirEmpaques,
  onToggleIncluirEmpaques,
  diaSeleccionadoIndex,
  onSeleccionarDia,
  urlWhatsApp,
  onExportarCsv,
  onAbrirProducirSubReceta,
  onAbrirNuevaOrden,
  onCrearOrdenDirecta,
  loading = false,
  error = null,
  onReintentar,
}: PronosticoDemandaViewProps) {
  const [subTab, setSubTab] = useState<SubTabPronostico>('mercado');
  const [filtroEstacion, setFiltroEstacion] = useState<'todas' | EstacionCocina>('todas');
  const [filtroMercado, setFiltroMercado] = useState<FiltroEstadoMercado>('comprar');
  const [busquedaMercado, setBusquedaMercado] = useState('');
  const [creandoGrupoKey, setCreandoGrupoKey] = useState<string | null>(null);

  const { resumen } = pronostico;
  const confianza = CONFIANZA_META[resumen.nivelConfianza];

  const diaActivo =
    pronostico.pronosticoSemanal[diaSeleccionadoIndex] ||
    pronostico.pronosticoSemanal[0] ||
    null;

  const maxOrdenesSemana = useMemo(
    () =>
      Math.max(
        1,
        ...pronostico.pronosticoSemanal.map((d) => d.ordenesProyectadas)
      ),
    [pronostico.pronosticoSemanal]
  );

  const productosFiltrados = useMemo(() => {
    if (filtroEstacion === 'todas') return pronostico.planProduccionProductos;
    return pronostico.planProduccionProductos.filter(
      (p) => p.estacionCocina === filtroEstacion
    );
  }, [pronostico.planProduccionProductos, filtroEstacion]);

  const listaMercadoFiltrada = useMemo(() => {
    const q = busquedaMercado.trim().toLowerCase();
    return pronostico.listaMercado.filter((item: ListaMercadoInsumo) => {
      if (filtroMercado === 'comprar' && item.cantidadSugeridaComprar <= 0) return false;
      if (
        filtroMercado === 'criticos' &&
        (item.estadoCobertura !== 'critico' || item.cantidadSugeridaComprar <= 0)
      ) {
        return false;
      }
      if (filtroMercado === 'cubiertos' && item.cantidadSugeridaComprar > 0) return false;
      if (q) {
        const coincide =
          item.insumoNombre.toLowerCase().includes(q) ||
          item.proveedorSugeridoNombre.toLowerCase().includes(q);
        if (!coincide) return false;
      }
      return true;
    });
  }, [pronostico.listaMercado, filtroMercado, busquedaMercado]);

  const insumosMap = useMemo(
    () => new Map(insumos.map((i) => [i.id, i])),
    [insumos]
  );

  const proveedoresMap = useMemo(
    () => new Map(proveedores.map((p) => [p.id, p])),
    [proveedores]
  );

  const handleEjecutarOrdenDirecta = async (grupo: GrupoOrdenCompraPronostico) => {
    if (!onCrearOrdenDirecta) return;
    try {
      setCreandoGrupoKey(grupo.proveedorKey);
      await onCrearOrdenDirecta(grupo);
    } finally {
      setCreandoGrupoKey(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-28 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-neutral-800 bg-neutral-900">
        <EmptyState
          icon={AlertTriangle}
          title="No pudimos calcular el pronóstico de demanda"
          description={error}
          action={onReintentar ? { label: 'Reintentar', onClick: onReintentar } : undefined}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabecera y Controles Interactivos */}
      <div className="rounded-2xl border border-neutral-800 bg-neutral-900/95 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-gold-400/15 border border-gold-400/35 flex items-center justify-center text-gold-400 shrink-0">
              <CalendarRange className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display font-bold text-lg sm:text-xl text-white">
                  Pronóstico de Demanda, Producción y Lista de Mercado
                </h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${confianza.badgeClass}`}
                >
                  {confianza.label}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-neutral-400 mt-0.5">
                Proyección estacional Día × Hora ({resumen.totalVentasHistoricas} ventas en{' '}
                {resumen.diasHistoricosConVentas} días), explosión de escandallos y mejor proveedor.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={onExportarCsv}
              aria-label="Exportar pronóstico y lista de mercado a CSV"
              className="min-h-[44px] gap-1.5 text-xs font-semibold"
            >
              <Download className="w-4 h-4 text-gold-400" aria-hidden="true" />
              <span>Exportar CSV</span>
            </Button>

            <a
              href={urlWhatsApp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Enviar lista de mercado y pronóstico por WhatsApp"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-500/25"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>Enviar Lista por WhatsApp</span>
            </a>
          </div>
        </div>

        {/* Barra de parámetros del pronóstico */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-neutral-800/80">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] uppercase tracking-wider text-neutral-400 font-semibold mr-1">
              Horizonte:
            </span>
            {([
              [1, 'Hoy (1 día)'],
              [3, '3 Días'],
              [7, 'Semana (7 días)'],
            ] as Array<[HorizontePronosticoDias, string]>).map(([dias, label]) => (
              <button
                key={dias}
                type="button"
                aria-pressed={horizonteDias === dias}
                onClick={() => onCambiarHorizonte(dias)}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border transition-colors ${
                  horizonteDias === dias
                    ? 'bg-gold-400 text-neutral-950 border-gold-400'
                    : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] uppercase tracking-wider text-neutral-400 font-semibold mr-1">
              Colchón:
            </span>
            {[0, 10, 15, 20, 30].map((pct) => (
              <button
                key={pct}
                type="button"
                aria-pressed={margenSeguridadPct === pct}
                onClick={() => onCambiarMargenSeguridad(pct)}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border transition-colors ${
                  margenSeguridadPct === pct
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-neutral-950 text-neutral-400 border-neutral-800 hover:text-white'
                }`}
              >
                +{pct}%
              </button>
            ))}

            <button
              type="button"
              aria-pressed={incluirEmpaques}
              onClick={() => onToggleIncluirEmpaques(!incluirEmpaques)}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                incluirEmpaques
                  ? 'border-teal-500/50 bg-teal-500/15 text-teal-300'
                  : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
              }`}
            >
              <Package className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Empaques {incluirEmpaques ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Aviso si aún no hay historial de ventas */}
      {resumen.nivelConfianza === 'sin_datos' && (
        <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-start gap-3 text-xs sm:text-sm text-amber-200">
          <Sparkles className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-bold text-white">
              Aún no hay ventas recientes para proyectar demanda estacional
            </p>
            <p className="text-neutral-300 mt-0.5">
              Mientras acumulas historial en el POS o Storefront, la lista de mercado sigue vigilando tus quiebres de stock mínimo en bodega.
            </p>
          </div>
        </div>
      )}

      {/* 4 KPIs Ejecutivos */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 shadow">
          <div className="flex items-center justify-between text-neutral-400 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Demanda ({horizonteDias}d)
            </span>
            <ShoppingCart className="w-4 h-4 text-gold-400" aria-hidden="true" />
          </div>
          <div className="font-display font-black text-xl sm:text-2xl text-white">
            {resumen.ordenesProyectadasHorizonte} pedidos
          </div>
          <span className="text-xs text-gold-400 font-semibold block mt-1">
            {formatCOP(resumen.ingresosProyectadosHorizonteCOP)} est. ·{' '}
            {resumen.unidadesProyectadasHorizonte} uds
          </span>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 shadow">
          <div className="flex items-center justify-between text-neutral-400 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Tendencia Reciente
            </span>
            {resumen.direccionTendencia === 'decreciente' ? (
              <TrendingDown className="w-4 h-4 text-rose-400" aria-hidden="true" />
            ) : (
              <TrendingUp className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            )}
          </div>
          <div
            className={`font-display font-black text-xl sm:text-2xl ${
              resumen.direccionTendencia === 'creciente'
                ? 'text-emerald-400'
                : resumen.direccionTendencia === 'decreciente'
                  ? 'text-rose-400'
                  : 'text-white'
            }`}
          >
            {resumen.tendenciaPct > 0 ? '+' : ''}
            {resumen.tendenciaPct}%
          </div>
          <span className="text-xs text-neutral-400 block mt-1">
            {resumen.diaPicoProyectado
              ? `Día pico: ${resumen.diaPicoProyectado.diaLabel} (${resumen.diaPicoProyectado.ordenesProyectadas} ped.)`
              : 'Sin día pico definido'}
          </span>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 shadow">
          <div className="flex items-center justify-between text-neutral-400 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Presupuesto Mercado
            </span>
            <Package className="w-4 h-4 text-amber-400" aria-hidden="true" />
          </div>
          <div className="font-display font-black text-xl sm:text-2xl text-gold-400">
            {formatCOP(resumen.presupuestoCompraTotalCOP)}
          </div>
          <span className="text-xs text-neutral-400 block mt-1">
            {resumen.insumosConDeficitCount} a comprar ·{' '}
            <strong
              className={
                resumen.insumosCriticosCount > 0 ? 'text-red-400' : 'text-emerald-400'
              }
            >
              {resumen.insumosCriticosCount} crítico(s)
            </strong>
          </span>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 shadow">
          <div className="flex items-center justify-between text-neutral-400 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Ahorro &amp; Sub-Recetas
            </span>
            <Award className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          </div>
          <div className="font-display font-black text-xl sm:text-2xl text-emerald-400">
            {formatCOP(resumen.ahorroEstimadoMejorProveedorCOP)}
          </div>
          <span className="text-xs text-neutral-400 block mt-1">
            {resumen.subRecetasARealizarCount} sub-receta(s) por preparar
          </span>
        </div>
      </div>

      {/* Sub-pestañas del Módulo */}
      <div
        className="flex items-center gap-2 border-b border-neutral-800 overflow-x-auto"
        role="group"
        aria-label="Vistas del pronóstico de demanda"
      >
        <button
          type="button"
          aria-pressed={subTab === 'mercado'}
          onClick={() => setSubTab('mercado')}
          className={`min-h-[44px] px-4 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap inline-flex items-center gap-2 transition-colors ${
            subTab === 'mercado'
              ? 'border-gold-400 text-gold-400 bg-gold-400/5'
              : 'border-transparent text-neutral-400 hover:text-white'
          }`}
        >
          <ShoppingCart className="w-4 h-4" aria-hidden="true" />
          <span>Lista de Mercado y Compras ({resumen.insumosConDeficitCount})</span>
        </button>

        <button
          type="button"
          aria-pressed={subTab === 'produccion'}
          onClick={() => setSubTab('produccion')}
          className={`min-h-[44px] px-4 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap inline-flex items-center gap-2 transition-colors ${
            subTab === 'produccion'
              ? 'border-gold-400 text-gold-400 bg-gold-400/5'
              : 'border-transparent text-neutral-400 hover:text-white'
          }`}
        >
          <ChefHat className="w-4 h-4" aria-hidden="true" />
          <span>
            Plan de Producción ({pronostico.planProduccionProductos.length} platos ·{' '}
            {resumen.subRecetasARealizarCount} lotes)
          </span>
        </button>

        <button
          type="button"
          aria-pressed={subTab === 'proyeccion'}
          onClick={() => setSubTab('proyeccion')}
          className={`min-h-[44px] px-4 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap inline-flex items-center gap-2 transition-colors ${
            subTab === 'proyeccion'
              ? 'border-gold-400 text-gold-400 bg-gold-400/5'
              : 'border-transparent text-neutral-400 hover:text-white'
          }`}
        >
          <CalendarRange className="w-4 h-4" aria-hidden="true" />
          <span>Proyección 7 Días (Día × Hora)</span>
        </button>
      </div>

      {/* VISTA 1: LISTA DE MERCADO Y ÓRDENES EN 1 CLIC */}
      {subTab === 'mercado' && (
        <div className="space-y-6">
          {/* Grupos por Mejor Proveedor */}
          <section aria-label="Órdenes sugeridas por proveedor" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base sm:text-lg text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-gold-400" aria-hidden="true" />
                <span>Órdenes Sugeridas por Mejor Proveedor</span>
              </h3>
              <span className="text-xs text-neutral-400">
                Prioriza automáticamente el mejor precio del Comparador de Proveedores
              </span>
            </div>

            {pronostico.gruposCompraPorProveedor.length === 0 ? (
              <div className="p-5 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center gap-3 text-emerald-300 text-xs sm:text-sm">
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>
                  Tu inventario actual cubre la demanda proyectada de los próximos {horizonteDias} día(s) con margen de seguridad +{margenSeguridadPct}%.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pronostico.gruposCompraPorProveedor.map((grupo) => {
                  const provObj = grupo.proveedorId
                    ? proveedoresMap.get(grupo.proveedorId) || null
                    : null;
                  const itemsOrden = convertirGrupoPronosticoAItemsOrden(grupo.items);
                  const creandoEsta = creandoGrupoKey === grupo.proveedorKey;

                  return (
                    <article
                      key={grupo.proveedorKey}
                      className="rounded-xl border border-neutral-800 bg-neutral-900 p-4 flex flex-col justify-between gap-3 shadow-lg"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h4 className="font-display font-bold text-base text-white">
                                {grupo.proveedorNombre}
                              </h4>
                              {grupo.incluyeMejorPrecioComparado && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/40">
                                  ⭐ Mejor Precio
                                </span>
                              )}
                              {!grupo.esProveedorCatalogo && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                  Asignar en OC
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-neutral-400">
                              {grupo.items.length} insumo(s)
                              {grupo.insumosCriticosCount > 0
                                ? ` · ${grupo.insumosCriticosCount} crítico(s)`
                                : ''}
                              {grupo.ahorroPotencialTotalCOP > 0
                                ? ` · Ahorro est. ${formatCOP(grupo.ahorroPotencialTotalCOP)}`
                                : ''}
                            </p>
                          </div>

                          <div className="text-right">
                            <span className="font-display font-black text-base text-gold-400 block">
                              {formatCOP(grupo.totalEstimadoCOP)}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                          {grupo.items.map((it) => {
                            const cobMeta = COBERTURA_META[it.estadoCobertura];
                            return (
                              <div
                                key={it.insumoId}
                                className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg bg-neutral-950 border border-neutral-800/80"
                              >
                                <div className="min-w-0 flex items-center gap-2">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${cobMeta.badgeClass}`}
                                  >
                                    {cobMeta.label}
                                  </span>
                                  <span className="text-white font-medium truncate">
                                    {it.insumoNombre}
                                  </span>
                                </div>
                                <div className="text-right shrink-0">
                                  <span className="font-bold text-emerald-300">
                                    +{it.cantidadSugeridaComprar} {it.unidad}
                                  </span>
                                  {it.subtotalEstimadoCOP > 0 && (
                                    <span className="text-neutral-400 ml-1.5 font-mono">
                                      ({formatCOP(it.subtotalEstimadoCOP)})
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-neutral-800 flex flex-wrap items-center justify-end gap-2">
                        {onAbrirNuevaOrden && (
                          <button
                            type="button"
                            onClick={() => onAbrirNuevaOrden(provObj, itemsOrden)}
                            className="min-h-[44px] px-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
                          >
                            <span>Editar OC</span>
                          </button>
                        )}

                        {onCrearOrdenDirecta && grupo.esProveedorCatalogo && (
                          <button
                            type="button"
                            disabled={creandoEsta}
                            onClick={() => void handleEjecutarOrdenDirecta(grupo)}
                            className="min-h-[44px] px-4 rounded-xl bg-gold-400 hover:bg-gold-500 text-neutral-950 font-black text-xs inline-flex items-center gap-1.5 transition-colors shadow disabled:opacity-50"
                          >
                            {creandoEsta ? (
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <ShoppingCart className="w-4 h-4" aria-hidden="true" />
                            )}
                            <span>
                              {creandoEsta ? 'Creando OC...' : 'Crear Orden en 1 Clic'}
                            </span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Tabla detallada de Lista de Mercado */}
          <section aria-label="Detalle completo de lista de mercado" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  ['comprar', `A Comprar (${resumen.insumosConDeficitCount})`],
                  ['criticos', `Críticos (${resumen.insumosCriticosCount})`],
                  ['todos', `Todos (${pronostico.listaMercado.length})`],
                  [
                    'cubiertos',
                    `Cubiertos (${pronostico.listaMercado.length - resumen.insumosConDeficitCount})`,
                  ],
                ] as Array<[FiltroEstadoMercado, string]>).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={filtroMercado === key}
                    onClick={() => setFiltroMercado(key)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                      filtroMercado === key
                        ? 'bg-gold-400 text-neutral-950 border-gold-400'
                        : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <input
                type="search"
                value={busquedaMercado}
                onChange={(e) => setBusquedaMercado(e.target.value)}
                placeholder="Buscar insumo o proveedor..."
                aria-label="Buscar insumo o proveedor en lista de mercado"
                className="min-h-[44px] px-3.5 rounded-xl bg-neutral-950 border border-neutral-800 text-xs sm:text-sm text-white placeholder-neutral-500 focus:border-gold-400 focus:outline-none w-full sm:w-64"
              />
            </div>

            {listaMercadoFiltrada.length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-neutral-900/70 border border-neutral-800 text-xs text-neutral-400">
                No hay insumos en esta categoría con los filtros actuales.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-900">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-950/90 text-neutral-400 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-3">Insumo</th>
                      <th className="py-3 px-3 text-right">Demanda +{margenSeguridadPct}%</th>
                      <th className="py-3 px-3 text-right">Stock Actual</th>
                      <th className="py-3 px-3 text-right">Cobertura</th>
                      <th className="py-3 px-3 text-right">Sugerido Comprar</th>
                      <th className="py-3 px-3">Mejor Proveedor</th>
                      <th className="py-3 px-3 text-right">Subtotal Est.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/80">
                    {listaMercadoFiltrada.map((it) => {
                      const cobMeta = COBERTURA_META[it.estadoCobertura];
                      return (
                        <tr key={it.insumoId} className="hover:bg-neutral-800/30">
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-white">{it.insumoNombre}</div>
                            <div className="flex flex-wrap items-center gap-1 mt-0.5">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${cobMeta.badgeClass}`}
                              >
                                {cobMeta.label}
                              </span>
                              {it.usadoEnSubRecetas && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-300 border border-amber-500/30">
                                  Sub-receta
                                </span>
                              )}
                              {it.esEmpaque && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-teal-500/10 text-teal-300 border border-teal-500/30">
                                  Empaque
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-neutral-200">
                            {it.demandaConMargen} {it.unidad}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-neutral-300">
                            {it.stockActual} {it.unidad}
                          </td>
                          <td className="py-2.5 px-3 text-right text-neutral-300">
                            {it.coberturaDias !== null ? `${it.coberturaDias} d` : '--'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-300">
                            {it.cantidadSugeridaComprar > 0
                              ? `${it.cantidadSugeridaComprar} ${it.unidad}`
                              : 'Cubierto'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="text-neutral-200 font-medium">
                              {it.proveedorSugeridoNombre}
                            </span>
                            {it.esMejorProveedorComparado && (
                              <span className="block text-[10px] text-emerald-400">
                                Mejor precio ({formatCOP(it.costoUnitarioEstimadoCOP)}/u)
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-display font-bold text-gold-400">
                            {formatCOP(it.subtotalEstimadoCOP)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* VISTA 2: PLAN DE PRODUCCIÓN DIARIA (SUB-RECETAS Y PLATOS) */}
      {subTab === 'produccion' && (
        <div className="space-y-6">
          {/* Sub-recetas a producir */}
          {pronostico.planProduccionSubRecetas.length > 0 && (
            <section aria-label="Plan de preparación de sub-recetas" className="space-y-3">
              <h3 className="font-display font-bold text-base sm:text-lg text-white flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
                <span>Sub-Recetas / Preparaciones Base a Producir</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {pronostico.planProduccionSubRecetas.map((sub) => {
                  const insumoSub = insumosMap.get(sub.subRecetaId);
                  return (
                    <div
                      key={sub.subRecetaId}
                      className={`p-4 rounded-xl border bg-neutral-900 flex flex-col justify-between gap-3 ${
                        sub.requiereProduccion
                          ? 'border-[#C9A84C]/50'
                          : 'border-neutral-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-display font-bold text-sm sm:text-base text-white">
                            {sub.nombre}
                          </h4>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              sub.requiereProduccion
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                            }`}
                          >
                            {sub.requiereProduccion
                              ? `${sub.lotesSugeridosProducir} lote(s)`
                              : 'Stock OK'}
                          </span>
                        </div>
                        <div className="mt-2 space-y-1 text-xs text-neutral-400">
                          <div className="flex justify-between">
                            <span>Demanda proyectada:</span>
                            <strong className="text-neutral-200">
                              {sub.demandaProyectada} {sub.unidad}
                            </strong>
                          </div>
                          <div className="flex justify-between">
                            <span>Stock preparado actual:</span>
                            <strong className="text-neutral-200">
                              {sub.stockActual} {sub.unidad}
                            </strong>
                          </div>
                          {sub.requiereProduccion && (
                            <div className="flex justify-between text-[#E5C158]">
                              <span>Producir sugerido:</span>
                              <strong>
                                {sub.cantidadAProducir} {sub.unidad} (~{sub.tiempoEstimadoMin} min)
                              </strong>
                            </div>
                          )}
                        </div>
                      </div>

                      {sub.requiereProduccion && onAbrirProducirSubReceta && insumoSub && (
                        <button
                          type="button"
                          onClick={() => onAbrirProducirSubReceta(insumoSub)}
                          className="min-h-[44px] w-full rounded-xl border border-[#C9A84C]/50 bg-[#C9A84C]/15 hover:bg-[#C9A84C]/25 text-[#E5C158] font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Flame className="w-4 h-4" aria-hidden="true" />
                          <span>Producir Lote en Cocina</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Platos y combos por estación */}
          <section aria-label="Plan de producción de platos" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base sm:text-lg text-white flex items-center gap-2">
                <ChefHat className="w-4 h-4 text-gold-400" aria-hidden="true" />
                <span>Platos y Combos Proyectados ({horizonteDias}d)</span>
              </h3>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={filtroEstacion === 'todas'}
                  onClick={() => setFiltroEstacion('todas')}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border ${
                    filtroEstacion === 'todas'
                      ? 'bg-gold-400 text-neutral-950 border-gold-400'
                      : 'bg-neutral-900 text-neutral-400 border-neutral-800'
                  }`}
                >
                  Todas
                </button>
                {ESTACIONES_COCINA_ORDEN.map((est) => {
                  const meta = ESTACIONES_COCINA_META[est];
                  return (
                    <button
                      key={est}
                      type="button"
                      aria-pressed={filtroEstacion === est}
                      onClick={() => setFiltroEstacion(est)}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border ${
                        filtroEstacion === est
                          ? 'bg-gold-400 text-neutral-950 border-gold-400'
                          : 'bg-neutral-900 text-neutral-400 border-neutral-800'
                      }`}
                    >
                      {meta.emoji} {meta.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {productosFiltrados.length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-neutral-900/70 border border-neutral-800 text-xs text-neutral-400">
                No hay platos proyectados para esta estación en el historial analizado.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-900">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-950/90 text-neutral-400 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-3">Producto / Combo</th>
                      <th className="py-3 px-3">Estación</th>
                      <th className="py-3 px-3 text-right">Prom./Día</th>
                      <th className="py-3 px-3 text-right">Base ({horizonteDias}d)</th>
                      <th className="py-3 px-3 text-right">Plan +{margenSeguridadPct}%</th>
                      <th className="py-3 px-3 text-right">Preparables Stock</th>
                      <th className="py-3 px-3 text-right">Ingresos Est.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/80">
                    {productosFiltrados.map((prod) => {
                      const estMeta = ESTACIONES_COCINA_META[prod.estacionCocina];
                      return (
                        <tr key={`${prod.tipo}-${prod.referenciaId}`} className="hover:bg-neutral-800/30">
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-white">{prod.nombre}</span>
                            <span className="block text-[10px] text-neutral-400">
                              {prod.categoria} · {prod.participacionPct}% mix
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${estMeta.badgeClass}`}
                            >
                              {estMeta.emoji} {estMeta.shortLabel}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-neutral-300">
                            {prod.promedioDiarioHistorico}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-neutral-300">
                            {prod.unidadesProyectadasBase}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-gold-400">
                            {prod.unidadesConMargen} uds
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {!prod.tieneRecetaConfigurada ? (
                              <span className="text-neutral-500">Sin escandallo</span>
                            ) : (
                              <span
                                className={`font-bold ${
                                  prod.alcanzaStockActual ? 'text-emerald-400' : 'text-red-400'
                                }`}
                              >
                                {prod.porcionesPreparablesStock ?? 0} uds
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-neutral-200">
                            {formatCOP(prod.ingresosProyectadosCOP)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* VISTA 3: PROYECCIÓN 7 DÍAS Y FRANJAS PICO */}
      {subTab === 'proyeccion' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {pronostico.pronosticoSemanal.map((dia, idx) => {
              const selected = idx === diaSeleccionadoIndex;
              const pctBarra = Math.round((dia.ordenesProyectadas / maxOrdenesSemana) * 100);
              return (
                <button
                  key={dia.fechaIso}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSeleccionarDia(idx)}
                  className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between min-h-[120px] ${
                    selected
                      ? 'border-gold-400 bg-gold-400/10 shadow-lg'
                      : 'border-neutral-800 bg-neutral-900 hover:border-neutral-700'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display font-bold text-sm text-white">
                        {dia.diaCorto}
                      </span>
                      {dia.esHoy && (
                        <span className="px-1.5 py-0.5 rounded bg-gold-400 text-neutral-950 text-[10px] font-black">
                          HOY
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-neutral-400 block">{dia.fechaIso}</span>
                  </div>

                  <div className="mt-2 space-y-1">
                    <div className="font-display font-black text-base text-gold-400">
                      {dia.ordenesProyectadas} ped.
                    </div>
                    <div className="text-[11px] text-neutral-300">
                      {formatCOP(dia.ingresosProyectadosCOP)}
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-neutral-800 overflow-hidden">
                      <div
                        className="h-full bg-gold-400 rounded-full"
                        style={{ width: `${Math.min(100, pctBarra)}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {diaActivo && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-display font-bold text-sm sm:text-base text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-gold-400" aria-hidden="true" />
                    <span>Franjas Pico Esperadas — {diaActivo.diaLabel}</span>
                  </h4>
                  <span className="text-xs text-neutral-400">{diaActivo.fechaIso}</span>
                </div>

                {diaActivo.franjasPico.length === 0 ? (
                  <p className="text-xs text-neutral-500">
                    Sin historial de ventas para este día de la semana.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {diaActivo.franjasPico.map((franja) => (
                      <div
                        key={franja.hora}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs"
                      >
                        <span className="font-mono font-bold text-white">{franja.horaLabel}</span>
                        <span className="text-gold-400 font-semibold">
                          ~{franja.ordenesProyectadas} pedidos ({franja.participacionPct}% del día)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4 space-y-3">
                <h4 className="font-display font-bold text-sm sm:text-base text-white flex items-center gap-2">
                  <ChefHat className="w-4 h-4 text-gold-400" aria-hidden="true" />
                  <span>Top Platos Estimados — {diaActivo.diaLabel}</span>
                </h4>

                {diaActivo.topProductos.length === 0 ? (
                  <p className="text-xs text-neutral-500">
                    Sin platos históricos registrados para este día.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {diaActivo.topProductos.slice(0, 5).map((prod) => (
                      <div
                        key={`${prod.tipo}-${prod.referenciaId}`}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs"
                      >
                        <span className="text-white font-medium truncate pr-2">{prod.nombre}</span>
                        <span className="text-emerald-300 font-bold shrink-0">
                          {prod.unidadesConMargen} uds (base {prod.unidadesBase})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
