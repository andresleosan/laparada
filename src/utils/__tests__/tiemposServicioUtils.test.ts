import { describe, expect, it } from 'vitest';
import type { Timestamp } from 'firebase/firestore';
import type { Combo, Domicilio, Producto, Venta } from '@/types';
import {
  calcularAnaliticaTiemposServicio,
  calcularPercentil,
  calcularResumenTurnoKds,
  construirUrlWhatsAppTiemposServicio,
  formatearMinutosLegibles,
  generarCsvAnaliticaTiemposServicio,
  generarResumenTiemposServicioWhatsApp,
  medirTiemposComanda,
  sanitizarCeldaCsv,
} from '@/utils/tiemposServicioUtils';
import { construirCatalogoCocinaLookup } from '@/utils/estacionesCocinaUtils';

function ts(date: Date): Timestamp {
  return {
    seconds: Math.floor(date.getTime() / 1000),
    nanoseconds: 0,
    toDate: () => date,
    toMillis: () => date.getTime(),
  } as unknown as Timestamp;
}

function crearProductoBase(overrides: Partial<Producto>): Producto {
  const ahora = new Date(2026, 4, 15, 18, 0, 0);
  return {
    id: 'prod-1',
    nombre: 'Hamburguesa La Parada',
    descripcion: 'Clásica',
    categoria: 'Hamburguesas',
    precio: 22000,
    disponible: true,
    estacionCocina: 'plancha',
    tiempoPreparacionMin: 12,
    negocioId: 'laparada',
    creadoEn: ts(ahora),
    actualizadoEn: ts(ahora),
    ...overrides,
  };
}

function crearDomicilioBase(overrides: Partial<Domicilio>): Domicilio {
  const creado = new Date(2026, 4, 15, 19, 0, 0); // Viernes 19:00
  return {
    id: 'dom-1',
    clienteNombre: 'Carlos Pérez',
    clienteTelefono: '3001112233',
    direccion: 'Calle 10 # 5-15',
    barrio: 'Caobos',
    items: [
      {
        tipo: 'producto',
        referenciaId: 'prod-1',
        nombre: 'Hamburguesa La Parada',
        cantidad: 2,
        precioUnitario: 22000,
        subtotal: 44000,
        estacionCocina: 'plancha',
        tiempoPreparacionMin: 12,
      },
    ],
    total: 44000,
    metodoPago: 'efectivo',
    origen: 'whatsapp',
    estado: 'entregado',
    creadoEn: ts(creado),
    actualizadoEn: ts(new Date(creado.getTime() + 25 * 60000)),
    negocioId: 'laparada',
    ...overrides,
  };
}

function crearVentaBase(overrides: Partial<Venta>): Venta {
  const fecha = new Date(2026, 4, 15, 19, 15, 0);
  return {
    id: 'venta-1',
    items: [
      {
        tipo: 'producto',
        referenciaId: 'prod-1',
        nombre: 'Hamburguesa La Parada',
        cantidad: 1,
        precioUnitario: 22000,
        subtotal: 22000,
      },
    ],
    total: 22000,
    metodoPago: 'efectivo',
    origen: 'pos',
    fecha: ts(fecha),
    negocioId: 'laparada',
    ...overrides,
  };
}

describe('tiemposServicioUtils', () => {
  it('mide exactamente cola, cocina, despacho y ciclo total cuando existen marcas KDS', () => {
    const inicio = new Date(2026, 4, 15, 20, 0, 0);
    const enPrep = new Date(inicio.getTime() + 2 * 60000);
    const listo = new Date(enPrep.getTime() + 10 * 60000);
    const entregado = new Date(listo.getTime() + 14 * 60000);

    const dom = crearDomicilioBase({
      creadoEn: ts(inicio),
      enPreparacionEn: ts(enPrep),
      listoCocinaEn: ts(listo),
      entregadoEn: ts(entregado),
      actualizadoEn: ts(entregado),
      tiempoObjetivoMin: 12,
      tiempoEstimadoMin: 30,
    });

    const medido = medirTiemposComanda(dom);
    expect(medido.tieneMarcasKdsExactas).toBe(true);
    expect(medido.tiempoEsperaColaMin).toBe(2);
    expect(medido.tiempoCocinaMin).toBe(10);
    expect(medido.tiempoDespachoMin).toBe(14);
    expect(medido.tiempoCicloTotalMin).toBe(26);
    expect(medido.cumpleSlaCocina).toBe(true);
    expect(medido.cumpleSlaEntrega).toBe(true);
    expect(medido.estacionPrincipal).toBe('plancha');
  });

  it('usa fallback histórico seguro y descarta duraciones anómalas mayores a 8 horas', () => {
    const inicio = new Date(2026, 4, 15, 18, 0, 0);
    const historica = crearDomicilioBase({
      id: 'dom-hist',
      creadoEn: ts(inicio),
      entregadoEn: ts(new Date(inicio.getTime() + 15 * 60000)),
      actualizadoEn: ts(new Date(inicio.getTime() + 15 * 60000)),
      tiempoObjetivoMin: 12,
    });

    const medidoHist = medirTiemposComanda(historica);
    expect(medidoHist.tieneMarcasKdsExactas).toBe(false);
    expect(medidoHist.tiempoCocinaMin).toBe(15);
    expect(medidoHist.cumpleSlaCocina).toBe(false);

    const anomala = crearDomicilioBase({
      id: 'dom-anom',
      creadoEn: ts(inicio),
      listoCocinaEn: ts(new Date(inicio.getTime() + 600 * 60000)), // 10 horas
    });

    const medidoAnom = medirTiemposComanda(anomala);
    expect(medidoAnom.tiempoCocinaMin).toBeNull();
    expect(medidoAnom.cumpleSlaCocina).toBeNull();
  });

  it('calcula mapa de calor Día × Hora, estaciones, cuellos de botella y refuerzos', () => {
    const productos: Producto[] = [
      crearProductoBase({
        id: 'p-plancha',
        nombre: 'Hamburguesa Doble',
        estacionCocina: 'plancha',
        tiempoPreparacionMin: 10,
      }),
      crearProductoBase({
        id: 'p-fritura',
        nombre: 'Tequeños x6',
        categoria: 'Fritos',
        estacionCocina: 'fritura',
        tiempoPreparacionMin: 6,
      }),
    ];
    const combos: Combo[] = [];

    // Viernes 15 de mayo 2026: 20:00 pico fuerte en plancha
    const baseViernes20 = new Date(2026, 4, 15, 20, 5, 0);
    const domicilios: Domicilio[] = [
      crearDomicilioBase({
        id: 'd-1',
        creadoEn: ts(baseViernes20),
        enPreparacionEn: ts(new Date(baseViernes20.getTime() + 7 * 60000)),
        listoCocinaEn: ts(new Date(baseViernes20.getTime() + 24 * 60000)), // 17m cocina (> 10m obj)
        entregadoEn: ts(new Date(baseViernes20.getTime() + 48 * 60000)), // 24m despacho
        items: [
          {
            tipo: 'producto',
            referenciaId: 'p-plancha',
            nombre: 'Hamburguesa Doble',
            cantidad: 2,
            precioUnitario: 25000,
            subtotal: 50000,
            estacionCocina: 'plancha',
            tiempoPreparacionMin: 10,
          },
        ],
        total: 50000,
        ventaId: 'v-1',
      }),
      crearDomicilioBase({
        id: 'd-2',
        creadoEn: ts(new Date(baseViernes20.getTime() + 10 * 60000)),
        enPreparacionEn: ts(new Date(baseViernes20.getTime() + 16 * 60000)),
        listoCocinaEn: ts(new Date(baseViernes20.getTime() + 34 * 60000)), // 18m cocina (> 10m obj)
        entregadoEn: ts(new Date(baseViernes20.getTime() + 56 * 60000)), // 22m despacho
        items: [
          {
            tipo: 'producto',
            referenciaId: 'p-plancha',
            nombre: 'Hamburguesa Doble',
            cantidad: 1,
            precioUnitario: 25000,
            subtotal: 25000,
            estacionCocina: 'plancha',
            tiempoPreparacionMin: 10,
          },
        ],
        total: 25000,
        ventaId: 'v-2',
      }),
      crearDomicilioBase({
        id: 'd-3',
        creadoEn: ts(new Date(2026, 4, 15, 19, 15, 0)),
        enPreparacionEn: ts(new Date(2026, 4, 15, 19, 19, 0)),
        listoCocinaEn: ts(new Date(2026, 4, 15, 19, 24, 0)), // 5m cocina (<= 6m obj)
        entregadoEn: ts(new Date(2026, 4, 15, 19, 30, 0)),
        items: [
          {
            tipo: 'producto',
            referenciaId: 'p-fritura',
            nombre: 'Tequeños x6',
            cantidad: 3,
            precioUnitario: 12000,
            subtotal: 36000,
            estacionCocina: 'fritura',
            tiempoPreparacionMin: 6,
          },
        ],
        total: 36000,
        ventaId: 'v-3',
      }),
    ];

    const ventas: Venta[] = [
      crearVentaBase({ id: 'v-1', fecha: ts(baseViernes20), total: 50000 }),
      crearVentaBase({
        id: 'v-2',
        fecha: ts(new Date(baseViernes20.getTime() + 10 * 60000)),
        total: 25000,
      }),
      crearVentaBase({
        id: 'v-2b',
        fecha: ts(new Date(baseViernes20.getTime() + 20 * 60000)),
        total: 30000,
      }),
      crearVentaBase({
        id: 'v-3',
        fecha: ts(new Date(2026, 4, 15, 19, 15, 0)),
        total: 36000,
      }),
      crearVentaBase({
        id: 'v-anulada',
        fecha: ts(new Date(2026, 4, 14, 12, 0, 0)),
        total: 99000,
        estado: 'anulada',
      }),
    ];

    const analitica = calcularAnaliticaTiemposServicio({
      domicilios,
      ventas,
      productos,
      combos,
      etiquetaPeriodo: 'Últimos 30 días',
    });

    expect(analitica.totalVentasAnalizadas).toBe(4);
    expect(analitica.totalComandasAnalizadas).toBe(3);
    expect(analitica.comandasConMarcasExactas).toBe(3);
    expect(analitica.mapaCalor).toHaveLength(7 * 24);
    expect(analitica.horaPicoPrincipal?.diaLabel).toBe('Viernes');
    expect(analitica.horaPicoPrincipal?.hora).toBe(20);
    expect(analitica.horaPicoPrincipal?.ordenes).toBe(3);
    expect(analitica.horaPicoPrincipal?.ingresosCOP).toBe(105000);
    expect(analitica.diaMasFuerte?.diaLabel).toBe('Viernes');

    const plancha = analitica.rendimientoEstaciones.find((e) => e.estacion === 'plancha');
    expect(plancha?.estado).toBe('cuello_botella');
    expect(plancha?.tasaCumplimientoSlaPct).toBe(0);

    const fritura = analitica.rendimientoEstaciones.find((e) => e.estacion === 'fritura');
    expect(fritura?.estado).toBe('optimo');
    expect(fritura?.tasaCumplimientoSlaPct).toBe(100);

    expect(analitica.cuellosBotella.some((c) => c.estacion === 'plancha')).toBe(true);
    expect(analitica.cuellosBotella.some((c) => c.tipo === 'cola')).toBe(true);
    expect(analitica.cuellosBotella.some((c) => c.tipo === 'despacho')).toBe(true);
    expect(analitica.recomendacionesRefuerzo.length).toBeGreaterThanOrEqual(1);
    expect(analitica.recomendacionesRefuerzo[0].diaLabel).toBe('Viernes');
  });

  it('calcula resumen en vivo del turno KDS y detecta activas excedidas', () => {
    const ahora = new Date(2026, 4, 15, 20, 30, 0).getTime();
    const catalogo = construirCatalogoCocinaLookup([
      crearProductoBase({ id: 'p-1', estacionCocina: 'plancha', tiempoPreparacionMin: 10 }),
    ]);

    const activos: Domicilio[] = [
      crearDomicilioBase({
        id: 'act-1',
        estado: 'en_preparacion',
        creadoEn: ts(new Date(ahora - 15 * 60000)),
        tiempoObjetivoMin: 10,
      }),
    ];

    const entregadosHoy: Domicilio[] = [
      crearDomicilioBase({
        id: 'ent-1',
        estado: 'entregado',
        creadoEn: ts(new Date(ahora - 40 * 60000)),
        enPreparacionEn: ts(new Date(ahora - 39 * 60000)),
        listoCocinaEn: ts(new Date(ahora - 31 * 60000)),
        tiempoObjetivoMin: 10,
      }),
    ];

    const resumen = calcularResumenTurnoKds({
      activos,
      entregadosHoy,
      catalogoLookup: catalogo,
      ahoraMs: ahora,
    });

    expect(resumen.comandasCompletadasHoy).toBe(1);
    expect(resumen.comandasActivas).toBe(1);
    expect(resumen.activasSobreObjetivo).toBe(1);
    expect(resumen.tiempoPromedioCocinaMin).toBe(8);
    expect(resumen.tasaSlaCocinaPct).toBe(100);
    expect(resumen.estadoSla).toBe('optimo');
  });

  it('sanitiza CSV contra inyección de fórmulas conservando negativos y genera WhatsApp', () => {
    expect(sanitizarCeldaCsv('=CMD()')).toBe('"\'=CMD()"');
    expect(sanitizarCeldaCsv('-15.4')).toBe('"-15.4"');
    expect(formatearMinutosLegibles(null)).toBe('--');
    expect(formatearMinutosLegibles(0.4)).toBe('< 1m');
    expect(formatearMinutosLegibles(75)).toBe('1h 15m');
    expect(calcularPercentil([5, 10, 15, 20, 30], 0.9)).toBe(30);

    const analitica = calcularAnaliticaTiemposServicio({
      domicilios: [],
      ventas: [crearVentaBase({ fecha: ts(new Date(2026, 4, 15, 20, 0, 0)) })],
      etiquetaPeriodo: 'Hoy',
    });

    const csv = generarCsvAnaliticaTiemposServicio(analitica, '=Malicioso');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"\'=Malicioso"');
    expect(csv).toContain('MAPA DE CALOR');

    const msg = generarResumenTiemposServicioWhatsApp(analitica, 'La Parada');
    expect(msg).toContain('La Parada');
    expect(msg).toContain('Viernes 20:00');
    expect(construirUrlWhatsAppTiemposServicio(analitica, 'La Parada')).toContain(
      'https://wa.me/?text='
    );
  });
});
