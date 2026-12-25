import {
  collection, doc, getDocsFromServer, query, runTransaction, serverTimestamp, where,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { leerFuentesTransferencias } from './fuentesTransferencias';
import { requireTenantId } from '@/security/tenantScope';
import {
  conciliar, normalizarReferencia, rangoColombia, validarDestino,
  type Cuenta, type Entidad, type Fila, type Revision,
} from '@/utils/transferencias';

function rutas(negocioId: string) {
  const negocio = doc(db, 'negocios', requireTenantId(negocioId));
  return {
    cuentas: collection(negocio, 'cuentas_transferencia'),
    revisiones: collection(negocio, 'conciliaciones_transferencias'),
    referencias: collection(negocio, 'referencias_bancarias'),
  };
}

function auditoria() {
  if (!auth?.currentUser) throw new Error('Inicia sesión nuevamente.');
  return { uid: auth.currentUser.uid, revisadoEn: serverTimestamp() };
}

export async function cargarConciliacion(negocioId: string, inicio: string, fin: string) {
  const { desde, hasta } = rangoColombia(inicio, fin);
  const rutasNegocio = rutas(negocioId);
  const [cobros, cuentasDoc, revisionesDoc] = await Promise.all([
    leerFuentesTransferencias(negocioId, desde, hasta),
    getDocsFromServer(rutasNegocio.cuentas),
    getDocsFromServer(query(rutasNegocio.revisiones, where('fecha', '>=', desde), where('fecha', '<', hasta))),
  ]);
  const cuentas = cuentasDoc.docs.map(d => ({ ...d.data(), id: d.id } as Cuenta));
  const revisiones = new Map(revisionesDoc.docs.map(d => [d.id, d.data() as Revision]));
  return { cuentas, filas: conciliar(cobros, revisiones, cuentas) };
}

export async function crearCuenta(negocioId: string, entidad: Entidad, identificador: string, nombre: string) {
  const destino = validarDestino(entidad, identificador);
  const alias = nombre.trim();
  if (!alias || alias.length > 50) throw new Error('Escribe un nombre corto para la cuenta.');
  const ref = doc(rutas(negocioId).cuentas, entidad + '_' + destino);
  await runTransaction(db, async tx => {
    if ((await tx.get(ref)).exists()) throw new Error('La cuenta ya existe. Si está inactiva, reactívala.');
    tx.set(ref, { negocioId, entidad, destino, alias, activa: true, ...auditoria() });
  });
}

export async function cambiarEstadoCuenta(cuenta: Cuenta) {
  const ref = doc(rutas(cuenta.negocioId).cuentas, cuenta.id);
  await runTransaction(db, async tx => {
    const actual = await tx.get(ref);
    if (actual.data()?.activa !== cuenta.activa) throw new Error('La cuenta cambió. Actualiza la lista.');
    tx.update(ref, { activa: !cuenta.activa, ...auditoria() });
  });
}

export async function verificarCobro(
  fila: Fila, cuentaId: string, referenciaBanco: string, recibido: number, nota: string
) {
  const { cobro, revision, id } = fila;
  const referencia = normalizarReferencia(referenciaBanco);
  if (!cobro || !cuentaId) throw new Error('Selecciona un cobro y una cuenta activa.');
  if (!/^[A-Z0-9]{1,64}$/.test(referencia)) throw new Error('Escribe la referencia bancaria con letras y números.');
  if (!Number.isSafeInteger(recibido) || recibido < 0 || recibido > 999999999999) {
    throw new Error('El importe debe ser un entero en pesos de hasta 12 cifras.');
  }
  if ((recibido !== cobro.monto || revision) && !nota.trim()) {
    throw new Error('Indica el motivo de la diferencia o corrección.');
  }
  const { negocioId, fuente, fuenteId, fechaFuente: fecha, monto: esperado } = cobro;
  const { revisiones, referencias } = rutas(negocioId);
  const ref = doc(revisiones, id);
  const version = (revision?.version ?? 0) + 1;
  await runTransaction(db, async tx => {
    const actual = await tx.get(ref);
    if ((actual.data()?.version ?? 0) !== version - 1) {
      throw new Error('Otra persona revisó este cobro. Actualiza antes de continuar.');
    }
    // La referencia queda reservada en la misma operación que la acreditación.
    const reserva = doc(referencias, cuentaId + '_' + referencia);
    const previa = revision && doc(referencias, revision.cuentaId + '_' + revision.referencia);
    if (reserva.id !== previa?.id) {
      if ((await tx.get(reserva)).exists()) throw new Error('Esta referencia ya se usó en la misma cuenta.');
      tx.set(reserva, { negocioId, cobroId: id });
      if (previa) tx.delete(previa);
    }
    const datos = { negocioId, fuente, fuenteId, fecha, esperado, cuentaId, referencia, recibido,
      nota: nota.trim(), version, ...auditoria() };
    tx.set(ref, datos);
    tx.set(doc(ref, 'historial', String(version)), datos);
  });
}
