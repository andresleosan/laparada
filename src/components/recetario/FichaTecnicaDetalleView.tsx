import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChefHat,
  Clock,
  Edit3,
  Flame,
  Layers,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Printer,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Thermometer,
  Utensils,
} from 'lucide-react';
import type {
  Insumo,
  ItemCatalogoRecetario,
  MovimientoKardex,
} from '@/types';
import { BadgesDieteticos } from '@/components/dieta/BadgesDieteticos';
import { createToast } from '@/components/ui/Toast';
import { formatearAlergenos } from '@/utils/alergenosUtils';
import { ESTACIONES_COCINA_META } from '@/utils/estacionesCocinaUtils';
import { formatCOP } from '@/utils/formatCOP';
import { getGourmetImage } from '@/utils/productImages';
import {
  DIFICULTAD_COCINA_META,
  ESCALAS_PORCION_RAPIDAS,
  MAX_ESCALA_PORCIONES,
  MIN_ESCALA_PORCIONES,
  calcularTiempoTotalFicha,
  escalarIngredientesFicha,
  formatearCantidadEscalada,
  formatearRangoTemperatura,
  generarTextoFichaCocinaWhatsApp,
  sanitizarFactorEscala,
} from '@/utils/recetarioUtils';

export interface FichaTecnicaDetalleViewProps {
  item: ItemCatalogoRecetario;
  insumos: Insumo[];
  movimientosKardex?: MovimientoKardex[];
  nombreNegocio?: string;
  escalaInicial?: number;
  puedeEditar?: boolean;
  mostrarCostos?: boolean;
  onEditarSop?: (item: ItemCatalogoRecetario) => void;
}

export function FichaTecnicaDetalleView({
  item,
  insumos,
  movimientosKardex = [],
  nombreNegocio = 'La Parada',
  escalaInicial = 1,
  puedeEditar = false,
  mostrarCostos = true,
  onEditarSop,
}: FichaTecnicaDetalleViewProps) {
  const [factorEscala, setFactorEscala] = useState<number>(() =>
    sanitizarFactorEscala(escalaInicial)
  );
  const [pasosCompletados, setPasosCompletados] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setFactorEscala(sanitizarFactorEscala(escalaInicial));
    setPasosCompletados({});
  }, [item.clave, escalaInicial]);

  const resultadoEscalado = useMemo(
    () =>
      escalarIngredientesFicha({
        item,
        factor: factorEscala,
        insumos,
        movimientosKardex,
      }),
    [item, factorEscala, insumos, movimientosKardex]
  );

  const estacionMeta = ESTACIONES_COCINA_META[item.estacionCocina];
  const ficha = item.fichaTecnica;
  const imagen =
    item.tipoEntidad !== 'sub_receta'
      ? getGourmetImage(item.nombre, item.imagenUrl)
      : undefined;

  const tiempoTotalMin = ficha
    ? calcularTiempoTotalFicha(ficha)
    : item.tiempoObjetivoMin;

  const togglePaso = (orden: number) => {
    setPasosCompletados((prev) => ({
      ...prev,
      [orden]: !prev[orden],
    }));
  };

  const handleWhatsApp = () => {
    const texto = generarTextoFichaCocinaWhatsApp(
      item,
      resultadoEscalado,
      nombreNegocio
    );
    const url = `https://wa.me/?text=${encodeURIComponent(texto)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    createToast({ title: 'Abriendo resumen de ficha en WhatsApp', type: 'info' });
  };

  const handleImprimirTarjeta = () => {
    window.print();
  };

  const tipoLabel =
    item.tipoEntidad === 'sub_receta'
      ? 'Sub-Receta Base'
      : item.tipoEntidad === 'combo'
        ? 'Combo'
        : 'Producto';

  return (
    <div className="space-y-4">
      {/* Cabecera de ficha técnica */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 sm:p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            {imagen ? (
              <img
                src={imagen}
                alt={item.nombre}
                className="h-16 w-16 sm:h-20 sm:w-20 shrink-0 rounded-xl object-cover border border-neutral-700"
              />
            ) : (
              <div className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
                <ChefHat className="h-8 w-8" aria-hidden="true" />
              </div>
            )}

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md border border-neutral-700 bg-neutral-800 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-neutral-200">
                  {tipoLabel}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${estacionMeta.badgeClass}`}
                >
                  <span aria-hidden="true">{estacionMeta.emoji}</span>
                  <span>{estacionMeta.label}</span>
                </span>
                {ficha ? (
                  <>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${DIFICULTAD_COCINA_META[ficha.dificultad].badgeClass}`}
                    >
                      {DIFICULTAD_COCINA_META[ficha.dificultad].label}
                    </span>
                    <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      SOP v{ficha.version}
                    </span>
                  </>
                ) : (
                  <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                    Sin SOP redactado
                  </span>
                )}
              </div>

              <h2 className="font-display text-xl sm:text-2xl font-black text-white leading-tight">
                {item.nombre}
              </h2>
              <p className="text-xs text-neutral-400">
                {item.categoria}
                {item.descripcion ? ` · ${item.descripcion}` : ''}
              </p>
            </div>
          </div>

          {/* Botones de acción táctiles >= 44px */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {puedeEditar && onEditarSop && (
              <button
                type="button"
                onClick={() => onEditarSop(item)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-black text-neutral-950 hover:bg-amber-400 shadow transition-colors"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                <span>{ficha ? 'Editar SOP' : 'Crear Ficha SOP'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleImprimirTarjeta}
              aria-label={`Imprimir tarjeta de cocina para ${item.nombre}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2 text-xs font-bold text-white hover:bg-neutral-700 transition-colors"
            >
              <Printer className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>Imprimir Tarjeta</span>
            </button>

            <button
              type="button"
              onClick={handleWhatsApp}
              aria-label={`Enviar ficha de ${item.nombre} por WhatsApp`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-900/40 transition-colors"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>WhatsApp</span>
            </button>
          </div>
        </div>

        {/* Tiempos, temperaturas y perfil dietético */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-2.5">
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              <Clock className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Tiempo Total
            </span>
            <p className="mt-0.5 font-display text-lg font-black text-white">
              {tiempoTotalMin} min
            </p>
            {ficha && (
              <span className="text-[11px] text-neutral-400">
                Mise {ficha.tiempoMiseEnPlaceMin}m + Cocción {ficha.tiempoCoccionMin}m
              </span>
            )}
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-2.5">
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              <Flame className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
              Temp. Cocción
            </span>
            <p className="mt-0.5 font-display text-base font-black text-white">
              {ficha
                ? formatearRangoTemperatura(
                    ficha.temperaturaCoccionMinC,
                    ficha.temperaturaCoccionMaxC
                  )
                : 'Según estación'}
            </p>
            {ficha?.emplatado.temperaturaServicioC !== undefined && (
              <span className="text-[11px] text-neutral-400">
                Servicio: {ficha.emplatado.temperaturaServicioC} °C
              </span>
            )}
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-2.5">
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              <Thermometer className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              Conservación
            </span>
            <p className="mt-0.5 font-display text-base font-black text-white">
              {ficha?.temperaturaConservacionC !== undefined
                ? `${ficha.temperaturaConservacionC} °C`
                : 'Cadena estándar'}
            </p>
            {ficha?.vidaUtilHoras !== undefined && (
              <span className="text-[11px] text-neutral-400">
                Vida útil: {ficha.vidaUtilHoras} h
              </span>
            )}
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-2.5">
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              <Layers className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              Rendimiento ({factorEscala}×)
            </span>
            <p className="mt-0.5 font-display text-lg font-black text-gold-400">
              {resultadoEscalado.rendimientoTotal} {resultadoEscalado.unidadRendimiento}
            </p>
            {mostrarCostos && resultadoEscalado.costoTotalEscaladoCOP > 0 && (
              <span className="text-[11px] font-mono text-neutral-300">
                Costo: {formatCOP(resultadoEscalado.costoTotalEscaladoCOP)}
              </span>
            )}
          </div>
        </div>

        {/* Alerta de alérgenos y perfil dietético */}
        {item.tipoEntidad !== 'sub_receta' && (
          <div className="mt-3 space-y-2">
            {item.perfilDietetico.alergenos.length > 0 && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-500/50 bg-red-950/35 px-3 py-2 text-xs text-red-200"
              >
                <ShieldAlert className="h-4 w-4 shrink-0 text-red-400 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-black uppercase tracking-wide">
                    Alérgenos presentes:
                  </span>{' '}
                  <span className="font-semibold">
                    {formatearAlergenos(item.perfilDietetico.alergenos)}
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <BadgesDieteticos
                perfil={item.perfilDietetico}
                mostrarNutricion
              />
              {!item.perfilDietetico.declarado && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  Alérgenos pendientes de declarar en /productos
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Escalador interactivo de porciones 1x - 20x */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-black uppercase tracking-wider text-white">
              Escalador de Porciones (1× – 20×)
            </h3>
            <p className="text-xs text-neutral-400">
              Recalcula automáticamente gramajes, verificación de bodega y empaques
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFactorEscala((prev) => sanitizarFactorEscala(prev - 1))}
              disabled={factorEscala <= MIN_ESCALA_PORCIONES}
              aria-label="Disminuir escala de porciones"
              className="grid h-11 w-11 place-items-center rounded-xl border border-neutral-700 bg-neutral-800 text-white hover:bg-neutral-700 disabled:opacity-40"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>

            {ESCALAS_PORCION_RAPIDAS.map((escala) => (
              <button
                key={escala}
                type="button"
                onClick={() => setFactorEscala(escala)}
                aria-pressed={factorEscala === escala}
                className={`min-h-[44px] min-w-[44px] rounded-xl border px-2.5 font-mono text-xs font-black transition-colors ${
                  factorEscala === escala
                    ? 'border-amber-400 bg-amber-500 text-neutral-950 shadow'
                    : 'border-neutral-700 bg-neutral-800 text-neutral-300 hover:text-white'
                }`}
              >
                {escala}×
              </button>
            ))}

            <button
              type="button"
              onClick={() => setFactorEscala((prev) => sanitizarFactorEscala(prev + 1))}
              disabled={factorEscala >= MAX_ESCALA_PORCIONES}
              aria-label="Aumentar escala de porciones"
              className="grid h-11 w-11 place-items-center rounded-xl border border-neutral-700 bg-neutral-800 text-white hover:bg-neutral-700 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Ingredientes y componentes de combo */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 shadow-lg space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-black text-white flex items-center gap-2">
              <Utensils className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>Ingredientes Escalados ({factorEscala}×)</span>
            </h3>
            {resultadoEscalado.insumosFaltantesCount > 0 && (
              <span className="rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-bold text-red-300">
                {resultadoEscalado.insumosFaltantesCount} con stock insuficiente
              </span>
            )}
          </div>

          {item.componentesCombo && item.componentesCombo.length > 0 && (
            <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-2.5 text-xs">
              <span className="font-bold text-amber-300 block mb-1">
                Componentes del combo (por 1×):
              </span>
              <ul className="space-y-0.5 text-neutral-300">
                {item.componentesCombo.map((comp) => (
                  <li key={comp.productoId}>
                    • {comp.cantidad * factorEscala}× {comp.nombre}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {resultadoEscalado.ingredientes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-neutral-700 p-4 text-center text-xs text-neutral-400">
              Este ítem aún no tiene escandallo de ingredientes vinculado en /productos o /inventario.
            </p>
          ) : (
            <ul className="space-y-2">
              {resultadoEscalado.ingredientes.map((ing) => (
                <li
                  key={ing.insumoId}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                    ing.alcanzaStock
                      ? 'border-neutral-800 bg-neutral-950/60'
                      : 'border-red-500/40 bg-red-950/20'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-white">{ing.nombre}</span>
                      {ing.esSubReceta && (
                        <span className="rounded border border-[#C9A84C]/40 bg-[#C9A84C]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#E5C158]">
                          Sub-receta
                        </span>
                      )}
                      {!ing.alcanzaStock && (
                        <span className="rounded border border-red-500/40 bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
                          Stock: {ing.stockActual ?? 0} {ing.unidad}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-neutral-400">
                      Base 1×: {formatearCantidadEscalada(ing.cantidadBase, ing.unidad)}
                    </span>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-black text-amber-300">
                      {formatearCantidadEscalada(ing.cantidadEscalada, ing.unidad)}
                    </p>
                    {mostrarCostos && ing.subtotalCostoEscaladoCOP > 0 && (
                      <span className="font-mono text-[11px] text-neutral-400">
                        {formatCOP(ing.subtotalCostoEscaladoCOP)}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {resultadoEscalado.empaques.length > 0 && (
            <div className="pt-2 border-t border-neutral-800 space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-bold text-teal-300">
                <Package className="h-3.5 w-3.5" aria-hidden="true" />
                Empaque Para Llevar / Domicilio
              </span>
              <ul className="space-y-1">
                {resultadoEscalado.empaques.map((emp) => (
                  <li
                    key={emp.insumoId}
                    className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-1.5 text-xs"
                  >
                    <span className="text-neutral-200">{emp.nombre}</span>
                    <span className="font-mono font-bold text-teal-300">
                      {formatearCantidadEscalada(emp.cantidadEscalada, emp.unidad)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Estándar de Emplatado, Equipos y Notas del Chef */}
        <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 shadow-lg space-y-3">
          <h3 className="font-display text-base font-black text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>Estándar de Emplatado & Equipos</span>
          </h3>

          {ficha ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                    Vajilla / Presentación Salón
                  </span>
                  <p className="mt-1 font-semibold text-white">
                    {ficha.emplatado.vajillaEmpaqueSalon || 'Según estándar de estación'}
                  </p>
                </div>

                <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                    Empaque Domicilio
                  </span>
                  <p className="mt-1 font-semibold text-white">
                    {ficha.emplatado.empaqueDomicilio || 'Empaque sellado estándar'}
                  </p>
                </div>

                {ficha.emplatado.guarnicionDecoracion && (
                  <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-2.5 sm:col-span-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                      Guarnición / Salsas / Decoración
                    </span>
                    <p className="mt-1 font-semibold text-white">
                      {ficha.emplatado.guarnicionDecoracion}
                    </p>
                  </div>
                )}
              </div>

              {ficha.emplatado.pesoPorcionGramos !== undefined && (
                <p className="text-neutral-300">
                  Peso estándar por porción:{' '}
                  <strong className="font-mono text-white">
                    {ficha.emplatado.pesoPorcionGramos} g
                  </strong>
                </p>
              )}

              {ficha.emplatado.notasPresentacion && (
                <p className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-2.5 text-neutral-300">
                  {ficha.emplatado.notasPresentacion}
                </p>
              )}

              {ficha.equiposUtensilios.length > 0 && (
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block mb-1.5">
                    Equipos y Utensilios Requeridos
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ficha.equiposUtensilios.map((eq) => (
                      <span
                        key={eq}
                        className="rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-[11px] font-semibold text-neutral-200"
                      >
                        {eq}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {ficha.puntosClaveChef && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-amber-200">
                  <span className="font-black uppercase text-[10px] tracking-wider block">
                    Puntos Clave del Chef
                  </span>
                  <p className="mt-0.5 font-medium">{ficha.puntosClaveChef}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-neutral-700 p-4 text-center space-y-2">
              <p className="text-xs text-neutral-400">
                No hay estándar de emplatado ni equipos definidos para este ítem.
              </p>
              {puedeEditar && onEditarSop && (
                <button
                  type="button"
                  onClick={() => onEditarSop(item)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  <span>Redactar Ficha SOP</span>
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {/* SOP Paso a Paso Interactivo */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 sm:p-5 shadow-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-black text-white">
              Procedimiento Operativo Estándar (SOP Paso a Paso)
            </h3>
            <p className="text-xs text-neutral-400">
              Toca cada paso para marcar avance durante la preparación en cocina
            </p>
          </div>

          {ficha && Object.values(pasosCompletados).some(Boolean) && (
            <button
              type="button"
              onClick={() => setPasosCompletados({})}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2 text-xs font-bold text-neutral-300 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reiniciar checklist</span>
            </button>
          )}
        </div>

        {!ficha || ficha.pasos.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-700 p-6 text-center text-xs text-neutral-400">
            Este ítem aún no tiene procedimiento SOP paso a paso.
          </div>
        ) : (
          <ol className="space-y-2.5">
            {ficha.pasos.map((paso) => {
              const hecho = Boolean(pasosCompletados[paso.orden]);
              return (
                <li key={paso.orden}>
                  <button
                    type="button"
                    onClick={() => togglePaso(paso.orden)}
                    aria-pressed={hecho}
                    className={`w-full min-h-[44px] rounded-xl border p-3 text-left transition-colors ${
                      hecho
                        ? 'border-emerald-500/50 bg-emerald-950/30'
                        : paso.puntoCriticoControl
                          ? 'border-amber-500/50 bg-amber-950/20 hover:bg-amber-950/30'
                          : 'border-neutral-800 bg-neutral-950/70 hover:bg-neutral-800/60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-black ${
                          hecho
                            ? 'border-emerald-500 bg-emerald-500 text-neutral-950'
                            : 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {hecho ? <Check className="h-4 w-4" /> : paso.orden}
                      </span>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-black ${
                              hecho ? 'line-through text-neutral-400' : 'text-white'
                            }`}
                          >
                            {paso.titulo}
                          </span>
                          {paso.duracionMin !== undefined && paso.duracionMin > 0 && (
                            <span className="rounded border border-neutral-700 bg-neutral-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-neutral-300">
                              ⏱ {paso.duracionMin} min
                            </span>
                          )}
                          {paso.temperaturaC !== undefined && (
                            <span className="rounded border border-orange-500/40 bg-orange-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-orange-300">
                              🌡 {paso.temperaturaC} °C
                            </span>
                          )}
                          {paso.puntoCriticoControl && (
                            <span className="rounded border border-red-500/50 bg-red-500/20 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-red-300">
                              PCC · Punto Crítico
                            </span>
                          )}
                        </div>

                        <p
                          className={`text-xs leading-relaxed ${
                            hecho ? 'text-neutral-500' : 'text-neutral-300'
                          }`}
                        >
                          {paso.instruccion}
                        </p>

                        {paso.puntoCriticoControl && paso.notaControl && (
                          <div className="mt-1 rounded-lg border border-red-500/40 bg-red-950/30 px-2.5 py-1.5 text-[11px] font-bold text-red-200">
                            PCC Control: {paso.notaControl}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Tarjeta de cocina imprimible (solo visible en impresión @media print) */}
      <section
        id="ficha-tecnica-cocina-impresion"
        className="hidden print:block"
        aria-label="Tarjeta imprimible de cocina"
      >
        <div className="border-2 border-black p-4 text-black bg-white space-y-3">
          <header className="flex items-start justify-between border-b-2 border-black pb-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest">
                {nombreNegocio} · TARJETA ESTACIÓN DE COCINA
              </p>
              <h1 className="text-lg font-black uppercase">{item.nombre}</h1>
              <p className="text-xs">
                Estación: {estacionMeta.label} · Escala: {factorEscala}× (
                {resultadoEscalado.rendimientoTotal} {resultadoEscalado.unidadRendimiento})
              </p>
            </div>
            <div className="text-right text-xs">
              <p className="font-bold">
                {ficha ? `SOP v${ficha.version}` : 'SIN SOP'}
              </p>
              <p>Objetivo: {tiempoTotalMin} min</p>
              {ficha && (
                <p>
                  Cocción:{' '}
                  {formatearRangoTemperatura(
                    ficha.temperaturaCoccionMinC,
                    ficha.temperaturaCoccionMaxC
                  )}
                </p>
              )}
            </div>
          </header>

          {item.perfilDietetico.alergenos.length > 0 && (
            <div className="border border-black p-2 text-xs font-bold">
              ALÉRGENOS: {formatearAlergenos(item.perfilDietetico.alergenos)}
            </div>
          )}

          {resultadoEscalado.ingredientes.length > 0 && (
            <div>
              <h2 className="text-xs font-black uppercase border-b border-black pb-0.5 mb-1">
                Ingredientes ({factorEscala}×)
              </h2>
              <ul className="text-xs space-y-0.5">
                {resultadoEscalado.ingredientes.map((ing) => (
                  <li key={ing.insumoId} className="flex justify-between">
                    <span>{ing.nombre}</span>
                    <span className="font-bold">
                      {formatearCantidadEscalada(ing.cantidadEscalada, ing.unidad)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {ficha && ficha.pasos.length > 0 && (
            <div>
              <h2 className="text-xs font-black uppercase border-b border-black pb-0.5 mb-1">
                Procedimiento SOP
              </h2>
              <ol className="text-xs space-y-1">
                {ficha.pasos.map((paso) => (
                  <li key={paso.orden}>
                    <strong>
                      {paso.orden}. {paso.titulo}
                      {paso.puntoCriticoControl ? ' [PCC]' : ''}:
                    </strong>{' '}
                    {paso.instruccion}
                    {paso.notaControl ? ` (Control: ${paso.notaControl})` : ''}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {ficha && (
            <footer className="border-t border-black pt-2 text-xs space-y-0.5">
              {ficha.emplatado.vajillaEmpaqueSalon && (
                <p>
                  <strong>Emplatado Salón:</strong> {ficha.emplatado.vajillaEmpaqueSalon}
                </p>
              )}
              {ficha.emplatado.empaqueDomicilio && (
                <p>
                  <strong>Empaque Domicilio:</strong> {ficha.emplatado.empaqueDomicilio}
                </p>
              )}
              {ficha.puntosClaveChef && (
                <p>
                  <strong>Nota Chef:</strong> {ficha.puntosClaveChef}
                </p>
              )}
            </footer>
          )}
        </div>
      </section>
    </div>
  );
}
