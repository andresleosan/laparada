import type { ConfiguracionFiscal, ResolucionDian, Venta } from '@/types';
import { obtenerFechaIsoColombia } from '@/utils/tiqueterasUtils';

function fechaCalendario(valor: unknown): valor is string {
  return typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
    Number.isFinite(Date.parse(valor)) && new Date(valor).toISOString().startsWith(valor);
}

// Misma vigencia inclusiva que asignarFolioPos. La fecha de venta y la de emisión pueden diferir.
export function erroresResolucion(
  r: Partial<ResolucionDian> | undefined, hoy = obtenerFechaIsoColombia(), diaVenta = hoy
): string[] {
  if (!r) return ['Registra la resolución de numeración.'];
  const errores: string[] = [];
  if (typeof r.numeroResolucion !== 'string' || !/^\d{1,30}$/.test(r.numeroResolucion) || r.numeroResolucion === '18764089123456') {
    errores.push('Ingresa el número de resolución autorizado, de 1 a 30 dígitos.');
  }
  if (typeof r.prefijo !== 'string' || !/^[A-Za-z0-9]{1,15}$/.test(r.prefijo)) {
    errores.push('El prefijo debe tener entre 1 y 15 letras o números.');
  }
  if (!fechaCalendario(r.fechaExpedicion) || !fechaCalendario(r.fechaVencimiento) ||
      r.fechaVencimiento < r.fechaExpedicion) {
    errores.push('Revisa las fechas de expedición y vencimiento.');
  } else if (hoy > r.fechaVencimiento) {
    errores.push('La resolución venció. Actualiza su vigencia antes de emitir.');
  } else if (hoy < r.fechaExpedicion) {
    errores.push('La resolución todavía no está vigente.');
  } else if (diaVenta && diaVenta < r.fechaExpedicion) {
    errores.push('La venta es anterior a la expedición de esta resolución.');
  }
  const n = r.consecutivoActual;
  if (typeof n !== 'number' || typeof r.rangoInicial !== 'number' || typeof r.rangoFinal !== 'number' ||
      ![n, r.rangoInicial, r.rangoFinal, n + 1].every(Number.isSafeInteger) ||
      r.rangoInicial < 1 || n < r.rangoInicial || n > r.rangoFinal) {
    errores.push('Verifica el rango y el siguiente folio. Usa enteros positivos dentro del rango autorizado.');
  }
  return errores;
}

/** Verificación local. El servidor revalida la sede, el rol, la venta y la reserva en una transacción. */
export function erroresEmision(
  c: Partial<ConfiguracionFiscal>, negocioId: string, venta?: Venta, ahora = new Date()
): string[] {
  const errores: string[] = [];
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(negocioId) || c.negocioId !== negocioId) errores.push('Revisa la sede de la configuración fiscal.');
  if (c.habilitado !== true) errores.push('La numeración POS está desactivada.');
  const identificacion = String(c.nit ?? '').replace(/[.\s-]/g, '');
  if (!/^\d{5,15}$/.test(identificacion) || identificacion === '901845123') {
    errores.push('Usa el documento real del emisor, de 5 a 15 dígitos sin el DV.');
  }
  if (!/^\d$/.test(c.dv ?? '')) errores.push('El dígito de verificación debe ser un solo número.');
  if (![c.razonSocial, c.direccionFiscal, c.municipio].every(x => typeof x === 'string' && x.trim())) {
    errores.push('Completa razón social, dirección fiscal y municipio.');
  }
  if (![c.regimenFiscal, c.responsabilidad].every(x => typeof x === 'string' && x.trim())) {
    errores.push('Selecciona el régimen y confirma la responsabilidad tributaria.');
  }
  const tipo = c.tarifaDefault?.tipo;
  const tarifa = c.tarifaDefault?.porcentaje;
  if (!tipo || !['inc', 'iva', 'ninguno'].includes(tipo) || typeof tarifa !== 'number' || !Number.isFinite(tarifa) ||
      tarifa < 0 || tarifa > 100 || (tipo === 'ninguno' && tarifa !== 0)) {
    errores.push('Verifica el impuesto y su porcentaje en el régimen seleccionado.');
  } else if (tarifa > 0 && !c.preciosIncluyenImpuesto) {
    errores.push('La emisión requiere que el precio cobrado ya incluya el impuesto.');
  }

  const hoy = obtenerFechaIsoColombia(ahora);
  let diaVenta = hoy;
  if (venta) {
    if (!venta.id || !/^[a-zA-Z0-9_.:-]{1,480}$/.test(venta.id) || venta.negocioId !== negocioId ||
        venta.estado === 'anulada') errores.push('La venta no es válida para esta sede.');
    const fecha = venta.fecha?.toDate?.();
    diaVenta = fecha instanceof Date && Number.isFinite(fecha.getTime()) ? obtenerFechaIsoColombia(fecha) : '';
    if (!diaVenta || diaVenta > hoy) errores.push('Revisa la fecha de la venta.');
    const propina = venta.propina ?? 0;
    if (!Number.isSafeInteger(venta.total) || venta.total < 0 || !Number.isSafeInteger(propina) ||
        propina < 0 || propina > venta.total) {
      errores.push('Revisa el total cobrado y la propina.');
    }
  }
  return [...errores, ...erroresResolucion(c.resolucion, hoy, diaVenta)];
}
