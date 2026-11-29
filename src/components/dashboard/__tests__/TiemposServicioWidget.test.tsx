import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { Timestamp } from 'firebase/firestore';
import type { Domicilio, Venta } from '@/types';
import { calcularAnaliticaTiemposServicio } from '@/utils/tiemposServicioUtils';
import { TiemposServicioWidget } from '../TiemposServicioWidget';

function ts(date: Date): Timestamp {
  return {
    seconds: Math.floor(date.getTime() / 1000),
    nanoseconds: 0,
    toDate: () => date,
    toMillis: () => date.getTime(),
  } as unknown as Timestamp;
}

describe('TiemposServicioWidget', () => {
  const analiticaBase = calcularAnaliticaTiemposServicio({
    domicilios: [
      {
        id: 'd-1',
        clienteNombre: 'Luis',
        clienteTelefono: '3001234567',
        direccion: 'Av 1',
        barrio: 'Caobos',
        items: [
          {
            tipo: 'producto',
            referenciaId: 'p-1',
            nombre: 'Hamburguesa',
            cantidad: 1,
            precioUnitario: 20000,
            subtotal: 20000,
            estacionCocina: 'plancha',
            tiempoPreparacionMin: 10,
          },
        ],
        total: 20000,
        metodoPago: 'efectivo',
        origen: 'whatsapp',
        estado: 'entregado',
        creadoEn: ts(new Date(2026, 4, 15, 20, 0, 0)),
        listoCocinaEn: ts(new Date(2026, 4, 15, 20, 8, 0)),
        actualizadoEn: ts(new Date(2026, 4, 15, 20, 8, 0)),
        tiempoObjetivoMin: 10,
        negocioId: 'laparada',
      } satisfies Domicilio,
    ],
    ventas: [
      {
        id: 'v-1',
        items: [],
        total: 20000,
        metodoPago: 'efectivo',
        origen: 'pos',
        fecha: ts(new Date(2026, 4, 15, 20, 0, 0)),
        negocioId: 'laparada',
      } satisfies Venta,
    ],
    etiquetaPeriodo: 'Últimos 30 días',
  });

  it('renderiza métricas SLA, hora pico y accesos directos', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <TiemposServicioWidget
          analitica={analiticaBase}
          loading={false}
          error={null}
          onReintentar={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(html).toContain('Tiempos KDS &amp; Horas Pico');
    expect(html).toContain('SLA 100%');
    expect(html).toContain('8m');
    expect(html).toContain('Vie 20:00');
    expect(html).toContain('Ver Mapa de Calor');
    expect(html).toContain('Cocina KDS');
  });

  it('muestra estado de error con botón Reintentar consulta', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <TiemposServicioWidget
          analitica={analiticaBase}
          loading={false}
          error="Sin conexión con Firestore"
          onReintentar={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(html).toContain('No pudimos cargar Tiempos de Servicio');
    expect(html).toContain('Sin conexión con Firestore');
    expect(html).toContain('Reintentar consulta');
  });

  it('muestra skeleton en estado de carga', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <TiemposServicioWidget
          analitica={analiticaBase}
          loading={true}
          error={null}
          onReintentar={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(html).not.toContain('Ver Mapa de Calor');
  });
});
