import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/services/firebase';
import { requireTenantId } from '@/security/tenantScope';
import { registrarEventoAuditoriaSilencioso } from '@/services/auditoriaService';
import type { FichaTecnicaCocina, GuardarFichaTecnicaInput } from '@/types';
import {
  construirIdFichaTecnica,
  sanitizarFichaTecnicaInput,
  validarFichaTecnicaInput,
} from '@/utils/recetarioUtils';

const COLECCION_FICHAS_TECNICAS = 'fichas_tecnicas_cocina';

function esTimestampODate(valor: unknown): boolean {
  if (valor instanceof Date) return true;
  if (typeof Timestamp === 'function' && valor instanceof Timestamp) return true;
  if (
    valor !== null &&
    typeof valor === 'object' &&
    'seconds' in valor &&
    'nanoseconds' in valor
  ) {
    return true;
  }
  return false;
}

function limpiarUndefinedProfundo<T>(valor: T): T {
  if (Array.isArray(valor)) {
    return valor.map((item) => limpiarUndefinedProfundo(item)) as unknown as T;
  }
  if (valor !== null && typeof valor === 'object' && !esTimestampODate(valor)) {
    const limpio: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(valor as Record<string, unknown>)) {
      if (val !== undefined) {
        limpio[key] = limpiarUndefinedProfundo(val);
      }
    }
    return limpio as T;
  }
  return valor;
}

function ordenarFichasPorNombre(fichas: FichaTecnicaCocina[]): FichaTecnicaCocina[] {
  return [...fichas].sort((a, b) =>
    (a.entidadNombre || '').localeCompare(b.entidadNombre || '', 'es-CO')
  );
}

/**
 * Obtiene todas las fichas técnicas SOP del negocio activo.
 */
export async function getFichasTecnicas(
  negocioId: string
): Promise<FichaTecnicaCocina[]> {
  const tenantId = requireTenantId(negocioId);
  const q = query(
    collection(db, COLECCION_FICHAS_TECNICAS),
    where('negocioId', '==', tenantId)
  );
  const snapshot = await getDocs(q);
  const fichas = snapshot.docs.map(
    (docSnap) =>
      ({
        ...docSnap.data(),
        id: docSnap.id,
      }) as FichaTecnicaCocina
  );
  return ordenarFichasPorNombre(fichas);
}

/**
 * Suscripción en tiempo real a `/fichas_tecnicas_cocina` acotada por `negocioId`.
 */
export function onFichasTecnicasChange(
  negocioId: string,
  callback: (fichas: FichaTecnicaCocina[]) => void,
  onError?: (error: Error) => void
): () => void {
  const tenantId = requireTenantId(negocioId);
  const q = query(
    collection(db, COLECCION_FICHAS_TECNICAS),
    where('negocioId', '==', tenantId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const fichas = snapshot.docs.map(
        (docSnap) =>
          ({
            ...docSnap.data(),
            id: docSnap.id,
          }) as FichaTecnicaCocina
      );
      callback(ordenarFichasPorNombre(fichas));
    },
    (error) => {
      console.error('Error escuchando fichas técnicas SOP:', error);
      onError?.(error);
    }
  );
}

/**
 * Crea o actualiza una ficha técnica de cocina de forma idempotente y versionada por tenant.
 */
export async function guardarFichaTecnica(
  negocioId: string,
  input: GuardarFichaTecnicaInput,
  responsable?: { nombre?: string; rol?: string }
): Promise<FichaTecnicaCocina> {
  const tenantId = requireTenantId(negocioId);
  const inputLimpio = sanitizarFichaTecnicaInput({
    ...input,
    actualizadoPor: responsable?.nombre || input.actualizadoPor,
  });
  const validacion = validarFichaTecnicaInput(inputLimpio);
  if (!validacion.valida) {
    throw new Error(validacion.errores[0] || 'La ficha técnica contiene datos inválidos');
  }

  const fichaId = construirIdFichaTecnica(
    tenantId,
    inputLimpio.tipoEntidad,
    inputLimpio.entidadId
  );
  const docRef = doc(db, COLECCION_FICHAS_TECNICAS, fichaId);
  const snapExistente = await getDoc(docRef);
  const ahora = Timestamp.now();

  if (snapExistente.exists()) {
    const dataPrevia = snapExistente.data() as Partial<FichaTecnicaCocina>;
    if (dataPrevia.negocioId !== tenantId) {
      throw new Error('La ficha técnica no pertenece al negocio activo');
    }

    const nuevaVersion = Math.min(
      10000,
      Math.max(1, Number(dataPrevia.version || 1) + 1)
    );
    const payloadActualizacion = limpiarUndefinedProfundo({
      ...inputLimpio,
      negocioId: tenantId,
      version: nuevaVersion,
      ...(dataPrevia.creadoEn ? { creadoEn: dataPrevia.creadoEn } : {}),
      actualizadoEn: ahora,
    });

    await updateDoc(docRef, payloadActualizacion);

    registrarEventoAuditoriaSilencioso({
      negocioId: tenantId,
      categoria: 'ajuste_inventario',
      severidad: 'informativa',
      titulo: `Ficha técnica SOP actualizada: ${inputLimpio.entidadNombre}`,
      descripcion: `Versión SOP v${nuevaVersion} (${inputLimpio.pasos.length} pasos · ${inputLimpio.tipoEntidad})`,
      responsableNombre: responsable?.nombre || inputLimpio.actualizadoPor || 'Administrador',
      responsableRol: responsable?.rol,
      entidadTipo: 'inventario',
      referenciaId: fichaId,
      detallesForenses: {
        tipoEntidad: inputLimpio.tipoEntidad,
        entidadId: inputLimpio.entidadId,
        version: nuevaVersion,
        pasosCount: inputLimpio.pasos.length,
      },
    });

    return {
      ...payloadActualizacion,
      id: fichaId,
    } as FichaTecnicaCocina;
  }

  const payloadCreacion = limpiarUndefinedProfundo({
    ...inputLimpio,
    negocioId: tenantId,
    version: 1,
    creadoEn: ahora,
    actualizadoEn: ahora,
  });

  await setDoc(docRef, payloadCreacion);

  registrarEventoAuditoriaSilencioso({
    negocioId: tenantId,
    categoria: 'ajuste_inventario',
    severidad: 'informativa',
    titulo: `Ficha técnica SOP creada: ${inputLimpio.entidadNombre}`,
    descripcion: `Versión inicial SOP v1 (${inputLimpio.pasos.length} pasos · ${inputLimpio.tipoEntidad})`,
    responsableNombre: responsable?.nombre || inputLimpio.actualizadoPor || 'Administrador',
    responsableRol: responsable?.rol,
    entidadTipo: 'inventario',
    referenciaId: fichaId,
    detallesForenses: {
      tipoEntidad: inputLimpio.tipoEntidad,
      entidadId: inputLimpio.entidadId,
      version: 1,
      pasosCount: inputLimpio.pasos.length,
    },
  });

  return {
    ...payloadCreacion,
    id: fichaId,
  } as FichaTecnicaCocina;
}

/**
 * Elimina una ficha técnica verificando estrictamente su pertenencia al `negocioId` activo.
 */
export async function eliminarFichaTecnica(
  negocioId: string,
  fichaId: string,
  responsable?: { nombre?: string; rol?: string }
): Promise<void> {
  const tenantId = requireTenantId(negocioId);
  const docRef = doc(db, COLECCION_FICHAS_TECNICAS, fichaId);
  const snap = await getDoc(docRef);
  if (!snap.exists()) {
    throw new Error('La ficha técnica no existe');
  }
  const data = snap.data() as Partial<FichaTecnicaCocina>;
  if (data.negocioId !== tenantId) {
    throw new Error('La ficha técnica no pertenece al negocio activo');
  }

  await deleteDoc(docRef);

  registrarEventoAuditoriaSilencioso({
    negocioId: tenantId,
    categoria: 'ajuste_inventario',
    severidad: 'media',
    titulo: `Ficha técnica SOP eliminada: ${data.entidadNombre || fichaId}`,
    descripcion: `Se eliminó la ficha técnica v${data.version ?? 1} (${data.tipoEntidad || 'producto'})`,
    responsableNombre: responsable?.nombre || 'Administrador',
    responsableRol: responsable?.rol,
    entidadTipo: 'inventario',
    referenciaId: fichaId,
  });
}
