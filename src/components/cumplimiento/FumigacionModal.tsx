import React, { useEffect, useId, useState } from 'react';
import { Bug, X } from 'lucide-react';
import { StorefrontDialog } from '@/components/storefront/StorefrontDialog';
import { Button } from '@/components/ui/Button';
import { createToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { useNegocio } from '@/context/NegocioContext';
import type {
  ActualizarFumigacionInput,
  CertificadoFumigacion,
  NivelHallazgoPlagas,
  RegistrarFumigacionInput,
  TipoServicioPlagas,
} from '@/types/cumplimiento';
import type { MetodoPagoGasto, OrigenFondoGasto } from '@/types/gasto';
import {
  AREAS_FUMIGACION_SUGERIDAS,
  NIVEL_HALLAZGO_PLAGAS_META,
  sugerirProximaFechaFumigacion,
  TIPO_SERVICIO_PLAGAS_META,
} from '@/utils/cumplimientoUtils';
import { obtenerFechaIsoColombia } from '@/utils/lotesInventarioUtils';

export interface FumigacionModalProps {
  isOpen: boolean;
  onClose: () => void;
  certificadoEditar?: CertificadoFumigacion | null;
  onRegistrar: (
    input: Omit<RegistrarFumigacionInput, 'negocioId'>
  ) => Promise<CertificadoFumigacion>;
  onActualizar: (
    certificadoId: string,
    updates: ActualizarFumigacionInput
  ) => Promise<void>;
}

const TIPOS_SERVICIO: TipoServicioPlagas[] = [
  'integral',
  'desinsectacion',
  'desratizacion',
  'desinfeccion',
];

const NIVELES_HALLAZGO: NivelHallazgoPlagas[] = [
  'sin_evidencia',
  'leve',
  'moderado',
  'critico',
];

export function FumigacionModal({
  isOpen,
  onClose,
  certificadoEditar,
  onRegistrar,
  onActualizar,
}: FumigacionModalProps) {
  const generatedId = useId();
  const titleId = `fumigacion-modal-${generatedId.replace(/:/g, '')}-title`;

  let responsableDefault = 'Administrador';
  try {
    const authCtx = useAuth();
    responsableDefault =
      authCtx.user?.displayName || authCtx.user?.email || 'Administrador';
  } catch {
    // Fallback seguro
  }
  try {
    const negCtx = useNegocio();
    if (negCtx.usuarioNegocio?.nombre) {
      responsableDefault = negCtx.usuarioNegocio.nombre;
    }
  } catch {
    // Fallback seguro
  }

  const hoyIso = obtenerFechaIsoColombia();

  const [empresaFumigadora, setEmpresaFumigadora] = useState('');
  const [nitEmpresa, setNitEmpresa] = useState('');
  const [conceptoSanitarioEmpresa, setConceptoSanitarioEmpresa] = useState('');
  const [tecnicoAplicador, setTecnicoAplicador] = useState('');
  const [telefonoEmpresa, setTelefonoEmpresa] = useState('');
  const [numeroCertificado, setNumeroCertificado] = useState('');
  const [tipoServicio, setTipoServicio] =
    useState<TipoServicioPlagas>('integral');
  const [fechaEjecucionIso, setFechaEjecucionIso] = useState(hoyIso);
  const [frecuenciaDias, setFrecuenciaDias] = useState(90);
  const [proximaFumigacionIso, setProximaFumigacionIso] = useState(
    sugerirProximaFechaFumigacion(hoyIso, 90)
  );
  const [areasTratadas, setAreasTratadas] = useState<string[]>([
    'Cocina caliente y freidoras',
    'Bodega de insumos secos',
  ]);
  const [productosQuimicos, setProductosQuimicos] = useState('');
  const [hallazgosPlagas, setHallazgosPlagas] =
    useState<NivelHallazgoPlagas>('sin_evidencia');
  const [recomendaciones, setRecomendaciones] = useState('');
  const [costoCOP, setCostoCOP] = useState('180000');
  const [conciliarEnGastos, setConciliarEnGastos] = useState(true);
  const [origenFondoGasto, setOrigenFondoGasto] =
    useState<OrigenFondoGasto>('caja_turno');
  const [metodoPagoGasto, setMetodoPagoGasto] =
    useState<MetodoPagoGasto>('efectivo');
  const [notas, setNotas] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (certificadoEditar) {
      setEmpresaFumigadora(certificadoEditar.empresaFumigadora || '');
      setNitEmpresa(certificadoEditar.nitEmpresa || '');
      setConceptoSanitarioEmpresa(
        certificadoEditar.conceptoSanitarioEmpresa || ''
      );
      setTecnicoAplicador(certificadoEditar.tecnicoAplicador || '');
      setTelefonoEmpresa(certificadoEditar.telefonoEmpresa || '');
      setNumeroCertificado(certificadoEditar.numeroCertificado || '');
      setTipoServicio(certificadoEditar.tipoServicio);
      setFechaEjecucionIso(certificadoEditar.fechaEjecucionIso);
      setFrecuenciaDias(certificadoEditar.frecuenciaDias || 90);
      setProximaFumigacionIso(certificadoEditar.proximaFumigacionIso);
      setAreasTratadas(
        certificadoEditar.areasTratadas.length > 0
          ? certificadoEditar.areasTratadas
          : ['Cocina caliente y freidoras']
      );
      setProductosQuimicos(certificadoEditar.productosQuimicos || '');
      setHallazgosPlagas(certificadoEditar.hallazgosPlagas);
      setRecomendaciones(certificadoEditar.recomendaciones || '');
      setCostoCOP(String(certificadoEditar.costoCOP ?? 0));
      setConciliarEnGastos(false);
      setNotas(certificadoEditar.notas || '');
    } else {
      setEmpresaFumigadora('');
      setNitEmpresa('');
      setConceptoSanitarioEmpresa('');
      setTecnicoAplicador('');
      setTelefonoEmpresa('');
      setNumeroCertificado('');
      setTipoServicio('integral');
      setFechaEjecucionIso(hoyIso);
      setFrecuenciaDias(90);
      setProximaFumigacionIso(sugerirProximaFechaFumigacion(hoyIso, 90));
      setAreasTratadas([
        'Cocina caliente y freidoras',
        'Bodega de insumos secos',
      ]);
      setProductosQuimicos('');
      setHallazgosPlagas('sin_evidencia');
      setRecomendaciones('');
      setCostoCOP('180000');
      setConciliarEnGastos(true);
      setOrigenFondoGasto('caja_turno');
      setMetodoPagoGasto('efectivo');
      setNotas('');
    }
  }, [isOpen, certificadoEditar, hoyIso]);

  if (!isOpen) return null;

  const toggleArea = (area: string) => {
    setAreasTratadas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]
    );
  };

  const handleFrecuenciaChange = (dias: number) => {
    setFrecuenciaDias(dias);
    setProximaFumigacionIso(
      sugerirProximaFechaFumigacion(fechaEjecucionIso || hoyIso, dias)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;

    if (empresaFumigadora.trim().length < 2) {
      createToast('Ingresa la empresa fumigadora autorizada', 'error');
      return;
    }
    if (tecnicoAplicador.trim().length < 2) {
      createToast('Ingresa el nombre del técnico aplicador', 'error');
      return;
    }
    if (areasTratadas.length === 0) {
      createToast('Selecciona al menos un área tratada', 'error');
      return;
    }

    setGuardando(true);
    try {
      const costoNum = Number(costoCOP) || 0;
      if (certificadoEditar) {
        await onActualizar(certificadoEditar.id, {
          empresaFumigadora: empresaFumigadora.trim(),
          nitEmpresa: nitEmpresa.trim(),
          conceptoSanitarioEmpresa: conceptoSanitarioEmpresa.trim(),
          tecnicoAplicador: tecnicoAplicador.trim(),
          telefonoEmpresa: telefonoEmpresa.trim(),
          numeroCertificado: numeroCertificado.trim(),
          tipoServicio,
          fechaEjecucionIso,
          proximaFumigacionIso,
          frecuenciaDias,
          areasTratadas,
          productosQuimicos: productosQuimicos.trim(),
          hallazgosPlagas,
          recomendaciones: recomendaciones.trim(),
          costoCOP: costoNum,
          notas: notas.trim(),
        });
        createToast('Certificado de fumigación actualizado', 'success');
      } else {
        await onRegistrar({
          empresaFumigadora: empresaFumigadora.trim(),
          nitEmpresa: nitEmpresa.trim() || undefined,
          conceptoSanitarioEmpresa:
            conceptoSanitarioEmpresa.trim() || undefined,
          tecnicoAplicador: tecnicoAplicador.trim(),
          telefonoEmpresa: telefonoEmpresa.trim() || undefined,
          numeroCertificado: numeroCertificado.trim() || undefined,
          tipoServicio,
          fechaEjecucionIso,
          proximaFumigacionIso,
          frecuenciaDias,
          areasTratadas,
          productosQuimicos: productosQuimicos.trim() || undefined,
          hallazgosPlagas,
          recomendaciones: recomendaciones.trim() || undefined,
          costoCOP: costoNum,
          conciliarEnGastos: conciliarEnGastos && costoNum > 0,
          origenFondoGasto,
          metodoPagoGasto,
          responsableNombre: responsableDefault,
          notas: notas.trim() || undefined,
        });
        createToast(
          conciliarEnGastos && costoNum > 0
            ? 'Certificado registrado y gasto conciliado en /gastos'
            : 'Certificado de fumigación registrado',
          'success'
        );
      }
      onClose();
    } catch (err) {
      createToast(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar el certificado de fumigación',
        'error'
      );
    } finally {
      setGuardando(false);
    }
  };

  return (
    <StorefrontDialog
      labelledBy={titleId}
      onClose={onClose}
      canClose={!guardando}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-neutral-800 bg-neutral-900 text-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-neutral-800 bg-neutral-900/95 px-5 py-4 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
              <Bug className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id={titleId}
                className="font-display text-lg font-bold text-white"
              >
                {certificadoEditar
                  ? 'Editar Certificado de Fumigación'
                  : 'Registrar Control de Plagas (MIP)'}
              </h2>
              <p className="text-xs text-neutral-400">
                Desinsectación, desratización y cronograma de próxima visita
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={guardando}
            aria-label="Cerrar modal de fumigación"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-400 transition hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="fum-empresa"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
              >
                Empresa fumigadora autorizada *
              </label>
              <input
                id="fum-empresa"
                type="text"
                required
                value={empresaFumigadora}
                onChange={(e) => setEmpresaFumigadora(e.target.value)}
                placeholder="Ej: FumiControl Norte S.A.S."
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="fum-tecnico"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
              >
                Técnico aplicador *
              </label>
              <input
                id="fum-tecnico"
                type="text"
                required
                value={tecnicoAplicador}
                onChange={(e) => setTecnicoAplicador(e.target.value)}
                placeholder="Nombre completo del técnico"
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="fum-nit"
                className="mb-1 block text-xs font-semibold text-neutral-300"
              >
                NIT empresa
              </label>
              <input
                id="fum-nit"
                type="text"
                value={nitEmpresa}
                onChange={(e) => setNitEmpresa(e.target.value)}
                placeholder="900.123.456-7"
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="fum-concepto"
                className="mb-1 block text-xs font-semibold text-neutral-300"
              >
                Resolución / Concepto Sec. Salud
              </label>
              <input
                id="fum-concepto"
                type="text"
                value={conceptoSanitarioEmpresa}
                onChange={(e) => setConceptoSanitarioEmpresa(e.target.value)}
                placeholder="Res. 0412-2026"
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="fum-cert-num"
                className="mb-1 block text-xs font-semibold text-neutral-300"
              >
                No. Certificado
              </label>
              <input
                id="fum-cert-num"
                type="text"
                value={numeroCertificado}
                onChange={(e) => setNumeroCertificado(e.target.value)}
                placeholder="CERT-8821"
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="fum-tipo"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
              >
                Tipo de servicio
              </label>
              <select
                id="fum-tipo"
                value={tipoServicio}
                onChange={(e) =>
                  setTipoServicio(e.target.value as TipoServicioPlagas)
                }
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              >
                {TIPOS_SERVICIO.map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {TIPO_SERVICIO_PLAGAS_META[tipo].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="fum-hallazgo"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
              >
                Hallazgos de inspección
              </label>
              <select
                id="fum-hallazgo"
                value={hallazgosPlagas}
                onChange={(e) =>
                  setHallazgosPlagas(e.target.value as NivelHallazgoPlagas)
                }
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              >
                {NIVELES_HALLAZGO.map((niv) => (
                  <option key={niv} value={niv}>
                    {NIVEL_HALLAZGO_PLAGAS_META[niv].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3.5 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="fum-fecha-ejec"
                  className="mb-1 block text-xs font-semibold text-neutral-300"
                >
                  Fecha de ejecución *
                </label>
                <input
                  id="fum-fecha-ejec"
                  type="date"
                  required
                  value={fechaEjecucionIso}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFechaEjecucionIso(val);
                    if (val) {
                      setProximaFumigacionIso(
                        sugerirProximaFechaFumigacion(val, frecuenciaDias)
                      );
                    }
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="fum-proxima"
                  className="mb-1 block text-xs font-semibold text-neutral-300"
                >
                  Próxima fumigación programada *
                </label>
                <input
                  id="fum-proxima"
                  type="date"
                  required
                  value={proximaFumigacionIso}
                  onChange={(e) => setProximaFumigacionIso(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-neutral-400">Frecuencia:</span>
              {[30, 60, 90, 180].map((dias) => (
                <button
                  key={dias}
                  type="button"
                  aria-pressed={frecuenciaDias === dias}
                  onClick={() => handleFrecuenciaChange(dias)}
                  className={`min-h-[36px] rounded-lg border px-3 text-xs font-bold transition ${
                    frecuenciaDias === dias
                      ? 'border-gold-400 bg-gold-400/15 text-gold-300'
                      : 'border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-neutral-600'
                  }`}
                >
                  Cada {dias} días
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-neutral-300">
              Áreas tratadas *
            </span>
            <div className="flex flex-wrap gap-2">
              {AREAS_FUMIGACION_SUGERIDAS.map((area) => {
                const activa = areasTratadas.includes(area);
                return (
                  <button
                    key={area}
                    type="button"
                    aria-pressed={activa}
                    onClick={() => toggleArea(area)}
                    className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold transition ${
                      activa
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-neutral-700 bg-neutral-950 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {area}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="fum-productos"
                className="mb-1 block text-xs font-semibold text-neutral-300"
              >
                Ingrediente activo / productos aplicados
              </label>
              <input
                id="fum-productos"
                type="text"
                value={productosQuimicos}
                onChange={(e) => setProductosQuimicos(e.target.value)}
                placeholder="Ej: Gel cucarachicida + Cipermetrina"
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="fum-costo"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
              >
                Costo del servicio (COP)
              </label>
              <input
                id="fum-costo"
                type="number"
                min={0}
                value={costoCOP}
                onChange={(e) => setCostoCOP(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
          </div>

          {!certificadoEditar && Number(costoCOP) > 0 && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-emerald-300">
                <input
                  type="checkbox"
                  checked={conciliarEnGastos}
                  onChange={(e) => setConciliarEnGastos(e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-600 bg-neutral-900 text-emerald-400"
                />
                Conciliar pago offline automáticamente en /gastos (categoría Aseo)
              </label>
              {conciliarEnGastos && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    aria-label="Origen de fondo"
                    value={origenFondoGasto}
                    onChange={(e) =>
                      setOrigenFondoGasto(e.target.value as OrigenFondoGasto)
                    }
                    className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs text-white"
                  >
                    <option value="caja_turno">Caja de turno</option>
                    <option value="caja_menor">Caja menor</option>
                    <option value="banco_transferencia">Banco / Transferencia</option>
                    <option value="efectivo_externo">Efectivo externo</option>
                  </select>
                  <select
                    aria-label="Método de pago offline"
                    value={metodoPagoGasto}
                    onChange={(e) =>
                      setMetodoPagoGasto(e.target.value as MetodoPagoGasto)
                    }
                    className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs text-white"
                  >
                    <option value="efectivo">Efectivo</option>
                    <option value="transferencia">Transferencia</option>
                  </select>
                </div>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="fum-recomendaciones"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
            >
              Recomendaciones técnicas del proveedor
            </label>
            <textarea
              id="fum-recomendaciones"
              rows={2}
              value={recomendaciones}
              onChange={(e) => setRecomendaciones(e.target.value)}
              placeholder="Sellado de grietas, mallas anjeo, limpieza de sifones..."
              className="w-full rounded-xl border border-neutral-700 bg-neutral-950 p-3 text-sm text-white focus:border-gold-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-neutral-800 pt-4">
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
              variant="primary"
              loading={guardando}
              disabled={guardando}
              className="min-h-[44px]"
            >
              {certificadoEditar ? 'Guardar Cambios' : 'Registrar Certificado'}
            </Button>
          </div>
        </form>
      </div>
    </StorefrontDialog>
  );
}
