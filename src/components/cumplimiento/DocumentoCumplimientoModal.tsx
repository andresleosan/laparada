import React, { useEffect, useId, useState } from 'react';
import { CalendarClock, FileCheck2, RefreshCw, X } from 'lucide-react';
import { StorefrontDialog } from '@/components/storefront/StorefrontDialog';
import { Button } from '@/components/ui/Button';
import { createToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { useNegocio } from '@/context/NegocioContext';
import type {
  ActualizarDocumentoCumplimientoInput,
  CategoriaDocumentoCumplimiento,
  CrearDocumentoCumplimientoInput,
  DocumentoCumplimientoLegal,
  EstadoTramiteCumplimiento,
  RenovarDocumentoCumplimientoInput,
} from '@/types/cumplimiento';
import type { MetodoPagoGasto, OrigenFondoGasto } from '@/types/gasto';
import {
  CATEGORIA_DOCUMENTO_CUMPLIMIENTO_META,
  CATEGORIA_DOCUMENTO_CUMPLIMIENTO_ORDEN,
  ESTADO_TRAMITE_CUMPLIMIENTO_META,
} from '@/utils/cumplimientoUtils';
import { obtenerFechaIsoColombia, sumarDiasAFechaIso } from '@/utils/lotesInventarioUtils';

export interface DocumentoCumplimientoModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentoEditar?: DocumentoCumplimientoLegal | null;
  modoRenovar?: boolean;
  onCrear: (
    input: Omit<CrearDocumentoCumplimientoInput, 'negocioId'>
  ) => Promise<DocumentoCumplimientoLegal>;
  onActualizar: (
    documentoId: string,
    updates: ActualizarDocumentoCumplimientoInput
  ) => Promise<void>;
  onRenovar: (
    documentoId: string,
    input: RenovarDocumentoCumplimientoInput
  ) => Promise<{ gastoId?: string }>;
}

const ESTADOS_TRAMITE: EstadoTramiteCumplimiento[] = [
  'vigente',
  'en_renovacion',
  'pendiente_tramite',
  'no_aplica',
];

export function DocumentoCumplimientoModal({
  isOpen,
  onClose,
  documentoEditar,
  modoRenovar = false,
  onCrear,
  onActualizar,
  onRenovar,
}: DocumentoCumplimientoModalProps) {
  const generatedId = useId();
  const titleId = `doc-cumplimiento-${generatedId.replace(/:/g, '')}-title`;

  let responsableDefault = 'Administrador';
  try {
    const authCtx = useAuth();
    responsableDefault =
      authCtx.user?.displayName || authCtx.user?.email || 'Administrador';
  } catch {
    // Fallback seguro en pruebas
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

  const [codigoDocumento, setCodigoDocumento] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] =
    useState<CategoriaDocumentoCumplimiento>('sanitario_invima');
  const [entidadEmisora, setEntidadEmisora] = useState('');
  const [numeroRadicado, setNumeroRadicado] = useState('');
  const [fechaEmisionIso, setFechaEmisionIso] = useState(hoyIso);
  const [fechaVencimientoIso, setFechaVencimientoIso] = useState(
    sumarDiasAFechaIso(hoyIso, 365)
  );
  const [esPermanente, setEsPermanente] = useState(false);
  const [periodicidadDias, setPeriodicidadDias] = useState('365');
  const [obligatorioInspeccion, setObligatorioInspeccion] = useState(true);
  const [estadoTramite, setEstadoTramite] =
    useState<EstadoTramiteCumplimiento>('vigente');
  const [responsableNombre, setResponsableNombre] = useState(responsableDefault);
  const [costoRenovacionCOP, setCostoRenovacionCOP] = useState('');
  const [conciliarEnGastos, setConciliarEnGastos] = useState(false);
  const [origenFondoGasto, setOrigenFondoGasto] =
    useState<OrigenFondoGasto>('caja_turno');
  const [metodoPagoGasto, setMetodoPagoGasto] =
    useState<MetodoPagoGasto>('efectivo');
  const [enlaceSoporte, setEnlaceSoporte] = useState('');
  const [ubicacionFisica, setUbicacionFisica] = useState(
    'Carpeta Inspección · Mostrador'
  );
  const [notas, setNotas] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (documentoEditar) {
      const esRenovacion = Boolean(modoRenovar);
      const diasBase = documentoEditar.periodicidadDias || 365;
      setCodigoDocumento(documentoEditar.codigoDocumento || '');
      setNombre(documentoEditar.nombre || '');
      setCategoria(documentoEditar.categoria);
      setEntidadEmisora(documentoEditar.entidadEmisora || '');
      setNumeroRadicado(
        esRenovacion ? '' : documentoEditar.numeroRadicado || ''
      );
      setFechaEmisionIso(
        esRenovacion ? hoyIso : documentoEditar.fechaEmisionIso || hoyIso
      );
      setFechaVencimientoIso(
        esRenovacion
          ? sumarDiasAFechaIso(hoyIso, diasBase)
          : documentoEditar.fechaVencimientoIso || ''
      );
      setEsPermanente(Boolean(documentoEditar.esPermanente));
      setPeriodicidadDias(String(diasBase));
      setObligatorioInspeccion(documentoEditar.obligatorioInspeccion !== false);
      setEstadoTramite(
        esRenovacion ? 'vigente' : documentoEditar.estadoTramite || 'vigente'
      );
      setResponsableNombre(
        documentoEditar.responsableNombre || responsableDefault
      );
      setCostoRenovacionCOP(
        documentoEditar.costoRenovacionCOP
          ? String(documentoEditar.costoRenovacionCOP)
          : ''
      );
      setConciliarEnGastos(false);
      setOrigenFondoGasto('caja_turno');
      setMetodoPagoGasto('efectivo');
      setEnlaceSoporte(documentoEditar.enlaceSoporte || '');
      setUbicacionFisica(documentoEditar.ubicacionFisica || '');
      setNotas(documentoEditar.notas || '');
    } else {
      setCodigoDocumento('');
      setNombre('');
      setCategoria('sanitario_invima');
      setEntidadEmisora('');
      setNumeroRadicado('');
      setFechaEmisionIso(hoyIso);
      setFechaVencimientoIso(sumarDiasAFechaIso(hoyIso, 365));
      setEsPermanente(false);
      setPeriodicidadDias('365');
      setObligatorioInspeccion(true);
      setEstadoTramite('vigente');
      setResponsableNombre(responsableDefault);
      setCostoRenovacionCOP('');
      setConciliarEnGastos(false);
      setOrigenFondoGasto('caja_turno');
      setMetodoPagoGasto('efectivo');
      setEnlaceSoporte('');
      setUbicacionFisica('Carpeta Inspección · Mostrador');
      setNotas('');
    }
  }, [isOpen, documentoEditar, modoRenovar, hoyIso, responsableDefault]);

  if (!isOpen) return null;

  const aplicarVigenciaRapida = (dias: number) => {
    const base = fechaEmisionIso || hoyIso;
    setEsPermanente(false);
    setPeriodicidadDias(String(dias));
    setFechaVencimientoIso(sumarDiasAFechaIso(base, dias));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;

    const nombreTrim = nombre.trim();
    const entidadTrim = entidadEmisora.trim();
    if (nombreTrim.length < 2) {
      createToast('Ingresa el nombre del permiso o documento legal', 'error');
      return;
    }
    if (entidadTrim.length < 2) {
      createToast('Ingresa la entidad emisora', 'error');
      return;
    }

    const costoNum = costoRenovacionCOP.trim()
      ? Number(costoRenovacionCOP)
      : undefined;
    const perNum = periodicidadDias.trim() ? Number(periodicidadDias) : 365;

    setGuardando(true);
    try {
      if (documentoEditar && modoRenovar) {
        const res = await onRenovar(documentoEditar.id, {
          fechaEmisionIso: fechaEmisionIso || hoyIso,
          fechaVencimientoIso: esPermanente ? undefined : fechaVencimientoIso,
          esPermanente,
          numeroRadicado: numeroRadicado.trim() || undefined,
          costoRenovacionCOP: costoNum,
          conciliarEnGastos,
          origenFondoGasto,
          metodoPagoGasto,
          enlaceSoporte: enlaceSoporte.trim() || undefined,
          responsableNombre: responsableNombre.trim() || responsableDefault,
          notas: notas.trim() || undefined,
        });
        createToast(
          res.gastoId
            ? 'Permiso renovado y gasto conciliado en /gastos'
            : 'Permiso renovado correctamente',
          'success'
        );
      } else if (documentoEditar) {
        await onActualizar(documentoEditar.id, {
          codigoDocumento: codigoDocumento.trim() || undefined,
          nombre: nombreTrim,
          categoria,
          entidadEmisora: entidadTrim,
          numeroRadicado: numeroRadicado.trim(),
          fechaEmisionIso: fechaEmisionIso || undefined,
          fechaVencimientoIso: esPermanente
            ? undefined
            : fechaVencimientoIso || undefined,
          esPermanente,
          periodicidadDias: perNum,
          obligatorioInspeccion,
          estadoTramite,
          responsableNombre: responsableNombre.trim(),
          costoRenovacionCOP: costoNum ?? 0,
          enlaceSoporte: enlaceSoporte.trim(),
          ubicacionFisica: ubicacionFisica.trim(),
          notas: notas.trim(),
        });
        createToast('Documento legal actualizado', 'success');
      } else {
        await onCrear({
          codigoDocumento: codigoDocumento.trim() || undefined,
          nombre: nombreTrim,
          categoria,
          entidadEmisora: entidadTrim,
          numeroRadicado: numeroRadicado.trim() || undefined,
          fechaEmisionIso: fechaEmisionIso || undefined,
          fechaVencimientoIso: esPermanente
            ? undefined
            : fechaVencimientoIso || undefined,
          esPermanente,
          periodicidadDias: perNum,
          obligatorioInspeccion,
          estadoTramite,
          responsableNombre: responsableNombre.trim() || undefined,
          costoRenovacionCOP: costoNum,
          enlaceSoporte: enlaceSoporte.trim() || undefined,
          ubicacionFisica: ubicacionFisica.trim() || undefined,
          notas: notas.trim() || undefined,
          creadoPor: responsableDefault,
        });
        createToast('Permiso legal registrado', 'success');
      }
      onClose();
    } catch (err) {
      createToast(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar el documento legal',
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
              {modoRenovar ? (
                <RefreshCw className="h-5 w-5" aria-hidden="true" />
              ) : (
                <FileCheck2 className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2
                id={titleId}
                className="font-display text-lg font-bold text-white"
              >
                {modoRenovar
                  ? 'Renovar Permiso / Certificado'
                  : documentoEditar
                  ? 'Editar Documento Legal'
                  : 'Nuevo Permiso o Documento Legal'}
              </h2>
              <p className="text-xs text-neutral-400">
                Carpeta oficial para inspecciones sanitarias, bomberos y alcaldía
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={guardando}
            aria-label="Cerrar modal de documento legal"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-400 transition hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {!modoRenovar && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="cum-codigo"
                    className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
                  >
                    Código
                  </label>
                  <input
                    id="cum-codigo"
                    type="text"
                    value={codigoDocumento}
                    onChange={(e) => setCodigoDocumento(e.target.value)}
                    placeholder="Auto (CUM-001)"
                    className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="cum-nombre"
                    className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
                  >
                    Nombre del permiso o documento *
                  </label>
                  <input
                    id="cum-nombre"
                    type="text"
                    required
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    placeholder="Ej: Concepto Sanitario Favorable"
                    className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="cum-categoria"
                    className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
                  >
                    Categoría *
                  </label>
                  <select
                    id="cum-categoria"
                    value={categoria}
                    onChange={(e) =>
                      setCategoria(
                        e.target.value as CategoriaDocumentoCumplimiento
                      )
                    }
                    className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                  >
                    {CATEGORIA_DOCUMENTO_CUMPLIMIENTO_ORDEN.map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORIA_DOCUMENTO_CUMPLIMIENTO_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="cum-entidad"
                    className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
                  >
                    Entidad emisora *
                  </label>
                  <input
                    id="cum-entidad"
                    type="text"
                    required
                    value={entidadEmisora}
                    onChange={(e) => setEntidadEmisora(e.target.value)}
                    placeholder="Ej: Secretaría de Salud / Bomberos"
                    className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cum-radicado"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
              >
                Número de acta / radicado
              </label>
              <input
                id="cum-radicado"
                type="text"
                value={numeroRadicado}
                onChange={(e) => setNumeroRadicado(e.target.value)}
                placeholder="Ej: ACTA-2026-4812"
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
            {!modoRenovar && (
              <div>
                <label
                  htmlFor="cum-estado"
                  className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
                >
                  Estado de trámite
                </label>
                <select
                  id="cum-estado"
                  value={estadoTramite}
                  onChange={(e) =>
                    setEstadoTramite(e.target.value as EstadoTramiteCumplimiento)
                  }
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                >
                  {ESTADOS_TRAMITE.map((est) => (
                    <option key={est} value={est}>
                      {ESTADO_TRAMITE_CUMPLIMIENTO_META[est].label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gold-400">
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
                Vigencia y Semáforo de Vencimiento
              </span>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-neutral-200">
                <input
                  type="checkbox"
                  checked={esPermanente}
                  onChange={(e) => setEsPermanente(e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-600 bg-neutral-900 text-gold-400"
                />
                Documento permanente (sin vencimiento)
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="cum-emision"
                  className="mb-1 block text-xs font-semibold text-neutral-300"
                >
                  Fecha emisión
                </label>
                <input
                  id="cum-emision"
                  type="date"
                  value={fechaEmisionIso}
                  onChange={(e) => setFechaEmisionIso(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>

              {!esPermanente && (
                <>
                  <div>
                    <label
                      htmlFor="cum-vencimiento"
                      className="mb-1 block text-xs font-semibold text-neutral-300"
                    >
                      Fecha vencimiento {modoRenovar ? '*' : ''}
                    </label>
                    <input
                      id="cum-vencimiento"
                      type="date"
                      required={modoRenovar && !esPermanente}
                      value={fechaVencimientoIso}
                      onChange={(e) => setFechaVencimientoIso(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cum-periodicidad"
                      className="mb-1 block text-xs font-semibold text-neutral-300"
                    >
                      Periodicidad (días)
                    </label>
                    <input
                      id="cum-periodicidad"
                      type="number"
                      min={1}
                      max={3650}
                      value={periodicidadDias}
                      onChange={(e) => setPeriodicidadDias(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                    />
                  </div>
                </>
              )}
            </div>

            {!esPermanente && (
              <div className="flex flex-wrap gap-2">
                {[
                  { dias: 180, label: '+6 meses' },
                  { dias: 365, label: '+1 año' },
                  { dias: 730, label: '+2 años' },
                ].map((opt) => (
                  <button
                    key={opt.dias}
                    type="button"
                    onClick={() => aplicarVigenciaRapida(opt.dias)}
                    className="min-h-[36px] rounded-lg border border-neutral-700 bg-neutral-900 px-3 text-xs font-semibold text-neutral-200 transition hover:border-gold-400/50 hover:text-gold-300"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cum-costo"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
              >
                Costo trámite / renovación (COP)
              </label>
              <input
                id="cum-costo"
                type="number"
                min={0}
                value={costoRenovacionCOP}
                onChange={(e) => setCostoRenovacionCOP(e.target.value)}
                placeholder="0"
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="cum-responsable"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
              >
                Responsable interno
              </label>
              <input
                id="cum-responsable"
                type="text"
                value={responsableNombre}
                onChange={(e) => setResponsableNombre(e.target.value)}
                placeholder="Administrador"
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
          </div>

          {modoRenovar && Number(costoRenovacionCOP) > 0 && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-emerald-300">
                <input
                  type="checkbox"
                  checked={conciliarEnGastos}
                  onChange={(e) => setConciliarEnGastos(e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-600 bg-neutral-900 text-emerald-400"
                />
                Registrar pago offline automáticamente en /gastos (P&amp;L)
              </label>
              {conciliarEnGastos && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    aria-label="Origen de fondo del gasto"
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cum-ubicacion"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
              >
                Ubicación física en local
              </label>
              <input
                id="cum-ubicacion"
                type="text"
                value={ubicacionFisica}
                onChange={(e) => setUbicacionFisica(e.target.value)}
                placeholder="Carpeta Inspección · Mostrador"
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="cum-enlace"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
              >
                Enlace PDF / Drive (opcional)
              </label>
              <input
                id="cum-enlace"
                type="url"
                value={enlaceSoporte}
                onChange={(e) => setEnlaceSoporte(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
          </div>

          {!modoRenovar && (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-200">
              <input
                type="checkbox"
                checked={obligatorioInspeccion}
                onChange={(e) => setObligatorioInspeccion(e.target.checked)}
                className="h-4 w-4 rounded border-neutral-600 bg-neutral-900 text-gold-400"
              />
              Documento obligatorio en inspecciones de Secretaría de Salud / Alcaldía
            </label>
          )}

          <div>
            <label
              htmlFor="cum-notas"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
            >
              Notas y observaciones
            </label>
            <textarea
              id="cum-notas"
              rows={2}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Requisitos para la renovación, contacto del inspector o detalles del acta..."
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
              {modoRenovar
                ? 'Confirmar Renovación'
                : documentoEditar
                ? 'Guardar Cambios'
                : 'Registrar Permiso'}
            </Button>
          </div>
        </form>
      </div>
    </StorefrontDialog>
  );
}
