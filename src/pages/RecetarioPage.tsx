import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChefHat,
  Download,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  EditarFichaTecnicaModal,
  FichaTecnicaDetalleView,
} from '@/components/recetario';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useNegocio } from '@/context/NegocioContext';
import { useRecetario } from '@/hooks/useRecetario';
import type {
  EstacionFiltro,
  ItemCatalogoRecetario,
  TipoEntidadFichaTecnica,
} from '@/types';
import {
  ESTACIONES_COCINA_META,
  ESTACIONES_COCINA_ORDEN,
} from '@/utils/estacionesCocinaUtils';
import { FILTROS_RECETARIO_DEFAULT } from '@/utils/recetarioUtils';

export function RecetarioPage() {
  const { negocioActual } = useNegocio();
  const {
    items,
    itemsFiltrados,
    resumen,
    filtros,
    setFiltros,
    categoriasDisponibles,
    insumos,
    movimientosKardex,
    loading,
    error,
    saving,
    puedeEditar,
    guardarFicha,
    eliminarFicha,
    exportarCsv,
    refresh,
  } = useRecetario();

  const [selectedClave, setSelectedClave] = useState<string>('');
  const [editingItem, setEditingItem] = useState<ItemCatalogoRecetario | null>(null);

  useEffect(() => {
    if (itemsFiltrados.length === 0) return;
    if (!selectedClave || !itemsFiltrados.some((it) => it.clave === selectedClave)) {
      const conSop = itemsFiltrados.find((it) => it.tieneSopCompleto);
      setSelectedClave((conSop ?? itemsFiltrados[0]).clave);
    }
  }, [itemsFiltrados, selectedClave]);

  const itemSeleccionado = useMemo(
    () =>
      itemsFiltrados.find((it) => it.clave === selectedClave) ??
      items.find((it) => it.clave === selectedClave) ??
      itemsFiltrados[0] ??
      null,
    [items, itemsFiltrados, selectedClave]
  );

  if (error && !loading) {
    return (
      <div className="min-h-screen bg-base-dark px-4 pb-28 pt-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl rounded-2xl border border-neutral-800 bg-neutral-900">
          <EmptyState
            icon={AlertCircle}
            title="No pudimos cargar el Recetario Digital"
            description="No sustituimos las fichas técnicas por una lista vacía. Verifica tu conexión y reintenta."
            action={{ label: 'Reintentar', onClick: () => void refresh() }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-base-dark pb-28 pt-6 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Cabecera */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#C9A84C]/40 bg-[#C9A84C]/15 text-gold-400">
              <BookOpen className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-black text-white">
                Recetario Digital & Fichas SOP
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-neutral-400">
                Estandarización paso a paso, escalador 1×–20×, temperaturas PCC, alérgenos y tarjetas de estación
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={exportarCsv}
            disabled={itemsFiltrados.length === 0}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-gold-400" aria-hidden="true" />
            <span>Exportar CSV ({itemsFiltrados.length})</span>
          </button>
        </header>

        {/* 4 KPIs */}
        <section
          aria-label="Resumen de cobertura SOP"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 shadow-md">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              Cobertura SOP
            </span>
            <p className="mt-1 font-display text-2xl font-black text-white">
              {resumen.coberturaSopPct}%
            </p>
            <span className="text-xs text-neutral-400">
              {resumen.totalConFichaTecnica} de {resumen.totalItemsCatalogo} ítems con ficha
            </span>
          </div>

          <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 shadow-md">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              <ShieldAlert className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
              Fichas con PCC
            </span>
            <p className="mt-1 font-display text-2xl font-black text-white">
              {resumen.totalConPuntosCriticosPcc}
            </p>
            <span className="text-xs text-neutral-400">
              Puntos críticos sanitarios definidos
            </span>
          </div>

          <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 shadow-md">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              <ChefHat className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Sub-Recetas Base
            </span>
            <p className="mt-1 font-display text-2xl font-black text-white">
              {resumen.totalSubRecetasConSop}
            </p>
            <span className="text-xs text-neutral-400">
              Productos SOP: {resumen.totalProductosConSop} · Combos: {resumen.totalCombosConSop}
            </span>
          </div>

          <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 shadow-md">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              <AlertCircle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Pendientes
            </span>
            <p className="mt-1 font-display text-2xl font-black text-amber-400">
              {resumen.totalSinFichaTecnica}
            </p>
            <span className="text-xs text-neutral-400">
              {resumen.totalSinAlergenosDeclarados} sin alérgenos declarados
            </span>
          </div>
        </section>

        {/* Barra de búsqueda y filtros */}
        <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 shadow-md space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={filtros.busqueda}
                onChange={(e) =>
                  setFiltros((prev) => ({ ...prev, busqueda: e.target.value }))
                }
                placeholder="Buscar plato, ingrediente o paso SOP..."
                aria-label="Buscar en recetario"
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 pl-9 pr-3 text-xs text-white"
              />
            </div>

            <select
              value={filtros.tipoEntidad}
              onChange={(e) =>
                setFiltros((prev) => ({
                  ...prev,
                  tipoEntidad: e.target.value as 'todos' | TipoEntidadFichaTecnica,
                }))
              }
              aria-label="Filtrar por tipo de ficha"
              className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs text-white"
            >
              <option value="todos">Todos los tipos</option>
              <option value="producto">Productos</option>
              <option value="combo">Combos</option>
              <option value="sub_receta">Sub-recetas base</option>
            </select>

            <select
              value={filtros.estacion}
              onChange={(e) =>
                setFiltros((prev) => ({
                  ...prev,
                  estacion: e.target.value as EstacionFiltro,
                }))
              }
              aria-label="Filtrar por estación de cocina"
              className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs text-white"
            >
              <option value="todas">Todas las estaciones</option>
              {ESTACIONES_COCINA_ORDEN.map((est) => (
                <option key={est} value={est}>
                  {ESTACIONES_COCINA_META[est].emoji} {ESTACIONES_COCINA_META[est].label}
                </option>
              ))}
            </select>

            <select
              value={filtros.estadoSop}
              onChange={(e) =>
                setFiltros((prev) => ({
                  ...prev,
                  estadoSop: e.target.value as 'todos' | 'con_sop' | 'sin_sop',
                }))
              }
              aria-label="Filtrar por estado SOP"
              className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs text-white"
            >
              <option value="todos">Todo el catálogo</option>
              <option value="con_sop">Con SOP redactado</option>
              <option value="sin_sop">Pendiente de SOP</option>
            </select>
          </div>

          {categoriasDisponibles.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setFiltros((prev) => ({ ...prev, categoria: 'todas' }))}
                aria-pressed={filtros.categoria === 'todas'}
                className={`min-h-[36px] whitespace-nowrap rounded-lg border px-3 text-xs font-bold ${
                  filtros.categoria === 'todas'
                    ? 'border-amber-400 bg-amber-500 text-neutral-950'
                    : 'border-neutral-700 bg-neutral-950 text-neutral-300'
                }`}
              >
                Todas las categorías
              </button>
              {categoriasDisponibles.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFiltros((prev) => ({ ...prev, categoria: cat }))}
                  aria-pressed={filtros.categoria === cat}
                  className={`min-h-[36px] whitespace-nowrap rounded-lg border px-3 text-xs font-bold ${
                    filtros.categoria === cat
                      ? 'border-amber-400 bg-amber-500 text-neutral-950'
                      : 'border-neutral-700 bg-neutral-950 text-neutral-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Contenido maestro-detalle */}
        {loading && items.length === 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Skeleton className="h-96 lg:col-span-4 rounded-2xl" />
            <Skeleton className="h-96 lg:col-span-8 rounded-2xl" />
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900">
            <EmptyState
              icon={BookOpen}
              title="Tu recetario está vacío"
              description="Crea productos, combos o sub-recetas base para documentar sus fichas técnicas y SOPs de cocina."
            />
          </div>
        ) : itemsFiltrados.length === 0 ? (
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900">
            <EmptyState
              icon={Search}
              title="Sin coincidencias en el recetario"
              description="Prueba ajustando la búsqueda, estación o filtro de cobertura SOP."
              action={{
                label: 'Limpiar filtros',
                onClick: () => setFiltros(FILTROS_RECETARIO_DEFAULT),
              }}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Lista maestra */}
            <aside className="lg:col-span-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-3 space-y-2 max-h-[75vh] overflow-y-auto">
              <div className="flex items-center justify-between px-1 pb-1 border-b border-neutral-800">
                <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                  Ítems ({itemsFiltrados.length})
                </span>
              </div>

              {itemsFiltrados.map((it) => {
                const activo = itemSeleccionado?.clave === it.clave;
                const estMeta = ESTACIONES_COCINA_META[it.estacionCocina];
                return (
                  <button
                    key={it.clave}
                    type="button"
                    onClick={() => setSelectedClave(it.clave)}
                    aria-pressed={activo}
                    className={`w-full min-h-[44px] rounded-xl border p-3 text-left transition-colors ${
                      activo
                        ? 'border-amber-400 bg-amber-500/15 shadow'
                        : 'border-neutral-800 bg-neutral-950/60 hover:bg-neutral-800/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-white">
                          {it.nombre}
                        </p>
                        <p className="text-[11px] text-neutral-400 truncate">
                          {it.categoria} · {estMeta.emoji} {estMeta.shortLabel}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                          it.tieneSopCompleto
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-neutral-700 bg-neutral-800 text-neutral-400'
                        }`}
                      >
                        {it.tieneSopCompleto ? `SOP · ${it.cantidadPasos}` : 'Pendiente'}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="rounded bg-neutral-800 px-1.5 py-0.5 font-semibold text-neutral-300">
                        {it.ingredientesBase.length} insumos
                      </span>
                      {it.tienePcc && (
                        <span className="rounded bg-red-500/20 px-1.5 py-0.5 font-bold text-red-300">
                          PCC
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </aside>

            {/* Detalle interactivo */}
            <main className="lg:col-span-8">
              {itemSeleccionado && (
                <FichaTecnicaDetalleView
                  item={itemSeleccionado}
                  insumos={insumos}
                  movimientosKardex={movimientosKardex}
                  nombreNegocio={negocioActual.nombre || 'La Parada'}
                  puedeEditar={puedeEditar}
                  mostrarCostos={puedeEditar}
                  onEditarSop={(target) => setEditingItem(target)}
                />
              )}
            </main>
          </div>
        )}
      </div>

      <EditarFichaTecnicaModal
        isOpen={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        item={editingItem}
        saving={saving}
        onSave={guardarFicha}
        onDelete={eliminarFicha}
      />
    </div>
  );
}
