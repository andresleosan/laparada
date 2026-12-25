import type { ConfiguracionHorariosNegocio, Negocio } from '@/types/negocio';
import { DIAS_SEMANA_ORDEN, esHoraValidaHHMM, sanitizarConfigHorarios } from './horariosUtils';
import { normalizarTelefono } from './clienteUtils';

const cadena = (dato: unknown) => typeof dato === 'string' ? dato.trim() : '';

export function formularioNegocio(negocio: Partial<Negocio> | null | undefined) {
  return {
    nombre: cadena(negocio?.nombre),
    telefono: cadena(negocio?.telefono),
    ciudad: cadena(negocio?.ciudad),
    direccion: cadena(negocio?.direccion),
    recibirResumenDiarioEmail: typeof negocio?.recibirResumenDiarioEmail === 'boolean' ? negocio.recibirResumenDiarioEmail : undefined,
    emailNotificacionesResumen: cadena(negocio?.emailNotificacionesResumen),
  };
}

export function cambiosNegocio(negocio: Partial<Negocio>, form: ReturnType<typeof formularioNegocio>) {
  const previo = formularioNegocio(negocio);
  const cambios: Partial<ReturnType<typeof formularioNegocio>> = {};
  for (const campo of ['nombre', 'telefono', 'ciudad', 'direccion'] as const) {
    const nuevo = form[campo].trim();
    if (nuevo === previo[campo]) continue;
    if (campo === 'nombre' && !nuevo) throw new Error('Escribe el nombre del negocio.');
    if (campo === 'telefono' && !/^\d{10}$/.test(normalizarTelefono(nuevo))) {
      throw new Error('Escribe los 10 dígitos del teléfono de contacto.');
    }
    cambios[campo] = nuevo;
  }
  const activar = form.recibirResumenDiarioEmail === true;
  const correo = form.emailNotificacionesResumen.trim();
  if (form.recibirResumenDiarioEmail !== undefined && form.recibirResumenDiarioEmail !== previo.recibirResumenDiarioEmail) {
    cambios.recibirResumenDiarioEmail = form.recibirResumenDiarioEmail;
  }
  if (activar && (cambios.recibirResumenDiarioEmail || correo !== previo.emailNotificacionesResumen)) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) throw new Error('Indica a qué correo debe llegar el resumen.');
    if (correo !== previo.emailNotificacionesResumen) cambios.emailNotificacionesResumen = correo;
  }
  return cambios;
}

// Los valores de ejemplo del motor de disponibilidad no son datos editados por el negocio.
export function formularioHorarios(raw?: ConfiguracionHorariosNegocio | null): ConfiguracionHorariosNegocio {
  const base = sanitizarConfigHorarios({ ...raw, dias: {} });
  const dias = {} as ConfiguracionHorariosNegocio['dias'];
  const hora = (valor: unknown) => esHoraValidaHHMM(cadena(valor)) ? cadena(valor) : '';
  for (const dia of DIAS_SEMANA_ORDEN) {
    const guardado = raw?.dias?.[dia];
    dias[dia] = {
      activo: guardado?.activo === true,
      apertura: hora(guardado?.apertura),
      cierre: hora(guardado?.cierre),
    };
  }
  return { ...base, estadoManual: base?.estadoManual ?? 'automatico', dias };
}
