import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarRange,
  Download,
  MessageCircle,
  Package,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { ResultadoPronosticoDemanda } from '@/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { formatCOP } from '@/utils/formatCOP';
import { construirUrlWhatsAppPronostico } from '@/utils/pronosticoDemandaUtils';

export interface PronosticoDemandaReporteCardProps {
  pronostico: ResultadoPronosticoDemanda;
  nombreNegocio: string;
  onExportarCsv: () => void;
}

export function PronosticoDemandaReporteCard({
  pronostico,
  nombreNegocio,
  onExportarCsv,
}: PronosticoDemandaReporteCardProps) {
  const { resumen } = pronostico;
  const maxOrdenes = Math.max(
    1,
    ...pronostico.pronosticoSemanal.map((d) => d.ordenesProyectadas)
  );
  const urlWhatsApp = construirUrlWhatsAppPronostico(pronostico, nombreNegocio);
  const topInsumosComprar = pronostico.listaMercado
    .filter((i) => i.cantidadSugeridaComprar > 0)
    .slice(0, 5);

  return (
    <Card
      id="pronostico-demanda"
      className="space-y-5 rounded-2xl border border-neutral-800 bg-neutral-900/90 p-5"
    >
      <div className="flex flex-col gap-3 border-b border-neutral-800/80 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
            <CalendarRange className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-white">
                Pronóstico de Demanda Semanal &amp; Sugerencias de Compra
              </h2>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  resumen.direccionTendencia === 'creciente'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : resumen.direccionTendencia === 'decreciente'
                      ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                      : 'border-neutral-700 bg-neutral-800 text-neutral-300'
                }`}
              >
                Tendencia {resumen.tendenciaPct > 0 ? '+' : ''}
                {resumen.tendenciaPct}%
              </span>
            </div>
            <p className="mt-0.5 text-xs text-neutral-400">
              Proyección próximos 7 días (+{resumen.margenSeguridadPct}% margen) ·{' '}
              {resumen.totalVentasHistoricas} ventas analizadas
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={onExportarCsv}
            aria-label="Exportar pronóstico semanal y lista de mercado a CSV"
            className="min-h-[44px] gap-1.5 text-xs font-semibold text-neutral-200 hover:border-gold-400 hover:text-white"
          >
            <Download className="h-4 w-4 text-gold-400" aria-hidden="true" />
            <span>Exportar Pronóstico (.csv)</span>
          </Button>

          <a
            href={urlWhatsApp}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Compartir lista de mercado semanal por WhatsApp"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-500/25"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Lista por WhatsApp</span>
          </a>
        </div>
      </div>

      {/* KPIs compactos */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3.5">
          <span className="text-[11px] uppercase tracking-wider text-neutral-400 block">
            Pedidos Próximos 7d
          </span>
          <span className="font-display text-xl font-black text-white">
            {resumen.ordenesProyectadasHorizonte}
          </span>
          <span className="text-[11px] text-gold-400 block">
            {formatCOP(resumen.ingresosProyectadosHorizonteCOP)} est.
          </span>
        </div>

        <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3.5">
          <span className="text-[11px] uppercase tracking-wider text-neutral-400 block">
            Tendencia Ventas
          </span>
          <div className="flex items-center gap-1.5">
            {resumen.direccionTendencia === 'decreciente' ? (
              <TrendingDown className="h-4 w-4 text-rose-400" aria-hidden="true" />
            ) : (
              <TrendingUp className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            )}
            <span className="font-display text-xl font-black text-white">
              {resumen.tendenciaPct > 0 ? '+' : ''}
              {resumen.tendenciaPct}%
            </span>
          </div>
          <span className="text-[11px] text-neutral-400 block">
            {resumen.diaPicoProyectado
              ? `Pico: ${resumen.diaPicoProyectado.diaLabel}`
              : 'Sin día pico'}
          </span>
        </div>

        <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3.5">
          <span className="text-[11px] uppercase tracking-wider text-neutral-400 block">
            Presupuesto Insumos
          </span>
          <span className="font-display text-xl font-black text-gold-400">
            {formatCOP(resumen.presupuestoCompraTotalCOP)}
          </span>
          <span className="text-[11px] text-neutral-400 block">
            {resumen.insumosConDeficitCount} insumo(s) a reponer
          </span>
        </div>

        <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3.5">
          <span className="text-[11px] uppercase tracking-wider text-neutral-400 block">
            Sub-Recetas &amp; Críticos
          </span>
          <span className="font-display text-xl font-black text-white">
            {resumen.subRecetasARealizarCount} lotes
          </span>
          <span className="text-[11px] text-red-400 block">
            {resumen.insumosCriticosCount} insumo(s) críticos
          </span>
        </div>
      </div>

      {/* Proyección semanal en barras + Top insumos a comprar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300">
            Proyección Diaria (Próximos 7 Días)
          </h3>
          <div className="space-y-2">
            {pronostico.pronosticoSemanal.map((dia) => {
              const pct = Math.round((dia.ordenesProyectadas / maxOrdenes) * 100);
              return (
                <div key={dia.fechaIso} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-neutral-200 font-medium">
                      {dia.diaCorto} {dia.fechaIso.slice(5)}{' '}
                      {dia.esHoy && (
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-gold-400/20 text-gold-300 text-[10px] font-bold">
                          Hoy
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-neutral-300">
                      {dia.ordenesProyectadas} ped. · {formatCOP(dia.ingresosProyectadosCOP)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gold-400"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300">
            Top Insumos Sugeridos para Compra
          </h3>
          {topInsumosComprar.length === 0 ? (
            <p className="text-xs text-emerald-400 py-4">
              Stock actual cubre la proyección semanal de recetas.
            </p>
          ) : (
            <div className="space-y-2">
              {topInsumosComprar.map((it) => (
                <div
                  key={it.insumoId}
                  className="flex items-center justify-between text-xs p-2 rounded-lg bg-neutral-900 border border-neutral-800"
                >
                  <div className="min-w-0 pr-2">
                    <span className="font-semibold text-white block truncate">
                      {it.insumoNombre}
                    </span>
                    <span className="text-[11px] text-neutral-400">
                      {it.proveedorSugeridoNombre}
                      {it.esMejorProveedorComparado ? ' · ⭐ Mejor Precio' : ''}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-bold text-emerald-300 block">
                      +{it.cantidadSugeridaComprar} {it.unidad}
                    </span>
                    <span className="font-mono text-[11px] text-gold-400">
                      {formatCOP(it.subtotalEstimadoCOP)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Accesos rápidos a Inventario y Proveedores */}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <Link
          to="/inventario?tab=pronostico"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-800 px-4 text-xs font-bold text-white transition-colors hover:border-gold-400"
        >
          <Package className="h-4 w-4 text-gold-400" aria-hidden="true" />
          <span>Plan de Producción en Inventario</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>

        <Link
          to="/proveedores?tab=pronostico"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gold-400 px-4 text-xs font-black text-neutral-950 transition-colors hover:bg-gold-500"
        >
          <ShoppingCart className="h-4 w-4" aria-hidden="true" />
          <span>Emitir Órdenes en Proveedores</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </Card>
  );
}
