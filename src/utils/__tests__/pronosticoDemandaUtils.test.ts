import { describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import type {
  Combo,
  ComparativaInsumoProveedores,
  Insumo,
  Producto,
  Proveedor,
  Venta,
} from '@/types';
import {
  calcularPronosticoDemanda,
  convertirGrupoPronosticoAItemsOrden,
  generarCsvPronosticoDemanda,
  generarResumenPronosticoWhatsApp,
} from '../pronosticoDemandaUtils';

const fechaRef = new Date('2026-11-29T12:00:00-05:00'); // Domingo
const ts = (iso: string) => Timestamp.fromDate(new Date(iso));

const insumosBase: Insumo[] = [
  {
    id: 'ins-harina',
    nombre: 'Harina de Trigo',
    stockActual: 2,
    stockMinimo: 3,
    unidad: 'kg',
    costoUnitario: 4500,
    proveedor: 'Distribuidora El Molino',
    negocioId: 'laparada',
    creadoEn: ts('2026-10-01T10:00:00-05:00'),
    actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
  },
  {
    id: 'ins-queso',
    nombre: 'Queso Costeño',
    stockActual: 1,
    stockMinimo: 2,
    unidad: 'kg',
    costoUnitario: 22000,
    proveedor: 'Lácteos El Prado',
    negocioId: 'laparada',
    creadoEn: ts('2026-10-01T10:00:00-05:00'),
    actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
  },
  {
    id: 'ins-caja',
    nombre: 'Caja Cartón Domicilio',
    stockActual: 5,
    stockMinimo: 5,
    unidad: 'unidades',
    costoUnitario: 600,
    esEmpaque: true,
    categoriaEmpaque: 'caja_contenedor',
    negocioId: 'laparada',
    creadoEn: ts('2026-10-01T10:00:00-05:00'),
    actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
  },
  {
    id: 'sub-masa',
    nombre: 'Masa Artesanal Tequeños',
    stockActual: 1,
    stockMinimo: 1,
    unidad: 'kg',
    esSubReceta: true,
    rendimientoLote: 5,
    tiempoPreparacionMin: 40,
    recetaInsumos: [
      {
        insumoId: 'ins-harina',
        nombreSnapshot: 'Harina de Trigo',
        cantidad: 3.5,
        unidadSnapshot: 'kg',
      },
    ],
    negocioId: 'laparada',
    creadoEn: ts('2026-10-01T10:00:00-05:00'),
    actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
  },
];

const productosBase: Producto[] = [
  {
    id: 'prod-tequenos',
    nombre: 'Tequeños x5',
    descripcion: 'Clásicos',
    categoria: 'Fritos',
    precio: 14000,
    disponible: true,
    estacionCocina: 'fritura',
    receta: [
      {
        insumoId: 'sub-masa',
        nombreSnapshot: 'Masa Artesanal Tequeños',
        cantidad: 0.2,
        unidadSnapshot: 'kg',
      },
      {
        insumoId: 'ins-queso',
        nombreSnapshot: 'Queso Costeño',
        cantidad: 0.15,
        unidadSnapshot: 'kg',
      },
    ],
    recetaEmpaque: [
      {
        insumoId: 'ins-caja',
        nombreSnapshot: 'Caja Cartón Domicilio',
        cantidad: 1,
        unidadSnapshot: 'unidades',
      },
    ],
    negocioId: 'laparada',
    creadoEn: ts('2026-10-01T10:00:00-05:00'),
    actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
  },
];

const combosBase: Combo[] = [
  {
    id: 'combo-parada',
    nombre: 'Combo Parada',
    descripcion: 'Tequeños + salsa',
    items: [
      {
        productoId: 'prod-tequenos',
        cantidad: 2,
        nombreSnapshot: 'Tequeños x5',
      },
    ],
    precioEspecial: 25000,
    disponible: true,
    negocioId: 'laparada',
    creadoEn: ts('2026-10-01T10:00:00-05:00'),
    actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
  },
];

const proveedoresBase: Proveedor[] = [
  {
    id: 'prov-molino',
    negocioId: 'laparada',
    nombre: 'Distribuidora El Molino',
    telefono: '3101112233',
    categoria: 'panaderia',
    diasCreditoHabitual: 15,
    activo: true,
    creadoEn: ts('2026-10-01T10:00:00-05:00'),
    actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
  },
  {
    id: 'prov-lacteos-mejor',
    negocioId: 'laparada',
    nombre: 'Quesera La Mejor Oferta',
    telefono: '3159998877',
    categoria: 'lacteos',
    diasCreditoHabitual: 7,
    activo: true,
    creadoEn: ts('2026-10-01T10:00:00-05:00'),
    actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
  },
];

describe('pronosticoDemandaUtils', () => {
  it('maneja historial vacío con nivel sin_datos pero conserva quiebres de stock mínimo', () => {
    const resultado = calcularPronosticoDemanda({
      ventas: [],
      productos: productosBase,
      combos: combosBase,
      insumos: insumosBase,
      proveedores: proveedoresBase,
      fechaReferencia: fechaRef,
    });

    expect(resultado.resumen.nivelConfianza).toBe('sin_datos');
    expect(resultado.resumen.ordenesProyectadasHorizonte).toBe(0);
    expect(resultado.pronosticoSemanal).toHaveLength(7);
    expect(resultado.listaMercado.some((i) => i.insumoId === 'ins-harina')).toBe(true);
    expect(resultado.listaMercado.some((i) => i.origenSugerencia === 'quiebre_minimo')).toBe(true);
  });

  it('excluye ventas anuladas, calcula estacionalidad Día×Hora y explota sub-recetas y empaques', () => {
    const ventas: Venta[] = [
      // Domingo anterior (2026-11-22) y hoy (2026-11-29)
      {
        id: 'v1',
        negocioId: 'laparada',
        items: [
          {
            tipo: 'producto',
            referenciaId: 'prod-tequenos',
            nombre: 'Tequeños x5',
            cantidad: 10,
            precioUnitario: 14000,
            subtotal: 140000,
          },
        ],
        total: 140000,
        metodoPago: 'efectivo',
        tipoEntrega: 'domicilio',
        origen: 'whatsapp',
        fecha: ts('2026-11-22T19:30:00-05:00'),
      },
      {
        id: 'v2-anulada',
        negocioId: 'laparada',
        estado: 'anulada',
        items: [
          {
            tipo: 'producto',
            referenciaId: 'prod-tequenos',
            nombre: 'Tequeños x5',
            cantidad: 50,
            precioUnitario: 14000,
            subtotal: 700000,
          },
        ],
        total: 700000,
        metodoPago: 'efectivo',
        origen: 'pos',
        fecha: ts('2026-11-22T20:00:00-05:00'),
      },
      {
        id: 'v3-combo',
        negocioId: 'laparada',
        items: [
          {
            tipo: 'combo',
            referenciaId: 'combo-parada',
            nombre: 'Combo Parada',
            cantidad: 4,
            precioUnitario: 25000,
            subtotal: 100000,
          },
        ],
        total: 100000,
        metodoPago: 'transferencia',
        tipoEntrega: 'mostrador',
        origen: 'pos',
        fecha: ts('2026-11-29T11:15:00-05:00'),
      },
    ];

    const comparativas: Record<string, ComparativaInsumoProveedores> = {
      'ins-queso': {
        insumoId: 'ins-queso',
        insumoNombre: 'Queso Costeño',
        unidad: 'kg',
        stockActual: 1,
        costoCatalogoActualCOP: 22000,
        ultimoCostoCOP: 22000,
        costoAnteriorCOP: 22000,
        primerCostoPeriodoCOP: 22000,
        costoPromedioPeriodoCOP: 21000,
        variacionUltimoSaltoPct: 0,
        inflacionAcumuladaPct: 0,
        severidad: 'estable',
        tieneAlertaAlzaCritica: false,
        ultimaFechaIso: '2026-11-20',
        ultimoProveedorNombre: 'Lácteos El Prado',
        totalRegistros: 2,
        ofertasProveedores: [],
        cantidadProveedores: 2,
        esComparableMultiProveedor: true,
        mejorProveedor: {
          proveedorKey: 'quesera la mejor oferta',
          proveedorId: 'prov-lacteos-mejor',
          proveedorNombre: 'Quesera La Mejor Oferta',
          ultimoCostoCOP: 19000,
          costoPromedioCOP: 19000,
          costoMinimoCOP: 19000,
          costoMaximoCOP: 19000,
          cantidadRegistros: 1,
          ultimaFechaIso: '2026-11-20',
          ultimoOrigen: 'cotizacion_manual',
          esMejorPrecio: true,
          esMasCaro: false,
          diferenciaVsMejorCOP: 0,
          diferenciaVsMejorPct: 0,
        },
        proveedorMasCaro: null,
        ahorroPotencialUnitarioCOP: 3000,
        ahorroPotencialPct: 13.6,
        serieHistorica: [],
        recetasAfectadas: [],
        maxDeltaFoodCostPts: 0,
        registros: [],
      },
    };

    const resultado = calcularPronosticoDemanda({
      ventas,
      productos: productosBase,
      combos: combosBase,
      insumos: insumosBase,
      proveedores: proveedoresBase,
      comparativasPrecios: comparativas,
      horizonteDias: 7,
      margenSeguridadPct: 20,
      incluirEmpaques: true,
      fechaReferencia: fechaRef,
    });

    // No debe incluir los 50 tequeños de la venta anulada
    const domHoy = resultado.pronosticoSemanal[0];
    expect(domHoy.esHoy).toBe(true);
    expect(domHoy.ordenesProyectadas).toBe(1);
    expect(domHoy.franjasPico.length).toBeGreaterThan(0);

    // Sub-receta Masa debe proyectar producción y explotar Harina de Trigo
    const masaPlan = resultado.planProduccionSubRecetas.find(
      (s) => s.subRecetaId === 'sub-masa'
    );
    expect(masaPlan).toBeDefined();
    expect(masaPlan?.requiereProduccion).toBe(true);
    expect(masaPlan?.lotesSugeridosProducir).toBeGreaterThanOrEqual(1);

    const harinaItem = resultado.listaMercado.find((i) => i.insumoId === 'ins-harina');
    expect(harinaItem?.usadoEnSubRecetas).toBe(true);
    expect(harinaItem?.cantidadSugeridaComprar).toBeGreaterThan(0);

    // Mejor proveedor para queso costeño con ahorro calculado
    const quesoItem = resultado.listaMercado.find((i) => i.insumoId === 'ins-queso');
    expect(quesoItem?.esMejorProveedorComparado).toBe(true);
    expect(quesoItem?.proveedorSugeridoId).toBe('prov-lacteos-mejor');
    expect(quesoItem?.costoUnitarioEstimadoCOP).toBe(19000);
    expect(quesoItem?.ahorroEstimadoMejorProveedorCOP).toBeGreaterThan(0);

    // Empaque incluido porque 50% de las ventas válidas fueron domicilio
    const cajaItem = resultado.listaMercado.find((i) => i.insumoId === 'ins-caja');
    expect(cajaItem?.demandaConMargen).toBeGreaterThan(0);

    // Grupos para Orden de Compra en 1 clic
    const grupoMejor = resultado.gruposCompraPorProveedor.find(
      (g) => g.proveedorId === 'prov-lacteos-mejor'
    );
    expect(grupoMejor).toBeDefined();
    const itemsOC = convertirGrupoPronosticoAItemsOrden(grupoMejor!.items);
    expect(itemsOC[0].costoUnitarioEstimado).toBe(19000);
  });

  it('evita ciclos infinitos cuando dos sub-recetas se referencian entre sí', () => {
    const subA: Insumo = {
      id: 'sub-a',
      nombre: '=Salsa Peligrosa',
      stockActual: 0,
      stockMinimo: 2,
      unidad: 'litros',
      esSubReceta: true,
      rendimientoLote: 2,
      recetaInsumos: [{ insumoId: 'sub-b', nombreSnapshot: 'Sub B', cantidad: 1 }],
      negocioId: 'laparada',
      creadoEn: ts('2026-10-01T10:00:00-05:00'),
      actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
    };
    const subB: Insumo = {
      id: 'sub-b',
      nombre: 'Base B',
      stockActual: 0,
      stockMinimo: 2,
      unidad: 'litros',
      esSubReceta: true,
      rendimientoLote: 2,
      recetaInsumos: [
        { insumoId: 'sub-a', nombreSnapshot: 'Sub A', cantidad: 1 },
        { insumoId: 'ins-harina', nombreSnapshot: 'Harina', cantidad: 1 },
      ],
      negocioId: 'laparada',
      creadoEn: ts('2026-10-01T10:00:00-05:00'),
      actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
    };

    const resultado = calcularPronosticoDemanda({
      ventas: [],
      productos: [],
      combos: [],
      insumos: [insumosBase[0], subA, subB],
      fechaReferencia: fechaRef,
    });

    expect(resultado.planProduccionSubRecetas.length).toBe(2);
    const csv = generarCsvPronosticoDemanda(resultado, '=La Parada');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"\'=La Parada"');
    const wa = generarResumenPronosticoWhatsApp(resultado, 'La Parada');
    expect(wa).toContain('Pronóstico y Lista de Mercado');
  });

  it('acota el factor de tendencia entre 0.75 y 1.35', () => {
    const ventasAlzaExtrema: Venta[] = [
      {
        id: 'v-prev',
        negocioId: 'laparada',
        items: [
          {
            tipo: 'producto',
            referenciaId: 'prod-tequenos',
            nombre: 'Tequeños x5',
            cantidad: 1,
            precioUnitario: 14000,
            subtotal: 14000,
          },
        ],
        total: 14000,
        metodoPago: 'efectivo',
        origen: 'pos',
        fecha: ts('2026-11-10T18:00:00-05:00'),
      },
      ...Array.from({ length: 10 }).map((_, idx) => ({
        id: `v-act-${idx}`,
        negocioId: 'laparada',
        items: [
          {
            tipo: 'producto' as const,
            referenciaId: 'prod-tequenos',
            nombre: 'Tequeños x5',
            cantidad: 5,
            precioUnitario: 14000,
            subtotal: 70000,
          },
        ],
        total: 70000,
        metodoPago: 'efectivo' as const,
        origen: 'pos' as const,
        fecha: ts('2026-11-26T18:00:00-05:00'),
      })),
    ];

    const res = calcularPronosticoDemanda({
      ventas: ventasAlzaExtrema,
      productos: productosBase,
      combos: [],
      insumos: insumosBase,
      fechaReferencia: fechaRef,
    });

    expect(res.resumen.direccionTendencia).toBe('creciente');
    expect(res.resumen.factorTendencia).toBe(1.35);
  });
});
