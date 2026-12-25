export interface ZonaDomicilio {
  id: string;
  nombre: string;
  barrios: string[];
  tarifaEnvio: number;
  tiempoEstimadoMin: number;
  pedidoMinimo: number;
  activa: boolean;
}

/**
 * Configuración multi-tenant de zonas de cobertura y tarifario de envíos
 */
export interface ConfiguracionZonasDomicilio {
  negocioId: string;
  habilitarTarifaAutomatica: boolean;
  tarifaPorDefecto: number;
  tiempoEstimadoPorDefectoMin: number;
  envioGratisDesdeMonto?: number;
  zonas: ZonaDomicilio[];
}

/**
 * Resultado de resolver un barrio contra el tarifario de zonas
 */
export interface ResolucionTarifaBarrio {
  zona: ZonaDomicilio | null;
  tarifaEnvio: number;
  tiempoEstimadoMin: number;
  pedidoMinimo: number;
  esEnvioGratis: boolean;
}

export function normalizarTextoGeografico(texto: string): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Resuelve la zona, tarifa y tiempo estimado para un barrio dado.
 */
export function resolverTarifaPorBarrio(
  barrio: string,
  config: ConfiguracionZonasDomicilio,
  subtotalPedido?: number
): ResolucionTarifaBarrio {
  const consulta = normalizarTextoGeografico(barrio);
  const zonasActivas = (config.zonas || []).filter((zona) => zona.activa);

  let zonaEncontrada: ZonaDomicilio | null = null;

  if (consulta) {
    // 1. Coincidencia exacta por barrio o nombre de zona
    zonaEncontrada =
      zonasActivas.find((zona) => {
        const nombreZona = normalizarTextoGeografico(zona.nombre);
        if (nombreZona === consulta) return true;
        return zona.barrios.some((b) => normalizarTextoGeografico(b) === consulta);
      }) || null;

    // 2. Coincidencia parcial segura (>= 3 caracteres)
    if (!zonaEncontrada && consulta.length >= 3) {
      zonaEncontrada =
        zonasActivas.find((zona) => {
          const nombreZona = normalizarTextoGeografico(zona.nombre);
          if (nombreZona.includes(consulta) || consulta.includes(nombreZona)) return true;
          return zona.barrios.some((b) => {
            const bNorm = normalizarTextoGeografico(b);
            return bNorm.includes(consulta) || (bNorm.length >= 3 && consulta.includes(bNorm));
          });
        }) || null;
    }
  }

  const tarifaPorDefecto = Math.max(0, Math.round(Number(config.tarifaPorDefecto) || 0));
  const tiempoPorDefecto = Math.max(
    10,
    Math.round(Number(config.tiempoEstimadoPorDefectoMin) || 30)
  );

  const tarifaZona = zonaEncontrada
    ? Math.max(0, Math.round(Number(zonaEncontrada.tarifaEnvio) || 0))
    : tarifaPorDefecto;

  const tiempoEstimadoMin = zonaEncontrada
    ? Math.max(10, Math.round(Number(zonaEncontrada.tiempoEstimadoMin) || tiempoPorDefecto))
    : tiempoPorDefecto;

  const pedidoMinimo = zonaEncontrada
    ? Math.max(0, Math.round(Number(zonaEncontrada.pedidoMinimo) || 0))
    : 0;

  const montoEnvioGratis = Math.max(0, Math.round(Number(config.envioGratisDesdeMonto) || 0));
  const esEnvioGratis =
    montoEnvioGratis > 0 &&
    typeof subtotalPedido === 'number' &&
    Number.isFinite(subtotalPedido) &&
    subtotalPedido >= montoEnvioGratis;

  const tarifaBase = config.habilitarTarifaAutomatica ? tarifaZona : tarifaPorDefecto;

  return {
    zona: zonaEncontrada,
    tarifaEnvio: esEnvioGratis ? 0 : tarifaBase,
    tiempoEstimadoMin,
    pedidoMinimo,
    esEnvioGratis,
  };
}
