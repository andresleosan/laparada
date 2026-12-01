import { useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  CalendarClock,
  CheckCircle2,
  Download,
  History,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  X,
} from 'lucide-react';
import { StorefrontDialog } from '@/components/storefront/StorefrontDialog';
import type {
  CambiarEstadoTiqueteraInput,
  MovimientoTiquetera,
  TiqueteraDigital,
} from '@/types';
import { formatCOP } from '@/utils/formatCOP';
import {
  evaluarEstadoTiquetera,
  generarCsvMovimientosTiqueteras,
  generarMensajeTiqueteraWhatsApp,
  generarUrlWhatsAppTiquetera,
  getBadgeEstadoTiquetera,
  parseFechaTiquetera,
} from '@/utils/tiqueterasUtils';

interface HistorialTiqueteraModalProps {
  isOpen: boolean;
  tiquetera: TiqueteraDigital | null;
  movimientos: MovimientoTiquetera[];
  negocioNombre: string;
  procesando?: boolean;
  onClose: () => void;
  onCambiarEstado: (input: CambiarEstadoTiqueteraInput) => Promise<void>;
}

export function HistorialTiqueteraModal({
  isOpen,
  tiquetera,
  movimientos,
  negocioNombre,
  procesando = false,
  onClose,
  onCambiarEstado,
}: HistorialTiqueteraModalProps) {
  const titleId = `modal-historial-tiquetera-${useId().replace(/:/g, '')}`;
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setMotivo('');
    setError('');
  }, [isOpen, tiquetera]);

  const movsTiquetera = useMemo(() => {
    if (!tiquetera) return [];
    return movimientos
      .filter((m) => m.tiqueteraId === tiquetera.id)
      .sort((a, b) => {
        const fa = parseFechaTiquetera(a.fecha)?.getTime() || 0;
        const fb = parseFechaTiquetera(b.fecha)?.getTime() || 0;
        return fb - fa;
      });
  }, [tiquetera, movimientos]);

  if (!isOpen || !tiquetera) return null;

  const evaluacion = evaluarEstadoTiquetera(tiquetera);
  const badge = getBadgeEstadoTiquetera(evaluacion.estadoEfectivo);
  const totalCasillas = Math.min(30, Math.max(1, tiquetera.creditosTotales));
  const consumidasVisibles = Math.min(totalCasillas, tiquetera.creditosConsumidos);

  const ejecutarAccion = async (
    accion: CambiarEstadoTiqueteraInput['accion'],
    diasExtension?: number
  ) => {
    try {
      setError('');
      await onCambiarEstado({
        tiqueteraId: tiquetera.id,
        accion,
        motivo: motivo.trim() || undefined,
        diasExtension,
      });
      setMotivo('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo actualizar el estado de la tiquetera'
      );
    }
  };

  const handleExportarCsv = () => {
    const csv = generarCsvMovimientosTiqueteras(movsTiquetera);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `historial_${tiquetera.codigo.toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <StorefrontDialog
      labelledBy={titleId}
      onClose={onClose}
      onBackdropClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl border border-neutral-800 bg-neutral-900 shadow-2xl overflow-hidden text-neutral-100">
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-3 border-b border-neutral-800 p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-gold-400/30 bg-gold-400/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-gold-400">
                <History className="h-3 w-3" aria-hidden="true" />
                Tarjeta Digital
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${badge.badgeCls}`}
              >
                {badge.label}
              </span>
            </div>
            <h2 id={titleId} className="font-display text-xl font-black text-white mt-1">
              {tiquetera.titularNombre} ·{' '}
              <span className="font-mono text-gold-400">{tiquetera.codigo}</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar historial de tiquetera"
            className="grid h-11 w-11 place-items-center rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Contenido */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Cuadrícula visual de tiquetes */}
          <div className="rounded-2xl border border-gold-400/30 bg-gradient-to-br from-neutral-950 to-neutral-900 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">{tiquetera.nombrePlan}</span>
              <span className="font-display font-black text-emerald-400">
                {tiquetera.creditosDisponibles} / {tiquetera.creditosTotales} disponibles
              </span>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
              {Array.from({ length: totalCasillas }).map((_, idx) => {
                const consumida = idx < consumidasVisibles;
                return (
                  <div
                    key={idx}
                    className={`flex h-9 items-center justify-center rounded-lg border text-[11px] font-black ${
                      consumida
                        ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                        : 'border-neutral-700 bg-neutral-950 text-neutral-500'
                    }`}
                  >
                    {consumida ? (
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      idx + 1
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Acciones de administración */}
          {tiquetera.estado !== 'anulada' && (
            <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3.5 space-y-2.5">
              <input
                type="text"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Motivo de pausa, extensión o anulación (opcional)"
                className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-xs text-white focus:border-gold-400 focus:outline-none"
              />
              <div className="flex flex-wrap gap-2">
                {tiquetera.estado === 'pausada' ? (
                  <button
                    type="button"
                    disabled={procesando}
                    onClick={() => void ejecutarAccion('reactivar')}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 text-xs font-bold text-emerald-300"
                  >
                    <PlayCircle className="h-4 w-4" aria-hidden="true" />
                    Reactivar
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={procesando}
                    onClick={() => void ejecutarAccion('pausar')}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-800 px-3 text-xs font-bold text-neutral-200"
                  >
                    <PauseCircle className="h-4 w-4" aria-hidden="true" />
                    Pausar por Viaje
                  </button>
                )}

                <button
                  type="button"
                  disabled={procesando}
                  onClick={() => void ejecutarAccion('extender_vigencia', 15)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-gold-400/40 bg-gold-400/10 px-3 text-xs font-bold text-gold-300"
                >
                  <CalendarClock className="h-4 w-4" aria-hidden="true" />
                  Extender +15d
                </button>

                <a
                  href={generarUrlWhatsAppTiquetera(
                    tiquetera.titularTelefono,
                    generarMensajeTiqueteraWhatsApp(tiquetera, negocioNombre)
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 text-xs font-bold text-emerald-300"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Enviar Tarjeta WhatsApp
                </a>

                <button
                  type="button"
                  disabled={procesando}
                  onClick={() => void ejecutarAccion('anular')}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-950/30 px-3 text-xs font-bold text-red-300 ml-auto"
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  Anular
                </button>
              </div>
              {error && (
                <p role="alert" className="text-xs font-semibold text-red-300">
                  {error}
                </p>
              )}
            </div>
          )}

          {/* Lista de movimientos */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                Movimientos Inmutables ({movsTiquetera.length})
              </h3>
              {movsTiquetera.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportarCsv}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 text-xs font-bold text-neutral-200"
                >
                  <Download className="h-3.5 w-3.5 text-gold-400" aria-hidden="true" />
                  CSV
                </button>
              )}
            </div>

            {movsTiquetera.length === 0 ? (
              <p className="rounded-xl border border-dashed border-neutral-800 p-6 text-center text-xs text-neutral-500">
                Sin movimientos registrados aún.
              </p>
            ) : (
              <div className="space-y-2">
                {movsTiquetera.map((mov) => {
                  const esCarga = mov.tipo === 'emision' || mov.tipo === 'renovacion';
                  const fecha = parseFechaTiquetera(mov.fecha);
                  return (
                    <div
                      key={mov.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-950 p-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${
                            esCarga
                              ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400'
                              : 'border-amber-500/30 bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {esCarga ? (
                            <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-white capitalize">
                            {mov.tipo.replace('_', ' ')} ·{' '}
                            <span className="font-mono text-gold-400">
                              {mov.codigoComprobante}
                            </span>
                          </p>
                          <p className="text-[11px] text-neutral-400 truncate">
                            {fecha
                              ? fecha.toLocaleString('es-CO', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : mov.fechaIso}
                            {mov.canal ? ` · ${mov.canal}` : ''}
                            {mov.notas ? ` · ${mov.notas}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`font-display font-black ${
                            esCarga ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {mov.creditosCantidad > 0
                            ? `${esCarga ? '+' : '-'}${mov.creditosCantidad} com.`
                            : 'Estado'}
                        </p>
                        <p className="text-[10px] text-neutral-500">
                          Disp: {mov.creditosResultantes}
                          {mov.montoCOP > 0 ? ` · ${formatCOP(mov.montoCOP)}` : ''}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </StorefrontDialog>
  );
}
