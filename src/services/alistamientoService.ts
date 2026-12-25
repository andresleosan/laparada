import { collection, doc, getDocFromServer, getDocsFromServer, query, where } from 'firebase/firestore';
import { db } from '@/services/firebase';
import type { UsuarioNegocio } from '@/types/negocio';
import { obtenerFechaIsoColombia } from '@/utils/tiqueterasUtils';
import { cargarConciliacion } from './transferenciasService';
import { requireTenantId } from '@/security/tenantScope';
import { evaluarAlistamiento, type DatosAlistamiento } from '@/utils/alistamiento';

type Lista = Exclude<keyof DatosAlistamiento, 'negocio' | 'fiscal' | 'tarifas' | 'pagos' | 'usuarios'>;

async function consultar<T>(lectura: () => Promise<T>) {
  try {
    return await lectura();
  } catch {
    // Cada sección muestra el error de lectura sin convertirlo en un dato faltante.
    return undefined;
  }
}

export async function consultarPreparacion(negocioId: string) {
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

  function configuracion(nombre: string) {
    return consultar(async () => {
      const snap = await getDocFromServer(doc(db, nombre, tenantId));
      if (!snap.exists()) return null;
      if (snap.data().negocioId !== tenantId) throw new Error('Configuración ajena al negocio.');
      return snap.data();
    });
  }
  const [negocio, fiscal, tarifas, usuarios, mesas, insumos, productos, combos, cuentas] = await Promise.all([
    consultar(async () => {
      const snap = await getDocFromServer(negocioRef);
      return snap.exists() ? { ...snap.data(), id: snap.id } : null;
    }),
    configuracion('configuraciones_fiscales'),
    configuracion('configuraciones_zonas_domicilio'),
    consultar(async () => {
      const snap = await getDocsFromServer(query(collection(db, 'usuarios_negocio'), where('negocioId', '==', tenantId)));
      return snap.docs.map(d => {
        const u = d.data();
        if (u.negocioId !== tenantId || (u.uid && u.uid !== d.id)) throw new Error('Perfil inconsistente.');
        return { ...u, uid: d.id, activo: u.activo === true,
          nombre: typeof u.nombre === 'string' ? u.nombre : '',
          email: typeof u.email === 'string' ? u.email : '',
          rol: typeof u.rol === 'string' ? u.rol : '',
        } as UsuarioNegocio;
      });
    }),
    listar<'mesas'>('mesas'),
    listar<'insumos'>('inventario'),
    listar<'productos'>('productos'),
    listar<'combos'>('combos'),
    listar<'cuentas'>('cuentas_transferencia', true),
  ]);

  const fecha = new Date();
  const hoy = obtenerFechaIsoColombia(fecha);
  const pagos = cuentas?.some(c => c.activa === true) ? await consultar(async () => {
    const { filas, cuentas: destinos } = await cargarConciliacion(tenantId, hoy, hoy);
    if (destinos.some(c => c.negocioId !== tenantId) || filas.some(f => f.revision && f.revision.negocioId !== tenantId)) {
      throw new Error('Conciliación ajena al negocio.');
    }
    return {
      cuentasAcreditadas: filas.flatMap(f => f.estado === 'Acreditada' && f.cuenta?.activa ? [f.cuenta.id] : []),
      pendientes: filas.filter(f => f.estado === 'Pendiente').length,
      discrepancias: filas.filter(f => f.estado === 'Discrepancia').length,
    };
  }) : undefined;
  const datos: DatosAlistamiento = { negocio, fiscal, tarifas, usuarios, mesas, insumos, productos, combos, cuentas, pagos };
  return { controles: evaluarAlistamiento(datos, fecha), negocio: datos.negocio, usuarios };
}

export async function consultarAlistamiento(negocioId: string) {
  return (await consultarPreparacion(negocioId)).controles;
}
