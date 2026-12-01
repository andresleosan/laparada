import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNegocio } from '@/context/NegocioContext';
import { useInventario } from '@/hooks/useInventario';
import { useKardex } from '@/hooks/useKardex';
import { useProductos } from '@/hooks/useProductos';
import {
  eliminarFichaTecnica,
  getFichasTecnicas,
  guardarFichaTecnica,
  onFichasTecnicasChange,
} from '@/services/recetarioService';
import type {
  FichaTecnicaCocina,
  FiltrosRecetario,
  GuardarFichaTecnicaInput,
  ItemCatalogoRecetario,
  ResumenRecetario,
} from '@/types';
import {
  calcularResumenRecetario,
  construirCatalogoRecetario,
  descargarCsvRecetario,
  FILTROS_RECETARIO_DEFAULT,
  filtrarItemsRecetario,
} from '@/utils/recetarioUtils';
import { createScopedRequestGuard } from '@/utils/scopedRequestGuard';

export interface UseRecetarioResult {
  items: ItemCatalogoRecetario[];
  itemsFiltrados: ItemCatalogoRecetario[];
  resumen: ResumenRecetario;
  filtros: FiltrosRecetario;
  setFiltros: React.Dispatch<React.SetStateAction<FiltrosRecetario>>;
  categoriasDisponibles: string[];
  insumos: ReturnType<typeof useInventario>['insumos'];
  movimientosKardex: ReturnType<typeof useKardex>['movimientos'];
  loading: boolean;
  error: string | null;
  saving: boolean;
  puedeEditar: boolean;
  guardarFicha: (input: GuardarFichaTecnicaInput) => Promise<FichaTecnicaCocina>;
  eliminarFicha: (fichaId: string) => Promise<void>;
  exportarCsv: () => void;
  refresh: () => Promise<void>;
}

export function useRecetario(): UseRecetarioResult {
  const { negocioActual, usuarioNegocio, esSuperAdmin } = useNegocio();
  const tenantId = negocioActual.id;

  const {
    productos,
    combos,
    loading: loadingProductos,
    error: errorProductos,
    refresh: refreshProductos,
  } = useProductos();
  const {
    insumos,
    loading: loadingInventario,
    error: errorInventario,
    refresh: refreshInventario,
  } = useInventario();
  const { movimientos: movimientosKardex } = useKardex({ insumos, limite: 300 });

  const [fichas, setFichas] = useState<FichaTecnicaCocina[]>([]);
  const [loadingFichas, setLoadingFichas] = useState(true);
  const [errorFichas, setErrorFichas] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [filtros, setFiltros] = useState<FiltrosRecetario>(FILTROS_RECETARIO_DEFAULT);

  const scopeGuardRef = useRef(createScopedRequestGuard());
  const activeScopeRef = useRef(tenantId);
  activeScopeRef.current = tenantId;
  const puedeEditar = esSuperAdmin || usuarioNegocio?.rol === 'admin';

  useEffect(() => {
    const requestToken = scopeGuardRef.current.begin(tenantId);
    setLoadingFichas(true);
    setErrorFichas(null);

    let unsubscribe: (() => void) | null = null;
    let cancelled = false;

    getFichasTecnicas(tenantId)
      .then((lista) => {
        if (
          cancelled ||
          !scopeGuardRef.current.isCurrent(requestToken, activeScopeRef.current)
        ) {
          return;
        }
        setFichas(lista);
        setLoadingFichas(false);

        unsubscribe = onFichasTecnicasChange(
          tenantId,
          (actualizadas) => {
            if (
              !cancelled &&
              scopeGuardRef.current.isCurrent(requestToken, activeScopeRef.current)
            ) {
              setFichas(actualizadas);
              setErrorFichas(null);
            }
          },
          (err) => {
            if (
              !cancelled &&
              scopeGuardRef.current.isCurrent(requestToken, activeScopeRef.current)
            ) {
              setErrorFichas(err.message || 'Error al sincronizar fichas técnicas');
            }
          }
        );
      })
      .catch((err) => {
        if (
          cancelled ||
          !scopeGuardRef.current.isCurrent(requestToken, activeScopeRef.current)
        ) {
          return;
        }
        setErrorFichas(
          err instanceof Error ? err.message : 'No se pudieron cargar las fichas técnicas'
        );
        setLoadingFichas(false);
      });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [tenantId]);

  const refresh = useCallback(async () => {
    const requestToken = scopeGuardRef.current.begin(tenantId);
    setErrorFichas(null);
    try {
      const [lista] = await Promise.all([
        getFichasTecnicas(tenantId),
        refreshProductos(),
        refreshInventario(),
      ]);
      if (scopeGuardRef.current.isCurrent(requestToken, activeScopeRef.current)) {
        setFichas(lista);
      }
    } catch (err) {
      if (scopeGuardRef.current.isCurrent(requestToken, activeScopeRef.current)) {
        setErrorFichas(
          err instanceof Error ? err.message : 'Error al recargar el recetario'
        );
      }
    }
  }, [tenantId, refreshProductos, refreshInventario]);

  const items = useMemo(
    () =>
      construirCatalogoRecetario({
        productos,
        combos,
        insumos,
        movimientosKardex,
        fichas,
      }),
    [productos, combos, insumos, movimientosKardex, fichas]
  );

  const itemsFiltrados = useMemo(
    () => filtrarItemsRecetario(items, filtros),
    [items, filtros]
  );

  const resumen = useMemo(() => calcularResumenRecetario(items), [items]);

  const categoriasDisponibles = useMemo(() => {
    const set = new Set<string>();
    items.forEach((it) => {
      if (it.categoria?.trim()) set.add(it.categoria.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es-CO'));
  }, [items]);

  const guardarFicha = useCallback(
    async (input: GuardarFichaTecnicaInput) => {
      setSaving(true);
      try {
        const guardada = await guardarFichaTecnica(tenantId, input, {
          nombre: usuarioNegocio?.nombre || 'Administrador',
          rol: usuarioNegocio?.rol || (esSuperAdmin ? 'superadmin' : 'admin'),
        });
        setFichas((prev) => {
          const sinAnterior = prev.filter((f) => f.id !== guardada.id);
          return [...sinAnterior, guardada].sort((a, b) =>
            a.entidadNombre.localeCompare(b.entidadNombre, 'es-CO')
          );
        });
        return guardada;
      } finally {
        setSaving(false);
      }
    },
    [tenantId, usuarioNegocio?.nombre, usuarioNegocio?.rol, esSuperAdmin]
  );

  const eliminarFicha = useCallback(
    async (fichaId: string) => {
      setSaving(true);
      try {
        await eliminarFichaTecnica(tenantId, fichaId, {
          nombre: usuarioNegocio?.nombre || 'Administrador',
          rol: usuarioNegocio?.rol || (esSuperAdmin ? 'superadmin' : 'admin'),
        });
        setFichas((prev) => prev.filter((f) => f.id !== fichaId));
      } finally {
        setSaving(false);
      }
    },
    [tenantId, usuarioNegocio?.nombre, usuarioNegocio?.rol, esSuperAdmin]
  );

  const exportarCsv = useCallback(() => {
    descargarCsvRecetario(itemsFiltrados, negocioActual.nombre || 'la-parada');
  }, [itemsFiltrados, negocioActual.nombre]);

  const error =
    errorFichas ||
    errorInventario ||
    (errorProductos ? errorProductos.message : null);

  return {
    items,
    itemsFiltrados,
    resumen,
    filtros,
    setFiltros,
    categoriasDisponibles,
    insumos,
    movimientosKardex,
    loading: loadingProductos || loadingInventario || loadingFichas,
    error,
    saving,
    puedeEditar,
    guardarFicha,
    eliminarFicha,
    exportarCsv,
    refresh,
  };
}
