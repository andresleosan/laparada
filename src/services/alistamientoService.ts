import { collection, doc, getDocFromServer, getDocsFromServer, query, where } from 'firebase/firestore';
import { db } from '@/services/firebase';
import { requireTenantId } from '@/security/tenantScope';
import { evaluarAlistamiento, type DatosAlistamiento } from '@/utils/alistamiento';

type Lista = Exclude<keyof DatosAlistamiento, 'negocio' | 'fiscal'>;

async function consultar<T>(lectura: () => Promise<T>) {
  try {
    return await lectura();
  } catch {
    // Cada sección muestra el error de lectura sin convertirlo en un dato faltante.
    return undefined;
  }
}

export async function consultarAlistamiento(negocioId: string) {
  const tenantId = requireTenantId(negocioId);
  const negocioRef = doc(db, 'negocios', tenantId);
  function listar<K extends Lista>(nombre: string, subcoleccion = false) {
    return consultar(async () => {
      const ref = subcoleccion ? collection(negocioRef, nombre) : collection(db, nombre);
      const snap = await getDocsFromServer(query(ref, where('negocioId', '==', tenantId)));
      return snap.docs.map(d => {
        const datos = d.data();
        if (datos.negocioId !== tenantId) throw new Error('Datos ajenos al negocio activo.');
        return { ...datos, id: d.id };
      }) as DatosAlistamiento[K];
    });
  }

  const [negocio, fiscal, usuarios, mesas, insumos, productos, combos, cuentas] = await Promise.all([
    consultar(async () => {
      const snap = await getDocFromServer(negocioRef);
      return snap.exists() ? { ...snap.data(), id: snap.id } : null;
    }),
    consultar(async () => {
      const snap = await getDocFromServer(doc(db, 'configuraciones_fiscales', tenantId));
      if (!snap.exists()) return null;
      if (snap.data().negocioId !== tenantId) throw new Error('Configuración ajena al negocio.');
      return snap.data();
    }),
    listar<'usuarios'>('usuarios_negocio'),
    listar<'mesas'>('mesas'),
    listar<'insumos'>('inventario'),
    listar<'productos'>('productos'),
    listar<'combos'>('combos'),
    listar<'cuentas'>('cuentas_transferencia', true),
  ]);

  return evaluarAlistamiento({ negocio, fiscal, usuarios, mesas, insumos, productos, combos, cuentas });
}
