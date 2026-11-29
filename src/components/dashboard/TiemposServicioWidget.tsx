import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Flame,
  Gauge,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { AnaliticaTiemposServicio } from '@/types';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatearMinutosLegibles } from '@/utils/tiemposServicioUtils';

export interface TiemposServicioWidgetProps {
  analitica: AnaliticaTiemposServicio;
  loading: boolean;
  error: string | null;
  onReintentar: () => void;
}

export function TiemposServicioWidget({
  analitica,
  loading,
  error,
  onReintentar,
}: TiemposServicioWidgetProps) {
  if (loading) {
    return (
      <Card className="space-y-3 border-neutral-800 bg-neutral-900/90 p-5">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="space-y-3 border-neutral-800 bg-neutral-900/90 p-5">
        <div className="flex items-center gap-2 text-sm font-bold text-amber-400">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>No pudimos cargar Tiempos de Servicio</span>
        </div>
        <p className="text-xs text-neutral-400">{error}</p>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={onReintentar}
          className="min-h-[44px] text-xs"
        >
          Reintentar consulta
        </Button>
      </Card>
    );
  }

  const badgeVariant =
    analitica.estadoSaludSla === 'critico'
      ? 'no-disponible'
      : analitica.estadoSaludSla === 'atencion'
      ? 'pendiente'
      : 'entregado';

  const badgeLabel =
    analitica.tasaCumplimientoSlaCocinaPct !== null
      ? `SLA ${analitica.tasaCumplimientoSlaCocinaPct}%`
      : 'Sin mediciones KDS';

  const cuelloPrincipal = analitica.cuellosBotella[0] ?? null;
  const refuerzoPrincipal = analitica.recomendacionesRefuerzo[0] ?? null;

  return (
    <Card className="space-y-4 border-neutral-800 bg-neutral-900/90 p-5">
      <div className="flex items-center justify-between gap-2 border-b border-neutral-800 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          {analitica.estadoSaludSla === 'critico' ? (
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
          ) : (
            <Gauge className="h-5 w-5 shrink-0 text-gold-400" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-white">
              Tiempos KDS &amp; Horas Pico
            </h2>
            <p className="text-[11px] text-neutral-400">
              {analitica.comandasConTiempoCocina} comanda(s) medidas ·{' '}
              {analitica.totalVentasAnalizadas} ventas
            </p>
          </div>
        </div>

        <Badge variant={badgeVariant} className="shrink-0 text-[10px] font-bold">
          {badgeLabel}
        </Badge>
      </div>

      {/* 3 Mini KPIs */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-2.5 text-center">
          <span className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase text-amber-300">
            <Clock className="h-3 w-3" aria-hidden="true" />
            Cocina Prom.
          </span>
          <span className="mt-0.5 block font-display text-lg font-bold text-white">
            {formatearMinutosLegibles(analitica.tiempoCocinaPromedioMin)}
          </span>
        </div>

        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-2.5 text-center">
          <span className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase text-emerald-300">
            SLA Cocina
          </span>
          <span className="mt-0.5 block font-display text-lg font-bold text-white">
            {analitica.tasaCumplimientoSlaCocinaPct !== null
              ? `${analitica.tasaCumplimientoSlaCocinaPct}%`
              : '--'}
          </span>
        </div>

        <div className="rounded-xl border border-gold-400/25 bg-gold-400/10 p-2.5 text-center">
          <span className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase text-gold-300">
            <Flame className="h-3 w-3" aria-hidden="true" />
            Hora Pico
          </span>
          <span className="mt-0.5 block font-display text-sm font-bold text-white sm:text-base">
            {analitica.horaPicoPrincipal
              ? `${analitica.horaPicoPrincipal.diaCorto} ${analitica.horaPicoPrincipal.horaLabel}`
              : '--'}
          </span>
        </div>
      </div>

      {cuelloPrincipal ? (
        <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 px-3 py-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-amber-200">{cuelloPrincipal.titulo}</span>
            <span className="font-mono text-[11px] font-bold text-amber-300">
              {cuelloPrincipal.metricaClave}
            </span>
          </div>
          <p className="mt-1 text-neutral-300">{cuelloPrincipal.accionSugerida}</p>
        </div>
      ) : refuerzoPrincipal ? (
        <div className="flex items-center gap-2 rounded-xl border border-gold-400/30 bg-gold-400/10 px-3 py-2.5 text-xs text-gold-200">
          <Users className="h-4 w-4 shrink-0 text-gold-400" aria-hidden="true" />
          <span>
            Refuerzo sugerido: <strong>{refuerzoPrincipal.diaLabel}</strong>{' '}
            {refuerzoPrincipal.franjaLabel} ({refuerzoPrincipal.rolSugerido})
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-300">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {analitica.comandasConTiempoCocina > 0
              ? 'Estaciones de cocina operando sin cuellos de botella críticos.'
              : 'Cuando salgan comandas en KDS verás aquí los tiempos reales y alertas.'}
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        <Link
          to="/reportes#tiempos-servicio"
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-gold-400/40 bg-gold-400/15 px-3 text-xs font-bold text-gold-300 hover:bg-gold-400/25"
        >
          <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ver Mapa de Calor</span>
        </Link>
        <Link
          to="/cocina"
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-800 px-3 text-xs font-semibold text-neutral-200 hover:border-gold-400 hover:text-white"
        >
          <span>Cocina KDS</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </Card>
  );
}
