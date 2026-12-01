import { useMemo, useState } from 'react';
import { CheckCircle2, Search, Ticket, X } from 'lucide-react';
import type { EvaluacionRedencionTiquetera, TiqueteraDigital } from '@/types';
import { formatCOP } from '@/utils/formatCOP';
import { normalizarTelefono } from '@/utils/clienteUtils';
import {
  evaluarEstadoTiquetera,
  evaluarRedencionTiquetera,
  normalizarCodigoTiquetera,
} from '@/utils/tiqueterasUtils';

export interface SeleccionRedencionTiquetera {
  tiquetera: TiqueteraDigital;
  evaluacion: EvaluacionRedencionTiquetera;
  creditosARedimir: number;
  excedenteCOP: number;
}

interface RedimirTiqueteraSelectorProps {
  tiqueteras: TiqueteraDigital[];
  clienteId?: string;
  clienteTelefono?: string;
  seleccionActual: SeleccionRedencionTiquetera | null;
  disabled?: boolean;
  onAplicarTiquetera: (seleccion: SeleccionRedencionTiquetera | null) => void;
}

export function RedimirTiqueteraSelector({
  tiqueteras,
  clienteId,
  clienteTelefono,
  seleccionActual,
  disabled = false,
  onAplicarTiquetera,
}: RedimirTiqueteraSelectorProps) {
  const [entradaCodigo, setEntradaCodigo] = useState('');
  const [creditosInput, setCreditosInput] = useState(1);
  const [excedenteInput, setExcedenteInput] = useState('');
  const [mensajeError, setMensajeError] = useState('');

  const tiqueterasDisponibles = useMemo(
    () =>
      tiqueteras.filter((t) => {
        const ev = evaluarEstadoTiquetera(t);
        return ev.puedeRedimir && t.creditosDisponibles > 0;
      }),
    [tiqueteras]
  );

  const tiqueteraSugeridaCliente = useMemo(() => {
    const telNorm = clienteTelefono ? normalizarTelefono(clienteTelefono) : '';
    if (!clienteId && !telNorm) return null;
    return (
      tiqueterasDisponibles.find((t) => {
        if (clienteId && t.clienteId === clienteId) return true;
        if (telNorm && t.titularTelefono && normalizarTelefono(t.titularTelefono) === telNorm) {
          return true;
        }
        return false;
      }) || null
    );
  }, [tiqueterasDisponibles, clienteId, clienteTelefono]);

  const aplicarCandidata = (
    tiquetera: TiqueteraDigital,
    creditos: number = 1,
    excedenteCOP: number = 0
  ) => {
    const evalRed = evaluarRedencionTiquetera(tiquetera, creditos);
    if (!evalRed.valido) {
      setMensajeError(evalRed.motivoRechazo || 'No es posible redimir esta tiquetera.');
      return;
    }
    setMensajeError('');
    setCreditosInput(evalRed.creditosARedimir);
    onAplicarTiquetera({
      tiquetera,
      evaluacion: evalRed,
      creditosARedimir: evalRed.creditosARedimir,
      excedenteCOP: Math.max(0, Math.round(excedenteCOP || 0)),
    });
  };

  const handleBuscarPorCodigo = () => {
    const norm = normalizarCodigoTiquetera(entradaCodigo);
    if (!norm) {
      setMensajeError('Ingresa el código TIQ-... o nombre del titular.');
      return;
    }
    const found =
      tiqueteras.find((t) => normalizarCodigoTiquetera(t.codigo) === norm) ||
      tiqueterasDisponibles.find((t) =>
        t.titularNombre.toLowerCase().includes(entradaCodigo.trim().toLowerCase())
      );

    if (!found) {
      setMensajeError(`No se encontró ninguna tiquetera para "${entradaCodigo.trim()}".`);
      return;
    }
    setExcedenteInput('');
    aplicarCandidata(found, 1, 0);
  };

  if (seleccionActual) {
    const excedenteNum = Math.max(0, Math.round(Number(excedenteInput) || 0));
    const evalVigente = evaluarRedencionTiquetera(seleccionActual.tiquetera, creditosInput);

    return (
      <div className="rounded-xl border border-gold-400/50 bg-gold-400/10 p-3 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-gold-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              Tiquetera Aplicada · {seleccionActual.tiquetera.codigo}
            </span>
            <p className="text-[11px] text-neutral-300 truncate mt-0.5">
              {seleccionActual.tiquetera.titularNombre} ·{' '}
              <strong className="text-white">
                {seleccionActual.tiquetera.creditosDisponibles} disp.
              </strong>
            </p>
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setMensajeError('');
              setCreditosInput(1);
              setExcedenteInput('');
              onAplicarTiquetera(null);
            }}
            aria-label="Quitar tiquetera aplicada"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:text-red-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
              Comidas a redimir
            </label>
            <input
              type="number"
              min="1"
              max={seleccionActual.tiquetera.creditosDisponibles}
              value={creditosInput}
              disabled={disabled}
              onChange={(e) => {
                const val = Math.max(1, Math.round(Number(e.target.value) || 1));
                setCreditosInput(val);
                aplicarCandidata(seleccionActual.tiquetera, val, excedenteNum);
              }}
              aria-label="Cantidad de comidas a redimir"
              className="min-h-[40px] w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 text-xs font-bold text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
              Extras fuera de plan ($0 = Cubierto)
            </label>
            <input
              type="number"
              min="0"
              step="500"
              placeholder="0"
              value={excedenteInput}
              disabled={disabled}
              onChange={(e) => {
                setExcedenteInput(e.target.value);
                const extra = Math.max(0, Math.round(Number(e.target.value) || 0));
                aplicarCandidata(seleccionActual.tiquetera, creditosInput, extra);
              }}
              aria-label="Excedente adicional en COP"
              className="min-h-[40px] w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 text-xs font-bold text-gold-400"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-neutral-800 bg-neutral-950/90 p-2 text-[11px]">
          <div>
            <span className="text-neutral-500 block">Redime</span>
            <strong className="font-display text-emerald-400">
              -{evalVigente.valido ? evalVigente.creditosARedimir : seleccionActual.creditosARedimir} com.
            </strong>
          </div>
          <div>
            <span className="text-neutral-500 block">Restantes</span>
            <strong className="font-display text-white">
              {evalVigente.valido ? evalVigente.creditosRestantes : seleccionActual.evaluacion.creditosRestantes}
            </strong>
          </div>
          <div>
            <span className="text-neutral-500 block">Excedente</span>
            <strong className="font-display text-gold-400">
              {formatCOP(excedenteNum)}
            </strong>
          </div>
        </div>

        {mensajeError && (
          <p role="alert" className="text-[11px] font-semibold text-red-300">
            {mensajeError}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900/70 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-neutral-300">
          <Ticket className="h-3.5 w-3.5 text-gold-400" aria-hidden="true" />
          Redimir Tiquetera Almuerzos
        </span>
        {tiqueterasDisponibles.length > 0 && (
          <span className="text-[11px] font-semibold text-gold-400">
            {tiqueterasDisponibles.length} activa(s)
          </span>
        )}
      </div>

      {tiqueteraSugeridaCliente && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => aplicarCandidata(tiqueteraSugeridaCliente, 1, 0)}
          className="min-h-[44px] w-full flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 text-xs font-bold text-emerald-200 hover:bg-emerald-900/40 transition-colors"
        >
          <span className="truncate">
            ⚡ Redimir 1 Comida · {tiqueteraSugeridaCliente.codigo}
          </span>
          <span className="shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-300">
            Disp: {tiqueteraSugeridaCliente.creditosDisponibles}
          </span>
        </button>
      )}

      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500"
            aria-hidden="true"
          />
          <input
            type="text"
            value={entradaCodigo}
            onChange={(e) => {
              setEntradaCodigo(e.target.value);
              if (mensajeError) setMensajeError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleBuscarPorCodigo();
              }
            }}
            disabled={disabled}
            aria-label="Código o titular de la tiquetera"
            placeholder="Código TIQ-... o titular"
            className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 pl-8 pr-3 text-xs text-white placeholder-neutral-500 focus:border-gold-400 focus:outline-none"
          />
        </div>
        <button
          type="button"
          disabled={disabled || !entradaCodigo.trim()}
          onClick={handleBuscarPorCodigo}
          className="min-h-[44px] rounded-xl bg-gold-400 px-3 text-xs font-black text-base-dark hover:bg-gold-500 disabled:opacity-40"
        >
          Aplicar
        </button>
      </div>

      {tiqueterasDisponibles.length > 0 && (
        <select
          value=""
          onChange={(e) => {
            const elegida = tiqueterasDisponibles.find((t) => t.id === e.target.value);
            if (elegida) {
              setExcedenteInput('');
              aplicarCandidata(elegida, 1, 0);
            }
          }}
          disabled={disabled}
          aria-label="Seleccionar tiquetera activa del negocio"
          className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs text-neutral-200 focus:border-gold-400 focus:outline-none"
        >
          <option value="">Elegir tiquetera activa...</option>
          {tiqueterasDisponibles.map((t) => (
            <option key={t.id} value={t.id}>
              {t.codigo} · {t.titularNombre} ({t.creditosDisponibles}/{t.creditosTotales} disp.)
            </option>
          ))}
        </select>
      )}

      {mensajeError && (
        <p role="alert" className="text-[11px] font-semibold text-red-300">
          {mensajeError}
        </p>
      )}
    </div>
  );
}
