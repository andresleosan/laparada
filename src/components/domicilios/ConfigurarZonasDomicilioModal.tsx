import { useEffect, useState } from 'react';
import { Map, Plus, Calculator, Save, Trash2, X } from 'lucide-react';
import type { ConfiguracionZonasDomicilio, ZonaDomicilio } from '@/types';
import { StorefrontDialog } from '@/components/storefront/StorefrontDialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { simularTarifa, validarTarifario, type Tarifario } from '@/utils/tarifarioDomicilios';
import { formatCOP } from '@/utils/formatCOP';

export interface ConfigurarZonasDomicilioModalProps {
  isOpen: boolean;
  configuracion: ConfiguracionZonasDomicilio;
  onGuardar: (
    input: Omit<ConfiguracionZonasDomicilio, 'id' | 'negocioId' | 'actualizadoEn'>
  ) => Promise<void>;
  onClose: () => void;
}

interface ZonaEditable {
  id: string;
  nombre: string;
  barriosTexto: string;
  tarifaEnvio: string;
  tiempoEstimadoMin: string;
  pedidoMinimo: string;
  activa: boolean;
}

function toZonaEditable(zona: ZonaDomicilio): ZonaEditable {
  return {
    id: zona.id,
    nombre: zona.nombre,
    barriosTexto: (zona.barrios || []).join(', '),
    tarifaEnvio: String(zona.tarifaEnvio ?? 0),
    tiempoEstimadoMin: String(zona.tiempoEstimadoMin ?? 30),
    pedidoMinimo: String(zona.pedidoMinimo ?? 0),
    activa: zona.activa,
  };
}

export function ConfigurarZonasDomicilioModal({
  isOpen,
  configuracion,
  onGuardar,
  onClose,
}: ConfigurarZonasDomicilioModalProps) {
  const [barrioPrueba, setBarrioPrueba] = useState('');
  const [subtotalPrueba, setSubtotalPrueba] = useState('');
  const [habilitarTarifaAutomatica, setHabilitarTarifaAutomatica] = useState(false);
  const [tarifaPorDefecto, setTarifaPorDefecto] = useState('');
  const [tiempoPorDefecto, setTiempoPorDefecto] = useState('');
  const [envioGratisDesdeMonto, setEnvioGratisDesdeMonto] = useState('0');
  const [zonas, setZonas] = useState<ZonaEditable[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setHabilitarTarifaAutomatica(configuracion.habilitarTarifaAutomatica);
    setTarifaPorDefecto(configuracion.id ? String(configuracion.tarifaPorDefecto) : '');
    setTiempoPorDefecto(configuracion.id ? String(configuracion.tiempoEstimadoPorDefectoMin) : '');
    setBarrioPrueba('');
    setSubtotalPrueba('');
    setEnvioGratisDesdeMonto(String(configuracion.envioGratisDesdeMonto ?? 0));
    setZonas((configuracion.zonas || []).map(toZonaEditable));
    setError('');
  }, [isOpen, configuracion]);

  if (!isOpen) return null;

  const handleAgregarZona = () => {
    if (!configuracion.id && zonas.length === 0) setHabilitarTarifaAutomatica(true);
    setZonas((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        nombre: '',
        barriosTexto: '',
        tarifaEnvio: '',
        tiempoEstimadoMin: '',
        pedidoMinimo: '0',
        activa: true,
      },
    ]);
  };

  const handleActualizarZona = (idx: number, patch: Partial<ZonaEditable>) => {
    setZonas((prev) => prev.map((z, i) => (i === idx ? { ...z, ...patch } : z)));
  };

  const handleEliminarZona = (idx: number) => {
    setZonas((prev) => prev.filter((_, i) => i !== idx));
  };

  const numero = (valor: string) => valor.trim() ? Number(valor) : Number.NaN;
  const borrador: Tarifario = {
    habilitarTarifaAutomatica,
    tarifaPorDefecto: numero(tarifaPorDefecto),
    tiempoEstimadoPorDefectoMin: numero(tiempoPorDefecto),
    envioGratisDesdeMonto: numero(envioGratisDesdeMonto || '0'),
    zonas: zonas.map(z => ({
      id: z.id, nombre: z.nombre.trim(), activa: z.activa,
      barrios: z.barriosTexto.split(/[,;\n]+/).map(b => b.trim()).filter(Boolean),
      tarifaEnvio: numero(z.tarifaEnvio), tiempoEstimadoMin: numero(z.tiempoEstimadoMin),
      pedidoMinimo: numero(z.pedidoMinimo || '0'),
    })),
  };
  const problema = validarTarifario(borrador);
  const prueba = simularTarifa(borrador, barrioPrueba, numero(subtotalPrueba));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problema || guardando) return;
    setGuardando(true);
    setError('');
    try {
      await onGuardar(borrador);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible guardar las zonas.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <StorefrontDialog
      labelledBy="config-zonas-domicilio-title"
      onClose={onClose}
      onBackdropClick={onClose}
      canClose={!guardando}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-neutral-800 bg-neutral-900 p-6 text-white shadow-2xl">
        <div className="mb-5 flex items-center justify-between border-b border-neutral-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-400">
              <Map className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="config-zonas-domicilio-title" className="font-display text-lg font-bold">
                Tarifario de Zonas y Barrios de Cobertura
              </h2>
              <p className="text-xs text-neutral-400">
                El tarifario se usa en la tienda y en caja. Solo se publica al guardar.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={guardando}
            aria-label="Cerrar configuración de zonas"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5">
          <form id="formulario-tarifario" onSubmit={handleSubmit} className="space-y-5">
          {/* Parámetros globales */}
          <div className="space-y-3 rounded-2xl border border-neutral-800 bg-neutral-950 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                Reglas generales de envío
              </span>
              <button
                type="button"
                disabled={guardando}
                aria-label="Usar tarifa automática por barrio"
                onClick={() => setHabilitarTarifaAutomatica((prev) => !prev)}
                aria-pressed={habilitarTarifaAutomatica}
                className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                  habilitarTarifaAutomatica
                    ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                    : 'border-neutral-700 bg-neutral-900 text-neutral-400'
                }`}
              >
                {habilitarTarifaAutomatica
                  ? 'Cobro por barrio'
                  : 'Tarifa fija'}
              </button>
            </div>

            <p className="text-xs leading-relaxed text-neutral-300">
              {habilitarTarifaAutomatica
                ? 'Se usa la tarifa base si el barrio no coincide con una zona activa.'
                : 'Todos los barrios usan la tarifa base. Las zonas activas conservan sus tiempos y mínimos.'}
              {' '}Escribe 0 en la tarifa solo si el envío está incluido.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label="Tarifa base por defecto (COP)"
                type="number"
                min="0"
                step="1"
                value={tarifaPorDefecto}
                onChange={(e) => setTarifaPorDefecto(e.target.value)}
                disabled={guardando}
              />
              <Input
                label="Tiempo estimado base (min)"
                type="number"
                min="10"
                step="1"
                value={tiempoPorDefecto}
                onChange={(e) => setTiempoPorDefecto(e.target.value)}
                disabled={guardando}
              />
              <Input
                label="Envío gratis desde (COP, 0 = off)"
                type="number"
                min="0"
                step="1"
                value={envioGratisDesdeMonto}
                onChange={(e) => setEnvioGratisDesdeMonto(e.target.value)}
                disabled={guardando}
              />
            </div>
          </div>

          {/* Lista de zonas */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Zonas configuradas ({zonas.length})</h3>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleAgregarZona}
                  disabled={guardando}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-gold-400/40 bg-gold-400/15 px-3 text-xs font-bold text-gold-300 transition-colors hover:bg-gold-400/25"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Agregar zona</span>
                </button>
              </div>
            </div>

            {zonas.map((zona, idx) => (
              <div
                key={zona.id}
                className={`space-y-3 rounded-2xl border p-4 ${
                  zona.activa
                    ? 'border-neutral-800 bg-neutral-950/90'
                    : 'border-neutral-800/50 bg-neutral-950/40 opacity-70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-[200px] flex-1">
                    <Input
                      label={`Nombre de zona ${idx + 1}`}
                      type="text"
                      value={zona.nombre}
                      onChange={(e) => handleActualizarZona(idx, { nombre: e.target.value })}
                      disabled={guardando}
                    />
                  </div>
                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleActualizarZona(idx, { activa: !zona.activa })}
                      aria-pressed={zona.activa}
                      className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                        zona.activa
                          ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                          : 'border-neutral-700 bg-neutral-900 text-neutral-400'
                      }`}
                    >
                      {zona.activa ? 'Activa' : 'Pausada'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEliminarZona(idx)}
                      aria-label={`Eliminar zona ${zona.nombre}`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-red-500/30 bg-red-950/20 text-red-400 transition-colors hover:bg-red-950/40"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Input
                    label="Tarifa envío (COP)"
                    type="number"
                    min="0"
                    step="1"
                    value={zona.tarifaEnvio}
                    onChange={(e) => handleActualizarZona(idx, { tarifaEnvio: e.target.value })}
                    disabled={guardando}
                  />
                  <Input
                    label="Tiempo estimado (min)"
                    type="number"
                    min="10"
                    step="1"
                    value={zona.tiempoEstimadoMin}
                    onChange={(e) =>
                      handleActualizarZona(idx, { tiempoEstimadoMin: e.target.value })
                    }
                    disabled={guardando}
                  />
                  <Input
                    label="Pedido mínimo (COP)"
                    type="number"
                    min="0"
                    step="1"
                    value={zona.pedidoMinimo}
                    onChange={(e) => handleActualizarZona(idx, { pedidoMinimo: e.target.value })}
                    disabled={guardando}
                  />
                </div>

                <Input
                  label="Barrios incluidos (separados por coma)"
                  type="text"
                  placeholder="Separa cada barrio con una coma"
                  value={zona.barriosTexto}
                  onChange={(e) => handleActualizarZona(idx, { barriosTexto: e.target.value })}
                  disabled={guardando}
                />
              </div>
            ))}
          </div>

          </form>

          <section className="space-y-3 rounded-2xl border border-neutral-700 bg-neutral-950 p-4" aria-label="Probar tarifa">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Calculator className="h-4 w-4 text-amber-400" aria-hidden="true" />
              Probar tarifa sin guardar
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Barrio de prueba" value={barrioPrueba} onChange={e => setBarrioPrueba(e.target.value)}
                list="barrios-del-borrador" autoComplete="off" />
              <datalist id="barrios-del-borrador">
                {borrador.zonas.filter(z => z.activa).flatMap(z => z.barrios.map((b, i) => (
                  <option key={z.id + '-' + i} value={b}>{z.nombre}</option>
                )))}
              </datalist>
              <Input label="Subtotal con descuentos (COP)" type="number" min="0" step="1" value={subtotalPrueba}
                onChange={e => setSubtotalPrueba(e.target.value)} />
            </div>
            <div role="status" aria-live="polite" className="text-sm leading-relaxed text-neutral-300">
              {problema ? <p className="text-amber-300">{problema}</p> : prueba ? <>
                <p>{prueba.zona?.nombre || 'Sin zona coincidente'} · {prueba.usaBase ? 'Tarifa base' : 'Tarifa de zona'} · {prueba.tiempoEstimadoMin} min</p>
                <p>Envío {formatCOP(prueba.tarifaEnvio)}{prueba.esEnvioGratis ? ' por monto de compra' : ''} · Mínimo {formatCOP(prueba.pedidoMinimo)}</p>
                {prueba.faltante > 0
                  ? <p className="font-semibold text-amber-300">Faltan {formatCOP(prueba.faltante)} para alcanzar el mínimo.</p>
                  : <p className="font-bold text-emerald-300">Total con envío {formatCOP(prueba.total)}</p>}
              </> : <p>Indica un barrio y un subtotal en pesos enteros para ver el resultado.</p>}
            </div>
          </section>

          {error && (
            <div role="alert" className="rounded-xl border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2 border-t border-neutral-800 pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={guardando}
              className="min-h-[44px]"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="formulario-tarifario"
              variant="primary"
              loading={guardando}
              disabled={guardando || Boolean(problema)}
              className="flex min-h-[44px] items-center justify-center gap-2"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>Guardar tarifario</span>
            </Button>
          </div>
        </div>
      </div>
    </StorefrontDialog>
  );
}
