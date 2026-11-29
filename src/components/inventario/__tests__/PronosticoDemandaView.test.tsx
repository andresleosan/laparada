import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Timestamp } from 'firebase/firestore';
import type { Insumo, Proveedor } from '@/types';
import { calcularPronosticoDemanda } from '@/utils/pronosticoDemandaUtils';
import { PronosticoDemandaView } from '../PronosticoDemandaView';

const ts = (iso: string) => Timestamp.fromDate(new Date(iso));

const insumosMock: Insumo[] = [
  {
    id: 'ins-1',
    nombre: 'Carne Hamburguesa',
    stockActual: 0,
    stockMinimo: 10,
    unidad: 'unidades',
    costoUnitario: 3200,
    proveedor: 'Carnes Santander',
    negocioId: 'laparada',
    creadoEn: ts('2026-10-01T10:00:00-05:00'),
    actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
  },
];

const proveedoresMock: Proveedor[] = [
  {
    id: 'prov-1',
    negocioId: 'laparada',
    nombre: 'Carnes Santander',
    telefono: '3123456789',
    categoria: 'carnes',
    diasCreditoHabitual: 15,
    activo: true,
    creadoEn: ts('2026-10-01T10:00:00-05:00'),
    actualizadoEn: ts('2026-10-01T10:00:00-05:00'),
  },
];

describe('PronosticoDemandaView', () => {
  it('renderiza KPIs, controles y órdenes sugeridas por proveedor en 1 clic', () => {
    const pronostico = calcularPronosticoDemanda({
      ventas: [],
      productos: [],
      combos: [],
      insumos: insumosMock,
      proveedores: proveedoresMock,
      fechaReferencia: new Date('2026-11-29T12:00:00-05:00'),
    });

    const html = renderToStaticMarkup(
      <PronosticoDemandaView
        pronostico={pronostico}
        insumos={insumosMock}
        proveedores={proveedoresMock}
        horizonteDias={7}
        onCambiarHorizonte={vi.fn()}
        margenSeguridadPct={15}
        onCambiarMargenSeguridad={vi.fn()}
        incluirEmpaques={true}
        onToggleIncluirEmpaques={vi.fn()}
        diaSeleccionadoIndex={0}
        onSeleccionarDia={vi.fn()}
        urlWhatsApp="https://wa.me/?text=test"
        onExportarCsv={vi.fn()}
        onAbrirNuevaOrden={vi.fn()}
        onCrearOrdenDirecta={vi.fn()}
      />
    );

    expect(html).toContain('Pronóstico de Demanda, Producción y Lista de Mercado');
    expect(html).toContain('Órdenes Sugeridas por Mejor Proveedor');
    expect(html).toContain('Carnes Santander');
    expect(html).toContain('Carne Hamburguesa');
    expect(html).toContain('Crear Orden en 1 Clic');
    expect(html).toContain('Enviar Lista por WhatsApp');
  });

  it('muestra estado de error con opción de reintentar', () => {
    const pronostico = calcularPronosticoDemanda({
      ventas: [],
      productos: [],
      combos: [],
      insumos: [],
    });

    const html = renderToStaticMarkup(
      <PronosticoDemandaView
        pronostico={pronostico}
        insumos={[]}
        proveedores={[]}
        horizonteDias={7}
        onCambiarHorizonte={vi.fn()}
        margenSeguridadPct={15}
        onCambiarMargenSeguridad={vi.fn()}
        incluirEmpaques={true}
        onToggleIncluirEmpaques={vi.fn()}
        diaSeleccionadoIndex={0}
        onSeleccionarDia={vi.fn()}
        urlWhatsApp="https://wa.me/?text=test"
        onExportarCsv={vi.fn()}
        error="Error de red simulado"
        onReintentar={vi.fn()}
      />
    );

    expect(html).toContain('No pudimos calcular el pronóstico de demanda');
    expect(html).toContain('Error de red simulado');
    expect(html).toContain('Reintentar');
  });
});
