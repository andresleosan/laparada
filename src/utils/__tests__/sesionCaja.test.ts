import { expect, it } from 'vitest';
import { validarSesionCaja } from '../sesionCaja';

it('limita la reapertura de caja al usuario, negocio y vigencia de su sesión', () => {
  const sesion = { uid: 'a', negocioId:'sede_1', vence: 3600000 };
  expect(validarSesionCaja(sesion, 'a', 1000)).toBe(true);
  expect(validarSesionCaja(sesion, 'b', 1000)).toBe(false);
  expect(validarSesionCaja(sesion, 'a', 3600000)).toBe(false);
  expect(validarSesionCaja({...sesion, vence: 7200000}, 'a', 0)).toBe(false);
  expect(validarSesionCaja({...sesion, negocioId:'a/b'}, 'a', 1000)).toBe(false);
  expect(validarSesionCaja(null, 'a', 0)).toBe(false);
});
