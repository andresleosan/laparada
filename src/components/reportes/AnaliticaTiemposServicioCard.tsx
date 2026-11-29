import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  Gauge,
  MessageCircle,
  ShieldAlert,
  Timer,
  Users,
} from 'lucide-react';
import type { AnaliticaTiemposServicio } from '@/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatCOP } from '@/utils/formatCOP';
import { ESTACIONES_COCINA_META } from '@/utils/estacionesCocinaUtils';
import {
  construirUrlWhatsAppTiemposServicio,
  formatearMinutosLegibles,
} from '@/utils/tiemposServicioUtils';
import { MapaCalorHorasPico } from './MapaCalorHorasPico';

export interface AnaliticaTiemposServicioCardProps {
  analitica: AnaliticaTiemposServicio;
  nombreNegocio: string;
  onExportarCsv: () => void;
}

type TabAnaliticaTiempos = 'mapa_calor' | 'estaciones' | 'cuellos_refuerzo';

const SALUD_SLA_META = {
  optimo: {
    label: 'SLA Óptimo',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  atencion: {
    label: 'SLA en Atención',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  critico: {
    label: 'SLA Crítico',
    badgeClass: 'border-red-500/40 bg-red-500/15 text-red-300',
  },
  sin_datos: {
    label: 'Sin mediciones KDS',
    badgeClass: 'border-neutral-700 bg-neutral-800 text-neutral-300',
  },
};

export function AnaliticaTiemposServicioCard({
  analitica,
  nombreNegocio,
  onExportarCsv,
}: AnaliticaTiemposServicioCardProps) {
  const [tab, setTab] = useState<TabAnaliticaTiempos>('mapa_calor');

  const hayActividad =
    analitica.totalVentasAnalizadas > 0 || analitica.totalComandasAnalizadas > 0;
  const salud = SALUD_SLA_META[analitica.estadoSaludSla];
  const urlWhatsApp = construirUrlWhatsAppTiemposServicio(analitica, nombreNegocio);

  return (
    <Card
      id="tiempos-servicio"
      className="space-y-5 rounded-2xl border border-neutral-800 bg-neutral-900/90 p-5"
    >
      {/* Cabecera */}
      <div className="flex flex-col gap-3 border-b border-neutral-800/80 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
            <Gauge className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-white">
                Tiempos de Servicio, Mapa de Calor (Día × Hora) &amp; Rendimiento KDS
              </h2>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${salud.badgeClass}`}
              >
                {analitica.tasaCumplimientoSlaCocinaPct !== null
                  ? `${salud.label} · ${analitica.tasaCumplimientoSlaCocinaPct}%`
                  : salud.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-neutral-400">
              Análisis de {analitica.etiquetaPeriodo} · {analitica.totalVentasAnalizadas} ventas y{' '}
              {analitica.totalComandasAnalizadas} comandas KDS / despacho
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={onExportarCsv}
            disabled={!hayActividad}
            aria-label="Exportar analítica de tiempos de servicio y horas pico a CSV"
            className="min-h-[44px] gap-1.5 text-xs font-semibold text-neutral-200 hover:border-emerald-400 hover:text-white"
          >
            <Download className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Exportar Tiempos (.csv)</span>
          </Button>

          {hayActividad && (
            <a
              href={urlWhatsApp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Compartir resumen de tiempos de servicio por WhatsApp"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-500/25"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
          )}

          <Link
            to="/cocina"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-gold-400 hover:text-gold-300"
          >
            <span>Abrir KDS</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {!hayActividad ? (
        <EmptyState
          icon={Clock}
          title="Sin actividad operativa en este período"
          description="Registra ventas en POS, Storefront o comandas en Cocina KDS para visualizar el mapa de calor de horas pico, tiempos por estación y recomendaciones de refuerzo."
        />
      ) : (
        <>
          {/* 4 KPIs Principales */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-3.5">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                <Timer className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                Prom. Cocina KDS
              </span>
              <span className="mt-1 block font-display text-xl font-bold text-white">
                {formatearMinutosLegibles(analitica.tiempoCocinaPromedioMin)}
              </span>
              <span className="mt-0.5 block text-[11px] text-neutral-400">
                P90: {formatearMinutosLegibles(analitica.tiempoCocinaP90Min)} · Obj:{' '}
                {analitica.tiempoObjetivoPromedioMin}m
              </span>
            </div>

            <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/15 p-3.5">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Cumplimiento SLA
              </span>
              <span className="mt-1 block font-display text-xl font-bold text-emerald-300">
                {analitica.tasaCumplimientoSlaCocinaPct !== null
                  ? `${analitica.tasaCumplimientoSlaCocinaPct}%`
                  : '--'}
              </span>
              <span className="mt-0.5 block text-[11px] text-neutral-400">
                {analitica.comandasEnSla} en SLA · {analitica.comandasExcedidas} excedidas
              </span>
            </div>

            <div className="rounded-xl border border-sky-500/20 bg-sky-950/15 p-3.5">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Ciclo Total / Despacho
              </span>
              <span className="mt-1 block font-display text-xl font-bold text-white">
                {formatearMinutosLegibles(analitica.tiempoCicloTotalPromedioMin)}
              </span>
              <span className="mt-0.5 block text-[11px] text-neutral-400">
                Cola: {formatearMinutosLegibles(analitica.tiempoEsperaColaPromedioMin)} · Despacho:{' '}
                {formatearMinutosLegibles(analitica.tiempoDespachoPromedioMin)}
              </span>
            </div>

            <div className="rounded-xl border border-gold-400/25 bg-gold-400/10 p-3.5">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gold-300">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                Hora Pico Principal
              </span>
              <span className="mt-1 block font-display text-xl font-bold text-gold-300">
                {analitica.horaPicoPrincipal
                  ? `${analitica.horaPicoPrincipal.diaCorto} ${analitica.horaPicoPrincipal.horaLabel}`
                  : '--'}
              </span>
              <span className="mt-0.5 block text-[11px] text-neutral-300">
                {analitica.horaPicoPrincipal
                  ? `${analitica.horaPicoPrincipal.ordenes} pedidos · ${formatCOP(analitica.horaPicoPrincipal.ingresosCOP)}`
                  : 'Sin franja pico'}
              </span>
            </div>
          </div>

          {/* Pestañas táctiles */}
          <div
            className="flex flex-wrap items-center gap-2 border-b border-neutral-800 pb-3"
            role="tablist"
            aria-label="Vistas de analítica de tiempos de servicio"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'mapa_calor'}
              aria-pressed={tab === 'mapa_calor'}
              onClick={() => setTab('mapa_calor')}
              className={`min-h-[44px] rounded-xl border px-4 text-xs font-bold transition-colors ${
                tab === 'mapa_calor'
                  ? 'border-gold-400 bg-gold-400/20 text-gold-300'
                  : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
              }`}
            >
              Mapa de Calor (Día × Hora)
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'estaciones'}
              aria-pressed={tab === 'estaciones'}
              onClick={() => setTab('estaciones')}
              className={`min-h-[44px] rounded-xl border px-4 text-xs font-bold transition-colors ${
                tab === 'estaciones'
                  ? 'border-gold-400 bg-gold-400/20 text-gold-300'
                  : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
              }`}
            >
              Estaciones y Productos ({analitica.rendimientoEstaciones.filter((e) => e.comandasCount > 0).length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'cuellos_refuerzo'}
              aria-pressed={tab === 'cuellos_refuerzo'}
              onClick={() => setTab('cuellos_refuerzo')}
              className={`min-h-[44px] rounded-xl border px-4 text-xs font-bold transition-colors ${
                tab === 'cuellos_refuerzo'
                  ? 'border-gold-400 bg-gold-400/20 text-gold-300'
                  : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
              }`}
            >
              Cuellos de Botella &amp; Refuerzos ({analitica.cuellosBotella.length + analitica.recomendacionesRefuerzo.length})
            </button>
          </div>

          {/* Contenido por pestaña */}
          {tab === 'mapa_calor' && (
            <div className="space-y-4">
              <MapaCalorHorasPico
                mapaCalor={analitica.mapaCalor}
                horasVisibles={analitica.horasVisibles}
                horaPicoPrincipal={analitica.horaPicoPrincipal}
              />

              {/* Día más fuerte y canales */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-4 text-xs">
                  <h3 className="font-bold uppercase tracking-wider text-neutral-300">
                    Día de Mayor Demanda
                  </h3>
                  {analitica.diaMasFuerte ? (
                    <div className="mt-2 flex items-center justify-between">
                      <div>
                        <p className="font-display text-lg font-bold text-white">
                          {analitica.diaMasFuerte.diaLabel}
                        </p>
                        <p className="text-neutral-400">
                          {analitica.diaMasFuerte.ordenes} pedido(s) acumulados en este día
                        </p>
                      </div>
                      <span className="font-display text-base font-bold text-gold-400">
                        {formatCOP(analitica.diaMasFuerte.ingresosCOP)}
                      </span>
                    </div>
                  ) : (
                    <p className="mt-2 text-neutral-500">Sin datos diarios suficientes.</p>
                  )}
                </div>

                <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-4 text-xs">
                  <h3 className="font-bold uppercase tracking-wider text-neutral-300">
                    Tiempos KDS por Canal de Pedido
                  </h3>
                  {analitica.distribucionPorCanal.length === 0 ? (
                    <p className="mt-2 text-neutral-500">
                      Sin comandas KDS/domicilio registradas en el período.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-1.5">
                      {analitica.distribucionPorCanal.map((ch) => (
                        <div
                          key={ch.canal}
                          className="flex items-center justify-between rounded-lg bg-neutral-900/90 px-3 py-1.5"
                        >
                          <span className="font-semibold text-neutral-200">
                            {ch.canal} ({ch.comandas})
                          </span>
                          <span className="font-mono text-neutral-300">
                            {formatearMinutosLegibles(ch.tiempoPromedioMin)} ·{' '}
                            {ch.tasaSlaPct !== null ? `SLA ${ch.tasaSlaPct}%` : 'Sin SLA'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'estaciones' && (
            <div className="space-y-5">
              {/* Tarjetas por estación */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {analitica.rendimientoEstaciones.map((est) => {
                  const estStyle =
                    est.estado === 'cuello_botella'
                      ? 'border-red-500/45 bg-red-950/15'
                      : est.estado === 'atencion'
                      ? 'border-amber-500/40 bg-amber-950/15'
                      : est.estado === 'optimo'
                      ? 'border-emerald-500/35 bg-emerald-950/15'
                      : 'border-neutral-800 bg-neutral-950/70';

                  return (
                    <div key={est.estacion} className={`rounded-xl border p-3.5 ${estStyle}`}>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">
                          <span aria-hidden="true">{est.emoji} </span>
                          {est.shortLabel}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-neutral-300">
                          {est.tasaCumplimientoSlaPct !== null
                            ? `${est.tasaCumplimientoSlaPct}%`
                            : '--'}
                        </span>
                      </div>
                      <p className="mt-2 font-display text-lg font-bold text-white">
                        {formatearMinutosLegibles(est.tiempoPromedioMin)}
                      </p>
                      <p className="text-[11px] text-neutral-400">
                        Obj: {est.tiempoObjetivoPromedioMin}m · P90:{' '}
                        {formatearMinutosLegibles(est.tiempoP90Min)}
                      </p>
                      <p className="mt-1 text-[11px] text-neutral-400">
                        {est.comandasCount} cmd · {est.unidadesTotal} uds
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Rendimiento por producto */}
              <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-200">
                    Top Productos por Desviación y Demanda en Cocina
                  </h3>
                  <span className="text-[11px] text-neutral-400">
                    Muestra brecha frente al tiempo objetivo configurado
                  </span>
                </div>

                {analitica.rendimientoProductos.length === 0 ? (
                  <p className="py-4 text-xs text-neutral-500">
                    Sin productos medidos en comandas KDS durante este período.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-neutral-800 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                          <th className="py-2 pr-3">Producto / Combo</th>
                          <th className="py-2 pr-3">Estación</th>
                          <th className="py-2 pr-3 text-right">Uds</th>
                          <th className="py-2 pr-3 text-right">Prom.</th>
                          <th className="py-2 pr-3 text-right">Objetivo</th>
                          <th className="py-2 text-right">SLA</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-800/70">
                        {analitica.rendimientoProductos.map((prod) => (
                          <tr key={prod.referenciaKey} className="hover:bg-neutral-900/50">
                            <td className="py-2.5 pr-3 font-semibold text-white">
                              <div className="flex items-center gap-2">
                                <span>{prod.nombre}</span>
                                {prod.esCuelloBotella && (
                                  <span className="rounded-full border border-red-500/40 bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-300">
                                    Cuello
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 text-neutral-300">
                              {ESTACIONES_COCINA_META[prod.estacion].emoji}{' '}
                              {ESTACIONES_COCINA_META[prod.estacion].shortLabel}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono text-neutral-200">
                              {prod.unidadesTotal}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono font-bold text-white">
                              {formatearMinutosLegibles(prod.tiempoPromedioMin)}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono text-neutral-400">
                              {prod.tiempoObjetivoMin}m
                            </td>
                            <td className="py-2.5 text-right font-mono font-bold text-emerald-300">
                              {prod.tasaCumplimientoSlaPct !== null
                                ? `${prod.tasaCumplimientoSlaPct}%`
                                : '--'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'cuellos_refuerzo' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Cuellos de botella */}
              <div className="space-y-3 rounded-xl border border-neutral-800 bg-neutral-950/70 p-4">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-200">
                    Cuellos de Botella Detectados
                  </h3>
                </div>

                {analitica.cuellosBotella.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Operación fluida: no se detectaron cuellos de botella críticos en este período.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {analitica.cuellosBotella.map((cuello) => {
                      const severidadClass =
                        cuello.severidad === 'critica'
                          ? 'border-red-500/45 bg-red-950/20'
                          : cuello.severidad === 'alta'
                          ? 'border-amber-500/40 bg-amber-950/20'
                          : 'border-neutral-700 bg-neutral-900/80';

                      return (
                        <div
                          key={cuello.id}
                          className={`rounded-xl border p-3 text-xs ${severidadClass}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 font-bold text-white">
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                              {cuello.titulo}
                            </span>
                            <span className="rounded-full bg-black/40 px-2 py-0.5 font-mono text-[11px] font-bold text-gold-300">
                              {cuello.metricaClave}
                            </span>
                          </div>
                          <p className="mt-1 text-neutral-300">{cuello.descripcion}</p>
                          <p className="mt-1.5 text-amber-300 font-medium">
                            Sugerencia: {cuello.accionSugerida}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recomendaciones de refuerzo de turno */}
              <div className="space-y-3 rounded-xl border border-neutral-800 bg-neutral-950/70 p-4">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-gold-400" aria-hidden="true" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-200">
                    Recomendación de Refuerzo de Turno
                  </h3>
                </div>

                {analitica.recomendacionesRefuerzo.length === 0 ? (
                  <p className="py-4 text-xs text-neutral-500">
                    Se requieren picos de demanda más marcados (≥ 2 pedidos/h sobre el promedio) para recomendar refuerzos de turno.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {analitica.recomendacionesRefuerzo.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-xl border border-gold-400/25 bg-gold-400/5 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-white">
                            {rec.diaLabel} · {rec.franjaLabel}
                          </span>
                          <span className="rounded-full border border-gold-400/40 bg-gold-400/15 px-2 py-0.5 font-mono text-[11px] font-bold text-gold-300">
                            {rec.factorSobrePromedio}x demanda
                          </span>
                        </div>
                        <p className="mt-1 font-semibold text-gold-300">{rec.rolSugerido}</p>
                        <p className="mt-0.5 text-neutral-300">{rec.motivo}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
