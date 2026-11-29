import { Timestamp } from 'firebase/firestore';
import { describe, expect, it } from 'vitest';
import type { CategoriaProducto, Combo, Producto, Promocion } from '@/types';
import {
  calcularPrecioPromocionalItemTv,
  construirDiapositivasMenuTv,
  construirUrlTableroTv,
  crearConfiguracionTableroTvDefault,
  esUrlQrSegura,
  filtrarPromocionesActivasTv,
  generarMensajeWhatsAppEnlaceTv,
  obtenerCapacidadPorDiapositivaTv,
  resolverUrlQrAutopedido,
  sanitizarConfiguracionTableroTv,
} from '../tableroTvUtils';

const TS_NOW = Timestamp.fromDate(new Date('2026-11-29T18:00:00-05:00'));

function makeProducto(overrides: Partial<Producto> = {}): Producto {
  return {
    id: 'prod-1',
    nombre: 'Tequeño Clásico',
    descripcion: 'Crujiente por fuera y queso fundido.',
    categoria: 'Tequeños',
    precio: 12000,
    disponible: true,
    negocioId: 'laparada',
    creadoEn: TS_NOW,
    actualizadoEn: TS_NOW,
    ...overrides,
  };
}

function makeCombo(overrides: Partial<Combo> = {}): Combo {
  return {
    id: 'combo-1',
    nombre: 'Combo Parrillero',
    descripcion: 'Hamburguesa + papas + gaseosa',
    categoria: 'Combos',
    items: [{ productoId: 'prod-1', cantidad: 1, nombreSnapshot: 'Tequeño Clásico' }],
    precioEspecial: 28000,
    disponible: true,
    negocioId: 'laparada',
    creadoEn: TS_NOW,
    actualizadoEn: TS_NOW,
    ...overrides,
  };
}

function makeCategoria(overrides: Partial<CategoriaProducto> = {}): CategoriaProducto {
  return {
    id: 'cat-1',
    nombre: 'Tequeños',
    icono: '🥟',
    orden: 1,
    activo: true,
    negocioId: 'laparada',
    ...overrides,
  };
}

function makePromocion(overrides: Partial<Promocion> = {}): Promocion {
  return {
    id: 'promo-1',
    negocioId: 'laparada',
    nombre: 'Happy Hour Nocturno',
    tipo: 'happy_hour',
    canales: ['todos'],
    activo: true,
    diasSemana: [0, 1, 2, 3, 4, 5, 6],
    horaInicio: '17:00',
    horaFin: '21:00',
    tipoDescuento: 'porcentaje',
    valorDescuento: 20,
    creadoEn: '2026-11-01T12:00:00.000Z',
    ...overrides,
  };
}

describe('tableroTvUtils', () => {
  it('sanitiza configuración acotando intervalos, bloqueando URLs inseguras y eliminando undefined', () => {
    expect(esUrlQrSegura('https://laparada.pages.dev/tienda/mi-local')).toBe(true);
    expect(esUrlQrSegura('/tienda/mi-local')).toBe(true);
    expect(esUrlQrSegura('javascript:alert(1)')).toBe(false);
    expect(esUrlQrSegura('//evil.com')).toBe(false);

    const sanitizada = sanitizarConfiguracionTableroTv('negocio-x', {
      intervaloRotacionSeg: 999,
      orientacion: 'vertical_9_16',
      qrUrlPersonalizada: 'javascript:alert(1)',
      qrTitulo: '  Escanea y ordena  ',
      categoriasIncluidas: ['Tequeños', 'Tequeños', '  ', 'Bebidas'],
    });

    expect(sanitizada.negocioId).toBe('negocio-x');
    expect(sanitizada.intervaloRotacionSeg).toBe(120);
    expect(sanitizada.orientacion).toBe('vertical_9_16');
    expect('qrUrlPersonalizada' in sanitizada).toBe(false);
    expect(sanitizada.qrTitulo).toBe('Escanea y ordena');
    expect(sanitizada.categoriasIncluidas).toEqual(['Tequeños', 'Bebidas']);
    expect(Object.values(sanitizada).some((v) => v === undefined)).toBe(false);
  });

  it('construye URL pública /tv/:slug y resuelve destinos QR (tienda, whatsapp offline y personalizado)', () => {
    expect(construirUrlTableroTv('https://laparada.pages.dev/', 'mi-local', 'horizontal_16_9')).toBe(
      'https://laparada.pages.dev/tv/mi-local'
    );
    expect(construirUrlTableroTv('https://laparada.pages.dev', 'mi-local', 'vertical_9_16')).toBe(
      'https://laparada.pages.dev/tv/mi-local?orientacion=vertical'
    );

    const baseCfg = crearConfiguracionTableroTvDefault('mi-local');
    const urlTienda = resolverUrlQrAutopedido(
      'https://laparada.pages.dev',
      { id: 'neg-1', slug: 'asados-norte', telefono: '3101234567', nombre: 'Asados Norte' },
      { ...baseCfg, destinoQr: 'tienda' }
    );
    expect(urlTienda).toBe('https://laparada.pages.dev/tienda/asados-norte');

    const urlWa = resolverUrlQrAutopedido(
      'https://laparada.pages.dev',
      { id: 'neg-1', slug: 'asados-norte', telefono: '3101234567', nombre: 'Asados Norte' },
      { ...baseCfg, destinoQr: 'whatsapp' }
    );
    expect(urlWa).toContain('https://wa.me/573101234567?text=');
    expect(decodeURIComponent(urlWa)).toContain('efectivo o transferencia');

    const urlCustom = resolverUrlQrAutopedido(
      'https://laparada.pages.dev',
      { id: 'laparada', slug: 'la-parada', telefono: '3001234567', nombre: 'La Parada' },
      { ...baseCfg, destinoQr: 'personalizado', qrUrlPersonalizada: '/mesa/laparada/1' }
    );
    expect(urlCustom).toBe('https://laparada.pages.dev/mesa/laparada/1');
  });

  it('filtra promociones Happy Hour vigentes y calcula descuentos sin mutar precios negativos', () => {
    const ahoraEnHorario = new Date(2026, 10, 29, 19, 0, 0); // 7:00 PM
    const promoVigente = makePromocion({ id: 'p-hh', valorDescuento: 25, categoriaIds: ['cat-1'] });
    const promoVencida = makePromocion({ id: 'p-old', horaInicio: '08:00', horaFin: '10:00' });
    const promo2x1 = makePromocion({
      id: 'p-2x1',
      nombre: '2x1 Bebidas',
      tipo: 'dos_por_uno',
      tipoDescuento: 'dos_por_uno',
      valorDescuento: 100,
      categoriaIds: ['cat-2'],
    });

    const activas = filtrarPromocionesActivasTv([promoVigente, promoVencida, promo2x1], ahoraEnHorario);
    expect(activas.map((a) => a.id)).toEqual(['p-hh', 'p-2x1']);
    expect(activas[0]?.etiquetaBeneficio).toBe('25% OFF');
    expect(activas[1]?.etiquetaBeneficio).toBe('2x1');

    const lookup = new Map<string, string>([
      ['tequenos', 'cat-1'],
      ['bebidas', 'cat-2'],
    ]);

    const resDesc = calcularPrecioPromocionalItemTv(12000, 'prod-1', 'Tequeños', activas, lookup);
    expect(resDesc).toEqual({
      precioFinal: 9000,
      tieneDescuentoPromo: true,
      etiquetaPromo: '25% OFF',
    });

    const res2x1 = calcularPrecioPromocionalItemTv(5000, 'prod-b', 'Bebidas', activas, lookup);
    expect(res2x1).toEqual({
      precioFinal: 5000,
      tieneDescuentoPromo: false,
      etiquetaPromo: '2x1 · 2x1 Bebidas',
    });
  });

  it('construye diapositivas sincronizando Control 86 (ocultar vs mostrar_agotado), Especiales del Día y paginación 16:9 / 9:16', () => {
    const ahora = new Date('2026-11-29T19:00:00-05:00');
    const categorias = [
      makeCategoria({ id: 'cat-1', nombre: 'Tequeños', orden: 1 }),
      makeCategoria({ id: 'cat-2', nombre: 'Hamburguesas', orden: 2 }),
    ];

    const productos: Producto[] = [
      makeProducto({
        id: 'p1',
        nombre: 'Tequeño Especial',
        categoria: 'Tequeños',
        especialDelDia: {
          activo: true,
          etiqueta: 'Sugerencia del Chef',
          diasSemana: [],
          soloEnHorarioProgramado: false,
        },
      }),
      makeProducto({
        id: 'p2',
        nombre: 'Tequeño Agotado',
        categoria: 'Tequeños',
        control86: {
          agotado86: true,
          motivo86: 'produccion_agotada',
          contadorActivo: false,
          porcionesDisponibles: null,
          umbralAlertaPorciones: 5,
          auto86AlLlegarACero: true,
        },
      }),
      makeProducto({
        id: 'p3',
        nombre: 'Burger Oculta',
        categoria: 'Hamburguesas',
        disponible: false,
      }),
      makeProducto({
        id: 'p4',
        nombre: 'Burger Doble',
        categoria: 'Hamburguesas',
        precio: 24000,
      }),
    ];

    const combos = [makeCombo({ id: 'c1', nombre: 'Combo Familiar' })];
    const promos = [makePromocion({ categoriaIds: ['cat-2'], valorDescuento: 10 })];

    const cfgMostrarAgotado = crearConfiguracionTableroTvDefault('laparada');
    const resMostrar = construirDiapositivasMenuTv({
      productos,
      combos,
      categorias,
      promociones: promos,
      config: cfgMostrarAgotado,
      ahora,
    });

    expect(resMostrar.resumen.totalOcultosPor86).toBe(0);
    expect(resMostrar.resumen.totalAgotados86Visibles).toBe(1);
    expect(resMostrar.resumen.totalEspecialesVigentes).toBe(1);
    expect(resMostrar.diapositivas.map((d) => d.tipo)).toEqual([
      'especiales',
      'categoria',
      'categoria',
      'combos',
    ]);
    // En categoría Tequeños el disponible debe ir primero y el 86 al final
    const slideTeq = resMostrar.diapositivas[1];
    expect(slideTeq?.items.map((i) => i.id)).toEqual(['p1', 'p2']);

    // Modo ocultar quita el producto en 86
    const resOcultar = construirDiapositivasMenuTv({
      productos,
      combos,
      categorias,
      promociones: promos,
      config: { ...cfgMostrarAgotado, modoControl86: 'ocultar' },
      ahora,
    });
    expect(resOcultar.resumen.totalOcultosPor86).toBe(1);
    expect(resOcultar.resumen.totalAgotados86Visibles).toBe(0);
    expect(resOcultar.diapositivas[1]?.items.map((i) => i.id)).toEqual(['p1']);
  });

  it('pagina correctamente según orientación 9:16 y densidad grande y genera texto WhatsApp', () => {
    expect(obtenerCapacidadPorDiapositivaTv('horizontal_16_9', 'compacto')).toBe(8);
    expect(obtenerCapacidadPorDiapositivaTv('vertical_9_16', 'grande')).toBe(3);

    const productos = Array.from({ length: 7 }, (_, i) =>
      makeProducto({ id: `p-${i}`, nombre: `Plato ${i + 1}`, categoria: 'Tequeños' })
    );

    const cfgVertical = sanitizarConfiguracionTableroTv('laparada', {
      orientacion: 'vertical_9_16',
      densidad: 'grande',
      mostrarCombos: false,
      mostrarEspecialesDelDia: false,
    });

    const { diapositivas } = construirDiapositivasMenuTv({
      productos,
      combos: [],
      categorias: [makeCategoria()],
      promociones: [],
      config: cfgVertical,
    });

    expect(diapositivas).toHaveLength(3);
    expect(diapositivas[0]?.totalPaginasGrupo).toBe(3);
    expect(diapositivas[0]?.items).toHaveLength(3);
    expect(diapositivas[2]?.items).toHaveLength(1);

    const msg = generarMensajeWhatsAppEnlaceTv(
      'La Parada',
      'https://laparada.pages.dev/tv/la-parada?orientacion=vertical',
      'vertical_9_16'
    );
    expect(msg).toContain('Vertical 9:16');
    expect(msg).toContain('https://laparada.pages.dev/tv/la-parada?orientacion=vertical');
  });
});
