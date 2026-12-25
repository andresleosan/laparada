import type { Timestamp } from 'firebase/firestore';
import type { CobroTransferencia } from './fuentesTransferencias';

export const entidades = ['Nequi', 'Daviplata', 'Bancolombia', 'Bre-B'] as const;
export type Entidad = typeof entidades[number];
export interface Cuenta {
  id: string;
  negocioId: string;
  entidad: Entidad;
  destino: string;
  alias: string;
  activa: boolean;
}

export interface Revision {
  negocioId: string;
  fuente: CobroTransferencia['fuente'];
  fuenteId: string;
  fecha: Timestamp;
  esperado: number;
  cuentaId: string;
  referencia: string;
  recibido: number;
  nota: string;
  version: number;
  uid: string;
  revisadoEn: Timestamp;
}

export interface Fila {
  id: string;
  cobro?: CobroTransferencia;
  revision?: Revision;
  cuenta?: Cuenta;
  estado: 'Pendiente' | 'Acreditada' | 'Discrepancia';
  motivo: string;
  diferencia?: number;
}

export function rangoColombia(inicio: string, fin: string) {
  const desde = new Date(`${inicio}T00:00:00-05:00`);
  const hasta = new Date(new Date(`${fin}T00:00:00-05:00`).getTime() + 86400000);
  if (!(desde < hasta) || hasta.getTime() - desde.getTime() > 31 * 86400000) {
    throw new Error('Elige un periodo de 1 a 31 días.');
  }
  return { desde, hasta };
}

export function validarDestino(entidad: Entidad, valor: string) {
  const destino = valor.trim().toLowerCase();
  const valido = entidad === 'Bre-B' ? /^[a-z0-9+@._-]{3,100}$/.test(destino)
    : entidad === 'Bancolombia' ? /^\d{6,20}$/.test(destino) : /^3\d{9}$/.test(destino);
  if (!valido) throw new Error(entidad === 'Bre-B' ? 'Revisa la llave Bre-B.'
    : entidad === 'Bancolombia' ? 'Escribe el número de cuenta sin espacios.'
    : 'Escribe los 10 dígitos del celular colombiano.');
  return destino;
}

export function normalizarReferencia(valor: string) {
  return valor.toUpperCase().replace(/[\s-]/g, '');
}

export function nombreCuenta(c: Cuenta) {
  return `${c.alias} · ${c.entidad} •••${c.destino.slice(-4)}`;
}

export function conciliar(cobros: CobroTransferencia[], revisiones: Map<string, Revision>, cuentas: Cuenta[]): Fila[] {
  const filas = new Map<string, Fila>();
  const porId = new Map(cuentas.map(c => [c.id, c]));
  for (const cobro of cobros) {
    const id = cobro.fuente + '_' + cobro.fuenteId;
    filas.set(id, { id, cobro, estado: 'Pendiente',
      motivo: cobro.fotoTransferenciaPath || cobro.referencia ? '' : 'Sin comprobante adjunto' });
  }
  for (const [id, revision] of revisiones) {
    const cobro = filas.get(id)?.cobro;
    const cuenta = porId.get(revision.cuentaId);
    const diferencia = revision.recibido - (cobro?.monto ?? 0);
    let motivo = '';
    if (!cobro) motivo = 'Cobro anulado o ausente. Revisar en origen.';
    else if (!cuenta) motivo = 'Cuenta no identificada';
    else if (revision.esperado !== cobro.monto || !revision.fecha.isEqual(cobro.fechaFuente)) motivo = 'Cobro modificado';
    else if (diferencia !== 0) motivo = diferencia < 0 ? 'Faltante' : 'Sobrante';
    else if (cobro.referencia && normalizarReferencia(cobro.referencia) !== revision.referencia) motivo = 'Referencia distinta';
    filas.set(id, { id, cobro, revision, cuenta, diferencia, motivo, estado: motivo ? 'Discrepancia' : 'Acreditada' });
  }
  return [...filas.values()];
}

export function resumenFilas(filas: Fila[]) {
  return filas.reduce((r, f) => {
    r.esperado += f.cobro?.monto ?? 0;
    r.recibido += f.revision?.recibido ?? 0;
    if (f.estado === 'Pendiente') r.pendientes++;
    if (f.estado === 'Discrepancia') r.discrepancias++;
    return r;
  }, { esperado: 0, recibido: 0, pendientes: 0, discrepancias: 0 });
}

function campo(valor: string | number | undefined) {
  if (typeof valor === 'number') return String(valor);
  const texto = (valor ?? '').replace(/[\r\n\t]/g, ' ').replace(/"/g, '""');
  return '"' + (/^\s*[=+@-]/.test(texto) ? "'" : '') + texto + '"';
}

export function csvTransferencias(filas: Fila[]) {
  const cabecera = 'Fecha UTC;Turno Colombia;Canal;Origen;Estado;Detalle;Esperado COP;Recibido COP;Diferencia COP;Cuenta;Referencia original;Referencia banco;Observación;Revisado por;Revisión UTC;Versión';
  const registros = filas.map(({ id, cobro, revision, estado, motivo, cuenta, diferencia }) => [
    (cobro?.fecha ?? revision?.fecha.toDate())?.toISOString(), cobro?.turno, cobro?.canal,
    id, estado, motivo, cobro?.monto ?? 0, revision?.recibido, diferencia,
    cuenta && nombreCuenta(cuenta), cobro?.referencia, revision?.referencia,
    revision?.nota, revision?.uid, revision?.revisadoEn.toDate().toISOString(), revision?.version,
  ].map(campo).join(';'));
  return '\uFEFF' + [cabecera, ...registros].join('\r\n');
}
