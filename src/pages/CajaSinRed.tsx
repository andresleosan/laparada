import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { guardarVentaOffline, obtenerCatalogoEnCache, contarVentasPendientes } from '@/services/offlineSyncService';
import { sesionCaja } from '@/utils/sesionCaja';
import { evaluarDisponibilidadItem86 } from '@/utils/control86Utils';
import { formatCOP } from '@/utils/formatCOP';
import { Button } from '@/components/ui/Button';
import type { CatalogoCacheOffline, ItemVenta } from '@/types';

export default function CajaSinRed() {
  const { user, loading } = useAuth();
  const uid = user?.uid ?? '';
  const id = sesionCaja(uid)?.negocioId;
  const [catalogo, setCatalogo] = useState<CatalogoCacheOffline | null>(null);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [estado, setEstado] = useState('Abriendo catálogo local…');
  const [guardando, setGuardando] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const lock = useRef(false);
  useEffect(() => {
    const cambiar = () => setOnline(navigator.onLine);
    window.addEventListener('online', cambiar);
    window.addEventListener('offline', cambiar);
    return () => {
      window.removeEventListener('online', cambiar);
      window.removeEventListener('offline', cambiar);
    };
  }, []);
  useEffect(() => {
    if (!id) return;
    let actual = true;
    Promise.all([obtenerCatalogoEnCache(id), contarVentasPendientes(id)]).then(([datos, n]) => {
      if (!actual) return;
      if (datos?.negocioId !== id || !(Date.now() - Date.parse(datos.actualizadoEn) < 3600000)) {
        setEstado('No hay catálogo reciente. Recupera la conexión para actualizarlo.');
        return;
      }
      setCatalogo(datos);
      setEstado('Pendientes de sincronizar: ' + n);
    }).catch(() => { if (actual) setEstado('No se pudo abrir el almacenamiento local.'); });
    return () => { actual = false; };
  }, [id]);

  const disponibles = catalogo?.negocioId === id && id ? catalogo?.productos.filter(p =>
    p.negocioId === id && Number.isSafeInteger(p.precio) && p.precio > 0 && evaluarDisponibilidadItem86(p).puedePedirsePos
  ) ?? [] : [];
  const items: ItemVenta[] = disponibles.flatMap(p => {
    const cantidad = cantidades[p.id];
    return cantidad ? [{ tipo: 'producto', referenciaId: p.id, nombre: p.nombre, cantidad,
      precioUnitario: p.precio, subtotal: p.precio * cantidad }] : [];
  });
  const total = items.reduce((t,i) => t+i.subtotal, 0);

  async function cobrar() {
    if (lock.current || !id || !total || !Number.isSafeInteger(total)) return;
    if (sesionCaja(uid)?.negocioId !== id || !catalogo || Date.now() - Date.parse(catalogo.actualizadoEn) >= 3600000) {
      setEstado('Sesión o catálogo vencido. Actualiza con conexión antes de cobrar.');
      return;
    }
    lock.current = true;
    setGuardando(true);
    try {
      const venta = await guardarVentaOffline(id, {items, total, subtotal: total, metodoPago:'efectivo', tipoEntrega:'mostrador'});
      setCantidades({});
      setEstado('Guardada en este dispositivo · ' + venta.id.slice(-8) + ' · ' + formatCOP(total) + '. Pendiente de sincronizar.');
    } catch {
      setEstado('No se pudo guardar la venta. No confirmes el cobro.');
    } finally { lock.current = false; setGuardando(false); }
  }

  return <main className="mx-auto min-h-screen max-w-2xl space-y-5 px-5 py-10 text-neutral-100">
    <h1 className="font-display text-3xl font-bold text-gold-400">Caja provisional</h1>
    <p>{online ? 'Conexión recuperada. Vuelve al POS para sincronizar y verificar cada venta.' :
      'Sin conexión. Solo efectivo en mostrador. Verifica las existencias y el precio antes de cobrar. No se emiten folios aquí.'}</p>
    <p role="status">{loading ? 'Comprobando sesión…' : !id ? 'Abre el POS con conexión para validar tu sesión.' : estado}</p>
    {id && catalogo?.negocioId === id && <>
      <p className="text-neutral-400">Catálogo del {new Date(catalogo.actualizadoEn).toLocaleString('es-CO')}</p>
      {disponibles.map(p => <div className="flex items-center gap-3 border-b border-neutral-700 py-2" key={p.id}>
        <span className="flex-1">{p.nombre} · {formatCOP(p.precio)}</span>
        <Button disabled={guardando || !cantidades[p.id]} aria-label={'Quitar '+p.nombre} variant="secondary" onClick={() => setCantidades(c=>({...c,[p.id]:c[p.id]-1}))}>−</Button>
        <span>{cantidades[p.id] || 0}</span>
        <Button disabled={guardando || (cantidades[p.id] || 0) >= (evaluarDisponibilidadItem86(p).porcionesDisponibles ?? 99)} aria-label={'Agregar '+p.nombre} onClick={() => setCantidades(c=>({...c,[p.id]:(c[p.id] || 0)+1}))}>+</Button>
      </div>)}
      <Button loading={guardando} fullWidth disabled={!total} onClick={cobrar}>Guardar venta local · {formatCOP(total)}</Button>
    </>}
    <Button variant="secondary" disabled={!online || guardando} onClick={()=>location.reload()}>Volver al POS y sincronizar</Button>
  </main>;
}
