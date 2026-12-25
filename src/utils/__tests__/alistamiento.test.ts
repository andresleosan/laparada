import { describe, expect, it } from 'vitest';
import { evaluarAlistamiento, type DatosAlistamiento } from '../alistamiento';
import { cambiosNegocio, formularioNegocio, formularioHorarios } from '../preferenciasNegocio';
import { crearConfigHorariosDefault } from '../horariosUtils';

const hoy = new Date('2026-12-25T04:59:00.000Z');
function negocioCompleto(): DatosAlistamiento {
  const configHorarios = crearConfigHorariosDefault();
  configHorarios.dias.viernes = { activo: true, apertura: '17:00', cierre: '01:00' };
  return {
    negocio: { nombre: 'Local de prueba', telefono: '+57 300 123 4567', ciudad: 'Bogotá', direccion: 'Calle 10', configHorarios },
    usuarios: [
      { rol: 'cajero', activo: true }, { rol: 'admin', activo: true },
      { rol: 'cocinero', activo: true }, { rol: 'domiciliario', activo: true },
    ],
    fiscal: {
      negocioId: 'prueba', habilitado: true, razonSocial: 'Local', nit: '900101010', dv: '4', direccionFiscal: 'Calle 10',
      municipio: 'Bogotá', regimenFiscal: 'no_responsable', responsabilidad: 'No responsable',
      tarifaDefault: { tipo: 'ninguno', porcentaje: 0, nombre: 'Ninguno' },
      resolucion: {
        numeroResolucion: '1001234', prefijo: 'POS', rangoInicial: 1, rangoFinal: 50, consecutivoActual: 50,
        fechaExpedicion: '2026-01-01', fechaVencimiento: '2026-12-24',
      },
    },
    mesas: [{ numero: 1, capacidad: 2 }],
    insumos: [{ id: 'harina', nombre: 'Harina', unidad: 'kg', costoUnitario: 3500, stockActual: 10, stockMinimo: 1 }],
    productos: [{ id: 'pan', nombre: 'Pan', disponible: true, precio: 1200, receta: [{ insumoId: 'harina', nombreSnapshot: 'Harina', cantidad: 1 }] }],
    combos: [{ nombre: 'Desayuno', disponible: true, precioEspecial: 2000, items: [{ productoId: 'pan', cantidad: 1, nombreSnapshot: 'Pan' }] }],
    tarifas: { tarifaPorDefecto: 0, tiempoEstimadoPorDefectoMin: 30, habilitarTarifaAutomatica: false, zonas: [] },
    pagos: { cuentasAcreditadas: ['Nequi_3001234567'], pendientes: 0, discrepancias: 0 },
    cuentas: [{ id: 'Nequi_3001234567', activa: true, entidad: 'Nequi', alias: 'Caja', destino: '3001234567' }],
  };
}

describe('alistamiento por negocio', () => {
  it('enlaza los controles del negocio y acepta horarios nocturnos y el último folio', () => {
    const controles = evaluarAlistamiento(negocioCompleto(), hoy);
    expect(controles.map(c => c.destino)).toEqual([
      'negocio', 'horarios', 'usuarios', '/productos', '/domicilios?zonas=1', '/mesas', '/inventario', '/inventario',
      '/recetario', '/facturacion', '/transferencias', '/transferencias',
    ]);
    expect(controles.every(c => c.estado === 'listo')).toBe(true);
    expect(JSON.stringify(controles)).not.toContain('3001234567');
  });

  it('distingue lecturas fallidas de registros faltantes sin usar configuración de ejemplo', () => {
    expect(evaluarAlistamiento({}).every(c => c.estado === 'sin_datos')).toBe(true);
    const datos = { tarifas: null, negocio: null, fiscal: null, usuarios: [], mesas: [], cuentas: [], insumos: [], productos: [], combos: [] };
    expect(evaluarAlistamiento(datos).filter(c => c.estado === 'revisar').map(c => c.destino))
      .toEqual(['negocio', 'horarios', 'usuarios', '/productos']);
    expect(evaluarAlistamiento(datos).find(c => c.destino === '/mesas?nueva=1')?.estado).toBe('opcional');
    const parcial = evaluarAlistamiento({ ...negocioCompleto(), insumos: undefined }, hoy);
    expect(parcial.filter(c => c.estado === 'sin_datos').map(c => c.destino)).toEqual(['/inventario', '/inventario', '/recetario']);
  });

  it('detecta datos incompletos, miembros inactivos, umbral alcanzado, recetas rotas y cuentas inactivas', () => {
    const d = negocioCompleto();
    d.negocio!.telefono = '123';
    d.negocio!.configHorarios!.dias.viernes.cierre = '17:00';
    d.usuarios![0].activo = false;
    d.mesas![0].capacidad = 0;
    d.insumos![0].stockActual = 1;
    d.productos![0].receta![0].insumoId = 'ausente';
    d.cuentas![0].activa = false;
    d.fiscal!.resolucion!.consecutivoActual = 51;
    const controles = evaluarAlistamiento(d, hoy);
    expect(controles.filter(c => c.estado === 'revisar').map(c => c.titulo))
      .toEqual(['Contacto', 'Horarios', 'Mesas', 'Existencias', 'Recetas del catálogo', 'Numeración POS']);
    expect(controles.find(c => c.destino === '/transferencias')?.estado).toBe('opcional');
    expect(controles.find(c => c.destino === '/recetario')?.detalle).toContain('0 de 2');
    expect(controles.find(c => c.destino === 'usuarios')?.detalle).toContain('0 en caja');
  });

  it('distingue una sola receta de un catálogo cubierto y tolera registros incompletos', () => {
    const d = negocioCompleto();
    d.productos!.push({ id: 'otro', nombre: 'Otro' });
    d.combos!.push({ gruposEleccion: [{}] } as unknown as NonNullable<DatosAlistamiento['combos']>[number]);
    d.insumos!.push({ id: 'sin-datos' });
    const controles = evaluarAlistamiento(d, hoy);
    for (const titulo of ['Recetas del catálogo', 'Catálogo']) {
      const c = controles.find(c => c.titulo === titulo);
      expect(c?.estado).toBe('revisar');
      expect(c?.detalle).toContain('2 de 4');
    }
    expect(controles.find(c => c.titulo === 'Insumos y costos')?.detalle).toContain('1 de 2');
    expect(controles.find(c => c.titulo === 'Existencias')?.detalle).toContain('1 de 2');
  });

  it('admite tarifa fija, exige cobertura por zona y rechaza barrios duplicados', () => {
    const d = negocioCompleto();
    const leer = () => evaluarAlistamiento(d, hoy).find(c => c.destino === '/domicilios?zonas=1');
    expect(leer()?.estado).toBe('listo');
    d.tarifas!.habilitarTarifaAutomatica = true;
    expect(leer()?.estado).toBe('revisar');
    const zona = { id: '1', nombre: 'Centro', barrios: ['El Río'], activa: true, tarifaEnvio: 0, pedidoMinimo: 0, tiempoEstimadoMin: 20 };
    d.tarifas!.zonas = [zona];
    expect(leer()?.estado).toBe('listo');
    d.tarifas!.zonas.push({ ...zona, id: '2', nombre: 'Sur', barrios: [' el rio '] });
    expect(leer()?.estado).toBe('revisar');
  });

  it('no convierte una cuenta registrada en cobros acreditados sin evidencia', () => {
    const d = negocioCompleto();
    const estado = () => evaluarAlistamiento(d, hoy).find(c => c.titulo === 'Acreditaciones de hoy')?.estado;
    d.pagos!.cuentasAcreditadas = [];
    expect(estado()).toBe('opcional');
    d.pagos!.discrepancias = 1;
    expect(estado()).toBe('revisar');
    d.pagos = undefined;
    expect(estado()).toBe('sin_datos');
  });

  it('aplica el cambio de día en Colombia y descarta el NIT precargado de versiones anteriores', () => {
    const d = negocioCompleto();
    const fiscal = (ahora: Date) => evaluarAlistamiento(d, ahora).find(c => c.destino === '/facturacion');
    expect(fiscal(new Date('2026-12-25T05:00:00.000Z'))?.estado).toBe('revisar');
    d.fiscal!.nit = '901.845.123';
    expect(fiscal(hoy)?.estado).toBe('revisar');
  });
});

describe('edición de una sede incompleta', () => {
  it('guarda solo el contacto sin copiar el correo de propietario ni activar reportes', () => {
    const original = { propietarioEmail: 'dueno@example.org' };
    const form = formularioNegocio(original);
    expect(form.recibirResumenDiarioEmail).toBeUndefined();
    expect(form.emailNotificacionesResumen).toBe('');
    expect(cambiosNegocio(original, { ...form, ciudad: '  Bogotá ' })).toEqual({ ciudad: 'Bogotá' });
    expect(cambiosNegocio(original, { ...form, recibirResumenDiarioEmail: false })).toEqual({ recibirResumenDiarioEmail: false });
    expect(() => cambiosNegocio(original, { ...form, recibirResumenDiarioEmail: true })).toThrow('correo');
  });

  it('exige un destinatario al activar y conserva la dirección si se desactiva', () => {
    const destino = 'reportes@example.org';
    const activacion = { ...formularioNegocio({}), recibirResumenDiarioEmail: true, emailNotificacionesResumen: destino };
    expect(cambiosNegocio({}, activacion)).toEqual({ recibirResumenDiarioEmail: true, emailNotificacionesResumen: destino });
    expect(cambiosNegocio(activacion, { ...activacion, recibirResumenDiarioEmail: false, emailNotificacionesResumen: '' }))
      .toEqual({ recibirResumenDiarioEmail: false });
  });

  it('no rellena los días sin horario ni las horas inválidas', () => {
    const guardado = crearConfigHorariosDefault();
    Reflect.deleteProperty(guardado.dias, 'martes');
    guardado.dias.lunes.apertura = '25:00';
    const editado = formularioHorarios(guardado);
    expect(editado.dias.lunes.apertura).toBe('');
    expect(editado.dias.martes).toEqual({ activo: false, apertura: '', cierre: '' });
    expect(evaluarAlistamiento({ negocio: { configHorarios: guardado } })[1].estado).toBe('revisar');
  });
});
