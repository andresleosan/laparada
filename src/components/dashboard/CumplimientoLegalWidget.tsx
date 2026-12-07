import { Link, useInRouterContext } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bug,
  FileCheck2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { ResumenCumplimientoLegal } from '@/types/cumplimiento';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { SEMAFORO_CUMPLIMIENTO_META } from '@/utils/cumplimientoUtils';

export interface CumplimientoLegalWidgetProps {
  resumen: ResumenCumplimientoLegal;
  loading: boolean;
  error: string | null;
  onReintentar: () => void;
}

export function CumplimientoLegalWidget({
  resumen,
  loading,
  error,
  onReintentar,
}: CumplimientoLegalWidgetProps) {
  const hasRouter = useInRouterContext();

  if (loading) {
    return (
      <Card className="space-y-3 border-neutral-800 bg-neutral-900/90 p-5">
        <Skeleton className="h-6 w-52" />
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
          <span>No pudimos consultar Cumplimiento Legal</span>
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
    resumen.estadoGlobal === 'riesgo_sancion'
      ? 'no-disponible'
      : resumen.estadoGlobal === 'atencion_requerida'
      ? 'pendiente'
      : 'entregado';

  const badgeLabel =
    resumen.estadoGlobal === 'riesgo_sancion'
      ? `Riesgo · ${resumen.scoreInspeccionPct}%`
      : resumen.estadoGlobal === 'atencion_requerida'
      ? `Atención · ${resumen.scoreInspeccionPct}%`
      : `Apto · ${resumen.scoreInspeccionPct}%`;

  const fumMeta = SEMAFORO_CUMPLIMIENTO_META[resumen.semaforoFumigacion];

  return (
    <Card className="space-y-4 border-neutral-800 bg-neutral-900/90 p-5">
      <div className="flex items-center justify-between gap-2 border-b border-neutral-800 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          {resumen.estadoGlobal === 'apto_inspeccion' ? (
            <ShieldCheck
              className="h-5 w-5 shrink-0 text-emerald-400"
              aria-hidden="true"
            />
          ) : (
            <ShieldAlert
              className={`h-5 w-5 shrink-0 ${
                resumen.estadoGlobal === 'riesgo_sancion'
                  ? 'text-red-400'
                  : 'text-amber-400'
              }`}
              aria-hidden="true"
            />
          )}
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-white">
              Cumplimiento Legal &amp; Carnets
            </h2>
            <p className="text-[11px] text-neutral-400">
              {resumen.documentosVigentesCount}/{resumen.totalDocumentos} permisos vigentes ·{' '}
              {resumen.totalVencidosGlobal} vencido(s)
            </p>
          </div>
        </div>

        <Badge variant={badgeVariant} className="shrink-0 text-[10px] font-bold">
          {badgeLabel}
        </Badge>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-2.5">
          <div className="flex items-center gap-1 text-[10px] uppercase text-neutral-400">
            <FileCheck2 className="h-3 w-3 text-gold-400" aria-hidden="true" />
            <span>Vencen ≤30d</span>
          </div>
          <p className="mt-1 font-display text-sm font-black text-amber-300">
            {resumen.totalCriticos15dGlobal + resumen.totalProximos30dGlobal}
          </p>
        </div>

        <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-2.5">
          <div className="flex items-center gap-1 text-[10px] uppercase text-neutral-400">
            <Bug className="h-3 w-3 text-amber-400" aria-hidden="true" />
            <span>Plagas</span>
          </div>
          <p className={`mt-1 font-display text-sm font-black ${fumMeta.textClass}`}>
            {fumMeta.shortLabel}
          </p>
        </div>

        <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-2.5">
          <div className="flex items-center gap-1 text-[10px] uppercase text-neutral-400">
            <Award className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            <span>Carnets</span>
          </div>
          <p className="mt-1 font-display text-sm font-black text-white">
            {resumen.carnetsVigentesCount}/{resumen.totalCarnetsActivos}
          </p>
        </div>
      </div>

      {hasRouter ? (
        <Link
          to="/cumplimiento"
          className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-gold-400/30 bg-gold-400/10 px-3.5 text-xs font-bold text-gold-300 transition hover:bg-gold-400/20"
        >
          <span>Abrir Carpeta de Cumplimiento Legal</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : (
        <a
          href="/cumplimiento"
          className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-gold-400/30 bg-gold-400/10 px-3.5 text-xs font-bold text-gold-300 transition hover:bg-gold-400/20"
        >
          <span>Abrir Carpeta de Cumplimiento Legal</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      )}
    </Card>
  );
}
