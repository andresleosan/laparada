import { useEffect, useState, type FormEvent } from 'react';
import { Download, Landmark, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useNegocio } from '@/context/NegocioContext';
import { cambiarEstadoCuenta, cargarConciliacion, crearCuenta, verificarCobro } from '@/services/transferenciasService';
import { getFotoTransferenciaObjectUrl } from '@/services/ventasService';
import { formatCOP } from '@/utils/formatCOP';
import { obtenerFechaIsoColombia } from '@/utils/tiqueterasUtils';
import {
  csvTransferencias, entidades, nombreCuenta, resumenFilas,
  type Cuenta, type Entidad, type Fila,
} from '@/utils/transferencias';

const campo = 'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-gold-400';
const canales = { pos: 'POS', domicilio: 'Domicilios', mesa: 'Mesas', cartera: 'Cartera' };
const colores = { Pendiente: 'text-amber-300', Acreditada: 'text-emerald-400', Discrepancia: 'text-red-400' };
const reloj = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit' });

function descargar(filas: Fila[], inicio: string, fin: string) {
  const url = URL.createObjectURL(new Blob([csvTransferencias(filas)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `transferencias-${inicio}-${fin}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Comprobante({ ruta, negocioId }: { ruta: string; negocioId: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let vigente = true;
    let temporal = '';
    getFotoTransferenciaObjectUrl(ruta, negocioId).then(src => {
      if (!vigente) URL.revokeObjectURL(src);
      else { temporal = src; setUrl(src); }
    }).catch(() => { if (vigente) setUrl('error'); });
    return () => {
      vigente = false;
      if (temporal) URL.revokeObjectURL(temporal);
    };
  }, [ruta, negocioId]);
  if (url === 'error') return <p role="alert">No se pudo abrir la foto privada.</p>;
  return url ? <img className="mx-auto max-h-72 object-contain" src={url} alt="Comprobante de transferencia" />
    : <p role="status">Abriendo comprobante…</p>;
}

function mensaje(e: unknown) {
  return e instanceof Error && e.name !== 'FirebaseError' ? e.message : 'No se pudo verificar la operación. Comprueba la conexión y actualiza.';
}

function Editor({ negocioId, fila, cuentas, cerrar, actualizar }: {
  negocioId: string; fila: Fila | 'cuentas'; cuentas: Cuenta[]; cerrar: () => void; actualizar: () => void;
}) {
  const [entidad, setEntidad] = useState<Entidad>('Nequi');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const activas = cuentas.filter(c => c.activa);
  const { cobro, revision } = fila === 'cuentas' ? {} : fila;

  async function guardar(operacion: () => Promise<void>) {
    setOcupado(true);
    setError('');
    try {
      await operacion();
      actualizar();
    } catch (e) {
      setError(mensaje(e));
      setOcupado(false);
    }
  }

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campos = new FormData(e.currentTarget);
    const valor = (k: string) => String(campos.get(k) ?? '').trim();
    void guardar(() => fila === 'cuentas'
      ? crearCuenta(negocioId, entidad, valor('destino'), valor('alias'))
      : verificarCobro(fila, valor('cuenta'), valor('referencia'), Number(valor('recibido')), valor('nota')));
  }

  return (
    <Modal isOpen onClose={() => { if (!ocupado) cerrar(); }} size="lg"
      title={fila === 'cuentas' ? 'Cuentas receptoras' : 'Verificar transferencia'}>
      <form onSubmit={enviar} className="space-y-4 text-sm">
        {fila === 'cuentas' ? <>
          {cuentas.map(c => (
            <div className="flex items-center justify-between gap-2 border-b border-neutral-500/30 pb-2" key={c.id}>
              <span className="break-all">{nombreCuenta(c)}{!c.activa && ' · Inactiva'}</span>
              <Button variant="secondary" disabled={ocupado} onClick={() => guardar(() => cambiarEstadoCuenta(c))}>
                {c.activa ? 'Desactivar' : 'Activar'}
              </Button>
            </div>
          ))}
          <h3 className="font-semibold">Nueva cuenta</h3>
          <label className="block">Nombre de la cuenta
            <input name="alias" className={campo} placeholder="Ej. Caja principal" maxLength={50} required />
          </label>
          <label className="block">Entidad
            <select className={campo} value={entidad} onChange={e => setEntidad(e.target.value as Entidad)}>
              {entidades.map(b => <option key={b}>{b}</option>)}
            </select>
          </label>
          <label className="block">{entidad === 'Bre-B' ? 'Llave Bre-B' : entidad === 'Bancolombia' ? 'Número de cuenta' : 'Celular'}
            <input key={entidad} name="destino" className={campo} inputMode={entidad === 'Bre-B' ? 'text' : 'numeric'} maxLength={100} required />
          </label>
        </> : cobro && <>
          <p className="break-words">{cobro.detalle} · {cobro.turno}</p>
          <p>Esperado <strong>{formatCOP(cobro.monto)}</strong> · {cobro.referencia ? 'Referencia original ' + cobro.referencia : 'Sin referencia original'}</p>
          {cobro.fotoTransferenciaPath && <Comprobante ruta={cobro.fotoTransferenciaPath} negocioId={negocioId} />}
          <p>Confirma el abono en el banco. Una foto por sí sola no acredita el pago.</p>
          <label className="block">Cuenta receptora
            <select className={campo} name="cuenta" required defaultValue={activas.find(c => c.id === revision?.cuentaId)?.id ?? ''}>
              <option value="">Selecciona una cuenta</option>
              {activas.map(c => <option key={c.id} value={c.id}>{nombreCuenta(c)}</option>)}
            </select>
          </label>
          <label className="block">Referencia bancaria
            <input name="referencia" className={campo} defaultValue={revision?.referencia} required maxLength={80} />
          </label>
          <label className="block">Valor recibido en el banco (COP)
            <input name="recibido" className={campo} type="number" inputMode="numeric" min={0} max={999999999999} step={1} defaultValue={revision?.recibido} required />
          </label>
          <label className="block">Nota de diferencia o corrección
            <input name="nota" className={campo} maxLength={300} required={!!revision} />
          </label>
          {revision && <p className="break-words">Revisión {revision.version} · {revision.revisadoEn.toDate().toLocaleString('es-CO', { timeZone: 'America/Bogota' })} · {revision.nota}</p>}
        </>}
        {error && <p role="alert" className="font-semibold text-red-500">{error}</p>}
        <Button type="submit" fullWidth loading={ocupado}>{fila === 'cuentas' ? 'Guardar cuenta' : 'Guardar verificación'}</Button>
      </form>
    </Modal>
  );
}

export function TransferenciasPage() {
  const { negocioActual } = useNegocio();
  return <Conciliacion key={negocioActual.id} negocioId={negocioActual.id} />;
}

function Conciliacion({ negocioId }: { negocioId: string }) {
  const [inicio, setInicio] = useState(() => obtenerFechaIsoColombia());
  const [fin, setFin] = useState(inicio);
  const [turno, setTurno] = useState('');
  const [estado, setEstado] = useState('');
  const [canal, setCanal] = useState('');
  const [cuenta, setCuenta] = useState('');
  const [editor, setEditor] = useState<Fila | 'cuentas' | null>(null);
  const [consulta, setConsulta] = useState({ inicio, fin });
  const [datos, setDatos] = useState<Awaited<ReturnType<typeof cargarConciliacion>>>();
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    setError('');
    setDatos(undefined);
    cargarConciliacion(negocioId, consulta.inicio, consulta.fin)
      .then(d => { if (vigente) setDatos(d); })
      .catch(e => { if (vigente) setError(mensaje(e)); });
    return () => { vigente = false; };
  }, [negocioId, consulta]);

  const cuentas = datos?.cuentas ?? [];
  const filas = datos?.filas ?? [];
  const hayCuenta = cuentas.some(c => c.activa);
  const turnos = Array.from(new Set(filas.flatMap(f => f.cobro ? [f.cobro.turno] : [])));
  const visibles = filas.filter(f => (!estado || f.estado === estado) && (!canal || f.cobro?.canal === canal)
    && (!turno || f.cobro?.turno === turno) && (!cuenta || f.revision?.cuentaId === cuenta));
  const r = resumenFilas(visibles);
  const sinAplicar = inicio !== consulta.inicio || fin !== consulta.fin;

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 pb-28 pt-6 text-neutral-100 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">Conciliación bancaria</h1>
          <p className="mt-1 text-sm text-neutral-400">Compara los cobros por transferencia con los abonos del banco. Cada corte X inicia otro turno.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!datos} onClick={() => setEditor('cuentas')}><Landmark size={18} /> Cuentas</Button>
          <Button disabled={!visibles.length || sinAplicar} onClick={() => descargar(visibles, inicio, fin)}><Download size={18} /> Exportar CSV</Button>
        </div>
      </header>
      <form className="flex flex-wrap items-end gap-3 text-sm" onSubmit={e => {
        e.preventDefault();
        setConsulta({ inicio, fin });
        setTurno('');
      }}>
        <label className="min-w-0 flex-[1_1_150px]">Desde<input className={campo} type="date" value={inicio} required onChange={e => setInicio(e.target.value)} /></label>
        <label className="min-w-0 flex-[1_1_150px]">Hasta<input className={campo} type="date" value={fin} required onChange={e => setFin(e.target.value)} /></label>
        <Button type="submit" variant="secondary"><RefreshCw size={16} /> Actualizar</Button>
      </form>
      {sinAplicar ? <p role="status">Pulsa Actualizar para consultar el nuevo periodo.</p>
        : error ? <p role="alert" className="text-red-400">{error}</p>
        : !datos ? <p role="status">Consultando cobros y abonos…</p>
        : <>
          {!hayCuenta && <p className="rounded-xl border border-amber-400/30 p-4 text-sm text-amber-200">Agrega o activa una cuenta en «Cuentas» para empezar a verificar.</p>}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[['Esperado', formatCOP(r.esperado)], ['Recibido', formatCOP(r.recibido)], ['Pendientes', r.pendientes], ['Discrepancias', r.discrepancias]].map(([texto, valor]) => (
              <div key={texto} className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
                <p className="text-sm text-neutral-400">{texto}</p>
                <p className="mt-1 break-words text-lg font-semibold tabular-nums sm:text-2xl">{valor}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <label>Turno<select className={campo} value={turno} onChange={e => setTurno(e.target.value)}>
              <option value="">Todos los turnos</option>{turnos.map(t => <option key={t}>{t}</option>)}
            </select></label>
            <label>Canal<select className={campo} value={canal} onChange={e => setCanal(e.target.value)}>
              <option value="">Todos los canales</option>{Object.entries(canales).map(([k,v]) => <option value={k} key={k}>{v}</option>)}
            </select></label>
            <label>Estado<select className={campo} value={estado} onChange={e => setEstado(e.target.value)}>
              <option value="">Todos los estados</option>{Object.keys(colores).map(t => <option key={t}>{t}</option>)}
            </select></label>
            <label>Cuenta<select className={campo} value={cuenta} onChange={e => setCuenta(e.target.value)}>
              <option value="">Todas y sin asignar</option>{cuentas.map(c => <option key={c.id} value={c.id}>{nombreCuenta(c)}</option>)}
            </select></label>
          </div>
          <p className="text-sm text-neutral-400">{visibles.length} cobros · Los totales y el CSV reflejan los filtros activos.</p>
          <ul className="divide-y divide-neutral-800 rounded-xl border border-neutral-800 bg-neutral-900">
            {!visibles.length && <li className="p-6 text-center text-neutral-400">No hay transferencias para esta selección.</li>}
            {visibles.map(f => (
              <li key={f.id} className="grid items-center gap-3 break-words p-4 text-sm md:grid-cols-[2fr_1fr_1fr_auto]">
                <div className="min-w-0">
                  <p className="font-semibold">{f.cobro ? canales[f.cobro.canal] + ' · ' + f.cobro.detalle : f.id}</p>
                  {f.cobro && <p className="text-neutral-400">{f.cobro.turno} · {reloj.format(f.cobro.fecha)}</p>}
                  {f.cuenta && <p>{nombreCuenta(f.cuenta)} · Ref. {f.revision?.referencia}</p>}
                </div>
                <div className="tabular-nums">
                  <p className="text-base font-semibold">{formatCOP(f.cobro?.monto ?? 0)}</p>
                  {f.revision && <p>Banco {formatCOP(f.revision.recibido)}</p>}
                </div>
                <div><p className={'font-semibold ' + colores[f.estado]}>{f.estado}</p>
                  <p>{f.motivo} {f.diferencia ? formatCOP(f.diferencia) : ''}</p>
                </div>
                {f.cobro && <Button variant="secondary" disabled={!hayCuenta} onClick={() => setEditor(f)}>
                  {f.revision ? 'Revisar' : 'Verificar'}
                </Button>}
              </li>
            ))}
          </ul>
        </>}
      {editor && <Editor negocioId={negocioId} cuentas={cuentas} fila={editor} cerrar={() => setEditor(null)}
        actualizar={() => { setEditor(null); setConsulta({ ...consulta }); }} />}
    </div>
  );
}
