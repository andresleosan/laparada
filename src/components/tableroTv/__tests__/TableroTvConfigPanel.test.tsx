import { Timestamp } from 'firebase/firestore';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CategoriaProducto, Producto } from '@/types';
import { crearConfiguracionTableroTvDefault } from '@/utils/tableroTvUtils';

vi.mock('@/hooks/useTableroTvAdmin', () => ({
  useTableroTvAdmin: () => ({
    negocio: {
      id: 'laparada',
      nombre: 'La Parada',
      slug: 'la-parada',
      telefono: '3001234567',
      ciudad: 'Cúcuta',
    },
    config: crearConfiguracionTableroTvDefault('laparada'),
    promociones: [],
    loading: false,
    saving: false,
    error: null,
    guardar: vi.fn(),
    restablecer: vi.fn(),
  }),
}));

vi.mock('@/utils/qrPosterGenerator', () => ({
  generateQRCodeDataUrl: vi.fn().mockResolvedValue('data:image/png;base64,FAKE_QR'),
}));

import { TableroTvConfigPanel } from '../TableroTvConfigPanel';

const TS_NOW = Timestamp.fromDate(new Date('2026-11-29T18:00:00-05:00'));

describe('TableroTvConfigPanel', () => {
  const productos: Producto[] = [
    {
      id: 'p1',
      nombre: 'Tequeño Clásico',
      descripcion: 'Queso artesanal',
      categoria: 'Tequeños',
      precio: 12000,
      disponible: true,
      negocioId: 'laparada',
      creadoEn: TS_NOW,
      actualizadoEn: TS_NOW,
    },
  ];
  const categorias: CategoriaProducto[] = [
    {
      id: 'cat-1',
      nombre: 'Tequeños',
      icono: '🥟',
      orden: 1,
      activo: true,
      negocioId: 'laparada',
    },
  ];

  it('renderiza enlaces públicos 16:9 y 9:16, controles de personalización y vista previa en vivo', () => {
    const html = renderToStaticMarkup(
      <TableroTvConfigPanel
        productos={productos}
        combos={[]}
        categorias={categorias}
        ahora={new Date('2026-11-29T19:00:00-05:00')}
      />
    );

    expect(html).toContain('Tablero Digital de Menú para TV y Mostrador');
    expect(html).toContain('/tv/la-parada');
    expect(html).toContain('/tv/la-parada?orientacion=vertical');
    expect(html).toContain('Abrir TV 16:9');
    expect(html).toContain('Abrir Vertical 9:16');
    expect(html).toContain('TV Horizontal 16:9');
    expect(html).toContain('Tótem Vertical 9:16');
    expect(html).toContain('Mostrar sello 86');
    expect(html).toContain('Ocultar agotados');
    expect(html).toContain('Guardar Cambios');
    expect(html).toContain('Tequeño Clásico');
  });
});
