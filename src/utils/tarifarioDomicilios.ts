import type { ConfiguracionZonasDomicilio } from '@/types';
import { normalizarTextoGeografico, resolverTarifaPorBarrio } from '../../firebase-functions/src/orders/tarifaEnvio';

export type Tarifario = Omit<ConfiguracionZonasDomicilio, 'id' | 'negocioId' | 'actualizadoEn'>;

export function validarTarifario(config: Tarifario): string | undefined {
  const monto = (n: number) => Number.isSafeInteger(n) && n >= 0;
  const tiempo = (n: number) => Number.isSafeInteger(n) && n >= 10;
  if (!monto(config.tarifaPorDefecto)) return 'Ingresa una tarifa base en pesos enteros. Escribe 0 si el envío está incluido.';
  if (!tiempo(config.tiempoEstimadoPorDefectoMin)) return 'Ingresa un tiempo base de al menos 10 minutos.';
  if (!monto(config.envioGratisDesdeMonto ?? 0)) return 'Revisa el valor mínimo para el envío gratis.';
  if (config.habilitarTarifaAutomatica && !config.zonas.some(z => z.activa)) {
    return 'Agrega una zona activa o usa solo la tarifa base.';
  }
  const zonas = new Set<string>();
  const ids = new Set<string>();
  const destinos = new Map<string, string>();
  for (const [i, zona] of config.zonas.entries()) {
    const nombre = normalizarTextoGeografico(zona.nombre);
    if (!nombre) return 'Escribe el nombre de la zona ' + (i + 1) + '.';
    if (!zona.id?.trim() || ids.has(zona.id.trim()) || zonas.has(nombre)) return 'La zona «' + zona.nombre + '» está repetida.';
    ids.add(zona.id.trim());
    zonas.add(nombre);
    if (!monto(zona.tarifaEnvio) || !monto(zona.pedidoMinimo)) return 'Revisa la tarifa y el mínimo de «' + zona.nombre + '». Usa pesos enteros.';
    if (!tiempo(zona.tiempoEstimadoMin)) return 'El tiempo de «' + zona.nombre + '» debe ser de al menos 10 minutos.';
    if (!zona.activa) continue;
    if (!zona.barrios.some(b => b.trim())) return 'Agrega los barrios que cubre «' + zona.nombre + '».';
    const barrios = new Set<string>();
    for (const texto of zona.barrios) {
      const barrio = normalizarTextoGeografico(texto);
      if (!barrio) continue;
      if (barrios.has(barrio)) return 'El barrio «' + texto + '» está repetido en «' + zona.nombre + '».';
      barrios.add(barrio);
    }
    // El motor de cobro también consulta el nombre de la zona como destino.
    for (const destino of new Set([nombre, ...barrios])) {
      const anterior = destinos.get(destino);
      if (anterior) return '«' + destino + '» coincide con «' + anterior + '» y «' + zona.nombre + '». Asígnalo a una sola zona activa.';
      destinos.set(destino, zona.nombre);
    }
  }
}

export function simularTarifa(config: Tarifario, barrio: string, subtotal: number) {
  if (validarTarifario(config) || !barrio.trim() || !Number.isSafeInteger(subtotal) || subtotal < 0) return null;
  const resultado = resolverTarifaPorBarrio(barrio, { ...config, negocioId: '' }, subtotal);
  return {
    ...resultado, total: subtotal + resultado.tarifaEnvio,
    faltante: Math.max(0, resultado.pedidoMinimo - subtotal),
    usaBase: !config.habilitarTarifaAutomatica || !resultado.zona,
  };
}
