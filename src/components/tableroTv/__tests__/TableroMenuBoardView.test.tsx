import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DiapositivaMenuTv, ItemMenuTv, PromocionTvActiva } from '@/types';
import { crearConfiguracionTableroTvDefault } from '@/utils/tableroTvUtils';
import { TableroMenuBoardView } from '../TableroMenuBoardView';

vi.mock('@/utils/qrPosterGenerator', () => ({
  generateQRCodeDataUrl: vi.fn().mockResolvedValue('data:image/png;base64,FAKE_QR'),
}));

function makeItem(overrides: Partial<ItemMenuTv> = {}): ItemMenuTv {
  return {
    id: 'prod-1',
    tipo: 'producto',
    nombre: 'Tequeños de Queso',
    descripcion: '6 unidades recién fritas',
    categoria: 'Tequeños',
    precioOriginal: 14000,
    precioFinal: 11200,
    tieneDescuentoPromo: true,
    etiquetaPromo: '20% OFF',
    destacado: true,
    alergenos: ['gluten', 'lacteos'],
    etiquetasDieteticas: ['vegetariano'],
    evaluacion86: {
      estado: 'ultimas_porciones',
      disponibleBase: true,
      agotado86: false,
      contadorActivo: true,
      porcionesDisponibles: 3,
      umbralAlertaPorciones: 5,
      auto86AlLlegarACero: true,
      puedePedirsePublico: true,
      puedePedirsePos: true,
      maxPedible: 3,
      badgeTexto: '¡Últimas 3!',
      especial: {
        configurado: true,
        esEspecialVigente: true,
        programadoFueraDeHorario: false,
        etiqueta: 'Especial del Día',
        resumenHorario: 'Todos los días',
      },
    },
    ...overrides,
  };
}

describe('TableroMenuBoardView', () => {
  const negocio = {
    id: 'laparada',
    nombre: 'La Parada',
    slug: 'la-parada',
    telefono: '3001234567',
    ciudad: 'Cúcuta',
  };

  const slides: DiapositivaMenuTv[] = [
    {
      id: 'especiales-1',
      tipo: 'especiales',
      titulo: 'Especiales de Hoy',
      icono: '⭐',
      pagina: 1,
      totalPaginasGrupo: 1,
      items: [
        makeItem(),
        makeItem({
          id: 'prod-2',
          nombre: 'Panceroti Agotado',
          precioOriginal: 12000,
          precioFinal: 12000,
          tieneDescuentoPromo: false,
          etiquetaPromo: undefined,
          evaluacion86: {
            estado: 'agotado_86',
            disponibleBase: true,
            agotado86: true,
            contadorActivo: false,
            porcionesDisponibles: 0,
            umbralAlertaPorciones: 5,
            auto86AlLlegarACero: true,
            puedePedirsePublico: false,
            puedePedirsePos: false,
            maxPedible: 0,
            badgeTexto: '86 · Agotado',
            especial: {
              configurado: false,
              esEspecialVigente: false,
              programadoFueraDeHorario: false,
              etiqueta: '',
              resumenHorario: '',
            },
          },
        }),
      ],
    },
  ];

  const promos: PromocionTvActiva[] = [
    {
      id: 'promo-1',
      nombre: 'Happy Hour Nocturno',
      tipo: 'happy_hour',
      etiquetaBeneficio: '20% OFF',
      horarioTexto: '5:00 PM – 9:00 PM',
      promocion: {
        id: 'promo-1',
        negocioId: 'laparada',
        nombre: 'Happy Hour Nocturno',
        tipo: 'happy_hour',
        canales: ['todos'],
        activo: true,
        diasSemana: [0, 1, 2, 3, 4, 5, 6],
        tipoDescuento: 'porcentaje',
        valorDescuento: 20,
        creadoEn: '2026-11-01T00:00:00Z',
      },
    },
  ];

  it('renderiza Especiales, Happy Hour, sello 86, últimas porciones, QR offline y atributos 16:9', () => {
    const config = crearConfiguracionTableroTvDefault('laparada');
    const html = renderToStaticMarkup(
      <TableroMenuBoardView
        negocio={negocio}
        config={config}
        diapositivas={slides}
        promocionesActivas={promos}
        horaActual={new Date('2026-11-29T19:30:00-05:00')}
      />
    );

    expect(html).toContain('data-orientacion="horizontal_16_9"');
    expect(html).toContain('La Parada');
    expect(html).toContain('Especiales de Hoy');
    expect(html).toContain('Tequeños de Queso');
    expect(html).toContain('Panceroti Agotado');
    expect(html).toContain('86 · Agotado');
    expect(html).toContain('¡Últimas 3!');
    expect(html).toContain('Happy Hour Nocturno');
    expect(html).toContain('Pide desde tu celular');
    expect(html).toContain('Pago offline:');
  });

  it('renderiza formato vertical 9:16 y estado vacío cuando no hay diapositivas', () => {
    const config = crearConfiguracionTableroTvDefault('laparada');
    const html = renderToStaticMarkup(
      <TableroMenuBoardView
        negocio={negocio}
        config={{ ...config, tema: 'brasa_calida' }}
        diapositivas={[]}
        promocionesActivas={[]}
        horaActual={new Date('2026-11-29T19:30:00-05:00')}
        orientacionOverride="vertical_9_16"
      />
    );

    expect(html).toContain('data-orientacion="vertical_9_16"');
    expect(html).toContain('data-tema="brasa_calida"');
    expect(html).toContain('No hay productos visibles en esta configuración');
  });
});
