import { descuentoWeb } from '../firebase-functions/src/orders/cuponStorefront';
import { describe, expect, it } from 'vitest';
import {
  calculateOrderItems,
  parsePublicOrderInput,
  PublicOrderError,
  type PublicOrderInput,
} from '../firebase-functions/src/orders/publicOrder';

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    negocioId: 'laparada',
    idempotencyKey: 'pedido_prueba_123456789',
    items: [{ tipo: 'producto', referenciaId: 'hamburguesa-1', cantidad: 2 }],
    clienteNombre: 'Ana Pérez',
    clienteTelefono: '300 123 4567',
    direccion: 'Calle 10 # 20-30',
    barrio: 'Centro',
    metodoPago: 'efectivo',
    ...overrides,
  };
}

function validInput(overrides: Partial<PublicOrderInput> = {}): PublicOrderInput {
  return parsePublicOrderInput(validPayload(overrides));
}

describe('contrato de pedidos públicos', () => {
  it('normaliza únicamente los campos permitidos', () => {
    const result = parsePublicOrderInput(validPayload());

    expect(result.clienteTelefono).toBe('3001234567');
    expect(result.items).toEqual([
      { tipo: 'producto', referenciaId: 'hamburguesa-1', cantidad: 2 },
    ]);
  });

  it.each([
    { total: 1 },
    { items: [{ tipo: 'producto', referenciaId: 'hamburguesa-1', cantidad: 1, precioUnitario: 1 }] },
    { metodoPago: 'tarjeta' },
    { items: [{ tipo: 'producto', referenciaId: 'hamburguesa-1', cantidad: 21 }] },
  ])('rechaza campos, pagos o cantidades manipuladas: %o', (overrides) => {
    expect(() => parsePublicOrderInput(validPayload(overrides))).toThrow(PublicOrderError);
  });

  it('recalcula nombres, precios, subtotales y total desde catálogo', () => {
    const result = calculateOrderItems(
      validInput(),
      new Map([
        [
          'producto:hamburguesa-1',
          {
            nombre: 'Hamburguesa de la casa',
            negocioId: 'laparada',
            disponible: true,
            precio: 18_000,
          },
        ],
      ])
    );

    expect(result.total).toBe(36_000);
    expect(result.items[0]).toMatchObject({
      nombre: 'Hamburguesa de la casa',
      precioUnitario: 18_000,
      subtotal: 36_000,
    });
  });

  it('rechaza una referencia de otro tenant', () => {
    expect(() =>
      calculateOrderItems(
        validInput({ negocioId: 'tenant-a' }),
        new Map([
          [
            'producto:hamburguesa-1',
            {
              nombre: 'Producto ajeno',
              negocioId: 'tenant-b',
              disponible: true,
              precio: 1_000,
            },
          ],
        ])
      )
    ).toThrow(/no pertenece/);
  });

  it('rechaza productos que no están disponibles', () => {
    expect(() =>
      calculateOrderItems(
        validInput(),
        new Map([
          [
            'producto:hamburguesa-1',
            {
              nombre: 'Producto agotado',
              negocioId: 'laparada',
              disponible: false,
              precio: 1_000,
            },
          ],
        ])
      )
    ).toThrow(/no están disponibles/);
  });

  it('valida el monto de cambio contra el total calculado', () => {
    expect(() =>
      calculateOrderItems(
        validInput({ pagaCon: 10_000 }),
        new Map([
          [
            'producto:hamburguesa-1',
            {
              nombre: 'Hamburguesa',
              negocioId: 'laparada',
              disponible: true,
              precio: 18_000,
            },
          ],
        ])
      )
    ).toThrow(/menor al total/);
  });
});

describe('cupones de la tienda web', () => {
  const cupon = {
    negocioId: 'laparada', tipo: 'cupon_descuento', codigoCupon: 'FIESTA',
    activo: true, canales: ['storefront'], tipoDescuento: 'porcentaje', valorDescuento: 20,
    fechaFin: '2026-12-24', horaInicio: '18:00', horaFin: '23:59', productoIds: ['a'],
  };
  const items = [{ referenciaId: 'a', subtotal: 10000 }, { referenciaId: 'b', subtotal: 30000 }];
  const ahora = Date.parse('2026-12-25T04:30:00Z');
  it('usa la fecha de Colombia y limita el beneficio a productos elegibles', () => {
    expect(descuentoWeb(cupon, 'laparada', 'fiesta', items, ahora)).toBe(2000);
    expect(descuentoWeb({ ...cupon, topeDescuentoMaximoCOP: 1500 }, 'laparada', 'FIESTA', items, ahora)).toBe(1500);
    expect(descuentoWeb(cupon, 'laparada', 'fiesta', items, ahora + 3600000)).toBe(0);
  });
  it('impide usar otro negocio, canal, cupo o compra inferior al mínimo', () => {
    for (const cambios of [
      { negocioId: 'otro' }, { canales: ['pos'] }, { limiteUsos: 2, usosActuales: 2 },
      { montoMinimoSubtotal: 40001 }, { activo: false }, { productoIds: ['inexistente'] },
    ]) {
      expect(descuentoWeb({ ...cupon, ...cambios }, 'laparada', 'FIESTA', items, ahora)).toBe(0);
    }
  });
});

describe('opciones validadas en pedido web y QR', () => {
  const seleccion = { grupoId: 'bebida', opcionId: 'cola' };
  const combo = {
    negocioId: 'laparada', nombre: 'Menú', disponible: true, precioEspecial: 16000, esPersonalizable: true,
    gruposEleccion: [{
      id: 'bebida', nombre: 'Bebida', obligatorio: true, maxSelecciones: 1,
      opciones: [
        { id: 'cola', nombre: 'Gaseosa', productoId: 'bebida-1' },
        { id: 'te', nombre: 'Té', disponible: false },
      ],
    }],
  };
  const calcular = (elecciones: unknown[]) => calculateOrderItems(parsePublicOrderInput(validPayload({
    items: [{ tipo: 'combo', referenciaId: 'menu', cantidad: 1, elecciones }],
  })), new Map([['combo:menu', combo]]));
  it('usa los identificadores y nombres de catálogo para descontar la opción correcta', () => {
    expect(calcular([seleccion]).items[0]).toMatchObject({
      subtotal: 16000, eleccionesCombo: [{ ...seleccion, productoId: 'bebida-1', opcionNombre: 'Gaseosa' }],
    });
  });
  it('valida grupos requeridos y no admite elección extra, precio o producto arbitrario', () => {
    for (const elecciones of [
      [], [seleccion, seleccion], [{ ...seleccion, opcionId: 'te' }], [{ ...seleccion, productoId: 'otro' }],
      [{ ...seleccion, recargoCOP: 0 }], [{ ...seleccion, grupoId: 'otro' }],
    ]) {
      expect(() => calcular(elecciones)).toThrow(PublicOrderError);
    }
  });
});
