import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { Timestamp } from 'firebase/firestore';
import type { Insumo } from '@/types';
import { calcularPronosticoDemanda } from '@/utils/pronosticoDemandaUtils';
import { PronosticoDemandaReporteCard } from '../PronosticoDemandaReporteCard';

const ts = (iso: string) => Timestamp.fromDate(new Date(iso));

describe('PronosticoDemandaReporteCard', () => {
  it('renderiza resumen semanal, top insumos a comprar y enlaces a Inventario y Proveedores', () => {
    const insumos: Insumo[] = [
      {
        id: 'ins-1',
        nombre: 'Queso Mozzarella',
        stockActual: 1,
        stockMinimo: 5,
        unidad: 'kg',
        costoUnitario: 24000,
        proveedor: 'Lácteos del Norte',
        negocioId: 'laparada',
        creadoEn: ts('2026-10-01T10:00:00-05:00'),
        actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
      },
    ];

    const pronostico = calcularPronosticoDemanda({
      ventas: [],
      productos: [],
      combos: [],
      insumos,
      fechaReferencia: new Date('2026-11-29T12:00:00-05:00'),
    });

    const html = renderToStaticMarkup(
      <StaticRouter location="/reportes">
        <PronosticoDemandaReporteCard
          pronostico={pronostico}
          nombreNegocio="La Parada"
          onExportarCsv={vi.fn()}
        />
      </StaticRouter>
    );

    expect(html).toContain('Pronóstico de Demanda Semanal &amp; Sugerencias de Compra');
    expect(html).toContain('Queso Mozzarella');
    expect(html).toContain('Exportar Pronóstico (.csv)');
    expect(html).toContain('/inventario?tab=pronostico');
    expect(html).toContain('/proveedores?tab=pronostico');
  });
});
