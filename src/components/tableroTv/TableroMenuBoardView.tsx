import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Maximize2,
  Minimize2,
  Monitor,
  Pause,
  Play,
  QrCode,
  Smartphone,
  Sparkles,
  Tv,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  ConfiguracionTableroTv,
  DiapositivaMenuTv,
  ItemMenuTv,
  Negocio,
  OrientacionTableroTv,
  PromocionTvActiva,
  ResultadoDisponibilidadNegocio,
  TemaTableroTv,
} from '@/types';
import { BadgesDieteticos } from '@/components/dieta/BadgesDieteticos';
import { formatCOP } from '@/utils/formatCOP';
import { generateQRCodeDataUrl } from '@/utils/qrPosterGenerator';
import { resolverUrlQrAutopedido } from '@/utils/tableroTvUtils';

export interface TableroMenuBoardViewProps {
  negocio: Pick<Negocio, 'id' | 'nombre' | 'slug' | 'telefono' | 'logoUrl' | 'ciudad'>;
  config: ConfiguracionTableroTv;
  diapositivas: DiapositivaMenuTv[];
  promocionesActivas: PromocionTvActiva[];
  horaActual: Date;
  disponibilidadNegocio?: ResultadoDisponibilidadNegocio;
  modo?: 'fullscreen' | 'preview';
  orientacionOverride?: OrientacionTableroTv;
  onChangeOrientacion?: (orientacion: OrientacionTableroTv) => void;
}

const TEMA_CLASSES: Record<
  TemaTableroTv,
  {
    root: string;
    card: string;
    cardAgotado: string;
    headerBorder: string;
    accentText: string;
    accentBadge: string;
    qrCard: string;
  }
> = {
  gourmet_oscuro: {
    root: 'bg-[#0A0A0A] text-white',
    card: 'bg-neutral-900/90 border-neutral-800 hover:border-[#C9A84C]/50',
    cardAgotado: 'bg-neutral-950/80 border-red-900/50 opacity-75',
    headerBorder: 'border-neutral-800',
    accentText: 'text-[#C9A84C]',
    accentBadge: 'border-[#C9A84C]/40 bg-[#C9A84C]/15 text-[#E5C158]',
    qrCard: 'border-[#C9A84C]/40 bg-neutral-900/95',
  },
  brasa_calida: {
    root: 'bg-[#0d0907] bg-restaurant-theme text-white',
    card: 'bg-[#17110d]/90 border-amber-500/20 hover:border-amber-400/60',
    cardAgotado: 'bg-neutral-950/80 border-red-900/50 opacity-75',
    headerBorder: 'border-amber-500/20',
    accentText: 'text-amber-400',
    accentBadge: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
    qrCard: 'border-amber-400/40 bg-[#17110d]/95',
  },
  oro_editorial: {
    root: 'bg-[#050505] text-white',
    card: 'bg-neutral-950/95 border-[#C9A84C]/25 hover:border-[#E5C158]/60',
    cardAgotado: 'bg-neutral-950/80 border-red-900/50 opacity-75',
    headerBorder: 'border-[#C9A84C]/25',
    accentText: 'text-[#E5C158]',
    accentBadge: 'border-[#E5C158]/50 bg-[#C9A84C]/15 text-[#F3D77D]',
    qrCard: 'border-[#E5C158]/50 bg-neutral-950',
  },
};

function getGridClasses(
  orientacion: OrientacionTableroTv,
  densidad: ConfiguracionTableroTv['densidad'],
  isPreview: boolean
): string {
  if (orientacion === 'vertical_9_16') {
    return isPreview ? 'grid-cols-1 gap-2.5' : 'grid-cols-1 sm:grid-cols-2 gap-4';
  }
  if (densidad === 'compacto') {
    return isPreview
      ? 'grid-cols-2 gap-2.5'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4';
  }
  if (densidad === 'grande') {
    return isPreview
      ? 'grid-cols-2 gap-3'
      : 'grid-cols-1 sm:grid-cols-2 gap-5';
  }
  return isPreview
    ? 'grid-cols-2 gap-2.5'
    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4';
}

export function TableroMenuBoardView({
  negocio,
  config,
  diapositivas,
  promocionesActivas,
  horaActual,
  disponibilidadNegocio,
  modo = 'fullscreen',
  orientacionOverride,
  onChangeOrientacion,
}: TableroMenuBoardViewProps) {
  const isPreview = modo === 'preview';
  const [orientacionLocal, setOrientacionLocal] = useState<OrientacionTableroTv>(
    orientacionOverride || config.orientacion
  );
  const orientacionActiva = orientacionOverride || orientacionLocal;

  useEffect(() => {
    if (!orientacionOverride) {
      setOrientacionLocal(config.orientacion);
    }
  }, [config.orientacion, orientacionOverride]);

  const [indiceSlide, setIndiceSlide] = useState(0);
  const [pausado, setPausado] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  // Asegurar que el índice esté siempre dentro del rango de diapositivas actuales
  useEffect(() => {
    if (diapositivas.length === 0) {
      setIndiceSlide(0);
      return;
    }
    setIndiceSlide((prev) => (prev >= diapositivas.length ? 0 : prev));
  }, [diapositivas.length]);

  const irSiguiente = useCallback(() => {
    if (diapositivas.length <= 1) return;
    setIndiceSlide((prev) => (prev + 1) % diapositivas.length);
  }, [diapositivas.length]);

  const irAnterior = useCallback(() => {
    if (diapositivas.length <= 1) return;
    setIndiceSlide((prev) => (prev - 1 + diapositivas.length) % diapositivas.length);
  }, [diapositivas.length]);

  // Rotación automática sincronizada con intervalo configurado
  useEffect(() => {
    if (!config.rotacionAutomatica || pausado || diapositivas.length <= 1) {
      return;
    }
    const intervaloMs = Math.max(5, config.intervaloRotacionSeg) * 1000;
    const timer = setInterval(() => {
      setIndiceSlide((prev) => (prev + 1) % diapositivas.length);
    }, intervaloMs);
    return () => clearInterval(timer);
  }, [config.rotacionAutomatica, config.intervaloRotacionSeg, pausado, diapositivas.length]);

  const handleToggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen?.()
        .then(() => setIsFullscreen(true))
        .catch(() => {
          // Navegador o iframe puede bloquear Fullscreen API sin gesto previo
        });
    } else {
      document
        .exitFullscreen?.()
        .then(() => setIsFullscreen(false))
        .catch(() => {
          // Ignorar
        });
    }
  }, []);

  // Atajos de teclado en pantalla completa TV
  useEffect(() => {
    if (isPreview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        irSiguiente();
      } else if (e.key === 'ArrowLeft') {
        irAnterior();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPausado((p) => !p);
      } else if (e.key.toLowerCase() === 'f') {
        handleToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPreview, irSiguiente, irAnterior, handleToggleFullscreen]);

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://laparada.pages.dev';

  const qrUrlDestino = useMemo(
    () => resolverUrlQrAutopedido(origin, negocio, config),
    [origin, negocio, config]
  );

  useEffect(() => {
    if (!config.mostrarQrAutopedido) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    generateQRCodeDataUrl(qrUrlDestino, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [config.mostrarQrAutopedido, qrUrlDestino]);

  const theme = TEMA_CLASSES[config.tema] || TEMA_CLASSES.gourmet_oscuro;
  const diapositivaActual = diapositivas[indiceSlide] || null;
  const esVertical = orientacionActiva === 'vertical_9_16';

  const horaFormateada = horaActual.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const tituloVisible = config.tituloHeader?.trim() || negocio.nombre || 'La Parada';
  const subtituloVisible =
    config.subtituloHeader?.trim() ||
    (negocio.ciudad ? `Carta Digital en Vivo · ${negocio.ciudad}` : 'Carta Digital en Vivo');

  const toggleOrientacion = () => {
    const siguiente: OrientacionTableroTv =
      orientacionActiva === 'horizontal_16_9' ? 'vertical_9_16' : 'horizontal_16_9';
    setOrientacionLocal(siguiente);
    onChangeOrientacion?.(siguiente);
  };

  const renderItemCard = (item: ItemMenuTv) => {
    const agotado = item.evaluacion86.agotado86;
    const esEspecial = item.evaluacion86.especial.esEspecialVigente;
    const esUltimas =
      config.mostrarUltimasPorciones &&
      !agotado &&
      item.evaluacion86.estado === 'ultimas_porciones';

    const tituloSize =
      config.densidad === 'grande' && !isPreview
        ? 'text-xl sm:text-2xl'
        : isPreview
          ? 'text-xs'
          : 'text-base sm:text-lg';
    const precioSize =
      config.densidad === 'grande' && !isPreview
        ? 'text-2xl sm:text-3xl'
        : isPreview
          ? 'text-sm'
          : 'text-xl sm:text-2xl';

    return (
      <article
        key={`${item.tipo}-${item.id}`}
        data-testid="tablero-tv-item"
        className={`relative flex overflow-hidden rounded-2xl border transition-all ${
          esVertical ? 'flex-row items-stretch' : 'flex-col justify-between'
        } ${agotado ? theme.cardAgotado : theme.card}`}
      >
        {/* Sello Control 86 */}
        {agotado && (
          <div className="pointer-events-none absolute right-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-full border border-red-500/70 bg-red-950/90 px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-red-200 shadow-lg">
            <Ban className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
            <span>86 · Agotado</span>
          </div>
        )}

        {/* Fotografía opcional */}
        {config.mostrarFotos && (
          <div
            className={`relative shrink-0 overflow-hidden bg-neutral-950 ${
              esVertical
                ? isPreview
                  ? 'w-20'
                  : 'w-28 sm:w-36'
                : isPreview
                  ? 'h-20 w-full'
                  : config.densidad === 'grande'
                    ? 'h-44 w-full'
                    : 'h-32 sm:h-36 w-full'
            }`}
          >
            {item.imagenUrl ? (
              <img
                src={item.imagenUrl}
                alt={item.nombre}
                className={`h-full w-full object-cover ${agotado ? 'grayscale contrast-75' : ''}`}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-neutral-700">
                <UtensilsCrossed className="h-8 w-8" aria-hidden="true" />
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />

            {/* Badges sobre imagen */}
            <div className="absolute left-2 top-2 flex flex-wrap gap-1">
              {esEspecial && !agotado && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-black uppercase text-neutral-950 shadow">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  {item.evaluacion86.especial.etiqueta || 'Especial'}
                </span>
              )}
              {item.etiquetaPromo && !agotado && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-black uppercase text-neutral-950 shadow">
                  {item.etiquetaPromo}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Contenido */}
        <div className={`flex flex-1 flex-col justify-between ${isPreview ? 'p-2.5' : 'p-4'}`}>
          <div>
            {!config.mostrarFotos && (esEspecial || item.etiquetaPromo) && !agotado && (
              <div className="mb-1.5 flex flex-wrap gap-1">
                {esEspecial && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-black uppercase text-neutral-950">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    {item.evaluacion86.especial.etiqueta || 'Especial'}
                  </span>
                )}
                {item.etiquetaPromo && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-black uppercase text-neutral-950">
                    {item.etiquetaPromo}
                  </span>
                )}
              </div>
            )}

            <div className="flex items-start justify-between gap-2">
              <h3
                className={`font-display font-black leading-tight ${tituloSize} ${
                  agotado ? 'line-through text-neutral-400' : 'text-white'
                }`}
              >
                {item.nombre}
              </h3>
            </div>

            {config.mostrarDescripciones && item.descripcion && (
              <p
                className={`mt-1 text-neutral-300 ${
                  isPreview ? 'line-clamp-1 text-[10px]' : 'line-clamp-2 text-xs sm:text-sm'
                }`}
              >
                {item.descripcion}
              </p>
            )}

            {config.mostrarAlergenos &&
              (item.alergenos.length > 0 || item.etiquetasDieteticas.length > 0) && (
                <BadgesDieteticos
                  perfil={{
                    alergenos: item.alergenos,
                    etiquetas: item.etiquetasDieteticas,
                    declarado: true,
                  }}
                  compacto
                  className="mt-1.5"
                />
              )}
          </div>

          <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              {item.tieneDescuentoPromo && item.precioFinal < item.precioOriginal && (
                <span className="block text-xs font-semibold text-neutral-400 line-through">
                  {formatCOP(item.precioOriginal)}
                </span>
              )}
              <span
                className={`font-display font-black tabular-nums ${precioSize} ${
                  agotado ? 'text-neutral-500' : theme.accentText
                }`}
              >
                {formatCOP(item.precioFinal)}
              </span>
            </div>

            {esUltimas && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11px] font-black text-amber-200 animate-pulse">
                <Flame className="h-3 w-3 text-amber-400" aria-hidden="true" />
                {item.evaluacion86.badgeTexto}
              </span>
            )}
          </div>
        </div>
      </article>
    );
  };

  const containerLayoutClass = isPreview
    ? esVertical
      ? 'mx-auto w-full max-w-[380px] min-h-[620px] rounded-3xl border border-neutral-800 shadow-2xl overflow-hidden'
      : 'w-full rounded-3xl border border-neutral-800 shadow-2xl overflow-hidden'
    : esVertical
      ? 'mx-auto min-h-screen w-full max-w-[740px] border-x border-neutral-800/70'
      : 'min-h-screen w-full';

  return (
    <div
      data-testid="tablero-menu-board"
      data-orientacion={orientacionActiva}
      data-tema={config.tema}
      className={`flex flex-col justify-between select-none ${theme.root} ${containerLayoutClass}`}
    >
      {/* Barra de progreso de rotación */}
      {config.rotacionAutomatica && diapositivas.length > 1 && (
        <div className="h-1 w-full bg-neutral-900">
          <div
            className="h-full bg-[#C9A84C] transition-all duration-500"
            style={{
              width: `${Math.round(((indiceSlide + 1) / diapositivas.length) * 100)}%`,
            }}
          />
        </div>
      )}

      <div className={`flex flex-1 flex-col ${isPreview ? 'p-3.5 gap-3' : 'p-4 sm:p-6 lg:p-8 gap-5'}`}>
        {/* Header del Tablero TV */}
        <header
          className={`flex flex-wrap items-center justify-between gap-3 border-b pb-3.5 ${theme.headerBorder}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {negocio.logoUrl ? (
              <img
                src={negocio.logoUrl}
                alt={negocio.nombre}
                className={`${
                  isPreview ? 'h-10 w-10' : 'h-14 w-14 sm:h-16 sm:w-16'
                } rounded-2xl border border-[#C9A84C]/40 object-cover shadow-lg`}
              />
            ) : (
              <div
                className={`flex items-center justify-center rounded-2xl border border-[#C9A84C]/40 bg-neutral-900 font-display font-black text-[#C9A84C] ${
                  isPreview ? 'h-10 w-10 text-lg' : 'h-14 w-14 text-2xl'
                }`}
              >
                <Tv className="h-6 w-6" aria-hidden="true" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  className={`truncate font-display font-black tracking-tight text-white ${
                    isPreview ? 'text-base' : 'text-2xl sm:text-4xl'
                  }`}
                >
                  {tituloVisible}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  En vivo
                </span>
              </div>
              <p className={`truncate text-neutral-400 ${isPreview ? 'text-[11px]' : 'text-xs sm:text-sm'}`}>
                {subtituloVisible}
              </p>
            </div>
          </div>

          {/* Reloj + Estado cocina + Controles TV */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {disponibilidadNegocio && !disponibilidadNegocio.disponible && (
              <span
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  disponibilidadNegocio.estado === 'pausa_cocina'
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                    : 'border-red-500/40 bg-red-500/15 text-red-200'
                }`}
              >
                {disponibilidadNegocio.estado === 'pausa_cocina'
                  ? '⏸ Cocina en pausa breve'
                  : '🌙 Fuera de horario'}
              </span>
            )}

            {config.mostrarReloj && (
              <div
                className={`flex items-center gap-1.5 rounded-xl border border-neutral-800 bg-neutral-900/90 px-3 py-1.5 font-mono font-black ${
                  theme.accentText
                } ${isPreview ? 'text-xs' : 'text-lg sm:text-2xl'}`}
              >
                <Clock className={isPreview ? 'h-3.5 w-3.5' : 'h-5 w-5'} aria-hidden="true" />
                <span className="tabular-nums">{horaFormateada}</span>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              {diapositivas.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={irAnterior}
                    aria-label="Diapositiva anterior"
                    className="grid h-11 w-11 place-items-center rounded-xl border border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-[#C9A84C]/50 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPausado((p) => !p)}
                    aria-pressed={pausado}
                    aria-label={pausado ? 'Reanudar rotación' : 'Pausar rotación'}
                    title={pausado ? 'Reanudar rotación' : 'Pausar rotación'}
                    className={`grid h-11 w-11 place-items-center rounded-xl border transition-colors ${
                      pausado
                        ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                        : 'border-neutral-800 bg-neutral-900 text-neutral-300 hover:text-white'
                    }`}
                  >
                    {pausado ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={irSiguiente}
                    aria-label="Siguiente diapositiva"
                    className="grid h-11 w-11 place-items-center rounded-xl border border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-[#C9A84C]/50 hover:text-white transition-colors"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={toggleOrientacion}
                aria-label={
                  esVertical ? 'Cambiar a formato TV 16:9' : 'Cambiar a formato Vertical 9:16'
                }
                title={esVertical ? 'Formato Horizontal 16:9' : 'Formato Vertical 9:16'}
                className="grid h-11 w-11 place-items-center rounded-xl border border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-[#C9A84C]/50 hover:text-white transition-colors"
              >
                {esVertical ? (
                  <Monitor className="h-4 w-4" />
                ) : (
                  <Smartphone className="h-4 w-4" />
                )}
              </button>

              {!isPreview && (
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                  title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                  className="grid h-11 w-11 place-items-center rounded-xl border border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-[#C9A84C]/50 hover:text-white transition-colors"
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Banner en vivo de Happy Hour y Promociones Activas */}
        {config.mostrarHappyHour && promocionesActivas.length > 0 && (
          <section
            aria-label="Promociones y Happy Hour activos"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-2.5"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-black uppercase text-neutral-950">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                Promo en Vivo
              </span>
              {promocionesActivas.slice(0, 3).map((promo) => (
                <span
                  key={promo.id}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-neutral-950/60 px-2.5 py-1 text-xs font-bold text-emerald-200"
                >
                  <span className="text-emerald-400 font-black">{promo.etiquetaBeneficio}</span>
                  <span>{promo.nombre}</span>
                  <span className="text-[11px] text-emerald-300/75">({promo.horarioTexto})</span>
                  {promo.codigoCupon && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                      {promo.codigoCupon}
                    </span>
                  )}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Cuerpo Principal: Grilla de Productos + Esquina QR de Autopedido */}
        <div
          className={`flex flex-1 gap-4 ${
            esVertical ? 'flex-col' : 'flex-col lg:flex-row lg:items-stretch'
          }`}
        >
          {/* Diapositiva Activa */}
          <main className="flex flex-1 flex-col">
            {diapositivaActual ? (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {diapositivaActual.icono && (
                      <span className={isPreview ? 'text-lg' : 'text-2xl'} aria-hidden="true">
                        {diapositivaActual.icono}
                      </span>
                    )}
                    <div>
                      <h2
                        className={`font-display font-black uppercase tracking-wide ${
                          theme.accentText
                        } ${isPreview ? 'text-sm' : 'text-xl sm:text-3xl'}`}
                      >
                        {diapositivaActual.titulo}
                        {diapositivaActual.totalPaginasGrupo > 1 && (
                          <span className="ml-2 text-sm font-bold text-neutral-400">
                            ({diapositivaActual.pagina}/{diapositivaActual.totalPaginasGrupo})
                          </span>
                        )}
                      </h2>
                      {diapositivaActual.subtitulo && (
                        <p className="text-xs text-neutral-400">{diapositivaActual.subtitulo}</p>
                      )}
                    </div>
                  </div>

                  {/* Indicadores de diapositivas */}
                  {diapositivas.length > 1 && (
                    <div className="flex items-center gap-1.5" aria-label="Páginas del tablero">
                      {diapositivas.map((slide, idx) => (
                        <button
                          key={slide.id}
                          type="button"
                          onClick={() => setIndiceSlide(idx)}
                          aria-label={`Ver sección ${slide.titulo}`}
                          aria-current={idx === indiceSlide ? 'step' : undefined}
                          className={`h-2.5 rounded-full transition-all ${
                            idx === indiceSlide
                              ? 'w-7 bg-[#C9A84C]'
                              : 'w-2.5 bg-neutral-700 hover:bg-neutral-500'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className={`grid flex-1 content-start ${getGridClasses(orientacionActiva, config.densidad, isPreview)}`}>
                  {diapositivaActual.items.map(renderItemCard)}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center rounded-3xl border border-dashed border-neutral-800 bg-neutral-900/40 p-8 text-center">
                <Tv className="h-10 w-10 text-neutral-600 mb-3" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white">
                  No hay productos visibles en esta configuración
                </h2>
                <p className="mt-1 max-w-md text-xs text-neutral-400">
                  Verifica las categorías incluidas, la disponibilidad del catálogo o el modo de Control 86.
                </p>
              </div>
            )}
          </main>

          {/* Esquina QR de Autopedido Offline */}
          {config.mostrarQrAutopedido && (
            <aside
              aria-label="Código QR de autopedido"
              className={`flex shrink-0 flex-col justify-between rounded-3xl border p-4 shadow-xl ${
                theme.qrCard
              } ${
                esVertical
                  ? 'w-full flex-row items-center gap-4'
                  : isPreview
                    ? 'lg:w-44'
                    : 'lg:w-64 xl:w-72'
              }`}
            >
              <div className={esVertical ? 'flex items-center gap-4' : 'flex flex-col items-center text-center'}>
                <div className="rounded-2xl bg-white p-2.5 shadow-lg shrink-0">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR para pedir en ${negocio.nombre}`}
                      className={
                        isPreview
                          ? 'h-24 w-24'
                          : esVertical
                            ? 'h-28 w-28'
                            : 'h-36 w-36 xl:h-44 xl:w-44'
                      }
                    />
                  ) : (
                    <div
                      className={`flex items-center justify-center text-neutral-900 ${
                        isPreview ? 'h-24 w-24' : 'h-36 w-36'
                      }`}
                    >
                      <QrCode className="h-12 w-12" aria-hidden="true" />
                    </div>
                  )}
                </div>

                <div className={esVertical ? 'text-left' : 'mt-3 text-center'}>
                  <span className={`inline-block text-[10px] font-black uppercase tracking-widest ${theme.accentText}`}>
                    Autopedido Rápido
                  </span>
                  <h3 className="mt-0.5 font-display text-base sm:text-lg font-black text-white">
                    {config.qrTitulo}
                  </h3>
                  <p className="mt-1 text-xs text-neutral-300">{config.qrSubtitulo}</p>
                </div>
              </div>

              <div
                className={`rounded-xl border border-neutral-800 bg-neutral-950/80 px-3 py-2 text-[11px] text-neutral-300 ${
                  esVertical ? 'hidden sm:block max-w-[200px]' : 'mt-4 text-center'
                }`}
              >
                💵 <strong className="text-white">Pago offline:</strong> Efectivo al recibir o transferencia directa.
              </div>
            </aside>
          )}
        </div>

        {/* Cintillo inferior */}
        <footer
          className={`flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs ${theme.headerBorder}`}
        >
          <p className="font-semibold text-neutral-300">
            {config.mensajeCintillo ||
              '✨ Precios en pesos colombianos (COP) · Productos recién hechos en el momento'}
          </p>
          <span className="text-[11px] text-neutral-500">
            {negocio.nombre} · Tablero Digital Sincronizado (Control 86 + Happy Hour)
          </span>
        </footer>
      </div>
    </div>
  );
}
