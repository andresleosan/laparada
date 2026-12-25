// src/components/pos/Carrito.tsx
import { useId, useState, useEffect, useMemo } from 'react';
import type { ChangeEventHandler, Dispatch, SetStateAction } from 'react';
import { AlertTriangle, Bike, Briefcase, Camera, CheckCircle2, Clock, CreditCard, ShoppingCart, Sparkles, Tag, Trash2, UtensilsCrossed, X } from 'lucide-react';
import type {
  AlergiasComensal,
  BonoPrepago,
  Cliente,
  Combo,
  ConfiguracionZonasDomicilio,
  CuentaCorriente,
  Insumo,
  ItemVenta,
  MetodoPago,
  Producto,
  TipoEntrega,
  TiqueteraDigital,
} from '@/types';
import {
  RedimirTiqueteraSelector,
  type SeleccionRedencionTiquetera,
} from '@/components/tiqueteras/RedimirTiqueteraSelector';
import {
  ALERGIAS_COMENSAL_VACIAS,
  AlergiasComensalPanel,
  type AlergiasComensalValor,
} from '@/components/dieta/AlergiasComensalPanel';
import {
  construirLookupPerfilDietetico,
  detectarConflictosAlergia,
  formatearAlergenos,
  sanitizarAlergiasComensal,
} from '@/utils/alergenosUtils';
import { evaluarDisponibilidadCupo } from '@/utils/carteraUtils';
import { evaluarRedencionBono } from '@/utils/bonosUtils';
import { RedimirBonoSelector, type SeleccionRedencionBono } from '@/components/bonos/RedimirBonoSelector';
import type { DescuentoAplicado } from '@/types/descuento';
import type { Promocion } from '@/types/promocion';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { ValoresRapidos } from '@/components/ui/ValoresRapidos';
import { ControladorCarrito } from './ControladorCarrito';
import { ClienteSelectorPOS } from './ClienteSelectorPOS';
import { ModificadorItemModal } from './ModificadorItemModal';
import { AplicarDescuentoModal } from './AplicarDescuentoModal';
import { PromocionBadgeBanner } from '@/components/promociones/PromocionBadgeBanner';
import { formatCOP } from '@/utils/formatCOP';
import { verificarStockSuficiente } from '@/utils/recetasEscandallo';
import { estaPromocionVigente } from '@/utils/promocionesUtils';
import {
  getConfiguracionZonasDefault,
  listarBarriosDisponibles,
  resolverTarifaPorBarrio,
} from '@/utils/despachoDomiciliosUtils';
import {
  calcularSubtotal,
  calcularCambio,
  esMontoSuficiente,
} from '@/utils/carritoUtils';
import { esComboPersonalizable } from '@/utils/combosPersonalizablesUtils';
import {
  calcularPropina,
  formatearModificadoresYNotas,
  type OpcionPropina,
} from '@/utils/propinasYModificadores';
import {
  calcularDescuento,
  calcularTotalesConDescuentoYPropina,
} from '@/utils/descuentosUtils';
import { calcularTiempoObjetivoItems } from '@/utils/estacionesCocinaUtils';
import { calcularCostoEmpaquesPedido } from '@/utils/empaquesUtils';
import type { CanalEmpaque } from '@/types';

interface CarritoProps {
  transferenciaActiva?: boolean;
  items: ItemVenta[];
  onActualizarItems: Dispatch<SetStateAction<ItemVenta[]>>;
  onRegistrarVenta: (
    metodoPago: MetodoPago,
    tipoEntrega: TipoEntrega,
    montoRecibido?: number,
    clienteNombre?: string,
    clienteApellido?: string,
    clienteTelefono?: string,
    direccion?: string,
    barrio?: string,
    fotoTransferencia?: File | null,
    propina?: number,
    subtotal?: number,
    descuento?: number,
    descuentoMotivo?: string,
    promocionId?: string,
    codigoCupon?: string,
    envioInfo?: {
      costoEnvio?: number;
      zonaDomicilioNombre?: string;
      tiempoEstimadoMin?: number;
      tipoServicio?: CanalEmpaque;
      costoEmpaque?: number;
      alergiasComensal?: AlergiasComensal;
    }
  ) => Promise<void>;
  loading?: boolean;
  clientes?: Cliente[];
  clienteSeleccionado?: Cliente | null;
  onSeleccionarCliente?: (cliente: Cliente | null) => void;
  onCargarLoDeSiempre?: (items: ItemVenta[]) => void;
  onCanjearRecompensa?: (clienteId: string) => Promise<void>;
  productos?: Producto[];
  combos?: Combo[];
  insumos?: Insumo[];
  promociones?: Promocion[];
  configZonasDomicilio?: ConfiguracionZonasDomicilio;
  onEditarComboPersonalizado?: (item: ItemVenta, combo: Combo, itemIndex: number) => void;
  onGuardarComoCotizacion?: (prefill: {
    clienteNombre?: string;
    clienteTelefono?: string;
    direccionEvento?: string;
    barrioEvento?: string;
    items: ItemVenta[];
  }) => void;
  cuentaCorrienteCliente?: CuentaCorriente | null;
  onRegistrarConsumoCredito?: (params: {
    cuentaCorrienteId: string;
    subtotal: number;
    descuento?: number;
    descuentoMotivo?: string;
    propina?: number;
    total: number;
  }) => Promise<void>;
  bonos?: BonoPrepago[];
  onRegistrarVentaConBono?: (params: {
    bonoId: string;
    montoARedimir: number;
    metodoPagoExcedente: MetodoPago;
    fotoTransferencia?: File | null;
    clienteNombre?: string;
    clienteTelefono?: string;
    propina?: number;
    subtotal: number;
    descuento?: number;
    descuentoMotivo?: string;
    total: number;
    montoRecibido?: number;
    promocionId?: string;
  }) => Promise<void>;
  tiqueteras?: TiqueteraDigital[];
  onRegistrarVentaConTiquetera?: (params: {
    tiqueteraId: string;
    creditosARedimir: number;
    excedenteCOP: number;
    metodoPagoExcedente: MetodoPago;
    fotoTransferencia?: File | null;
    tipoEntrega: TipoEntrega;
    clienteNombre?: string;
    clienteTelefono?: string;
    direccion?: string;
    barrio?: string;
    montoRecibido?: number;
  }) => Promise<void>;
}

interface ComprobanteTransferenciaFieldProps {
  disabled?: boolean;
  previewFoto: string;
  onFileChange: ChangeEventHandler<HTMLInputElement>;
  onClear: () => void;
}

export function ComprobanteTransferenciaField({
  disabled = false,
  previewFoto,
  onFileChange,
  onClear,
}: ComprobanteTransferenciaFieldProps) {
  const generatedId = useId();
  const inputId = `comprobante-${generatedId.replace(/:/g, '')}`;

  return (
    <div className="space-y-2">
      <label
        htmlFor={inputId}
        className="flex items-center gap-2 text-sm font-medium text-neutral-700"
      >
        <Camera className="h-4 w-4" aria-hidden="true" />
        Foto de transferencia
      </label>
      <input
        id={inputId}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={onFileChange}
        disabled={disabled}
        className="w-full rounded-md border border-neutral-300 px-3 py-2 focus:border-gold-400 focus:outline-none"
      />
      {previewFoto && (
        <div className="relative h-32 w-full overflow-hidden rounded-md bg-neutral-100">
          <img
            src={previewFoto}
            alt="Comprobante de transferencia seleccionado"
            className="h-full w-full object-cover"
          />
          <button
            type="button"
            onClick={onClear}
            disabled={disabled}
            className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-red-600 text-white shadow-lg transition-colors hover:bg-red-700 disabled:opacity-50"
            aria-label="Quitar comprobante de transferencia"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

export function Carrito({
  transferenciaActiva = false,
  items,
  onActualizarItems,
  onRegistrarVenta,
  loading = false,
  clientes = [],
  clienteSeleccionado = null,
  onSeleccionarCliente,
  onCargarLoDeSiempre,
  onCanjearRecompensa,
  productos = [],
  combos = [],
  insumos = [],
  promociones = [],
  configZonasDomicilio,
  onEditarComboPersonalizado,
  onGuardarComoCotizacion,
  cuentaCorrienteCliente = null,
  onRegistrarConsumoCredito,
  bonos = [],
  onRegistrarVentaConBono,
  tiqueteras = [],
  onRegistrarVentaConTiquetera,
}: CarritoProps) {
  const barriosDatalistId = `barrios-${useId().replace(/:/g, '')}`;
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [tipoEntrega, setTipoEntrega] = useState<TipoEntrega>('mostrador');
  const [canalMostrador, setCanalMostrador] = useState<'salon' | 'para_llevar'>('salon');
  const [montoRecibido, setMontoRecibido] = useState('');
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteApellido, setClienteApellido] = useState('');
  const [clienteTelefono, setClienteTelefono] = useState('');
  const [direccion, setDireccion] = useState('');
  const [barrio, setBarrio] = useState('');
  const [incluirCostoEnvio, setIncluirCostoEnvio] = useState(false);
  const [tarifaManual, setTarifaManual] = useState('');
  const [fotoTransferencia, setFotoTransferencia] = useState<File | null>(null);
  const [previewFoto, setPreviewFoto] = useState<string>('');
  const [error, setError] = useState('');

  // Control de Propina Sugerida
  const [opcionPropina, setOpcionPropina] = useState<OpcionPropina>(0);
  const [propinaLibre, setPropinaLibre] = useState<string>('');

  // Alergias del comensal
  const [alergiasComensal, setAlergiasComensal] = useState<AlergiasComensalValor>(
    ALERGIAS_COMENSAL_VACIAS
  );

  // Control de Descuento y Cortesía
  const [descuentoAplicado, setDescuentoAplicado] = useState<DescuentoAplicado | null>(null);
  const [modalDescuentoOpen, setModalDescuentoOpen] = useState(false);

  // Redención de bono de regalo / tarjeta prepago
  const [bonoSeleccionado, setBonoSeleccionado] = useState<SeleccionRedencionBono | null>(null);

  // Redención de tiquetera de almuerzos prepagados
  const [tiqueteraSeleccionada, setTiqueteraSeleccionada] =
    useState<SeleccionRedencionTiquetera | null>(null);

  // Modal de modificadores
  const [itemParaModificarState, setItemParaModificarState] = useState<{
    item: ItemVenta;
    index: number;
  } | null>(null);

  const alertasInventario = useMemo(
    () => verificarStockSuficiente(items, productos, combos, insumos),
    [items, productos, combos, insumos]
  );

  const perfilDieteticoLookup = useMemo(
    () => construirLookupPerfilDietetico(productos, combos),
    [productos, combos]
  );
  const alergiasLimpias = useMemo(
    () => sanitizarAlergiasComensal(alergiasComensal),
    [alergiasComensal]
  );
  const conflictosAlergia = useMemo(
    () => detectarConflictosAlergia(items, alergiasLimpias, perfilDieteticoLookup),
    [items, alergiasLimpias, perfilDieteticoLookup]
  );

  useEffect(() => {
    if (items.length === 0) {
      setAlergiasComensal(ALERGIAS_COMENSAL_VACIAS);
    }
  }, [items.length]);

  const categoriaPorProductoMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const prod of productos) {
      if (prod.categoria) {
        map[prod.id] = prod.categoria;
      }
    }
    return map;
  }, [productos]);

  const promocionesEnVivo = useMemo(() => {
    if (!promociones || promociones.length === 0) return [];
    return promociones.filter((p) => estaPromocionVigente(p));
  }, [promociones]);

  // Relleno reactivo cuando se selecciona un cliente frecuente
  useEffect(() => {
    if (clienteSeleccionado) {
      const partes = clienteSeleccionado.nombre.trim().split(' ');
      setClienteNombre(partes[0] || '');
      setClienteApellido(partes.slice(1).join(' ') || '');
      setClienteTelefono(clienteSeleccionado.telefono || '');
      if (clienteSeleccionado.direcciones && clienteSeleccionado.direcciones.length > 0) {
        setDireccion(clienteSeleccionado.direcciones[0]);
      }
      if (clienteSeleccionado.barrio) {
        setBarrio(clienteSeleccionado.barrio);
      }
    }
  }, [clienteSeleccionado]);

  const subtotal = calcularSubtotal(items);

  const configZonasActiva = useMemo(
    () => configZonasDomicilio || getConfiguracionZonasDefault('laparada'),
    [configZonasDomicilio]
  );

  const hayTarifario = Boolean(configZonasActiva.id);
  useEffect(() => {
    setTarifaManual('');
    setIncluirCostoEnvio(false);
  }, [configZonasActiva.negocioId, hayTarifario, barrio]);

  const barriosDisponibles = useMemo(
    () => listarBarriosDisponibles(configZonasActiva),
    [configZonasActiva]
  );

  const resolucionTarifaEnvio = useMemo(
    () => resolverTarifaPorBarrio(barrio, configZonasActiva, subtotal),
    [barrio, configZonasActiva, subtotal]
  );

  useEffect(() => {
    if (tipoEntrega !== 'domicilio' || items.length === 0) {
      setIncluirCostoEnvio(false);
      setTarifaManual('');
    }
    if (tipoEntrega !== 'mostrador' || items.length === 0) {
      setBonoSeleccionado(null);
    }
    if (items.length === 0) {
      setTiqueteraSeleccionada(null);
    }
  }, [tipoEntrega, items.length]);

  const canalServicioEfectivo: CanalEmpaque =
    tipoEntrega === 'domicilio' ? 'domicilio' : canalMostrador;

  const resumenEmpaque = useMemo(
    () => calcularCostoEmpaquesPedido(items, productos, combos, insumos, canalServicioEfectivo),
    [items, productos, combos, insumos, canalServicioEfectivo]
  );

  // Recalcular monto del descuento si el subtotal de ítems cambió
  const descuentoActivo = useMemo(() => {
    if (!descuentoAplicado) return null;
    return calcularDescuento(
      subtotal,
      descuentoAplicado.tipo,
      descuentoAplicado.valor,
      descuentoAplicado.motivo,
      descuentoAplicado.motivoId,
      descuentoAplicado.autorizadoPor
    );
  }, [subtotal, descuentoAplicado]);

  const totales = useMemo(() => {
    const baseParaPropina = Math.max(0, subtotal - (descuentoActivo?.montoDescontadoCOP || 0));
    const propinaCalculada = calcularPropina(baseParaPropina, opcionPropina, Number(propinaLibre));
    return calcularTotalesConDescuentoYPropina(subtotal, descuentoActivo, propinaCalculada);
  }, [subtotal, descuentoActivo, opcionPropina, propinaLibre]);

  const montoManual = Number(tarifaManual);
  const manualValido = Number.isSafeInteger(montoManual) && montoManual >= 0;
  const costoEnvioAplicado = tipoEntrega !== 'domicilio' ? 0
    : !hayTarifario ? (manualValido ? montoManual : 0)
    : incluirCostoEnvio ? resolucionTarifaEnvio.tarifaEnvio : 0;
  const total = totales.total + costoEnvioAplicado;
  const propina = totales.propina;
  const descuentoCOP = totales.descuentoCOP;

  const evaluacionBonoActual = useMemo(() => {
    if (!bonoSeleccionado || tipoEntrega !== 'mostrador') return null;
    return evaluarRedencionBono(
      bonoSeleccionado.bono,
      total,
      bonoSeleccionado.esMontoPersonalizado ? bonoSeleccionado.montoRedimir : undefined
    );
  }, [bonoSeleccionado, tipoEntrega, total]);

  const montoBonoAplicado =
    tipoEntrega === 'mostrador' && evaluacionBonoActual?.valido
      ? evaluacionBonoActual.montoAplicable
      : 0;
  const excedenteAPagar = tiqueteraSeleccionada
    ? Math.max(0, tiqueteraSeleccionada.excedenteCOP)
    : Math.max(0, total - montoBonoAplicado);

  const cambio =
    metodoPago === 'efectivo' && excedenteAPagar > 0
      ? calcularCambio(excedenteAPagar, Number(montoRecibido) || 0)
      : 0;
  const montoInsuficiente =
    metodoPago === 'efectivo' &&
    excedenteAPagar > 0 &&
    !esMontoSuficiente(excedenteAPagar, Number(montoRecibido) || 0, metodoPago);

  const transferenciaBloqueada = excedenteAPagar > 0 && metodoPago === 'transferencia' && !transferenciaActiva;
  const handleRegistrarVenta = async () => {
    if (tipoEntrega === 'domicilio' && !hayTarifario && !manualValido) {
      setError('La tarifa acordada debe ser un importe entero en pesos.');
      return;
    }
    if (transferenciaBloqueada) {
      setError('No se ha verificado una cuenta receptora activa.');
      return;
    }
    if (items.length === 0) {
      setError('El carrito está vacío');
      return;
    }

    if (tiqueteraSeleccionada && onRegistrarVentaConTiquetera) {
      if (excedenteAPagar > 0 && metodoPago === 'efectivo' && !montoRecibido) {
        setError('Ingresa el monto recibido para el excedente de extras');
        return;
      }
      if (excedenteAPagar > 0 && montoInsuficiente) {
        setError('Monto insuficiente para cubrir el excedente');
        return;
      }
      try {
        setError('');
        const nombreCompleto =
          [clienteNombre, clienteApellido].filter(Boolean).join(' ') ||
          tiqueteraSeleccionada.tiquetera.titularNombre;
        await onRegistrarVentaConTiquetera({
          tiqueteraId: tiqueteraSeleccionada.tiquetera.id,
          creditosARedimir: tiqueteraSeleccionada.creditosARedimir,
          excedenteCOP: excedenteAPagar,
          metodoPagoExcedente: metodoPago,
          fotoTransferencia:
            excedenteAPagar > 0 && metodoPago === 'transferencia'
              ? fotoTransferencia
              : null,
          tipoEntrega,
          clienteNombre: nombreCompleto,
          clienteTelefono:
            clienteTelefono || tiqueteraSeleccionada.tiquetera.titularTelefono,
          direccion:
            direccion || tiqueteraSeleccionada.tiquetera.direccionHabitual,
          barrio: barrio || tiqueteraSeleccionada.tiquetera.barrioHabitual,
          montoRecibido:
            excedenteAPagar > 0 && metodoPago === 'efectivo'
              ? Number(montoRecibido) || undefined
              : undefined,
        });
        setTiqueteraSeleccionada(null);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Error al redimir tiquetera en venta'
        );
      }
      return;
    }

    if (bonoSeleccionado && tipoEntrega === 'mostrador' && onRegistrarVentaConBono) {
      if (!evaluacionBonoActual?.valido) {
        setError(
          evaluacionBonoActual?.motivoRechazo ||
            'El bono aplicado no es válido para el monto actual.'
        );
        return;
      }

      if (excedenteAPagar > 0 && metodoPago === 'efectivo' && !montoRecibido) {
        setError('Ingresa el monto recibido para el excedente');
        return;
      }

      if (excedenteAPagar > 0 && montoInsuficiente) {
        setError('Monto insuficiente para cubrir el excedente');
        return;
      }

      try {
        setError('');
        const nombreCompleto =
          [clienteNombre, clienteApellido].filter(Boolean).join(' ') || undefined;
        await onRegistrarVentaConBono({
          bonoId: bonoSeleccionado.bono.id,
          montoARedimir: evaluacionBonoActual.montoAplicable,
          metodoPagoExcedente: metodoPago,
          fotoTransferencia:
            excedenteAPagar > 0 && metodoPago === 'transferencia'
              ? fotoTransferencia
              : null,
          clienteNombre: nombreCompleto,
          clienteTelefono: clienteTelefono || undefined,
          propina: propina > 0 ? propina : undefined,
          subtotal,
          descuento: descuentoCOP > 0 ? descuentoCOP : undefined,
          descuentoMotivo: descuentoActivo?.motivo || undefined,
          total,
          montoRecibido:
            excedenteAPagar > 0 && metodoPago === 'efectivo'
              ? Number(montoRecibido) || undefined
              : undefined,
          promocionId: descuentoActivo?.promocionId,
        });
        setBonoSeleccionado(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al redimir bono en venta');
      }
      return;
    }

    if (metodoPago === 'efectivo' && !montoRecibido) {
      setError('Ingresa el monto recibido');
      return;
    }

    if (montoInsuficiente) {
      setError('Monto insuficiente');
      return;
    }

    if (tipoEntrega === 'domicilio') {
      if (!clienteNombre) {
        setError('Ingresa el nombre del cliente');
        return;
      }
      if (!clienteApellido) {
        setError('Ingresa el apellido del cliente');
        return;
      }
      if (!clienteTelefono) {
        setError('Ingresa el teléfono del cliente');
        return;
      }
      if (!direccion) {
        setError('Ingresa la dirección de entrega');
        return;
      }
      if (!barrio) {
        setError('Ingresa el barrio');
        return;
      }
    }

    try {
      setError('');
      await onRegistrarVenta(
        metodoPago,
        tipoEntrega,
        Number(montoRecibido) || undefined,
        clienteNombre || undefined,
        clienteApellido || undefined,
        clienteTelefono || undefined,
        direccion || undefined,
        barrio || undefined,
        fotoTransferencia,
        propina > 0 ? propina : undefined,
        subtotal,
        descuentoCOP > 0 ? descuentoCOP : undefined,
        descuentoActivo?.motivo || undefined,
        descuentoActivo?.promocionId,
        descuentoActivo?.codigoCupon,
        tipoEntrega === 'domicilio'
          ? {
              ...(hayTarifario || tarifaManual ? { costoEnvio: costoEnvioAplicado } : {}),
              ...(hayTarifario && {
                zonaDomicilioNombre: resolucionTarifaEnvio.zona?.nombre,
                tiempoEstimadoMin: resolucionTarifaEnvio.tiempoEstimadoMin,
              }),
              tipoServicio: 'domicilio',
              ...(resumenEmpaque.costoTotalCOP > 0 ? { costoEmpaque: resumenEmpaque.costoTotalCOP } : {}),
              ...(alergiasLimpias ? { alergiasComensal: alergiasLimpias } : {}),
            }
          : {
              tipoServicio: canalMostrador,
              ...(resumenEmpaque.costoTotalCOP > 0 ? { costoEmpaque: resumenEmpaque.costoTotalCOP } : {}),
              ...(alergiasLimpias ? { alergiasComensal: alergiasLimpias } : {}),
            }
      );
      setAlergiasComensal(ALERGIAS_COMENSAL_VACIAS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al registrar venta');
    }
  };

  const handleGuardarModificadores = (modificadores: string[], notas?: string) => {
    if (!itemParaModificarState) return;
    onActualizarItems((currentItems) =>
      currentItems.map((it, i) =>
        i === itemParaModificarState.index
          ? {
              ...it,
              modificadores:
                modificadores && modificadores.length > 0 ? [...modificadores] : undefined,
              notas: notas && notas.trim() ? notas.trim() : undefined,
            }
          : it
      )
    );
  };

  if (items.length === 0) {
    return (
      <Card className="space-y-4 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-500">Cobro</p>
            <h2 className="text-lg font-bold text-white">Ticket actual</h2>
          </div>
          <span className="rounded-full bg-neutral-800 px-2.5 py-1 text-xs font-semibold text-neutral-400">
            0 ítems
          </span>
        </div>

        {/* Buscador de cliente frecuente con acceso directo a "Lo de siempre" */}
        <ClienteSelectorPOS
          clientes={clientes}
          clienteSeleccionado={clienteSeleccionado}
          onSeleccionarCliente={onSeleccionarCliente || (() => {})}
          onCargarLoDeSiempre={onCargarLoDeSiempre || (() => {})}
          onCanjearRecompensa={onCanjearRecompensa}
          disabled={loading}
        />

        <div className="py-6 text-center">
          <ShoppingCart className="mx-auto mb-3 h-10 w-10 text-neutral-500" aria-hidden="true" />
          <p className="text-sm font-bold text-white">Ticket vacío</p>
          <p className="mt-1 text-xs text-neutral-400">
            Agrega un producto o busca un cliente frecuente para cargar lo de siempre.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <>
      <Card className="space-y-4 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-500">Cobro</p>
            <h2 className="text-lg font-bold text-white">Ticket actual</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              title="Tiempo objetivo estimado en cocina"
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300"
            >
              <Clock className="h-3 w-3" aria-hidden="true" />
              ~{calcularTiempoObjetivoItems(items)} min
            </span>
            <span className="rounded-full bg-gold-400 px-2.5 py-1 text-xs font-black text-base-dark">
              {items.reduce((sum, item) => sum + item.cantidad, 0)} ítems
            </span>
          </div>
        </div>

        {/* Buscador de cliente frecuente */}
        <ClienteSelectorPOS
          clientes={clientes}
          clienteSeleccionado={clienteSeleccionado}
          onSeleccionarCliente={onSeleccionarCliente || (() => {})}
          onCargarLoDeSiempre={onCargarLoDeSiempre || (() => {})}
          onCanjearRecompensa={onCanjearRecompensa}
          disabled={loading}
        />

        {/* Items */}
        <div className="space-y-3 max-h-56 overflow-y-auto">
          {items.map((item, idx) => {
            const modsStr = formatearModificadoresYNotas(item);
            const conflictoItem = conflictosAlergia.find((c) => c.itemIndex === idx);
            const comboPersonalizable =
              item.tipo === 'combo'
                ? combos.find((c) => c.id === item.referenciaId && esComboPersonalizable(c))
                : undefined;

            return (
              <div
                key={`${item.tipo}-${item.referenciaId}-${idx}`}
                className={`flex flex-col gap-2 rounded-xl border p-3 ${
                  conflictoItem
                    ? 'border-red-500/70 bg-red-950/20'
                    : 'border-neutral-800 bg-neutral-800/90'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-neutral-50 truncate">{item.nombre}</p>
                    <p className="text-xs text-neutral-400">
                      {formatCOP(item.precioUnitario)} x {item.cantidad}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-gold-400 shrink-0">
                    {formatCOP(item.subtotal)}
                  </span>
                </div>

                {conflictoItem && (
                  <p
                    role="note"
                    className="rounded-lg border border-red-500/50 bg-red-950/40 px-2 py-0.5 text-[11px] font-bold text-red-300"
                  >
                    ⚠ Contiene: {formatearAlergenos(conflictoItem.alergenos)}
                  </p>
                )}

                {/* Modificadores o Términos asignados */}
                {modsStr && (
                  <p className="text-[11px] font-medium text-amber-300/90 bg-amber-950/30 rounded-lg px-2 py-0.5 border border-amber-500/20">
                    {modsStr}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-700/50">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {comboPersonalizable && onEditarComboPersonalizado && (
                      <button
                        type="button"
                        onClick={() => onEditarComboPersonalizado(item, comboPersonalizable, idx)}
                        disabled={loading}
                        aria-label={`Armar u opciones de ${item.nombre}`}
                        className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25 transition-colors"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Armar / Opciones</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setItemParaModificarState({ item, index: idx })}
                      disabled={loading}
                      aria-label={`Modificadores de ${item.nombre}`}
                      className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-neutral-700/60 px-2.5 py-1.5 text-xs font-semibold text-neutral-300 hover:bg-neutral-700 hover:text-white transition-colors"
                    >
                      <UtensilsCrossed className="h-3.5 w-3.5 text-amber-400" />
                      <span>{item.modificadores?.length || item.notas ? 'Editar Términos' : '+ Términos/Notas'}</span>
                    </button>
                  </div>

                  <ControladorCarrito
                    cantidad={item.cantidad}
                    nombreItem={item.nombre}
                    disabled={loading}
                    onIncrement={() =>
                      onActualizarItems((currentItems) =>
                        currentItems.map((it, i) =>
                          i === idx
                            ? {
                                ...it,
                                cantidad: it.cantidad + 1,
                                subtotal: (it.cantidad + 1) * it.precioUnitario,
                              }
                            : it
                        )
                      )
                    }
                    onDecrement={() =>
                      onActualizarItems((currentItems) =>
                        currentItems
                          .map((it, i) =>
                            i === idx
                              ? {
                                  ...it,
                                  cantidad: Math.max(0, it.cantidad - 1),
                                  subtotal: Math.max(0, it.cantidad - 1) * it.precioUnitario,
                                }
                              : it
                          )
                          .filter((it) => it.cantidad > 0)
                      )
                    }
                    onRemove={() =>
                      onActualizarItems((currentItems) =>
                        currentItems.filter((_, i) => i !== idx)
                      )
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Alergias del comensal */}
        <AlergiasComensalPanel
          valor={alergiasComensal}
          onChange={setAlergiasComensal}
          conflictos={conflictosAlergia}
          disabled={loading}
        />

        {/* Propina Voluntaria Sugerida */}
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/80 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-300">
              Propina Voluntaria Sugerida
            </span>
            <span className="text-xs font-bold text-amber-400">
              {propina > 0 ? `+${formatCOP(propina)}` : '0 COP (Opcional)'}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => setOpcionPropina(0)}
              aria-pressed={opcionPropina === 0}
              className={`min-h-[44px] rounded-xl text-xs font-bold transition-all ${
                opcionPropina === 0
                  ? 'bg-neutral-700 text-white font-black border border-neutral-600 shadow-sm'
                  : 'bg-neutral-800 text-neutral-400 hover:text-white'
              }`}
            >
              0%
            </button>
            <button
              type="button"
              onClick={() => setOpcionPropina(10)}
              aria-pressed={opcionPropina === 10}
              className={`min-h-[44px] rounded-xl text-xs font-bold transition-all ${
                opcionPropina === 10
                  ? 'bg-amber-400 text-neutral-950 font-black shadow-md'
                  : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              }`}
            >
              10% (Sugerida)
            </button>
            <button
              type="button"
              onClick={() => setOpcionPropina(15)}
              aria-pressed={opcionPropina === 15}
              className={`min-h-[44px] rounded-xl text-xs font-bold transition-all ${
                opcionPropina === 15
                  ? 'bg-amber-400 text-neutral-950 font-black shadow-md'
                  : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              }`}
            >
              15%
            </button>
            <button
              type="button"
              onClick={() => setOpcionPropina('libre')}
              aria-pressed={opcionPropina === 'libre'}
              className={`min-h-[44px] rounded-xl text-xs font-bold transition-all ${
                opcionPropina === 'libre'
                  ? 'bg-amber-400 text-neutral-950 font-black shadow-md'
                  : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
              }`}
            >
              Otro
            </button>
          </div>

          {opcionPropina === 'libre' && (
            <div className="pt-1">
              <input
                type="number"
                min="0"
                placeholder="Valor de propina en COP (ej. 3000)"
                value={propinaLibre}
                onChange={(e) => setPropinaLibre(e.target.value)}
                className="w-full rounded-xl border border-neutral-700 bg-neutral-950 py-2.5 px-3 text-xs text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Botón o Banner de Descuento y Cortesía */}
        <div className="border-t border-neutral-700 pt-3">
          {promocionesEnVivo.length > 0 && !descuentoActivo && (
            <div className="mb-2">
              <PromocionBadgeBanner
                promocionesEnVivo={promocionesEnVivo}
                onAplicarPromo={() => setModalDescuentoOpen(true)}
                compacto
              />
            </div>
          )}
          {descuentoActivo && descuentoActivo.montoDescontadoCOP > 0 ? (
            <div className="rounded-xl border border-amber-400/40 bg-amber-950/20 p-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Tag className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-300 truncate">
                    {descuentoActivo.tipo === 'cortesia_100'
                      ? 'Cortesía 100%'
                      : descuentoActivo.tipo === 'porcentaje'
                      ? `Descuento ${descuentoActivo.valor}%`
                      : 'Descuento Fijo'}
                    {' · '}
                    <span className="font-normal text-neutral-300">{descuentoActivo.motivo}</span>
                  </p>
                  <p className="text-[11px] text-amber-400 font-bold font-display">
                    Ahorro: -{formatCOP(descuentoActivo.montoDescontadoCOP)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalDescuentoOpen(true)}
                  className="rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-[11px] font-semibold text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setDescuentoAplicado(null)}
                  aria-label="Quitar descuento"
                  className="rounded-lg p-1.5 text-neutral-400 hover:text-red-400 transition-colors"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setModalDescuentoOpen(true)}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-700 bg-neutral-900/50 px-3 py-2 text-xs font-semibold text-neutral-300 hover:border-amber-400/60 hover:text-amber-400 hover:bg-neutral-900 transition-all"
            >
              <Tag className="h-4 w-4" aria-hidden="true" />
              Aplicar Descuento o Cortesía
            </button>
          )}
        </div>

        {/* Resumen Financiero */}
        <div className="border-t border-neutral-700 pt-3 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-neutral-400">Subtotal consumos:</span>
            <span className="text-neutral-50 font-semibold">{formatCOP(subtotal)}</span>
          </div>
          {descuentoCOP > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-amber-400 font-medium">
                Descuento ({descuentoActivo?.motivo || 'Beneficio'}):
              </span>
              <span className="text-amber-400 font-bold">-{formatCOP(descuentoCOP)}</span>
            </div>
          )}
          {propina > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-amber-400 font-medium">Propina voluntaria:</span>
              <span className="text-amber-400 font-bold">+{formatCOP(propina)}</span>
            </div>
          )}
          {costoEnvioAplicado > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-sky-400 font-medium">
                Domicilio ({hayTarifario ? resolucionTarifaEnvio.zona?.nombre || 'Estándar' : 'Acordado'}):
              </span>
              <span className="text-sky-400 font-bold">+{formatCOP(costoEnvioAplicado)}</span>
            </div>
          )}
          <div className="flex justify-between items-baseline text-lg">
            <span className="font-semibold text-neutral-50">Total Venta:</span>
            <span className="font-display font-black text-gold-400 text-2xl">{formatCOP(total)}</span>
          </div>
          {tiqueteraSeleccionada ? (
            <>
              <div className="flex justify-between text-sm">
                <span className="text-gold-300 font-semibold">
                  Tiquetera {tiqueteraSeleccionada.tiquetera.codigo}:
                </span>
                <span className="text-emerald-400 font-bold">
                  -{tiqueteraSeleccionada.creditosARedimir} comida(s)
                </span>
              </div>
              <div className="flex justify-between items-baseline border-t border-neutral-800 pt-1.5 text-base">
                <span className="font-bold text-white">Excedente Extras:</span>
                <span className="font-display font-black text-emerald-400 text-xl">
                  {formatCOP(excedenteAPagar)}
                </span>
              </div>
            </>
          ) : bonoSeleccionado && montoBonoAplicado > 0 && (
            <>
              <div className="flex justify-between text-sm">
                <span className="text-emerald-400 font-semibold">
                  Bono {bonoSeleccionado.bono.codigo}:
                </span>
                <span className="text-emerald-400 font-bold">-{formatCOP(montoBonoAplicado)}</span>
              </div>
              <div className="flex justify-between items-baseline border-t border-neutral-800 pt-1.5 text-base">
                <span className="font-bold text-white">Excedente a Cobrar:</span>
                <span className="font-display font-black text-emerald-400 text-xl">
                  {formatCOP(excedenteAPagar)}
                </span>
              </div>
            </>
          )}
        </div>

        <Select
          label="Tipo de Pedido"
          value={tipoEntrega}
          onChange={(e) => setTipoEntrega(e.target.value as TipoEntrega)}
          options={[
            { value: 'mostrador', label: 'Mostrador' },
            { value: 'domicilio', label: 'Domicilio' },
          ]}
          disabled={loading}
        />

        {tipoEntrega === 'mostrador' && (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-neutral-400">
              Modalidad en Mostrador (Control de Empaques)
            </span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Modalidad en mostrador">
              <button
                type="button"
                aria-pressed={canalMostrador === 'salon'}
                onClick={() => setCanalMostrador('salon')}
                disabled={loading}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors min-h-[44px] ${
                  canalMostrador === 'salon'
                    ? 'border-gold-400/60 bg-gold-400/15 text-gold-300'
                    : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:text-white'
                }`}
              >
                En Salón (Sin empaque)
              </button>
              <button
                type="button"
                aria-pressed={canalMostrador === 'para_llevar'}
                onClick={() => setCanalMostrador('para_llevar')}
                disabled={loading}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors min-h-[44px] ${
                  canalMostrador === 'para_llevar'
                    ? 'border-teal-500/60 bg-teal-500/15 text-teal-200'
                    : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:text-white'
                }`}
              >
                Para Llevar (Con empaque)
              </button>
            </div>
          </div>
        )}

        {resumenEmpaque.aplicaEmpaque && resumenEmpaque.consumos.length > 0 && (
          <div className="rounded-lg border border-teal-500/30 bg-teal-500/10 px-3 py-2 text-xs text-teal-200 flex items-center justify-between gap-2">
            <span>
              Empaques ({canalServicioEfectivo === 'domicilio' ? 'Domicilio' : 'Para Llevar'}):{' '}
              <strong>{resumenEmpaque.cantidadUnidadesEmpaque} uds</strong>
            </span>
            {resumenEmpaque.costoTotalCOP > 0 && (
              <span className="font-bold text-teal-300">
                Costo: {formatCOP(resumenEmpaque.costoTotalCOP)}
              </span>
            )}
          </div>
        )}

        {onRegistrarVentaConTiquetera && tiqueteras.length > 0 && !bonoSeleccionado && (
          <RedimirTiqueteraSelector
            tiqueteras={tiqueteras}
            clienteId={clienteSeleccionado?.id}
            clienteTelefono={clienteSeleccionado?.telefono || clienteTelefono}
            seleccionActual={tiqueteraSeleccionada}
            disabled={loading}
            onAplicarTiquetera={(sel) => {
              setError('');
              setBonoSeleccionado(null);
              setTiqueteraSeleccionada(sel);
              if (sel) {
                if (!clienteNombre && sel.tiquetera.titularNombre) {
                  const partes = sel.tiquetera.titularNombre.trim().split(' ');
                  setClienteNombre(partes[0] || '');
                  setClienteApellido(partes.slice(1).join(' ') || '');
                }
                if (!clienteTelefono && sel.tiquetera.titularTelefono) {
                  setClienteTelefono(sel.tiquetera.titularTelefono);
                }
                if (!direccion && sel.tiquetera.direccionHabitual) {
                  setDireccion(sel.tiquetera.direccionHabitual);
                }
                if (!barrio && sel.tiquetera.barrioHabitual) {
                  setBarrio(sel.tiquetera.barrioHabitual);
                }
              }
            }}
          />
        )}

        {tipoEntrega === 'mostrador' && onRegistrarVentaConBono && bonos.length > 0 && !tiqueteraSeleccionada && (
          <RedimirBonoSelector
            bonos={bonos}
            totalOrden={total}
            seleccionActual={bonoSeleccionado}
            disabled={loading}
            onAplicarBono={(sel) => {
              setError('');
              setTiqueteraSeleccionada(null);
              setBonoSeleccionado(sel);
            }}
          />
        )}

        {/* Método de pago (oculto si el bono o tiquetera cubre 100%) */}
        {excedenteAPagar > 0 ? (
          <Select
            label={
              (bonoSeleccionado && montoBonoAplicado > 0) || tiqueteraSeleccionada
                ? 'Método de Pago del Excedente'
                : 'Método de Pago'
            }
            value={metodoPago}
            onChange={(e) => setMetodoPago(e.target.value as MetodoPago)}
            options={[
              { value: 'efectivo', label: 'Efectivo' },
              {
                value: 'transferencia',
                label: transferenciaActiva ? 'Transferencia manual' : 'Transferencia no disponible',
                disabled: !transferenciaActiva,
              },
            ]}
            disabled={loading}
          />
        ) : (
          tiqueteraSeleccionada ? (
            <div className="flex items-center gap-2 rounded-xl border border-gold-400/40 bg-gold-400/10 p-3 text-xs font-bold text-gold-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              <span>
                Cubierto con Tiquetera (-{tiqueteraSeleccionada.creditosARedimir} comida) · Excedente $0
              </span>
            </div>
          ) : bonoSeleccionado && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs font-bold text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Cubierto 100% con Bono/Prepago · Excedente $0</span>
            </div>
          )
        )}

        {/* Campos de cliente / domicilio */}
        {tipoEntrega === 'domicilio' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Nombre"
                type="text"
                placeholder="Ej: Juan"
                value={clienteNombre}
                onChange={(e) => setClienteNombre(e.target.value)}
                disabled={loading}
              />
              <Input
                label="Apellido"
                type="text"
                placeholder="Ej: Pérez"
                value={clienteApellido}
                onChange={(e) => setClienteApellido(e.target.value)}
                disabled={loading}
              />
            </div>
            <Input
              label="Teléfono"
              type="tel"
              placeholder="Ej: 3001234567"
              value={clienteTelefono}
              onChange={(e) => setClienteTelefono(e.target.value)}
              disabled={loading}
            />
            <Input
              label="Dirección de Entrega"
              type="text"
              placeholder="Ej: Cra 5 #12-34"
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              disabled={loading}
            />
            <Input
              label="Barrio"
              type="text"
              list={barriosDatalistId}
              placeholder="Ej: Caobos"
              value={barrio}
              onChange={(e) => setBarrio(e.target.value)}
              disabled={loading}
            />
            <datalist id={barriosDatalistId}>
              {barriosDisponibles.map((item) => (
                <option key={item.barrio} value={item.barrio}>
                  {item.zonaNombre} · {formatCOP(item.tarifaEnvio)}
                </option>
              ))}
            </datalist>
            {!hayTarifario ? (
              <div className="space-y-2 rounded-xl border border-amber-400/30 bg-neutral-950 p-3">
                <label className="block text-sm font-bold text-neutral-100">
                  Envío acordado para este pedido (COP)
                  <input type="number" step="1" min="0" inputMode="numeric" value={tarifaManual}
                    onChange={e => setTarifaManual(e.target.value)}
                    className="mt-2 min-h-11 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3" />
                </label>
                <p role="status" className="text-xs leading-relaxed text-amber-200">
                  {!manualValido ? 'Usa pesos enteros sin valores negativos.'
                    : tarifaManual ? 'La tarifa se aplica solo a este pedido.'
                    : 'Sin tarifario disponible. El envío no está incluido en el total. Confirma el valor antes de despachar.'}
                </p>
              </div>
            ) : (
            <div className="rounded-xl border border-neutral-800 bg-neutral-950/90 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-300">
                  <Bike className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  {resolucionTarifaEnvio.zona
                    ? resolucionTarifaEnvio.zona.nombre
                    : 'Tarifa estándar de cobertura'}
                </span>
                <span className="font-bold text-amber-300">
                  ~{resolucionTarifaEnvio.tiempoEstimadoMin} min
                </span>
              </div>

              {resolucionTarifaEnvio.pedidoMinimo > 0 && subtotal < resolucionTarifaEnvio.pedidoMinimo && (
                <p className="text-[11px] font-medium text-amber-400">
                  Pedido mínimo sugerido para esta zona: {formatCOP(resolucionTarifaEnvio.pedidoMinimo)}
                </p>
              )}

              {resolucionTarifaEnvio.esEnvioGratis ? (
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-2.5 py-1.5 text-xs font-bold text-emerald-300">
                  Envío gratis aplicado por monto de compra 🎉
                </p>
              ) : (
                resolucionTarifaEnvio.tarifaEnvio > 0 && (
                  <button
                    type="button"
                    onClick={() => setIncluirCostoEnvio((prev) => !prev)}
                    aria-pressed={incluirCostoEnvio}
                    disabled={loading}
                    className={`min-h-[44px] w-full rounded-xl border px-3 text-xs font-bold transition-colors ${
                      incluirCostoEnvio
                        ? 'border-sky-400/60 bg-sky-950/40 text-sky-300'
                        : 'border-neutral-700 bg-neutral-900 text-neutral-200 hover:border-sky-500/40 hover:text-white'
                    }`}
                  >
                    {incluirCostoEnvio
                      ? `Envío sumado al total (${formatCOP(resolucionTarifaEnvio.tarifaEnvio)}) ✓ — Toca para quitar`
                      : `+ Sumar tarifa de envío (${formatCOP(resolucionTarifaEnvio.tarifaEnvio)})`}
                  </button>
                )
              )}
            </div>
            )}
          </>
        )}

        {transferenciaBloqueada && (
          <p role="alert" className="text-sm text-amber-300">
            Revisa la conexión y la cuenta receptora en Transferencias o selecciona efectivo.
          </p>
        )}
        {/* Campo de foto para transferencia */}
        {excedenteAPagar > 0 && metodoPago === 'transferencia' && tipoEntrega === 'mostrador' && (
          <ComprobanteTransferenciaField
            previewFoto={previewFoto}
            disabled={loading}
            onFileChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                setFotoTransferencia(file);
                const reader = new FileReader();
                reader.onloadend = () => {
                  setPreviewFoto(reader.result as string);
                };
                reader.readAsDataURL(file);
              }
            }}
            onClear={() => {
              setFotoTransferencia(null);
              setPreviewFoto('');
            }}
          />
        )}

        {/* Monto recibido (si efectivo) */}
        {excedenteAPagar > 0 && metodoPago === 'efectivo' && (
          <>
            <Input
              label={
                bonoSeleccionado && montoBonoAplicado > 0
                  ? 'Monto Recibido (Excedente)'
                  : 'Monto Recibido'
              }
              type="number"
              min="0"
              placeholder="0"
              value={montoRecibido}
              onChange={(e) => setMontoRecibido(e.target.value)}
              disabled={loading}
            />

            {/* Valores rápidos: cada botón fija el monto recibido (no se acumulan) */}
            <ValoresRapidos value={montoRecibido} onChange={setMontoRecibido} disabled={loading} />

            {montoRecibido && (
              <div className="flex justify-between bg-neutral-800 p-3 rounded-lg">
                <span className="text-sm text-neutral-400">Cambio:</span>
                <span className="font-display text-base font-bold text-green-500">
                  {formatCOP(cambio)}
                </span>
              </div>
            )}
          </>
        )}

        {/* Alertas preventivas de inventario / escandallo */}
        {alertasInventario.length > 0 && (
          <div role="status" className="rounded-lg border border-amber-800/80 bg-amber-950/40 p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span>Alerta de Inventario ({alertasInventario.length} insumos con déficit)</span>
            </div>
            <ul className="text-xs text-amber-200/90 space-y-1 pl-1">
              {alertasInventario.map((a) => (
                <li key={a.insumoId} className="flex items-center justify-between">
                  <span>{a.nombre}:</span>
                  <span className="font-semibold text-amber-300">
                    faltan {a.faltante} {a.unidad || ''} (hay {a.stockActual})
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Errores */}
        {error && (
          <div role="alert" className="rounded-lg bg-status-error/20 border border-status-error p-2">
            <p className="text-xs text-status-error">{error}</p>
          </div>
        )}

        {/* Botón registrar */}
        {metodoPago === 'transferencia' && tipoEntrega === 'domicilio' && (
          <p className="rounded-lg border border-neutral-300 bg-neutral-100 p-3 text-xs text-neutral-600">
            El domicilio guardará el método de pago. En este paso no se adjunta comprobante.
          </p>
        )}
        <Button
          onClick={handleRegistrarVenta}
          fullWidth
          loading={loading}
          disabled={loading || items.length === 0 || transferenciaBloqueada}
          size="lg"
        >
          {loading
            ? 'Registrando...'
            : tiqueteraSeleccionada && onRegistrarVentaConTiquetera
              ? tipoEntrega === 'domicilio'
                ? 'Despachar Domicilio con Tiquetera'
                : excedenteAPagar === 0
                  ? `Confirmar con Tiquetera (-${tiqueteraSeleccionada.creditosARedimir} comida · $0)`
                  : `Redimir Tiquetera y Cobrar ${formatCOP(excedenteAPagar)}`
              : bonoSeleccionado && tipoEntrega === 'mostrador' && onRegistrarVentaConBono
                ? excedenteAPagar === 0
                  ? 'Confirmar Venta (100% Bono)'
                  : `Redimir Bono y Cobrar ${formatCOP(excedenteAPagar)}`
                : 'Registrar Venta'}
        </Button>

        {!bonoSeleccionado && !tiqueteraSeleccionada && cuentaCorrienteCliente && onRegistrarConsumoCredito && tipoEntrega === 'mostrador' && (() => {
          const evalCupo = evaluarDisponibilidadCupo(cuentaCorrienteCliente, total);
          return (
            <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-sky-300">
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  Cuenta Corriente · {cuentaCorrienteCliente.clienteNombre}
                </span>
                <span className="font-display font-bold text-emerald-400">
                  Disp: {formatCOP(evalCupo.cupoDisponible)}
                </span>
              </div>

              {!evalCupo.puedeFiarse && evalCupo.motivoRechazo && (
                <p className="text-[11px] font-semibold text-red-300">
                  {evalCupo.motivoRechazo}
                </p>
              )}

              <button
                type="button"
                disabled={loading || !evalCupo.puedeFiarse}
                onClick={() => {
                  setError('');
                  void onRegistrarConsumoCredito({
                    cuentaCorrienteId: cuentaCorrienteCliente.id,
                    subtotal,
                    descuento: descuentoCOP > 0 ? descuentoCOP : undefined,
                    descuentoMotivo: descuentoActivo?.motivo || undefined,
                    propina: propina > 0 ? propina : undefined,
                    total,
                  }).catch((err: unknown) => {
                    setError(
                      err instanceof Error ? err.message : 'No se pudo cargar el consumo a crédito'
                    );
                  });
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-sky-400/50 bg-sky-500/20 px-3 text-xs font-black text-sky-200 transition-colors hover:bg-sky-500/30 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                <span>Cargar a Cuenta Corriente (Fiado · {formatCOP(total)})</span>
              </button>
            </div>
          );
        })()}

        {onGuardarComoCotizacion && items.length > 0 && (
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              const nombreCompleto = [clienteNombre.trim(), clienteApellido.trim()]
                .filter(Boolean)
                .join(' ');
              onGuardarComoCotizacion({
                clienteNombre: nombreCompleto || undefined,
                clienteTelefono: clienteTelefono.trim() || undefined,
                direccionEvento: direccion.trim() || undefined,
                barrioEvento: barrio.trim() || undefined,
                items: [...items],
              });
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-gold-400/40 bg-neutral-900 px-3 text-xs font-bold text-gold-300 transition-colors hover:border-gold-400 hover:bg-neutral-800 disabled:opacity-50"
          >
            <Briefcase className="h-4 w-4 text-gold-400" aria-hidden="true" />
            <span>Guardar Ticket como Cotización / Evento</span>
          </button>
        )}
      </Card>

      {/* Modal de Modificadores */}
      <ModificadorItemModal
        isOpen={Boolean(itemParaModificarState)}
        item={itemParaModificarState?.item || null}
        onClose={() => setItemParaModificarState(null)}
        onGuardar={handleGuardarModificadores}
      />

      {/* Modal de Descuento y Cortesía */}
      <AplicarDescuentoModal
        isOpen={modalDescuentoOpen}
        subtotal={subtotal}
        descuentoActual={descuentoAplicado}
        promociones={promociones}
        items={items}
        categoriaPorProductoMap={categoriaPorProductoMap}
        onAplicarDescuento={(desc) => setDescuentoAplicado(desc)}
        onRemoverDescuento={() => setDescuentoAplicado(null)}
        onClose={() => setModalDescuentoOpen(false)}
      />
    </>
  );
}
