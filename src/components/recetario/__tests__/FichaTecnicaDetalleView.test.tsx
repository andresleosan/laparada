import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Insumo, ItemCatalogoRecetario } from '@/types';
import { FichaTecnicaDetalleView } from '../FichaTecnicaDetalleView';

const mockInsumos: Insumo[] = [
  {
    id: 'ins-harina',
    nombre: 'Harina de Trigo',
    stockActual: 10,
    stockMinimo: 2,
    unidad: 'kg',
    costoUnitario: 4000,
    negocioId: 'laparada',
    creadoEn: {} as Insumo['creadoEn'],
    actualizadoEn: {} as Insumo['actualizadoEn'],
  },
];

const mockItem: ItemCatalogoRecetario = {
  clave: 'producto:prod-tequeno',
  tipoEntidad: 'producto',
  entidadId: 'prod-tequeno',
  nombre: 'Tequeño Tradicional x6',
  categoria: 'Tequeños',
  descripcion: 'Deditos artesanales de queso',
  disponible: true,
  estacionCocina: 'fritura',
  tiempoObjetivoMin: 8,
  ingredientesBase: [
    {
      insumoId: 'ins-harina',
      nombreSnapshot: 'Harina de Trigo',
      cantidad: 0.25,
      unidadSnapshot: 'kg',
    },
  ],
  empaquesBase: [],
  perfilDietetico: {
    alergenos: ['gluten', 'lacteos'],
    etiquetas: [],
    declarado: true,
  },
  precioVentaCOP: 14000,
  costoUnitarioCOP: 1000,
  fichaTecnica: {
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
    tiempoCoccionMin: 6,
    temperaturaCoccionMinC: 175,
    temperaturaCoccionMaxC: 185,
    temperaturaConservacionC: 4,
    vidaUtilHoras: 24,
    equiposUtensilios: ['Freidora', 'Pinzas'],
    pasos: [
      {
        orden: 1,
        titulo: 'Fritura controlada',
        instruccion: 'Sumergir en aceite a 180 °C hasta dorar.',
        duracionMin: 5,
        temperaturaC: 180,
        puntoCriticoControl: true,
        notaControl: 'Centro >= 74 °C',
      },
    ],
    emplatado: {
      vajillaEmpaqueSalon: 'Canasta con papel antigrasa',
      empaqueDomicilio: 'Caja kraft ventilada',
      guarnicionDecoracion: 'Salsa tártara 30 mL',
      temperaturaServicioC: 70,
      pesoPorcionGramos: 240,
    },
    puntosClaveChef: 'Escurrir 20 segundos antes de servir.',
    version: 3,
  },
  tieneSopCompleto: true,
  cantidadPasos: 1,
  tienePcc: true,
  rendimientoDefault: 1,
  unidadRendimientoDefault: 'porciones',
};

describe('FichaTecnicaDetalleView', () => {
  it('renderiza escalador 1x–20x, pasos SOP con PCC, alérgenos, emplatado y tarjeta imprimible', () => {
    const html = renderToStaticMarkup(
      <FichaTecnicaDetalleView
        item={mockItem}
        insumos={mockInsumos}
        nombreNegocio="La Parada"
        escalaInicial={4}
        puedeEditar={true}
        mostrarCostos={true}
        onEditarSop={vi.fn()}
      />
    );

    expect(html).toContain('Tequeño Tradicional x6');
    expect(html).toContain('SOP v3');
    expect(html).toContain('Escalador de Porciones (1× – 20×)');
    expect(html).toContain('20×');
    expect(html).toContain('4 porciones');
    expect(html).toContain('1 kg'); // 0.25 * 4 = 1 kg
    expect(html).toContain('PCC · Punto Crítico');
    expect(html).toContain('Centro &gt;= 74 °C');
    expect(html).toContain('Gluten');
    expect(html).toContain('Lácteos');
    expect(html).toContain('Canasta con papel antigrasa');
    expect(html).toContain('id="ficha-tecnica-cocina-impresion"');
    expect(html).toContain('Editar SOP');
  });

  it('oculta botón de edición y costos cuando se renderiza en modo solo lectura KDS', () => {
    const html = renderToStaticMarkup(
      <FichaTecnicaDetalleView
        item={mockItem}
        insumos={mockInsumos}
        puedeEditar={false}
        mostrarCostos={false}
      />
    );

    expect(html).not.toContain('Editar SOP');
    expect(html).not.toContain('Costo: $');
  });
});
