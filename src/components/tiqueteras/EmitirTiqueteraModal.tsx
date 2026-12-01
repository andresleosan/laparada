import { useEffect, useId, useState } from 'react';
import {
  Banknote,
  Building2,
  Landmark,
  Ticket,
  X,
} from 'lucide-react';
import { StorefrontDialog } from '@/components/storefront/StorefrontDialog';
import type {
  Cliente,
  DiaSemanaTiquetera,
  EmitirTiqueteraInput,
  MetodoPago,
  ModalidadEntregaHabitual,
  ModalidadPlanTiquetera,
} from '@/types';
import { formatCOP } from '@/utils/formatCOP';
import {
  DIAS_SEMANA_TIQUETERA_META,
  PLANTILLAS_TIQUETERA_DEFAULT,
  calcularValorUnitarioComida,
} from '@/utils/tiqueterasUtils';

interface EmitirTiqueteraModalProps {
  isOpen: boolean;
  clientes?: Cliente[];
  guardando?: boolean;
  onClose: () => void;
  onEmitir: (input: EmitirTiqueteraInput) => Promise<void>;
}

const DIAS_LABORALES_DEFAULT: DiaSemanaTiquetera[] = ['lun', 'mar', 'mie', 'jue', 'vie'];

export function EmitirTiqueteraModal({
  isOpen,
  clientes = [],
  guardando = false,
  onClose,
  onEmitir,
}: EmitirTiqueteraModalProps) {
  const titleId = `modal-emitir-tiquetera-${useId().replace(/:/g, '')}`;

  const [plantillaId, setPlantillaId] = useState<string>('plan_20');
  const [nombrePlan, setNombrePlan] = useState(PLANTILLAS_TIQUETERA_DEFAULT[2].nombre);
  const [modalidad, setModalidad] = useState<ModalidadPlanTiquetera>('mensual');
  const [cantidadComidas, setCantidadComidas] = useState('20');
  const [precioPlanCOP, setPrecioPlanCOP] = useState('270000');
  const [vigenciaDias, setVigenciaDias] = useState('35');

  const [clienteId, setClienteId] = useState('');
  const [titularNombre, setTitularNombre] = useState('');
  const [titularTelefono, setTitularTelefono] = useState('');
  const [empresa, setEmpresa] = useState('');

  const [modalidadEntregaHabitual, setModalidadEntregaHabitual] =
    useState<ModalidadEntregaHabitual>('salon');
  const [direccionHabitual, setDireccionHabitual] = useState('');
  const [barrioHabitual, setBarrioHabitual] = useState('');
  const [horarioAlmuerzoHabitual, setHorarioAlmuerzoHabitual] = useState('12:30 PM');
  const [preferenciasDieteticas, setPreferenciasDieteticas] = useState('');
  const [incluyeEnListaDiariaCocina, setIncluyeEnListaDiariaCocina] = useState(true);
  const [diasHabituales, setDiasHabituales] =
    useState<DiaSemanaTiquetera[]>(DIAS_LABORALES_DEFAULT);

  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [referenciaTransferencia, setReferenciaTransferencia] = useState('');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const def = PLANTILLAS_TIQUETERA_DEFAULT[2];
    setPlantillaId(def.id);
    setNombrePlan(def.nombre);
    setModalidad(def.modalidad);
    setCantidadComidas(String(def.cantidadComidas));
    setPrecioPlanCOP(String(def.precioCOP));
    setVigenciaDias(String(def.vigenciaDias));
    setClienteId('');
    setTitularNombre('');
    setTitularTelefono('');
    setEmpresa('');
    setModalidadEntregaHabitual('salon');
    setDireccionHabitual('');
    setBarrioHabitual('');
    setHorarioAlmuerzoHabitual('12:30 PM');
    setPreferenciasDieteticas('');
    setIncluyeEnListaDiariaCocina(true);
    setDiasHabituales(DIAS_LABORALES_DEFAULT);
    setMetodoPago('efectivo');
    setReferenciaTransferencia('');
    setNotas('');
    setError('');
  }, [isOpen]);

  if (!isOpen) return null;

  const comidasNum = Math.max(0, Math.round(Number(cantidadComidas) || 0));
  const precioNum = Math.max(0, Math.round(Number(precioPlanCOP) || 0));
  const valorUnitario = calcularValorUnitarioComida(precioNum, comidasNum);

  const handleSeleccionarPlantilla = (id: string) => {
    setPlantillaId(id);
    if (id === 'personalizado') {
      setModalidad('personalizado');
      setNombrePlan('Plan Personalizado');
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

  const handleSeleccionarCliente = (id: string) => {
    setClienteId(id);
    const cli = clientes.find((c) => c.id === id);
    if (cli) {
      setTitularNombre(cli.nombre);
      setTitularTelefono(cli.telefono || '');
      if (cli.direcciones?.[0]) {
        setDireccionHabitual(cli.direcciones[0]);
      }
      if (cli.barrio) {
        setBarrioHabitual(cli.barrio);
      }
    }
  };

  const toggleDia = (dia: DiaSemanaTiquetera) => {
    setDiasHabituales((prev) =>
      prev.includes(dia) ? prev.filter((d) => d !== dia) : [...prev, dia]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (titularNombre.trim().length < 2) {
      setError('Ingresa el nombre del titular del plan (mínimo 2 caracteres).');
      return;
    }
    if (comidasNum < 1 || comidasNum > 365) {
      setError('La cantidad de comidas debe estar entre 1 y 365.');
      return;
    }
    if (precioNum <= 0) {
      setError('Ingresa un precio válido mayor a $0 COP.');
      return;
    }

    try {
      setError('');
      await onEmitir({
        clienteId: clienteId || undefined,
        titularNombre: titularNombre.trim(),
        titularTelefono: titularTelefono.trim() || undefined,
        empresa: empresa.trim() || undefined,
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
        modalidadEntregaHabitual,
        direccionHabitual: direccionHabitual.trim() || undefined,
        barrioHabitual: barrioHabitual.trim() || undefined,
        horarioAlmuerzoHabitual: horarioAlmuerzoHabitual.trim() || undefined,
        preferenciasDieteticas: preferenciasDieteticas.trim() || undefined,
        incluyeEnListaDiariaCocina,
        diasHabituales: diasHabituales.length > 0 ? diasHabituales : undefined,
        notas: notas.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo emitir la tiquetera');
    }
  };

  return (
    <StorefrontDialog
      labelledBy={titleId}
      onClose={onClose}
      onBackdropClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-2xl border border-neutral-800 bg-neutral-900 p-5 sm:p-6 shadow-2xl text-neutral-100">
        <div className="flex items-start justify-between gap-3 border-b border-neutral-800 pb-4">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full border border-gold-400/30 bg-gold-400/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-gold-400">
              <Ticket className="h-3 w-3" aria-hidden="true" />
              Plan Prepagado Offline
            </span>
            <h2 id={titleId} className="font-display text-xl font-black text-white mt-1">
              Emitir Tiquetera de Almuerzos
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal de emisión de tiquetera"
            className="grid h-11 w-11 place-items-center rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Selector rápido de planes 10 / 15 / 20 / 30 */}
          <div className="space-y-2">
            <span className="block text-xs font-bold uppercase tracking-wider text-neutral-400">
              Selecciona el Plan (10, 15, 20 o 30 comidas)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PLANTILLAS_TIQUETERA_DEFAULT.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  aria-pressed={plantillaId === plan.id}
                  onClick={() => handleSeleccionarPlantilla(plan.id)}
                  className={`min-h-[68px] rounded-xl border p-2.5 text-left transition-all ${
                    plantillaId === plan.id
                      ? 'border-gold-400 bg-gold-400/15 text-white shadow-md'
                      : 'border-neutral-800 bg-neutral-950 text-neutral-300 hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-black text-gold-400">
                      {plan.cantidadComidas}x
                    </span>
                    {plan.destacado && (
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-black text-emerald-300">
                        TOP
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-bold truncate mt-0.5">
                    {formatCOP(plan.precioCOP)}
                  </p>
                  <p className="text-[10px] text-neutral-400">{plan.vigenciaDias} días</p>
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-pressed={plantillaId === 'personalizado'}
              onClick={() => handleSeleccionarPlantilla('personalizado')}
              className={`min-h-[40px] w-full rounded-xl border px-3 text-xs font-bold transition-colors ${
                plantillaId === 'personalizado'
                  ? 'border-gold-400 bg-gold-400/15 text-gold-300'
                  : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
              }`}
            >
              Personalizar cantidad de comidas, precio y vigencia
            </button>
          </div>

          {/* Parámetros del plan */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl border border-neutral-800 bg-neutral-950/70 p-3">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-bold text-neutral-400 mb-1">
                Nombre del Plan
              </label>
              <input
                type="text"
                value={nombrePlan}
                onChange={(e) => setNombrePlan(e.target.value)}
                required
                className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-xs text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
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
                className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-sm font-bold text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-neutral-400 mb-1">
                Precio Total COP
              </label>
              <input
                type="number"
                min="1000"
                step="1000"
                value={precioPlanCOP}
                onChange={(e) => setPrecioPlanCOP(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-sm font-bold text-gold-400 focus:border-gold-400 focus:outline-none"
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
                className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-sm font-bold text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
            <div className="flex flex-col justify-center rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2">
              <span className="text-[10px] text-neutral-500 uppercase font-bold">
                Valor c/comida
              </span>
              <strong className="font-display text-sm text-emerald-400">
                {formatCOP(valorUnitario)}
              </strong>
            </div>
          </div>

          {/* Cliente */}
          <div className="space-y-3">
            {clientes.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1">
                  Vincular Cliente Existente (opcional)
                </label>
                <select
                  value={clienteId}
                  onChange={(e) => handleSeleccionarCliente(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs text-white focus:border-gold-400 focus:outline-none"
                >
                  <option value="">Escribir datos manualmente...</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} · {c.telefono}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1">
                  Titular *
                </label>
                <input
                  type="text"
                  required
                  value={titularNombre}
                  onChange={(e) => setTitularNombre(e.target.value)}
                  placeholder="Ej: Laura Méndez"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1">
                  Teléfono / WhatsApp
                </label>
                <input
                  type="tel"
                  value={titularTelefono}
                  onChange={(e) => setTitularTelefono(e.target.value)}
                  placeholder="310 555 1234"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-1">
                  Empresa / Oficina
                </label>
                <div className="relative">
                  <Building2
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-500"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={empresa}
                    onChange={(e) => setEmpresa(e.target.value)}
                    placeholder="Opcional"
                    className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-950 pl-8 pr-3 text-xs text-white focus:border-gold-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Logística Cocina y Entrega Habitual */}
          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">
                Programación para Lista Diaria de Cocina
              </span>
              <label className="inline-flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={incluyeEnListaDiariaCocina}
                  onChange={(e) => setIncluyeEnListaDiariaCocina(e.target.checked)}
                  className="h-4 w-4 rounded accent-gold-400"
                />
                Incluir en lista diaria
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'salon', label: 'En Salón' },
                  { id: 'para_llevar', label: 'Para Llevar' },
                  { id: 'domicilio', label: 'Domicilio' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={modalidadEntregaHabitual === opt.id}
                  onClick={() => setModalidadEntregaHabitual(opt.id)}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors ${
                    modalidadEntregaHabitual === opt.id
                      ? 'border-gold-400 bg-gold-400/20 text-gold-300'
                      : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={horarioAlmuerzoHabitual}
                onChange={(e) => setHorarioAlmuerzoHabitual(e.target.value)}
                placeholder="Horario habitual (ej: 12:30 PM)"
                aria-label="Horario habitual de almuerzo"
                className="min-h-[44px] rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-xs text-white focus:border-gold-400 focus:outline-none"
              />
              <input
                type="text"
                value={preferenciasDieteticas}
                onChange={(e) => setPreferenciasDieteticas(e.target.value)}
                placeholder="Preferencias cocina (ej: Sin arroz, poca sal)"
                aria-label="Preferencias dietéticas para cocina"
                className="min-h-[44px] rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-xs text-white focus:border-gold-400 focus:outline-none"
              />
            </div>

            {modalidadEntregaHabitual === 'domicilio' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={direccionHabitual}
                  onChange={(e) => setDireccionHabitual(e.target.value)}
                  placeholder="Dirección de entrega habitual"
                  className="min-h-[44px] rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-xs text-white focus:border-gold-400 focus:outline-none"
                />
                <input
                  type="text"
                  value={barrioHabitual}
                  onChange={(e) => setBarrioHabitual(e.target.value)}
                  placeholder="Barrio"
                  className="min-h-[44px] rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-xs text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-neutral-400 mr-1">Días habituales:</span>
              {DIAS_SEMANA_TIQUETERA_META.map((d) => {
                const activo = diasHabituales.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={activo}
                    aria-label={d.nombre}
                    onClick={() => toggleDia(d.id)}
                    className={`h-9 w-9 rounded-lg border text-xs font-black transition-colors ${
                      activo
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                        : 'border-neutral-800 bg-neutral-900 text-neutral-500'
                    }`}
                  >
                    {d.corto}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pago 100% Offline */}
          <div className="space-y-2">
            <span className="block text-xs font-bold uppercase tracking-wider text-neutral-400">
              Cobro Anticipado (100% Offline)
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={metodoPago === 'efectivo'}
                onClick={() => setMetodoPago('efectivo')}
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border text-xs font-bold transition-colors ${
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
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border text-xs font-bold transition-colors ${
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
                placeholder="Referencia / Comprobante (ej: Nequi 1024)"
                className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs text-white focus:border-gold-400 focus:outline-none"
              />
            )}
          </div>

          <input
            type="text"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Notas administrativas (opcional)"
            className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs text-white focus:border-gold-400 focus:outline-none"
          />

          {error && (
            <p role="alert" className="rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs font-semibold text-red-200">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              disabled={guardando}
              className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-800 px-4 text-xs font-bold text-neutral-200 hover:bg-neutral-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="min-h-[44px] rounded-xl bg-gold-400 px-5 text-xs font-black text-base-dark hover:bg-gold-500 disabled:opacity-50"
            >
              {guardando ? 'Emitiendo...' : `Activar Tiquetera (${formatCOP(precioNum)})`}
            </button>
          </div>
        </form>
      </div>
    </StorefrontDialog>
  );
}
