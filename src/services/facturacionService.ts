// src/services/facturacionService.ts
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  Timestamp,
  where,
  limit,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions, appCheckConfigured } from '@/services/firebase';
import { recaudoVenta } from '@/utils/recaudo';
import { rangoColombia } from '@/utils/transferencias';
import type { Venta, ComprobanteZ, ConfiguracionFiscal, DatosFiscalesTicket } from '@/types';
import { requireTenantId } from '@/security/tenantScope';
import {
  getConfiguracionFiscalDefault,
} from '@/utils/facturacionUtils';

const COLLECTION_CONFIG = 'configuraciones_fiscales';
const COLLECTION_COMPROBANTES_Z = 'comprobantes_z';

function leerConfiguracion(negocioId: string, data: ConfiguracionFiscal): ConfiguracionFiscal {
  const base = getConfiguracionFiscalDefault(negocioId);
  if (data.negocioId !== negocioId) return base;
  const demo = String(data.nit || '').replace(/\D/g, '') === '901845123';
  const resolucionDemo = data.resolucion?.numeroResolucion === '18764089123456';
  const resolucion = resolucionDemo ? base.resolucion : { ...base.resolucion, ...data.resolucion };
  return {
    ...base, ...(!demo && data), id: negocioId, negocioId, resolucion,
    habilitado: !demo && !resolucionDemo && !!data.habilitado && !!resolucion.numeroResolucion,
  };
}

/**
 * Obtiene la configuración fiscal del negocio.
 * Si no existe aún en Firestore, retorna la configuración predeterminada sin fallar.
 */
export async function getConfiguracionFiscal(negocioId: string): Promise<ConfiguracionFiscal> {
  const tenantId = requireTenantId(negocioId);
  try {
    const docRef = doc(db, COLLECTION_CONFIG, tenantId);
    const snap = await getDoc(docRef);

    if (snap.exists()) {
      const data = snap.data() as ConfiguracionFiscal;
      return leerConfiguracion(tenantId, data);
    }

    return getConfiguracionFiscalDefault(tenantId);
  } catch (error) {
    console.error('Error al obtener configuración fiscal:', error);
    return getConfiguracionFiscalDefault(tenantId);
  }
}

/**
 * Guarda o actualiza la configuración fiscal del negocio con aislamiento tenant estricto.
 */
export async function guardarConfiguracionFiscal(
  negocioId: string,
  configParcial: Partial<ConfiguracionFiscal>
): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  const docRef = doc(db, COLLECTION_CONFIG, tenantId);

  const datosGuardar: Record<string, unknown> = {
    ...configParcial,
    negocioId: tenantId,
    actualizadoEn: Timestamp.now(),
  };

  const nueva = configParcial.resolucion;
  if (!nueva) {
    await setDoc(docRef, datosGuardar, { merge: true });
    return;
  }

  // Un cajero pudo emitir mientras el administrador tenía abierto el editor del rango.
  await runTransaction(db, async tx => {
    const actual = (await tx.get(docRef)).data()?.resolucion;
    if (actual?.prefijo === nueva.prefijo && actual.numeroResolucion !== '18764089123456' &&
        actual.consecutivoActual > nueva.consecutivoActual) {
      throw new Error('Ya se usó ese rango. Actualiza la resolución y revisa el siguiente folio.');
    }
    tx.set(docRef, datosGuardar, { merge: true });
  });
}

/** Vincula el folio únicamente a una venta ya confirmada. */
export async function asignarSiguienteConsecutivoPos(
  negocioId: string, ventaId: string
): Promise<DatosFiscalesTicket> {
  const tenant = requireTenantId(negocioId);
  if (!ventaId || !functions || !appCheckConfigured) {
    throw new Error('No se pudo verificar la venta para emitir un folio.');
  }
  const emitir = httpsCallable<{ negocioId: string; ventaId: string }, DatosFiscalesTicket>(
    functions, 'asignarFolioPos', { timeout: 20000, limitedUseAppCheckTokens: true }
  );
  return (await emitir({ negocioId: tenant, ventaId })).data;
}

/**
 * Guarda un Comprobante Z Diario de Corte Fiscal POS en la colección multi-tenant.
 */
export async function guardarComprobanteZ(
  negocioId: string,
  comprobante: ComprobanteZ
): Promise<string> {
  const tenantId = requireTenantId(negocioId);
  const idDocumento = comprobante.id || `corte_${comprobante.fechaCorte}_${Date.now()}`;
  const docRef = doc(db, COLLECTION_COMPROBANTES_Z, idDocumento);

  await setDoc(docRef, {
    ...comprobante,
    id: idDocumento,
    negocioId: tenantId,
    creadoEn: Timestamp.now(),
  });

  return idDocumento;
}

/**
 * Obtiene el historial de comprobantes Z de corte fiscal del negocio.
 */
export async function getComprobantesZ(
  negocioId: string,
  maxRegistros: number = 30
): Promise<ComprobanteZ[]> {
  const tenantId = requireTenantId(negocioId);
  try {
    const q = query(
      collection(db, COLLECTION_COMPROBANTES_Z),
      where('negocioId', '==', tenantId),
      orderBy('fechaCorte', 'desc'),
      limit(maxRegistros)
    );

    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...d.data(),
      id: d.id,
    })) as ComprobanteZ[];
  } catch (error) {
    console.error('Error al consultar comprobantes Z:', error);
    return [];
  }
}

/**
 * Listener reactivo en tiempo real para la configuración fiscal del negocio.
 */
export function onConfiguracionFiscalChange(
  negocioId: string,
  callback: (config: ConfiguracionFiscal) => void
): () => void {
  const tenantId = requireTenantId(negocioId);
  const docRef = doc(db, COLLECTION_CONFIG, tenantId);

  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as ConfiguracionFiscal;
        callback(leerConfiguracion(tenantId, data));
      } else {
        callback(getConfiguracionFiscalDefault(tenantId));
      }
    },
    (error) => {
      console.warn('Error en listener de configuración fiscal:', error);
      callback(getConfiguracionFiscalDefault(tenantId));
    }
  );
}

/**
 * Listener reactivo en tiempo real para el historial de comprobantes Z.
 */
export function onComprobantesZChange(
  negocioId: string,
  callback: (comprobantes: ComprobanteZ[]) => void,
  maxRegistros: number = 30
): () => void {
  const tenantId = requireTenantId(negocioId);
  const q = query(
    collection(db, COLLECTION_COMPROBANTES_Z),
    where('negocioId', '==', tenantId),
    orderBy('fechaCorte', 'desc'),
    limit(maxRegistros)
  );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...d.data(),
        id: d.id,
      })) as ComprobanteZ[];
      callback(items);
    },
    (error) => {
      console.warn('Error en listener de comprobantes Z:', error);
      callback([]);
    }
  );
}

/** Un corte no puede depender de la caché ni truncarse a las últimas ventas. */
export async function getVentasDiaFiscal(negocioId: string, dia: string): Promise<Venta[]> {
  const { desde, hasta } = rangoColombia(dia, dia);
  const ventas = await getDocsFromServer(query(
    collection(db, 'ventas'),
    where('negocioId', '==', requireTenantId(negocioId)),
    where('fecha', '>=', Timestamp.fromDate(desde)),
    where('fecha', '<', Timestamp.fromDate(hasta)),
    orderBy('fecha', 'desc')
  ));
  return ventas.docs.map(d => {
    const v = { ...d.data(), id: d.id } as Venta;
    if (v.estado !== 'anulada') recaudoVenta(v);
    return v;
  });
}
