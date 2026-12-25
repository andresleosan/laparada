import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Circle, AlertCircle, CheckCircle2, ChevronDown, ChevronRight, RefreshCw, WifiOff } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import type { ControlNegocio, SeccionConfiguracion } from '@/utils/alistamiento';

interface Props {
  controles?: ControlNegocio[];
  cargando: boolean;
  actualizar: () => void;
  abrirSeccion: (seccion: SeccionConfiguracion) => void;
}

const estilo = {
  opcional: { icono: Circle, color: 'text-neutral-400', etiqueta: 'Opcional' },
  listo: { icono: CheckCircle2, color: 'text-emerald-400', etiqueta: 'Listo' },
  revisar: { icono: AlertCircle, color: 'text-amber-400', etiqueta: 'Por revisar' },
  sin_datos: { icono: WifiOff, color: 'text-neutral-400', etiqueta: 'Sin verificar' },
};

export function AlistamientoNegocio({ controles, cargando, actualizar, abrirSeccion }: Props) {
  const [abierto, setAbierto] = useState(false);
  const errores = controles?.filter(c => c.estado === 'sin_datos').length ?? 0;
  const pendientes = controles?.filter(c => c.estado === 'revisar').length ?? 0;
  const listos = controles?.filter(c => c.estado === 'listo').length ?? 0;
  const resumen = cargando ? 'Consultando la configuración…' : !controles ? 'No se pudo consultar el negocio.'
    : listos + ' listos · ' + pendientes + ' por revisar' + (errores ? ' · ' + errores + ' sin verificar' : '');

  return (
    <section aria-label="Preparación del negocio" className="rounded-2xl border border-neutral-800 bg-neutral-900">
      <div className="flex items-center gap-2 px-3 py-2">
        <button type="button" aria-expanded={abierto} aria-controls="controles-negocio"
          onClick={() => setAbierto(!abierto)}
          className="flex min-h-12 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg p-1 text-left">
          <span className="text-sm font-bold text-white">Preparación del negocio</span>
          <span role="status" className="text-xs text-neutral-300">{resumen}</span>
          <ChevronDown size={16} aria-hidden className={'ml-auto text-neutral-400 ' + (abierto ? 'rotate-180' : '')} />
        </button>
        <button type="button" aria-label="Actualizar comprobaciones" title="Actualizar comprobaciones"
          onClick={actualizar} disabled={cargando}
          className="grid h-11 w-11 place-items-center rounded-xl text-neutral-300 hover:bg-neutral-800">
          <RefreshCw size={16} aria-hidden className={cargando ? 'animate-spin' : ''} />
        </button>
      </div>
      <div hidden={!abierto} id="controles-negocio" className="border-t border-neutral-800 p-3">
        {!cargando && (!controles || errores > 0) && (
          <EmptyState title="Hay datos sin verificar" description="Revisa la conexión y los permisos de esta sede."
            action={{ label: 'Reintentar', onClick: actualizar }} />
        )}
        <p className="mb-2 px-1 text-xs text-neutral-400">
          Elige una sección para revisarla. Las opciones que no usas quedan fuera de los pendientes.
        </p>
        <ul className="grid gap-1 sm:grid-cols-2">
          {controles?.map(({ destino, estado, titulo, detalle }) => {
            const { icono: Icono, etiqueta, color } = estilo[estado];
            const contenido = (
              <>
                <Icono size={17} className={'mt-0.5 shrink-0 ' + color} aria-hidden />
                <span className="flex-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="text-sm font-semibold text-white">{titulo}</span>
                    <span className={'text-xs ' + color}>{etiqueta}</span>
                  </span>
                  <span className="text-xs text-neutral-400">{detalle}</span>
                </span>
                <ChevronRight size={16} className="shrink-0 self-center text-neutral-500" aria-hidden />
              </>
            );
            const clase = 'flex h-full w-full items-start gap-2 rounded-xl px-2 py-3 text-left hover:bg-neutral-800';
            return (
              <li key={titulo}>
                {destino === 'usuarios' || destino === 'negocio' || destino === 'horarios'
                  ? <button type="button" className={clase} onClick={() => {
                      setAbierto(false);
                      abrirSeccion(destino);
                    }}>{contenido}</button>
                  : <Link className={clase} to={destino}>{contenido}</Link>}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
