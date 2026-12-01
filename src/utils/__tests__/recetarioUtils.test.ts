import { describe, expect, it } from 'vitest';
import type { Combo, FichaTecnicaCocina, Insumo, Producto } from '@/types';
import {
  calcularResumenRecetario,
  construirCatalogoRecetario,
  construirIdFichaTecnica,
  escalarIngredientesFicha,
  filtrarItemsRecetario,
  FILTROS_RECETARIO_DEFAULT,
  formatearCantidadEscalada,
  generarCsvRecetario,
  generarPlantillaSopSugerida,
  generarTextoFichaCocinaWhatsApp,
  resolverItemRecetarioParaComandaItem,
  sanitizarFactorEscala,
  sanitizarFichaTecnicaInput,
  validarFichaTecnicaInput,
} from '../recetarioUtils';

const baseInsumos: Insumo[] = [
  {
    id: 'ins-harina',
    nombre: 'Harina de Trigo',
    stockActual: 5,
    stockMinimo: 2,
    unidad: 'kg',
    costoUnitario: 4000,
    negocioId: 'laparada',
    creadoEn: {} as Insumo['creadoEn'],
    actualizadoEn: {} as Insumo['actualizadoEn'],
  },
  {
    id: 'ins-queso',
    nombre: 'Queso Costeño',
    stockActual: 1.5,
    stockMinimo: 1,
    unidad: 'kg',
    costoUnitario: 20000,
    negocioId: 'laparada',
    creadoEn: {} as Insumo['creadoEn'],
    actualizadoEn: {} as Insumo['actualizadoEn'],
  },
  {
    id: 'ins-caja',
    nombre: 'Caja Kraft x6',
    stockActual: 50,
    stockMinimo: 10,
    unidad: 'unidad',
    costoUnitario: 600,
    esEmpaque: true,
    negocioId: 'laparada',
    creadoEn: {} as Insumo['creadoEn'],
    actualizadoEn: {} as Insumo['actualizadoEn'],
  },
  {
    id: 'sub-ajo',
    nombre: 'Salsa de Ajo de la Casa',
    stockActual: 3,
    stockMinimo: 1,
    unidad: 'litros',
    esSubReceta: true,
    categoriaSubReceta: 'salsas_casa',
    rendimientoLote: 5,
    recetaInsumos: [
      { insumoId: 'ins-harina', nombreSnapshot: 'Harina de Trigo', cantidad: 0.2, unidadSnapshot: 'kg' },
    ],
    negocioId: 'laparada',
    creadoEn: {} as Insumo['creadoEn'],
    actualizadoEn: {} as Insumo['actualizadoEn'],
  },
];

const baseProductos: Producto[] = [
  {
    id: 'prod-tequeno',
    nombre: 'Tequeño Tradicional x6',
    descripcion: 'Deditos de queso fritos',
    categoria: 'Tequeños',
    precio: 14000,
    disponible: true,
    estacionCocina: 'fritura',
    tiempoPreparacionMin: 7,
    alergenosDeclarados: true,
    alergenos: ['gluten', 'lacteos'],
    receta: [
      { insumoId: 'ins-harina', nombreSnapshot: 'Harina de Trigo', cantidad: 0.25, unidadSnapshot: 'kg' },
      { insumoId: 'ins-queso', nombreSnapshot: 'Queso Costeño', cantidad: 0.2, unidadSnapshot: 'kg' },
    ],
    recetaEmpaque: [
      { insumoId: 'ins-caja', nombreSnapshot: 'Caja Kraft x6', cantidad: 1, unidadSnapshot: 'unidad' },
    ],
    negocioId: 'laparada',
    creadoEn: {} as Producto['creadoEn'],
    actualizadoEn: {} as Producto['actualizadoEn'],
  },
];

const baseCombos: Combo[] = [
  {
    id: 'combo-pareja',
    nombre: 'Combo Pareja Tequeños',
    descripcion: '2 raciones de tequeños + salsa',
    categoria: 'Combos',
    items: [{ productoId: 'prod-tequeno', cantidad: 2, nombreSnapshot: 'Tequeño Tradicional x6' }],
    precioEspecial: 26000,
    disponible: true,
    alergenosDeclarados: true,
    alergenos: ['huevo'],
    receta: [
      { insumoId: 'sub-ajo', nombreSnapshot: 'Salsa de Ajo de la Casa', cantidad: 0.05, unidadSnapshot: 'litros' },
    ],
    negocioId: 'laparada',
    creadoEn: {} as Combo['creadoEn'],
    actualizadoEn: {} as Combo['actualizadoEn'],
  },
];

const fichaTequeno: FichaTecnicaCocina = {
  id: 'laparada__producto__prod-tequeno',
  negocioId: 'laparada',
  tipoEntidad: 'producto',
  entidadId: 'prod-tequeno',
  entidadNombre: 'Tequeño Tradicional x6',
  estacionCocina: 'fritura',
  dificultad: 'basica',
  porcionesBase: 1,
  unidadRendimiento: 'porciones',
  tiempoMiseEnPlaceMin: 2,
  tiempoCoccionMin: 5,
  temperaturaCoccionMinC: 175,
  temperaturaCoccionMaxC: 185,
  temperaturaConservacionC: 4,
  vidaUtilHoras: 24,
  equiposUtensilios: ['Freidora', 'Pinzas'],
  pasos: [
    {
      orden: 1,
      titulo: 'Fritura en aceite',
      instruccion: 'Freír a 180 °C hasta dorar.',
      duracionMin: 5,
      temperaturaC: 180,
      puntoCriticoControl: true,
      notaControl: 'Centro >= 74 °C',
    },
  ],
  emplatado: {
    vajillaEmpaqueSalon: 'Canasta con papel antigrasa',
    empaqueDomicilio: 'Caja kraft ventilada',
    temperaturaServicioC: 70,
  },
  version: 2,
};

describe('recetarioUtils', () => {
  it('construye ID determinístico y acota factor de escala entre 1x y 20x', () => {
    expect(construirIdFichaTecnica('laparada', 'producto', 'prod-tequeno')).toBe(
      'laparada__producto__prod-tequeno'
    );
    expect(sanitizarFactorEscala(-5)).toBe(1);
    expect(sanitizarFactorEscala(0)).toBe(1);
    expect(sanitizarFactorEscala(8)).toBe(8);
    expect(sanitizarFactorEscala(35)).toBe(20);
  });

  it('formatea equivalencias en gramos y mililitros para cantidades menores a 1 kg o 1 L', () => {
    expect(formatearCantidadEscalada(0.25, 'kg')).toBe('0.25 kg (250 g)');
    expect(formatearCantidadEscalada(0.5, 'litros')).toBe('0.5 litros (500 mL)');
    expect(formatearCantidadEscalada(2, 'kg')).toBe('2 kg');
  });

  it('unifica productos, combos y sub-recetas heredando alérgenos e ingredientes consolidados', () => {
    const catalogo = construirCatalogoRecetario({
      productos: baseProductos,
      combos: baseCombos,
      insumos: baseInsumos,
      fichas: [fichaTequeno],
    });

    expect(catalogo).toHaveLength(3);
    const tequeno = catalogo.find((i) => i.entidadId === 'prod-tequeno');
    const combo = catalogo.find((i) => i.entidadId === 'combo-pareja');
    const sub = catalogo.find((i) => i.entidadId === 'sub-ajo');

    expect(tequeno?.tieneSopCompleto).toBe(true);
    expect(tequeno?.tienePcc).toBe(true);
    expect(tequeno?.costoUnitarioCOP).toBe(5000);

    expect(combo?.ingredientesBase.find((r) => r.insumoId === 'ins-harina')?.cantidad).toBe(0.5);
    expect(combo?.perfilDietetico.alergenos).toEqual(['gluten', 'lacteos', 'huevo']);
    expect(sub?.tipoEntidad).toBe('sub_receta');

    const resumen = calcularResumenRecetario(catalogo);
    expect(resumen.totalItemsCatalogo).toBe(3);
    expect(resumen.totalConFichaTecnica).toBe(1);
    expect(resumen.coberturaSopPct).toBe(33);
    expect(resumen.totalConPuntosCriticosPcc).toBe(1);
  });

  it('escala ingredientes, detecta faltantes en bodega y calcula costo total para 10x', () => {
    const catalogo = construirCatalogoRecetario({
      productos: baseProductos,
      combos: baseCombos,
      insumos: baseInsumos,
      fichas: [fichaTequeno],
    });
    const tequeno = catalogo.find((i) => i.entidadId === 'prod-tequeno')!;

    const escalado = escalarIngredientesFicha({
      item: tequeno,
      factor: 10,
      insumos: baseInsumos,
    });

    expect(escalado.factor).toBe(10);
    expect(escalado.rendimientoTotal).toBe(10);
    // 0.25 * 10 = 2.5 kg harina (stock 5 => alcanza), 0.2 * 10 = 2 kg queso (stock 1.5 => falta)
    expect(escalado.insumosFaltantesCount).toBe(1);
    expect(escalado.costoTotalIngredientesCOP).toBe(50000);
    expect(escalado.costoTotalEmpaquesCOP).toBe(6000);
    expect(escalado.costoTotalEscaladoCOP).toBe(56000);
  });

  it('sanitiza, valida plantillas SOP y detecta errores de rango de temperatura', () => {
    const catalogo = construirCatalogoRecetario({
      productos: baseProductos,
      combos: baseCombos,
      insumos: baseInsumos,
      fichas: [],
    });
    const tequeno = catalogo.find((i) => i.entidadId === 'prod-tequeno')!;
    const plantilla = generarPlantillaSopSugerida(tequeno);
    const limpia = sanitizarFichaTecnicaInput(plantilla);

    expect(validarFichaTecnicaInput(limpia).valida).toBe(true);
    expect(limpia.pasos.some((p) => p.puntoCriticoControl)).toBe(true);

    const invalida = validarFichaTecnicaInput({
      ...limpia,
      temperaturaCoccionMinC: 220,
      temperaturaCoccionMaxC: 180,
      pasos: [],
    });
    expect(invalida.valida).toBe(false);
    expect(invalida.errores.length).toBeGreaterThanOrEqual(2);
  });

  it('filtra ítems, resuelve comandas KDS, genera texto WhatsApp y CSV seguro contra fórmulas', () => {
    const prodFormula: Producto = {
      ...baseProductos[0],
      id: 'prod-formula',
      nombre: '=SUM(1,2) Perro Especial',
    };
    const catalogo = construirCatalogoRecetario({
      productos: [...baseProductos, prodFormula],
      combos: baseCombos,
      insumos: baseInsumos,
      fichas: [fichaTequeno],
    });

    const filtrados = filtrarItemsRecetario(catalogo, {
      ...FILTROS_RECETARIO_DEFAULT,
      estadoSop: 'con_sop',
      estacion: 'fritura',
    });
    expect(filtrados).toHaveLength(1);
    expect(filtrados[0].entidadId).toBe('prod-tequeno');

    const matchKds = resolverItemRecetarioParaComandaItem(
      { tipo: 'producto', referenciaId: 'prod-tequeno', nombre: 'Tequeño Tradicional x6' },
      catalogo
    );
    expect(matchKds?.entidadId).toBe('prod-tequeno');

    const escalado = escalarIngredientesFicha({
      item: matchKds!,
      factor: 2,
      insumos: baseInsumos,
    });
    const textoWa = generarTextoFichaCocinaWhatsApp(matchKds!, escalado, 'La Parada');
    expect(textoWa).toContain('FICHA TÉCNICA COCINA · LA PARADA');
    expect(textoWa).toContain('[PCC]');

    const csv = generarCsvRecetario(catalogo);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("\"'=SUM(1,2) Perro Especial\"");
  });
});
