import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Globe,
  MessageSquare,
  PackageCheck,
  ShieldAlert,
  Store,
  Tablet,
  Truck,
} from 'lucide-react';
import type {
  CatalogoCocinaRef,
  Domicilio,
  EstacionFiltro,
  ItemVenta,
  PerfilDietetico,
} from '@/types';
import {
  detectarConflictosAlergia,
  formatearAlergenos,
  sanitizarAlergiasComensal,
} from '@/utils/alergenosUtils';
import {
  getCanalComandaBadge,
  getCodigoComanda,
  getKitchenUrgency,
} from '@/utils/kitchenKds';
import {
  ESTACIONES_COCINA_META,
  calcularTiempoObjetivoComanda,
  evaluarSemaforoComandaConObjetivo,
  resolverEstacionItem,
  resolverTiempoPreparacionItem,
} from '@/utils/estacionesCocinaUtils';
import { formatCOP } from '@/utils/formatCOP';

export interface ComandaCardProps {
  comanda: Domicilio;
  ahoraMs: number;
  itemsPreparados: Record<string, boolean>;
  onToggleItem: (comandaId: string, itemIdx: number) => void;
  onAvanzar: (comanda: Domicilio) => void;
  onDevolver?: (comandaId: string) => void;
  onMarcarEntregado?: (comandaId: string) => void;
  onReportarMermaComanda?: (comanda: Domicilio) => void;
  onVerFichaItem?: (item: ItemVenta) => void;
  isLoading?: boolean;
  estacionFiltro?: EstacionFiltro;
  catalogoLookup?: Map<string, CatalogoCocinaRef>;
  perfilDieteticoLookup?: Map<string, PerfilDietetico>;
}

export const ComandaCard = ({
  comanda,
  ahoraMs,
  itemsPreparados,
  onToggleItem,
  onAvanzar,
  onDevolver,
  onMarcarEntregado,
  onReportarMermaComanda,
  onVerFichaItem,
  isLoading = false,
  estacionFiltro = 'todas',
  catalogoLookup,
  perfilDieteticoLookup,
}: ComandaCardProps) => {
  const urgency = getKitchenUrgency(comanda.creadoEn, ahoraMs);
  const tiempoObjetivoMin = calcularTiempoObjetivoComanda(comanda, catalogoLookup);
  const semaforo = evaluarSemaforoComandaConObjetivo(
    comanda.creadoEn,
    tiempoObjetivoMin,
    ahoraMs
  );
  const canalBadge = getCanalComandaBadge(comanda.origen);
  const codigo = getCodigoComanda(comanda);

  const horaIngresoStr = (() => {
    try {
      if (!comanda.creadoEn) return '';
      let date: Date;
      if (typeof comanda.creadoEn === 'object' && 'toDate' in comanda.creadoEn) {
        date = (comanda.creadoEn as { toDate: () => Date }).toDate();
      } else if (typeof comanda.creadoEn === 'object' && 'seconds' in comanda.creadoEn) {
        date = new Date((comanda.creadoEn as { seconds: number }).seconds * 1000);
      } else {
        date = new Date(comanda.creadoEn as string | number);
      }
      return date.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  })();

  const esDomicilio = comanda.direccion || comanda.barrio;
  const items = comanda.items || [];
  const todosPreparados = items.length > 0 && items.every((_, idx) => itemsPreparados[`${comanda.id}_${idx}`]);
  const alergias = sanitizarAlergiasComensal(comanda.alergiasComensal);
  const conflictos = detectarConflictosAlergia(
    items,
    alergias,
    perfilDieteticoLookup ?? new Map()
  );

  return (
    <article
      data-testid={`comanda-card-${comanda.id}`}
      className={`flex flex-col justify-between rounded-2xl border-2 bg-neutral-900/95 p-4 shadow-xl transition-all duration-200 ${semaforo.borderClass} ${semaforo.bgCardClass} ${
        alergias ? 'ring-2 ring-red-500' : ''
      }`}
    >
      {/* Cabecera de la comanda: Código, Canal, Cronómetro y Semáforo */}
      <div>
        <header className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xl font-black tracking-tight text-white">
                {codigo}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold ${canalBadge.badgeClass}`}
              >
                {canalBadge.iconName === 'whatsapp' && <MessageSquare className="h-3 w-3" />}
                {canalBadge.iconName === 'web' && <Globe className="h-3 w-3" />}
                {canalBadge.iconName === 'pos' && <Store className="h-3 w-3" />}
                {canalBadge.iconName === 'kiosco' && <Tablet className="h-3 w-3" />}
                {canalBadge.label}
              </span>
            </div>
            {horaIngresoStr && (
              <span className="text-xs font-medium text-neutral-400">
                Ingresó: {horaIngresoStr}
              </span>
            )}
          </div>

          {/* Cronómetro en vivo y nivel de urgencia */}
          <div className="flex flex-col items-end">
            <div className="flex items-center gap-1.5 font-display text-2xl font-black text-white">
              <Clock className="h-5 w-5 text-neutral-400" />
              <span>{urgency.tiempoFormateado}</span>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${semaforo.badgeClass}`}
            >
              {semaforo.etiquetaObjetivo}
            </span>
          </div>
        </header>

        {/* Datos del Cliente y Tipo de Entrega */}
        <div className="my-3 flex items-center justify-between text-sm">
          <div className="min-w-0 pr-2">
            <p className="truncate font-bold text-white text-base">
              {comanda.clienteNombre || 'Cliente mostrador'}
            </p>
            <p className="flex items-center gap-1 text-xs text-neutral-400 truncate">
              {esDomicilio ? (
                <>
                  <Truck className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span>Domicilio · {comanda.barrio || comanda.direccion}</span>
                </>
              ) : (
                <>
                  <Store className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>Para mesa / mostrador</span>
                </>
              )}
            </p>
          </div>
          <span className="shrink-0 font-mono text-xs font-semibold text-neutral-300">
            {formatCOP(comanda.total)}
          </span>
        </div>

        {/* Alerta destacada de alergias del comensal */}
        {alergias && (
          <div
            role="alert"
            data-testid="alerta-alergia-comanda"
            className="mb-3 flex items-start gap-2 rounded-xl bg-red-600 p-3 text-white font-black shadow-lg ring-2 ring-red-300"
          >
            <ShieldAlert className="h-5 w-5 shrink-0 text-white mt-0.5" aria-hidden="true" />
            <div className="leading-tight text-sm">
              <span className="uppercase text-[11px] font-black tracking-wider block">
                ⚠ ALERGIA DEL COMENSAL
              </span>
              {alergias.alergenos.length > 0 && (
                <span className="block">{formatearAlergenos(alergias.alergenos)}</span>
              )}
              {alergias.nota && (
                <span className="mt-0.5 block text-xs font-bold text-red-100">
                  {alergias.nota}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Alerta de notas especiales (alérgenos, sin cebolla, etc.) */}
        {Boolean(comanda.notas?.trim()) && (
          <div
            role="alert"
            className="mb-3 flex items-start gap-2 rounded-xl bg-amber-400 p-2.5 text-neutral-950 font-bold text-sm shadow-md"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-neutral-950 mt-0.5" />
            <div className="leading-tight">
              <span className="uppercase text-[11px] font-black tracking-wider block opacity-90">
                Instrucciones de cocina:
              </span>
              <span>{comanda.notas}</span>
            </div>
          </div>
        )}

        {/* Lista de Platos con selector táctil para tachar */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-neutral-400 pb-1">
            <span>Platos ({items.length})</span>
            <span className="text-[10px] text-neutral-400">Toca para tachar</span>
          </div>

          <ul className="space-y-1.5">
            {items.map((item, idx) => {
              const preparado = Boolean(itemsPreparados[`${comanda.id}_${idx}`]);
              const estacionItem = resolverEstacionItem(item, catalogoLookup);
              const metaEstacion = ESTACIONES_COCINA_META[estacionItem];
              const tiempoItemMin = resolverTiempoPreparacionItem(item, catalogoLookup);
              const coincideEstacion =
                estacionFiltro === 'todas' || estacionItem === estacionFiltro;
              const conflictoItem = conflictos.find((c) => c.itemIndex === idx);
              return (
                <li key={`${item.nombre}-${idx}`}>
                  <div className="flex items-stretch gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleItem(comanda.id, idx)}
                      aria-pressed={preparado}
                      className={`flex-1 flex items-center justify-between gap-2 rounded-xl border p-2 text-left min-h-[44px] transition-colors ${
                        preparado
                          ? 'border-emerald-600/50 bg-emerald-950/40 text-emerald-300'
                          : conflictoItem
                            ? 'border-red-500 bg-red-950/30 hover:bg-red-950/50 text-white'
                            : coincideEstacion
                              ? 'border-white/10 bg-neutral-800/80 hover:bg-neutral-800 text-white'
                              : 'border-white/5 bg-neutral-900/50 text-neutral-400 opacity-55 hover:opacity-85'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border text-xs font-black ${
                            preparado
                              ? 'border-emerald-500 bg-emerald-500 text-black'
                              : 'border-gold-400/60 bg-gold-400/20 text-gold-400'
                          }`}
                        >
                          {preparado ? <Check className="h-4 w-4" /> : `${item.cantidad}×`}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span
                            className={`text-sm font-bold block ${
                              preparado ? 'line-through text-neutral-400' : 'text-white'
                            }`}
                          >
                            {item.nombre}
                          </span>

                          {conflictoItem && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                              ⚠ {formatearAlergenos(conflictoItem.alergenos)}
                            </span>
                          )}

                          {/* Modificadores y términos de cocina visibles */}
                          {item.modificadores && item.modificadores.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {item.modificadores.map((m) => (
                                <span
                                  key={m}
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide border ${
                                    preparado
                                      ? 'bg-neutral-800 text-neutral-400 border-neutral-700'
                                      : 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                                  }`}
                                >
                                  {m}
                                </span>
                              ))}
                            </div>
                          )}

                          {item.notas && (
                            <p
                              className={`text-[11px] font-medium mt-0.5 italic ${
                                preparado ? 'text-neutral-500' : 'text-amber-200'
                              }`}
                            >
                              Nota: {item.notas}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${metaEstacion.badgeClass}`}
                        >
                          <span aria-hidden="true">{metaEstacion.emoji}</span>
                          <span>{metaEstacion.shortLabel}</span>
                          <span className="opacity-80">· {tiempoItemMin}m</span>
                        </span>
                        {item.tipo === 'combo' && (
                          <span className="text-[10px] font-bold uppercase rounded bg-neutral-700/80 px-1.5 py-0.5 text-neutral-300">
                            Combo
                          </span>
                        )}
                      </div>
                    </button>

                    {onVerFichaItem && (
                      <button
                        type="button"
                        onClick={() => onVerFichaItem(item)}
                        title={`Ver ficha técnica SOP de ${item.nombre}`}
                        aria-label={`Ver ficha técnica SOP de ${item.nombre}`}
                        className="flex min-h-[44px] w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-950/35 text-emerald-300 hover:bg-emerald-900/50 transition-colors"
                      >
                        <BookOpen className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Botones de acción rápida a un toque */}
      <footer className="mt-4 pt-3 border-t border-white/10">
        {comanda.estado === 'pendiente' && (
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onAvanzar(comanda)}
            className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-neutral-950 font-black text-base flex items-center justify-center gap-2 shadow-lg transition-transform"
          >
            <Flame className="h-5 w-5" />
            <span>{isLoading ? 'Iniciando...' : '🔥 A Cocina / Iniciar'}</span>
          </button>
        )}

        {comanda.estado === 'en_preparacion' && (
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onAvanzar(comanda)}
            className={`w-full min-h-[48px] rounded-xl font-black text-base flex items-center justify-center gap-2 shadow-lg transition-transform active:scale-[0.98] ${
              todosPreparados
                ? 'bg-emerald-400 hover:bg-emerald-300 text-neutral-950 ring-2 ring-emerald-300'
                : 'bg-emerald-500 hover:bg-emerald-400 text-neutral-950'
            }`}
          >
            <CheckCircle2 className="h-5 w-5" />
            <span>{isLoading ? 'Guardando...' : '✅ ¡Comanda Lista!'}</span>
          </button>
        )}

        {comanda.estado === 'en_camino' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 rounded-lg px-3 py-1.5">
              <span className="flex items-center gap-1.5">
                <PackageCheck className="h-4 w-4" />
                Comanda lista en mostrador
              </span>
              <span>{esDomicilio ? 'En despacho' : 'Listo para retiro'}</span>
            </div>

            <div className="flex gap-2">
              {Boolean(onDevolver) && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onDevolver?.(comanda.id)}
                  aria-label={`Devolver comanda ${codigo} a cocina`}
                  className="flex items-center justify-center gap-1 rounded-xl border border-white/20 bg-neutral-800 hover:bg-neutral-700 active:scale-[0.98] px-3 py-2 text-xs font-bold text-neutral-300 min-h-[44px] transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Devolver</span>
                </button>
              )}

              {Boolean(onMarcarEntregado) && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onMarcarEntregado?.(comanda.id)}
                  className="flex-1 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-neutral-950 font-black text-sm flex items-center justify-center gap-1.5 shadow transition-colors"
                >
                  <Check className="h-4 w-4" />
                  <span>Entregar / Despachado</span>
                </button>
              )}
            </div>
          </div>
        )}

        {onReportarMermaComanda && (
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onReportarMermaComanda(comanda)}
            aria-label={`Reportar desperdicio o devolución de comanda ${codigo}`}
            className="mt-2 w-full min-h-[36px] rounded-lg border border-red-500/25 bg-red-950/20 hover:bg-red-950/40 px-2.5 py-1 text-[11px] font-semibold text-red-300 flex items-center justify-center gap-1.5 transition-colors"
          >
            <AlertTriangle className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
            <span>Reportar desperdicio / incidente</span>
          </button>
        )}
      </footer>
    </article>
  );
};
