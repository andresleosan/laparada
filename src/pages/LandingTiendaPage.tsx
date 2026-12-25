// src/pages/LandingTiendaPage.tsx
import React, { lazy, Suspense, useState, useEffect, useMemo, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ShoppingCart,
  Plus,
  Trash2,
  X,
  CheckCircle2,
  User,
  LogOut,
  MapPin,
  Search,
  ChevronLeft,
  ChevronRight,
  UtensilsCrossed,
  ArrowRight,
  Send,
  Banknote,
  Phone,
  Store,
  Bike,
  Ticket,
  Sparkles,
  Calendar,
  Flame,
  ShieldCheck,
  Briefcase,
  Wallet,
  Gift,
  Clock,
  PauseCircle,
  Lock,
} from 'lucide-react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  User as FirebaseUser,
} from 'firebase/auth';
import { auth } from '@/services/firebase';
import { getProductos, getCombos, onProductosChange, onCombosChange } from '@/services/productosService';
import { getNegocioPorSlug, getNegociosActivosPublicos } from '@/services/negociosService';
import { leerTarifarioPublico } from '@/services/domiciliosService';
import {
  ConfiguracionZonasDomicilio,
  FiltroDietetico,
  Producto,
  Combo,
  ItemVenta,
  MetodoPago,
} from '@/types';
import { Negocio, DEFAULT_NEGOCIO_ID } from '@/types/negocio';
import { descuentoWeb } from '../../firebase-functions/src/orders/cuponStorefront';
import { createPublicOrder, transferenciaDisponible } from '@/services/publicOrderService';
import { formatCOP } from '@/utils/formatCOP';
import { evaluarDisponibilidadNegocio } from '@/utils/horariosUtils';
import {
  FILTRO_DIETETICO_VACIO,
  construirLookupPerfilDietetico,
  contarFiltrosDieteticosActivos,
  filtrarPorPerfilDietetico,
} from '@/utils/alergenosUtils';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { createToast } from '@/components/ui/Toast';
import { usePublicCategorias } from '@/hooks/usePublicCategorias';
import { MenuItemQuantityControl } from '@/components/storefront/MenuItemQuantityControl';
import { StorefrontDialog } from '@/components/storefront/StorefrontDialog';
import { HeroVideo } from '@/components/storefront/HeroVideo';
import { MarketplaceLocalesSection } from '@/components/storefront/MarketplaceLocalesSection';
import { VitrinaPlanesSaaSSection } from '@/components/storefront/VitrinaPlanesSaaSSection';
import { PromocionBadgeBanner } from '@/components/promociones/PromocionBadgeBanner';
import { ArmaTuComboModal } from '@/components/pos/ArmaTuComboModal';
import { BadgesDieteticos } from '@/components/dieta/BadgesDieteticos';
import { FiltroDieteticoBar } from '@/components/dieta/FiltroDieteticoBar';
import {
  Badge86Estado,
  BadgeEspecialDelDia,
  EspecialesDelDiaBanner,
} from '@/components/control86';
import {
  evaluarDisponibilidadItem86,
  ordenarConEspecialesPrimero,
  validarLimitePorcionesCarrito,
} from '@/utils/control86Utils';
import { useHoraActual } from '@/hooks/useHoraActual';
import {
  construirNotasPedidoStorefrontConCombos,
  esComboPersonalizable,
  formatearResumenCortoEleccionesCombo,
} from '@/utils/combosPersonalizablesUtils';
import type { Promocion } from '@/types/promocion';
import { onPromocionesActivasChange } from '@/services/promocionesService';
import { estaPromocionVigente } from '@/utils/promocionesUtils';
import {
  getConfiguracionZonasDefault,
  listarBarriosDisponibles,
  resolverTarifaPorBarrio,
} from '@/utils/despachoDomiciliosUtils';

// El chat no hace falta en el primer pintado: se carga aparte para no engordar
// el bundle de la tienda.
const LiveChatWidget = lazy(() =>
  import('@/components/storefront/LiveChatWidget').then((module) => ({
    default: module.LiveChatWidget,
  }))
);

const StorefrontReservaModal = lazy(() =>
  import('@/components/storefront/StorefrontReservaModal').then((module) => ({
    default: module.StorefrontReservaModal,
  }))
);

const StorefrontPreparacionesCasaModal = lazy(() =>
  import('@/components/storefront/StorefrontPreparacionesCasaModal').then((module) => ({
    default: module.StorefrontPreparacionesCasaModal,
  }))
);

const StorefrontGarantiaReposicionModal = lazy(() =>
  import('@/components/storefront/StorefrontGarantiaReposicionModal').then((module) => ({
    default: module.StorefrontGarantiaReposicionModal,
  }))
);

const StorefrontCotizacionEventoModal = lazy(() =>
  import('@/components/storefront/StorefrontCotizacionEventoModal').then((module) => ({
    default: module.StorefrontCotizacionEventoModal,
  }))
);

const StorefrontCuentaCorrienteModal = lazy(() =>
  import('@/components/storefront/StorefrontCuentaCorrienteModal').then((module) => ({
    default: module.StorefrontCuentaCorrienteModal,
  }))
);

const StorefrontBonoRegaloModal = lazy(() =>
  import('@/components/storefront/StorefrontBonoRegaloModal').then((module) => ({
    default: module.StorefrontBonoRegaloModal,
  }))
);

import {
  filtrarCombosMenu,
  filtrarProductosMenu,
  normalizarTextoMenu,
} from '@/utils/storefrontFilters';
import { parseCashAmountCOP } from '@/utils/storefrontCheckout';
import {
  getStorefrontCartLimitReason,
  type StorefrontCartLimitReason,
} from '@/utils/storefrontCartLimits';
import { GOURMET_CARD_SIZES, getGourmetImage, getGourmetImageSrcSet } from '@/utils/productImages';

// React 18 no reconoce `fetchPriority`; el atributo en minúsculas llega al DOM sin advertencias.
const HERO_IMAGE_PRIORITY = { fetchpriority: 'high' } as object;

function getAuthErrorInfo(err: unknown): { code?: string; message?: string } {
  if (typeof err === 'object' && err !== null) {
    const record = err as { code?: unknown; message?: unknown };
    return {
      code: typeof record.code === 'string' ? record.code : undefined,
      message: typeof record.message === 'string' ? record.message : undefined,
    };
  }
  return {};
}

function buildStorefrontWhatsAppUrl(telefono?: string, nombreNegocio = 'La Parada'): string {
  const configuredPhone = telefono || (import.meta.env.VITE_WHATSAPP_PHONE as string | undefined) || '3001234567';
  const digits = configuredPhone.replace(/\D/g, '');
  const normalizedPhone = digits.startsWith('57') ? digits : `57${digits}`;
  const mensaje = encodeURIComponent(`Hola ${nombreNegocio}, quiero hacer un pedido`);
  return `https://wa.me/${normalizedPhone}?text=${mensaje}`;
}

// Determina el tipo de plato y estilo para placeholders gastronómicos elegantes
function getCategoryTag(nombre: string): { label: string; tagColor: string } {
  const n = nombre.toLowerCase();
  if (n.includes('hamburguesa') || n.includes('burger')) return { label: 'Burgers', tagColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30' };
  if (n.includes('perro') || n.includes('hot dog')) return { label: 'Perros', tagColor: 'bg-red-500/20 text-red-300 border-red-500/30' };
  if (n.includes('salchipapa')) return { label: 'Salchipapas', tagColor: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30' };
  if (n.includes('tequeño')) return { label: 'Entradas', tagColor: 'bg-orange-500/20 text-orange-300 border-orange-500/30' };
  if (n.includes('arepa') || n.includes('caldo') || n.includes('desayuno')) return { label: 'Tradicional', tagColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' };
  if (n.includes('jugo') || n.includes('gaseosa') || n.includes('bebida') || n.includes('coca')) return { label: 'Bebidas', tagColor: 'bg-sky-500/20 text-sky-300 border-sky-500/30' };
  return { label: 'Especialidad', tagColor: 'bg-neutral-800 text-neutral-300 border-neutral-700' };
}

// Copy único del hero: habla del bocado, no de la plataforma.
const HERO_COPY = {
  kicker: 'Cocina abierta',
  title: 'Se parte. Estira.',
  accent: 'Desaparece.',
  lead: 'Arepas, tequeños, panceroti y parrilla que se preparan cuando tú los pides. Nada esperando bajo una lámpara.',
  marks: ['Se prepara al pedirlo', 'Entrega coordinada', 'Efectivo o transferencia'],
} as const;

function getCartLimitMessage(reason: StorefrontCartLimitReason): string {
  if (reason === 'max-per-item') return 'Puedes pedir máximo 20 unidades de cada producto.';
  if (reason === 'max-distinct-items') return 'Puedes incluir máximo 20 productos distintos.';
  return 'El pedido puede tener máximo 50 unidades en total.';
}

export function LandingTiendaPage() {
  const { slug } = useParams<{ slug?: string }>();
  const slugActual = slug ? slug.trim().toLowerCase() : 'laparada';
  const esInsignia = slugActual === 'laparada' || slugActual === 'la-parada';

  // Negocio resuelto
  const [negocioActual, setNegocioActual] = useState<Negocio | null>(null);
  const [cargandoNegocio, setCargandoNegocio] = useState(true);
  const [errorNegocio, setErrorNegocio] = useState(false);

  // Marketplace de locales para la landing principal
  const [localesMarketplace, setLocalesMarketplace] = useState<Negocio[]>([]);
  const [cargandoMarketplace, setCargandoMarketplace] = useState(false);

  // Resolver datos del negocio
  useEffect(() => {
    let cancelado = false;
    setCargandoNegocio(true);
    setErrorNegocio(false);

    getNegocioPorSlug(slugActual)
      .then((res) => {
        if (cancelado) return;
        if (!res || res.estado !== 'activo') {
          setErrorNegocio(true);
          setNegocioActual(null);
        } else {
          setNegocioActual(res);
        }
      })
      .catch((err) => {
        console.error('Error cargando negocio storefront:', err);
        if (!cancelado) setErrorNegocio(true);
      })
      .finally(() => {
        if (!cancelado) setCargandoNegocio(false);
      });

    return () => {
      cancelado = true;
    };
  }, [slugActual]);

  // Si estamos en la tienda principal insignia, cargar locales activos para el marketplace
  useEffect(() => {
    if (!esInsignia) return;
    let cancelado = false;
    setCargandoMarketplace(true);
    getNegociosActivosPublicos()
      .then((data) => {
        if (!cancelado) setLocalesMarketplace(data);
      })
      .catch((err) => {
        console.error('Error cargando marketplace:', err);
      })
      .finally(() => {
        if (!cancelado) setCargandoMarketplace(false);
      });

    return () => {
      cancelado = true;
    };
  }, [esInsignia]);

  const activeNegocioId = negocioActual?.id || DEFAULT_NEGOCIO_ID;
  const nombreTienda = negocioActual?.nombre || 'La Parada';
  const disponibilidadNegocio = useMemo(
    () => evaluarDisponibilidadNegocio(negocioActual?.configHorarios),
    [negocioActual?.configHorarios]
  );
  const categoriasDB = usePublicCategorias(activeNegocioId);

  // Estados de Catálogo
  const [categoriaActiva, setCategoriaActiva] = useState<string>('todos');
  const [filtroDietetico, setFiltroDietetico] = useState<FiltroDietetico>(FILTRO_DIETETICO_VACIO);
  const [busqueda, setBusqueda] = useState('');
  const [productos, setProductos] = useState<Producto[]>([]);
  const [combos, setCombos] = useState<Combo[]>([]);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const ahoraStorefront = useHoraActual();

  // Estados del Carrito
  const [carrito, setCarrito] = useState<ItemVenta[]>([]);
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  const [comboStorefrontModal, setComboStorefrontModal] = useState<Combo | null>(null);
  const [comboItemStorefrontEditando, setComboItemStorefrontEditando] = useState<ItemVenta | null>(null);
  const [modalReservaAbierto, setModalReservaAbierto] = useState(false);
  const [modalPreparacionesAbierto, setModalPreparacionesAbierto] = useState(false);
  const [modalGarantiaAbierto, setModalGarantiaAbierto] = useState(false);
  const [modalCotizacionEventoAbierto, setModalCotizacionEventoAbierto] = useState(false);
  const [modalCuentaCorrienteAbierto, setModalCuentaCorrienteAbierto] = useState(false);
  const [modalBonoRegaloAbierto, setModalBonoRegaloAbierto] = useState(false);
  const [salsasCasaSeleccionadas, setSalsasCasaSeleccionadas] = useState<string[]>([]);

  // Estados de Auth Cliente (Firebase)
  const [clienteUser, setClienteUser] = useState<FirebaseUser | null>(null);
  const [modalAuthAbierto, setModalAuthAbierto] = useState(false);
  const [modoAuth, setModoAuth] = useState<'login' | 'registro'>('login');
  const [emailAuth, setEmailAuth] = useState('');
  const [passwordAuth, setPasswordAuth] = useState('');
  const [nombreAuth, setNombreAuth] = useState('');
  const [cargandoAuth, setCargandoAuth] = useState(false);
  const [errorAuth, setErrorAuth] = useState('');

  // Estados de Checkout
  const [modalCheckoutAbierto, setModalCheckoutAbierto] = useState(false);
  const [nombreCliente, setNombreCliente] = useState('');
  const [telefonoCliente, setTelefonoCliente] = useState('');
  const [direccionCliente, setDireccionCliente] = useState('');
  const [barrioCliente, setBarrioCliente] = useState('');
  const [notasCliente, setNotasCliente] = useState('');
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [pagaConCuanto, setPagaConCuanto] = useState('');
  const [cargandoPedido, setCargandoPedido] = useState(false);
  const pendingOrderRef = useRef<{ key: string; fingerprint: string } | null>(null);

  // Estado de Confirmación de Pedido
  const [pedidoExitoso, setPedidoExitoso] = useState<{ id: string; total: number; rastreoToken?: string; envioIncluido: boolean } | null>(null);

  // Estados de Promociones y Cupones Storefront
  const [promociones, setPromociones] = useState<Promocion[]>([]);
  const [codigoCuponInput, setCodigoCuponInput] = useState('');
  const [aplicarCupon, setAplicarCupon] = useState(false);
  const [transferenciaHabilitada, setTransferenciaHabilitada] = useState(false);
  const [tieneTarifario, setTieneTarifario] = useState(false);
  const [configZonasDomicilio, setConfigZonasDomicilio] = useState<ConfiguracionZonasDomicilio>(() =>
    getConfiguracionZonasDefault(DEFAULT_NEGOCIO_ID)
  );

  const [searchParams] = useSearchParams();

  useEffect(() => {
    const cuponQuery = searchParams.get('cupon');
    if (cuponQuery) {
      setCodigoCuponInput(cuponQuery.trim().toUpperCase());
    }
  }, [searchParams]);

  useEffect(() => {
    if (!activeNegocioId) return;
    const unsubscribe = onPromocionesActivasChange(activeNegocioId, (items) => {
      setPromociones(items);
    });
    return () => unsubscribe();
  }, [activeNegocioId]);

  useEffect(() => {
    if (!activeNegocioId || errorNegocio) return;
    let cancelado = false;

    setTieneTarifario(false);
    leerTarifarioPublico(activeNegocioId).then(config => {
      if (cancelado) return;
      setTieneTarifario(!!config);
      setConfigZonasDomicilio(config || getConfiguracionZonasDefault(activeNegocioId));
    }).catch(() => { if (!cancelado) setTieneTarifario(false); });

    return () => { cancelado = true; };
  }, [activeNegocioId, errorNegocio, modalCheckoutAbierto]);

  useEffect(() => {
    let vigente = true;
    setTransferenciaHabilitada(false);
    setMetodoPago('efectivo');
    if (modalCheckoutAbierto) {
      transferenciaDisponible(activeNegocioId).then(activa => {
        if (vigente) setTransferenciaHabilitada(activa);
      }).catch(() => { if (vigente) setTransferenciaHabilitada(false); });
    }
    return () => { vigente = false; };
  }, [activeNegocioId, modalCheckoutAbierto]);

  const promocionesEnVivoStorefront = useMemo(() => {
    return promociones.filter(
      (p) =>
        (p.canales.includes('todos') || p.canales.includes('storefront')) &&
        estaPromocionVigente(p)
    );
  }, [promociones]);

  // Escuchar estado de autenticación del cliente
  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      // El chat en vivo abre una sesión anónima; eso no es una cuenta de cliente.
      const cuentaReal = user && !user.isAnonymous ? user : null;
      setClienteUser(cuentaReal);
      if (cuentaReal?.displayName && !nombreCliente) {
        setNombreCliente(cuentaReal.displayName);
      }
    });
    return () => unsubscribe();
  }, []);

  // Cargar y suscribir en tiempo real al menú del negocio activo (Control 86 y Especiales)
  useEffect(() => {
    let isCurrentRequest = true;
    let unsubProductos: (() => void) | null = null;
    let unsubCombos: (() => void) | null = null;

    const normalizarCombos = (combosData: Combo[]): Combo[] => {
      const visibles = combosData.filter((c) => c.disponible !== false || c.control86?.agotado86);

      return visibles;
    };

    const cargarMenu = async () => {
      if (errorNegocio) {
        setLoadingMenu(false);
        return;
      }
      setLoadingMenu(true);
      try {
        const [prodsData, combosData] = await Promise.all([
          getProductos(activeNegocioId),
          getCombos(activeNegocioId),
        ]);
        if (!isCurrentRequest) return;
        setProductos(prodsData.filter((p) => p.disponible !== false || p.control86?.agotado86));
        setCombos(normalizarCombos(combosData));

        unsubProductos = onProductosChange(activeNegocioId, (rawProds) => {
          if (isCurrentRequest) {
            setProductos(rawProds.filter((p) => p.disponible !== false || p.control86?.agotado86));
          }
        });
        unsubCombos = onCombosChange(activeNegocioId, (rawCombs) => {
          if (isCurrentRequest) {
            setCombos(normalizarCombos(rawCombs));
          }
        });
      } catch (error) {
        if (isCurrentRequest) console.error('Error cargando menú:', error);
      } finally {
        if (isCurrentRequest) setLoadingMenu(false);
      }
    };
    cargarMenu();

    return () => {
      isCurrentRequest = false;
      unsubProductos?.();
      unsubCombos?.();
    };
  }, [activeNegocioId, errorNegocio, esInsignia]);

  // Carrito helpers
  const abrirPersonalizadorComboStorefront = (combo: Combo, itemExistente?: ItemVenta) => {
    if (!itemExistente) {
      const limitReason = getStorefrontCartLimitReason(carrito, 'combo', combo.id);
      if (limitReason) {
        createToast(getCartLimitMessage(limitReason), 'info');
        return;
      }
    }
    setComboItemStorefrontEditando(itemExistente || null);
    setComboStorefrontModal(combo);
  };

  const handleConfirmarComboStorefront = (itemPersonalizado: ItemVenta) => {
    setCarrito((prev) => {
      const existente = prev.find(
        (i) => i.tipo === 'combo' && i.referenciaId === itemPersonalizado.referenciaId
      );
      if (existente) {
        return prev.map((i) =>
          i.tipo === 'combo' && i.referenciaId === itemPersonalizado.referenciaId
            ? itemPersonalizado
            : i
        );
      }
      if (getStorefrontCartLimitReason(prev, 'combo', itemPersonalizado.referenciaId)) {
        return prev;
      }
      return [...prev, itemPersonalizado];
    });
    createToast(`🛒 ${itemPersonalizado.nombre} agregado a tu pedido`, 'success');
    setComboStorefrontModal(null);
    setComboItemStorefrontEditando(null);
  };

  const agregarAlCarrito = (tipo: 'producto' | 'combo', item: Producto | Combo) => {
    const cantidadEnCarrito =
      carrito.find((i) => i.tipo === tipo && i.referenciaId === item.id)?.cantidad ?? 0;
    const check86 = validarLimitePorcionesCarrito(
      item,
      cantidadEnCarrito,
      1,
      ahoraStorefront
    );
    if (!check86.permitido) {
      createToast(check86.motivo || `"${item.nombre}" no está disponible en este momento`, 'info');
      return;
    }

    if (tipo === 'combo' && esComboPersonalizable(item as Combo)) {
      const itemExistente = carrito.find(
        (i) => i.tipo === 'combo' && i.referenciaId === item.id
      );
      abrirPersonalizadorComboStorefront(item as Combo, itemExistente);
      return;
    }

    const precio = tipo === 'producto' ? (item as Producto).precio : (item as Combo).precioEspecial;
    const limitReason = getStorefrontCartLimitReason(carrito, tipo, item.id);
    if (limitReason) {
      createToast(getCartLimitMessage(limitReason), 'info');
      return;
    }

    setCarrito((prev) => {
      if (getStorefrontCartLimitReason(prev, tipo, item.id)) return prev;
      const existe = prev.find((i) => i.tipo === tipo && i.referenciaId === item.id);
      if (existe) {
        return prev.map((i) =>
          i.tipo === tipo && i.referenciaId === item.id
            ? { ...i, cantidad: i.cantidad + 1, subtotal: (i.cantidad + 1) * i.precioUnitario }
            : i
        );
      }
      return [
        ...prev,
        {
          tipo,
          referenciaId: item.id,
          nombre: item.nombre,
          cantidad: 1,
          precioUnitario: precio,
          subtotal: precio,
        },
      ];
    });
    createToast(`🛒 ${item.nombre} agregado al pedido`, 'success');
  };

  const modificarCantidadCarrito = (
    tipo: 'producto' | 'combo',
    referenciaId: string,
    delta: number
  ) => {
    if (delta > 0) {
      const refItem =
        tipo === 'producto'
          ? productos.find((p) => p.id === referenciaId)
          : combos.find((c) => c.id === referenciaId);
      if (refItem) {
        const cantidadActual =
          carrito.find((i) => i.tipo === tipo && i.referenciaId === referenciaId)?.cantidad ?? 0;
        const check86 = validarLimitePorcionesCarrito(
          refItem,
          cantidadActual,
          delta,
          ahoraStorefront
        );
        if (!check86.permitido) {
          createToast(check86.motivo || 'Sin porciones disponibles', 'info');
          return;
        }
      }
      const limitReason = getStorefrontCartLimitReason(carrito, tipo, referenciaId);
      if (limitReason) {
        createToast(getCartLimitMessage(limitReason), 'info');
        return;
      }
    }

    setCarrito((prev) => {
      if (delta > 0 && getStorefrontCartLimitReason(prev, tipo, referenciaId)) return prev;

      return prev
        .map((item) => {
          if (item.tipo === tipo && item.referenciaId === referenciaId) {
            const nuevaCantidad = item.cantidad + delta;
            return nuevaCantidad > 0
              ? { ...item, cantidad: nuevaCantidad, subtotal: nuevaCantidad * item.precioUnitario }
              : null;
          }
          return item;
        })
        .filter(Boolean) as ItemVenta[];
    });
  };

  const eliminarDelCarrito = (tipo: 'producto' | 'combo', referenciaId: string) => {
    setCarrito((prev) =>
      prev.filter((item) => !(item.tipo === tipo && item.referenciaId === referenciaId))
    );
  };

  const totalCarrito = carrito.reduce((sum, item) => sum + item.subtotal, 0);
  const totalItemsCarrito = carrito.reduce((sum, item) => sum + item.cantidad, 0);

  const barriosDisponibles = useMemo(
    () => tieneTarifario ? listarBarriosDisponibles(configZonasDomicilio) : [],
    [configZonasDomicilio, tieneTarifario]
  );

  const evaluarCupon = () => {
    const codigo = codigoCuponInput.trim().toUpperCase();
    const promocion = promociones.find(p => p.tipo === 'cupon_descuento' && p.codigoCupon?.trim().toUpperCase() === codigo);
    const descuentoCOP = promocion ? descuentoWeb(promocion, activeNegocioId, codigo, carrito.map(item => {
      const fuente = item.tipo === 'producto' ? productos : combos;
      const categoria = fuente.find(v => v.id === item.referenciaId)?.categoria;
      return { ...item, categoriaId: categoriasDB.find(c => c.nombre.trim().toLowerCase() === categoria?.trim().toLowerCase())?.id };
    }), Date.now()) : 0;
    return { valido: descuentoCOP > 0, promocion, descuentoCOP, error: 'El cupón no está vigente o no aplica a esta compra.' };
  };
  const cuponValidado = aplicarCupon ? evaluarCupon() : null;
  const subtotalNetoCheckout = Math.max(
    0,
    totalCarrito - (cuponValidado?.valido ? cuponValidado.descuentoCOP : 0)
  );

  const resolucionTarifaStorefront = useMemo(
    () => resolverTarifaPorBarrio(barrioCliente, configZonasDomicilio, subtotalNetoCheckout),
    [barrioCliente, configZonasDomicilio, subtotalNetoCheckout]
  );

  const totalCheckout = subtotalNetoCheckout + (tieneTarifario ? resolucionTarifaStorefront.tarifaEnvio : 0);
  const inferiorMinimo = tieneTarifario && subtotalNetoCheckout < resolucionTarifaStorefront.pedidoMinimo;

  // Extraer categorías únicas para la tienda pública
  const categoriasDisponibles = useMemo(() => {
    const list: Array<{ id: string; label: string; count?: number }> = [
      { id: 'todos', label: 'Todos', count: productos.length + combos.length },
    ];
    if (combos.length > 0) {
      list.push({ id: 'combos', label: 'Combos', count: combos.length });
    }
    const categoriasUnicas = new Map<string, string>();
    productos.forEach((p) => {
      if (p.categoria && p.categoria.trim()) {
        const label = p.categoria.trim();
        const id = normalizarTextoMenu(label);
        if (id && id !== 'todos' && id !== 'combos' && !categoriasUnicas.has(id)) {
          categoriasUnicas.set(id, label);
        }
      }
    });

    if (categoriasUnicas.size > 0) {
      categoriasUnicas.forEach((label, id) => {
        const count = productos.filter(
          (p) => normalizarTextoMenu(p.categoria || '') === id
        ).length;
        list.push({ id, label, count });
      });
    } else {
      list.push(
        { id: 'tequenos', label: 'Tequeños' },
        { id: 'pancerotis', label: 'Pancerotis' },
        { id: 'hamburguesas', label: 'Hamburguesas' },
        { id: 'perros', label: 'Perros calientes' },
        { id: 'salchipapas', label: 'Salchipapas' },
        { id: 'bebidas', label: 'Bebidas' },
        { id: 'otros', label: 'Otros' }
      );
    }

    return list;
  }, [productos, combos]);

  const perfilDieteticoLookup = useMemo(
    () => construirLookupPerfilDietetico(productos, combos),
    [productos, combos]
  );

  // Filtrado de productos según categoría, búsqueda, perfil dietético y horario especial / Control 86
  const productosFiltrados = useMemo(() => {
    const porCatYTexto = filtrarProductosMenu(productos, categoriaActiva, busqueda).filter((p) => {
      const ev = evaluarDisponibilidadItem86(p, ahoraStorefront);
      return ev.estado !== 'fuera_horario_especial';
    });
    const dieteticos = filtrarPorPerfilDietetico(porCatYTexto, perfilDieteticoLookup, filtroDietetico);
    return ordenarConEspecialesPrimero(dieteticos, ahoraStorefront);
  }, [productos, busqueda, categoriaActiva, perfilDieteticoLookup, filtroDietetico, ahoraStorefront]);

  const combosFiltrados = useMemo(() => {
    const porCatYTexto = filtrarCombosMenu(combos, categoriaActiva, busqueda).filter((c) => {
      const ev = evaluarDisponibilidadItem86(c, ahoraStorefront);
      return ev.estado !== 'fuera_horario_especial';
    });
    const dieteticos = filtrarPorPerfilDietetico(porCatYTexto, perfilDieteticoLookup, filtroDietetico);
    return ordenarConEspecialesPrimero(dieteticos, ahoraStorefront);
  }, [combos, categoriaActiva, busqueda, perfilDieteticoLookup, filtroDietetico, ahoraStorefront]);

  // Lista de items destacados seleccionados por el administrador
  const itemsDestacados = useMemo(() => {
    const list: Array<{
      tipo: 'combo' | 'producto';
      item: Combo | Producto;
      id: string;
      nombre: string;
      descripcion: string;
      precio: number;
      precioOriginal?: number;
      imagenUrl?: string;
    }> = [];

    combos
      .filter((c) => c.destacado && evaluarDisponibilidadItem86(c, ahoraStorefront).puedePedirsePublico)
      .forEach((c) => {
        list.push({
          tipo: 'combo',
          item: c,
          id: c.id,
          nombre: c.nombre,
          descripcion: c.descripcion || 'Combo especial preparado al instante.',
          precio: c.precioEspecial,
          precioOriginal: c.precioTotal,
          imagenUrl: getGourmetImage(c.nombre, c.imagenUrl),
        });
      });

    productos
      .filter((p) => p.destacado && evaluarDisponibilidadItem86(p, ahoraStorefront).puedePedirsePublico)
      .forEach((p) => {
        list.push({
          tipo: 'producto',
          item: p,
          id: p.id,
          nombre: p.nombre,
          descripcion: p.descripcion || 'Plato artesanal con ingredientes frescos de la casa.',
          precio: p.precio,
          imagenUrl: getGourmetImage(p.nombre, p.imagenUrl),
        });
      });

    return list;
  }, [combos, productos, ahoraStorefront]);

  const [destacadoIndex, setDestacadoIndex] = useState(0);

  useEffect(() => {
    if (itemsDestacados.length > 0 && destacadoIndex >= itemsDestacados.length) {
      setDestacadoIndex(0);
    }
  }, [itemsDestacados.length, destacadoIndex]);

  const itemActivoDestacado = itemsDestacados[destacadoIndex] || null;

  // Manejo de Auth
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorAuth('');
    setCargandoAuth(true);

    try {
      if (!auth) throw new Error('Firebase Auth no disponible');

      if (modoAuth === 'registro') {
        await createUserWithEmailAndPassword(auth, emailAuth, passwordAuth);
        if (nombreAuth) {
          setNombreCliente(nombreAuth);
        }
        createToast('🎉 ¡Cuenta creada con éxito!', 'success');
      } else {
        await signInWithEmailAndPassword(auth, emailAuth, passwordAuth);
        createToast('✅ Sesión iniciada', 'success');
      }
      setModalAuthAbierto(false);
      setEmailAuth('');
      setPasswordAuth('');
      setNombreAuth('');
    } catch (err: unknown) {
      console.error('Error auth:', err);
      const errInfo = getAuthErrorInfo(err);
      setErrorAuth(errInfo.message || 'Error al procesar autenticación');
    } finally {
      setCargandoAuth(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorAuth('');
    setCargandoAuth(true);
    try {
      if (!auth) throw new Error('Firebase Auth no disponible');
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      if (result.user?.displayName) {
        setNombreCliente(result.user.displayName);
      }
      createToast(`🎉 ¡Bienvenido, ${result.user.displayName || 'Cliente'}!`, 'success');
      setModalAuthAbierto(false);
    } catch (err: unknown) {
      console.error('Error Google Sign-In:', err);
      const errInfo = getAuthErrorInfo(err);
      if (errInfo.code !== 'auth/popup-closed-by-user') {
        setErrorAuth(errInfo.message || 'Error al iniciar sesión con Google');
      }
    } finally {
      setCargandoAuth(false);
    }
  };

  const handleCerrarSesion = async () => {
    if (auth) {
      await signOut(auth);
      createToast('Sesión cerrada', 'success');
    }
  };

  // Confirmar Pedido
  const handleConfirmarPedido = async (e: React.FormEvent) => {
    e.preventDefault();
    if (carrito.length === 0) return;

    if (!disponibilidadNegocio.disponible) {
      createToast(disponibilidadNegocio.motivo, 'error');
      return;
    }

    if (!nombreCliente.trim() || !telefonoCliente.trim() || !direccionCliente.trim() || !barrioCliente.trim()) {
      createToast('Por favor completa todos los campos de entrega', 'error');
      return;
    }

    setCargandoPedido(true);
    try {
      const pagaCon = metodoPago === 'efectivo' ? parseCashAmountCOP(pagaConCuanto) : undefined;
      if (inferiorMinimo || totalCheckout <= 0 || (cuponValidado && !cuponValidado.valido)) {
        createToast('Revisa el cupón y el importe del pedido', 'error');
        return;
      }
      const notasConCupon = construirNotasPedidoStorefrontConCombos(
        carrito,
        notasCliente,
        '',
        300
      );

      const orderData = {
        negocioId: activeNegocioId,
        items: carrito.map(({ tipo, referenciaId, cantidad, eleccionesCombo }) => ({
          tipo,
          ...(eleccionesCombo?.length && { elecciones: eleccionesCombo.map(({ grupoId, opcionId }) => ({ grupoId, opcionId })) }),
          referenciaId,
          cantidad,
        })),
        clienteNombre: nombreCliente.trim(),
        clienteTelefono: telefonoCliente.trim(),
        direccion: direccionCliente.trim(),
        barrio: barrioCliente.trim(),
        montoConfirmadoCOP: totalCheckout,
        ...(cuponValidado?.valido && cuponValidado.promocion && {
          cupon: { promocionId: cuponValidado.promocion.id, codigo: codigoCuponInput.trim().toUpperCase() },
        }),
        ...(notasConCupon && { notas: notasConCupon }),
        metodoPago,
        ...(pagaCon ? { pagaCon } : {}),
      };
      const fingerprint = JSON.stringify(orderData);
      if (!pendingOrderRef.current || pendingOrderRef.current.fingerprint !== fingerprint) {
        pendingOrderRef.current = {
          key: crypto.randomUUID().replace(/-/g, ''),
          fingerprint,
        };
      }

      const result = await createPublicOrder({
        ...orderData,
        idempotencyKey: pendingOrderRef.current.key,
      });

      setPedidoExitoso({
        id: result.codigo,
        envioIncluido: tieneTarifario,
        total: result.total,
        rastreoToken: result.rastreoToken,
      });

      pendingOrderRef.current = null;
      setCarrito([]);
      setAplicarCupon(false);
      setCodigoCuponInput('');
      setNotasCliente('');
      setSalsasCasaSeleccionadas([]);
      setModalCheckoutAbierto(false);
      setCarritoAbierto(false);
      createToast('Pedido recibido.', 'success');
    } catch (error) {
      console.error('Error enviando pedido:', error);
      createToast(
        error instanceof Error ? error.message : 'No fue posible crear el pedido. Intenta de nuevo.',
        'error'
      );
    } finally {
      setCargandoPedido(false);
    }
  };

  const heroCopy = HERO_COPY;

  if (cargandoNegocio) {
    return (
      <div className="min-h-screen bg-restaurant-theme flex items-center justify-center" role="status">
        <div className="animate-spin h-10 w-10 border-4 border-amber-500 border-t-transparent rounded-full" />
        <span className="sr-only">Cargando tienda...</span>
      </div>
    );
  }

  if (errorNegocio) {
    return (
      <div className="min-h-screen bg-restaurant-theme text-neutral-100 flex flex-col justify-between">
        <header className="sticky top-0 z-40 bg-neutral-950/90 backdrop-blur-md border-b border-neutral-800 shadow-xl">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            <Link to="/" className="flex items-center gap-3">
              <img
                src="/logo-96.jpg"
                alt="La Parada"
                width="96"
                height="96"
                className="w-10 h-10 rounded-2xl border border-amber-500/40 object-cover"
              />
              <span className="font-display font-black text-xl text-white uppercase">La Parada</span>
            </Link>
            <Link to="/" className="text-xs text-amber-400 font-semibold hover:underline">
              Ir al Inicio
            </Link>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full text-center space-y-4 p-8 bg-neutral-900/90 border border-neutral-800 rounded-3xl shadow-2xl">
            <div className="w-16 h-16 rounded-3xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
              <Store size={32} />
            </div>
            <h1 className="font-display font-black text-2xl text-white">Local no disponible</h1>
            <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
              El restaurante o puesto que buscas no se encuentra activo o el enlace ingresado no es correcto.
            </p>
            <div className="pt-4 flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                to="/"
                className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-xs shadow-md transition-all"
              >
                Ir a La Parada
              </Link>
              <Link
                to="/registro-negocio"
                className="px-5 py-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold transition-colors"
              >
                Registrar un negocio
              </Link>
            </div>
          </div>
        </main>

        <footer className="border-t border-neutral-800 bg-neutral-950 py-6 text-center text-xs text-neutral-500">
          La Parada • Sabores que te acompañan © 2026
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-restaurant-theme text-neutral-100 font-sans selection:bg-amber-500 selection:text-black relative overflow-x-hidden">
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {totalItemsCarrito} {totalItemsCarrito === 1 ? 'producto' : 'productos'} en el pedido,
        subtotal {formatCOP(totalCarrito)}.
      </p>
      {/* 0. Ticker de Estado del Local & Despachos */}
      <div className="border-b border-amber-500/20 bg-neutral-950">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2 text-xs text-neutral-300 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <span className="font-semibold text-white">Pedidos en línea</span>
          <span className="text-neutral-500 hidden sm:inline">•</span>
          <span className="hidden text-neutral-400 sm:inline">
            Confirmamos disponibilidad y entrega al recibirlo
          </span>
          </div>

          <div className="flex items-center gap-4 text-[11px] text-neutral-400">
          <span className="hidden md:flex items-center gap-1">
            <MapPin size={12} className="text-amber-400" />
            <span>
              {negocioActual?.ciudad
                ? `Punto físico en ${negocioActual.ciudad} & Domicilios`
                : 'Punto físico & Domicilios'}
            </span>
          </span>
          <a
            href={buildStorefrontWhatsAppUrl(negocioActual?.telefono, nombreTienda)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1 transition-colors"
          >
            <Phone size={12} />
            <span>WhatsApp Directo</span>
          </a>
          </div>
        </div>
      </div>

      {/* 1. Header Principal */}
      <header className="sticky top-0 z-40 bg-neutral-950/90 backdrop-blur-md border-b border-neutral-800 shadow-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          {/* Logo y Marca */}
          <Link to={esInsignia ? '/' : `/tienda/${slugActual}`} className="flex items-center gap-3 group shrink-0">
            <img
              src={negocioActual?.logoUrl || '/logo-96.jpg'}
              alt={nombreTienda}
              width="96"
              height="96"
              loading="eager"
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl border border-amber-500/40 object-cover shadow-lg group-hover:border-amber-400 transition-all"
            />
            <div className="hidden md:block">
              <span className="font-display font-black text-xl sm:text-2xl text-white tracking-wide uppercase leading-none block">
                {nombreTienda}
              </span>
              <span className="text-[10px] sm:text-xs text-amber-400 font-medium tracking-wider">
                {esInsignia
                  ? 'Sabores que te acompañan'
                  : (negocioActual?.ciudad ? `En ${negocioActual.ciudad} • Menú Digital` : 'Menú Digital en Línea')}
              </span>
            </div>
          </Link>

          {/* Auth + Reservar + Carrito */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Botón Reservar Mesa */}
            <button
              type="button"
              id="storefront-reserva-button"
              data-testid="btn-reservar-mesa-storefront"
              onClick={() => setModalReservaAbierto(true)}
              aria-label="Reservar mesa en salón"
              className="min-h-[44px] px-2.5 sm:px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Calendar size={15} className="text-amber-400 shrink-0" aria-hidden="true" />
              <span>Reservar Mesa</span>
            </button>

            {/* Auth Button */}
            {clienteUser ? (
              <div className="flex items-center gap-2 bg-neutral-900 px-3 py-1.5 rounded-xl border border-neutral-800 text-xs">
                <span className="font-semibold text-neutral-200">
                  {clienteUser.displayName || clienteUser.email?.split('@')[0]}
                </span>
                <button
                  type="button"
                  onClick={handleCerrarSesion}
                  title="Cerrar sesión"
                  aria-label="Cerrar sesión"
                  className="text-neutral-400 hover:text-red-400 transition-colors"
                >
                  <LogOut size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                id="storefront-auth-button"
                onClick={() => setModalAuthAbierto(true)}
                aria-label="Ingresar a tu cuenta"
                className="px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 text-xs font-semibold flex items-center gap-1.5 transition-all"
              >
                <User size={14} className="text-amber-400" />
                <span className="hidden sm:inline">Ingresar</span>
              </button>
            )}

            {/* Botón Carrito */}
            <button
              type="button"
              id="storefront-cart-button"
              onClick={() => setCarritoAbierto(true)}
              aria-label={`Ver pedido, ${totalItemsCarrito} productos`}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-amber-500/20 transition-all hover:scale-[1.02] active:scale-95 cursor-pointer"
            >
              <ShoppingCart size={17} />
              <span className="hidden sm:inline">Ver Pedido</span>
              {totalItemsCarrito > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-neutral-950 text-amber-400 text-xs font-black">
                  {totalItemsCarrito}
                </span>
              )}
            </button>

            {/* Acceso Staff */}
            <Link
              to="/admin"
              aria-label="Acceso para personal y administración"
              className="inline-flex items-center text-xs font-semibold text-neutral-400 hover:text-amber-400 transition-colors border-l border-neutral-800 pl-2 sm:pl-3"
            >
              Staff
            </Link>
          </div>
        </div>
      </header>

      {!disponibilidadNegocio.disponible && (
        <div
          role="status"
          data-testid="banner-disponibilidad-negocio"
          className={`border-b px-4 py-3 text-center text-xs sm:text-sm font-semibold ${
            disponibilidadNegocio.estado === 'pausa_cocina'
              ? 'bg-orange-500/15 border-orange-500/30 text-orange-200'
              : 'bg-red-500/15 border-red-500/30 text-red-200'
          }`}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2">
            {disponibilidadNegocio.estado === 'pausa_cocina' ? (
              <PauseCircle className="h-4 w-4 text-orange-400 shrink-0" />
            ) : (
              <Lock className="h-4 w-4 text-red-400 shrink-0" />
            )}
            <span>{disponibilidadNegocio.motivo}</span>
            {disponibilidadNegocio.proximaAperturaTexto && (
              <span className="inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-0.5 text-[11px] text-amber-300">
                <Clock className="h-3 w-3" />
                {disponibilidadNegocio.proximaAperturaTexto}
              </span>
            )}
          </div>
        </div>
      )}

      {/* 2. Hero Gastronómico */}
      <section className="relative isolate flex min-h-[460px] items-center overflow-hidden border-b border-neutral-800/80 px-4 py-14 sm:min-h-[520px] sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <HeroVideo />

        <div className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Columna Izquierda: Copy Directo y Búsqueda */}
          <div className="space-y-5 text-left lg:col-span-7">
            <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-amber-400">
              <span className="h-px w-8 bg-amber-400/60" aria-hidden="true" />
              {heroCopy.kicker}
            </div>

            <h1 className="max-w-3xl font-display text-4xl font-black leading-[1.02] tracking-tight text-white drop-shadow-[0_2px_18px_rgba(0,0,0,0.6)] sm:text-6xl lg:text-[4.25rem]">
              {heroCopy.title}{' '}
              <span className="block text-amber-400 drop-shadow-[0_2px_14px_rgba(245,158,11,0.35)]">
                {heroCopy.accent}
              </span>
            </h1>

            <p className="max-w-xl text-base font-normal leading-relaxed text-neutral-200 drop-shadow-[0_1px_8px_rgba(0,0,0,0.7)] sm:text-lg">
              {heroCopy.lead}
            </p>

            {/* Datos de confianza: tipografía, sin iconos ni cajas. */}
            <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-300 sm:gap-x-5 sm:text-[11px]">
              {heroCopy.marks.map((mark, index) => (
                <li key={mark} className="flex items-center gap-4 sm:gap-5">
                  {index > 0 && (
                    <span className="hidden h-3.5 w-px bg-white/20 sm:block" aria-hidden="true" />
                  )}
                  <span className="drop-shadow-[0_1px_6px_rgba(0,0,0,0.8)]">{mark}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Columna Derecha: Showcase del Plato / Combo Estrella */}
          {(loadingMenu || itemActivoDestacado) && (
            <div className="hidden justify-end lg:col-span-5 lg:flex">
              {itemActivoDestacado ? (
              <div className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-amber-500/30 bg-neutral-900/90 shadow-2xl transition-all duration-300 backdrop-blur-sm">
                {/* Imagen del Plato Estrella */}
                <div className="group relative h-48 overflow-hidden bg-neutral-950">
                  {itemActivoDestacado.imagenUrl ? (
                    <img
                      src={itemActivoDestacado.imagenUrl}
                      srcSet={getGourmetImageSrcSet(itemActivoDestacado.imagenUrl)}
                      sizes="384px"
                      alt={itemActivoDestacado.nombre}
                      width="384"
                      height="224"
                      loading="eager"
                      decoding="async"
                      {...HERO_IMAGE_PRIORITY}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-neutral-900 to-neutral-950 p-6 text-center">
                      <UtensilsCrossed size={48} className="text-amber-400/50 mb-2" />
                      <span className="text-xs text-neutral-400 font-semibold uppercase tracking-wider">
                        Especialidad de la Casa
                      </span>
                    </div>
                  )}

                  <div className="absolute top-3 left-3">
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-neutral-950 font-black text-xs shadow-md">
                      RECOMENDADO
                    </span>
                  </div>

                  {itemsDestacados.length > 1 && (
                    <div className="absolute top-3 right-3 flex items-center gap-1 bg-black/70 backdrop-blur-md px-2 py-1 rounded-lg border border-white/10 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setDestacadoIndex(
                            (prev) => (prev - 1 + itemsDestacados.length) % itemsDestacados.length
                          )
                        }
                        aria-label="Ver destacado anterior"
                        className="text-neutral-400 hover:text-white p-0.5"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <span className="font-bold text-amber-400">
                        {destacadoIndex + 1}/{itemsDestacados.length}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDestacadoIndex((prev) => (prev + 1) % itemsDestacados.length)
                        }
                        aria-label="Ver siguiente destacado"
                        className="text-neutral-400 hover:text-white p-0.5"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Info del Plato */}
                <div className="space-y-2 p-4">
                  <div>
                    <h2 className="font-display text-lg font-black text-white">
                      {itemActivoDestacado.nombre}
                    </h2>
                    <p className="text-xs text-neutral-400 mt-1 line-clamp-2 leading-relaxed">
                      {itemActivoDestacado.descripcion}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-neutral-800 pt-2">
                    <div>
                      {itemActivoDestacado.precioOriginal &&
                        itemActivoDestacado.precioOriginal > itemActivoDestacado.precio && (
                          <span className="text-[11px] text-neutral-400 line-through block">
                            {formatCOP(itemActivoDestacado.precioOriginal)}
                          </span>
                        )}
                      <span className="font-display text-xl font-black text-amber-400">
                        {formatCOP(itemActivoDestacado.precio)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        agregarAlCarrito(itemActivoDestacado.tipo, itemActivoDestacado.item)
                      }
                      className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95"
                    >
                      <Plus size={16} />
                      <span>Pedir Ahora</span>
                    </button>
                  </div>
                </div>
              </div>
              ) : (
                <div
                  className="h-[286px] w-full max-w-sm animate-pulse rounded-3xl border border-neutral-800 bg-neutral-900/60"
                  aria-hidden="true"
                />
              )}
            </div>
          )}
        </div>
      </section>

      {/* 3. Barra de Categorías Estilo Pills */}
      <section className="sticky top-16 z-30 border-b border-neutral-800/80 bg-neutral-950/95 px-4 py-2.5 text-white shadow-xl backdrop-blur-md sm:top-20 sm:px-6 sm:py-3.5 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:gap-3 md:flex-row md:items-center">
          <div className="relative w-full shrink-0 md:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400"
              size={17}
              aria-hidden="true"
            />
            <input
              id="menu-search"
              type="search"
              name="menu-search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              aria-label="Buscar en el menú"
              placeholder="Buscar un plato o antojo..."
              className="h-11 w-full rounded-xl border border-neutral-800 bg-neutral-900/90 pl-10 pr-10 text-sm text-white shadow-inner placeholder:text-neutral-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40 transition-colors"
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors"
              >
                <X size={17} aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            className="no-scrollbar flex min-w-0 flex-1 gap-2 overflow-x-auto py-1"
            role="group"
            aria-label="Filtrar el menú por categoría"
          >
            {categoriasDisponibles.map((cat) => (
              <button
                type="button"
                key={cat.id}
                onClick={() => setCategoriaActiva(cat.id)}
                aria-pressed={categoriaActiva === cat.id}
                className={`flex min-h-11 min-w-max items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                  categoriaActiva === cat.id
                    ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-neutral-950 shadow-lg shadow-amber-500/20'
                    : 'border border-neutral-800/80 bg-neutral-900/80 text-neutral-300 hover:border-neutral-700 hover:bg-neutral-800 hover:text-white'
                }`}
              >
                <span>{cat.label}</span>
                {cat.count !== undefined && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                      categoriaActiva === cat.id
                        ? 'bg-neutral-950 text-amber-400'
                        : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    {cat.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <button
            type="button"
            id="storefront-preparaciones-button"
            data-testid="btn-preparaciones-casa-storefront"
            onClick={() => setModalPreparacionesAbierto(true)}
            aria-label="Ver preparaciones de la casa y elegir salsas artesanales"
            className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-300 transition-all hover:bg-amber-500/25 cursor-pointer"
          >
            <Flame size={15} className="text-amber-400 shrink-0" aria-hidden="true" />
            <span>Salsas &amp; Preparaciones</span>
            {salsasCasaSeleccionadas.length > 0 && (
              <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-black text-neutral-950">
                {salsasCasaSeleccionadas.length}
              </span>
            )}
          </button>

          <button
            type="button"
            id="storefront-garantia-button"
            data-testid="btn-garantia-frescura-storefront"
            onClick={() => setModalGarantiaAbierto(true)}
            aria-label="Garantía de frescura 100% y solicitud de reposición"
            className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-300 transition-all hover:bg-emerald-500/25 cursor-pointer"
          >
            <ShieldCheck size={15} className="text-emerald-400 shrink-0" aria-hidden="true" />
            <span>Garantía 100%</span>
          </button>

          <button
            type="button"
            id="storefront-cotizar-evento-button"
            data-testid="btn-cotizar-evento-storefront"
            onClick={() => setModalCotizacionEventoAbierto(true)}
            aria-label="Cotizar catering y eventos corporativos o fiestas"
            className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-amber-300 transition-all hover:bg-neutral-800 cursor-pointer"
          >
            <Briefcase size={15} className="text-amber-400 shrink-0" aria-hidden="true" />
            <span>Eventos &amp; Catering</span>
          </button>

          <button
            type="button"
            id="storefront-cuenta-corriente-button"
            data-testid="btn-cuenta-corriente-storefront"
            onClick={() => setModalCuentaCorrienteAbierto(true)}
            aria-label="Solicitar cuenta corriente o convenio corporativo offline"
            className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-300 transition-all hover:bg-sky-500/25 cursor-pointer"
          >
            <Wallet size={15} className="text-sky-400 shrink-0" aria-hidden="true" />
            <span>Cuenta Corriente</span>
          </button>

          <button
            type="button"
            id="storefront-bonos-regalo-button"
            data-testid="btn-bonos-regalo-storefront"
            onClick={() => setModalBonoRegaloAbierto(true)}
            aria-label="Solicitar bono de regalo digital o tarjeta prepago offline"
            className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-300 transition-all hover:bg-rose-500/25 cursor-pointer"
          >
            <Gift size={15} className="text-rose-400 shrink-0" aria-hidden="true" />
            <span>Bonos de Regalo</span>
          </button>

        </div>
      </section>

      {/* 4. Menú Principal de Productos y Combos */}
      <main id="menu" className="bg-[#0B0A09] text-white min-h-screen">
        <div className="mx-auto max-w-7xl space-y-10 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
          {/* Banner de Promociones / Happy Hour en Vivo */}
          {promocionesEnVivoStorefront.length > 0 && (
            <div className="pt-2">
              <PromocionBadgeBanner promocionesEnVivo={promocionesEnVivoStorefront} />
            </div>
          )}

          <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_23rem]">
            <div className="min-w-0 space-y-10">
              <EspecialesDelDiaBanner
                productos={productos}
                combos={combos}
                ahora={ahoraStorefront}
                onSeleccionarItem={(tipo, item) => agregarAlCarrito(tipo, item)}
              />
              <FiltroDieteticoBar
                filtro={filtroDietetico}
                onChange={setFiltroDietetico}
                totalVisibles={productosFiltrados.length + combosFiltrados.length}
              />
        {/* Combos Destacados */}
        {combosFiltrados.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="h-6 w-1 rounded-full bg-amber-400" aria-hidden="true" />
                <h2 className="font-display text-xl sm:text-2xl font-black text-white">
                  Combos de la Casa
                </h2>
              </div>
              <span className="hidden text-xs text-neutral-400 sm:inline">
                Ahorra más pidiendo en combo
              </span>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {combosFiltrados.map((combo) => {
                const personalizable = esComboPersonalizable(combo);
                const evaluacion86 = evaluarDisponibilidadItem86(combo, ahoraStorefront);
                const itemEnCarrito = carrito.find(
                  (item) => item.tipo === 'combo' && item.referenciaId === combo.id
                );
                const resumenElecciones = formatearResumenCortoEleccionesCombo(
                  itemEnCarrito?.eleccionesCombo
                );

                return (
                <div
                  key={combo.id}
                  className={`bg-neutral-900 rounded-3xl border p-5 shadow-lg transition-all duration-300 flex flex-col justify-between group ${
                    evaluacion86.agotado86
                      ? 'border-red-900/50 opacity-75'
                      : 'border-neutral-800 hover:border-amber-500/50'
                  }`}
                >
                  <div>
                    {/* Imagen o Placeholder del Combo */}
                    {combo.imagenUrl ? (
                      <div className="h-44 rounded-2xl overflow-hidden mb-4 bg-neutral-950">
                        <img
                          src={combo.imagenUrl}
                          srcSet={getGourmetImageSrcSet(combo.imagenUrl)}
                          sizes={GOURMET_CARD_SIZES}
                          alt={combo.nombre}
                          width="640"
                          height="352"
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                    ) : (
                      <div className="h-28 rounded-2xl bg-neutral-950 border border-neutral-800/80 flex items-center justify-center mb-4">
                        <span className="text-xs text-neutral-400 font-semibold uppercase tracking-wider">
                          Combo Especial La Parada
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between items-start gap-2">
                      <h3 className="font-bold text-base text-white group-hover:text-amber-400 transition-colors">
                        {combo.nombre}
                      </h3>
                      {personalizable ? (
                        <span className="inline-flex shrink-0 items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-black">
                          <Sparkles size={11} aria-hidden="true" />
                          ARMA TU COMBO
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
                          COMBO
                        </span>
                      )}
                    </div>

                    <p className="mt-2 text-xs text-neutral-300 leading-relaxed line-clamp-2">
                      {combo.descripcion || 'Combinación perfecta de nuestros mejores platos.'}
                    </p>

                    <BadgesDieteticos
                      perfil={perfilDieteticoLookup.get(combo.id)}
                      mostrarNutricion
                      className="mt-2"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <BadgeEspecialDelDia evaluacion={evaluacion86} />
                      <Badge86Estado evaluacion={evaluacion86} />
                    </div>

                    {combo.items && combo.items.length > 0 && (
                      <div className="mt-3 p-3 bg-neutral-950 rounded-2xl border border-neutral-800 text-xs text-neutral-300 space-y-1">
                        {combo.items.map((it, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <CheckCircle2 size={13} className="text-amber-400 shrink-0" />
                            <span>
                              {it.cantidad}x {it.nombreSnapshot}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {personalizable && combo.gruposEleccion && combo.gruposEleccion.length > 0 && (
                      <p className="mt-2.5 text-[11px] font-medium text-amber-300/90">
                        Personaliza: {combo.gruposEleccion.map((g) => g.nombre).join(' · ')}
                      </p>
                    )}

                    {resumenElecciones && (
                      <div className="mt-2.5 rounded-xl border border-amber-500/30 bg-amber-950/25 p-2.5 space-y-1.5">
                        <p className="text-[11px] font-semibold text-amber-200">
                          Tu selección: {resumenElecciones}
                        </p>
                        <button
                          type="button"
                          onClick={() => abrirPersonalizadorComboStorefront(combo, itemEnCarrito)}
                          className="min-h-[44px] w-full rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 text-xs font-bold text-amber-300 transition-colors hover:bg-amber-500/25"
                        >
                          Cambiar opciones
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-5 pt-3 border-t border-neutral-800 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-neutral-500 uppercase tracking-wider block">
                        Precio
                      </span>
                      <span className="text-xl font-black text-amber-400 font-display">
                        {formatCOP(combo.precioEspecial)}
                      </span>
                    </div>

                    {personalizable && !itemEnCarrito ? (
                      <button
                        type="button"
                        disabled={!evaluacion86.puedePedirsePublico}
                        data-testid={`btn-personalizar-combo-${combo.id}`}
                        aria-label={
                          evaluacion86.agotado86
                            ? `${combo.nombre} agotado hoy`
                            : `Personalizar ${combo.nombre}`
                        }
                        onClick={() => abrirPersonalizadorComboStorefront(combo)}
                        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-black shadow-sm transition ${
                          evaluacion86.puedePedirsePublico
                            ? 'bg-amber-400 text-neutral-950 hover:bg-amber-300 active:scale-[0.98]'
                            : 'cursor-not-allowed border border-neutral-700 bg-neutral-800 text-neutral-400'
                        }`}
                      >
                        {evaluacion86.puedePedirsePublico && <Sparkles size={16} aria-hidden="true" />}
                        <span>{evaluacion86.agotado86 ? '86 · Agotado' : 'Armar Combo'}</span>
                      </button>
                    ) : (
                      <MenuItemQuantityControl
                        itemName={combo.nombre}
                        quantity={itemEnCarrito?.cantidad ?? 0}
                        disabled={!evaluacion86.puedePedirsePublico}
                        disabledLabel={evaluacion86.agotado86 ? '86 · Agotado' : 'No disponible'}
                        disableIncrease={
                          evaluacion86.maxPedible !== null &&
                          (itemEnCarrito?.cantidad ?? 0) >= evaluacion86.maxPedible
                        }
                        onDecrease={() => modificarCantidadCarrito('combo', combo.id, -1)}
                        onIncrease={() =>
                          itemEnCarrito
                            ? modificarCantidadCarrito('combo', combo.id, 1)
                            : agregarAlCarrito('combo', combo)
                        }
                      />
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Platos Individuales */}
        {categoriaActiva !== 'combos' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="h-6 w-1 rounded-full bg-amber-400" aria-hidden="true" />
              <h2 className="font-display text-xl sm:text-2xl font-black text-white">
                Nuestro menú
              </h2>
            </div>
            <span className="hidden text-xs text-neutral-400 min-[360px]:inline">
              {productosFiltrados.length} opciones disponibles
            </span>
          </div>

          {loadingMenu ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-72 animate-pulse rounded-3xl border border-neutral-800 bg-neutral-900/60"
                />
              ))}
            </div>
          ) : productosFiltrados.length === 0 && combosFiltrados.length === 0 ? (
            <div className="space-y-3 rounded-3xl border border-neutral-800 bg-neutral-900/60 p-12 text-center text-neutral-400">
              <Search size={32} className="mx-auto text-neutral-500" />
              <p className="text-sm font-semibold text-white">No encontramos platos con ese criterio</p>
              <p className="text-xs text-neutral-400">Prueba con otra palabra o selecciona otra categoría.</p>
              {contarFiltrosDieteticosActivos(filtroDietetico) > 0 && (
                <button
                  type="button"
                  onClick={() => setFiltroDietetico(FILTRO_DIETETICO_VACIO)}
                  className="mx-auto inline-flex min-h-[44px] items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/25 transition-colors"
                >
                  Quitar filtros de dieta
                </button>
              )}
            </div>
          ) : productosFiltrados.length > 0 ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {productosFiltrados.map((producto, index) => {
                const catTag = getCategoryTag(producto.nombre);
                const evaluacion86 = evaluarDisponibilidadItem86(producto, ahoraStorefront);
                const cantidadProdCarrito =
                  carrito.find(
                    (item) => item.tipo === 'producto' && item.referenciaId === producto.id
                  )?.cantidad ?? 0;
                // Las dos primeras tarjetas suelen estar en el primer viewport móvil.
                const imageLoading = index < 2 ? 'eager' : 'lazy';
                const imagenAMostrar =
                  getGourmetImage(producto.nombre, producto.imagenUrl) ||
                  categoriasDB.find(
                    (c) => c.nombre.toLowerCase().trim() === producto.categoria?.toLowerCase().trim()
                  )?.imagenUrl;

                return (
                  <div
                    key={producto.id}
                    className={`group flex min-h-full flex-col justify-between overflow-hidden rounded-3xl border bg-neutral-900/80 p-4 shadow-xl backdrop-blur-sm transition-all duration-300 ${
                      evaluacion86.agotado86
                        ? 'border-red-900/50 opacity-75'
                        : 'border-neutral-800/90 hover:-translate-y-1 hover:border-amber-500/50 hover:bg-neutral-900 hover:shadow-[0_16px_40px_rgba(245,158,11,0.12)]'
                    }`}
                  >
                    <div>
                      {/* Imagen Real o Gourmet */}
                      {imagenAMostrar ? (
                        <div className="relative mb-4 h-48 overflow-hidden rounded-2xl bg-neutral-950">
                          <img
                            src={imagenAMostrar}
                            srcSet={getGourmetImageSrcSet(imagenAMostrar)}
                            sizes={GOURMET_CARD_SIZES}
                            alt={producto.nombre}
                            width="320"
                            height="288"
                            loading={imageLoading}
                            decoding="async"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                          />
                          {producto.destacado && (
                            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-amber-500 text-neutral-950 font-black text-[11px] shadow-lg tracking-wider">
                              RECOMENDADO
                            </span>
                          )}
                          <span
                            className={`absolute bottom-3 left-3 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-lg border font-bold backdrop-blur-md bg-black/60 ${catTag.tagColor}`}
                          >
                            {catTag.label}
                          </span>
                        </div>
                      ) : (
                        <div className="mb-4 flex h-36 flex-col items-center justify-center rounded-2xl border border-neutral-800 bg-neutral-950 p-2 text-center">
                          <span
                            className={`text-[9px] uppercase tracking-wider px-2 py-0.5 rounded border font-bold ${catTag.tagColor}`}
                          >
                            {catTag.label}
                          </span>
                          <span className="text-[10px] text-neutral-500 mt-1 font-medium">
                            La Parada
                          </span>
                        </div>
                      )}

                      <h3 className="line-clamp-2 font-display text-lg font-black text-white transition-colors group-hover:text-amber-400">
                        {producto.nombre}
                      </h3>
                      {producto.descripcion && (
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-neutral-400">
                          {producto.descripcion}
                        </p>
                      )}
                      <BadgesDieteticos
                        perfil={perfilDieteticoLookup.get(producto.id)}
                        mostrarNutricion
                        className="mt-2"
                      />
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <BadgeEspecialDelDia evaluacion={evaluacion86} />
                        <Badge86Estado evaluacion={evaluacion86} />
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-neutral-800/80 pt-3">
                      <span className="font-display text-xl font-black text-amber-400">
                        {formatCOP(producto.precio)}
                      </span>

                      <MenuItemQuantityControl
                        itemName={producto.nombre}
                        quantity={cantidadProdCarrito}
                        disabled={!evaluacion86.puedePedirsePublico}
                        disabledLabel={evaluacion86.agotado86 ? '86 · Agotado' : 'No disponible'}
                        disableIncrease={
                          evaluacion86.maxPedible !== null &&
                          cantidadProdCarrito >= evaluacion86.maxPedible
                        }
                        onDecrease={() =>
                          modificarCantidadCarrito('producto', producto.id, -1)
                        }
                        onIncrease={() => agregarAlCarrito('producto', producto)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
        )}

        {categoriaActiva === 'combos' && !loadingMenu && combosFiltrados.length === 0 && (
          <div className="space-y-3 rounded-3xl border border-neutral-800 bg-neutral-900/60 p-12 text-center text-neutral-400">
            <Search size={32} className="mx-auto text-neutral-500" />
            <p className="text-sm font-semibold text-white">
              No encontramos combos con ese criterio
            </p>
            <p className="text-xs text-neutral-400">Prueba con otra palabra o limpia la búsqueda.</p>
          </div>
        )}

            </div>

            <aside
              id="pedido-resumen"
              aria-label="Resumen del pedido"
              className="sticky top-[9.5rem] hidden overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-900/90 shadow-2xl backdrop-blur-sm xl:block"
            >
              <div className="flex items-start justify-between bg-neutral-950 border-b border-neutral-800 px-5 py-4 text-white">
                <div>
                  <p className="mb-1 text-xs font-bold uppercase tracking-[0.16em] text-amber-400">
                    Pedido en curso
                  </p>
                  <h2 className="font-display text-xl font-black">Tu ticket</h2>
                </div>
                <span className="rounded-full bg-amber-500 px-2.5 py-1 text-xs font-black text-neutral-950">
                  {totalItemsCarrito}
                </span>
              </div>

              {carrito.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                    <ShoppingCart size={24} aria-hidden="true" />
                  </div>
                  <p className="font-display text-base font-black text-white">
                    Tu pedido empieza aquí
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-neutral-400">
                    Agrega un plato y podrás ajustar la cantidad sin salir del menú.
                  </p>
                </div>
              ) : (
                <>
                  <div className="max-h-[42vh] space-y-4 overflow-y-auto px-5 py-5">
                    {carrito.map((item) => {
                      const resumenElecciones = formatearResumenCortoEleccionesCombo(
                        item.eleccionesCombo
                      );
                      const comboPersonalizableRef =
                        item.tipo === 'combo'
                          ? combos.find(
                              (c) => c.id === item.referenciaId && esComboPersonalizable(c)
                            )
                          : undefined;

                      return (
                      <div
                        key={`${item.tipo}-${item.referenciaId}`}
                        className="border-b border-dashed border-neutral-800 pb-4 last:border-0 last:pb-0"
                      >
                        <div className="mb-3 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-white">{item.nombre}</p>
                            <p className="mt-0.5 text-xs text-neutral-400">
                              {formatCOP(item.precioUnitario)} cada uno
                            </p>
                            {resumenElecciones && (
                              <p className="mt-1 text-[11px] font-medium text-amber-300">
                                {resumenElecciones}
                              </p>
                            )}
                            {comboPersonalizableRef && (
                              <button
                                type="button"
                                onClick={() =>
                                  abrirPersonalizadorComboStorefront(comboPersonalizableRef, item)
                                }
                                className="mt-1.5 inline-flex min-h-[44px] items-center rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20"
                              >
                                Cambiar opciones
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => eliminarDelCarrito(item.tipo, item.referenciaId)}
                            aria-label={`Eliminar ${item.nombre} del pedido`}
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-800 hover:text-red-400 transition-colors"
                          >
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <MenuItemQuantityControl
                            itemName={item.nombre}
                            quantity={item.cantidad}
                            onDecrease={() =>
                              modificarCantidadCarrito(item.tipo, item.referenciaId, -1)
                            }
                            onIncrease={() =>
                              modificarCantidadCarrito(item.tipo, item.referenciaId, 1)
                            }
                          />
                          <span className="font-display text-base font-black text-amber-400">
                            {formatCOP(item.subtotal)}
                          </span>
                        </div>
                      </div>
                      );
                    })}
                  </div>

                  <div className="border-t border-dashed border-neutral-800 bg-neutral-950/80 p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs uppercase tracking-wider text-neutral-400 font-medium">
                          Total estimado
                        </span>
                        <p className="text-[11px] text-neutral-500">
                          Entrega coordinada al confirmar
                        </p>
                      </div>
                      <span className="font-display text-2xl font-black text-amber-400">
                        {formatCOP(totalCarrito)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setModalCheckoutAbierto(true)}
                      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-neutral-950 font-black text-sm shadow-lg shadow-amber-500/20 transition-all hover:scale-[1.02] active:scale-95 cursor-pointer"
                    >
                      <span>Continuar al despacho</span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </div>
                </>
              )}
            </aside>
          </div>

        {/* 5. Sección de Confianza: Horarios, Cobertura y Métodos de Pago Reales */}
        <section className="rounded-3xl border border-neutral-800 bg-neutral-900/95 p-6 shadow-2xl sm:p-8">
          <div className="max-w-3xl mx-auto text-center space-y-2 mb-8">
            <h3 className="text-2xl sm:text-3xl font-display font-black text-white">
              Punto de Venta & Cobertura de Domicilios
            </h3>
            <p className="text-xs sm:text-sm text-neutral-400">
              Disfruta de la mejor comida rápida en nuestro punto físico o en la comodidad de tu casa.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Tarjeta 1: Horarios */}
            <div className="p-5 bg-neutral-950 rounded-2xl border border-neutral-800 space-y-3">
              <span className="block h-1 w-10 rounded-full bg-amber-400" aria-hidden="true" />
              <h4 className="font-display text-base font-black text-white">Horarios de Atención</h4>
              <ul className="text-xs text-neutral-300 space-y-1.5">
                <li className="flex justify-between">
                  <span className="text-neutral-400">Atención:</span>
                  <span className="font-semibold text-white">7:00 AM – 11:30 PM</span>
                </li>
                <li className="text-[11px] text-emerald-400 pt-1">
                  Abierto de Lunes a Domingo
                </li>
              </ul>
            </div>

            {/* Tarjeta 2: Tiempos & Cobertura */}
            <div className="p-5 bg-neutral-950 rounded-2xl border border-neutral-800 space-y-3">
              <span className="block h-1 w-10 rounded-full bg-emerald-400" aria-hidden="true" />
              <h4 className="font-display text-base font-black text-white">Tiempos & Entrega</h4>
              <ul className="text-xs text-neutral-300 space-y-1.5">
                <li className="flex justify-between">
                  <span className="text-neutral-400">Tiempo promedio:</span>
                  <span className="font-semibold text-emerald-400">25 a 35 minutos</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-neutral-400">Empaque:</span>
                  <span className="font-semibold text-white">Térmico & Sellado</span>
                </li>
                <li className="text-[11px] text-neutral-400 pt-1">
                  Cobertura en todo el perímetro urbano.
                </li>
              </ul>
            </div>

            {/* Tarjeta 3: Métodos de Pago */}
            <div className="p-5 bg-neutral-950 rounded-2xl border border-neutral-800 space-y-3">
              <span className="block h-1 w-10 rounded-full bg-sky-400" aria-hidden="true" />
              <h4 className="font-display text-base font-black text-white">Medios de Pago</h4>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
                  Efectivo
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/30 text-purple-300 text-[11px] font-bold">
                  Transferencia manual
                </span>
              </div>
            </div>
          </div>
        </section>
        </div>
      </main>

      {/* 6. Directorio Gastronómico y Vitrina de Planes SaaS */}
      {esInsignia && (
        <>
          <MarketplaceLocalesSection
            locales={localesMarketplace}
            cargando={cargandoMarketplace}
          />
          <VitrinaPlanesSaaSSection />
        </>
      )}

      {/* 6. Barra Flotante de Carrito en Móvil */}
      {totalItemsCarrito > 0 &&
        !carritoAbierto &&
        !modalCheckoutAbierto &&
        !pedidoExitoso &&
        !modalAuthAbierto &&
        !comboStorefrontModal &&
        !modalReservaAbierto &&
        !modalCotizacionEventoAbierto &&
        !modalCuentaCorrienteAbierto &&
        !modalBonoRegaloAbierto && (
        <div
          className="fixed left-4 right-4 z-40 mx-auto max-w-md animate-in slide-in-from-bottom duration-300 xl:hidden"
          style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <button
            onClick={() => setCarritoAbierto(true)}
            className="w-full p-4 rounded-2xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-sm flex items-center justify-between shadow-2xl shadow-amber-500/30 transition-all hover:scale-[1.02] active:scale-95 cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-neutral-950 text-amber-400 text-xs font-black">
                {totalItemsCarrito}
              </span>
              <span>Ver mi pedido</span>
            </div>
            <div className="flex items-center gap-1 font-display font-black text-base">
              <span>{formatCOP(totalCarrito)}</span>
              <ArrowRight size={18} />
            </div>
          </button>
        </div>
      )}

      {/* 8. Drawer de Carrito */}
      {carritoAbierto && (
        <StorefrontDialog
          labelledBy="cart-title"
          onClose={() => setCarritoAbierto(false)}
          returnFocusSelector="#storefront-cart-button"
          className="fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-sm"
        >
          <div className="flex h-[100dvh] w-full max-w-md flex-col border-l border-neutral-800 bg-neutral-950 p-5 shadow-2xl animate-in slide-in-from-right duration-200">
            <div className="flex min-h-0 flex-1 flex-col">
              {/* Header */}
              <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
                    <ShoppingCart size={18} />
                  </div>
                  <div>
                    <h3 id="cart-title" className="font-bold text-white font-display text-base">Tu Pedido</h3>
                    <p className="text-xs text-neutral-400">
                      {totalItemsCarrito} {totalItemsCarrito === 1 ? 'producto seleccionado' : 'productos seleccionados'}
                    </p>
                    <p className="sr-only" aria-live="polite" aria-atomic="true">
                      Subtotal actual {formatCOP(totalCarrito)}.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCarritoAbierto(false)}
                  aria-label="Cerrar pedido"
                  className="grid h-11 w-11 place-items-center rounded-xl text-neutral-400 transition-colors hover:bg-neutral-900 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Lista */}
              <div className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
                {carrito.length === 0 ? (
                  <div className="text-center py-16 text-neutral-500 text-xs space-y-2">
                    <ShoppingCart size={36} className="mx-auto text-neutral-600 mb-2" />
                    <p className="font-semibold text-white">Tu canasta está vacía</p>
                    <p className="text-neutral-400">Agrega tus platos favoritos del menú.</p>
                  </div>
                ) : (
                  carrito.map((item) => {
                    const resumenElecciones = formatearResumenCortoEleccionesCombo(
                      item.eleccionesCombo
                    );
                    const comboPersonalizableRef =
                      item.tipo === 'combo'
                        ? combos.find(
                            (c) => c.id === item.referenciaId && esComboPersonalizable(c)
                          )
                        : undefined;

                    return (
                    <div
                      key={`${item.tipo}-${item.referenciaId}`}
                      className="flex flex-col gap-2 rounded-2xl border border-neutral-800 bg-neutral-900 p-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-xs text-white truncate">{item.nombre}</p>
                          <p className="text-[11px] text-amber-400 font-bold mt-0.5">
                            {formatCOP(item.precioUnitario)} c/u
                          </p>
                        </div>

                        <MenuItemQuantityControl
                          itemName={item.nombre}
                          quantity={item.cantidad}
                          onDecrease={() =>
                            modificarCantidadCarrito(item.tipo, item.referenciaId, -1)
                          }
                          onIncrease={() =>
                            modificarCantidadCarrito(item.tipo, item.referenciaId, 1)
                          }
                        />

                        <button
                          type="button"
                          onClick={() => eliminarDelCarrito(item.tipo, item.referenciaId)}
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-neutral-400 hover:bg-red-950/40 hover:text-red-400"
                          title="Eliminar"
                          aria-label={`Eliminar ${item.nombre} del pedido`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      {resumenElecciones && (
                        <p className="text-[11px] font-medium text-amber-300">
                          {resumenElecciones}
                        </p>
                      )}

                      {comboPersonalizableRef && (
                        <button
                          type="button"
                          onClick={() =>
                            abrirPersonalizadorComboStorefront(comboPersonalizableRef, item)
                          }
                          className="min-h-[44px] w-full rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
                        >
                          Cambiar opciones
                        </button>
                      )}
                    </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Footer Carrito */}
            {carrito.length > 0 && (
              <div className="shrink-0 space-y-3 border-t border-neutral-800 pt-4">
                <div className="space-y-1.5 text-xs text-neutral-400 bg-neutral-900 p-3 rounded-2xl border border-neutral-800">
                  <div className="flex justify-between">
                    <span>Subtotal de productos:</span>
                    <span className="font-semibold text-white">{formatCOP(totalCarrito)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Entrega a domicilio:</span>
                    <span className="font-semibold text-emerald-400">Por confirmar</span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-white pt-2 border-t border-neutral-800">
                    <span>Subtotal estimado:</span>
                    <span className="text-amber-400 font-display text-lg">
                      {formatCOP(totalCarrito)}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setCarritoAbierto(false);
                    setModalCheckoutAbierto(true);
                  }}
                  className="w-full py-3.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-sm flex items-center justify-center gap-2 shadow-xl active:scale-95 transition-all cursor-pointer"
                >
                  <span>Continuar con los Datos de Entrega</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            )}
          </div>
        </StorefrontDialog>
      )}

      {/* 9. Modal de Checkout */}
      {modalCheckoutAbierto && (
        <StorefrontDialog
          labelledBy="checkout-title"
          onClose={() => setModalCheckoutAbierto(false)}
          returnFocusSelector="#storefront-cart-button"
          canClose={!cargandoPedido}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto overscroll-contain rounded-3xl border border-neutral-800 bg-neutral-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 id="checkout-title" className="font-bold text-white font-display text-base flex items-center gap-2">
                <MapPin size={18} className="text-amber-400" />
                Datos de Entrega
              </h3>
              <button
                type="button"
                onClick={() => setModalCheckoutAbierto(false)}
                disabled={cargandoPedido}
                aria-label="Cerrar datos de entrega"
                className="grid h-11 w-11 place-items-center rounded-xl text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmarPedido} aria-busy={cargandoPedido}>
              <fieldset disabled={cargandoPedido} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Tu Nombre Completo"
                  autoComplete="name"
                  value={nombreCliente}
                  onChange={(e) => setNombreCliente(e.target.value)}
                  placeholder="Ej: Laura Gómez"
                  required
                />
                <Input
                  label="Teléfono WhatsApp"
                  autoComplete="tel"
                  inputMode="tel"
                  value={telefonoCliente}
                  onChange={(e) => setTelefonoCliente(e.target.value)}
                  placeholder="Ej: 3001234567"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Dirección de Entrega"
                  autoComplete="street-address"
                  value={direccionCliente}
                  onChange={(e) => setDireccionCliente(e.target.value)}
                  placeholder="Ej: Calle 45 # 12-34"
                  required
                />
                <Input
                  label="Barrio"
                  autoComplete="address-level3"
                  list="storefront-barrios-datalist"
                  value={barrioCliente}
                  onChange={(e) => setBarrioCliente(e.target.value)}
                  placeholder="Ej: Centro / Floresta"
                  required
                />
              </div>

              <datalist id="storefront-barrios-datalist">
                {barriosDisponibles.map((item) => (
                  <option key={item.barrio} value={item.barrio}>
                    {item.zonaNombre} · {formatCOP(item.tarifaEnvio)}
                  </option>
                ))}
              </datalist>

              <Input
                label="Instrucciones para el domiciliario (Opcional)"
                value={notasCliente}
                onChange={(e) => setNotasCliente(e.target.value)}
                placeholder="Ej: Apto 302, timbre blanco, sin cebolla"
              />

              {salsasCasaSeleccionadas.length > 0 && (
                <div
                  data-testid="badge-salsas-casa-checkout"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-amber-300">Salsas artesanales incluidas: </span>
                    <span>{salsasCasaSeleccionadas.join(', ')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setModalCheckoutAbierto(false);
                      setModalPreparacionesAbierto(true);
                    }}
                    className="min-h-[36px] shrink-0 rounded-lg border border-amber-400/40 bg-neutral-950 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-neutral-900"
                  >
                    Editar
                  </button>
                </div>
              )}

              {/* Selector de Método de Pago */}
              <fieldset className="space-y-1.5 pt-2">
                <legend className="text-xs font-semibold text-neutral-300">
                  Método de Pago Preferido
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  <label
                    className={`flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border p-2.5 text-xs font-semibold transition-all focus-within:ring-2 focus-within:ring-amber-300 ${
                      metodoPago === 'efectivo'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="metodo-pago"
                      value="efectivo"
                      checked={metodoPago === 'efectivo'}
                      onChange={() => setMetodoPago('efectivo')}
                      className="sr-only"
                    />
                    <Banknote size={16} aria-hidden="true" />
                    <span>Efectivo</span>
                  </label>

                  <label
                    className={`flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border p-2.5 text-xs font-semibold transition-all focus-within:ring-2 focus-within:ring-purple-300 ${
                      metodoPago === 'transferencia'
                        ? 'bg-purple-500/20 border-purple-400 text-purple-300 font-bold'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="metodo-pago"
                      disabled={!transferenciaHabilitada}
                      value="transferencia"
                      checked={metodoPago === 'transferencia'}
                      onChange={() => setMetodoPago('transferencia')}
                      className="sr-only"
                    />
                    <Send size={16} aria-hidden="true" />
                    <span>Transferencia manual</span>
                    {!transferenciaHabilitada && <span className="text-xs">No disponible</span>}
                  </label>

                </div>
              </fieldset>

              {metodoPago === 'efectivo' && (
                <Input
                  label="¿Con cuánto pagas? (valor completo en pesos)"
                  type="number"
                  inputMode="numeric"
                  min={totalCheckout}
                  value={pagaConCuanto}
                  onChange={(e) => setPagaConCuanto(e.target.value)}
                  placeholder="Ej: 50000"
                />
              )}

              {metodoPago === 'transferencia' && (
                <div className="p-3.5 bg-neutral-950 rounded-2xl border border-purple-500/30 text-xs space-y-1 text-neutral-300">
                  <p className="font-bold text-white flex items-center gap-1">
                    Transferencia coordinada manualmente
                  </p>
                  <p className="text-[11px] text-neutral-400 pt-1">
                    El negocio confirmará directamente los datos y el comprobante. La aplicación
                    no procesa el pago ni redirige a plataformas externas.
                  </p>
                </div>
              )}

              {/* Cupón Promocional o Código de Descuento */}
              <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-3 space-y-2">
                <label
                  htmlFor="cupon-storefront-input"
                  className="text-xs font-semibold text-neutral-300 flex items-center gap-1.5"
                >
                  <Ticket className="h-4 w-4 text-amber-400" /> ¿Tienes un cupón de descuento?
                </label>
                <div className="flex gap-2">
                  <input
                    id="cupon-storefront-input"
                    type="text"
                    value={codigoCuponInput}
                    onChange={(e) => {
                      setCodigoCuponInput(e.target.value.toUpperCase());
                      setAplicarCupon(false);
                    }}
                    placeholder="Ej: PARADA20"
                    className="flex-1 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs font-mono uppercase font-bold tracking-wider text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!codigoCuponInput.trim()) return;
                      const res = evaluarCupon();
                      setAplicarCupon(true);
                      if (res.valido) {
                        createToast(`¡Cupón ${codigoCuponInput.toUpperCase()} aplicado con éxito!`, 'success');
                      } else {
                        createToast(res.error || 'Cupón inválido', 'error');
                      }
                    }}
                    disabled={!codigoCuponInput.trim() || cargandoPedido}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-xs transition disabled:opacity-50"
                  >
                    Aplicar
                  </button>
                </div>
                {cuponValidado && (
                  <p
                    className={`text-[11px] font-medium pt-1 ${
                      cuponValidado.valido ? 'text-emerald-400 font-bold' : 'text-red-400'
                    }`}
                  >
                    {cuponValidado.valido
                      ? `✓ Descuento de ${formatCOP(cuponValidado.descuentoCOP)} aplicado a tu pedido`
                      : `✗ ${cuponValidado.error}`}
                  </p>
                )}
              </div>

              <div className="space-y-2 rounded-2xl border border-neutral-800 bg-neutral-950 p-3.5 text-sm text-white">
                <div className="flex items-center justify-between font-bold">
                  <span>Subtotal de productos:</span>
                  <span className={`font-display text-lg font-black ${cuponValidado?.valido ? 'text-neutral-400 line-through' : 'text-amber-400'}`}>
                    {formatCOP(totalCarrito)}
                  </span>
                </div>
                {cuponValidado?.valido && (
                  <>
                    <div className="flex items-center justify-between font-semibold text-xs text-emerald-400">
                      <span>Cupón ({cuponValidado.promocion?.codigoCupon || codigoCuponInput}):</span>
                      <span>-{formatCOP(cuponValidado.descuentoCOP)}</span>
                    </div>

                  </>
                )}
                <div data-testid="storefront-zona-domicilio-info" className="border-t border-neutral-800 pt-2 text-xs">
                  {tieneTarifario ? <>
                    <div className="flex justify-between gap-2">
                      <span><Bike size={14} className="inline" /> {resolucionTarifaStorefront.zona?.nombre || 'Tarifa estándar de cobertura'}</span>
                      <span>{resolucionTarifaStorefront.esEnvioGratis ? '¡Envío GRATIS!' : formatCOP(resolucionTarifaStorefront.tarifaEnvio)}</span>
                    </div>
                    <p>Tiempo estimado: ~{resolucionTarifaStorefront.tiempoEstimadoMin} min</p>
                    {inferiorMinimo && <p role="alert">Compra mínima después de descuentos: {formatCOP(resolucionTarifaStorefront.pedidoMinimo)}</p>}
                  </> : <p>Envío por confirmar con el negocio, no incluido en el total.</p>}
                </div>
                <div className="flex justify-between font-bold">
                  <span>{tieneTarifario ? 'Total con envío' : 'Total sin envío'}</span>
                  <span>{formatCOP(totalCheckout)}</span>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-neutral-200">
                <input
                  type="checkbox"
                  key={String(tieneTarifario) + totalCheckout}
                  required
                  className="mt-0.5 h-5 w-5 shrink-0 accent-amber-400"
                />
                <span>
                  Confirmo el importe de {formatCOP(totalCheckout)}{tieneTarifario ? ' con envío incluido.' : ' sin incluir el envío pendiente de confirmar.'}
                </span>
              </label>

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={cargandoPedido}
                  onClick={() => {
                    setModalCheckoutAbierto(false);
                    setCarritoAbierto(true);
                  }}
                  className="flex-1 text-xs"
                >
                  Volver
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={cargandoPedido}
                  disabled={cargandoPedido || inferiorMinimo || totalCheckout <= 0 || (metodoPago === 'transferencia' && !transferenciaHabilitada) || (aplicarCupon && !cuponValidado?.valido)}
                  className="flex-1 text-xs font-bold bg-amber-500 text-neutral-950 hover:bg-amber-400"
                >
                  Enviar pedido
                </Button>
              </div>
              </fieldset>
            </form>
          </div>
        </StorefrontDialog>
      )}

      {/* 10. Modal de Pedido Exitoso */}
      {pedidoExitoso && (
        <StorefrontDialog
          labelledBy="success-title"
          onClose={() => setPedidoExitoso(null)}
          returnFocusSelector="#menu-search"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-4">
            <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-500/40">
              <CheckCircle2 size={36} />
            </div>
            <h3 id="success-title" className="text-2xl font-black font-display text-white">
              ¡Pedido recibido!
            </h3>
            <p className="text-xs text-neutral-300">
              <strong>{nombreTienda}</strong> recibió tu pedido. {pedidoExitoso.envioIncluido
                ? 'El importe incluye el envío.'
                : 'El negocio te confirmará el costo del envío antes de despacharlo.'}
            </p>

            <div className="p-4 bg-neutral-950 rounded-2xl border border-neutral-800 space-y-1">
              <span className="text-[10px] text-neutral-500 uppercase tracking-wider block">
                Código de Orden
              </span>
              <span className="text-2xl font-black font-mono text-amber-400">
                {pedidoExitoso.id}
              </span>
              <p className="text-xs text-neutral-400 mt-1">
                {pedidoExitoso.envioIncluido ? 'Total con envío' : 'Total sin envío'} <strong>{formatCOP(pedidoExitoso.total)}</strong>
              </p>
            </div>

            {pedidoExitoso.rastreoToken && (
              <Link
                to={`/rastreo/${pedidoExitoso.rastreoToken}`}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl font-bold text-xs bg-amber-500 text-neutral-950 hover:bg-amber-400 transition-colors flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20"
              >
                <Bike size={16} />
                <span>Rastrear mi pedido en vivo</span>
              </Link>
            )}

            <Button
              fullWidth
              variant={pedidoExitoso.rastreoToken ? 'secondary' : 'primary'}
              onClick={() => setPedidoExitoso(null)}
              className={
                pedidoExitoso.rastreoToken
                  ? 'text-xs font-semibold text-neutral-300 border border-neutral-700 hover:bg-neutral-800'
                  : 'text-xs font-bold bg-amber-500 text-neutral-950 hover:bg-amber-400'
              }
            >
              Hacer otro pedido
            </Button>
          </div>
        </StorefrontDialog>
      )}

      {/* 11. Modal de Auth */}
      {modalAuthAbierto && (
        <StorefrontDialog
          labelledBy="auth-title"
          onClose={() => setModalAuthAbierto(false)}
          returnFocusSelector="#storefront-auth-button"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-3xl border border-neutral-800 bg-neutral-900 p-6 shadow-2xl sm:p-8">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 id="auth-title" className="font-bold text-white font-display text-base flex items-center gap-2">
                <User size={18} className="text-amber-400" />
                {modoAuth === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta'}
              </h3>
              <button
                type="button"
                onClick={() => setModalAuthAbierto(false)}
                aria-label="Cerrar acceso de cliente"
                className="grid h-11 w-11 place-items-center rounded-xl text-neutral-400 hover:bg-neutral-800 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {modoAuth === 'registro' && (
                <Input
                  label="Nombre Completo"
                  value={nombreAuth}
                  onChange={(e) => setNombreAuth(e.target.value)}
                  placeholder="Tu nombre"
                  required
                />
              )}

              <Input
                label="Correo Electrónico"
                type="email"
                value={emailAuth}
                onChange={(e) => setEmailAuth(e.target.value)}
                placeholder="tu@email.com"
                required
              />

              <Input
                label="Contraseña"
                type="password"
                value={passwordAuth}
                onChange={(e) => setPasswordAuth(e.target.value)}
                placeholder="••••••••"
                required
              />

              {errorAuth && (
                <p className="text-xs text-red-400 p-2.5 bg-red-950/40 rounded-xl border border-red-900/50">
                  {errorAuth}
                </p>
              )}

              <Button
                type="submit"
                fullWidth
                variant="primary"
                loading={cargandoAuth}
                disabled={cargandoAuth}
                className="text-xs font-bold bg-amber-500 text-neutral-950 hover:bg-amber-400"
              >
                {modoAuth === 'login' ? 'Iniciar Sesión' : 'Registrarme'}
              </Button>
            </form>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-neutral-800"></div>
              <span className="flex-shrink mx-3 text-[11px] text-neutral-500 uppercase tracking-wider font-semibold">
                o también
              </span>
              <div className="flex-grow border-t border-neutral-800"></div>
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={cargandoAuth}
              className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-white text-xs font-semibold transition-all shadow-md active:scale-[0.99] cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>Continuar con Google</span>
            </button>

            <div className="text-center pt-2 border-t border-neutral-800">
              {modoAuth === 'login' ? (
                <p className="text-xs text-neutral-400">
                  ¿No tienes cuenta aún?{' '}
                  <button
                    onClick={() => setModoAuth('registro')}
                    className="text-amber-400 font-semibold hover:underline"
                  >
                    Crear una cuenta
                  </button>
                </p>
              ) : (
                <p className="text-xs text-neutral-400">
                  ¿Ya tienes cuenta?{' '}
                  <button
                    onClick={() => setModoAuth('login')}
                    className="text-amber-400 font-semibold hover:underline"
                  >
                    Iniciar sesión
                  </button>
                </p>
              )}
            </div>
          </div>
        </StorefrontDialog>
      )}

      {/* 12. Footer */}
      <footer className="border-t border-neutral-800 bg-neutral-950 py-10 mt-16 text-center text-xs text-neutral-500 space-y-3">
        <div className="flex justify-center items-center gap-2.5">
          {esInsignia || !negocioActual?.logoUrl ? (
            <img
              src="/logo-96.jpg"
              alt={nombreTienda}
              width="96"
              height="96"
              loading="lazy"
              decoding="async"
              className="w-7 h-7 rounded-full border border-amber-500/40 object-cover"
            />
          ) : (
            <img
              src={negocioActual.logoUrl}
              alt={nombreTienda}
              width="96"
              height="96"
              loading="lazy"
              decoding="async"
              className="w-7 h-7 rounded-full border border-amber-500/40 object-cover"
            />
          )}
          <span className="font-display font-black text-amber-400 text-sm">{nombreTienda}</span>
          <span>•</span>
          <span className="text-neutral-400">
            {esInsignia ? 'Sabores que te acompañan © 2026' : 'Tienda en Línea © 2026'}
          </span>
        </div>
        <p className="max-w-md mx-auto text-neutral-400 text-[11px]">
          {esInsignia ? (
            'Comida rápida artesanal & tradicional. Domicilios en toda la ciudad.'
          ) : (
            <>
              {negocioActual?.direccion ? `${negocioActual.direccion} • ` : ''}
              Menú digital operado sobre la plataforma{' '}
              <Link to="/" className="text-amber-400 hover:underline">
                La Parada SaaS
              </Link>
            </>
          )}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setModalGarantiaAbierto(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20"
          >
            <ShieldCheck size={14} aria-hidden="true" />
            <span>Garantía de Frescura 100% &amp; Reposición</span>
          </button>
          <button
            type="button"
            onClick={() => setModalCotizacionEventoAbierto(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20"
          >
            <Briefcase size={14} aria-hidden="true" />
            <span>Cotizar Evento / Catering</span>
          </button>
          <button
            type="button"
            onClick={() => setModalCuentaCorrienteAbierto(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/20"
          >
            <Wallet size={14} aria-hidden="true" />
            <span>Cuenta Corriente / Convenio</span>
          </button>
          <button
            type="button"
            onClick={() => setModalBonoRegaloAbierto(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20"
          >
            <Gift size={14} aria-hidden="true" />
            <span>Bonos de Regalo &amp; Prepago</span>
          </button>
        </div>
      </footer>

      {/* Modal de Arma tu Combo Storefront */}
      <ArmaTuComboModal
        combo={comboStorefrontModal}
        isOpen={Boolean(comboStorefrontModal)}
        productos={productos}
        initialItem={comboItemStorefrontEditando}
        modoStorefront
        onClose={() => {
          setComboStorefrontModal(null);
          setComboItemStorefrontEditando(null);
        }}
        onConfirm={handleConfirmarComboStorefront}
      />

      {modalReservaAbierto && (
        <Suspense fallback={null}>
          <StorefrontReservaModal
            isOpen={modalReservaAbierto}
            onClose={() => setModalReservaAbierto(false)}
            negocioId={activeNegocioId}
            negocioNombre={nombreTienda}
            negocioTelefono={negocioActual?.telefono}
          />
        </Suspense>
      )}

      {modalPreparacionesAbierto && (
        <Suspense fallback={null}>
          <StorefrontPreparacionesCasaModal
            isOpen={modalPreparacionesAbierto}
            onClose={() => setModalPreparacionesAbierto(false)}
            negocioNombre={nombreTienda}
            notasActuales={notasCliente}
            salsasIniciales={salsasCasaSeleccionadas}
            onAplicarSalsasAPedido={(nuevasNotas, salsasSeleccionadas) => {
              setNotasCliente(nuevasNotas);
              setSalsasCasaSeleccionadas(salsasSeleccionadas);
            }}
          />
        </Suspense>
      )}

      {modalGarantiaAbierto && (
        <Suspense fallback={null}>
          <StorefrontGarantiaReposicionModal
            isOpen={modalGarantiaAbierto}
            onClose={() => setModalGarantiaAbierto(false)}
            negocioNombre={nombreTienda}
            negocioTelefono={negocioActual?.telefono}
            productos={productos}
            combos={combos}
          />
        </Suspense>
      )}

      {modalCotizacionEventoAbierto && (
        <Suspense fallback={null}>
          <StorefrontCotizacionEventoModal
            isOpen={modalCotizacionEventoAbierto}
            onClose={() => setModalCotizacionEventoAbierto(false)}
            negocioNombre={nombreTienda}
            negocioTelefono={negocioActual?.telefono}
            productos={productos}
            combos={combos}
          />
        </Suspense>
      )}

      {modalCuentaCorrienteAbierto && (
        <Suspense fallback={null}>
          <StorefrontCuentaCorrienteModal
            isOpen={modalCuentaCorrienteAbierto}
            onClose={() => setModalCuentaCorrienteAbierto(false)}
            negocioNombre={nombreTienda}
            negocioTelefono={negocioActual?.telefono}
          />
        </Suspense>
      )}

      {modalBonoRegaloAbierto && (
        <Suspense fallback={null}>
          <StorefrontBonoRegaloModal
            isOpen={modalBonoRegaloAbierto}
            onClose={() => setModalBonoRegaloAbierto(false)}
            negocioNombre={nombreTienda}
            negocioTelefono={negocioActual?.telefono}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <LiveChatWidget
          negocioId={activeNegocioId}
          negocioNombre={nombreTienda}
          productos={productos}
          combos={combos}
          telefono={negocioActual?.telefono}
          direccion={negocioActual?.direccion}
          ciudad={negocioActual?.ciudad}
          suscripcionValida={negocioActual?.estado === 'activo'}
          cuotaRestante={
            negocioActual?.cuotaRespuestasIA !== undefined
              ? Math.max(0, negocioActual.cuotaRespuestasIA - (negocioActual.respuestasIAUsadas || 0))
              : 1000
          }
        />
      </Suspense>
    </div>
  );
}

export default LandingTiendaPage;
