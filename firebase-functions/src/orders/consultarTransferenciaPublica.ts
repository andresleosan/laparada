import * as admin from 'firebase-admin';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

/** El escaparate solo necesita conocer disponibilidad. No se devuelven datos de cuentas. */
export const consultarTransferenciaPublica = onCall(
  { region: 'us-central1', enforceAppCheck: true, maxInstances: 5, timeoutSeconds: 12 },
  async ({ data }) => {
    const tenant = data?.negocioId;
    if (typeof tenant !== 'string' || !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(tenant)) {
      throw new HttpsError('invalid-argument', 'Negocio inválido.');
    }
    const ref = admin.firestore().collection('negocios').doc(tenant);
    const negocio = await ref.get();
    if (negocio.exists ? negocio.get('estado') !== 'activo' : tenant !== 'laparada') {
      return { cuentaActiva: false };
    }
    const cuentas = await ref.collection('cuentas_transferencia').where('activa', '==', true)
      .where('negocioId', '==', tenant).limit(1).get();
    return { cuentaActiva: !cuentas.empty };
  }
);
