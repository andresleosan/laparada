import {
  collection,
  getDocsFromServer,
  orderBy,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import { db } from '@/services/firebase';
import { requireTenantId } from '@/security/tenantScope';
import { obtenerFechaIsoColombia } from '@/utils/tiqueterasUtils';
import { normalizarCobrosTransferencia, type CobroTransferencia } from '@/utils/fuentesTransferencias';

export type { CobroTransferencia };

/** [desde, hasta). No se presenta un total parcial si falla alguna fuente. */
export async function leerFuentesTransferencias(
  negocioId: string,
  desde: Date,
  hasta: Date
): Promise<CobroTransferencia[]> {
  const tenant = requireTenantId(negocioId);
  if (!(desde < hasta)) throw new Error('El intervalo de conciliación no es válido.');
  // Los cortes anteriores al inicio de un filtro por hora determinan el primer turno visible.
  const inicioDia = new Date(`${obtenerFechaIsoColombia(desde)}T00:00:00-05:00`);

  async function leer(fuente: 'ventas' | 'movimientos_cartera' | 'cortes_x') {
    const consulta = query(
      collection(db, fuente),
      where('negocioId', '==', tenant),
      ...(fuente === 'ventas' ? [where('metodoPago', '==', 'transferencia')] : []),
      where('fecha', '>=', Timestamp.fromDate(fuente === 'cortes_x' ? inicioDia : desde)),
      where('fecha', '<', Timestamp.fromDate(hasta)),
      orderBy('fecha', fuente === 'ventas' ? 'asc' : 'desc')
    );
    const snapshot = await getDocsFromServer(consulta);
    return snapshot.docs.map(doc => ({ id: doc.id, datos: doc.data() }));
  }

  const [ventas, cartera, cortes] = await Promise.all([
    leer('ventas'),
    leer('movimientos_cartera'),
    leer('cortes_x'),
  ]);
  return normalizarCobrosTransferencia(tenant, desde, hasta, ventas, cartera, cortes);
}
