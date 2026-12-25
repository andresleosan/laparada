import type { Combo, ConfiguracionFiscal, Insumo, Mesa, Producto } from '@/types';
import type { Negocio, UsuarioNegocio } from '@/types/negocio';
import { DIAS_SEMANA_ORDEN, validarHorarioDia } from './horariosUtils';
import { entidades, validarDestino, type Cuenta } from './transferencias';
import { normalizarTelefono } from './clienteUtils';

// undefined distingue una consulta fallida de un documento inexistente (null) o una lista vacía.
export interface DatosAlistamiento {
  negocio?: Partial<Negocio> | null;
  usuarios?: Pick<UsuarioNegocio, 'activo' | 'rol'>[];
  fiscal?: Partial<ConfiguracionFiscal> | null;
  mesas?: Pick<Mesa, 'capacidad' | 'numero'>[];
  insumos?: Pick<Insumo, 'id' | 'stockActual' | 'stockMinimo'>[];
  productos?: Pick<Producto, 'id' | 'receta'>[];
  combos?: Pick<Combo, 'receta' | 'items' | 'gruposEleccion'>[];
  cuentas?: Pick<Cuenta, 'activa' | 'destino' | 'entidad' | 'alias'>[];
}

export type SeccionConfiguracion = 'negocio' | 'usuarios' | 'horarios';

export interface ControlNegocio {
  titulo: string;
  destino: SeccionConfiguracion | '/facturacion' | '/mesas' | '/inventario' | '/productos' | '/transferencias';
  estado: 'listo' | 'revisar' | 'sin_datos';
  detalle: string;
}

function fechaValida(dia: string) {
  return typeof dia === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dia) &&
    Number.isFinite(Date.parse(dia)) && new Date(dia).toISOString().startsWith(dia);
}

function texto(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0;
}

// Mismos requisitos de configuración de emitirFolio. La reserva real sigue a cargo del servidor.
function pendienteFiscal(c: DatosAlistamiento['fiscal'], hoy: string) {
  if (!c?.habilitado) return 'Revisa si debes habilitar la numeración POS.';
  const nit = String(c.nit ?? '').replace(/[.\s-]/g, '');
  if (!/^\d{5,15}$/.test(nit) || nit === '901845123' || !/^\d$/.test(c.dv ?? '') ||
      ![c.razonSocial, c.direccionFiscal, c.municipio, c.regimenFiscal, c.responsabilidad].every(texto)) {
    return 'Completa los datos fiscales del negocio.';
  }
  const r = c.resolucion;
  if (!r || !/^\d{1,30}$/.test(r.numeroResolucion) || r.numeroResolucion === '18764089123456' ||
      !/^[A-Za-z0-9]{1,15}$/.test(r.prefijo) || !fechaValida(r.fechaExpedicion) ||
      !fechaValida(r.fechaVencimiento) || r.fechaExpedicion > hoy || r.fechaVencimiento < hoy) {
    return 'Revisa la resolución y sus fechas de vigencia.';
  }
  if (![r.rangoInicial, r.rangoFinal, r.consecutivoActual, r.consecutivoActual + 1].every(Number.isSafeInteger) ||
      r.rangoInicial < 1 || r.consecutivoActual < r.rangoInicial || r.consecutivoActual > r.rangoFinal) {
    return 'Revisa el rango de folios y el siguiente consecutivo.';
  }
  const t = c.tarifaDefault;
  if (!t || !['inc', 'iva', 'ninguno'].includes(t.tipo) || !Number.isFinite(t.porcentaje) ||
      t.porcentaje < 0 || t.porcentaje > 100 ||
      (t.porcentaje > 0 && (t.tipo === 'ninguno' || !c.preciosIncluyenImpuesto))) {
    return 'Revisa la tarifa y los impuestos incluidos.';
  }
  return '';
}

function contarRecetas(datos: DatosAlistamiento): [number, number] | undefined {
  const { productos, combos, insumos } = datos;
  if (!productos || !combos || !insumos) return;
  const ids = new Set(insumos.map(i => i.id));
  const valida = (receta: Producto['receta']) => Array.isArray(receta) && receta.length > 0 &&
    receta.every(i => ids.has(i.insumoId) && Number.isFinite(i.cantidad) && i.cantidad > 0);
  const conReceta = new Set(productos.filter(p => valida(p.receta)).map(p => p.id));
  const validos = combos.filter(c => {
    if (c.receta?.length && !valida(c.receta)) return false;
    const items = c.items ?? [];
    const opciones = (c.gruposEleccion ?? []).flatMap(g => g.opciones ?? []);
    if (!c.receta?.length && !items.length && !opciones.length) return false;
    return items.every(i => conReceta.has(i.productoId) && i.cantidad > 0) &&
      opciones.every(o => (!o.productoId || conReceta.has(o.productoId)) &&
        (!o.recetaExtra?.length || valida(o.recetaExtra)) &&
        Boolean(o.productoId || o.recetaExtra?.length || items.length || c.receta?.length));
  });
  return [conReceta.size + validos.length, productos.length + combos.length];
}

export function evaluarAlistamiento(datos: DatosAlistamiento, fecha = new Date()): ControlNegocio[] {
  const controles: ControlNegocio[] = [];
  function agregar(destino: ControlNegocio['destino'], titulo: string, verificado: boolean, listo: boolean, detalle: string) {
    controles.push({
      destino, titulo,
      estado: !verificado ? 'sin_datos' : listo ? 'listo' : 'revisar',
      detalle: verificado ? detalle : 'No se pudo consultar. Vuelve a intentar.',
    });
  }

  const { negocio, usuarios, fiscal, mesas, insumos, cuentas } = datos;
  const contacto = [
    !texto(negocio?.nombre) && 'nombre',
    !/^\d{10}$/.test(normalizarTelefono(negocio?.telefono ?? '')) && 'teléfono',
    !texto(negocio?.ciudad) && 'ciudad',
    !texto(negocio?.direccion) && 'dirección',
  ].filter(Boolean);
  agregar('negocio', 'Contacto', negocio !== undefined, !contacto.length,
    contacto.length ? 'Revisa ' + contacto.join(', ') + '.' : 'Teléfono, ciudad y dirección guardados.');

  const dias = DIAS_SEMANA_ORDEN.map(d => negocio?.configHorarios?.dias?.[d]).filter(d => d?.activo);
  const horarioValido = dias.length > 0 && dias.every(d =>
    d && texto(d.apertura) && texto(d.cierre) && !validarHorarioDia(d.apertura, d.cierre));
  agregar('horarios', 'Horarios', negocio !== undefined, horarioValido, horarioValido
    ? dias.length + (dias.length === 1 ? ' día con atención.' : ' días con atención.')
    : 'Define los días y las horas de atención.');

  const roles = ['admin', 'cajero', 'cocinero', 'domiciliario'] as const;
  const cantidad = roles.map(rol => usuarios?.filter(u => u.activo && u.rol === rol).length ?? 0);
  const etiquetas = ['admin', 'caja', 'cocina', 'reparto'];
  agregar('usuarios', 'Equipo activo', Boolean(usuarios), cantidad.every(n => n > 0),
    cantidad.map((n, i) => n + ' en ' + etiquetas[i]).join(' · '));

  const hoy = new Date(fecha.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
  const fiscalPendiente = pendienteFiscal(fiscal, hoy);
  agregar('/facturacion', 'Numeración POS', fiscal !== undefined, !fiscalPendiente,
    fiscalPendiente || 'Resolución vigente con folios disponibles.');

  const capacidad = mesas?.filter(m => Number.isInteger(m.capacidad) && m.capacidad > 0).length ?? 0;
  agregar('/mesas', 'Mesas', Boolean(mesas), capacidad > 0 && capacidad === mesas?.length,
    mesas?.length ? capacidad + ' de ' + mesas.length + ' con capacidad definida.' : 'Configura las mesas si atiendes en salón.');

  const bajas = insumos?.filter(i => !Number.isFinite(i.stockActual) || i.stockActual <= Math.max(0, i.stockMinimo ?? 0)).length ?? 0;
  agregar('/inventario', 'Existencias', Boolean(insumos), Boolean(insumos?.length) && !bajas,
    insumos?.length ? bajas + ' de ' + insumos.length + ' insumos sin stock o en el mínimo.' : 'Registra los insumos y las existencias.');

  const recetas = contarRecetas(datos);
  agregar('/productos', 'Recetas del catálogo', Boolean(recetas), Boolean(recetas?.[1] && recetas[0] === recetas[1]),
    recetas?.[1] ? recetas[0] + ' de ' + recetas[1] + ' productos y combos con receta.' : 'Configura productos y sus ingredientes.');

  const activas = cuentas?.filter(c => {
    if (!c.activa || !texto(c.alias) || !entidades.includes(c.entidad)) return false;
    try { return Boolean(validarDestino(c.entidad, c.destino)); } catch { return false; }
  }).length ?? 0;
  agregar('/transferencias', 'Cuentas de cobro', Boolean(cuentas), activas > 0,
    activas ? activas + (activas === 1 ? ' cuenta activa.' : ' cuentas activas.') : 'Vincula una cuenta si recibes transferencias.');
  return controles;
}
