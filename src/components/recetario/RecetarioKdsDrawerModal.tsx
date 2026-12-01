import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { StorefrontDialog } from '@/components/storefront/StorefrontDialog';
import type {
  EstacionFiltro,
  Insumo,
  ItemCatalogoRecetario,
  ItemVenta,
  MovimientoKardex,
} from '@/types';
import {
  ESTACIONES_COCINA_META,
  ESTACIONES_COCINA_ORDEN,
} from '@/utils/estacionesCocinaUtils';
import {
  FILTROS_RECETARIO_DEFAULT,
  filtrarItemsRecetario,
  resolverItemRecetarioParaComandaItem,
  sanitizarFactorEscala,
} from '@/utils/recetarioUtils';
import { FichaTecnicaDetalleView } from './FichaTecnicaDetalleView';

export interface RecetarioKdsDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: ItemCatalogoRecetario[];
  insumos: Insumo[];
  movimientosKardex?: MovimientoKardex[];
  nombreNegocio?: string;
  itemComandaInicial?: ItemVenta | null;
  loading?: boolean;
}

export function RecetarioKdsDrawerModal({
  isOpen,
  onClose,
  items,
  insumos,
  movimientosKardex = [],
  nombreNegocio = 'La Parada',
  itemComandaInicial = null,
  loading = false,
}: RecetarioKdsDrawerModalProps) {
  const [busqueda, setBusqueda] = useState('');
  const [estacionFiltro, setEstacionFiltro] = useState<EstacionFiltro>('todas');
  const [selectedClave, setSelectedClave] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    if (itemComandaInicial) {
      const match = resolverItemRecetarioParaComandaItem(itemComandaInicial, items);
      if (match) {
        setSelectedClave(match.clave);
        setBusqueda('');
        setEstacionFiltro('todas');
        return;
      }
    }
    if (!selectedClave && items.length > 0) {
      const conSop = items.find((i) => i.tieneSopCompleto);
      setSelectedClave((conSop ?? items[0]).clave);
    }
  }, [isOpen, itemComandaInicial, items, selectedClave]);

  const itemsFiltrados = useMemo(
    () =>
      filtrarItemsRecetario(items, {
        ...FILTROS_RECETARIO_DEFAULT,
        busqueda,
        estacion: estacionFiltro,
      }),
    [items, busqueda, estacionFiltro]
  );

  const itemActivo = useMemo(
    () =>
      items.find((it) => it.clave === selectedClave) ??
      itemsFiltrados[0] ??
      items[0] ??
      null,
    [items, itemsFiltrados, selectedClave]
  );

  const escalaInicial = useMemo(() => {
    if (
      itemComandaInicial &&
      itemActivo &&
      resolverItemRecetarioParaComandaItem(itemComandaInicial, [itemActivo])
    ) {
      return sanitizarFactorEscala(itemComandaInicial.cantidad);
    }
    return 1;
  }, [itemComandaInicial, itemActivo]);

  if (!isOpen) return null;

  return (
    <StorefrontDialog
      labelledBy="recetario-kds-title"
      onClose={onClose}
      onBackdropClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-xs"
    >
      <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-amber-500/35 bg-neutral-950 text-white shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-neutral-800 bg-neutral-900 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-400">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="recetario-kds-title"
                className="font-display text-lg font-black text-white truncate"
              >
                Recetario Digital & Fichas SOP en Cocina
              </h2>
              <p className="text-xs text-neutral-400">
                Consulta rápida de gramajes, pasos SOP, PCC, temperaturas y emplatado
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar recetario rápido de cocina"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-300 hover:bg-neutral-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Columna izquierda: buscador rápido */}
          <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-neutral-800 bg-neutral-900/50 p-3.5 flex flex-col gap-3 overflow-hidden max-h-[34vh] lg:max-h-none">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar plato, combo o sub-receta..."
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 pl-9 pr-3 text-xs text-white placeholder:text-neutral-500"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setEstacionFiltro('todas')}
                aria-pressed={estacionFiltro === 'todas'}
                className={`min-h-[36px] whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold ${
                  estacionFiltro === 'todas'
                    ? 'border-amber-400 bg-amber-500 text-neutral-950'
                    : 'border-neutral-700 bg-neutral-900 text-neutral-300'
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
                    onClick={() => setEstacionFiltro(est)}
                    aria-pressed={estacionFiltro === est}
                    className={`min-h-[36px] whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold ${
                      estacionFiltro === est
                        ? 'border-amber-400 bg-amber-500 text-neutral-950'
                        : 'border-neutral-700 bg-neutral-900 text-neutral-300'
                    }`}
                  >
                    {meta.emoji} {meta.shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {loading && items.length === 0 ? (
                <p className="py-6 text-center text-xs text-neutral-400">
                  Cargando recetario...
                </p>
              ) : itemsFiltrados.length === 0 ? (
                <p className="py-6 text-center text-xs text-neutral-400">
                  Sin fichas coincidentes.
                </p>
              ) : (
                itemsFiltrados.map((it) => {
                  const activo = itemActivo?.clave === it.clave;
                  const metaEst = ESTACIONES_COCINA_META[it.estacionCocina];
                  return (
                    <button
                      key={it.clave}
                      type="button"
                      onClick={() => setSelectedClave(it.clave)}
                      aria-pressed={activo}
                      className={`w-full min-h-[44px] rounded-xl border p-2.5 text-left transition-colors ${
                        activo
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-neutral-800 bg-neutral-900 hover:bg-neutral-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-white">
                          {it.nombre}
                        </span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            it.tieneSopCompleto
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-neutral-800 text-neutral-400'
                          }`}
                        >
                          {it.tieneSopCompleto ? `${it.cantidadPasos} pasos` : 'Sin SOP'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-neutral-400">
                        {metaEst.emoji} {metaEst.shortLabel} · {it.tiempoObjetivoMin} min
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Columna derecha: detalle SOP sin costos financieros */}
          <div className="lg:col-span-8 overflow-y-auto p-4 sm:p-5">
            {itemActivo ? (
              <FichaTecnicaDetalleView
                item={itemActivo}
                insumos={insumos}
                movimientosKardex={movimientosKardex}
                nombreNegocio={nombreNegocio}
                escalaInicial={escalaInicial}
                puedeEditar={false}
                mostrarCostos={false}
              />
            ) : (
              <div className="py-12 text-center text-sm text-neutral-400">
                Selecciona un plato o preparación para ver su ficha técnica.
              </div>
            )}
          </div>
        </div>
      </div>
    </StorefrontDialog>
  );
}
