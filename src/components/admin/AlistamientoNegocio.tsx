import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronRight, RefreshCw, WifiOff } from 'lucide-react';
import { consultarAlistamiento } from '@/services/alistamientoService';
import type { ControlNegocio, SeccionConfiguracion } from '@/utils/alistamiento';

interface Props {
  negocioId: string;
  abrirSeccion: (seccion: SeccionConfiguracion) => void;
}

const estilo = {
  listo: { icono: CheckCircle2, color: 'text-emerald-400', etiqueta: 'Listo' },
  revisar: { icono: AlertCircle, color: 'text-amber-400', etiqueta: 'Por revisar' },
  sin_datos: { icono: WifiOff, color: 'text-neutral-400', etiqueta: 'Sin verificar' },
};

export function AlistamientoNegocio({ negocioId, abrirSeccion }: Props) {
  const [controles, setControles] = useState<ControlNegocio[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState(false);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    let activo = true;
    setControles(null);
    setError(false);
    consultarAlistamiento(negocioId)
      .then(resultado => { if (activo) setControles(resultado); })
      .catch(() => { if (activo) setError(true); });
    return () => { activo = false; };
  }, [negocioId, revision]);

  const listos = controles?.filter(c => c.estado === 'listo').length ?? 0;
  const errores = controles?.filter(c => c.estado === 'sin_datos').length ?? 0;
  const cargando = !error && !controles;
  const resumen = error ? 'No se pudo consultar el negocio.'
    : controles ? listos + ' de ' + controles.length + ' listos' + (errores ? ' · ' + errores + ' sin verificar' : '')
      : 'Consultando la configuración…';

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
          onClick={() => setRevision(r => r + 1)} disabled={cargando}
          className="grid h-11 w-11 place-items-center rounded-xl text-neutral-300 hover:bg-neutral-800">
          <RefreshCw size={16} aria-hidden className={cargando ? 'animate-spin' : ''} />
        </button>
      </div>
      <div hidden={!abierto} id="controles-negocio" className="border-t border-neutral-800 p-3">
        <p className="mb-2 px-1 text-xs text-neutral-400">
          Elige una sección para revisarla. Los roles y servicios necesarios dependen de cómo atiendes.
        </p>
        <ul className="grid gap-1 sm:grid-cols-2">
          {controles?.map(({ destino, estado, titulo, detalle }) => {
            const { icono: Icono, etiqueta, color } = estilo[estado];
            const contenido = (
              <>
                <Icono size={17} className={'mt-0.5 shrink-0 ' + color} aria-hidden />
                <span className="flex-1">
                  <span className="sr-only">{etiqueta}. </span>
                  <span className="block text-sm font-semibold text-white">{titulo}</span>
                  <span className="text-xs text-neutral-400">{detalle}</span>
                </span>
                <ChevronRight size={16} className="shrink-0 self-center text-neutral-500" aria-hidden />
              </>
            );
            const clase = 'flex h-full w-full items-start gap-2 rounded-xl px-2 py-3 text-left hover:bg-neutral-800';
            return (
              <li key={destino}>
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
