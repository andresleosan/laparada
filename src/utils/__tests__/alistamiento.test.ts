import { describe, expect, it } from 'vitest';
import { evaluarAlistamiento, type DatosAlistamiento } from '../alistamiento';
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
      habilitado: true, razonSocial: 'Local', nit: '900101010', dv: '4', direccionFiscal: 'Calle 10',
      municipio: 'Bogotá', regimenFiscal: 'no_responsable', responsabilidad: 'No responsable',
      tarifaDefault: { tipo: 'ninguno', porcentaje: 0, nombre: 'Ninguno' },
      resolucion: {
        numeroResolucion: '1001234', prefijo: 'POS', rangoInicial: 1, rangoFinal: 50, consecutivoActual: 50,
        fechaExpedicion: '2026-01-01', fechaVencimiento: '2026-12-24',
      },
    },
    mesas: [{ numero: 1, capacidad: 2 }],
    insumos: [{ id: 'harina', stockActual: 10, stockMinimo: 1 }],
    productos: [{ id: 'pan', receta: [{ insumoId: 'harina', nombreSnapshot: 'Harina', cantidad: 1 }] }],
    combos: [{ items: [{ productoId: 'pan', cantidad: 1, nombreSnapshot: 'Pan' }] }],
    cuentas: [{ activa: true, entidad: 'Nequi', alias: 'Caja', destino: '3001234567' }],
  };
}

describe('alistamiento por negocio', () => {
  it('enlaza ocho comprobaciones verificadas y acepta horarios nocturnos y el último folio', () => {
    const controles = evaluarAlistamiento(negocioCompleto(), hoy);
    expect(controles.map(c => c.destino)).toEqual([
      'negocio', 'horarios', 'usuarios', '/facturacion', '/mesas', '/inventario', '/productos', '/transferencias',
    ]);
    expect(controles.every(c => c.estado === 'listo')).toBe(true);
    expect(JSON.stringify(controles)).not.toContain('3001234567');
  });

  it('distingue lecturas fallidas de registros faltantes sin usar configuración de ejemplo', () => {
    expect(evaluarAlistamiento({}).every(c => c.estado === 'sin_datos')).toBe(true);
    const datos = { negocio: null, fiscal: null, usuarios: [], mesas: [], cuentas: [], insumos: [], productos: [], combos: [] };
    expect(evaluarAlistamiento(datos).every(c => c.estado === 'revisar')).toBe(true);
    const parcial = evaluarAlistamiento({ ...negocioCompleto(), insumos: undefined }, hoy);
    expect(parcial.filter(c => c.estado === 'sin_datos').map(c => c.destino)).toEqual(['/inventario', '/productos']);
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
    expect(controles.every(c => c.estado === 'revisar')).toBe(true);
    expect(controles.find(c => c.destino === '/productos')?.detalle).toContain('0 de 2');
    expect(controles.find(c => c.destino === 'usuarios')?.detalle).toContain('0 en caja');
  });

  it('aplica el cambio de día en Colombia y descarta el NIT precargado de versiones anteriores', () => {
    const d = negocioCompleto();
    const fiscal = (ahora: Date) => evaluarAlistamiento(d, ahora).find(c => c.destino === '/facturacion');
    expect(fiscal(new Date('2026-12-25T05:00:00.000Z'))?.estado).toBe('revisar');
    d.fiscal!.nit = '901.845.123';
    expect(fiscal(hoy)?.estado).toBe('revisar');
  });
});
