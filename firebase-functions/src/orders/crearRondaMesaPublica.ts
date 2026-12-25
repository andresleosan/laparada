import * as admin from 'firebase-admin';
import { createHash } from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import {
  assertOnlyKeys, calculateOrderItems, createPublicClientKey, isRecord, loadPublicCatalog,
  normalizeText, parseOrderContents, PublicOrderError, registrarIntentoPublico,
} from './publicOrder';

const CAMPOS = new Set([
  'negocioId', 'mesaId', 'items', 'idempotencyKey', 'montoConfirmadoCOP', 'clienteNombre', 'notas',
]);

/** Apertura, comanda, cuenta, aviso y recibo idempotente se confirman juntos. */
export async function guardarRondaMesaPublica(db: Firestore, data: unknown, clientKey: string) {
  if (!isRecord(data)) throw new PublicOrderError('invalid-argument', 'Ronda inválida');
  assertOnlyKeys(data, CAMPOS, 'La ronda');
  const input = parseOrderContents(data);
  const { negocioId, idempotencyKey } = input;
  const mesaId = normalizeText(data.mesaId, 'mesaId', 1, 128);
  if (!/^[a-zA-Z0-9_-]+$/.test(mesaId) || !Number.isSafeInteger(data.montoConfirmadoCOP)) {
    throw new PublicOrderError('invalid-argument', 'Mesa o importe inválido');
  }
  const clienteNombre = data.clienteNombre ? normalizeText(data.clienteNombre, 'clienteNombre', 1, 80) : 'Comensal QR';
  const notas = data.notas ? normalizeText(data.notas, 'notas', 1, 500) : 'Autopedido desde Menú QR en Mesa';
  const fingerprint = createHash('sha256').update(JSON.stringify({
    ...input, mesaId, clienteNombre, notas, montoConfirmadoCOP: data.montoConfirmadoCOP,
  })).digest('hex');
  const recibo = db.collection('_idempotencia_rondas').doc(negocioId + ':' + idempotencyKey);
  const mesaRef = db.collection('mesas').doc(mesaId);
  const nuevaCuenta = db.collection('cuentas_mesas').doc();
  const comanda = db.collection('domicilios').doc();
  const aviso = db.collection('notificaciones_operativas').doc();
  const ahora = Timestamp.now();
  const nowMs = ahora.toMillis();
  function recuperar(anterior: FirebaseFirestore.DocumentSnapshot) {
    if (anterior.get('fingerprint') !== fingerprint) {
      throw new PublicOrderError('failed-precondition', 'Clave utilizada para otra ronda');
    }
    return anterior.get('resultado');
  }
  const guardada = await recibo.get();
  if (guardada.exists) return recuperar(guardada);
  await registrarIntentoPublico(db, negocioId, clientKey, nowMs);

  return db.runTransaction(async tx => {
    const anterior = await tx.get(recibo);
    if (anterior.exists) return recuperar(anterior);
    const mesa = (await tx.get(mesaRef)).data();
    if (!mesa || mesa.negocioId !== negocioId || !Number.isInteger(mesa.numero) || !mesa.nombre) {
      throw new PublicOrderError('not-found', 'Mesa no disponible');
    }
    const libre = mesa.estado === 'libre';
    if (libre ? mesa.cuentaActivaId : mesa.estado !== 'ocupada' || !mesa.cuentaActivaId) {
      throw new PublicOrderError('failed-precondition', 'La mesa no admite rondas');
    }
    const cuentaRef = libre ? nuevaCuenta : db.collection('cuentas_mesas').doc(mesa.cuentaActivaId);
    const cuenta = libre ? undefined : (await tx.get(cuentaRef)).data();
    if (!libre && (!cuenta || cuenta.estado !== 'abierta' || cuenta.negocioId !== negocioId ||
      cuenta.mesaId !== mesaId || !Array.isArray(cuenta.rondas) || !Array.isArray(cuenta.items))) {
      throw new PublicOrderError('failed-precondition', 'La cuenta no admite rondas');
    }

    const { catalog } = await loadPublicCatalog(db, tx, input, nowMs);
    // El descuento de porciones e inventario de salón se realiza al cobrar la cuenta.
    const { items, total } = calculateOrderItems(input, catalog, nowMs);
    if (data.montoConfirmadoCOP !== total) {
      throw new PublicOrderError('failed-precondition', 'El importe cambió. Revisa el menú.');
    }

    const numero = (cuenta?.rondas.length ?? 0) + 1;
    const ronda = { id: comanda.id, numero, items, total, notas, comandaId: comanda.id, enviadoCocina: true };
    const totalActual = (cuenta?.total ?? 0) + total;
    const saldo = typeof cuenta?.saldoPendiente === 'number' ? { saldoPendiente: cuenta.saldoPendiente + total } : {};
    const cambios = {
      rondas: [...(cuenta?.rondas ?? []), { ...ronda, enviadoEn: ahora }],
      items: [...(cuenta?.items ?? []), ...items],
      total: totalActual, ...saldo, actualizadoEn: ahora,
    };
    if (libre) {
      tx.create(cuentaRef, {
        negocioId, mesaId, mesaNumero: mesa.numero, mesaNombre: mesa.nombre,
        estado: 'abierta', comensales: 1, clienteNombre, apertura: ahora, ...cambios,
      });
    } else {
      tx.update(cuentaRef, cambios);
    }
    const hora = ahora.toDate().toISOString();
    tx.update(mesaRef, {
      estado: 'ocupada', cuentaActivaId: cuentaRef.id, totalActual, ...saldo, actualizadoEn: ahora,
      ...(libre && { apertura: ahora, comensales: 1 }),
      llamadoPendiente: { id: aviso.id, tipo: 'autopedido', motivo: 'Nueva ronda ' + numero, hora, clienteNombre, atendido: false },
    });
    tx.create(comanda, {
      negocioId, clienteNombre: mesa.nombre + ' · Ronda ' + numero, clienteTelefono: '',
      direccion: 'Salón - ' + mesa.nombre, barrio: 'Mesa ' + mesa.numero, items, total,
      tipoServicio: 'salon', mesaNumero: String(mesa.numero), cuentaMesaId: cuentaRef.id,
      metodoPago: 'efectivo', origen: 'pos', estado: 'pendiente', notas, creadoEn: ahora, actualizadoEn: ahora,
    });
    tx.create(aviso, {
      negocioId, modulo: 'salon', tipo: 'autopedido_mesa', urgencia: 'alta', origen: 'automatico',
      titulo: mesa.nombre + ' · Nuevo autopedido', mensaje: 'Ronda ' + numero + ' enviada a cocina',
      enlace: '/cocina', leida: false, fecha: hora, creadaPor: clienteNombre,
      metadata: { mesaId, cuentaId: cuentaRef.id, mesaNumero: mesa.numero, rondaNumero: numero, origen: 'qr_mesa' },
    });
    const resultado = { ...ronda, enviadoEn: { seconds: ahora.seconds, nanoseconds: ahora.nanoseconds } };
    tx.create(recibo, { negocioId, fingerprint, resultado, creadoEn: ahora });
    return resultado;
  });
}

export const crearRondaMesaPublica = onCall(
  { region: 'us-central1', enforceAppCheck: true, consumeAppCheckToken: true, maxInstances: 10 },
  async req => {
    if (req.app?.alreadyConsumed) throw new HttpsError('unauthenticated', 'Verificación expirada');
    try {
      const key = createPublicClientKey(req.app?.appId, req.rawRequest.ip);
      return await guardarRondaMesaPublica(admin.firestore(), req.data, key);
    } catch (err) {
      if (err instanceof PublicOrderError) throw new HttpsError(err.code, err.message);
      throw new HttpsError('internal', 'No fue posible confirmar la ronda');
    }
  }
);
