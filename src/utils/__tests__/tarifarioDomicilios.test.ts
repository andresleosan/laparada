import { describe, it, expect } from 'vitest';
import { simularTarifa, validarTarifario, type Tarifario } from '../tarifarioDomicilios';

const zona = {
  id: 'a', nombre: 'Sur', barrios: ['Río Claro'], tarifaEnvio: 3500, tiempoEstimadoMin: 28, pedidoMinimo: 18000, activa: true,
};
const config: Tarifario = {
  zonas: [zona], habilitarTarifaAutomatica: true, tarifaPorDefecto: 5500, tiempoEstimadoPorDefectoMin: 40,
  envioGratisDesdeMonto: 50000,
};

describe('simulador del tarifario sin publicar', () => {
  it('aplica el mismo mínimo y envío por subtotal neto que la tienda web', () => {
    expect(simularTarifa(config, '  RIO  CLARO ', 11000)).toMatchObject({ faltante: 7000, tarifaEnvio: 3500 });
    expect(simularTarifa(config, 'Río Claro', 18000)).toMatchObject({ faltante: 0, total: 21500, tiempoEstimadoMin: 28 });
    expect(simularTarifa(config, 'Río Claro', 50000)).toMatchObject({ esEnvioGratis: true, total: 50000 });
    expect(simularTarifa(config, 'Otro sitio', 20000)).toMatchObject({ usaBase: true, total: 25500, tiempoEstimadoMin: 40 });
    expect(simularTarifa(config, '', 20000)).toBeNull();
  });

  it('admite precios fijos y cero explícito, sin inventar zonas', () => {
    const fija = { ...config, zonas: [], habilitarTarifaAutomatica: false, tarifaPorDefecto: 0 };
    expect(validarTarifario(fija)).toBeUndefined();
    expect(simularTarifa(fija, 'Río Claro', 1000)).toMatchObject({ total: 1000, usaBase: true });
    expect(validarTarifario({ ...fija, habilitarTarifaAutomatica: true })).toMatch(/zona activa/);
    expect(validarTarifario({ ...fija, tarifaPorDefecto: Number.NaN })).toMatch(/tarifa base/);
    expect(validarTarifario({ ...fija, tiempoEstimadoPorDefectoMin: 5 })).toMatch(/tiempo/);
  });

  it('detecta barrios duplicados, nombres ambiguos, cantidades negativas y zonas vacías', () => {
    const segunda = { ...zona, id: 'b', nombre: 'Norte', barrios: ['Río  claro'] };
    expect(validarTarifario({ ...config, zonas: [zona, segunda] })).toMatch(/una sola zona/);
    expect(validarTarifario({ ...config, zonas: [zona, { ...segunda, barrios: ['SUR'] }] })).toMatch(/una sola zona/);
    expect(validarTarifario({ ...config, zonas: [zona, { ...segunda, activa: false }] })).toBeUndefined();
    for (const cambio of [{ barrios: ['Río', 'rio'] }, { nombre: ' ' }, { barrios: [] }, { tarifaEnvio: -1 }, { pedidoMinimo: 0.5 }]) {
      expect(validarTarifario({ ...config, zonas: [{ ...zona, ...cambio }] })).toBeTruthy();
    }
  });
});
