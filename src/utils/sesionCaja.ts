// Permite reabrir sólo la caja provisional en la misma pestaña.
// No se usan datos de esta marca para habilitar permisos ni lecturas remotas.
const clave = 'laparada.caja.temporal';
export interface SesionCaja {
  uid: string;
  negocioId: string;
  vence: number;
}

export function recordarCaja(sesion: SesionCaja | null) {
  try {
    if (!sesion) sessionStorage.removeItem(clave);
    else sessionStorage.setItem(clave, JSON.stringify(sesion));
  } catch { /* Hay navegadores que impiden el almacenamiento local. */ }
}

export function validarSesionCaja(sesion: SesionCaja | null, uid: string, ahora: number) {
  return Boolean(uid && sesion && sesion.uid === uid && Number.isFinite(sesion.vence)
    && sesion.vence > ahora && sesion.vence <= ahora + 3600000
    && /^[a-zA-Z0-9_-]{1,128}$/.test(sesion.negocioId));
}

export function sesionCaja(uid: string): SesionCaja | null {
  try {
    const data = JSON.parse(sessionStorage.getItem(clave) || 'null') as SesionCaja | null;
    return validarSesionCaja(data, uid, Date.now()) ? data : null;
  } catch { return null; }
}
