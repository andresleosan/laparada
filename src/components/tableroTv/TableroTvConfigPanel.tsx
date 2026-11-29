import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Monitor,
  QrCode,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Tv,
} from 'lucide-react';
import { useTableroTvAdmin } from '@/hooks/useTableroTvAdmin';
import type {
  CategoriaProducto,
  Combo,
  ConfiguracionTableroTv,
  DensidadTableroTv,
  DestinoQrTableroTv,
  ModoControl86Tv,
  OrientacionTableroTv,
  Producto,
  TemaTableroTv,
} from '@/types';
import {
  construirDiapositivasMenuTv,
  construirUrlTableroTv,
  DENSIDAD_TABLERO_TV_META,
  generarMensajeWhatsAppEnlaceTv,
  INTERVALO_ROTACION_MAX_SEG,
  INTERVALO_ROTACION_MIN_SEG,
  TEMAS_TABLERO_TV_META,
} from '@/utils/tableroTvUtils';
import { Button } from '@/components/ui/Button';
import { createToast } from '@/components/ui/Toast';
import { TableroMenuBoardView } from './TableroMenuBoardView';

export interface TableroTvConfigPanelProps {
  productos: Producto[];
  combos: Combo[];
  categorias: CategoriaProducto[];
  ahora: Date;
}

const INTERVALOS_RAPIDOS = [8, 12, 18, 30] as const;

export function TableroTvConfigPanel({
  productos,
  combos,
  categorias,
  ahora,
}: TableroTvConfigPanelProps) {
  const { negocio, config, promociones, loading, saving, guardar, restablecer } =
    useTableroTvAdmin();

  const [draft, setDraft] = useState<ConfiguracionTableroTv>(config);
  const [previewOrientacion, setPreviewOrientacion] = useState<OrientacionTableroTv>(
    config.orientacion
  );
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    setDraft(config);
    setPreviewOrientacion(config.orientacion);
  }, [config]);

  const hayCambiosSinGuardar = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(config),
    [draft, config]
  );

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://laparada.pages.dev';
  const slugPublico = negocio.slug || negocio.id || 'laparada';
  const urlHorizontal = construirUrlTableroTv(origin, slugPublico, 'horizontal_16_9');
  const urlVertical = construirUrlTableroTv(origin, slugPublico, 'vertical_9_16');
  const urlPrincipal =
    draft.orientacion === 'vertical_9_16' ? urlVertical : urlHorizontal;

  const nombresCategoriasDisponibles = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const c of categorias) {
      if (c.nombre?.trim()) {
        mapa.set(c.nombre.trim().toLowerCase(), c.nombre.trim());
      }
    }
    for (const p of productos) {
      if (p.categoria?.trim()) {
        const key = p.categoria.trim().toLowerCase();
        if (!mapa.has(key)) mapa.set(key, p.categoria.trim());
      }
    }
    return Array.from(mapa.values());
  }, [categorias, productos]);

  const { diapositivas, promocionesActivas, resumen } = useMemo(
    () =>
      construirDiapositivasMenuTv({
        productos,
        combos,
        categorias,
        promociones,
        config: { ...draft, orientacion: previewOrientacion },
        ahora,
      }),
    [productos, combos, categorias, promociones, draft, previewOrientacion, ahora]
  );

  const updateDraft = <K extends keyof ConfiguracionTableroTv>(
    key: K,
    value: ConfiguracionTableroTv[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const toggleCategoriaIncluida = (nombreCat: string) => {
    setDraft((prev) => {
      const existe = prev.categoriasIncluidas.some(
        (c) => c.toLowerCase() === nombreCat.toLowerCase()
      );
      const next = existe
        ? prev.categoriasIncluidas.filter(
            (c) => c.toLowerCase() !== nombreCat.toLowerCase()
          )
        : [...prev.categoriasIncluidas, nombreCat];
      return { ...prev, categoriasIncluidas: next };
    });
  };

  const handleGuardar = async () => {
    try {
      await guardar(draft);
      createToast('📺 Configuración de Tablero TV guardada y sincronizada en vivo', 'success');
    } catch {
      createToast('No pudimos guardar la configuración del Tablero TV', 'error');
    }
  };

  const handleRestablecer = async () => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm('¿Restablecer el Tablero Digital TV a los valores recomendados?')
    ) {
      return;
    }
    try {
      const reset = await restablecer();
      setDraft(reset);
      createToast('Tablero TV restablecido a valores recomendados', 'info');
    } catch {
      createToast('No pudimos restablecer la configuración del Tablero TV', 'error');
    }
  };

  const handleCopiarEnlace = async () => {
    try {
      await navigator.clipboard?.writeText(urlPrincipal);
      setCopiado(true);
      createToast('Enlace de pantalla TV copiado al portapapeles', 'success');
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      createToast('No pudimos copiar el enlace automáticamente', 'error');
    }
  };

  const handleCompartirWhatsApp = () => {
    const texto = generarMensajeWhatsAppEnlaceTv(
      negocio.nombre || 'La Parada',
      urlPrincipal,
      draft.orientacion
    );
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      {/* Barra superior de Enlace Público y Lanzamiento de Pantallas */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900/80 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Tv className="h-5 w-5 text-[#C9A84C]" aria-hidden="true" />
              <h2 className="font-display text-lg sm:text-xl font-black text-white">
                Tablero Digital de Menú para TV y Mostrador
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  draft.activo
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                }`}
              >
                {draft.activo ? 'Activo en vivo' : 'En pausa'}
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-neutral-400">
              Proyecta tu carta en televisores 16:9 o tótems 9:16 con sincronización automática de Control 86, Especiales del Día y Happy Hour.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={urlHorizontal}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C9A84C]/50 bg-[#C9A84C]/15 px-3.5 py-2 text-xs font-bold text-[#E5C158] hover:bg-[#C9A84C]/25 transition-colors"
            >
              <Monitor className="h-4 w-4" aria-hidden="true" />
              <span>Abrir TV 16:9</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href={urlVertical}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-950 px-3.5 py-2 text-xs font-bold text-neutral-200 hover:border-[#C9A84C]/40 hover:text-white transition-colors"
            >
              <Smartphone className="h-4 w-4" aria-hidden="true" />
              <span>Abrir Vertical 9:16</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={handleCopiarEnlace}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-950 px-3.5 py-2 text-xs font-semibold text-neutral-200 hover:border-neutral-500 transition-colors"
            >
              {copiado ? (
                <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{copiado ? 'Copiado' : 'Copiar enlace'}</span>
            </button>
            <button
              type="button"
              onClick={handleCompartirWhatsApp}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>WhatsApp</span>
            </button>
          </div>
        </div>

        {/* KPIs rápidos del tablero */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3">
            <span className="text-[11px] font-semibold text-neutral-400">Diapositivas</span>
            <p className="mt-0.5 font-display text-xl font-black text-white">
              {resumen.totalDiapositivas}
            </p>
          </div>
          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3">
            <span className="text-[11px] font-semibold text-neutral-400">Platos en pantalla</span>
            <p className="mt-0.5 font-display text-xl font-black text-[#C9A84C]">
              {resumen.totalItemsVisibles}
            </p>
          </div>
          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3">
            <span className="text-[11px] font-semibold text-neutral-400">Especiales / Promos</span>
            <p className="mt-0.5 font-display text-xl font-black text-emerald-400">
              {resumen.totalEspecialesVigentes} / {resumen.totalPromosActivas}
            </p>
          </div>
          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3">
            <span className="text-[11px] font-semibold text-neutral-400">Control 86</span>
            <p className="mt-0.5 font-display text-xl font-black text-red-400">
              {draft.modoControl86 === 'ocultar'
                ? `${resumen.totalOcultosPor86} ocultos`
                : `${resumen.totalAgotados86Visibles} sellados`}
            </p>
          </div>
        </div>
      </section>

      {/* Grid: Personalización izquierda + Vista Previa en Vivo derecha */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Columna de Controles */}
        <div className="xl:col-span-5 space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900/70 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-neutral-800 pb-3">
            <h3 className="font-display text-base font-bold text-white">
              Personalización de Pantalla
            </h3>
            {hayCambiosSinGuardar && (
              <span className="rounded-full bg-amber-500/20 border border-amber-500/40 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                Cambios sin guardar
              </span>
            )}
          </div>

          {/* Estado activo */}
          <div className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-950/70 p-3">
            <div>
              <p className="text-xs font-bold text-white">Pantalla pública activa</p>
              <p className="text-[11px] text-neutral-400">
                Si la pausas, la TV mostrará un aviso de actualización en curso.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.activo}
              aria-label="Pantalla pública activa"
              onClick={() => updateDraft('activo', !draft.activo)}
              className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                draft.activo
                  ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                  : 'border-neutral-700 bg-neutral-900 text-neutral-400'
              }`}
            >
              {draft.activo ? 'Activa' : 'Pausada'}
            </button>
          </div>

          {/* Orientación por defecto */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-neutral-300">
              Orientación predeterminada
            </label>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Orientación de pantalla">
              {(
                [
                  { id: 'horizontal_16_9', label: 'TV Horizontal 16:9', icon: Monitor },
                  { id: 'vertical_9_16', label: 'Tótem Vertical 9:16', icon: Smartphone },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const selected = draft.orientacion === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      updateDraft('orientacion', id);
                      setPreviewOrientacion(id);
                    }}
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
                      selected
                        ? 'border-[#C9A84C] bg-[#C9A84C]/20 text-[#E5C158]'
                        : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tema visual */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-neutral-300">Tema visual</label>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Tema del tablero TV">
              {(Object.keys(TEMAS_TABLERO_TV_META) as TemaTableroTv[]).map((temaId) => {
                const meta = TEMAS_TABLERO_TV_META[temaId];
                const selected = draft.tema === temaId;
                return (
                  <button
                    key={temaId}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => updateDraft('tema', temaId)}
                    className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-bold transition-all ${
                      selected
                        ? 'border-[#C9A84C] bg-[#C9A84C]/20 text-white'
                        : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <span
                      className="mx-auto mb-1 block h-2 w-6 rounded-full"
                      style={{ backgroundColor: meta.acento }}
                    />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Densidad */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-neutral-300">
              Densidad de platos por pantalla
            </label>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Densidad de lectura">
              {(Object.keys(DENSIDAD_TABLERO_TV_META) as DensidadTableroTv[]).map((denId) => {
                const meta = DENSIDAD_TABLERO_TV_META[denId];
                const selected = draft.densidad === denId;
                return (
                  <button
                    key={denId}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => updateDraft('densidad', denId)}
                    className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-bold transition-all ${
                      selected
                        ? 'border-[#C9A84C] bg-[#C9A84C]/20 text-[#E5C158]'
                        : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rotación automática */}
          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-white">Rotación automática</p>
                <p className="text-[11px] text-neutral-400">
                  Alterna categorías, especiales y combos automáticamente.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.rotacionAutomatica}
                aria-label="Rotación automática"
                onClick={() => updateDraft('rotacionAutomatica', !draft.rotacionAutomatica)}
                className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold ${
                  draft.rotacionAutomatica
                    ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                    : 'border-neutral-700 bg-neutral-900 text-neutral-400'
                }`}
              >
                {draft.rotacionAutomatica ? 'Activada' : 'Manual'}
              </button>
            </div>

            {draft.rotacionAutomatica && (
              <div className="flex flex-wrap items-center gap-2">
                {INTERVALOS_RAPIDOS.map((seg) => (
                  <button
                    key={seg}
                    type="button"
                    aria-pressed={draft.intervaloRotacionSeg === seg}
                    onClick={() => updateDraft('intervaloRotacionSeg', seg)}
                    className={`min-h-[44px] rounded-lg border px-3 text-xs font-bold ${
                      draft.intervaloRotacionSeg === seg
                        ? 'border-[#C9A84C] bg-[#C9A84C]/20 text-[#E5C158]'
                        : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {seg}s
                  </button>
                ))}
                <label className="ml-auto flex items-center gap-1.5 text-xs text-neutral-400">
                  <span>Segundos:</span>
                  <input
                    type="number"
                    min={INTERVALO_ROTACION_MIN_SEG}
                    max={INTERVALO_ROTACION_MAX_SEG}
                    value={draft.intervaloRotacionSeg}
                    onChange={(e) =>
                      updateDraft(
                        'intervaloRotacionSeg',
                        Math.min(
                          INTERVALO_ROTACION_MAX_SEG,
                          Math.max(INTERVALO_ROTACION_MIN_SEG, Number(e.target.value) || 12)
                        )
                      )
                    }
                    className="h-11 w-20 rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 text-center font-mono text-xs font-bold text-white"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Modo Control 86 */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-neutral-300">
              Comportamiento de Control 86 (Agotados)
            </label>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Modo Control 86 en TV">
              {(
                [
                  { id: 'mostrar_agotado', label: 'Mostrar sello 86' },
                  { id: 'ocultar', label: 'Ocultar agotados' },
                ] as Array<{ id: ModoControl86Tv; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={draft.modoControl86 === opt.id}
                  onClick={() => updateDraft('modoControl86', opt.id)}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                    draft.modoControl86 === opt.id
                      ? 'border-red-500/60 bg-red-500/15 text-red-200'
                      : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Capas visibles */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-neutral-300">
              Elementos visibles en pantalla
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['mostrarFotos', 'Fotos de platos'],
                  ['mostrarDescripciones', 'Descripciones'],
                  ['mostrarEspecialesDelDia', 'Especiales del Día'],
                  ['mostrarHappyHour', 'Happy Hour / Promos'],
                  ['mostrarCombos', 'Diapositiva Combos'],
                  ['mostrarUltimasPorciones', 'Últimas porciones'],
                  ['mostrarAlergenos', 'Alérgenos / Dieta'],
                  ['mostrarReloj', 'Reloj en vivo'],
                ] as const
              ).map(([field, label]) => {
                const active = Boolean(draft[field]);
                return (
                  <button
                    key={field}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateDraft(field, !active)}
                    className={`min-h-[44px] rounded-xl border px-3 text-left text-xs font-semibold transition-colors ${
                      active
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {active ? '✓ ' : ''}
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Categorías incluidas */}
          {nombresCategoriasDisponibles.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-neutral-300">
                  Categorías visibles ({draft.categoriasIncluidas.length === 0 ? 'Todas' : draft.categoriasIncluidas.length})
                </label>
                {draft.categoriasIncluidas.length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateDraft('categoriasIncluidas', [])}
                    className="text-[11px] font-semibold text-[#E5C158] hover:underline"
                  >
                    Mostrar todas
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {nombresCategoriasDisponibles.map((cat) => {
                  const selected = draft.categoriasIncluidas.some(
                    (c) => c.toLowerCase() === cat.toLowerCase()
                  );
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleCategoriaIncluida(cat)}
                      className={`min-h-[44px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-[#C9A84C] bg-[#C9A84C]/20 text-[#E5C158]'
                          : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Código QR de Autopedido */}
          <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-[#C9A84C]" aria-hidden="true" />
                <span className="text-xs font-bold text-white">Esquina QR de Autopedido</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.mostrarQrAutopedido}
                aria-label="Mostrar QR de autopedido"
                onClick={() => updateDraft('mostrarQrAutopedido', !draft.mostrarQrAutopedido)}
                className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold ${
                  draft.mostrarQrAutopedido
                    ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                    : 'border-neutral-700 bg-neutral-900 text-neutral-400'
                }`}
              >
                {draft.mostrarQrAutopedido ? 'Visible' : 'Oculto'}
              </button>
            </div>

            {draft.mostrarQrAutopedido && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Destino del QR">
                  {(
                    [
                      { id: 'tienda', label: 'Tienda Web' },
                      { id: 'whatsapp', label: 'WhatsApp' },
                      { id: 'personalizado', label: 'Enlace' },
                    ] as Array<{ id: DestinoQrTableroTv; label: string }>
                  ).map((dest) => (
                    <button
                      key={dest.id}
                      type="button"
                      aria-pressed={draft.destinoQr === dest.id}
                      onClick={() => updateDraft('destinoQr', dest.id)}
                      className={`min-h-[44px] rounded-lg border px-2 text-xs font-bold ${
                        draft.destinoQr === dest.id
                          ? 'border-[#C9A84C] bg-[#C9A84C]/20 text-[#E5C158]'
                          : 'border-neutral-800 bg-neutral-900 text-neutral-400'
                      }`}
                    >
                      {dest.label}
                    </button>
                  ))}
                </div>

                {draft.destinoQr === 'personalizado' && (
                  <input
                    type="text"
                    value={draft.qrUrlPersonalizada || ''}
                    onChange={(e) => updateDraft('qrUrlPersonalizada', e.target.value)}
                    placeholder="https://... o /mesa/laparada/1"
                    aria-label="URL personalizada para el QR"
                    className="h-11 w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-xs text-white"
                  />
                )}

                <input
                  type="text"
                  maxLength={60}
                  value={draft.qrTitulo}
                  onChange={(e) => updateDraft('qrTitulo', e.target.value)}
                  placeholder="Título del QR"
                  aria-label="Título del QR"
                  className="h-11 w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-xs text-white"
                />
                <input
                  type="text"
                  maxLength={100}
                  value={draft.qrSubtitulo}
                  onChange={(e) => updateDraft('qrSubtitulo', e.target.value)}
                  placeholder="Subtítulo del QR"
                  aria-label="Subtítulo del QR"
                  className="h-11 w-full rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-xs text-white"
                />
              </div>
            )}
          </div>

          {/* Textos de Encabezado y Cintillo */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-neutral-300">
              Encabezado y cintillo inferior
            </label>
            <input
              type="text"
              maxLength={80}
              value={draft.tituloHeader || ''}
              onChange={(e) => updateDraft('tituloHeader', e.target.value)}
              placeholder={`Título (por defecto: ${negocio.nombre || 'La Parada'})`}
              aria-label="Título de cabecera TV"
              className="h-11 w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs text-white"
            />
            <input
              type="text"
              maxLength={120}
              value={draft.subtituloHeader || ''}
              onChange={(e) => updateDraft('subtituloHeader', e.target.value)}
              placeholder="Subtítulo (ej: Cocina artesanal · Cúcuta)"
              aria-label="Subtítulo de cabecera TV"
              className="h-11 w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs text-white"
            />
            <input
              type="text"
              maxLength={220}
              value={draft.mensajeCintillo || ''}
              onChange={(e) => updateDraft('mensajeCintillo', e.target.value)}
              placeholder="Cintillo inferior (ej: Pide en caja o escanea el QR · Efectivo o Transferencia)"
              aria-label="Mensaje de cintillo inferior"
              className="h-11 w-full rounded-xl border border-neutral-800 bg-neutral-950 px-3 text-xs text-white"
            />
          </div>

          {/* Botones Guardar / Restablecer */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Button
              type="button"
              variant="primary"
              onClick={handleGuardar}
              loading={saving}
              disabled={saving || loading}
              className="flex-1 min-h-[44px] bg-[#C9A84C] text-neutral-950 hover:bg-[#E5C158] font-bold text-xs"
            >
              <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Guardar Cambios
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={handleRestablecer}
              disabled={saving || loading}
              className="min-h-[44px] text-xs"
            >
              <RotateCcw className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Restablecer
            </Button>
          </div>
        </div>

        {/* Columna de Vista Previa en Vivo */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-neutral-800 bg-neutral-900/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#C9A84C]" aria-hidden="true" />
              <span className="text-xs font-bold text-white">Vista previa en vivo</span>
            </div>

            <div className="flex items-center gap-1.5" role="group" aria-label="Formato de vista previa">
              <button
                type="button"
                aria-pressed={previewOrientacion === 'horizontal_16_9'}
                onClick={() => setPreviewOrientacion('horizontal_16_9')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                  previewOrientacion === 'horizontal_16_9'
                    ? 'border-[#C9A84C] bg-[#C9A84C]/20 text-[#E5C158]'
                    : 'border-neutral-800 bg-neutral-950 text-neutral-400'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                16:9
              </button>
              <button
                type="button"
                aria-pressed={previewOrientacion === 'vertical_9_16'}
                onClick={() => setPreviewOrientacion('vertical_9_16')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                  previewOrientacion === 'vertical_9_16'
                    ? 'border-[#C9A84C] bg-[#C9A84C]/20 text-[#E5C158]'
                    : 'border-neutral-800 bg-neutral-950 text-neutral-400'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                9:16
              </button>
            </div>
          </div>

          <TableroMenuBoardView
            negocio={negocio}
            config={draft}
            diapositivas={diapositivas}
            promocionesActivas={promocionesActivas}
            horaActual={ahora}
            modo="preview"
            orientacionOverride={previewOrientacion}
            onChangeOrientacion={setPreviewOrientacion}
          />
        </div>
      </div>
    </div>
  );
}
