import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, Tv } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableroMenuBoardView } from '@/components/tableroTv';
import { useTableroTvLive } from '@/hooks/useTableroTvLive';
import type { OrientacionTableroTv } from '@/types';

export function TableroMenuTvPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams] = useSearchParams();

  const slugObjetivo = useMemo(() => {
    return (slug || searchParams.get('slug') || 'laparada').trim() || 'laparada';
  }, [slug, searchParams]);

  const orientacionQuery = useMemo<OrientacionTableroTv | undefined>(() => {
    const raw = (searchParams.get('orientacion') || '').trim().toLowerCase();
    if (raw === 'vertical' || raw === '9:16' || raw === 'vertical_9_16') {
      return 'vertical_9_16';
    }
    if (raw === 'horizontal' || raw === '16:9' || raw === 'horizontal_16_9') {
      return 'horizontal_16_9';
    }
    return undefined;
  }, [searchParams]);

  const {
    negocio,
    config,
    horaActual,
    disponibilidadNegocio,
    diapositivas,
    promocionesActivas,
    loading,
    error,
    reintentar,
  } = useTableroTvLive(slugObjetivo);

  if (loading) {
    return (
      <div
        className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center gap-3 text-neutral-300"
        role="status"
      >
        <div className="animate-spin h-10 w-10 border-4 border-[#C9A84C] border-t-transparent rounded-full" />
        <p className="text-sm font-semibold">Conectando Tablero Digital TV en vivo...</p>
      </div>
    );
  }

  if (error || !negocio) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-neutral-800 bg-neutral-900/90 p-6 shadow-2xl">
          <EmptyState
            icon={AlertCircle}
            title="Tablero TV no disponible"
            description={error || 'No encontramos este restaurante activo en la plataforma.'}
            action={{ label: 'Reintentar', onClick: reintentar }}
          >
            <Link
              to="/"
              className="mt-2 text-xs font-semibold text-[#C9A84C] hover:underline"
            >
              Volver a La Parada
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  if (!config.activo) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center px-4 text-center">
        <div className="max-w-lg rounded-3xl border border-[#C9A84C]/30 bg-neutral-900/80 p-8 shadow-2xl space-y-3">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#C9A84C]/40 bg-[#C9A84C]/10 text-[#C9A84C]">
            <Tv className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-black text-white">
            {negocio.nombre}
          </h1>
          <p className="text-sm text-neutral-300">
            Estamos actualizando nuestra carta en pantalla. Vuelve en unos instantes o escanea nuestro menú web.
          </p>
          <Link
            to={negocio.id === 'laparada' ? '/' : `/tienda/${encodeURIComponent(negocio.slug || negocio.id)}`}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#C9A84C] px-5 py-2.5 text-xs font-bold text-neutral-950 hover:bg-[#E5C158] transition-colors"
          >
            Abrir Menú Digital
          </Link>
        </div>
      </div>
    );
  }

  return (
    <TableroMenuBoardView
      negocio={negocio}
      config={config}
      diapositivas={diapositivas}
      promocionesActivas={promocionesActivas}
      horaActual={horaActual}
      disponibilidadNegocio={disponibilidadNegocio}
      modo="fullscreen"
      orientacionOverride={orientacionQuery}
    />
  );
}

export default TableroMenuTvPage;
