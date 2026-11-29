import { useCallback, useEffect, useState } from 'react';
import { useNegocio } from '@/context/NegocioContext';
import { onPromocionesActivasChange } from '@/services/promocionesService';
import {
  guardarConfiguracionTableroTv,
  onConfiguracionTableroTvChange,
  restablecerConfiguracionTableroTv,
} from '@/services/tableroTvService';
import type { ConfiguracionTableroTv, Promocion } from '@/types';
import { crearConfiguracionTableroTvDefault } from '@/utils/tableroTvUtils';

export function useTableroTvAdmin() {
  const { negocioActual, usuarioNegocio, esSuperAdmin } = useNegocio();
  const tenantId = negocioActual.id;

  const [config, setConfig] = useState<ConfiguracionTableroTv>(() =>
    crearConfiguracionTableroTvDefault(tenantId)
  );
  const [promociones, setPromociones] = useState<Promocion[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);

    const unsubConfig = onConfiguracionTableroTvChange(
      tenantId,
      (nuevaConfig) => {
        setConfig(nuevaConfig);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );

    const unsubPromos = onPromocionesActivasChange(tenantId, (activas) => {
      setPromociones(activas);
    });

    return () => {
      unsubConfig();
      unsubPromos();
    };
  }, [tenantId]);

  const actor = {
    nombre: usuarioNegocio?.nombre || usuarioNegocio?.email || 'Administrador',
    rol: usuarioNegocio?.rol || (esSuperAdmin ? 'admin' : 'cajero'),
  };

  const guardar = useCallback(
    async (updates: Partial<ConfiguracionTableroTv>): Promise<ConfiguracionTableroTv> => {
      setSaving(true);
      try {
        const saved = await guardarConfiguracionTableroTv(tenantId, updates, actor);
        setConfig(saved);
        return saved;
      } finally {
        setSaving(false);
      }
    },
    [tenantId, actor.nombre, actor.rol]
  );

  const restablecer = useCallback(async (): Promise<ConfiguracionTableroTv> => {
    setSaving(true);
    try {
      const reset = await restablecerConfiguracionTableroTv(tenantId, actor);
      setConfig(reset);
      return reset;
    } finally {
      setSaving(false);
    }
  }, [tenantId, actor.nombre, actor.rol]);

  return {
    negocio: negocioActual,
    config,
    promociones,
    loading,
    saving,
    error,
    guardar,
    restablecer,
  };
}
