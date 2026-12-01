import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  Flame,
  MessageCircle,
  Utensils,
} from 'lucide-react';
import type {
  ItemListaDiariaCocina,
  ResumenListaDiariaCocina,
  TiqueteraDigital,
} from '@/types';
import {
  generarListaDiariaCocinaTexto,
  generarUrlWhatsAppTiquetera,
  getEtiquetaEntregaHabitual,
} from '@/utils/tiqueterasUtils';
import { createToast } from '@/components/ui/Toast';

interface ListaDiariaCocinaViewProps {
  items: ItemListaDiariaCocina[];
  resumen: ResumenListaDiariaCocina;
  negocioNombre: string;
  telefonoNegocio?: string;
  procesando?: boolean;
  onServirYRedimir: (
    tiquetera: TiqueteraDigital,
    enviarComandaKds: boolean
  ) => Promise<void>;
}

export function ListaDiariaCocinaView({
  items,
  resumen,
  negocioNombre,
  telefonoNegocio,
  procesando = false,
  onServirYRedimir,
}: ListaDiariaCocinaViewProps) {
  const [filtro, setFiltro] = useState<'todos' | 'pendientes' | 'servidos'>('todos');
  const [enviarKds, setEnviarKds] = useState(true);
  const [copiado, setCopiado] = useState(false);

  const itemsFiltrados = useMemo(() => {
    if (filtro === 'pendientes') return items.filter((i) => !i.servidoHoy);
    if (filtro === 'servidos') return items.filter((i) => i.servidoHoy);
    return items;
  }, [items, filtro]);

  const textoLista = useMemo(
    () => generarListaDiariaCocinaTexto(items, resumen, negocioNombre),
    [items, resumen, negocioNombre]
  );

  const handleCopiar = async () => {
    try {
      await navigator.clipboard.writeText(textoLista);
      setCopiado(true);
      createToast('Lista diaria de cocina copiada al portapapeles', 'success');
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      createToast('No se pudo copiar la lista diaria', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* KPIs del día */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-neutral-800 bg-neutral-900/90 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            Esperados Hoy ({resumen.fechaIso})
          </p>
          <p className="font-display text-2xl font-black text-white mt-1">
            {resumen.totalEsperadas}
          </p>
          <p className="text-[11px] text-neutral-400">
            Salón: {resumen.enSalon} · Llevar: {resumen.paraLlevar} · Dom: {resumen.aDomicilio}
          </p>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
            Pendientes por Servir
          </p>
          <p className="font-display text-2xl font-black text-amber-400 mt-1">
            {resumen.totalPendientesHoy}
          </p>
          <p className="text-[11px] text-amber-200/80">Comensales sin redimir hoy</p>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            Servidos Hoy
          </p>
          <p className="font-display text-2xl font-black text-emerald-400 mt-1">
            {resumen.totalServidasHoy}
          </p>
          <p className="text-[11px] text-emerald-200/80">Créditos descontados en el turno</p>
        </div>

        <div className="rounded-xl border border-neutral-800 bg-neutral-900/90 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            Notas Cocina & Renovar
          </p>
          <p className="font-display text-2xl font-black text-gold-400 mt-1">
            {resumen.conPreferenciasEspeciales}
          </p>
          <p className="text-[11px] text-neutral-400">
            {resumen.porRenovar} con ≤ 3 comidas o por vencer
          </p>
        </div>
      </div>

      {/* Controles operativos */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between rounded-2xl border border-neutral-800 bg-neutral-900/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'todos', label: `Todos (${items.length})` },
              { id: 'pendientes', label: `Pendientes (${resumen.totalPendientesHoy})` },
              { id: 'servidos', label: `Servidos (${resumen.totalServidasHoy})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filtro === f.id}
              onClick={() => setFiltro(f.id)}
              className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                filtro === f.id
                  ? 'border-gold-400 bg-gold-400/20 text-gold-300'
                  : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}

          <label className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs font-semibold text-neutral-200 cursor-pointer">
            <input
              type="checkbox"
              checked={enviarKds}
              onChange={(e) => setEnviarKds(e.target.checked)}
              className="h-4 w-4 accent-amber-400"
            />
            <Flame className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            Despachar comanda a KDS al servir
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopiar()}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-800 px-3.5 text-xs font-bold text-neutral-200 hover:bg-neutral-700"
          >
            {copiado ? (
              <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4 text-gold-400" aria-hidden="true" />
            )}
            Copiar Lista
          </button>

          <a
            href={generarUrlWhatsAppTiquetera(telefonoNegocio, textoLista)}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-black text-base-dark hover:bg-emerald-400"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            Enviar Lista a Cocina WhatsApp
          </a>
        </div>
      </div>

      {/* Listado operativo */}
      {itemsFiltrados.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-800 bg-neutral-900/50 p-10 text-center space-y-2">
          <ChefHat className="mx-auto h-10 w-10 text-neutral-600" aria-hidden="true" />
          <h3 className="font-display text-base font-bold text-white">
            Sin almuerzos programados en este filtro
          </h3>
          <p className="text-xs text-neutral-400">
            Las tiqueteras activas con horario y días habituales aparecerán aquí automáticamente cada mañana.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {itemsFiltrados.map((item) => (
            <div
              key={item.tiquetera.id}
              className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border p-4 transition-colors ${
                item.servidoHoy
                  ? 'border-emerald-500/30 bg-emerald-950/15'
                  : 'border-neutral-800 bg-neutral-900/90'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-950 px-2 py-0.5 font-mono text-xs font-bold text-gold-400">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {item.horarioHabitual}
                  </span>
                  <span className="text-sm font-bold text-white">
                    {item.tiquetera.titularNombre}
                  </span>
                  <span className="font-mono text-[11px] text-neutral-400">
                    {item.tiquetera.codigo}
                  </span>
                  <span className="rounded-full border border-neutral-700 bg-neutral-800 px-2 py-0.5 text-[10px] font-bold text-neutral-200">
                    {getEtiquetaEntregaHabitual(item.modalidadEntrega)}
                  </span>
                  {item.servidoHoy && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Servido hoy ({item.creditosRedimidosHoy}x)
                    </span>
                  )}
                </div>

                <p className="text-xs text-neutral-400">
                  {item.tiquetera.nombrePlan} · Restan{' '}
                  <strong
                    className={
                      item.tiquetera.creditosDisponibles <= 3
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }
                  >
                    {item.tiquetera.creditosDisponibles}
                  </strong>{' '}
                  comida(s)
                  {item.tiquetera.empresa ? ` · ${item.tiquetera.empresa}` : ''}
                  {item.modalidadEntrega === 'domicilio' && item.tiquetera.direccionHabitual
                    ? ` · Dir: ${item.tiquetera.direccionHabitual}`
                    : ''}
                </p>

                {item.preferencias && (
                  <p className="inline-block rounded-lg border border-amber-500/40 bg-amber-950/30 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
                    Preferencias cocina: {item.preferencias}
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={procesando || !item.evaluacion.puedeRedimir}
                onClick={() => void onServirYRedimir(item.tiquetera, enviarKds)}
                className={`min-h-[44px] shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-black transition-colors disabled:opacity-40 ${
                  item.servidoHoy
                    ? 'border border-emerald-500/40 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-900/40'
                    : 'bg-gold-400 text-base-dark hover:bg-gold-500'
                }`}
              >
                <Utensils className="h-4 w-4" aria-hidden="true" />
                {item.servidoHoy ? 'Redimir Otro (-1)' : 'Servir / Redimir (-1)'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
