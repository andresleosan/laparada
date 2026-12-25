import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { MovimientoTiquetera, TiqueteraDigital } from '@/types';

const { tiqDemo, movDemo } = vi.hoisted(() => {
  const tiqDemo: TiqueteraDigital = {
    id: 'tiq_laparada_TIQ-2026-ALM100',
    negocioId: 'laparada',
    codigo: 'TIQ-2026-ALM100',
    titularNombre: 'Laura Gómez',
    titularTelefono: '3105559988',
    empresa: 'Clínica Central',
    nombrePlan: 'Plan Mensual Laboral / 20 Almuerzos',
    modalidad: 'mensual',
    creditosTotales: 20,
    creditosDisponibles: 2,
    creditosConsumidos: 18,
    creditosTotalesHistorico: 20,
    creditosConsumidosHistorico: 18,
    precioPlanCOP: 270000,
    valorUnitarioComidaCOP: 13500,
    totalRecaudadoHistoricoCOP: 270000,
    cantidadRenovaciones: 0,
    metodoPagoEmision: 'efectivo',
    modalidadEntregaHabitual: 'salon',
    horarioAlmuerzoHabitual: '12:30 PM',
    preferenciasDieteticas: 'Sin sopa, doble ensalada',
    incluyeEnListaDiariaCocina: true,
    estado: 'activa',
    fechaInicio: new Date('2026-11-10T12:00:00Z'),
    fechaVencimiento: new Date('2026-12-20T23:59:59Z'),
    creadoEn: new Date('2026-11-10T12:00:00Z'),
    actualizadoEn: new Date('2026-11-29T12:00:00Z'),
  };

  const movDemo: MovimientoTiquetera = {
    id: 'mov_tiq_1',
    negocioId: 'laparada',
    tiqueteraId: tiqDemo.id,
    tiqueteraCodigo: tiqDemo.codigo,
    titularNombre: tiqDemo.titularNombre,
    tipo: 'emision',
    creditosCantidad: 20,
    creditosPrevios: 0,
    creditosResultantes: 20,
    montoCOP: 270000,
    codigoComprobante: 'TEI-2026-4455',
    metodoPago: 'efectivo',
    fechaIso: '2026-11-10',
    fecha: new Date('2026-11-10T12:00:00Z'),
  };

  return { tiqDemo, movDemo };
});

vi.mock('@/context/NegocioContext', () => ({
  useNegocio: () => ({
    negocioActual: { id: 'laparada', nombre: 'La Parada', telefono: '3101112233' },
    usuarioNegocio: { nombre: 'Admin', rol: 'admin', email: 'admin@laparada.co' },
  }),
}));

vi.mock('@/hooks/useTiqueteras', async () => {
  const {
    calcularMetricasTiqueteras,
    construirFilasTiqueteras,
    construirListaDiariaCocina,
  } = await import('@/utils/tiqueterasUtils');
  const ahora = new Date('2026-12-01T17:00:00Z');
  const filas = construirFilasTiqueteras([tiqDemo], [movDemo], ahora);
  return {
    useTiqueteras: () => ({
      tiqueteras: [tiqDemo],
      movimientos: [movDemo],
      filas,
      metricas: calcularMetricasTiqueteras(filas, [movDemo], ahora),
      listaDiariaCocina: construirListaDiariaCocina(filas, [movDemo], ahora),
      tiqueterasActivas: [tiqDemo],
      tiqueteraPorCodigo: new Map([[tiqDemo.codigo, tiqDemo]]),
      buscarTiqueterasDeCliente: () => [tiqDemo],
      loading: false,
      error: null,
      emitirTiquetera: vi.fn(),
      renovarTiquetera: vi.fn(),
      redimirCreditoDirecto: vi.fn(),
      registrarVentaConTiquetera: vi.fn(),
      redimirDomicilioConTiquetera: vi.fn(),
      cambiarEstado: vi.fn(),
      marcarRecordatorioWhatsApp: vi.fn(),
    }),
  };
});

vi.mock('@/hooks/useClientes', () => ({
  useClientes: () => ({
    clientes: [],
  }),
}));

import { TiqueterasPage } from '../TiqueterasPage';

describe('TiqueterasPage', () => {
  it('renderiza KPIs ejecutivos, tarjetas con saldo de comidas y acción de nueva tiquetera', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/tiqueteras']}>
        <TiqueterasPage />
      </MemoryRouter>
    );

    expect(html).toContain('Tiqueteras Digitales &amp; Planes de Almuerzos');
    expect(html).toContain('Tiqueteras Activas');
    expect(html).toContain('Servidas Hoy / Mes');
    expect(html).toContain('Recaudo del Mes');
    expect(html).toContain('Por Renovar &amp; Vigencia');
    expect(html).toContain('Laura Gómez');
    expect(html).toContain('TIQ-2026-ALM100');
    expect(html).toContain('Nueva Tiquetera (10/15/20/30)');
  });

  it('renderiza la pestaña Lista Diaria de Cocina cuando se abre con ?tab=cocina', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/tiqueteras?tab=cocina']}>
        <TiqueterasPage />
      </MemoryRouter>
    );

    expect(html).toContain('Pendientes por Servir');
    expect(html).toContain('Enviar Lista a Cocina WhatsApp');
    expect(html).toContain('Sin sopa, doble ensalada');
    expect(html).toContain('Servir / Redimir (-1)');
  });
});
