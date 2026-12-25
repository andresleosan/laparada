import { describe, expect, it } from 'vitest';
import { enlaceContactoPublico, telefonoPublico } from '../contactoPublico';

describe('destino de contacto de la tienda', () => {
  it.each([undefined, '', '   ', '57', 'abc', '3001234567', '+57 300 123 4567', '573000000000', '3001111111', '57-3-000'])(
    'evita enlaces vacíos o de muestra para %s', valor => {
      expect(enlaceContactoPublico(valor, 'Mi solicitud')).toBe('');
    }
  );

  it('normaliza el indicativo colombiano sin duplicarlo y codifica el resumen', () => {
    const destino = telefonoPublico('+57 (315) 246-9387');
    expect(destino).toBe('573152469387');
    expect(enlaceContactoPublico(destino, 'Día & hora')).toBe('https://wa.me/573152469387?text=D%C3%ADa%20%26%20hora');
    expect(enlaceContactoPublico('3152469387', 'Día & hora')).toBe(enlaceContactoPublico(destino, 'Día & hora'));
  });
});
