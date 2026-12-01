import { useEffect, useId, useState } from 'react';
import { Banknote, CheckCircle2, Landmark, MessageCircle, RefreshCw, X } from 'lucide-react';
import { StorefrontDialog } from '@/components/storefront/StorefrontDialog';
import type {
  MetodoPago,
  ModalidadPlanTiquetera,
  MovimientoTiquetera,
  RenovarTiqueteraInput,
  TiqueteraDigital,
} from '@/types';
import { formatCOP } from '@/utils/formatCOP';
import {
  PLANTILLAS_TIQUETERA_DEFAULT,
  generarMensajeTiqueteraWhatsApp,
  generarUrlWhatsAppTiquetera,
} from '@/utils/tiqueterasUtils';

interface RenovarTiqueteraModalProps {
  isOpen: boolean;
  tiquetera: TiqueteraDigital | null;
  negocioNombre: string;
  guardando?: boolean;
  onClose: () => void;
  onConfirmarRenovacion: (
    input: RenovarTiqueteraInput
  ) => Promise<{ tiquetera: TiqueteraDigital; movimiento: MovimientoTiquetera }>;
}

export function RenovarTiqueteraModal({
  isOpen,
  tiquetera,
  negocioNombre,
  guardando = false,
  onClose,
  onConfirmarRenovacion,
}: RenovarTiqueteraModalProps) {
  const titleId = `modal-renovar-tiquetera-${useId().replace(/:/g, '')}`;
  const [plantillaId, setPlantillaId] = useState('plan_20');
  const [nombrePlan, setNombrePlan] = useState(PLANTILLAS_TIQUETERA_DEFAULT[2].nombre);
  const [modalidad, setModalidad] = useState<ModalidadPlanTiquetera>('mensual');
  const [cantidadComidas, setCantidadComidas] = useState('20');
  const [precioPlanCOP, setPrecioPlanCOP] = useState('270000');
  const [vigenciaDias, setVigenciaDias] = useState('35');
  const [acumular, setAcumular] = useState(true);
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [referenciaTransferencia, setReferenciaTransferencia] = useState('');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState<{
    tiquetera: TiqueteraDigital;
    movimiento: MovimientoTiquetera;
  } | null>(null);

  useEffect(() => {
    if (!isOpen || !tiquetera) return;
    const match =
      PLANTILLAS_TIQUETERA_DEFAULT.find(
        (p) => p.cantidadComidas === tiquetera.creditosTotales
      ) || PLANTILLAS_TIQUETERA_DEFAULT[2];
    setPlantillaId(match.id);
    setNombrePlan(match.nombre);
    setModalidad(match.modalidad);
    setCantidadComidas(String(match.cantidadComidas));
    setPrecioPlanCOP(String(match.precioCOP));
    setVigenciaDias(String(match.vigenciaDias));
    setAcumular(true);
    setMetodoPago('efectivo');
    setReferenciaTransferencia('');
    setNotas('');
    setError('');
    setResultado(null);
  }, [isOpen, tiquetera]);

  if (!isOpen || !tiquetera) return null;

  const comidasNum = Math.max(0, Math.round(Number(cantidadComidas) || 0));
  const precioNum = Math.max(0, Math.round(Number(precioPlanCOP) || 0));
  const proyectadas = acumular
    ? tiquetera.creditosDisponibles + comidasNum
    : comidasNum;

  const handleSeleccionarPlan = (id: string) => {
    setPlantillaId(id);
    if (id === 'personalizado') {
      setModalidad('personalizado');
      return;
    }
    const found = PLANTILLAS_TIQUETERA_DEFAULT.find((p) => p.id === id);
    if (found) {
      setNombrePlan(found.nombre);
      setModalidad(found.modalidad);
      setCantidadComidas(String(found.cantidadComidas));
      setPrecioPlanCOP(String(found.precioCOP));
      setVigenciaDias(String(found.vigenciaDias));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (comidasNum < 1 || precioNum <= 0) {
      setError('Verifica la cantidad de comidas y el valor del plan.');
      return;
    }

    try {
      setError('');
      const res = await onConfirmarRenovacion({
        tiqueteraId: tiquetera.id,
        nombrePlan: nombrePlan.trim() || `Plan ${comidasNum} Comidas`,
        modalidad,
        cantidadComidas: comidasNum,
        precioPlanCOP: precioNum,
        vigenciaDias: Math.max(1, Math.round(Number(vigenciaDias) || 30)),
        metodoPago,
        referenciaTransferencia:
          metodoPago === 'transferencia'
            ? referenciaTransferencia.trim() || undefined
            : undefined,
        acumularCreditosRestantes: acumular,
        notas: notas.trim() || undefined,
      });
      setResultado(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo renovar la tiquetera');
    }
  };

  return (
    <StorefrontDialog
      labelledBy={titleId}
      onClose={onClose}
      onBackdropClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-neutral-800 bg-neutral-900 p-5 sm:p-6 shadow-2xl text-neutral-100">
        <div className="flex items-start justify-between gap-3 border-b border-neutral-800 pb-4">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-300">
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Renovación Offline
            </span>
            <h2 id={titleId} className="font-display text-lg font-black text-white mt-1">
              {tiquetera.titularNombre} · <span className="font-mono text-gold-400">{tiquetera.codigo}</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal de renovación"
            className="grid h-11 w-11 place-items-center rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {resultado ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-4 text-center space-y-2">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" aria-hidden="true" />
              <h3 className="font-display text-lg font-black text-white">
                ¡Tiquetera Renovada con Éxito!
              </h3>
              <p className="text-xs text-emerald-200">
                Comprobante <span className="font-mono font-bold">{resultado.movimiento.codigoComprobante}</span> ·{' '}
                <strong>{resultado.tiquetera.creditosDisponibles}</strong> comidas disponibles
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <a
                href={generarUrlWhatsAppTiquetera(
                  resultado.tiquetera.titularTelefono,
                  generarMensajeTiqueteraWhatsApp(resultado.tiquetera, negocioNombre)
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-black text-base-dark hover:bg-emerald-400"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Enviar Confirmación WhatsApp
              </a>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-800 px-4 text-xs font-bold text-white"
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PLANTILLAS_TIQUETERA_DEFAULT.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  aria-pressed={plantillaId === plan.id}
                  onClick={() => handleSeleccionarPlan(plan.id)}
                  className={`min-h-[58px] rounded-xl border p-2 text-left transition-all ${
                    plantillaId === plan.id
                      ? 'border-gold-400 bg-gold-400/15 text-white'
                      : 'border-neutral-800 bg-neutral-950 text-neutral-300'
                  }`}
                >
                  <span className="font-display text-sm font-black text-gold-400 block">
                    {plan.cantidadComidas}x
                  </span>
                  <span className="text-[11px] font-bold">{formatCOP(plan.precioCOP)}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-neutral-400 mb-1">
                  Comidas
                </label>
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={cantidadComidas}
                  onChange={(e) => setCantidadComidas(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs font-bold text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-400 mb-1">
                  Valor COP
                </label>
                <input
                  type="number"
                  min="1000"
                  step="1000"
                  value={precioPlanCOP}
                  onChange={(e) => setPrecioPlanCOP(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs font-bold text-gold-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-neutral-400 mb-1">
                  Vigencia (días)
                </label>
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={vigenciaDias}
                  onChange={(e) => setVigenciaDias(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs font-bold text-white"
                />
              </div>
            </div>

            {tiquetera.creditosDisponibles > 0 && (
              <label className="flex items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-950 px-3 py-2.5 text-xs cursor-pointer">
                <span className="text-neutral-300">
                  Acumular las <strong>{tiquetera.creditosDisponibles}</strong> comida(s) actuales
                </span>
                <input
                  type="checkbox"
                  checked={acumular}
                  onChange={(e) => setAcumular(e.target.checked)}
                  className="h-4 w-4 accent-emerald-400"
                />
              </label>
            )}

            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-3 py-2 text-xs flex items-center justify-between">
              <span className="text-emerald-200">Comidas tras renovar:</span>
              <strong className="font-display text-base text-emerald-400">
                {proyectadas} comidas
              </strong>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={metodoPago === 'efectivo'}
                onClick={() => setMetodoPago('efectivo')}
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border text-xs font-bold ${
                  metodoPago === 'efectivo'
                    ? 'border-gold-400 bg-gold-400 text-base-dark font-black'
                    : 'border-neutral-800 bg-neutral-950 text-neutral-300'
                }`}
              >
                <Banknote className="h-4 w-4" aria-hidden="true" />
                Efectivo
              </button>
              <button
                type="button"
                aria-pressed={metodoPago === 'transferencia'}
                onClick={() => setMetodoPago('transferencia')}
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border text-xs font-bold ${
                  metodoPago === 'transferencia'
                    ? 'border-gold-400 bg-gold-400 text-base-dark font-black'
                    : 'border-neutral-800 bg-neutral-950 text-neutral-300'
                }`}
              >
                <Landmark className="h-4 w-4" aria-hidden="true" />
                Transferencia
              </button>
            </div>

            {metodoPago === 'transferencia' && (
              <input
                type="text"
                value={referenciaTransferencia}
                onChange={(e) => setReferenciaTransferencia(e.target.value)}
                placeholder="Referencia de transferencia"
                className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs text-white"
              />
            )}

            <input
              type="text"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Notas de renovación (opcional)"
              className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs text-white"
            />

            {error && (
              <p role="alert" className="text-xs font-semibold text-red-300">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-800">
              <button
                type="button"
                onClick={onClose}
                disabled={guardando}
                className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-800 px-4 text-xs font-bold text-neutral-200"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="min-h-[44px] rounded-xl bg-emerald-500 px-5 text-xs font-black text-base-dark hover:bg-emerald-400 disabled:opacity-50"
              >
                {guardando ? 'Renovando...' : `Confirmar (${formatCOP(precioNum)})`}
              </button>
            </div>
          </form>
        )}
      </div>
    </StorefrontDialog>
  );
}
