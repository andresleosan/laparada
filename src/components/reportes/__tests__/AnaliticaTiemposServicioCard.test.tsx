import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { Timestamp } from 'firebase/firestore';
import type { Domicilio, Venta } from '@/types';
import { calcularAnaliticaTiemposServicio } from '@/utils/tiemposServicioUtils';
import { AnaliticaTiemposServicioCard } from '../AnaliticaTiemposServicioCard';

function ts(date: Date): Timestamp {
  return {
    seconds: Math.floor(date.getTime() / 1000),
    nanoseconds: 0,
    toDate: () => date,
    toMillis: () => date.getTime(),
  } as unknown as Timestamp;
}

describe('AnaliticaTiemposServicioCard', () => {
  it('renderiza KPIs, mapa de calor Día × Hora, pestañas y acciones de exportación', () => {
    const fecha = new Date(2026, 4, 15, 20, 10, 0);
    const ventas: Venta[] = [
      {
        id: 'v-1',
        items: [
          {
            tipo: 'producto',
            referenciaId: 'p-1',
            nombre: 'Hamburguesa La Parada',
            cantidad: 2,
            precioUnitario: 20000,
            subtotal: 40000,
          },
        ],
        total: 40000,
        metodoPago: 'efectivo',
        origen: 'pos',
        fecha: ts(fecha),
        negocioId: 'laparada',
      },
    ];
    const domicilios: Domicilio[] = [
      {
        id: 'd-1',
        clienteNombre: 'Ana',
        clienteTelefono: '3001112233',
        direccion: 'Cll 5',
        barrio: 'Centro',
        items: ventas[0].items,
        total: 40000,
        metodoPago: 'efectivo',
        origen: 'whatsapp',
        estado: 'entregado',
        creadoEn: ts(fecha),
        enPreparacionEn: ts(new Date(fecha.getTime() + 2 * 60000)),
        listoCocinaEn: ts(new Date(fecha.getTime() + 10 * 60000)),
        entregadoEn: ts(new Date(fecha.getTime() + 22 * 60000)),
        actualizadoEn: ts(new Date(fecha.getTime() + 22 * 60000)),
        tiempoObjetivoMin: 12,
        ventaId: 'v-1',
        negocioId: 'laparada',
      },
    ];

    const analitica = calcularAnaliticaTiemposServicio({
      domicilios,
      ventas,
      etiquetaPeriodo: 'Últimos 30 días',
    });

    const html = renderToStaticMarkup(
      <MemoryRouter>
        <AnaliticaTiemposServicioCard
          analitica={analitica}
          nombreNegocio="La Parada"
          onExportarCsv={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(html).toContain('Tiempos de Servicio, Mapa de Calor');
    expect(html).toContain('SLA Óptimo');
    expect(html).toContain('Exportar Tiempos (.csv)');
    expect(html).toContain('WhatsApp');
    expect(html).toContain('Mapa de Calor (Día × Hora)');
    expect(html).toContain('Estaciones y Productos');
    expect(html).toContain('Cuellos de Botella');
    expect(html).toContain('Vie 20:00');
  });

  it('muestra estado vacío guiado cuando no hay ventas ni comandas', () => {
    const analitica = calcularAnaliticaTiemposServicio({
      domicilios: [],
      ventas: [],
      etiquetaPeriodo: 'Hoy',
    });

    const html = renderToStaticMarkup(
      <MemoryRouter>
        <AnaliticaTiemposServicioCard
          analitica={analitica}
          nombreNegocio="La Parada"
          onExportarCsv={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(html).toContain('Sin actividad operativa en este período');
    expect(html).toContain('Sin mediciones KDS');
  });
});
