import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ItemCatalogoRecetario } from '@/types';
import { FILTROS_RECETARIO_DEFAULT } from '@/utils/recetarioUtils';
import { RecetarioPage } from '../RecetarioPage';

const mockItem: ItemCatalogoRecetario = {
  clave: 'producto:p1',
  tipoEntidad: 'producto',
  entidadId: 'p1',
  nombre: 'Hamburguesa La Parada',
  categoria: 'Hamburguesas',
  descripcion: 'Carne artesanal 180 g',
  disponible: true,
  estacionCocina: 'plancha',
  tiempoObjetivoMin: 12,
  ingredientesBase: [],
  empaquesBase: [],
  perfilDietetico: {
    alergenos: ['gluten'],
    etiquetas: [],
    declarado: true,
  },
  precioVentaCOP: 22000,
  costoUnitarioCOP: 7500,
  fichaTecnica: {
    id: 'laparada__producto__p1',
    negocioId: 'laparada',
    tipoEntidad: 'producto',
    entidadId: 'p1',
    entidadNombre: 'Hamburguesa La Parada',
    estacionCocina: 'plancha',
    dificultad: 'intermedia',
    porcionesBase: 1,
    unidadRendimiento: 'porciones',
    tiempoMiseEnPlaceMin: 2,
    tiempoCoccionMin: 10,
    equiposUtensilios: ['Plancha / Parrilla'],
    pasos: [
      {
        orden: 1,
        titulo: 'Sellado de carne',
        instruccion: 'Sellar hasta 74 °C internos.',
        puntoCriticoControl: true,
        notaControl: '74 °C mínimo',
      },
    ],
    emplatado: {
      vajillaEmpaqueSalon: 'Tabla de madera',
    },
    version: 1,
  },
  tieneSopCompleto: true,
  cantidadPasos: 1,
  tienePcc: true,
  rendimientoDefault: 1,
  unidadRendimientoDefault: 'porciones',
};

let mockRecetarioState = {
  items: [mockItem],
  itemsFiltrados: [mockItem],
  resumen: {
    totalItemsCatalogo: 1,
    totalConFichaTecnica: 1,
    totalSinFichaTecnica: 0,
    coberturaSopPct: 100,
    totalProductosConSop: 1,
    totalCombosConSop: 0,
    totalSubRecetasConSop: 0,
    totalConPuntosCriticosPcc: 1,
    totalSinAlergenosDeclarados: 0,
  },
  filtros: FILTROS_RECETARIO_DEFAULT,
  setFiltros: vi.fn(),
  categoriasDisponibles: ['Hamburguesas'],
  insumos: [],
  movimientosKardex: [],
  loading: false,
  error: null as string | null,
  saving: false,
  puedeEditar: true,
  guardarFicha: vi.fn(),
  eliminarFicha: vi.fn(),
  exportarCsv: vi.fn(),
  refresh: vi.fn(),
};

vi.mock('@/context/NegocioContext', () => ({
  useNegocio: () => ({
    negocioActual: { id: 'laparada', nombre: 'La Parada' },
  }),
}));

vi.mock('@/hooks/useRecetario', () => ({
  useRecetario: () => mockRecetarioState,
}));

describe('RecetarioPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renderiza los 4 KPIs, filtros y detalle SOP del ítem seleccionado', () => {
    const html = renderToStaticMarkup(<RecetarioPage />);

    expect(html).toContain('Recetario Digital &amp; Fichas SOP');
    expect(html).toContain('Cobertura SOP');
    expect(html).toContain('100%');
    expect(html).toContain('Fichas con PCC');
    expect(html).toContain('Sub-Recetas Base');
    expect(html).toContain('Exportar CSV (1)');
    expect(html).toContain('Hamburguesa La Parada');
    expect(html).toContain('Sellado de carne');
  });

  it('muestra EmptyState con Reintentar cuando hay error de carga', () => {
    const backup = mockRecetarioState;
    mockRecetarioState = {
      ...backup,
      error: 'Error de red',
      loading: false,
    };

    const html = renderToStaticMarkup(<RecetarioPage />);
    expect(html).toContain('No pudimos cargar el Recetario Digital');
    expect(html).toContain('Reintentar');

    mockRecetarioState = backup;
  });
});
