import { erroresEmision } from '@/components/facturacion/preparacionFiscal';
import { normalizarTextoGeografico } from '../../firebase-functions/src/orders/tarifaEnvio';
import type { ConfiguracionZonasDomicilio } from '@/types/despachoDomicilios';
import { formatCOP } from './formatCOP';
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
  tarifas?: Partial<ConfiguracionZonasDomicilio> | null;
  pagos?: { cuentasAcreditadas: string[]; pendientes: number; discrepancias: number };
  mesas?: Pick<Mesa, 'capacidad' | 'numero'>[];
  insumos?: Partial<Insumo>[];
  productos?: Partial<Producto>[];
  combos?: Partial<Combo>[];
  cuentas?: Partial<Cuenta>[];
}

export type SeccionConfiguracion = 'negocio' | 'usuarios' | 'horarios';

export interface ControlNegocio {
  titulo: string;
  destino: SeccionConfiguracion | '/facturacion' | '/mesas' | '/inventario' | '/productos' | '/transferencias'
    | '/domicilios?zonas=1' | '/mesas?nueva=1' | '/recetario';
  estado: 'listo' | 'revisar' | 'sin_datos' | 'opcional';
  detalle: string;
}

function texto(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0;
}

type Estado = ControlNegocio['estado'];
const pesos = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const positivo = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

function evaluarTarifas(t: DatosAlistamiento['tarifas']): [Estado, string] {
  if (t === undefined) return ['sin_datos', ''];
  if (!t) return ['opcional', 'Sin tarifario. Confirma la cobertura y el envío antes de despachar.'];
  if (!pesos(t.tarifaPorDefecto) || !pesos(t.tiempoEstimadoPorDefectoMin) || t.tiempoEstimadoPorDefectoMin < 10 ||
      typeof t.habilitarTarifaAutomatica !== 'boolean' || !Array.isArray(t.zonas) ||
      (t.envioGratisDesdeMonto != null && !pesos(t.envioGratisDesdeMonto))) {
    return ['revisar', 'Revisa la tarifa base, el tiempo de entrega y las zonas.'];
  }
  const activas = t.zonas.filter(z => z?.activa === true);
  const barrios = new Set<string>();
  const nombres = new Map<string, number>();
  for (const [indice, z] of activas.entries()) {
    if (!texto(z.nombre) || !Array.isArray(z.barrios) || !z.barrios.length || !pesos(z.tarifaEnvio) ||
        !pesos(z.pedidoMinimo) || !pesos(z.tiempoEstimadoMin) || z.tiempoEstimadoMin < 10) {
      return ['revisar', 'Completa los barrios, la tarifa, el pedido mínimo y el tiempo de cada zona activa.'];
    }
    for (const valor of [z.nombre, ...z.barrios]) {
      const clave = texto(valor) ? normalizarTextoGeografico(valor) : '';
      if (!clave || (nombres.has(clave) && nombres.get(clave) !== indice)) {
        return ['revisar', 'Revisa los barrios vacíos o compartidos por varias zonas.'];
      }
      nombres.set(clave, indice);
    }
    z.barrios.forEach(b => barrios.add(normalizarTextoGeografico(b)));
  }
  if (t.zonas.some(z => !z || typeof z.activa !== 'boolean' || !pesos(z.tarifaEnvio))) {
    return ['revisar', 'Hay zonas con datos incompletos.'];
  }
  if (t.habilitarTarifaAutomatica && !activas.length) return ['revisar', 'Faltan zonas activas para calcular el envío por barrio.'];
  const base = (t.habilitarTarifaAutomatica ? 'Tarifa base ' : 'Tarifa fija ') + formatCOP(t.tarifaPorDefecto);
  const cobertura = activas.length
    ? activas.length + (activas.length === 1 ? ' zona y ' : ' zonas y ') + barrios.size + (barrios.size === 1 ? ' barrio.' : ' barrios.')
    : 'Sin zonas específicas.';
  return ['listo', base + ' · ' + cobertura];
}

function coberturaCatalogo(datos: DatosAlistamiento) {
  const { productos, combos, insumos } = datos;
  if (!productos || !combos) return;
  const ids = new Set((insumos ?? []).map(i => i?.id).filter(texto));
  const recetaValida = (receta: Producto['receta']) => Array.isArray(receta) && receta.length > 0 &&
    receta.every(i => ids.has(i?.insumoId) && positivo(i.cantidad));
  const validaSiExiste = (r: Producto['receta']) => r == null || (Array.isArray(r) && (!r.length || recetaValida(r)));
  const conReceta = new Set(productos.filter(p => texto(p?.id) && recetaValida(p.receta) && validaSiExiste(p.recetaEmpaque)).map(p => p.id));
  const vendibles = new Set(productos.filter(p => texto(p?.id) && texto(p.nombre) && p.disponible === true &&
    pesos(p.precio) && p.precio > 0).map(p => p.id));
  let combosConReceta = 0;
  let combosListos = 0;
  for (const c of combos) {
    if (!c || (c.items != null && !Array.isArray(c.items)) ||
        (c.gruposEleccion != null && !Array.isArray(c.gruposEleccion))) continue;
    const partes = c.items ?? [];
    const grupos = c.gruposEleccion ?? [];
    if (grupos.some(g => !Array.isArray(g?.opciones) || !g.opciones.length)) continue;
    const opciones = grupos.flatMap(g => g.opciones);
    if (partes.some(p => !texto(p?.productoId) || !positivo(p.cantidad)) ||
        opciones.some(o => !o || (o.cantidadProducto != null && !positivo(o.cantidadProducto)))) continue;
    if (!partes.length && !opciones.length && !c.receta?.length) continue;
    const referencias = [...partes.map(p => p.productoId), ...opciones.map(o => o.productoId).filter(texto)];
    if (texto(c.nombre) && c.disponible === true && pesos(c.precioEspecial) && c.precioEspecial > 0 &&
        referencias.every(id => vendibles.has(id))) combosListos++;
    if (validaSiExiste(c.receta) && validaSiExiste(c.recetaEmpaque) && referencias.every(id => conReceta.has(id)) &&
        opciones.every(o => validaSiExiste(o.recetaExtra) &&
          (texto(o.productoId) || o.recetaExtra?.length || partes.length || c.receta?.length))) combosConReceta++;
  }
  return {
    total: productos.length + combos.length, publicados: vendibles.size + combosListos,
    preparados: conReceta.size + combosConReceta,
    hayRecetas: [...productos, ...combos].some(p => p?.receta?.length || p?.recetaEmpaque?.length),
  };
}

export function evaluarAlistamiento(datos: DatosAlistamiento, fecha = new Date()): ControlNegocio[] {
  const controles: ControlNegocio[] = [];
  function agregar(destino: ControlNegocio['destino'], titulo: string, estado: Estado, detalle: string) {
    controles.push({ destino, titulo, estado, detalle: estado === 'sin_datos' ? 'No se pudo consultar. Vuelve a intentar.' : detalle });
  }
  const { negocio, usuarios, fiscal, mesas, insumos, cuentas, pagos } = datos;
  const contacto = [
    !texto(negocio?.nombre) && 'nombre',
    !(texto(negocio?.telefono) && /^\d{10}$/.test(normalizarTelefono(negocio.telefono))) && 'teléfono',
    !texto(negocio?.ciudad) && 'ciudad',
    !texto(negocio?.direccion) && 'dirección',
  ].filter(Boolean);
  agregar('negocio', 'Contacto', negocio === undefined ? 'sin_datos' : contacto.length ? 'revisar' : 'listo',
    contacto.length ? 'Revisa ' + contacto.join(', ') + '.' : 'Teléfono, ciudad y dirección guardados.');

  const h = negocio?.configHorarios;
  const semana = DIAS_SEMANA_ORDEN.map(d => h?.dias?.[d]);
  const dias = semana.filter(d => d?.activo === true);
  const modoValido = h && ['automatico', 'cerrado_manual', 'abierto_forzado', 'pausa_cocina'].includes(h.estadoManual);
  const horariosValidos = modoValido && semana.every(d => typeof d?.activo === 'boolean' &&
    (!d.activo || (texto(d.apertura) && texto(d.cierre) && !validarHorarioDia(d.apertura, d.cierre))));
  const modo = h?.estadoManual === 'cerrado_manual' ? 'Cierre manual.' : h?.estadoManual === 'abierto_forzado'
    ? 'Apertura manual.' : h?.estadoManual === 'pausa_cocina' ? 'Revisa la pausa de cocina.' : 'Modo automático.';
  agregar('horarios', 'Horarios', negocio === undefined ? 'sin_datos' : horariosValidos && dias.length ? 'listo' : 'revisar',
    !h ? 'Sin horario guardado. Confirma los días y las horas.' : !horariosValidos
      ? 'Completa los días y corrige las horas de atención.' : dias.length + (dias.length === 1 ? ' día. ' : ' días. ') + modo);

  const roles = ['admin', 'cajero', 'cocinero', 'domiciliario'] as const;
  const cantidad = roles.map(rol => usuarios?.filter(u => u?.activo === true && u.rol === rol).length ?? 0);
  const etiquetas = ['administración', 'caja', 'cocina', 'reparto'];
  agregar('usuarios', 'Equipo activo', !usuarios ? 'sin_datos' : cantidad.some(n => n > 0) ? 'listo' : 'revisar',
    cantidad.some(n => n > 0) ? cantidad.map((n, i) => n + ' en ' + etiquetas[i]).join(' · ')
      : 'Sin perfiles activos. Confirma quién atiende cada servicio.');

  const catalogo = coberturaCatalogo(datos);
  agregar('/productos', 'Catálogo', !catalogo ? 'sin_datos' : catalogo.total && catalogo.publicados === catalogo.total ? 'listo' : 'revisar',
    catalogo?.total ? catalogo.publicados + ' de ' + catalogo.total + ' productos y combos disponibles con nombre y precio.'
      : 'Registra los productos disponibles y sus precios.');

  agregar('/domicilios?zonas=1', 'Tarifas y cobertura', ...evaluarTarifas(datos.tarifas));
  const capacidad = mesas?.filter(m => Number.isSafeInteger(m?.capacidad) && m.capacidad > 0).length ?? 0;
  agregar(mesas?.length === 0 ? '/mesas?nueva=1' : '/mesas', 'Mesas',
    !mesas ? 'sin_datos' : !mesas.length ? 'opcional' : capacidad === mesas.length ? 'listo' : 'revisar',
    mesas?.length ? capacidad + ' de ' + mesas.length + ' con capacidad definida.' : 'Sin mesas. Añade una si atiendes en salón.');

  const completos = insumos?.filter(i => texto(i?.nombre) && texto(i.unidad) && positivo(i.costoUnitario)).length ?? 0;
  agregar('/inventario', 'Insumos y costos',
    !insumos ? 'sin_datos' : !insumos.length ? 'opcional' : completos === insumos.length ? 'listo' : 'revisar',
    insumos?.length ? completos + ' de ' + insumos.length + ' con nombre, unidad y costo.' : 'Sin insumos registrados.');
  const stock = insumos?.filter(i => positivo(i?.stockActual) &&
    (i.stockMinimo == null || (Number.isFinite(i.stockMinimo) && i.stockMinimo >= 0 && i.stockActual > i.stockMinimo))).length ?? 0;
  agregar('/inventario', 'Existencias',
    !insumos ? 'sin_datos' : !insumos.length ? 'opcional' : stock === insumos.length ? 'listo' : 'revisar',
    insumos?.length ? stock + ' de ' + insumos.length + ' insumos por encima del mínimo.' : 'Sin inventario para comprobar.');
  agregar('/recetario', 'Recetas del catálogo', !catalogo || !insumos ? 'sin_datos'
    : !catalogo.total || (!insumos.length && !catalogo.hayRecetas) ? 'opcional'
    : catalogo.preparados === catalogo.total ? 'listo' : 'revisar',
    catalogo?.total ? catalogo.preparados + ' de ' + catalogo.total + ' productos y combos con ingredientes y cantidades válidos.'
      : 'Sin productos para comprobar.');

  const fiscalPendiente = fiscal?.habilitado === true
    ? erroresEmision(fiscal, negocio?.id ?? fiscal.negocioId ?? '', undefined, fecha)[0]
    : 'Sin numeración activa. Confirma los datos fiscales antes de habilitarla.';
  agregar('/facturacion', 'Numeración POS', fiscal === undefined ? 'sin_datos' : fiscal?.habilitado !== true
    ? 'opcional' : fiscalPendiente ? 'revisar' : 'listo', fiscalPendiente || 'Resolución vigente con folios disponibles.');

  const activas = cuentas?.filter(c => c?.activa === true) ?? [];
  const validas = activas.filter(c => {
    if (!texto(c.id) || !texto(c.alias) || !c.entidad || !entidades.includes(c.entidad) || !texto(c.destino)) return false;
    try { return c.id === c.entidad + '_' + validarDestino(c.entidad, c.destino); } catch { return false; }
  });
  agregar('/transferencias', 'Medios de pago', !cuentas ? 'sin_datos' : !activas.length ? 'opcional'
    : validas.length === activas.length ? 'listo' : 'revisar',
    activas.length ? 'Efectivo y transferencia. ' + validas.length + ' de ' + activas.length + ' cuentas activas con datos válidos.'
      : 'Efectivo. Sin cuentas activas para transferencias.');
  if (activas.length) {
    const acreditadas = validas.filter(c => c.id && pagos?.cuentasAcreditadas?.includes(c.id)).length;
    const diferencias = (pagos?.pendientes ?? 0) + (pagos?.discrepancias ?? 0);
    agregar('/transferencias', 'Acreditaciones de hoy', !pagos ? 'sin_datos' : diferencias ? 'revisar'
      : acreditadas === activas.length ? 'listo' : 'opcional',
      acreditadas + ' de ' + activas.length + ' cuentas activas con cobros acreditados. ' +
        (diferencias ? pagos?.pendientes + ' pendientes y ' + pagos?.discrepancias + ' con diferencias.' : 'Sin diferencias pendientes.'));
  }
  return controles;
}
