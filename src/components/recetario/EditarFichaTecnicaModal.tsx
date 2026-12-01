import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChefHat,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { StorefrontDialog } from '@/components/storefront/StorefrontDialog';
import { createToast } from '@/components/ui/Toast';
import type {
  EstacionCocina,
  FichaTecnicaCocina,
  GuardarFichaTecnicaInput,
  ItemCatalogoRecetario,
  NivelDificultadCocina,
  PasoPreparacionSop,
} from '@/types';
import {
  ESTACIONES_COCINA_META,
  ESTACIONES_COCINA_ORDEN,
} from '@/utils/estacionesCocinaUtils';
import {
  DIFICULTAD_COCINA_META,
  EQUIPOS_COCINA_SUGERIDOS,
  generarPlantillaSopSugerida,
  sanitizarFichaTecnicaInput,
  validarFichaTecnicaInput,
} from '@/utils/recetarioUtils';

export interface EditarFichaTecnicaModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: ItemCatalogoRecetario | null;
  saving?: boolean;
  onSave: (input: GuardarFichaTecnicaInput) => Promise<FichaTecnicaCocina | void>;
  onDelete?: (fichaId: string) => Promise<void>;
}

function buildInitialDraft(item: ItemCatalogoRecetario): GuardarFichaTecnicaInput {
  if (item.fichaTecnica) {
    return {
      tipoEntidad: item.tipoEntidad,
      entidadId: item.entidadId,
      entidadNombre: item.nombre,
      estacionCocina: item.fichaTecnica.estacionCocina || item.estacionCocina,
      dificultad: item.fichaTecnica.dificultad,
      porcionesBase: item.fichaTecnica.porcionesBase,
      unidadRendimiento: item.fichaTecnica.unidadRendimiento,
      tiempoMiseEnPlaceMin: item.fichaTecnica.tiempoMiseEnPlaceMin,
      tiempoCoccionMin: item.fichaTecnica.tiempoCoccionMin,
      temperaturaCoccionMinC: item.fichaTecnica.temperaturaCoccionMinC,
      temperaturaCoccionMaxC: item.fichaTecnica.temperaturaCoccionMaxC,
      temperaturaConservacionC: item.fichaTecnica.temperaturaConservacionC,
      vidaUtilHoras: item.fichaTecnica.vidaUtilHoras,
      equiposUtensilios: [...item.fichaTecnica.equiposUtensilios],
      pasos: item.fichaTecnica.pasos.map((p) => ({ ...p })),
      emplatado: { ...item.fichaTecnica.emplatado },
      puntosClaveChef: item.fichaTecnica.puntosClaveChef || '',
    };
  }
  return generarPlantillaSopSugerida(item);
}

export function EditarFichaTecnicaModal({
  isOpen,
  onClose,
  item,
  saving = false,
  onSave,
  onDelete,
}: EditarFichaTecnicaModalProps) {
  const [draft, setDraft] = useState<GuardarFichaTecnicaInput | null>(null);
  const [equipoNuevo, setEquipoNuevo] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !item) return;
    setDraft(buildInitialDraft(item));
    setEquipoNuevo('');
    setErrorMsg(null);
  }, [isOpen, item]);

  if (!isOpen || !item || !draft) return null;

  const toggleEquipo = (equipo: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const existe = prev.equiposUtensilios.includes(equipo);
      return {
        ...prev,
        equiposUtensilios: existe
          ? prev.equiposUtensilios.filter((e) => e !== equipo)
          : [...prev.equiposUtensilios, equipo],
      };
    });
  };

  const agregarEquipoLibre = () => {
    const limpio = equipoNuevo.trim();
    if (!limpio) return;
    setDraft((prev) => {
      if (!prev) return prev;
      if (prev.equiposUtensilios.includes(limpio)) return prev;
      return {
        ...prev,
        equiposUtensilios: [...prev.equiposUtensilios, limpio],
      };
    });
    setEquipoNuevo('');
  };

  const actualizarPaso = (index: number, patch: Partial<PasoPreparacionSop>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const pasos = prev.pasos.map((p, idx) =>
        idx === index ? { ...p, ...patch } : p
      );
      return { ...prev, pasos };
    });
  };

  const agregarPaso = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        pasos: [
          ...prev.pasos,
          {
            orden: prev.pasos.length + 1,
            titulo: '',
            instruccion: '',
          },
        ],
      };
    });
  };

  const moverPaso = (index: number, direccion: -1 | 1) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const destino = index + direccion;
      if (destino < 0 || destino >= prev.pasos.length) return prev;
      const copia = [...prev.pasos];
      const [movido] = copia.splice(index, 1);
      copia.splice(destino, 0, movido);
      return {
        ...prev,
        pasos: copia.map((p, i) => ({ ...p, orden: i + 1 })),
      };
    });
  };

  const eliminarPaso = (index: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const copia = prev.pasos
        .filter((_, i) => i !== index)
        .map((p, i) => ({ ...p, orden: i + 1 }));
      return { ...prev, pasos: copia };
    });
  };

  const handleCargarPlantilla = () => {
    setDraft(generarPlantillaSopSugerida(item));
    setErrorMsg(null);
    createToast({ title: 'Plantilla sugerida cargada', type: 'info' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = sanitizarFichaTecnicaInput(draft);
    const validacion = validarFichaTecnicaInput(limpio);
    if (!validacion.valida) {
      setErrorMsg(validacion.errores[0]);
      return;
    }

    setErrorMsg(null);
    try {
      await onSave(limpio);
      createToast({
        title: item.fichaTecnica
          ? `Ficha SOP actualizada (${item.nombre})`
          : `Ficha SOP creada (${item.nombre})`,
        type: 'success',
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo guardar la ficha técnica'
      );
    }
  };

  const handleDelete = async () => {
    if (!item.fichaTecnica || !onDelete) return;
    if (!window.confirm(`¿Eliminar la ficha técnica SOP de "${item.nombre}"?`)) {
      return;
    }
    try {
      await onDelete(item.fichaTecnica.id);
      createToast({ title: 'Ficha técnica eliminada', type: 'info' });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo eliminar la ficha técnica'
      );
    }
  };

  return (
    <StorefrontDialog
      labelledBy="editar-ficha-sop-title"
      onClose={onClose}
      onBackdropClick={onClose}
      canClose={!saving}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-xs"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-amber-500/35 bg-neutral-950 text-white shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 bg-neutral-900 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-400">
              <ChefHat className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="editar-ficha-sop-title"
                className="font-display text-lg font-black text-white truncate"
              >
                {item.fichaTecnica ? 'Editar Ficha Técnica SOP' : 'Crear Ficha Técnica SOP'} ·{' '}
                {item.nombre}
              </h2>
              <p className="text-xs text-neutral-400">
                Estándar operativo paso a paso, temperaturas, emplatado y control PCC
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCargarPlantilla}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Cargar plantilla sugerida</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="Cerrar editor de ficha técnica"
              className="grid h-11 w-11 place-items-center rounded-xl border border-neutral-800 bg-neutral-900 text-neutral-300 hover:bg-neutral-800 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/50 bg-red-950/40 px-3.5 py-2.5 text-xs font-bold text-red-200"
            >
              {errorMsg}
            </div>
          )}

          {/* Parámetros operativos */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Estación KDS</span>
              <select
                value={draft.estacionCocina || 'general'}
                onChange={(e) =>
                  setDraft({ ...draft, estacionCocina: e.target.value as EstacionCocina })
                }
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              >
                {ESTACIONES_COCINA_ORDEN.map((est) => (
                  <option key={est} value={est}>
                    {ESTACIONES_COCINA_META[est].emoji} {ESTACIONES_COCINA_META[est].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Dificultad</span>
              <select
                value={draft.dificultad}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    dificultad: e.target.value as NivelDificultadCocina,
                  })
                }
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              >
                {Object.values(DIFICULTAD_COCINA_META).map((meta) => (
                  <option key={meta.id} value={meta.id}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Porciones Base</span>
              <input
                type="number"
                min={0.1}
                max={500}
                step="0.1"
                value={draft.porcionesBase}
                onChange={(e) =>
                  setDraft({ ...draft, porcionesBase: Number(e.target.value) || 1 })
                }
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Unidad Rendimiento</span>
              <input
                type="text"
                value={draft.unidadRendimiento}
                onChange={(e) =>
                  setDraft({ ...draft, unidadRendimiento: e.target.value })
                }
                placeholder="porciones, litros..."
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Mise en Place (min)</span>
              <input
                type="number"
                min={0}
                max={600}
                value={draft.tiempoMiseEnPlaceMin}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    tiempoMiseEnPlaceMin: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Cocción (min)</span>
              <input
                type="number"
                min={0}
                max={600}
                value={draft.tiempoCoccionMin}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    tiempoCoccionMin: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Temp. Cocción Mín (°C)</span>
              <input
                type="number"
                min={-40}
                max={300}
                value={draft.temperaturaCoccionMinC ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    temperaturaCoccionMinC:
                      e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
                placeholder="Ej: 175"
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Temp. Cocción Máx (°C)</span>
              <input
                type="number"
                min={-40}
                max={300}
                value={draft.temperaturaCoccionMaxC ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    temperaturaCoccionMaxC:
                      e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
                placeholder="Ej: 185"
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Temp. Conservación (°C)</span>
              <input
                type="number"
                min={-40}
                max={100}
                value={draft.temperaturaConservacionC ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    temperaturaConservacionC:
                      e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
                placeholder="Ej: 4"
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Vida Útil (horas)</span>
              <input
                type="number"
                min={0}
                max={720}
                value={draft.vidaUtilHoras ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    vidaUtilHoras:
                      e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
                placeholder="Ej: 48"
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Temp. Servicio (°C)</span>
              <input
                type="number"
                min={-40}
                max={300}
                value={draft.emplatado.temperaturaServicioC ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    emplatado: {
                      ...draft.emplatado,
                      temperaturaServicioC:
                        e.target.value === '' ? undefined : Number(e.target.value),
                    },
                  })
                }
                placeholder="Ej: 70"
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Peso Porción (g)</span>
              <input
                type="number"
                min={1}
                max={50000}
                value={draft.emplatado.pesoPorcionGramos ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    emplatado: {
                      ...draft.emplatado,
                      pesoPorcionGramos:
                        e.target.value === '' ? undefined : Number(e.target.value),
                    },
                  })
                }
                placeholder="Ej: 260"
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>
          </div>

          {/* Equipos y utensilios */}
          <div className="space-y-2">
            <span className="block text-xs font-bold text-neutral-300">
              Equipos y Utensilios Requeridos
            </span>
            <div className="flex flex-wrap gap-1.5">
              {EQUIPOS_COCINA_SUGERIDOS.map((eq) => {
                const activo = draft.equiposUtensilios.includes(eq);
                return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() => toggleEquipo(eq)}
                    aria-pressed={activo}
                    className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      activo
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-neutral-700 bg-neutral-900 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {eq}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={equipoNuevo}
                onChange={(e) => setEquipoNuevo(e.target.value)}
                placeholder="Añadir otro utensilio..."
                className="flex-1 min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
              <button
                type="button"
                onClick={agregarEquipoLibre}
                className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-800 px-3 text-xs font-bold text-white hover:bg-neutral-700"
              >
                Agregar
              </button>
            </div>
          </div>

          {/* Pasos SOP */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                Pasos del Procedimiento SOP ({draft.pasos.length})
              </span>
              <button
                type="button"
                onClick={agregarPaso}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Agregar Paso</span>
              </button>
            </div>

            <div className="space-y-3">
              {draft.pasos.map((paso, index) => (
                <div
                  key={`paso-${index}`}
                  className="rounded-2xl border border-neutral-800 bg-neutral-900 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black text-amber-400">
                      Paso #{index + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moverPaso(index, -1)}
                        disabled={index === 0}
                        aria-label={`Subir paso ${index + 1}`}
                        className="grid h-9 w-9 place-items-center rounded-lg border border-neutral-700 bg-neutral-800 text-neutral-300 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moverPaso(index, 1)}
                        disabled={index === draft.pasos.length - 1}
                        aria-label={`Bajar paso ${index + 1}`}
                        className="grid h-9 w-9 place-items-center rounded-lg border border-neutral-700 bg-neutral-800 text-neutral-300 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => eliminarPaso(index)}
                        disabled={draft.pasos.length <= 1}
                        aria-label={`Eliminar paso ${index + 1}`}
                        className="grid h-9 w-9 place-items-center rounded-lg border border-red-500/40 bg-red-950/30 text-red-300 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={paso.titulo}
                      onChange={(e) => actualizarPaso(index, { titulo: e.target.value })}
                      placeholder="Título corto del paso *"
                      className="sm:col-span-2 min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      max={600}
                      value={paso.duracionMin ?? ''}
                      onChange={(e) =>
                        actualizarPaso(index, {
                          duracionMin:
                            e.target.value === '' ? undefined : Number(e.target.value),
                        })
                      }
                      placeholder="Minutos"
                      className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs text-white"
                    />
                    <input
                      type="number"
                      min={-40}
                      max={300}
                      value={paso.temperaturaC ?? ''}
                      onChange={(e) =>
                        actualizarPaso(index, {
                          temperaturaC:
                            e.target.value === '' ? undefined : Number(e.target.value),
                        })
                      }
                      placeholder="Temp °C"
                      className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs text-white"
                    />
                  </div>

                  <textarea
                    rows={2}
                    value={paso.instruccion}
                    onChange={(e) =>
                      actualizarPaso(index, { instruccion: e.target.value })
                    }
                    placeholder="Instrucción operativa clara para el cocinero *"
                    className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-xs text-white"
                  />

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-red-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(paso.puntoCriticoControl)}
                        onChange={(e) =>
                          actualizarPaso(index, {
                            puntoCriticoControl: e.target.checked,
                          })
                        }
                        className="h-4 w-4 rounded accent-red-500"
                      />
                      <ShieldAlert className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                      <span>Marcar como Punto Crítico de Control (PCC)</span>
                    </label>

                    {paso.puntoCriticoControl && (
                      <input
                        type="text"
                        value={paso.notaControl || ''}
                        onChange={(e) =>
                          actualizarPaso(index, { notaControl: e.target.value })
                        }
                        placeholder="Límite crítico (ej: centro >= 74 °C)"
                        className="flex-1 min-h-[38px] rounded-xl border border-red-500/40 bg-neutral-950 px-3 text-xs text-white"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Estándar de Emplatado y Notas del Chef */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Vajilla / Empaque Salón</span>
              <input
                type="text"
                value={draft.emplatado.vajillaEmpaqueSalon || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    emplatado: {
                      ...draft.emplatado,
                      vajillaEmpaqueSalon: e.target.value,
                    },
                  })
                }
                placeholder="Ej: Canasta metálica con papel antigrasa"
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-neutral-300">Empaque Domicilio</span>
              <input
                type="text"
                value={draft.emplatado.empaqueDomicilio || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    emplatado: {
                      ...draft.emplatado,
                      empaqueDomicilio: e.target.value,
                    },
                  })
                }
                placeholder="Ej: Caja kraft ventilada + copa salsa 30 mL"
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>

            <label className="block space-y-1 text-xs sm:col-span-2">
              <span className="font-bold text-neutral-300">Guarnición / Decoración</span>
              <input
                type="text"
                value={draft.emplatado.guarnicionDecoracion || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    emplatado: {
                      ...draft.emplatado,
                      guarnicionDecoracion: e.target.value,
                    },
                  })
                }
                placeholder="Ej: Salsa de ajo aparte + servilleta doble"
                className="w-full min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white"
              />
            </label>

            <label className="block space-y-1 text-xs sm:col-span-2">
              <span className="font-bold text-neutral-300">Puntos Clave del Chef</span>
              <textarea
                rows={2}
                value={draft.puntosClaveChef || ''}
                onChange={(e) =>
                  setDraft({ ...draft, puntosClaveChef: e.target.value })
                }
                placeholder="Consejos críticos de calidad, alergias o textura..."
                className="w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs text-white"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-800 bg-neutral-900 px-5 py-3.5">
          <div>
            {item.fichaTecnica && onDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-950/30 px-3.5 py-2 text-xs font-bold text-red-300 hover:bg-red-950/50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Eliminar Ficha</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-800 px-4 py-2 text-xs font-bold text-neutral-300 hover:text-white"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-neutral-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? 'Guardando...' : 'Guardar Ficha SOP'}</span>
            </button>
          </div>
        </div>
      </form>
    </StorefrontDialog>
  );
}
