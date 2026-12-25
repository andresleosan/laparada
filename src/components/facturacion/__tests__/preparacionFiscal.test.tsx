import { renderToStaticMarkup } from 'react-dom/server';
import { Timestamp } from 'firebase/firestore';
import { describe, expect, it, vi } from 'vitest';
import type { ConfiguracionFiscal, Venta } from '@/types';
import { getConfiguracionFiscalDefault } from '@/utils/facturacionUtils';
import { erroresEmision, erroresResolucion } from '../preparacionFiscal';
import { ConfiguracionFiscalCard } from '../ConfiguracionFiscalCard';
import { PatronTermico, PruebaImpresionTermica } from '../PruebaImpresionTermica';

const sede = 'sede-prueba';
const hoy = '2026-12-24';
const ahora = new Date('2026-12-25T04:59:59.999Z');
const resolucion = {
  prefijo: 'QA', numeroResolucion: '4321', fechaExpedicion: hoy, fechaVencimiento: hoy,
  rangoInicial: 10, rangoFinal: 10, consecutivoActual: 10,
};
const emisor: ConfiguracionFiscal = {
  ...getConfiguracionFiscalDefault(sede), habilitado: true,
  razonSocial: 'Prueba', nit: '12.345', dv: '0', direccionFiscal: 'Prueba', municipio: 'Prueba',
  responsabilidad: 'Prueba', resolucion,
};
const venta: Venta = {
  negocioId: sede, id: 'venta-prueba', fecha: Timestamp.fromDate(ahora), items: [],
  origen: 'pos', total: 1000, metodoPago: 'efectivo', tipoEntrega: 'mostrador',
};

describe('Prueba de impresión sin datos del comercio', () => {
  it.each([58, 80] as const)('incluye marcadores y regla para el rollo de %i mm', ancho => {
    const html = renderToStaticMarkup(<PatronTermico ancho={ancho} />);
    expect(html).toContain('PRUEBA DE IMPRESIÓN');
    expect(html).toContain('SIN VALOR FISCAL');
    expect(html).toContain('FIN DE PRUEBA');
    expect(html).toContain('SIN VALOR COMERCIAL');
    expect(html).toContain('width:' + ancho + 'mm');
    expect(html).toContain('width:40mm');
    expect(html).toContain('data-regla-mm="40"');
    expect(html).toContain('Área de ' + (ancho - 10) + ' mm');
    expect(html).not.toMatch(/NIT|DIAN|folio|venta|POS-|\$/i);
  });

  it('permite elegir ancho sin formularios, enlaces ni controles de venta', () => {
    const html = renderToStaticMarkup(<PruebaImpresionTermica />);
    expect(html).toContain('58 mm');
    expect(html).toContain('80 mm');
    expect(html).toContain('Imprimir prueba');
    expect(html).toContain('100 %');
    expect(html).not.toMatch(/<form|<a |type="submit"/);
  });
});

describe('Comprobaciones previas a la emisión POS', () => {
  it('admite los límites exactos del rango y de la fecha en Colombia sin pedir departamento', () => {
    expect(erroresEmision(emisor, sede, venta, ahora)).toEqual([]);
    const medianoche = new Date('2026-12-25T05:00:00Z');
    expect(erroresEmision(emisor, sede, venta, medianoche).join()).toMatch(/venció/);
  });

  it.each([
    { numeroResolucion: '18764089123456' }, { numeroResolucion: 'n' }, { numeroResolucion: '1'.repeat(31) },
    { prefijo: undefined }, { prefijo: 'F/2' }, { prefijo: 'a'.repeat(16) }, { fechaExpedicion: '2026-02-29' },
    { fechaVencimiento: '2026-12-23' }, { fechaVencimiento: '2026-12-32' },
    { fechaExpedicion: '2026-12-25', fechaVencimiento: '2026-12-31' },
    { rangoInicial: 0 }, { rangoFinal: 10.5 }, { consecutivoActual: 11 }, { consecutivoActual: 9 },
    { rangoFinal: Number.MAX_SAFE_INTEGER, consecutivoActual: Number.MAX_SAFE_INTEGER },
  ])('impide reservar con una resolución inválida %j', cambios => {
    expect(erroresResolucion({ ...resolucion, ...cambios }, hoy)).not.toEqual([]);
  });

  it.each([
    { habilitado: false }, { negocioId: 'otra-sede' }, { nit: '901.845.123' }, { nit: '1234' },
    { dv: 'x' }, { razonSocial: '  ' }, { responsabilidad: '' }, { municipio: '' }, { direccionFiscal: '' },
    { tarifaDefault: { ...emisor.tarifaDefault, porcentaje: 8 } },
    { tarifaDefault: { nombre: 'INC', tipo: 'inc' as const, porcentaje: -1 } },
    { tarifaDefault: { nombre: 'IVA', tipo: 'iva' as const, porcentaje: 101 } },
    { tarifaDefault: { nombre: 'IVA', tipo: 'iva' as const, porcentaje: 19 }, preciosIncluyenImpuesto: false },
  ])('rechaza una configuración incompatible %j', cambios => {
    expect(erroresEmision({ ...emisor, ...cambios }, sede, venta, ahora)).not.toEqual([]);
  });

  it('bloquea fechas fuera de vigencia, anulaciones y totales o propinas inválidas', () => {
    const casos: Partial<Venta>[] = [
      { fecha: Timestamp.fromDate(new Date('2026-12-24T04:59:59Z')) },
      { fecha: Timestamp.fromDate(new Date('2026-12-25T05:00:00Z')) },
      { id: 'id/invalido' }, { estado: 'anulada' }, { total: -1 }, { propina: 1001 }, { negocioId: 'otra-sede' },
    ];
    for (const cambio of casos) {
      expect(erroresEmision(emisor, sede, { ...venta, ...cambio }, ahora)).not.toEqual([]);
    }
  });

  it('no acepta la configuración parcial de una sede sin asumir valores del formulario', () => {
    const errores = erroresEmision({ negocioId: sede }, sede, undefined, ahora).join();
    expect(errores).toContain('desactivada');
    expect(errores).toContain('resolución');
    expect(errores).toContain('impuesto');
  });

  it('explica los datos incompletos y no permite guardar la activación con el emisor vacío', () => {
    const configuracion = { ...getConfiguracionFiscalDefault(sede), habilitado: true };
    const html = renderToStaticMarkup(
      <ConfiguracionFiscalCard negocioId={sede} configuracion={configuracion} onGuardar={vi.fn()} />
    );
    expect(html).toContain('Antes de activar la numeración');
    expect(html).toContain('documento real del emisor');
    expect(html).toContain('dígito de verificación');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled/);
  });
});
