import { useCallback, useEffect, useMemo, useState } from 'react';
import { onCategoriasChange } from '@/services/categoriasService';
import { getNegocioPorSlug } from '@/services/negociosService';
import { onCombosChange, onProductosChange } from '@/services/productosService';
import { onPromocionesActivasChange } from '@/services/promocionesService';
import { onConfiguracionTableroTvChange } from '@/services/tableroTvService';
import type {
  CategoriaProducto,
  Combo,
  ConfiguracionTableroTv,
  Negocio,
  Producto,
  Promocion,
  ResultadoDisponibilidadNegocio,
} from '@/types';
import { evaluarDisponibilidadNegocio } from '@/utils/horariosUtils';
import {
  construirDiapositivasMenuTv,
  crearConfiguracionTableroTvDefault,
} from '@/utils/tableroTvUtils';

export function useTableroTvLive(slugOrId?: string) {
  const targetSlug = (slugOrId || 'laparada').trim() || 'laparada';

  const [negocio, setNegocio] = useState<Negocio | null>(null);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [combos, setCombos] = useState<Combo[]>([]);
  const [categorias, setCategorias] = useState<CategoriaProducto[]>([]);
  const [promociones, setPromociones] = useState<Promocion[]>([]);
  const [config, setConfig] = useState<ConfiguracionTableroTv>(() =>
    crearConfiguracionTableroTvDefault('laparada')
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Reloj en tiempo real (1 s) y tick de evaluación (cada 30 s) para Happy Hour, Especiales y Horarios
  const [horaActual, setHoraActual] = useState<Date>(() => new Date());
  const [tickEvaluacion, setTickEvaluacion] = useState<Date>(() => new Date());

  useEffect(() => {
    const relojTimer = setInterval(() => {
      setHoraActual(new Date());
    }, 1000);
    const evalTimer = setInterval(() => {
      setTickEvaluacion(new Date());
    }, 30_000);
    return () => {
      clearInterval(relojTimer);
      clearInterval(evalTimer);
    };
  }, []);

  const reintentar = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unsubs: Array<() => void> = [];

    async function conectar() {
      setLoading(true);
      setError(null);
      try {
        const neg = await getNegocioPorSlug(targetSlug);
        if (cancelled) return;

        if (!neg) {
          setNegocio(null);
          setError(`El restaurante "${targetSlug}" no fue encontrado o no está activo.`);
          setLoading(false);
          return;
        }

        setNegocio(neg);
        setConfig(crearConfiguracionTableroTvDefault(neg.id));

        let prodsReady = false;
        let combosReady = false;
        let cfgReady = false;
        const markReady = () => {
          if (!cancelled && prodsReady && combosReady && cfgReady) {
            setLoading(false);
          }
        };

        const unsubProds = onProductosChange(neg.id, (items) => {
          if (cancelled) return;
          setProductos(items);
          prodsReady = true;
          markReady();
        });

        const unsubCombs = onCombosChange(neg.id, (items) => {
          if (cancelled) return;
          setCombos(items);
          combosReady = true;
          markReady();
        });

        const unsubCats = onCategoriasChange(neg.id, (items) => {
          if (cancelled) return;
          setCategorias(items);
        });

        const unsubPromos = onPromocionesActivasChange(neg.id, (items) => {
          if (cancelled) return;
          setPromociones(items);
        });

        const unsubConfig = onConfiguracionTableroTvChange(
          neg.id,
          (cfg) => {
            if (cancelled) return;
            setConfig(cfg);
            cfgReady = true;
            markReady();
          },
          () => {
            if (cancelled) return;
            cfgReady = true;
            markReady();
          }
        );

        unsubs = [unsubProds, unsubCombs, unsubCats, unsubPromos, unsubConfig];
      } catch (err) {
        if (!cancelled) {
          console.error('Error conectando tablero TV:', err);
          setError('No pudimos conectar el tablero digital con la carta en vivo.');
          setLoading(false);
        }
      }
    }

    conectar();

    return () => {
      cancelled = true;
      unsubs.forEach((fn) => fn());
    };
  }, [targetSlug, reloadNonce]);

  const disponibilidadNegocio: ResultadoDisponibilidadNegocio = useMemo(
    () => evaluarDisponibilidadNegocio(negocio?.configHorarios, tickEvaluacion.getTime()),
    [negocio?.configHorarios, tickEvaluacion]
  );

  const contenido = useMemo(
    () =>
      construirDiapositivasMenuTv({
        productos,
        combos,
        categorias,
        promociones,
        config,
        ahora: tickEvaluacion,
      }),
    [productos, combos, categorias, promociones, config, tickEvaluacion]
  );

  return {
    negocio,
    config,
    horaActual,
    disponibilidadNegocio,
    diapositivas: contenido.diapositivas,
    promocionesActivas: contenido.promocionesActivas,
    resumen: contenido.resumen,
    loading,
    error,
    reintentar,
  };
}
