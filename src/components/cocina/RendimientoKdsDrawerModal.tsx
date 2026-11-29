import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  Gauge,
  X,
} from 'lucide-react';
import type { ResumenRendimientoTurnoKds } from '@/types';
import { StorefrontDialog } from '@/components/storefront/StorefrontDialog';
import { formatearMinutosLegibles } from '@/utils/tiemposServicioUtils';

export interface RendimientoKdsDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
  resumen: ResumenRendimientoTurnoKds;
}

export function RendimientoKdsDrawerModal({
  isOpen,
  onClose,
  resumen,
}: RendimientoKdsDrawerModalProps) {
  if (!isOpen) return null;

  const slaBadgeClass =
    resumen.estadoSla === 'critico'
      ? 'border-red-500/50 bg-red-500/20 text-red-200'
      : resumen.estadoSla === 'atencion'
      ? 'border-amber-500/50 bg-amber-500/20 text-amber-200'
      : resumen.estadoSla === 'optimo'
      ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
      : 'border-neutral-700 bg-neutral-800 text-neutral-300';

  return (
    <StorefrontDialog
      labelledBy="rendimiento-kds-title"
      onClose={onClose}
      onBackdropClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-amber-500/35 bg-neutral-950 text-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-neutral-800 bg-neutral-900/90 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-400">
              <Gauge className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="rendimiento-kds-title"
                  className="font-display text-lg font-black text-white"
                >
                  Rendimiento KDS del Turno (SLA en Vivo)
                </h2>
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${slaBadgeClass}`}>
                  {resumen.tasaSlaCocinaPct !== null
                    ? `SLA ${resumen.tasaSlaCocinaPct}%`
                    : 'Sin comandas cerradas hoy'}
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Tiempos reales de preparación por estación y detección inmediata de cuellos de botella
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar rendimiento KDS"
            className="grid h-11 w-11 place-items-center rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-300 hover:bg-neutral-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* 4 KPIs del turno */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                <Clock className="h-3 w-3 text-amber-400" aria-hidden="true" />
                Prom. Cocina Hoy
              </span>
              <span className="mt-1 block font-display text-xl font-black text-white">
                {formatearMinutosLegibles(resumen.tiempoPromedioCocinaMin)}
              </span>
            </div>

            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3">
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Cumplimiento SLA
              </span>
              <span className="mt-1 block font-display text-xl font-black text-emerald-300">
                {resumen.tasaSlaCocinaPct !== null ? `${resumen.tasaSlaCocinaPct}%` : '--'}
              </span>
            </div>

            <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                <Flame className="h-3 w-3 text-orange-400" aria-hidden="true" />
                Sacadas Hoy
              </span>
              <span className="mt-1 block font-display text-xl font-black text-white">
                {resumen.comandasCompletadasHoy}
              </span>
            </div>

            <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-3">
              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-red-300">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                Activas Excedidas
              </span>
              <span className="mt-1 block font-display text-xl font-black text-red-300">
                {resumen.activasSobreObjetivo}{' '}
                <span className="text-xs font-normal text-neutral-400">
                  / {resumen.comandasActivas}
                </span>
              </span>
            </div>
          </div>

          {/* Desglose por estación */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300">
              Desempeño por Estación de Cocina
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {resumen.rendimientoEstaciones.map((est) => {
                const estadoColor =
                  est.estado === 'cuello_botella'
                    ? 'border-red-500/50 bg-red-950/20'
                    : est.estado === 'atencion'
                    ? 'border-amber-500/40 bg-amber-950/15'
                    : est.estado === 'optimo'
                    ? 'border-emerald-500/35 bg-emerald-950/15'
                    : 'border-neutral-800 bg-neutral-900/70';

                return (
                  <div
                    key={est.estacion}
                    className={`rounded-xl border p-3.5 ${estadoColor}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">
                        <span aria-hidden="true">{est.emoji} </span>
                        {est.shortLabel}
                      </span>
                      <span className="font-mono text-xs font-bold text-neutral-200">
                        {est.tasaCumplimientoSlaPct !== null
                          ? `SLA ${est.tasaCumplimientoSlaPct}%`
                          : 'Sin datos'}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-neutral-400">
                      <span>
                        Prom:{' '}
                        <strong className="text-white">
                          {formatearMinutosLegibles(est.tiempoPromedioMin)}
                        </strong>
                      </span>
                      <span>Obj: {est.tiempoObjetivoPromedioMin}m</span>
                      <span>{est.comandasCount} cmd</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cuellos de botella */}
          {resumen.cuellosBotella.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Alertas y Cuellos de Botella Detectados
              </h3>
              <div className="space-y-2">
                {resumen.cuellosBotella.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-white">{c.titulo}</span>
                      <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                        {c.metricaClave}
                      </span>
                    </div>
                    <p className="mt-1 text-neutral-300">{c.descripcion}</p>
                    <p className="mt-1 text-amber-300">Acción: {c.accionSugerida}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-4 py-3 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {resumen.comandasCompletadasHoy > 0
                  ? 'Todas las estaciones operan dentro de su tiempo objetivo sin cuellos de botella críticos.'
                  : 'Cuando salgan las primeras comandas del turno verás aquí las métricas reales por estación.'}
              </span>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <Link
              to="/reportes#tiempos-servicio"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-gold-400/50 bg-gold-400/15 px-4 text-xs font-bold text-gold-300 hover:bg-gold-400/25"
            >
              <span>Ver Mapa de Calor Histórico y Refuerzos</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </StorefrontDialog>
  );
}
