import {
  doc,
  getDoc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { db } from '@/services/firebase';
import { requireTenantId } from '@/security/tenantScope';
import { registrarEventoAuditoriaSilencioso } from '@/services/auditoriaService';
import type { ConfiguracionTableroTv } from '@/types';
import {
  crearConfiguracionTableroTvDefault,
  sanitizarConfiguracionTableroTv,
} from '@/utils/tableroTvUtils';

export const COLECCION_CONFIGURACIONES_TABLERO_TV = 'configuraciones_tablero_tv';

export interface ActorTableroTv {
  nombre?: string;
  rol?: string;
}

/**
 * Obtiene la configuración del Tablero Digital TV del negocio.
 * Si aún no existe en Firestore, retorna la configuración predeterminada sanitizada.
 */
export async function getConfiguracionTableroTv(
  negocioId: string
): Promise<ConfiguracionTableroTv> {
  const tenantId = requireTenantId(negocioId);
  const ref = doc(db, COLECCION_CONFIGURACIONES_TABLERO_TV, tenantId);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    return crearConfiguracionTableroTvDefault(tenantId);
  }

  return sanitizarConfiguracionTableroTv(
    tenantId,
    snap.data() as Partial<ConfiguracionTableroTv>
  );
}

/**
 * Suscripción en tiempo real a la configuración del Tablero Digital TV.
 * Apta para pantallas TV públicas de negocios activos y para el panel admin.
 */
export function onConfiguracionTableroTvChange(
  negocioId: string,
  callback: (config: ConfiguracionTableroTv) => void,
  onError?: (error: Error) => void
): () => void {
  const tenantId = requireTenantId(negocioId);
  const ref = doc(db, COLECCION_CONFIGURACIONES_TABLERO_TV, tenantId);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        callback(crearConfiguracionTableroTvDefault(tenantId));
        return;
      }
      callback(
        sanitizarConfiguracionTableroTv(
          tenantId,
          snap.data() as Partial<ConfiguracionTableroTv>
        )
      );
    },
    (err) => {
      console.error('Error al escuchar configuración del Tablero TV:', err);
      onError?.(err);
    }
  );
}

/**
 * Guarda de forma validada la configuración del Tablero Digital TV en Firestore.
 */
export async function guardarConfiguracionTableroTv(
  negocioId: string,
  updates: Partial<ConfiguracionTableroTv>,
  actor?: ActorTableroTv
): Promise<ConfiguracionTableroTv> {
  const tenantId = requireTenantId(negocioId);
  const ref = doc(db, COLECCION_CONFIGURACIONES_TABLERO_TV, tenantId);

  const payload = sanitizarConfiguracionTableroTv(tenantId, {
    ...updates,
    negocioId: tenantId,
    actualizadoPor: actor?.nombre || updates.actualizadoPor || 'Administrador',
    actualizadoEnIso: new Date().toISOString(),
  });

  await setDoc(ref, payload);

  registrarEventoAuditoriaSilencioso({
    negocioId: tenantId,
    categoria: 'acceso_personal',
    severidad: 'informativa',
    titulo: 'Configuración de Tablero Digital TV actualizada',
    descripcion: `Orientación ${payload.orientacion}, tema ${payload.tema}, Control 86 (${payload.modoControl86}) y rotación ${payload.rotacionAutomatica ? `${payload.intervaloRotacionSeg}s` : 'manual'}.`,
    montoImpacto: 0,
    responsableNombre: payload.actualizadoPor || 'Administrador',
    responsableRol: actor?.rol || 'admin',
    entidadTipo: 'seguridad',
    referenciaId: `tablero_tv_${tenantId}`,
  });

  return payload;
}

/**
 * Restablece la configuración del Tablero Digital TV a sus valores de fábrica.
 */
export async function restablecerConfiguracionTableroTv(
  negocioId: string,
  actor?: ActorTableroTv
): Promise<ConfiguracionTableroTv> {
  const tenantId = requireTenantId(negocioId);
  const defaults = crearConfiguracionTableroTvDefault(tenantId);
  return guardarConfiguracionTableroTv(tenantId, defaults, actor);
}
