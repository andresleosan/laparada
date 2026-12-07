import React, { useEffect, useId, useState } from 'react';
import { Award, RefreshCw, X } from 'lucide-react';
import { StorefrontDialog } from '@/components/storefront/StorefrontDialog';
import { Button } from '@/components/ui/Button';
import { createToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { useNegocio } from '@/context/NegocioContext';
import type {
  ActualizarCarnetManipulacionInput,
  CarnetManipulacionPersonal,
  CrearCarnetManipulacionInput,
  RenovarCarnetManipulacionInput,
} from '@/types/cumplimiento';
import type { EmpleadoPersonal } from '@/types/personal';
import { obtenerFechaIsoColombia, sumarDiasAFechaIso } from '@/utils/lotesInventarioUtils';

export interface CarnetManipulacionModalProps {
  isOpen: boolean;
  onClose: () => void;
  carnetEditar?: CarnetManipulacionPersonal | null;
  modoRenovar?: boolean;
  empleadoPreseleccionado?: EmpleadoPersonal | null;
  empleados?: EmpleadoPersonal[];
  onCrear: (
    input: Omit<CrearCarnetManipulacionInput, 'negocioId'>
  ) => Promise<CarnetManipulacionPersonal>;
  onActualizar: (
    carnetId: string,
    updates: ActualizarCarnetManipulacionInput
  ) => Promise<void>;
  onRenovar: (
    carnetId: string,
    input: RenovarCarnetManipulacionInput
  ) => Promise<void>;
}

export function CarnetManipulacionModal({
  isOpen,
  onClose,
  carnetEditar,
  modoRenovar = false,
  empleadoPreseleccionado,
  empleados = [],
  onCrear,
  onActualizar,
  onRenovar,
}: CarnetManipulacionModalProps) {
  const generatedId = useId();
  const titleId = `carnet-manip-${generatedId.replace(/:/g, '')}-title`;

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

  const [empleadoId, setEmpleadoId] = useState('');
  const [empleadoNombre, setEmpleadoNombre] = useState('');
  const [documentoIdentidad, setDocumentoIdentidad] = useState('');
  const [cargo, setCargo] = useState('Cocinero');
  const [telefono, setTelefono] = useState('');
  const [numeroCarnet, setNumeroCarnet] = useState('');
  const [entidadCapacitadora, setEntidadCapacitadora] = useState(
    'Secretaría de Salud / SENA'
  );
  const [fechaCursoIso, setFechaCursoIso] = useState(hoyIso);
  const [fechaVencimientoCarnetIso, setFechaVencimientoCarnetIso] = useState(
    sumarDiasAFechaIso(hoyIso, 365)
  );
  const [examenesMedicosVigentes, setExamenesMedicosVigentes] = useState(true);
  const [fechaExamenMedicoIso, setFechaExamenMedicoIso] = useState(hoyIso);
  const [fechaVencimientoExamenIso, setFechaVencimientoExamenIso] = useState(
    sumarDiasAFechaIso(hoyIso, 365)
  );
  const [aptoManipulacion, setAptoManipulacion] = useState(true);
  const [requiereCarnet, setRequiereCarnet] = useState(true);
  const [notas, setNotas] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (carnetEditar) {
      const esRenovacion = Boolean(modoRenovar);
      setEmpleadoId(carnetEditar.empleadoId || '');
      setEmpleadoNombre(carnetEditar.empleadoNombre || '');
      setDocumentoIdentidad(carnetEditar.documentoIdentidad || '');
      setCargo(carnetEditar.cargo || 'Cocinero');
      setTelefono(carnetEditar.telefono || '');
      setNumeroCarnet(esRenovacion ? '' : carnetEditar.numeroCarnet || '');
      setEntidadCapacitadora(
        carnetEditar.entidadCapacitadora || 'Secretaría de Salud / SENA'
      );
      setFechaCursoIso(
        esRenovacion ? hoyIso : carnetEditar.fechaCursoIso || hoyIso
      );
      setFechaVencimientoCarnetIso(
        esRenovacion
          ? sumarDiasAFechaIso(hoyIso, 365)
          : carnetEditar.fechaVencimientoCarnetIso
      );
      setExamenesMedicosVigentes(
        esRenovacion ? true : carnetEditar.examenesMedicosVigentes
      );
      setFechaExamenMedicoIso(
        esRenovacion ? hoyIso : carnetEditar.fechaExamenMedicoIso || ''
      );
      setFechaVencimientoExamenIso(
        esRenovacion
          ? sumarDiasAFechaIso(hoyIso, 365)
          : carnetEditar.fechaVencimientoExamenIso || ''
      );
      setAptoManipulacion(
        esRenovacion ? true : carnetEditar.aptoManipulacion
      );
      setRequiereCarnet(carnetEditar.requiereCarnet);
      setNotas(carnetEditar.notas || '');
    } else if (empleadoPreseleccionado) {
      setEmpleadoId(empleadoPreseleccionado.id);
      setEmpleadoNombre(empleadoPreseleccionado.nombre);
      setDocumentoIdentidad(empleadoPreseleccionado.documento || '');
      setCargo(empleadoPreseleccionado.cargo || 'cocinero');
      setTelefono(empleadoPreseleccionado.telefono || '');
      setNumeroCarnet('');
      setEntidadCapacitadora('Secretaría de Salud / SENA');
      setFechaCursoIso(hoyIso);
      setFechaVencimientoCarnetIso(sumarDiasAFechaIso(hoyIso, 365));
      setExamenesMedicosVigentes(true);
      setFechaExamenMedicoIso(hoyIso);
      setFechaVencimientoExamenIso(sumarDiasAFechaIso(hoyIso, 365));
      setAptoManipulacion(true);
      setRequiereCarnet(true);
      setNotas('');
    } else {
      setEmpleadoId('');
      setEmpleadoNombre('');
      setDocumentoIdentidad('');
      setCargo('Cocinero');
      setTelefono('');
      setNumeroCarnet('');
      setEntidadCapacitadora('Secretaría de Salud / SENA');
      setFechaCursoIso(hoyIso);
      setFechaVencimientoCarnetIso(sumarDiasAFechaIso(hoyIso, 365));
      setExamenesMedicosVigentes(true);
      setFechaExamenMedicoIso(hoyIso);
      setFechaVencimientoExamenIso(sumarDiasAFechaIso(hoyIso, 365));
      setAptoManipulacion(true);
      setRequiereCarnet(true);
      setNotas('');
    }
  }, [isOpen, carnetEditar, modoRenovar, empleadoPreseleccionado, hoyIso]);

  if (!isOpen) return null;

  const handleSeleccionarEmpleado = (empId: string) => {
    setEmpleadoId(empId);
    const encontrado = empleados.find((e) => e.id === empId);
    if (encontrado) {
      setEmpleadoNombre(encontrado.nombre);
      setDocumentoIdentidad(encontrado.documento || '');
      setCargo(encontrado.cargo || '');
      setTelefono(encontrado.telefono || '');
    }
  };

  const aplicarUnAnio = () => {
    const base = fechaCursoIso || hoyIso;
    const vence = sumarDiasAFechaIso(base, 365);
    setFechaVencimientoCarnetIso(vence);
    setFechaVencimientoExamenIso(vence);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;

    if (empleadoNombre.trim().length < 2) {
      createToast('Ingresa el nombre completo del colaborador', 'error');
      return;
    }
    if (cargo.trim().length < 2) {
      createToast('Ingresa el cargo del colaborador', 'error');
      return;
    }
    if (entidadCapacitadora.trim().length < 2) {
      createToast('Ingresa la entidad certificadora del curso', 'error');
      return;
    }

    setGuardando(true);
    try {
      if (carnetEditar && modoRenovar) {
        await onRenovar(carnetEditar.id, {
          numeroCarnet: numeroCarnet.trim() || undefined,
          entidadCapacitadora: entidadCapacitadora.trim(),
          fechaCursoIso: fechaCursoIso || hoyIso,
          fechaVencimientoCarnetIso,
          examenesMedicosVigentes,
          fechaExamenMedicoIso: fechaExamenMedicoIso || undefined,
          fechaVencimientoExamenIso: fechaVencimientoExamenIso || undefined,
          aptoManipulacion,
          responsableNombre: responsableDefault,
          notas: notas.trim() || undefined,
        });
        createToast('Carnet de manipulación renovado', 'success');
      } else if (carnetEditar) {
        await onActualizar(carnetEditar.id, {
          empleadoId: empleadoId.trim() || undefined,
          empleadoNombre: empleadoNombre.trim(),
          documentoIdentidad: documentoIdentidad.trim(),
          cargo: cargo.trim(),
          telefono: telefono.trim(),
          numeroCarnet: numeroCarnet.trim(),
          entidadCapacitadora: entidadCapacitadora.trim(),
          fechaCursoIso: fechaCursoIso || undefined,
          fechaVencimientoCarnetIso,
          examenesMedicosVigentes,
          fechaExamenMedicoIso: fechaExamenMedicoIso || undefined,
          fechaVencimientoExamenIso: fechaVencimientoExamenIso || undefined,
          aptoManipulacion,
          requiereCarnet,
          notas: notas.trim(),
        });
        createToast('Carnet actualizado correctamente', 'success');
      } else {
        await onCrear({
          empleadoId: empleadoId.trim() || undefined,
          empleadoNombre: empleadoNombre.trim(),
          documentoIdentidad: documentoIdentidad.trim() || undefined,
          cargo: cargo.trim(),
          telefono: telefono.trim() || undefined,
          numeroCarnet: numeroCarnet.trim() || undefined,
          entidadCapacitadora: entidadCapacitadora.trim(),
          fechaCursoIso: fechaCursoIso || undefined,
          fechaVencimientoCarnetIso,
          examenesMedicosVigentes,
          fechaExamenMedicoIso: fechaExamenMedicoIso || undefined,
          fechaVencimientoExamenIso: fechaVencimientoExamenIso || undefined,
          aptoManipulacion,
          requiereCarnet,
          notas: notas.trim() || undefined,
          creadoPor: responsableDefault,
        });
        createToast('Carnet de manipulación registrado', 'success');
      }
      onClose();
    } catch (err) {
      createToast(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar el carnet de manipulación',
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
                <Award className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2
                id={titleId}
                className="font-display text-lg font-bold text-white"
              >
                {modoRenovar
                  ? 'Renovar Carnet de Manipulación'
                  : carnetEditar
                  ? 'Editar Carnet de Manipulación'
                  : 'Registrar Carnet de Manipulación'}
              </h2>
              <p className="text-xs text-neutral-400">
                Curso BPM anual + exámenes médicos (KOH, frotis faríngeo y coprológico)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={guardando}
            aria-label="Cerrar modal de carnet"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-400 transition hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {!carnetEditar && empleados.length > 0 && (
            <div>
              <label
                htmlFor="carnet-vincular-emp"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-gold-400"
              >
                Vincular colaborador de /personal (opcional)
              </label>
              <select
                id="carnet-vincular-emp"
                value={empleadoId}
                onChange={(e) => handleSeleccionarEmpleado(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              >
                <option value="">-- Ingreso manual o selecciona colaborador --</option>
                {empleados
                  .filter((e) => e.activo)
                  .map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nombre} · {emp.cargo}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {!modoRenovar && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="carnet-nombre"
                  className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
                >
                  Nombre del colaborador *
                </label>
                <input
                  id="carnet-nombre"
                  type="text"
                  required
                  value={empleadoNombre}
                  onChange={(e) => setEmpleadoNombre(e.target.value)}
                  placeholder="Nombre completo"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="carnet-cargo"
                  className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
                >
                  Cargo *
                </label>
                <input
                  id="carnet-cargo"
                  type="text"
                  required
                  value={cargo}
                  onChange={(e) => setCargo(e.target.value)}
                  placeholder="Cocinero / Auxiliar / Mesero"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="carnet-cc"
                  className="mb-1 block text-xs font-semibold text-neutral-300"
                >
                  Documento de identidad (CC)
                </label>
                <input
                  id="carnet-cc"
                  type="text"
                  value={documentoIdentidad}
                  onChange={(e) => setDocumentoIdentidad(e.target.value)}
                  placeholder="1090..."
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="carnet-tel"
                  className="mb-1 block text-xs font-semibold text-neutral-300"
                >
                  Teléfono / WhatsApp
                </label>
                <input
                  id="carnet-tel"
                  type="tel"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="3001234567"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="carnet-entidad"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
              >
                Entidad capacitadora *
              </label>
              <input
                id="carnet-entidad"
                type="text"
                required
                value={entidadCapacitadora}
                onChange={(e) => setEntidadCapacitadora(e.target.value)}
                placeholder="Secretaría de Salud / SENA"
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="carnet-num"
                className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
              >
                Número de carnet / certificado
              </label>
              <input
                id="carnet-num"
                type="text"
                value={numeroCarnet}
                onChange={(e) => setNumeroCarnet(e.target.value)}
                placeholder="MANIP-2026-104"
                className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-gold-400">
                Vigencia Curso y Exámenes Médicos
              </span>
              <button
                type="button"
                onClick={aplicarUnAnio}
                className="min-h-[36px] rounded-lg border border-gold-400/40 bg-gold-400/10 px-3 text-xs font-bold text-gold-300 transition hover:bg-gold-400/20"
              >
                +1 año desde curso
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="carnet-fecha-curso"
                  className="mb-1 block text-xs font-semibold text-neutral-300"
                >
                  Fecha realización curso
                </label>
                <input
                  id="carnet-fecha-curso"
                  type="date"
                  value={fechaCursoIso}
                  onChange={(e) => setFechaCursoIso(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="carnet-vence"
                  className="mb-1 block text-xs font-semibold text-neutral-300"
                >
                  Vencimiento carnet *
                </label>
                <input
                  id="carnet-vence"
                  type="date"
                  required
                  value={fechaVencimientoCarnetIso}
                  onChange={(e) => setFechaVencimientoCarnetIso(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="carnet-fecha-exam"
                  className="mb-1 block text-xs font-semibold text-neutral-300"
                >
                  Fecha exámenes médicos
                </label>
                <input
                  id="carnet-fecha-exam"
                  type="date"
                  value={fechaExamenMedicoIso}
                  onChange={(e) => setFechaExamenMedicoIso(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="carnet-vence-exam"
                  className="mb-1 block text-xs font-semibold text-neutral-300"
                >
                  Vencimiento exámenes médicos
                </label>
                <input
                  id="carnet-vence-exam"
                  type="date"
                  value={fechaVencimientoExamenIso}
                  onChange={(e) => setFechaVencimientoExamenIso(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap sm:gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-200">
                <input
                  type="checkbox"
                  checked={examenesMedicosVigentes}
                  onChange={(e) => setExamenesMedicosVigentes(e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-600 bg-neutral-900 text-emerald-400"
                />
                Exámenes médicos (KOH / Coprológico / Frotis) vigentes
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-200">
                <input
                  type="checkbox"
                  checked={aptoManipulacion}
                  onChange={(e) => setAptoManipulacion(e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-600 bg-neutral-900 text-emerald-400"
                />
                Concepto médico: APTO para manipular alimentos
              </label>
              {!modoRenovar && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-neutral-200">
                  <input
                    type="checkbox"
                    checked={requiereCarnet}
                    onChange={(e) => setRequiereCarnet(e.target.checked)}
                    className="h-4 w-4 rounded border-neutral-600 bg-neutral-900 text-gold-400"
                  />
                  Requiere carnet sanitario activo
                </label>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="carnet-notas"
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-neutral-300"
            >
              Notas y observaciones
            </label>
            <textarea
              id="carnet-notas"
              rows={2}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ubicación de copia física, restricciones médicas o recordatorios..."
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
                : carnetEditar
                ? 'Guardar Cambios'
                : 'Registrar Carnet'}
            </Button>
          </div>
        </form>
      </div>
    </StorefrontDialog>
  );
}
