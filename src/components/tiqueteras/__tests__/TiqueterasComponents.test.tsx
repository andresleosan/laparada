import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TiqueteraDigital } from '@/types';
import {
  RedimirTiqueteraSelector,
  TiqueteraCard,
} from '../index';
import { evaluarEstadoTiquetera } from '@/utils/tiqueterasUtils';

const tiqDemo: TiqueteraDigital = {
  id: 'tiq_laparada_TIQ-2026-COMP1',
  negocioId: 'laparada',
  codigo: 'TIQ-2026-COMP1',
  clienteId: 'cli-10',
  titularNombre: 'Andrés Salazar',
  titularTelefono: '3124445566',
  nombrePlan: 'Plan Quincenal / 15 Almuerzos',
  modalidad: 'quincenal',
  creditosTotales: 15,
  creditosDisponibles: 10,
  creditosConsumidos: 5,
  creditosTotalesHistorico: 15,
  creditosConsumidosHistorico: 5,
  precioPlanCOP: 210000,
  valorUnitarioComidaCOP: 14000,
  totalRecaudadoHistoricoCOP: 210000,
  cantidadRenovaciones: 0,
  metodoPagoEmision: 'transferencia',
  modalidadEntregaHabitual: 'para_llevar',
  horarioAlmuerzoHabitual: '01:00 PM',
  incluyeEnListaDiariaCocina: true,
  estado: 'activa',
  fechaInicio: new Date('2026-11-15T12:00:00Z'),
  fechaVencimiento: new Date('2026-12-25T23:59:59Z'),
  creadoEn: new Date('2026-11-15T12:00:00Z'),
  actualizadoEn: new Date('2026-11-25T12:00:00Z'),
};

describe('TiqueterasComponents', () => {
  it('renderiza TiqueteraCard con botones táctiles y saldo de comidas', () => {
    const html = renderToStaticMarkup(
      <TiqueteraCard
        fila={{
          tiquetera: tiqDemo,
          evaluacion: evaluarEstadoTiquetera(tiqDemo, new Date('2026-11-29T12:00:00Z')),
          redimidaHoy: false,
          creditosRedimidosHoy: 0,
        }}
        onRedimirUno={vi.fn()}
        onRenovar={vi.fn()}
        onVerHistorial={vi.fn()}
        onWhatsApp={vi.fn()}
      />
    );

    expect(html).toContain('Andrés Salazar');
    expect(html).toContain('TIQ-2026-COMP1');
    expect(html).toContain('Redimir 1 Comida');
    expect(html).toContain('Renovar Plan');
    expect(html).toContain('min-h-[44px]');
  });

  it('renderiza RedimirTiqueteraSelector auto-sugiriendo la tiquetera del cliente seleccionado', () => {
    const html = renderToStaticMarkup(
      <RedimirTiqueteraSelector
        tiqueteras={[tiqDemo]}
        clienteId="cli-10"
        clienteTelefono="3124445566"
        seleccionActual={null}
        onAplicarTiquetera={vi.fn()}
      />
    );

    expect(html).toContain('Redimir Tiquetera Almuerzos');
    expect(html).toContain('Redimir 1 Comida · TIQ-2026-COMP1');
    expect(html).toContain('Disp: 10');
  });
});
