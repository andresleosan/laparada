import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CumplimientoLegalWidget } from '../CumplimientoLegalWidget';
import type { ResumenCumplimientoLegal } from '@/types/cumplimiento';

const resumenBase: ResumenCumplimientoLegal = {
  fechaHoyIso: '2026-12-07',
  totalDocumentos: 8,
  documentosObligatoriosCount: 8,
  documentosVigentesCount: 6,
  documentosProximos30dCount: 1,
  documentosCriticos15dCount: 1,
  documentosVencidosCount: 0,
  documentosSinFechaCount: 0,
  totalFumigaciones: 1,
  semaforoFumigacion: 'vigente',
  diasProximaFumigacion: 45,
  gastoFumigacionAnioCOP: 180000,
  hallazgosPlagasActivosCount: 0,
  totalCarnetsActivos: 4,
  carnetsVigentesCount: 4,
  carnetsProximos30dCount: 0,
  carnetsCriticos15dCount: 0,
  carnetsVencidosCount: 0,
  carnetsNoAptosCount: 0,
  empleadosSinCarnetCount: 0,
  totalVencidosGlobal: 0,
  totalCriticos15dGlobal: 1,
  totalProximos30dGlobal: 1,
  scoreInspeccionPct: 94,
  estadoGlobal: 'atencion_requerida',
};

describe('CumplimientoLegalWidget', () => {
  it('renderiza estado, contadores y acceso a /cumplimiento', () => {
    const html = renderToStaticMarkup(
      <CumplimientoLegalWidget
        resumen={resumenBase}
        loading={false}
        error={null}
        onReintentar={vi.fn()}
      />
    );

    expect(html).toContain('Cumplimiento Legal &amp; Carnets');
    expect(html).toContain('Atención · 94%');
    expect(html).toContain('6/8 permisos vigentes');
    expect(html).toContain('4/4');
    expect(html).toContain('Abrir Carpeta de Cumplimiento Legal');
    expect(html).toContain('/cumplimiento');
  });

  it('muestra error con botón Reintentar consulta', () => {
    const html = renderToStaticMarkup(
      <CumplimientoLegalWidget
        resumen={resumenBase}
        loading={false}
        error="Error de conexión"
        onReintentar={vi.fn()}
      />
    );

    expect(html).toContain('No pudimos consultar Cumplimiento Legal');
    expect(html).toContain('Reintentar consulta');
  });
});
