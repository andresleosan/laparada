import { useMemo, useState } from 'react';
import { Clock, Flame, ShoppingBag } from 'lucide-react';
import type { CeldaMapaCalor, MetricaMapaCalor } from '@/types';
import { formatCOP } from '@/utils/formatCOP';
import { ESTACIONES_COCINA_META } from '@/utils/estacionesCocinaUtils';
import { DIAS_SEMANA_META, formatearMinutosLegibles } from '@/utils/tiemposServicioUtils';

export interface MapaCalorHorasPicoProps {
  mapaCalor: CeldaMapaCalor[];
  horasVisibles: number[];
  horaPicoPrincipal: CeldaMapaCalor | null;
}

const METRICAS_OPCIONES: Array<{
  id: MetricaMapaCalor;
  label: string;
}> = [
  { id: 'ordenes', label: 'Pedidos' },
  { id: 'ingresos', label: 'Ingresos COP' },
  { id: 'tiempo_cocina', label: 'Tiempo Cocina' },
];

function obtenerClaseColorCelda(
  celda: CeldaMapaCalor,
  metrica: MetricaMapaCalor
): string {
  if (metrica === 'tiempo_cocina') {
    if (celda.tiempoCocinaPromedioMin === null) {
      return 'border-neutral-800/80 bg-neutral-900/60 text-neutral-600';
    }
    if (celda.tiempoCocinaPromedioMin >= 18 || celda.intensidadTiempo >= 0.8) {
      return 'border-red-500/60 bg-red-500/35 text-red-100';
    }
    if (celda.tiempoCocinaPromedioMin >= 12 || celda.intensidadTiempo >= 0.5) {
      return 'border-amber-500/50 bg-amber-500/35 text-amber-100';
    }
    return 'border-emerald-500/40 bg-emerald-500/25 text-emerald-100';
  }

  const intensidad =
    metrica === 'ordenes' ? celda.intensidadOrdenes : celda.intensidadIngresos;

  if (intensidad <= 0) {
    return 'border-neutral-800/80 bg-neutral-900/60 text-neutral-600';
  }
  if (intensidad >= 0.8) {
    return 'border-gold-400/80 bg-gold-400 text-black font-black shadow-sm shadow-gold-400/30';
  }
  if (intensidad >= 0.55) {
    return 'border-amber-400/60 bg-amber-500/75 text-black font-bold';
  }
  if (intensidad >= 0.3) {
    return 'border-amber-500/45 bg-amber-600/40 text-amber-100 font-semibold';
  }
  return 'border-amber-800/50 bg-amber-950/60 text-amber-300';
}

function obtenerTextoCelda(
  celda: CeldaMapaCalor,
  metrica: MetricaMapaCalor
): string {
  if (metrica === 'ordenes') {
    return celda.ordenes > 0 ? String(celda.ordenes) : '·';
  }
  if (metrica === 'ingresos') {
    if (celda.ingresosCOP <= 0) return '·';
    if (celda.ingresosCOP >= 1_000_000) {
      return `${(celda.ingresosCOP / 1_000_000).toFixed(1)}M`;
    }
    return `${Math.round(celda.ingresosCOP / 1000)}k`;
  }
  return celda.tiempoCocinaPromedioMin !== null
    ? `${Math.round(celda.tiempoCocinaPromedioMin)}m`
    : '·';
}

export function MapaCalorHorasPico({
  mapaCalor,
  horasVisibles,
  horaPicoPrincipal,
}: MapaCalorHorasPicoProps) {
  const [metrica, setMetrica] = useState<MetricaMapaCalor>('ordenes');
  const [celdaSeleccionadaKey, setCeldaSeleccionadaKey] = useState<string | null>(
    horaPicoPrincipal ? `${horaPicoPrincipal.diaIndex}-${horaPicoPrincipal.hora}` : null
  );

  const celdasMap = useMemo(() => {
    const map = new Map<string, CeldaMapaCalor>();
    for (const c of mapaCalor) {
      map.set(`${c.diaIndex}-${c.hora}`, c);
    }
    return map;
  }, [mapaCalor]);

  const celdaActiva = useMemo(() => {
    if (celdaSeleccionadaKey && celdasMap.has(celdaSeleccionadaKey)) {
      return celdasMap.get(celdaSeleccionadaKey) ?? null;
    }
    return horaPicoPrincipal;
  }, [celdaSeleccionadaKey, celdasMap, horaPicoPrincipal]);

  return (
    <div className="space-y-4">
      {/* Selector de métrica y leyenda */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Métrica del mapa de calor">
          {METRICAS_OPCIONES.map((op) => {
            const activo = metrica === op.id;
            return (
              <button
                key={op.id}
                type="button"
                aria-pressed={activo}
                onClick={() => setMetrica(op.id)}
                className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                  activo
                    ? 'border-gold-400 bg-gold-400/20 text-gold-300'
                    : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:border-neutral-700 hover:text-white'
                }`}
              >
                {op.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-neutral-400">
          <span>Menor</span>
          <span className="h-3.5 w-3.5 rounded border border-neutral-800 bg-neutral-900/60" aria-hidden="true" />
          <span className="h-3.5 w-3.5 rounded border border-amber-800/50 bg-amber-950/60" aria-hidden="true" />
          <span className="h-3.5 w-3.5 rounded border border-amber-500/45 bg-amber-600/40" aria-hidden="true" />
          <span className="h-3.5 w-3.5 rounded border border-amber-400/60 bg-amber-500/75" aria-hidden="true" />
          <span className="h-3.5 w-3.5 rounded border border-gold-400/80 bg-gold-400" aria-hidden="true" />
          <span>Mayor pico</span>
        </div>
      </div>

      {/* Matriz Día × Hora */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950/70 p-3">
        <div className="min-w-[680px] space-y-1.5">
          {/* Cabecera de horas */}
          <div
            className="grid items-center gap-1"
            style={{
              gridTemplateColumns: `52px repeat(${horasVisibles.length}, minmax(34px, 1fr))`,
            }}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Día
            </span>
            {horasVisibles.map((h) => (
              <span
                key={h}
                className="text-center font-mono text-[10px] font-bold text-neutral-400"
              >
                {String(h).padStart(2, '0')}h
              </span>
            ))}
          </div>

          {/* Filas por día de la semana */}
          {DIAS_SEMANA_META.map((dia) => (
            <div
              key={dia.diaIndex}
              className="grid items-center gap-1"
              style={{
                gridTemplateColumns: `52px repeat(${horasVisibles.length}, minmax(34px, 1fr))`,
              }}
            >
              <span className="text-xs font-bold text-neutral-300">{dia.corto}</span>
              {horasVisibles.map((hora) => {
                const key = `${dia.diaIndex}-${hora}`;
                const celda = celdasMap.get(key);
                if (!celda) return <span key={key} />;
                const seleccionada =
                  celdaActiva?.diaIndex === celda.diaIndex &&
                  celdaActiva?.hora === celda.hora;
                const colorClass = obtenerClaseColorCelda(celda, metrica);
                const texto = obtenerTextoCelda(celda, metrica);

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCeldaSeleccionadaKey(key)}
                    aria-pressed={seleccionada}
                    aria-label={`${celda.diaLabel} ${celda.horaLabel}: ${celda.ordenes} pedidos, ${formatCOP(celda.ingresosCOP)}, cocina ${formatearMinutosLegibles(celda.tiempoCocinaPromedioMin)}`}
                    className={`min-h-[36px] rounded-lg border px-1 text-[11px] font-mono transition-all hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-gold-400 ${colorClass} ${
                      seleccionada ? 'ring-2 ring-white ring-offset-1 ring-offset-neutral-950' : ''
                    }`}
                  >
                    {texto}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Inspector de celda seleccionada */}
      {celdaActiva && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-950/90 px-4 py-3 text-xs">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-gold-400" aria-hidden="true" />
            <div>
              <p className="font-bold text-white">
                {celdaActiva.diaLabel} · {celdaActiva.horaLabel} –{' '}
                {String(celdaActiva.hora).padStart(2, '0')}:59
              </p>
              <p className="text-[11px] text-neutral-400">
                {celdaActiva.estacionDominante
                  ? `Estación dominante: ${ESTACIONES_COCINA_META[celdaActiva.estacionDominante].emoji} ${ESTACIONES_COCINA_META[celdaActiva.estacionDominante].label}`
                  : 'Sin estación dominante registrada en esta franja'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1 text-neutral-200">
              <ShoppingBag className="h-3.5 w-3.5 text-gold-400" aria-hidden="true" />
              <strong>{celdaActiva.ordenes}</strong> pedido(s) · {celdaActiva.unidades} uds
            </span>
            <span className="font-mono font-bold text-gold-400">
              {formatCOP(celdaActiva.ingresosCOP)}
            </span>
            <span className="inline-flex items-center gap-1 text-neutral-300">
              <Clock className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Cocina:{' '}
              <strong className="text-white">
                {formatearMinutosLegibles(celdaActiva.tiempoCocinaPromedioMin)}
              </strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
