import { useState, useId, useMemo, useEffect, useRef } from 'react';
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  CreditCard,
  Divide,
  Flame,
  Merge,
  Minus,
  Plus,
  Receipt,
  Search,
  Tag,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import type { CuentaMesa, Mesa, RondaComanda } from '@/types/mesa';
import type {
  AlergiasComensal,
  BonoPrepago,
  Combo,
  CuentaCorriente,
  ItemVenta,
  MetodoPago,
  Producto,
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
import { formatCOP } from '@/utils/formatCOP';
import { getBadgeEstadoMesa } from '@/utils/mesasUtils';
import {
  calcularPropina,
  formatearModificadoresYNotas,
  type OpcionPropina,
} from '@/utils/propinasYModificadores';
import { DividirCuentaModal } from './DividirCuentaModal';
import { PrecuentaModal } from './PrecuentaModal';
import { ModificadorItemModal } from '@/components/pos/ModificadorItemModal';
import { AplicarDescuentoModal } from '@/components/pos/AplicarDescuentoModal';
import { TransferirMesaModal } from './TransferirMesaModal';
import { UnirMesasModal } from './UnirMesasModal';
import { ReasignarMeseroModal } from '@/components/meseros/ReasignarMeseroModal';

export interface DetalleMesaModalProps {
  isOpen: boolean;
  mesa: Mesa | null;
  cuenta: CuentaMesa | null;
  mesas?: Mesa[];
  cargandoCuenta?: boolean;
  productos: Producto[];
  combos: Combo[];
  negocioNombre?: string;
  onClose: () => void;
  onAgregarRonda: (
    cuentaId: string,
    params: {
      items: ItemVenta[];
      notas?: string;
      enviarAKDS?: boolean;
      alergiasComensal?: AlergiasComensal;
    }
  ) => Promise<RondaComanda>;
  onPrecerrar: (mesaId: string, cuentaId: string) => Promise<void>;
  onCobrar: (params: {
    mesaId: string;
    cuentaId: string;
    metodoPago: MetodoPago;
    propina?: number;
    descuento?: number;
    descuentoMotivo?: string;
    montoRecibido?: number;
    clienteNombre?: string;
    clienteTelefono?: string;
  }) => Promise<void>;
  onPagoParcial?: (params: {
    mesaId: string;
    cuentaId: string;
    monto: number;
    metodoPago: MetodoPago;
    propina?: number;
    clienteNombre?: string;
    notas?: string;
    montoRecibido?: number;
  }) => Promise<void>;
  onCancelarCuenta: (mesaId: string, cuentaId: string, motivo?: string) => Promise<void>;
  onTransferirMesa?: (params: {
    mesaOrigenId: string;
    mesaDestinoId: string;
    cuentaId: string;
    motivo?: string;
    operador?: string;
  }) => Promise<void>;
  onUnirMesas?: (params: {
    mesaPrincipalId: string;
    mesaSecundariaId: string;
    cuentaPrincipalId: string;
    cuentaSecundariaId: string;
    motivo?: string;
  }) => Promise<void>;
  onReasignarMesero?: (mesaId: string, mesero: { id?: string; nombre: string }) => Promise<void>;
  meserosDisponibles?: Array<{ id: string; nombre: string }>;
  cuentasCorrientes?: CuentaCorriente[];
  onCargarACredito?: (params: {
    mesaId: string;
    cuentaId: string;
    cuentaCorrienteId: string;
    propina?: number;
    descuento?: number;
    descuentoMotivo?: string;
  }) => Promise<void>;
  bonos?: BonoPrepago[];
  onCobrarConBono?: (params: {
    mesaId: string;
    cuentaId: string;
    bonoId: string;
    montoARedimir: number;
    metodoPagoExcedente: MetodoPago;
    propina?: number;
    descuento?: number;
    descuentoMotivo?: string;
    montoRecibido?: number;
  }) => Promise<void>;
  tiqueteras?: TiqueteraDigital[];
  onCobrarConTiquetera?: (params: {
    mesaId: string;
    cuentaId: string;
    tiqueteraId: string;
    creditosARedimir: number;
    excedenteCOP: number;
    metodoPagoExcedente: MetodoPago;
    montoRecibido?: number;
  }) => Promise<void>;
}

export function DetalleMesaModal({
  isOpen,
  mesa,
  cuenta,
  mesas = [],
  cargandoCuenta = false,
  productos,
  combos,
  negocioNombre = 'La Parada',
  onClose,
  onAgregarRonda,
  onPrecerrar,
  onCobrar,
  onPagoParcial,
  onCancelarCuenta,
  onTransferirMesa,
  onUnirMesas,
  onReasignarMesero,
  meserosDisponibles = [],
  cuentasCorrientes = [],
  onCargarACredito,
  bonos = [],
  onCobrarConBono,
  tiqueteras = [],
  onCobrarConTiquetera,
}: DetalleMesaModalProps) {
  const generatedId = useId();
  const titleId = `modal-detalle-mesa-${generatedId.replace(/:/g, '')}-title`;
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Pestaña activa: 'resumen' | 'agregar_ronda' | 'cobro'
  const [tab, setTab] = useState<'resumen' | 'agregar_ronda' | 'cobro'>('resumen');

  // Estado para armar una nueva ronda
  const [itemsNuevaRonda, setItemsNuevaRonda] = useState<ItemVenta[]>([]);
  const [notasNuevaRonda, setNotasNuevaRonda] = useState('');
  const [alergiasNuevaRonda, setAlergiasNuevaRonda] = useState<AlergiasComensalValor>(
    ALERGIAS_COMENSAL_VACIAS
  );
  const [enviarAKDS, setEnviarAKDS] = useState(true);
  const [busquedaMenu, setBusquedaMenu] = useState('');
  const [despachandoRonda, setDespachandoRonda] = useState(false);

  // Modal para modificadores en ronda
  const [itemRondaParaModificar, setItemRondaParaModificar] = useState<ItemVenta | null>(null);

  // Modales secundarios
  const [modalDividirOpen, setModalDividirOpen] = useState(false);
  const [modalPrecuentaOpen, setModalPrecuentaOpen] = useState(false);
  const [modalDescuentoOpen, setModalDescuentoOpen] = useState(false);
  const [modalTransferirOpen, setModalTransferirOpen] = useState(false);
  const [modalUnirOpen, setModalUnirOpen] = useState(false);
  const [modalReasignarMeseroOpen, setModalReasignarMeseroOpen] = useState(false);
  const [descuentoMesa, setDescuentoMesa] = useState<DescuentoAplicado | null>(null);

  // Datos para cobro y propina
  const [modoCobro, setModoCobro] = useState<'total' | 'parcial'>('total');
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [montoRecibido, setMontoRecibido] = useState<string>('');
  const [opcionPropina, setOpcionPropina] = useState<OpcionPropina>(0);
  const [cuentaCorrienteMesaId, setCuentaCorrienteMesaId] = useState<string>('');
  const [cargandoCredito, setCargandoCredito] = useState(false);
  const [propinaLibre, setPropinaLibre] = useState<string>('');
  const [montoAbono, setMontoAbono] = useState<string>('');
  const [nombreComensalAbono, setNombreComensalAbono] = useState<string>('');
  const [cobrando, setCobrando] = useState(false);
  const [bonoMesaSeleccionado, setBonoMesaSeleccionado] =
    useState<SeleccionRedencionBono | null>(null);
  const [tiqueteraMesaSeleccionada, setTiqueteraMesaSeleccionada] =
    useState<SeleccionRedencionTiquetera | null>(null);
  const [errorCobroBono, setErrorCobroBono] = useState('');

  useEffect(() => {
    if (modoCobro !== 'total') {
      setBonoMesaSeleccionado(null);
      setTiqueteraMesaSeleccionada(null);
      setErrorCobroBono('');
    }
  }, [modoCobro]);

  useEffect(() => {
    setBonoMesaSeleccionado(null);
    setTiqueteraMesaSeleccionada(null);
    setErrorCobroBono('');
  }, [mesa?.id, cuenta?.id]);

  if (!isOpen || !mesa) return null;

  const badge = getBadgeEstadoMesa(mesa.estado);
  const totalCuenta = cuenta?.total || mesa.totalActual || 0;
  const saldoPendienteBase =
    typeof cuenta?.saldoPendiente === 'number' ? cuenta.saldoPendiente : totalCuenta;

  // Catálogo filtrado para armar la ronda
  const menuFiltrado = useMemo(() => {
    const q = busquedaMenu.trim().toLowerCase();
    const prods = productos
      .filter((p) => p.disponible)
      .filter((p) => !q || p.nombre.toLowerCase().includes(q) || (p.categoria && p.categoria.toLowerCase().includes(q)))
      .map((p) => ({
        tipo: 'producto' as const,
        id: p.id,
        nombre: p.nombre,
        precio: p.precio,
        categoria: p.categoria,
      }));

    const cmbs = combos
      .filter((c) => c.disponible)
      .filter((c) => !q || c.nombre.toLowerCase().includes(q) || (c.categoria && c.categoria.toLowerCase().includes(q)))
      .map((c) => ({
        tipo: 'combo' as const,
        id: c.id,
        nombre: c.nombre,
        precio: c.precioEspecial,
        categoria: c.categoria,
      }));

    return [...prods, ...cmbs];
  }, [productos, combos, busquedaMenu]);

  // Manejo de ítems en la ronda
  const handleIncrementarItemRonda = (
    tipo: 'producto' | 'combo',
    id: string,
    nombre: string,
    precioUnitario: number
  ) => {
    setItemsNuevaRonda((prev) => {
      const idx = prev.findIndex((it) => it.tipo === tipo && it.referenciaId === id);
      if (idx >= 0) {
        const clon = [...prev];
        const itemActual = clon[idx];
        const nuevaCant = itemActual.cantidad + 1;
        clon[idx] = {
          ...itemActual,
          cantidad: nuevaCant,
          subtotal: nuevaCant * itemActual.precioUnitario,
        };
        return clon;
      }
      return [
        ...prev,
        {
          tipo,
          referenciaId: id,
          nombre,
          cantidad: 1,
          precioUnitario,
          subtotal: precioUnitario,
        },
      ];
    });
  };

  const handleDecrementarItemRonda = (tipo: 'producto' | 'combo', id: string) => {
    setItemsNuevaRonda((prev) => {
      const idx = prev.findIndex((it) => it.tipo === tipo && it.referenciaId === id);
      if (idx < 0) return prev;
      const clon = [...prev];
      const itemActual = clon[idx];
      if (itemActual.cantidad > 1) {
        const nuevaCant = itemActual.cantidad - 1;
        clon[idx] = {
          ...itemActual,
          cantidad: nuevaCant,
          subtotal: nuevaCant * itemActual.precioUnitario,
        };
        return clon;
      }
      return clon.filter((_, i) => i !== idx);
    });
  };

  const handleGuardarModificadoresRonda = (modificadores: string[], notas?: string) => {
    if (!itemRondaParaModificar) return;
    setItemsNuevaRonda((prev) =>
      prev.map((it) =>
        it.tipo === itemRondaParaModificar.tipo && it.referenciaId === itemRondaParaModificar.referenciaId
          ? {
              ...it,
              modificadores: modificadores.length > 0 ? [...modificadores] : undefined,
              notas: notas && notas.trim() ? notas.trim() : undefined,
            }
          : it
      )
    );
  };

  const totalNuevaRonda = itemsNuevaRonda.reduce((acc, it) => acc + it.subtotal, 0);
  const perfilDieteticoLookup = construirLookupPerfilDietetico(productos, combos);
  const alergiasRonda = sanitizarAlergiasComensal(alergiasNuevaRonda);
  const conflictosRonda = detectarConflictosAlergia(
    itemsNuevaRonda,
    alergiasRonda,
    perfilDieteticoLookup
  );

  const handleEnviarRonda = async () => {
    if (!cuenta?.id || itemsNuevaRonda.length === 0 || despachandoRonda) return;
    setDespachandoRonda(true);
    try {
      await onAgregarRonda(cuenta.id, {
        items: itemsNuevaRonda,
        notas: notasNuevaRonda.trim() || undefined,
        enviarAKDS,
        ...(alergiasRonda ? { alergiasComensal: alergiasRonda } : {}),
      });
      setItemsNuevaRonda([]);
      setNotasNuevaRonda('');
      setAlergiasNuevaRonda(ALERGIAS_COMENSAL_VACIAS);
      setTab('resumen');
    } finally {
      setDespachandoRonda(false);
    }
  };

  // Cálculos para cobro, descuentos y propinas
  const baseCobro = modoCobro === 'parcial' ? Math.max(0, parseInt(montoAbono, 10) || 0) : saldoPendienteBase;
  const descuentoActivo = modoCobro === 'total' && descuentoMesa ? descuentoMesa : null;
  const descuentoCOP = descuentoActivo ? Math.min(baseCobro, descuentoActivo.montoDescontadoCOP) : 0;
  const baseCobroConDescuento = Math.max(0, baseCobro - descuentoCOP);
  const propinaCalculada = calcularPropina(baseCobroConDescuento, opcionPropina, Number(propinaLibre));
  const totalACobrar = baseCobroConDescuento + propinaCalculada;

  const evalBonoMesa =
    modoCobro === 'total' && bonoMesaSeleccionado
      ? evaluarRedencionBono(
          bonoMesaSeleccionado.bono,
          totalACobrar,
          bonoMesaSeleccionado.esMontoPersonalizado
            ? bonoMesaSeleccionado.montoRedimir
            : undefined
        )
      : null;
  const montoBonoMesa =
    modoCobro === 'total' && evalBonoMesa?.valido ? evalBonoMesa.montoAplicable : 0;
  const excedenteMesa =
    modoCobro === 'total' && tiqueteraMesaSeleccionada
      ? Math.max(0, tiqueteraMesaSeleccionada.excedenteCOP)
      : Math.max(0, totalACobrar - montoBonoMesa);

  const cambioCalculado = useMemo(() => {
    if (metodoPago !== 'efectivo' || excedenteMesa <= 0) return 0;
    const recibido = parseInt(montoRecibido, 10) || 0;
    return Math.max(0, recibido - excedenteMesa);
  }, [metodoPago, montoRecibido, excedenteMesa]);

  const handleConfirmarCobro = async () => {
    if (!cuenta?.id || cobrando) return;
    setErrorCobroBono('');
    setCobrando(true);
    try {
      if (modoCobro === 'parcial' && onPagoParcial) {
        const montoNeto = Math.max(0, parseInt(montoAbono, 10) || 0);
        if (montoNeto <= 0) {
          alert('Por favor ingresa un monto válido para el abono.');
          return;
        }
        await onPagoParcial({
          mesaId: mesa.id,
          cuentaId: cuenta.id,
          monto: montoNeto,
          metodoPago,
          propina: propinaCalculada > 0 ? propinaCalculada : undefined,
          clienteNombre: nombreComensalAbono.trim() || undefined,
          montoRecibido: metodoPago === 'efectivo' ? parseInt(montoRecibido, 10) || undefined : undefined,
        });
        setMontoAbono('');
        setNombreComensalAbono('');
        setMontoRecibido('');
        setTab('resumen');
      } else if (modoCobro === 'total' && tiqueteraMesaSeleccionada && onCobrarConTiquetera) {
        await onCobrarConTiquetera({
          mesaId: mesa.id,
          cuentaId: cuenta.id,
          tiqueteraId: tiqueteraMesaSeleccionada.tiquetera.id,
          creditosARedimir: tiqueteraMesaSeleccionada.creditosARedimir,
          excedenteCOP: excedenteMesa,
          metodoPagoExcedente: metodoPago,
          montoRecibido:
            excedenteMesa > 0 && metodoPago === 'efectivo'
              ? parseInt(montoRecibido, 10) || undefined
              : undefined,
        });
        setTiqueteraMesaSeleccionada(null);
        onClose();
      } else if (modoCobro === 'total' && bonoMesaSeleccionado && onCobrarConBono) {
        if (!evalBonoMesa?.valido) {
          setErrorCobroBono(
            evalBonoMesa?.motivoRechazo ||
              'El bono seleccionado no es válido para este total.'
          );
          return;
        }
        await onCobrarConBono({
          mesaId: mesa.id,
          cuentaId: cuenta.id,
          bonoId: bonoMesaSeleccionado.bono.id,
          montoARedimir: evalBonoMesa.montoAplicable,
          metodoPagoExcedente: metodoPago,
          propina: propinaCalculada > 0 ? propinaCalculada : undefined,
          descuento: descuentoCOP > 0 ? descuentoCOP : undefined,
          descuentoMotivo: descuentoActivo?.motivo,
          montoRecibido:
            excedenteMesa > 0 && metodoPago === 'efectivo'
              ? parseInt(montoRecibido, 10) || undefined
              : undefined,
        });
        setBonoMesaSeleccionado(null);
        onClose();
      } else {
        await onCobrar({
          mesaId: mesa.id,
          cuentaId: cuenta.id,
          metodoPago,
          propina: propinaCalculada > 0 ? propinaCalculada : undefined,
          descuento: descuentoCOP > 0 ? descuentoCOP : undefined,
          descuentoMotivo: descuentoActivo?.motivo,
          montoRecibido: metodoPago === 'efectivo' ? parseInt(montoRecibido, 10) || undefined : undefined,
          clienteNombre: cuenta.clienteNombre,
          clienteTelefono: cuenta.clienteTelefono,
        });
        onClose();
      }
    } catch (err) {
      setErrorCobroBono(
        err instanceof Error ? err.message : 'No se pudo completar el cobro con bono.'
      );
    } finally {
      setCobrando(false);
    }
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm"
      >
        <div
          ref={modalRef}
          className="relative flex max-h-[95vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-950 p-4 sm:p-6 shadow-2xl"
        >
          {/* Cabecera */}
          <div className="flex items-start justify-between border-b border-neutral-800 pb-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20 font-display text-xl font-black">
                {mesa.numero}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 id={titleId} className="font-display text-xl font-bold text-white">
                    {mesa.nombre}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${badge.colorClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${badge.dotClass}`} />
                    {badge.label}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs text-neutral-400 mt-1">
                  <span>{mesa.zona}</span>
                  {Boolean(mesa.comensales) && (
                    <span className="flex items-center gap-1 text-amber-400 font-semibold">
                      <Users className="h-3 w-3" />
                      {mesa.comensales} personas
                    </span>
                  )}
                  {Boolean(mesa.meseroNombre || mesa.mesero) && (
                    <span className="flex items-center gap-1 text-amber-300 font-semibold">
                      <User className="h-3 w-3 text-amber-400" />
                      {mesa.meseroNombre || mesa.mesero}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar modal"
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-neutral-900 text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Selector de Pestañas */}
          <nav className="flex items-center gap-2 border-b border-neutral-800 py-2.5">
            <button
              type="button"
              onClick={() => setTab('resumen')}
              aria-pressed={tab === 'resumen'}
              className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold transition-all ${
                tab === 'resumen'
                  ? 'bg-amber-400 text-neutral-950 font-black shadow-md'
                  : 'bg-neutral-900 text-neutral-400 hover:text-white'
              }`}
            >
              Consolidado & Rondas
            </button>
            <button
              type="button"
              onClick={() => setTab('agregar_ronda')}
              aria-pressed={tab === 'agregar_ronda'}
              className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold transition-all ${
                tab === 'agregar_ronda'
                  ? 'bg-amber-400 text-neutral-950 font-black shadow-md'
                  : 'bg-neutral-900 text-neutral-400 hover:text-white'
              }`}
            >
              + Agregar Ronda ({itemsNuevaRonda.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('cobro')}
              aria-pressed={tab === 'cobro'}
              className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold transition-all ${
                tab === 'cobro'
                  ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-neutral-950 font-black shadow-md'
                  : 'bg-neutral-900 text-neutral-400 hover:text-white'
              }`}
            >
              💵 Cobrar Mesa
            </button>
          </nav>

          {/* Contenido según pestaña */}
          <div className="flex-1 overflow-y-auto py-3 space-y-4 pr-1">
            {cargandoCuenta ? (
              <div className="py-12 text-center text-neutral-400 text-sm">
                Cargando cuenta de la mesa...
              </div>
            ) : tab === 'resumen' ? (
              <>
                {/* Banner de Total Acumulado y Saldo Pendiente */}
                <div className="flex items-center justify-between rounded-2xl border-2 border-amber-500/40 bg-amber-950/20 p-4">
                  <div>
                    <span className="text-xs uppercase font-black tracking-wider text-amber-300/90 block">
                      Total Consumos Salón:
                    </span>
                    <span className="font-display text-3xl font-black text-amber-400">
                      {formatCOP(totalCuenta)}
                    </span>
                    {typeof cuenta?.saldoPendiente === 'number' && cuenta.saldoPendiente < totalCuenta && (
                      <span className="text-xs font-bold text-emerald-400 block mt-1">
                        Saldo pendiente: {formatCOP(cuenta.saldoPendiente)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setModalDividirOpen(true)}
                      className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-neutral-900 px-3 py-2 text-xs font-bold text-white border border-neutral-700 hover:bg-neutral-800 active:scale-95 transition-all"
                    >
                      <Divide className="h-4 w-4 text-amber-400" />
                      Dividir
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (cuenta?.id) {
                          onPrecerrar(mesa.id, cuenta.id);
                        }
                        setModalPrecuentaOpen(true);
                      }}
                      className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-neutral-900 px-3 py-2 text-xs font-bold text-white border border-neutral-700 hover:bg-neutral-800 active:scale-95 transition-all"
                    >
                      <Receipt className="h-4 w-4 text-gold-400" />
                      Pre-Cuenta
                    </button>
                    {onTransferirMesa && (
                      <button
                        type="button"
                        onClick={() => setModalTransferirOpen(true)}
                        title="Trasladar consumos a otra mesa libre"
                        className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-neutral-900 px-3 py-2 text-xs font-bold text-white border border-neutral-700 hover:bg-neutral-800 active:scale-95 transition-all"
                      >
                        <ArrowRightLeft className="h-4 w-4 text-amber-400" />
                        Mover
                      </button>
                    )}
                    {onUnirMesas && (
                      <button
                        type="button"
                        onClick={() => setModalUnirOpen(true)}
                        title="Unir consumos con otra mesa ocupada"
                        className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-neutral-900 px-3 py-2 text-xs font-bold text-white border border-neutral-700 hover:bg-neutral-800 active:scale-95 transition-all"
                      >
                        <Merge className="h-4 w-4 text-emerald-400" />
                        Unir
                      </button>
                    )}
                    {onReasignarMesero && (
                      <button
                        type="button"
                        onClick={() => setModalReasignarMeseroOpen(true)}
                        title="Reasignar o cambiar mesero de la mesa"
                        className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-neutral-900 px-3 py-2 text-xs font-bold text-white border border-neutral-700 hover:bg-neutral-800 active:scale-95 transition-all"
                      >
                        <User className="h-4 w-4 text-amber-400" />
                        Mesero
                      </button>
                    )}
                  </div>
                </div>

                {/* Badges de Auditoría de Traslados o Fusiones */}
                {Boolean(
                  (cuenta?.traslados && cuenta.traslados.length > 0) ||
                    (cuenta?.fusiones && cuenta.fusiones.length > 0)
                ) && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    {cuenta?.traslados?.map((tr) => (
                      <span
                        key={tr.id}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 border border-amber-500/30 px-3 py-1.5 text-amber-300 font-semibold"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5 text-amber-400" />
                        Trasladada desde {tr.mesaOrigenNombre}
                        {tr.motivo && <span className="text-neutral-400 text-[11px]">({tr.motivo})</span>}
                      </span>
                    ))}
                    {cuenta?.fusiones?.map((fu) => (
                      <span
                        key={fu.id}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 border border-emerald-500/30 px-3 py-1.5 text-emerald-300 font-semibold"
                      >
                        <Merge className="h-3.5 w-3.5 text-emerald-400" />
                        Incluye consumos de {fu.mesaSecundariaNombre} (+{formatCOP(fu.totalFusionado)})
                      </span>
                    ))}
                  </div>
                )}

                {/* Abonos Parciales Previos (si existen) */}
                {Boolean(cuenta?.pagosParciales && cuenta.pagosParciales.length > 0) && (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                        Abonos Parciales Registrados ({cuenta?.pagosParciales?.length || 0})
                      </span>
                      <span className="text-xs font-mono font-bold text-emerald-400">
                        Total abonado: {formatCOP(cuenta?.totalPagado || 0)}
                      </span>
                    </div>
                    <ul className="space-y-1 text-xs">
                      {cuenta?.pagosParciales?.map((pago, idx) => (
                        <li key={pago.id || idx} className="flex justify-between items-center text-neutral-300 py-1 border-b border-white/5">
                          <span>
                            Abono #{idx + 1} ({pago.clienteNombre || 'Comensal'}) · {pago.metodoPago === 'efectivo' ? '💵 Efectivo' : '📱 Transferencia'}
                          </span>
                          <span className="font-mono font-bold text-emerald-400">{formatCOP(pago.monto)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Lista de Ítems Consolidados */}
                <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400 mb-2">
                    Consumo General ({cuenta?.items?.length || 0} platos/combos)
                  </h3>
                  {cuenta?.items && cuenta.items.length > 0 ? (
                    <ul className="divide-y divide-neutral-800 text-sm">
                      {cuenta.items.map((it, idx) => {
                        const modsStr = formatearModificadoresYNotas(it);
                        return (
                          <li key={`${it.tipo}_${it.referenciaId}_${idx}`} className="py-2 flex items-center justify-between">
                            <div className="flex flex-col min-w-0 pr-2">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-black text-amber-400 bg-amber-950/40 rounded px-1.5 py-0.5">
                                  {it.cantidad}x
                                </span>
                                <span className="font-medium text-white truncate">{it.nombre}</span>
                              </div>
                              {modsStr && (
                                <span className="text-[11px] text-amber-300/80 italic pl-7 mt-0.5">
                                  {modsStr}
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-xs font-bold text-neutral-300 shrink-0">
                              {formatCOP(it.subtotal)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="py-6 text-center text-xs text-neutral-500">
                      Aún no hay consumos registrados en esta mesa. Toca <strong>+ Agregar Ronda</strong> para comenzar.
                    </div>
                  )}
                </div>

                {/* Historial de Rondas Despachadas */}
                {Boolean(cuenta?.rondas && cuenta.rondas.length > 0) && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                      Rondas Despachadas ({cuenta?.rondas?.length || 0})
                    </h3>
                    {cuenta?.rondas?.map((ronda) => (
                      <div
                        key={ronda.id}
                        className="rounded-2xl border border-neutral-800 bg-neutral-900/80 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between border-b border-neutral-800 pb-2 mb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white">Ronda #{ronda.numero}</span>
                            {ronda.enviadoCocina && (
                              <span className="inline-flex items-center gap-1 rounded bg-orange-950/60 border border-orange-500/40 text-[10px] font-bold text-orange-400 px-1.5 py-0.5">
                                <Flame className="h-3 w-3" />
                                Enviada a Cocina (KDS)
                              </span>
                            )}
                          </div>
                          <span className="font-mono font-bold text-amber-400">
                            {formatCOP(ronda.total)}
                          </span>
                        </div>
                        <ul className="space-y-1 text-neutral-300">
                          {ronda.items.map((it, i) => {
                            const mods = formatearModificadoresYNotas(it);
                            return (
                              <li key={i} className="flex justify-between">
                                <span>
                                  {it.cantidad}x {it.nombre} {mods ? <span className="text-amber-300 italic">{mods}</span> : ''}
                                </span>
                                <span className="font-mono text-neutral-400">{formatCOP(it.subtotal)}</span>
                              </li>
                            );
                          })}
                        </ul>
                        {Boolean(ronda.notas) && (
                          <div className="mt-2 text-[11px] text-amber-300/80 italic">
                            Nota de ronda: {ronda.notas}
                          </div>
                        )}
                        {ronda.alergiasComensal && (
                          <div className="mt-1.5 text-[11px] font-bold text-red-300">
                            ⚠ Alergias:{' '}
                            {ronda.alergiasComensal.alergenos.length > 0
                              ? `${formatearAlergenos(ronda.alergiasComensal.alergenos)}${
                                  ronda.alergiasComensal.nota
                                    ? ` · ${ronda.alergiasComensal.nota}`
                                    : ''
                                }`
                              : ronda.alergiasComensal.nota}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : tab === 'agregar_ronda' ? (
              <>
                {/* Armador de Ronda */}
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-neutral-500" />
                    <input
                      type="text"
                      value={busquedaMenu}
                      onChange={(e) => setBusquedaMenu(e.target.value)}
                      placeholder="Buscar producto o combo del menú..."
                      className="w-full rounded-xl border border-neutral-800 bg-neutral-900 py-2.5 pl-9 pr-3 text-xs text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  {/* Lista rápida del catálogo */}
                  <div className="max-h-48 overflow-y-auto space-y-1.5 rounded-xl border border-neutral-800 p-2 bg-neutral-900/50">
                    {menuFiltrado.slice(0, 20).map((it) => (
                      <div
                        key={`${it.tipo}_${it.id}`}
                        className="flex items-center justify-between rounded-lg p-2 hover:bg-neutral-800/80 transition-colors"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="text-xs font-bold text-white truncate">{it.nombre}</p>
                          <p className="text-[11px] font-mono text-amber-400">{formatCOP(it.precio)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleIncrementarItemRonda(it.tipo, it.id, it.nombre, it.precio)}
                          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-amber-400 text-neutral-950 font-bold hover:brightness-110 active:scale-95"
                          aria-label={`Agregar ${it.nombre} a la ronda`}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Resumen de ítems agregados a esta ronda */}
                  <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 mb-2">
                      Ítems en esta nueva ronda ({itemsNuevaRonda.length})
                    </h4>
                    {itemsNuevaRonda.length === 0 ? (
                      <p className="text-xs text-neutral-500 text-center py-4">
                        Selecciona productos arriba para armar la ronda
                      </p>
                    ) : (
                      <ul className="space-y-2 text-xs">
                        {itemsNuevaRonda.map((it, idx) => {
                          const mods = formatearModificadoresYNotas(it);
                          const conflictoItem = conflictosRonda.find((c) => c.itemIndex === idx);
                          return (
                            <li key={`${it.tipo}_${it.referenciaId}`} className="flex flex-col gap-1 border-b border-neutral-800/60 pb-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-white font-medium truncate pr-2">{it.nombre}</span>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-amber-400">{formatCOP(it.subtotal)}</span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleDecrementarItemRonda(it.tipo, it.referenciaId)}
                                      className="h-7 w-7 rounded bg-neutral-800 text-neutral-300 flex items-center justify-center hover:bg-neutral-700"
                                      aria-label="Restar 1"
                                    >
                                      <Minus className="h-3 w-3" />
                                    </button>
                                    <span className="font-mono font-bold px-1 text-white">{it.cantidad}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleIncrementarItemRonda(it.tipo, it.referenciaId, it.nombre, it.precioUnitario)}
                                      className="h-7 w-7 rounded bg-neutral-800 text-neutral-300 flex items-center justify-center hover:bg-neutral-700"
                                      aria-label="Sumar 1"
                                    >
                                      <Plus className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                              </div>

                              {conflictoItem && (
                                <p
                                  role="note"
                                  className="rounded-lg border border-red-500/50 bg-red-950/40 px-2 py-0.5 text-[11px] font-bold text-red-300"
                                >
                                  ⚠ Contiene: {formatearAlergenos(conflictoItem.alergenos)}
                                </p>
                              )}

                              {/* Modificadores o botón para editarlos */}
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] text-amber-300/80 italic truncate">
                                  {mods || 'Sin términos especificados'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setItemRondaParaModificar(it)}
                                  className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 underline"
                                >
                                  ✏️ Términos
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Alergias del comensal */}
                  <AlergiasComensalPanel
                    valor={alergiasNuevaRonda}
                    onChange={setAlergiasNuevaRonda}
                    conflictos={conflictosRonda}
                    disabled={despachandoRonda}
                  />

                  {/* Opciones de despacho */}
                  <div className="space-y-2 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-white select-none">
                      <input
                        type="checkbox"
                        checked={enviarAKDS}
                        onChange={(e) => setEnviarAKDS(e.target.checked)}
                        className="h-4 w-4 rounded border-neutral-700 bg-neutral-900 text-amber-400 focus:ring-amber-400"
                      />
                      <span className="flex items-center gap-1.5">
                        <Flame className="h-4 w-4 text-orange-500" />
                        Despachar inmediatamente a Pantalla de Cocina (KDS)
                      </span>
                    </label>

                    <input
                      type="text"
                      value={notasNuevaRonda}
                      onChange={(e) => setNotasNuevaRonda(e.target.value)}
                      placeholder="Instrucciones generales de la comanda (ej. platos juntos)..."
                      className="w-full rounded-xl border border-neutral-800 bg-neutral-900 py-2.5 px-3 text-xs text-white placeholder-neutral-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-neutral-800">
                    <div>
                      <span className="text-[10px] text-neutral-400 uppercase font-black block">Total Ronda:</span>
                      <span className="font-display text-xl font-black text-amber-400">{formatCOP(totalNuevaRonda)}</span>
                    </div>

                    <button
                      type="button"
                      disabled={itemsNuevaRonda.length === 0 || despachandoRonda}
                      onClick={handleEnviarRonda}
                      className="flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 px-6 py-2.5 text-xs font-black text-neutral-950 shadow-lg hover:brightness-110 active:scale-95 transition-all disabled:opacity-50"
                    >
                      {despachandoRonda ? 'Despachando...' : 'Confirmar y Enviar Ronda'}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Cobro / Abono de Mesa */}
                <div className="space-y-4">
                  {/* Selector de Modo de Cobro: Total vs Parcial */}
                  <div className="grid grid-cols-2 gap-2 bg-neutral-900 p-1 rounded-2xl border border-neutral-800">
                    <button
                      type="button"
                      onClick={() => setModoCobro('total')}
                      aria-pressed={modoCobro === 'total'}
                      className={`min-h-[44px] rounded-xl text-xs font-bold transition-all ${
                        modoCobro === 'total'
                          ? 'bg-amber-400 text-neutral-950 font-black shadow-md'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      Saldar Mesa Completa
                    </button>
                    <button
                      type="button"
                      onClick={() => setModoCobro('parcial')}
                      aria-pressed={modoCobro === 'parcial'}
                      className={`min-h-[44px] rounded-xl text-xs font-bold transition-all ${
                        modoCobro === 'parcial'
                          ? 'bg-emerald-500 text-neutral-950 font-black shadow-md'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      Cobro Parcial / Abono
                    </button>
                  </div>

                  {/* Resumen del Monto a Cobrar */}
                  <div className="rounded-2xl border-2 border-amber-500/40 bg-amber-950/20 p-4 text-center">
                    <span className="text-xs uppercase font-black tracking-wider text-amber-300 block">
                      {modoCobro === 'parcial' ? 'Monto a Abonar (Comensal):' : 'Total a Saldar:'}
                    </span>
                    <span className="font-display text-4xl font-black text-amber-400 tracking-tight my-1 block">
                      {formatCOP(totalACobrar)}
                    </span>
                    <p className="text-xs text-neutral-400">
                      Mesa: {mesa.nombre} · {cuenta?.items?.length || 0} platos consumidos
                      {typeof cuenta?.saldoPendiente === 'number' && (
                        <span> · Saldo pendiente actual: {formatCOP(cuenta.saldoPendiente)}</span>
                      )}
                    </p>
                  </div>

                  {/* Campo específico para Cobro Parcial */}
                  {modoCobro === 'parcial' && (
                    <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 space-y-3">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-neutral-300 mb-1">
                          Monto del Abono en COP
                        </label>
                        <input
                          type="number"
                          min="1"
                          max={saldoPendienteBase}
                          value={montoAbono}
                          onChange={(e) => setMontoAbono(e.target.value)}
                          placeholder={`Ej. ${formatCOP(Math.round(saldoPendienteBase / 2))}`}
                          className="w-full rounded-xl border border-neutral-800 bg-neutral-950 py-2.5 px-3 text-lg font-mono font-bold text-white focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-neutral-300 mb-1">
                          Nombre o Referencia del Comensal (Opcional)
                        </label>
                        <input
                          type="text"
                          value={nombreComensalAbono}
                          onChange={(e) => setNombreComensalAbono(e.target.value)}
                          placeholder="Ej: Juan, Comensal 1..."
                          className="w-full rounded-xl border border-neutral-800 bg-neutral-950 py-2 px-3 text-xs text-white focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* Descuento y Cortesía para Cuenta Completa */}
                  {modoCobro === 'total' && (
                    <div>
                      {descuentoMesa && descuentoMesa.montoDescontadoCOP > 0 ? (
                        <div className="rounded-2xl border border-amber-400/40 bg-amber-950/20 p-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Tag className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-amber-300 truncate">
                                {descuentoMesa.tipo === 'cortesia_100'
                                  ? 'Cortesía 100%'
                                  : descuentoMesa.tipo === 'porcentaje'
                                  ? `Descuento ${descuentoMesa.valor}%`
                                  : 'Descuento Fijo'}
                                {' · '}
                                <span className="font-normal text-neutral-300">{descuentoMesa.motivo}</span>
                              </p>
                              <p className="text-[11px] text-amber-400 font-bold font-display">
                                Ahorro: -{formatCOP(descuentoMesa.montoDescontadoCOP)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setModalDescuentoOpen(true)}
                              className="rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-xs font-semibold text-neutral-300 hover:text-white"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => setDescuentoMesa(null)}
                              aria-label="Quitar descuento de la mesa"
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
                          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-neutral-700 bg-neutral-900/60 px-4 py-2 text-xs font-bold text-neutral-300 hover:border-amber-400/60 hover:text-amber-400 transition-all"
                        >
                          <Tag className="h-4 w-4" aria-hidden="true" />
                          Aplicar Descuento o Cortesía a la Mesa
                        </button>
                      )}
                    </div>
                  )}

                  {/* Propina Voluntaria Sugerida */}
                  <div className="rounded-2xl border border-neutral-800 bg-neutral-900/80 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                        Propina Voluntaria Sugerida
                      </span>
                      <span className="text-xs font-bold text-amber-400">
                        {propinaCalculada > 0 ? `+${formatCOP(propinaCalculada)}` : '0 COP (Opcional)'}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOpcionPropina(0)}
                        aria-pressed={opcionPropina === 0}
                        className={`min-h-[44px] rounded-xl text-xs font-bold transition-all ${
                          opcionPropina === 0
                            ? 'bg-neutral-700 text-white font-black'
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
                        10% Sug.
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
                          placeholder="Monto de propina en COP (ej. 5000)"
                          value={propinaLibre}
                          onChange={(e) => setPropinaLibre(e.target.value)}
                          className="w-full rounded-xl border border-neutral-700 bg-neutral-950 py-2.5 px-3 text-xs text-white focus:border-amber-400 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Redención de Tiquetera de Almuerzos para Cuenta Completa */}
                  {modoCobro === 'total' && onCobrarConTiquetera && tiqueteras.length > 0 && !bonoMesaSeleccionado && (
                    <RedimirTiqueteraSelector
                      tiqueteras={tiqueteras}
                      clienteTelefono={cuenta?.clienteTelefono}
                      seleccionActual={tiqueteraMesaSeleccionada}
                      disabled={cobrando || cargandoCredito}
                      onAplicarTiquetera={(sel) => {
                        setErrorCobroBono('');
                        setBonoMesaSeleccionado(null);
                        setTiqueteraMesaSeleccionada(sel);
                      }}
                    />
                  )}

                  {/* Redención de Bono / Tarjeta Prepago para Cuenta Completa */}
                  {modoCobro === 'total' && onCobrarConBono && bonos.length > 0 && !tiqueteraMesaSeleccionada && (
                    <RedimirBonoSelector
                      bonos={bonos}
                      totalOrden={totalACobrar}
                      seleccionActual={bonoMesaSeleccionado}
                      disabled={cobrando || cargandoCredito}
                      onAplicarBono={(sel) => {
                        setErrorCobroBono('');
                        setTiqueteraMesaSeleccionada(null);
                        setBonoMesaSeleccionado(sel);
                      }}
                    />
                  )}

                  {bonoMesaSeleccionado && montoBonoMesa > 0 && (
                    <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-2.5 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        Bono {bonoMesaSeleccionado.bono.codigo} (-{formatCOP(montoBonoMesa)})
                      </span>
                      <span className="font-display text-base font-black text-white">
                        Excedente: {formatCOP(excedenteMesa)}
                      </span>
                    </div>
                  )}

                  {errorCobroBono && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-300"
                    >
                      {errorCobroBono}
                    </div>
                  )}

                  {/* Método de Pago (oculto si el bono cubre el 100%) */}
                  {excedenteMesa > 0 ? (
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-neutral-300 mb-2">
                        {bonoMesaSeleccionado && montoBonoMesa > 0
                          ? 'Método de Pago del Excedente (Offline)'
                          : 'Método de Pago Offline'}
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setMetodoPago('efectivo')}
                          aria-pressed={metodoPago === 'efectivo'}
                          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-sm font-bold transition-all ${
                            metodoPago === 'efectivo'
                              ? 'border-amber-400 bg-amber-400 text-neutral-950 shadow-md font-black'
                              : 'border-neutral-800 bg-neutral-900 text-neutral-300 hover:bg-neutral-800'
                          }`}
                        >
                          💵 Efectivo
                        </button>

                        <button
                          type="button"
                          onClick={() => setMetodoPago('transferencia')}
                          aria-pressed={metodoPago === 'transferencia'}
                          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-sm font-bold transition-all ${
                            metodoPago === 'transferencia'
                              ? 'border-amber-400 bg-amber-400 text-neutral-950 shadow-md font-black'
                              : 'border-neutral-800 bg-neutral-900 text-neutral-300 hover:bg-neutral-800'
                          }`}
                        >
                          📱 Transferencia
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* Cálculo de Efectivo y Vueltas */}
                  {excedenteMesa > 0 && metodoPago === 'efectivo' && (
                    <div className="space-y-3 rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
                      <label className="block text-xs font-bold uppercase tracking-wider text-neutral-300">
                        {bonoMesaSeleccionado && montoBonoMesa > 0
                          ? 'Monto recibido por excedente'
                          : 'Monto recibido del comensal'}
                      </label>
                      <input
                        type="number"
                        value={montoRecibido}
                        onChange={(e) => setMontoRecibido(e.target.value)}
                        placeholder={`Ej. ${formatCOP(excedenteMesa)}`}
                        className="w-full rounded-xl border border-neutral-800 bg-neutral-950 py-2.5 px-3 text-lg font-mono font-bold text-white focus:border-amber-400 focus:outline-none"
                      />

                      {Boolean(montoRecibido) && (
                        <div className="flex items-center justify-between pt-2 border-t border-neutral-800 text-sm">
                          <span className="text-neutral-400 font-medium">Cambio / Vueltas:</span>
                          <span className="font-display text-2xl font-black text-emerald-400">
                            {formatCOP(cambioCalculado)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={
                        cobrando ||
                        (modoCobro === 'parcial' && (!montoAbono || parseInt(montoAbono, 10) <= 0)) ||
                        (excedenteMesa > 0 && metodoPago === 'efectivo' && Boolean(montoRecibido) && parseInt(montoRecibido, 10) < excedenteMesa)
                      }
                      onClick={handleConfirmarCobro}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-6 py-3 text-sm font-black text-white shadow-xl hover:brightness-110 active:scale-95 transition-all disabled:opacity-50"
                    >
                      <Check className="h-5 w-5" />
                      {cobrando
                        ? 'Procesando cobro...'
                        : modoCobro === 'parcial'
                        ? 'Registrar Abono Parcial y Emitir Ticket'
                        : tiqueteraMesaSeleccionada
                        ? excedenteMesa === 0
                          ? 'Confirmar Pago con Tiquetera y Liberar Mesa'
                          : `Redimir Tiquetera, Cobrar ${formatCOP(excedenteMesa)} y Liberar Mesa`
                        : bonoMesaSeleccionado && montoBonoMesa > 0
                        ? excedenteMesa === 0
                          ? 'Confirmar Pago 100% con Bono y Liberar Mesa'
                          : `Redimir Bono, Cobrar ${formatCOP(excedenteMesa)} y Liberar Mesa`
                        : 'Confirmar Cobro Final, Emitir Ticket y Liberar Mesa'}
                    </button>
                  </div>

                  {/* Cargar cuenta completa a Cuenta Corriente (Fiado Controlado) */}
                  {!bonoMesaSeleccionado && !tiqueteraMesaSeleccionada && modoCobro === 'total' && onCargarACredito && cuentasCorrientes.length > 0 && cuenta && (() => {
                    const cuentasActivas = cuentasCorrientes.filter((c) => c.estado === 'activa');
                    const ccSeleccionada = cuentasActivas.find((c) => c.id === cuentaCorrienteMesaId) || null;
                    const evalCupoMesa = ccSeleccionada
                      ? evaluarDisponibilidadCupo(ccSeleccionada, totalACobrar)
                      : null;

                    return (
                      <div className="rounded-2xl border border-sky-500/30 bg-sky-950/20 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-sky-300">
                            <CreditCard className="h-4 w-4" aria-hidden="true" />
                            Cargar a Cuenta Corriente (Fiado)
                          </span>
                          {evalCupoMesa && (
                            <span className="text-xs font-bold text-emerald-400">
                              Disp: {formatCOP(evalCupoMesa.cupoDisponible)}
                            </span>
                          )}
                        </div>

                        <select
                          value={cuentaCorrienteMesaId}
                          onChange={(e) => setCuentaCorrienteMesaId(e.target.value)}
                          aria-label="Seleccionar cuenta corriente para fiado de mesa"
                          className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs text-white focus:border-sky-400 focus:outline-none"
                        >
                          <option value="">Selecciona cliente con cupo autorizado...</option>
                          {cuentasActivas.map((cc) => (
                            <option key={cc.id} value={cc.id}>
                              {cc.clienteNombre}
                              {cc.empresa ? ` (${cc.empresa})` : ''} · Disp:{' '}
                              {formatCOP(Math.max(0, cc.cupoCredito - cc.saldoActual))}
                            </option>
                          ))}
                        </select>

                        {evalCupoMesa && !evalCupoMesa.puedeFiarse && evalCupoMesa.motivoRechazo && (
                          <p className="text-[11px] font-semibold text-red-300">
                            {evalCupoMesa.motivoRechazo}
                          </p>
                        )}

                        <button
                          type="button"
                          disabled={
                            cargandoCredito ||
                            cobrando ||
                            !ccSeleccionada ||
                            !evalCupoMesa?.puedeFiarse
                          }
                          onClick={async () => {
                            if (!ccSeleccionada) return;
                            setCargandoCredito(true);
                            try {
                              await onCargarACredito({
                                mesaId: mesa.id,
                                cuentaId: cuenta.id,
                                cuentaCorrienteId: ccSeleccionada.id,
                                propina: propinaCalculada > 0 ? propinaCalculada : undefined,
                                descuento: descuentoCOP > 0 ? descuentoCOP : undefined,
                                descuentoMotivo: descuentoActivo?.motivo || undefined,
                              });
                              setCuentaCorrienteMesaId('');
                              onClose();
                            } finally {
                              setCargandoCredito(false);
                            }
                          }}
                          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-sky-400/50 bg-sky-500/20 px-4 text-xs font-black text-sky-200 hover:bg-sky-500/30 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <CreditCard className="h-4 w-4" aria-hidden="true" />
                          {cargandoCredito
                            ? 'Cargando a cartera...'
                            : `Cargar ${formatCOP(totalACobrar)} a Cuenta Corriente y Liberar Mesa`}
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </>
            )}
          </div>

          {/* Barra Inferior */}
          <div className="border-t border-neutral-800 pt-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                if (cuenta?.id && confirm('¿Estás seguro de cancelar esta cuenta y liberar la mesa?')) {
                  onCancelarCuenta(mesa.id, cuenta.id, 'Cancelado por el operador');
                  onClose();
                }
              }}
              className="text-xs font-semibold text-red-400 hover:text-red-300 flex items-center gap-1 p-2 rounded-lg hover:bg-red-950/30 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Cancelar Cuenta
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl bg-neutral-900 px-4 py-2 text-xs font-bold text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors"
            >
              Cerrar Vista
            </button>
          </div>
        </div>
      </div>

      {/* Modal de Dividir Cuenta */}
      <DividirCuentaModal
        isOpen={modalDividirOpen}
        mesaNombre={mesa.nombre}
        totalCuenta={totalCuenta}
        comensalesIniciales={mesa.comensales || 2}
        onClose={() => setModalDividirOpen(false)}
        onCobrarParte={(montoPorPersona) => {
          setTab('cobro');
          setModoCobro('parcial');
          setMontoAbono(String(montoPorPersona));
          setModalDividirOpen(false);
        }}
      />

      {/* Modal de Precuenta */}
      <PrecuentaModal
        isOpen={modalPrecuentaOpen}
        cuenta={cuenta}
        negocioNombre={negocioNombre}
        onClose={() => setModalPrecuentaOpen(false)}
        onProcederCobro={() => setTab('cobro')}
      />

      {/* Modal de Modificadores en Ronda */}
      <ModificadorItemModal
        isOpen={Boolean(itemRondaParaModificar)}
        item={itemRondaParaModificar}
        onClose={() => setItemRondaParaModificar(null)}
        onGuardar={handleGuardarModificadoresRonda}
      />

      {/* Modal de Descuento y Cortesía a la Mesa */}
      <AplicarDescuentoModal
        isOpen={modalDescuentoOpen}
        subtotal={saldoPendienteBase}
        descuentoActual={descuentoMesa}
        onAplicarDescuento={(desc) => setDescuentoMesa(desc)}
        onRemoverDescuento={() => setDescuentoMesa(null)}
        onClose={() => setModalDescuentoOpen(false)}
      />

      {/* Modal de Traslado de Mesa */}
      {onTransferirMesa && cuenta && (
        <TransferirMesaModal
          isOpen={modalTransferirOpen}
          mesaActual={mesa}
          mesas={mesas}
          onClose={() => setModalTransferirOpen(false)}
          onTransferir={async (params) => {
            await onTransferirMesa({
              mesaOrigenId: params.mesaOrigenId,
              mesaDestinoId: params.mesaDestinoId,
              cuentaId: cuenta.id,
              motivo: params.motivo,
            });
            setModalTransferirOpen(false);
            onClose();
          }}
        />
      )}

      {/* Modal de Unión / Fusión de Mesas */}
      {onUnirMesas && (
        <UnirMesasModal
          isOpen={modalUnirOpen}
          mesaPrincipal={mesa}
          cuentaPrincipal={cuenta}
          mesas={mesas}
          onClose={() => setModalUnirOpen(false)}
          onUnirMesas={async (params) => {
            await onUnirMesas(params);
            setModalUnirOpen(false);
          }}
        />
      )}

      {/* Modal de Reasignar Mesero */}
      {onReasignarMesero && mesa && (
        <ReasignarMeseroModal
          isOpen={modalReasignarMeseroOpen}
          mesa={mesa}
          meserosDisponibles={meserosDisponibles}
          onClose={() => setModalReasignarMeseroOpen(false)}
          onConfirmarReasignacion={async (mesaId, nuevoMesero) => {
            await onReasignarMesero(mesaId, nuevoMesero);
            setModalReasignarMeseroOpen(false);
          }}
        />
      )}
    </>
  );
}
