import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { SUPER_ADMIN_EMAIL } from '../config/auth';

interface Actor {
  uid: string;
  email?: string;
}

function isoColombia(fecha: Date): string {
  return new Date(fecha.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
}

function diaValido(dia: unknown): dia is string {
  return typeof dia === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dia)
    && Number.isFinite(Date.parse(dia)) && new Date(dia).toISOString().startsWith(dia);
}

/** Un folio se reserva solo después del cobro. Reintentar nunca crea una segunda venta. */
export async function emitirFolio(db: Firestore, actor: Actor, negocioId: string, ventaId: string) {
  if (!actor.uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(negocioId) ||
      !/^[a-zA-Z0-9_.:-]{1,480}$/.test(ventaId)) {
    throw new HttpsError('invalid-argument', 'Revisa el negocio y la venta.');
  }
  const negocio = db.collection('negocios').doc(negocioId);
  const config = db.collection('configuraciones_fiscales').doc(negocioId);
  const venta = db.collection('ventas').doc(ventaId);
  return db.runTransaction(async tx => {
    const perfil = (await tx.get(db.collection('usuarios_negocio').doc(actor.uid))).data();
    const superAdmin = actor.email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
    if (!superAdmin && (!perfil?.activo || perfil.negocioId !== negocioId ||
        !['admin', 'cajero'].includes(perfil.rol))) {
      throw new HttpsError('permission-denied', 'Se requiere perfil de caja activo.');
    }
    const local = await tx.get(negocio);
    if ((!local.exists && negocioId !== 'laparada') || (local.exists && local.data()?.estado !== 'activo')) {
      throw new HttpsError('failed-precondition', 'Negocio inactivo.');
    }
    const v = (await tx.get(venta)).data();
    if (!v || v.negocioId !== negocioId || v.estado === 'anulada') {
      throw new HttpsError('failed-precondition', 'No hay venta válida para emitir el folio.');
    }
    if (v.consecutivoFiscal) {
      if (!v.emisionFiscal || v.emisionFiscal.consecutivoFiscal !== v.consecutivoFiscal) {
        throw new HttpsError('failed-precondition', 'Venta con número anterior. Requiere revisión.');
      }
      return v.emisionFiscal;
    }
    const c = (await tx.get(config)).data();
    const r = c?.resolucion;
    const hoy = isoColombia(new Date());
    const fechaVenta = v.fecha?.toDate?.();
    const dia = fechaVenta instanceof Date ? isoColombia(fechaVenta) : '';
    const n = r?.consecutivoActual;
    const nit = String(c?.nit ?? '').replace(/[.\s-]/g, '');
    if (!c || c.negocioId !== negocioId || c.habilitado !== true || !r ||
        !/^\d{5,15}$/.test(nit) || nit === '901845123' || !/^\d$/.test(c.dv) ||
        ![c.razonSocial, c.direccionFiscal, c.municipio, c.regimenFiscal, c.responsabilidad].every(
          x => typeof x === 'string' && x.trim().length > 0) ||
        !/^\d{1,30}$/.test(r.numeroResolucion) || r.numeroResolucion === '18764089123456' ||
        !/^[A-Za-z0-9]{1,15}$/.test(r.prefijo) ||
        !diaValido(r.fechaExpedicion) || !diaValido(r.fechaVencimiento) ||
        dia < r.fechaExpedicion || dia > hoy || hoy > r.fechaVencimiento ||
        ![n, r.rangoInicial, r.rangoFinal].every(Number.isSafeInteger) ||
        r.rangoInicial < 1 || n < r.rangoInicial || n > r.rangoFinal ||
        !Number.isSafeInteger(n + 1)) {
      throw new HttpsError('failed-precondition', 'Configura los datos, la vigencia y el rango de numeración.');
    }
    const tarifa = c.tarifaDefault?.porcentaje;
    const tipo = c.tarifaDefault?.tipo;
    const propina = v.propina ?? 0;
    if (!['inc', 'iva', 'ninguno'].includes(tipo) || !Number.isFinite(tarifa) ||
        tarifa < 0 || tarifa > 100 || (tipo === 'ninguno' && tarifa !== 0) ||
        !Number.isSafeInteger(v.total) || v.total < 0 || !Number.isSafeInteger(propina) ||
        propina < 0 || propina > v.total || (tarifa > 0 && !c.preciosIncluyenImpuesto)) {
      throw new HttpsError('failed-precondition', 'Revisa el importe cobrado y los impuestos incluidos.');
    }
    const prefijo = r.prefijo.toUpperCase();
    const consecutivoFiscal = prefijo + '-' + String(n).padStart(5, '0');
    const reserva = negocio.collection('folios_pos').doc(consecutivoFiscal);
    // También proteger los folios emitidos antes de existir el registro de reservas.
    const historico = db.collection('ventas').where('negocioId', '==', negocioId)
      .where('consecutivoFiscal', '==', consecutivoFiscal).limit(1);
    if ((await tx.get(reserva)).exists || !(await tx.get(historico)).empty) {
      throw new HttpsError('failed-precondition', 'El folio ya está ocupado. Revisa la numeración.');
    }
    const gravable = v.total - propina;
    const baseGravable = Math.round(gravable / (1 + tarifa / 100));
    const impuesto = gravable - baseGravable;
    const emisionFiscal = {
      consecutivoFiscal, prefijo, numeroResolucion: r.numeroResolucion,
      razonSocial: c.razonSocial, nombreComercial: c.nombreComercial || c.razonSocial,
      regimen: c.regimenFiscal, responsabilidad: c.responsabilidad, nit: c.nit, dv: c.dv,
      direccionFiscal: c.direccionFiscal, municipio: c.municipio,
      departamento: c.departamento || '', telefono: c.telefonoContacto || '',
      leyenda: c.leyendaFiscal || '', rangoTexto: `del ${r.rangoInicial} al ${r.rangoFinal}`,
      vigenciaTexto: 'hasta ' + r.fechaVencimiento, baseGravable, impuesto, tarifa, tipoImpuesto: tipo,
    };
    tx.create(reserva, {
      negocioId, ventaId, uid: actor.uid, emitidoEn: FieldValue.serverTimestamp(), emisionFiscal,
    });
    tx.update(venta, {
      consecutivoFiscal, emisionFiscal, baseGravable, valorImpuesto: impuesto,
      tarifaImpuesto: tarifa, tipoImpuesto: tipo, resolucionDian: r.numeroResolucion,
    });
    tx.update(config, { 'resolucion.consecutivoActual': n + 1, actualizadoEn: FieldValue.serverTimestamp() });
    return emisionFiscal;
  });
}

export const asignarFolioPos = onCall({
  region: 'us-central1', enforceAppCheck: true, consumeAppCheckToken: true,
  timeoutSeconds: 20, maxInstances: 5, memory: '256MiB',
}, request => {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Inicia sesión.');
  if (request.app?.alreadyConsumed) throw new HttpsError('failed-precondition', 'Repite la solicitud.');
  if (typeof request.data?.negocioId !== 'string' || typeof request.data?.ventaId !== 'string') {
    throw new HttpsError('invalid-argument', 'Se requiere negocio y venta.');
  }
  return emitirFolio(getFirestore(), {
    uid: request.auth.uid, email: request.auth.token.email,
  }, request.data.negocioId, request.data.ventaId);
});
