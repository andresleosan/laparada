import type { ConfiguracionHorariosNegocio } from '@/types/negocio';
import { DIAS_SEMANA_LABELS, DIAS_SEMANA_ORDEN, validarHorarioDia } from '@/utils/horariosUtils';

interface Props {
  horarios?: ConfiguracionHorariosNegocio | null;
  direccion?: string;
  tieneTarifario: boolean;
  barrios: number;
}

export function InformacionSede({ horarios, direccion, tieneTarifario, barrios }: Props) {
  // Leer solo los valores publicados. El motor de disponibilidad admite valores de respaldo.
  const dias = DIAS_SEMANA_ORDEN.flatMap(dia => {
    const turno = horarios?.dias?.[dia];
    if (turno?.activo !== true || typeof turno.apertura !== 'string' || typeof turno.cierre !== 'string' ||
        validarHorarioDia(turno.apertura, turno.cierre)) return [];
    return [{ nombre: DIAS_SEMANA_LABELS[dia], desde: turno.apertura.trim(), hasta: turno.cierre.trim() }];
  });
  return (
    <section aria-labelledby="atencion-titulo" className="rounded-3xl border border-neutral-800 bg-neutral-900/95 p-6 shadow-2xl sm:p-8">
      <h3 id="atencion-titulo" className="mb-6 font-display text-2xl font-black text-white">Atención y entregas</h3>
      <div className="grid gap-6 text-sm leading-relaxed text-neutral-300 md:grid-cols-3">
        <div>
          <h4 className="mb-2 font-bold text-amber-400">Horario habitual</h4>
          {dias.length ? (
            <ul className="space-y-1">
              {dias.map(({nombre, desde, hasta}) => (
                <li key={nombre} className="flex flex-wrap justify-between gap-x-2">
                  <span>{nombre}</span>
                  <span className="tabular-nums">{desde} – {hasta}{hasta < desde ? ' del día siguiente' : ''}</span>
                </li>
              ))}
            </ul>
          ) : <p>Horario por confirmar con el local.</p>}
          {direccion?.trim() && <p className="mt-2 break-words">{direccion.trim()}</p>}
        </div>
        <div>
          <h4 className="mb-2 font-bold text-amber-400">Domicilios</h4>
          <p>{tieneTarifario
            ? 'Escribe tu barrio al pedir para consultar el envío y el tiempo estimado.'
            : 'El local debe confirmar la cobertura, el valor del envío y la hora de entrega.'}</p>
          {tieneTarifario && barrios > 0 && <p className="mt-1">{barrios === 1 ? '1 barrio registrado.' : barrios + ' barrios registrados.'}</p>}
        </div>
        <div>
          <h4 className="mb-2 font-bold text-amber-400">Cómo pagar</h4>
          <p>Puedes pagar en efectivo. Antes de confirmar el pedido verás los medios de pago disponibles.</p>
        </div>
      </div>
    </section>
  );
}
