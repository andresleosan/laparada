import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  History,
  MessageCircle,
  Phone,
  RefreshCw,
  Ticket,
  Utensils,
} from 'lucide-react';
import type { FilaTiquetera } from '@/types';
import { formatCOP } from '@/utils/formatCOP';
import { formatearTelefonoVisual } from '@/utils/clienteUtils';
import {
  getBadgeEstadoTiquetera,
  getEtiquetaEntregaHabitual,
  getEtiquetaModalidadTiquetera,
  parseFechaTiquetera,
} from '@/utils/tiqueterasUtils';

interface TiqueteraCardProps {
  fila: FilaTiquetera;
  procesando?: boolean;
  onRedimirUno: () => void;
  onRenovar: () => void;
  onVerHistorial: () => void;
  onWhatsApp: () => void;
}

export function TiqueteraCard({
  fila,
  procesando = false,
  onRedimirUno,
  onRenovar,
  onVerHistorial,
  onWhatsApp,
}: TiqueteraCardProps) {
  const { tiquetera, evaluacion, redimidaHoy } = fila;
  const badge = getBadgeEstadoTiquetera(evaluacion.estadoEfectivo);
  const disponiblePct = Math.min(100, Math.max(0, evaluacion.porcentajeDisponible));
  const fechaVenc = parseFechaTiquetera(tiquetera.fechaVencimiento);
  const fechaVencTexto = fechaVenc
    ? fechaVenc.toLocaleDateString('es-CO', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Vigente';

  const barColor =
    evaluacion.estadoEfectivo === 'anulada' ||
    evaluacion.estadoEfectivo === 'vencida'
      ? 'bg-red-500'
      : evaluacion.estadoEfectivo === 'por_renovar' ||
          evaluacion.estadoEfectivo === 'por_vencer'
        ? 'bg-amber-400'
        : evaluacion.estadoEfectivo === 'agotada'
          ? 'bg-sky-400'
          : 'bg-emerald-400';

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-neutral-800 bg-neutral-900/90 p-4 sm:p-5 shadow-lg transition-all hover:border-neutral-700">
      <div className="space-y-3.5">
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-gold-400/30 bg-gold-400/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-gold-300">
                <Ticket className="h-3 w-3" aria-hidden="true" />
                {getEtiquetaModalidadTiquetera(tiquetera.modalidad)}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${badge.badgeCls}`}
              >
                {badge.label}
              </span>
              {redimidaHoy && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-950/50 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Servido hoy
                </span>
              )}
            </div>

            <h3 className="mt-1.5 text-base font-bold text-white truncate">
              {tiquetera.titularNombre}
            </h3>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-400">
              <span className="font-mono font-bold text-gold-400">{tiquetera.codigo}</span>
              {tiquetera.titularTelefono && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3 text-neutral-500" aria-hidden="true" />
                  {formatearTelefonoVisual(tiquetera.titularTelefono)}
                </span>
              )}
              {tiquetera.empresa && (
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3 w-3 text-neutral-500" aria-hidden="true" />
                  {tiquetera.empresa}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onVerHistorial}
            aria-label={`Ver historial y tarjeta de ${tiquetera.codigo}`}
            title="Tarjeta digital e historial"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-neutral-800 bg-neutral-950 text-gold-400 hover:border-gold-400/50 hover:bg-neutral-800 transition-colors"
          >
            <History className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Plan y Créditos */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-950/80 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-neutral-200 truncate">
              {tiquetera.nombrePlan}
            </span>
            <span className="font-mono text-[11px] text-neutral-400 shrink-0">
              {formatCOP(tiquetera.valorUnitarioComidaCOP)}/comida
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-neutral-800/80">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Disponibles
              </p>
              <p
                className={`font-display text-xl font-black mt-0.5 ${
                  tiquetera.creditosDisponibles > 3
                    ? 'text-emerald-400'
                    : tiquetera.creditosDisponibles > 0
                      ? 'text-amber-400'
                      : 'text-neutral-400'
                }`}
              >
                {tiquetera.creditosDisponibles}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Consumidas
              </p>
              <p className="font-display text-lg font-bold text-white mt-0.5">
                {tiquetera.creditosConsumidos}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Plan Total
              </p>
              <p className="font-display text-lg font-bold text-gold-400 mt-0.5">
                {tiquetera.creditosTotales}
              </p>
            </div>
          </div>
        </div>

        {/* Barra de progreso */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-neutral-400">
            <span>Saldo restante: {evaluacion.porcentajeDisponible}%</span>
            <span>
              {getEtiquetaEntregaHabitual(tiquetera.modalidadEntregaHabitual)}
              {tiquetera.horarioAlmuerzoHabitual
                ? ` · ${tiquetera.horarioAlmuerzoHabitual}`
                : ''}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-800">
            <div
              className={`h-full rounded-full transition-all ${barColor}`}
              style={{ width: `${disponiblePct}%` }}
            />
          </div>
        </div>

        {tiquetera.preferenciasDieteticas && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-950/20 px-2.5 py-1.5 text-[11px] text-amber-200">
            <strong>Preferencias cocina:</strong> {tiquetera.preferenciasDieteticas}
          </p>
        )}

        {/* Vigencia */}
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
            evaluacion.estaVencida
              ? 'border-red-500/30 bg-red-950/30 text-red-200'
              : evaluacion.necesitaRecordatorioRenovacion
                ? 'border-amber-500/30 bg-amber-950/30 text-amber-200'
                : 'border-neutral-800 bg-neutral-950/60 text-neutral-300'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {evaluacion.estaVencida ? (
              <Clock className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
            ) : (
              <CalendarClock className="h-3.5 w-3.5 text-gold-400" aria-hidden="true" />
            )}
            <span>
              {evaluacion.estaVencida
                ? `Venció hace ${evaluacion.diasVencida} día(s)`
                : `Vence ${fechaVencTexto} (${evaluacion.diasParaVencer}d)`}
            </span>
          </span>
          <span className="font-mono text-[10px] text-neutral-400">
            {tiquetera.cantidadRenovaciones} renov.
          </span>
        </div>
      </div>

      {/* Acciones táctiles >= 44px */}
      <div className="mt-4 pt-3 border-t border-neutral-800 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={procesando || !evaluacion.puedeRedimir}
          onClick={onRedimirUno}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-gold-400 px-3 text-xs font-black text-base-dark hover:bg-gold-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Utensils className="h-4 w-4" aria-hidden="true" />
          Redimir 1 Comida
        </button>

        <button
          type="button"
          disabled={procesando || !evaluacion.puedeRenovar}
          onClick={onRenovar}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 text-xs font-bold text-emerald-300 hover:bg-emerald-900/40 transition-colors disabled:opacity-40"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Renovar Plan
        </button>

        <button
          type="button"
          onClick={onWhatsApp}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-neutral-950 px-3 text-xs font-bold text-emerald-300 hover:bg-emerald-950/30 transition-colors"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          {evaluacion.necesitaRecordatorioRenovacion ? 'Recordar WhatsApp' : 'WhatsApp Saldo'}
        </button>

        <button
          type="button"
          onClick={onVerHistorial}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-800 px-3 text-xs font-bold text-neutral-200 hover:bg-neutral-700 transition-colors"
        >
          <History className="h-4 w-4 text-gold-400" aria-hidden="true" />
          Tarjeta & Historial
        </button>
      </div>
    </article>
  );
}
