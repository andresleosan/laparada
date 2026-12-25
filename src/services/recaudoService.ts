import { collection, getDocs, orderBy, query, Timestamp, where } from 'firebase/firestore';
import { db } from '@/services/firebase';
import type { MovimientoCartera } from '@/types';
import { esAbono } from '@/utils/recaudo';
import { requireTenantId } from '@/security/tenantScope';

export async function getAbonosCartera(negocioId: string, inicio: Date, fin: Date) {
  const tenantId = requireTenantId(negocioId);
  const snap = await getDocs(query(
    collection(db, 'movimientos_cartera'),
    where('negocioId', '==', tenantId),
    where('fecha', '>=', Timestamp.fromDate(inicio)),
    where('fecha', '<=', Timestamp.fromDate(fin)),
    orderBy('fecha', 'desc')
  ));
  return snap.docs
    .map(d => ({ ...d.data(), id: d.id } as MovimientoCartera))
    .filter(m => m.negocioId === tenantId)
    .filter(esAbono);
}
