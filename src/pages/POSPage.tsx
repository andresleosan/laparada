// src/pages/POSPage.tsx
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, Briefcase, Clock, Gift, Layers, Receipt, ShoppingCart, Tablet, Ticket, Utensils, Wallet } from 'lucide-react';
import type {
  AlergiasComensal,
  Combo,
  ConfiguracionZonasDomicilio,
  CotizacionComercial,
  CrearCotizacionInput,
  Domicilio,
  ItemVenta,
  MetodoPago,
  TicketVentaData,
  TipoEntrega,
} from '@/types';
import { useNegocio } from '@/context/NegocioContext';
import { useProductos } from '@/hooks/useProductos';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { usePromociones } from '@/hooks/usePromociones';
import { useCartera } from '@/hooks/useCartera';
import { useBonos } from '@/hooks/useBonos';
import { useTiqueteras } from '@/hooks/useTiqueteras';
import { parseFechaCartera } from '@/utils/carteraUtils';
import { Catalogo } from '@/components/pos/Catalogo';
import { Carrito } from '@/components/pos/Carrito';
import { SarinVoiceAssistant } from '@/components/pos/SarinVoiceAssistant';
import { OfflineStatusBanner } from '@/components/pos/OfflineStatusBanner';
import { TicketVentaModal } from '@/components/pos/TicketVentaModal';
import { ArmaTuComboModal } from '@/components/pos/ArmaTuComboModal';
import { KioscoTurnosDrawer } from '@/components/pos/KioscoTurnosDrawer';
import { Control86DrawerModal } from '@/components/control86/Control86DrawerModal';
import {
  calcularResumenTablero86,
  validarLimitePorcionesCarrito,
} from '@/utils/control86Utils';
import {
  ConvertirCotizacionModal,
  CotizacionFormModal,
  CotizacionesPosDrawer,
  type CotizacionFormPrefill,
} from '@/components/cotizaciones';
import {
  convertirCotizacionAVentaYComanda,
  crearCotizacion,
  suscribirCotizaciones,
} from '@/services/cotizacionesService';
import {
  generarCodigoCotizacion,
  obtenerEstadoEfectivoCotizacion,
} from '@/utils/cotizacionesUtils';
import { onPedidosKioscoPendientesChange } from '@/services/kioscoService';
import type { SarinVoiceMatchedItem } from '@/utils/sarinVoicePos';
import { createToast } from '@/components/ui/Toast';
import {
  anularVentaPorVoz,
  getSarinOperationalSnapshot,
  uploadFotoTransferencia,
} from '@/services/ventasService';
import {
  crearDomicilioDesdePos,
  onConfiguracionZonasDomicilioChange,
} from '@/services/domiciliosService';
import { getConfiguracionZonasDefault } from '@/utils/despachoDomiciliosUtils';
import {
  calcularSubtotal,
  decrementarItem,
  incrementarItem,
  limpiarCarrito,
} from '@/utils/carritoUtils';
import { formatCOP } from '@/utils/formatCOP';
import { formatHora } from '@/utils/dateUtils';
import { useHoraActual } from '@/hooks/useHoraActual';
import { useClientes } from '@/hooks/useClientes';
import { useInventario } from '@/hooks/useInventario';
import { useFacturacion } from '@/hooks/useFacturacion';
import {
  calcularDesgloseFiscal,
  formatearConsecutivoFiscal,
} from '@/utils/facturacionUtils';
import { generarUrlEncuestaPublica } from '@/utils/satisfaccionUtils';
import {
  evaluarEstadoStockCombo,
  evaluarEstadoStockProducto,
} from '@/utils/recetasEscandallo';
import { esComboPersonalizable } from '@/utils/combosPersonalizablesUtils';
import type { Cliente } from '@/types';

export function POSPage() {
  const { negocioActual, usuarioNegocio, esSuperAdmin } = useNegocio();
  const { productos, combos, loading } = useProductos();
  const { insumos } = useInventario();
  const {
    isOnline,
    ventasPendientes,
    cantidadPendientes,
    sincronizando,
    sincronizarAhora,
    guardarVentaConFallback,
    descartarVentaPendiente,
  } = useOfflineSync(negocioActual.id);
  const { clientes, canjearRecompensa } = useClientes(negocioActual.id);
  const { cuentaPorClienteId, metricas: metricasCartera, registrarConsumo: registrarConsumoCredito } =
    useCartera(negocioActual.id);
  const {
    bonos,
    metricas: metricasBonos,
    registrarVentaConBono,
  } = useBonos(negocioActual.id);
  const {
    tiqueterasActivas,
    metricas: metricasTiqueteras,
    registrarVentaConTiquetera,
  } = useTiqueteras(negocioActual.id);
  const { promociones, registrarUsoCuponAction } = usePromociones();
  const {
    configuracion: configFiscal,
    evaluacionResolucion,
    asignarConsecutivo,
  } = useFacturacion();

  const [items, setItems] = useState<ItemVenta[]>([]);
  const [clienteSeleccionado, setClienteSeleccionado] = useState<Cliente | null>(null);
  const [registrando, setRegistrando] = useState(false);
  const [ticketComprobante, setTicketComprobante] = useState<TicketVentaData | null>(null);
  const [modalTicketOpen, setModalTicketOpen] = useState(false);
  const [modalControl86Open, setModalControl86Open] = useState(false);
  const [pedidosKiosco, setPedidosKiosco] = useState<Domicilio[]>([]);
  const [modalKioscoOpen, setModalKioscoOpen] = useState(false);
  const [cotizacionesActivas, setCotizacionesActivas] = useState<CotizacionComercial[]>([]);
  const [modalCotizacionesOpen, setModalCotizacionesOpen] = useState(false);
  const [cotizacionConvertirPos, setCotizacionConvertirPos] =
    useState<CotizacionComercial | null>(null);
  const [prefillNuevaCotizacion, setPrefillNuevaCotizacion] =
    useState<CotizacionFormPrefill | null>(null);
  const [modalNuevaCotizacionPosOpen, setModalNuevaCotizacionPosOpen] = useState(false);
  const [procesandoCotizacionPos, setProcesandoCotizacionPos] = useState(false);
  const [comboParaPersonalizar, setComboParaPersonalizar] = useState<Combo | null>(null);
  const [itemComboEditando, setItemComboEditando] = useState<{
    item: ItemVenta;
    index: number;
  } | null>(null);
  const [configZonas, setConfigZonas] = useState<ConfiguracionZonasDomicilio>(() =>
    getConfiguracionZonasDefault(negocioActual.id)
  );
  const checkoutLockRef = useRef(false);
  const ahora = useHoraActual();
  const puedeAnularVenta = esSuperAdmin || usuarioNegocio?.rol === 'admin';
  const resumen86 = calcularResumenTablero86(productos, combos, ahora);

  // Suscripción al tarifario de zonas para cálculo automático en domicilios
  useEffect(() => {
    setConfigZonas(getConfiguracionZonasDefault(negocioActual.id));
    const unsub = onConfiguracionZonasDomicilioChange(negocioActual.id, setConfigZonas);
    return () => unsub();
  }, [negocioActual.id]);

  // Suscripción reactiva a turnos de kiosco pendientes de pago en caja
  useEffect(() => {
    const unsub = onPedidosKioscoPendientesChange(negocioActual.id, (pedidos) => {
      setPedidosKiosco(pedidos);
    });
    return () => unsub();
  }, [negocioActual.id]);

  // Suscripción reactiva a cotizaciones comerciales para conversión o carga rápida en POS
  useEffect(() => {
    const unsub = suscribirCotizaciones(
      negocioActual.id,
      (lista) => {
        setCotizacionesActivas(lista);
      },
      undefined,
      { limite: 40 }
    );
    return () => unsub();
  }, [negocioActual.id]);

  const cuentaCorrienteSeleccionada = clienteSeleccionado
    ? cuentaPorClienteId.get(clienteSeleccionado.id) || null
    : null;

  const handleRegistrarConsumoCreditoPOS = async (params: {
    cuentaCorrienteId: string;
    subtotal: number;
    descuento?: number;
    descuentoMotivo?: string;
    propina?: number;
    total: number;
  }) => {
    if (checkoutLockRef.current) return;
    if (items.length === 0) {
      createToast('El carrito está vacío', 'error');
      return;
    }
    checkoutLockRef.current = true;
    setRegistrando(true);
    try {
      const { cuenta, movimiento } = await registrarConsumoCredito(
        {
          cuentaCorrienteId: params.cuentaCorrienteId,
          monto: params.total,
          origen: 'pos',
          items: [...items],
          responsableNombre: usuarioNegocio?.nombre || usuarioNegocio?.email || 'Cajero POS',
        },
        { productos, combos }
      );

      const cupoDisponibleRestante = Math.max(0, cuenta.cupoCredito - cuenta.saldoActual);
      const nuevoTicket: TicketVentaData = {
        ventaId: movimiento.codigoComprobante,
        negocioNombre: negocioActual.nombre || 'La Parada',
        negocioSlug: negocioActual.slug,
        negocioDireccion: negocioActual.direccion,
        negocioTelefono: negocioActual.telefono,
        fecha: new Date(),
        items: [...items],
        subtotal: params.subtotal,
        descuento: params.descuento,
        descuentoMotivo: params.descuentoMotivo,
        propina: params.propina,
        total: params.total,
        metodoPago: 'efectivo',
        tipoEntrega: 'mostrador',
        clienteNombre: cuenta.clienteNombre,
        clienteTelefono: cuenta.clienteTelefono,
        esVentaCredito: true,
        saldoCarteraResultante: cuenta.saldoActual,
        cupoDisponibleRestante,
        fechaVencimientoCredito: parseFechaCartera(movimiento.fechaVencimiento) || undefined,
      };

      setTicketComprobante(nuevoTicket);
      setModalTicketOpen(true);
      setItems(limpiarCarrito());
      createToast(
        `Consumo cargado a cuenta de ${cuenta.clienteNombre} (${movimiento.codigoComprobante})`,
        'success',
        4000
      );
    } finally {
      setRegistrando(false);
      checkoutLockRef.current = false;
    }
  };

  const handleRegistrarVentaConBonoPOS = async (params: {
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
  }) => {
    if (!isOnline) {
      throw new Error(
        'La redención de bonos y tarjetas prepago requiere conexión para validar el saldo en tiempo real.'
      );
    }
    if (checkoutLockRef.current) return;
    if (items.length === 0) {
      createToast('El carrito está vacío', 'error');
      return;
    }
    checkoutLockRef.current = true;
    setRegistrando(true);

    try {
      const excedenteEstimado = Math.max(0, params.total - params.montoARedimir);
      let fotoPath: string | undefined;
      if (
        excedenteEstimado > 0 &&
        params.metodoPagoExcedente === 'transferencia' &&
        params.fotoTransferencia
      ) {
        fotoPath = await uploadFotoTransferencia(
          params.fotoTransferencia,
          negocioActual.id
        );
      }

      let consecutivoFiscalAsignado: string | undefined;
      let baseGravableCalculada: number | undefined;
      let valorImpuestoCalculado: number | undefined;
      let datosFiscales:
        | (TicketVentaData['datosFiscales'] & {
            consecutivoFiscal: string;
            baseGravable: number;
            valorImpuesto: number;
            tarifaImpuesto: number;
            tipoImpuesto: 'inc' | 'iva' | 'ninguno';
            resolucionDian: string;
          })
        | undefined;

      if (configFiscal?.habilitado) {
        const desglose = calcularDesgloseFiscal(
          params.total,
          configFiscal.tarifaDefault.porcentaje,
          configFiscal.preciosIncluyenImpuesto,
          configFiscal.tarifaDefault.tipo
        );
        baseGravableCalculada = desglose.baseGravable;
        valorImpuestoCalculado = desglose.valorImpuesto;

        try {
          const consecutivoInfo = await asignarConsecutivo();
          consecutivoFiscalAsignado = consecutivoInfo.consecutivoFiscal;
        } catch (err) {
          console.warn('Fallback al generar consecutivo fiscal:', err);
          consecutivoFiscalAsignado = formatearConsecutivoFiscal(
            configFiscal.resolucion.prefijo,
            configFiscal.resolucion.consecutivoActual
          );
        }

        datosFiscales = {
          razonSocial: configFiscal.razonSocial,
          nombreComercial: configFiscal.nombreComercial,
          nit: configFiscal.nit,
          dv: configFiscal.dv,
          regimen: configFiscal.regimenFiscal,
          responsabilidad: configFiscal.responsabilidad,
          direccionFiscal: configFiscal.direccionFiscal,
          municipio: configFiscal.municipio,
          departamento: configFiscal.departamento,
          telefono: configFiscal.telefonoContacto,
          consecutivoFiscal: consecutivoFiscalAsignado,
          numeroResolucion: configFiscal.resolucion.numeroResolucion,
          prefijo: configFiscal.resolucion.prefijo,
          rangoTexto: `del ${configFiscal.resolucion.rangoInicial} al ${configFiscal.resolucion.rangoFinal}`,
          vigenciaTexto: `hasta ${configFiscal.resolucion.fechaVencimiento}`,
          baseGravable: baseGravableCalculada,
          impuesto: valorImpuestoCalculado,
          tarifa: configFiscal.tarifaDefault.porcentaje,
          tipoImpuesto: configFiscal.tarifaDefault.tipo,
          leyenda: configFiscal.leyendaFiscal,
          valorImpuesto: valorImpuestoCalculado,
          tarifaImpuesto: configFiscal.tarifaDefault.porcentaje,
          resolucionDian: configFiscal.resolucion.numeroResolucion,
        };
      }

      const resultado = await registrarVentaConBono(
        {
          bonoId: params.bonoId,
          montoARedimir: params.montoARedimir,
          items: [...items],
          subtotal: params.subtotal,
          descuento: params.descuento,
          descuentoMotivo: params.descuentoMotivo,
          propina: params.propina,
          total: params.total,
          metodoPagoExcedente: params.metodoPagoExcedente,
          fotoTransferenciaPath: fotoPath,
          clienteNombre: params.clienteNombre,
          clienteTelefono: params.clienteTelefono,
          origen: 'pos',
          responsableNombre:
            usuarioNegocio?.nombre || usuarioNegocio?.email || 'Cajero POS',
          datosFiscales,
        },
        { productos, combos }
      );

      if (params.promocionId) {
        void registrarUsoCuponAction(params.promocionId);
      }

      const cambio =
        resultado.excedentePagado > 0 &&
        params.metodoPagoExcedente === 'efectivo' &&
        typeof params.montoRecibido === 'number' &&
        params.montoRecibido >= resultado.excedentePagado
          ? params.montoRecibido - resultado.excedentePagado
          : undefined;

      const nuevoTicket: TicketVentaData = {
        ventaId: resultado.ventaId,
        negocioNombre: negocioActual.nombre || 'La Parada',
        negocioSlug: negocioActual.slug,
        negocioDireccion: negocioActual.direccion,
        negocioTelefono: negocioActual.telefono,
        fecha: new Date(),
        items: [...items],
        subtotal: params.subtotal,
        descuento: params.descuento,
        descuentoMotivo: params.descuentoMotivo,
        propina: params.propina,
        total: params.total,
        metodoPago: params.metodoPagoExcedente,
        tipoEntrega: 'mostrador',
        montoRecibido:
          resultado.excedentePagado > 0 ? params.montoRecibido : undefined,
        cambio,
        clienteNombre: params.clienteNombre || resultado.bono.titularNombre,
        clienteTelefono: params.clienteTelefono || resultado.bono.titularTelefono,
        bonoCodigo: resultado.bono.codigo,
        montoBonoRedimido: resultado.montoRedimido,
        saldoBonoRestante: resultado.bono.saldoActual,
        montoExcedentePagado: resultado.excedentePagado,
        encuestaUrl: generarUrlEncuestaPublica({
          negocioId: negocioActual.id,
          ventaId: resultado.ventaId,
          clienteNombre: params.clienteNombre || resultado.bono.titularNombre,
          clienteTelefono: params.clienteTelefono || resultado.bono.titularTelefono,
          canal: 'mostrador_pos',
        }),
        datosFiscales,
      };

      setTicketComprobante(nuevoTicket);
      setModalTicketOpen(true);
      setItems(limpiarCarrito());
      setClienteSeleccionado(null);
      createToast(
        `🎁 Bono ${resultado.bono.codigo} redimido (-${formatCOP(resultado.montoRedimido)}). Saldo bono: ${formatCOP(resultado.bono.saldoActual)}`,
        'success',
        4000
      );
    } finally {
      setRegistrando(false);
      checkoutLockRef.current = false;
    }
  };

  const handleRegistrarVentaConTiqueteraPOS = async (params: {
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
  }) => {
    if (!isOnline) {
      throw new Error(
        'La redención de tiqueteras requiere conexión para validar y descontar comidas en tiempo real.'
      );
    }
    if (checkoutLockRef.current) return;
    if (items.length === 0) {
      createToast('El carrito está vacío', 'error');
      return;
    }
    checkoutLockRef.current = true;
    setRegistrando(true);

    try {
      let fotoPath: string | undefined;
      if (
        params.excedenteCOP > 0 &&
        params.metodoPagoExcedente === 'transferencia' &&
        params.fotoTransferencia
      ) {
        fotoPath = await uploadFotoTransferencia(
          params.fotoTransferencia,
          negocioActual.id
        );
      }

      const resultado = await registrarVentaConTiquetera(
        {
          tiqueteraId: params.tiqueteraId,
          creditosARedimir: params.creditosARedimir,
          items: [...items],
          excedenteCOP: params.excedenteCOP,
          metodoPagoExcedente: params.metodoPagoExcedente,
          fotoTransferenciaPath: fotoPath,
          tipoEntrega: params.tipoEntrega,
          canal: params.tipoEntrega === 'domicilio' ? 'domicilios' : 'pos',
          clienteNombre: params.clienteNombre,
          clienteTelefono: params.clienteTelefono,
          direccion: params.direccion,
          barrio: params.barrio,
          responsableNombre:
            usuarioNegocio?.nombre || usuarioNegocio?.email || 'Cajero POS',
        },
        { productos, combos }
      );

      const cambio =
        resultado.excedentePagado > 0 &&
        params.metodoPagoExcedente === 'efectivo' &&
        typeof params.montoRecibido === 'number' &&
        params.montoRecibido >= resultado.excedentePagado
          ? params.montoRecibido - resultado.excedentePagado
          : undefined;

      const nuevoTicket: TicketVentaData = {
        ventaId: resultado.ventaId,
        negocioNombre: negocioActual.nombre || 'La Parada',
        negocioSlug: negocioActual.slug,
        negocioDireccion: negocioActual.direccion,
        negocioTelefono: negocioActual.telefono,
        fecha: new Date(),
        items: [...items],
        subtotal: resultado.excedentePagado,
        total: resultado.excedentePagado,
        metodoPago: params.metodoPagoExcedente,
        tipoEntrega: params.tipoEntrega,
        montoRecibido:
          resultado.excedentePagado > 0 ? params.montoRecibido : undefined,
        cambio,
        clienteNombre: params.clienteNombre || resultado.tiquetera.titularNombre,
        clienteTelefono:
          params.clienteTelefono || resultado.tiquetera.titularTelefono,
        direccionEntrega: params.tipoEntrega === 'domicilio' ? params.direccion : undefined,
        barrioEntrega: params.tipoEntrega === 'domicilio' ? params.barrio : undefined,
        tiqueteraCodigo: resultado.tiquetera.codigo,
        tiqueteraPlanNombre: resultado.tiquetera.nombrePlan,
        creditosTiqueteraRedimidos: resultado.creditosRedimidos,
        creditosTiqueteraRestantes: resultado.tiquetera.creditosDisponibles,
        montoExcedentePagado: resultado.excedentePagado,
        encuestaUrl: generarUrlEncuestaPublica({
          negocioId: negocioActual.id,
          ventaId: resultado.ventaId,
          clienteNombre: params.clienteNombre || resultado.tiquetera.titularNombre,
          clienteTelefono:
            params.clienteTelefono || resultado.tiquetera.titularTelefono,
          canal: params.tipoEntrega === 'domicilio' ? 'domicilio' : 'mostrador_pos',
        }),
      };

      setTicketComprobante(nuevoTicket);
      setModalTicketOpen(true);
      setItems(limpiarCarrito());
      setClienteSeleccionado(null);
      createToast(
        `🎟️ Tiquetera ${resultado.tiquetera.codigo} (-${resultado.creditosRedimidos} comida). Quedan ${resultado.tiquetera.creditosDisponibles}.`,
        'success',
        4000
      );
    } finally {
      setRegistrando(false);
      checkoutLockRef.current = false;
    }
  };

  const handleAgregarProducto = (producto: typeof productos[0]) => {
    if (registrando) return;
    const cantidadActual =
      items.find((i) => i.tipo === 'producto' && i.referenciaId === producto.id)?.cantidad ?? 0;
    const check86 = validarLimitePorcionesCarrito(producto, cantidadActual, 1, ahora);
    if (!check86.permitido) {
      createToast(check86.motivo || `${producto.nombre} no disponible`, 'error', 3000);
      return;
    }
    const alerta = evaluarEstadoStockProducto(producto.receta, insumos);
    if (alerta.estado === 'agotado') {
      createToast(`${producto.nombre} no se puede agregar: ${alerta.insumoCritico || 'insumo'} agotado`, 'error', 3000);
      return;
    }
    if (alerta.estado === 'bajo_stock') {
      createToast(`⚠️ ${producto.nombre}: ${alerta.insumoCritico} con stock bajo (${alerta.porcionesDisponibles} disp.)`, 'info', 2500);
    }
    setItems((currentItems) =>
      incrementarItem(
        currentItems,
        'producto',
        producto.id,
        producto.nombre,
        producto.precio,
        {
          estacionCocina: producto.estacionCocina,
          tiempoPreparacionMin: producto.tiempoPreparacionMin,
        }
      )
    );
    createToast(`${producto.nombre} agregado al carrito`, 'success', 2000);
  };

  const handleAgregarCombo = (combo: typeof combos[0]) => {
    if (registrando) return;
    const cantidadActual = items
      .filter((i) => i.tipo === 'combo' && i.referenciaId === combo.id)
      .reduce((acc, i) => acc + i.cantidad, 0);
    const check86 = validarLimitePorcionesCarrito(combo, cantidadActual, 1, ahora);
    if (!check86.permitido) {
      createToast(check86.motivo || `${combo.nombre} no disponible`, 'error', 3000);
      return;
    }
    const alerta = evaluarEstadoStockCombo(combo, productos, insumos);
    if (alerta.estado === 'agotado') {
      createToast(`${combo.nombre} no se puede agregar: ${alerta.insumoCritico || 'insumo'} agotado`, 'error', 3000);
      return;
    }
    if (alerta.estado === 'bajo_stock') {
      createToast(`⚠️ ${combo.nombre}: ${alerta.insumoCritico} con stock bajo (${alerta.porcionesDisponibles} disp.)`, 'info', 2500);
    }
    if (esComboPersonalizable(combo)) {
      setItemComboEditando(null);
      setComboParaPersonalizar(combo);
      return;
    }
    setItems((currentItems) =>
      incrementarItem(
        currentItems,
        'combo',
        combo.id,
        combo.nombre,
        combo.precioEspecial,
        {
          estacionCocina: combo.estacionCocina,
          tiempoPreparacionMin: combo.tiempoPreparacionMin,
        }
      )
    );
    createToast(`${combo.nombre} agregado al carrito`, 'success', 2000);
  };

  const handleConfirmarComboPersonalizado = (itemPersonalizado: ItemVenta) => {
    const firmaElecciones = (item: ItemVenta) =>
      JSON.stringify({
        ref: item.referenciaId,
        precio: item.precioUnitario,
        notas: item.notas || '',
        mods: [...(item.modificadores || [])].sort(),
        elecciones: (item.eleccionesCombo || [])
          .map((e) => `${e.grupoId}:${e.opcionId}:${e.cantidad}`)
          .sort(),
      });

    setItems((current) => {
      if (itemComboEditando !== null) {
        return current.map((it, idx) =>
          idx === itemComboEditando.index ? itemPersonalizado : it
        );
      }

      const nuevaFirma = firmaElecciones(itemPersonalizado);
      const existenteIdx = current.findIndex(
        (it) => it.tipo === 'combo' && firmaElecciones(it) === nuevaFirma
      );
      if (existenteIdx >= 0) {
        return current.map((it, idx) => {
          if (idx !== existenteIdx) return it;
          const nuevaCantidad = it.cantidad + itemPersonalizado.cantidad;
          return {
            ...it,
            cantidad: nuevaCantidad,
            subtotal: nuevaCantidad * it.precioUnitario,
          };
        });
      }
      return [...current, itemPersonalizado];
    });

    createToast(
      itemComboEditando !== null
        ? `${itemPersonalizado.nombre} actualizado en el ticket`
        : `${itemPersonalizado.nombre} agregado al ticket`,
      'success',
      2000
    );
    setComboParaPersonalizar(null);
    setItemComboEditando(null);
  };

  const handleRegistrarVenta = async (
    metodoPago: MetodoPago,
    tipoEntrega: TipoEntrega,
    _montoRecibido?: number,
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
    _codigoCupon?: string,
    envioInfo?: {
      costoEnvio?: number;
      zonaDomicilioNombre?: string;
      tiempoEstimadoMin?: number;
      tipoServicio?: 'salon' | 'para_llevar' | 'domicilio';
      costoEmpaque?: number;
      alergiasComensal?: AlergiasComensal;
    }
  ) => {
    if (checkoutLockRef.current) return;
    if (items.length === 0) {
      createToast('El carrito está vacío', 'error');
      return;
    }
    checkoutLockRef.current = true;
    setRegistrando(true);

    try {
      const subtotalConsumos = typeof subtotal === 'number' ? subtotal : items.reduce((sum, item) => sum + item.subtotal, 0);
      const descuentoSeguro = typeof descuento === 'number' && descuento > 0 ? Math.min(subtotalConsumos, descuento) : 0;
      const subtotalConDescuento = Math.max(0, subtotalConsumos - descuentoSeguro);
      const propinaSegura = typeof propina === 'number' && propina > 0 ? propina : 0;
      const costoEnvioSeguro =
        tipoEntrega === 'domicilio' &&
        typeof envioInfo?.costoEnvio === 'number' &&
        envioInfo.costoEnvio > 0
          ? Math.round(envioInfo.costoEnvio)
          : 0;
      const total = subtotalConDescuento + propinaSegura + costoEnvioSeguro;
      let nuevoVentaId: string;
      let esOffline = false;
      let consecutivoFiscalAsignado: string | undefined;
      let baseGravableCalculada: number | undefined;
      let valorImpuestoCalculado: number | undefined;

      if (tipoEntrega === 'domicilio') {
        // Crear domicilio
        await crearDomicilioDesdePos(
          negocioActual.id,
          items,
          total,
          metodoPago,
          clienteNombre || '',
          clienteApellido || '',
          clienteTelefono || '',
          direccion || '',
          barrio || '',
          envioInfo
        );
        nuevoVentaId = `DOM-${Date.now().toString().slice(-6)}`;
        createToast('¡Domicilio registrado exitosamente!', 'success');
      } else {
        // Crear venta normal con respaldo y cola offline si no hay red
        let fotoPath: string | undefined;
        if (metodoPago === 'transferencia' && fotoTransferencia && isOnline) {
          try {
            fotoPath = await uploadFotoTransferencia(fotoTransferencia, negocioActual.id);
          } catch {
            // Si la foto no subió por red, procedemos registrando la venta offline
          }
        }

        const nombreCompleto = [clienteNombre, clienteApellido].filter(Boolean).join(' ') || undefined;

        if (configFiscal?.habilitado) {
          const desglose = calcularDesgloseFiscal(
            total,
            configFiscal.tarifaDefault.porcentaje,
            configFiscal.preciosIncluyenImpuesto,
            configFiscal.tarifaDefault.tipo
          );
          baseGravableCalculada = desglose.baseGravable;
          valorImpuestoCalculado = desglose.valorImpuesto;

          try {
            const consecutivoInfo = await asignarConsecutivo();
            consecutivoFiscalAsignado = consecutivoInfo.consecutivoFiscal;
          } catch (err) {
            console.warn('Fallback al generar consecutivo fiscal:', err);
            consecutivoFiscalAsignado = formatearConsecutivoFiscal(
              configFiscal.resolucion.prefijo,
              configFiscal.resolucion.consecutivoActual
            );
          }
        }

        const resultado = await guardarVentaConFallback({
          items,
          subtotal: subtotalConsumos,
          descuento: descuentoSeguro > 0 ? descuentoSeguro : undefined,
          descuentoMotivo: descuentoMotivo || undefined,
          propina: propinaSegura > 0 ? propinaSegura : undefined,
          total,
          metodoPago,
          tipoEntrega,
          tipoServicio: envioInfo?.tipoServicio || 'salon',
          costoEmpaque: envioInfo?.costoEmpaque,
          clienteTelefono: clienteTelefono || undefined,
          clienteNombre: nombreCompleto,
          direccion: direccion || undefined,
          barrio: barrio || undefined,
          fotoTransferenciaPath: fotoPath,
          consecutivoFiscal: consecutivoFiscalAsignado,
          baseGravable: baseGravableCalculada,
          valorImpuesto: valorImpuestoCalculado,
          tarifaImpuesto: configFiscal?.habilitado ? configFiscal.tarifaDefault.porcentaje : undefined,
          tipoImpuesto: configFiscal?.habilitado ? configFiscal.tarifaDefault.tipo : undefined,
          resolucionDian: configFiscal?.habilitado ? configFiscal.resolucion.numeroResolucion : undefined,
        });

        if (resultado.guardadoEn === 'offline') {
          nuevoVentaId = resultado.ventaOffline.id;
          esOffline = true;
          createToast(
            `💾 Venta guardada sin conexión (${formatCOP(total)}). Quedó en cola local.`,
            'success',
            4000
          );
        } else {
          nuevoVentaId = resultado.ventaId;
          if (promocionId) {
            void registrarUsoCuponAction(promocionId);
          }
          createToast(`¡Venta registrada a las ${formatHora(new Date())}!`, 'success');
        }
      }

      // Preparar el comprobante de venta para impresión o WhatsApp
      const nuevoTicket: TicketVentaData = {
        ventaId: nuevoVentaId,
        negocioNombre: negocioActual.nombre || 'La Parada',
        negocioSlug: negocioActual.slug,
        negocioDireccion: negocioActual.direccion,
        negocioTelefono: negocioActual.telefono,
        fecha: new Date(),
        items: [...items],
        subtotal: subtotalConsumos,
        descuento: descuentoSeguro > 0 ? descuentoSeguro : undefined,
        descuentoMotivo: descuentoMotivo || undefined,
        propina: propinaSegura > 0 ? propinaSegura : undefined,
        total,
        metodoPago,
        tipoEntrega,
        montoRecibido: typeof _montoRecibido === 'number' && _montoRecibido > 0 ? _montoRecibido : undefined,
        cambio: typeof _montoRecibido === 'number' && _montoRecibido >= total ? _montoRecibido - total : undefined,
        clienteNombre: [clienteNombre, clienteApellido].filter(Boolean).join(' ') || undefined,
        clienteTelefono,
        direccionEntrega: direccion,
        barrioEntrega: barrio,
        esOffline,
        encuestaUrl: generarUrlEncuestaPublica({
          negocioId: negocioActual.id,
          ventaId: nuevoVentaId,
          clienteNombre: [clienteNombre, clienteApellido].filter(Boolean).join(' ') || undefined,
          clienteTelefono,
          canal: 'mostrador_pos',
        }),
        datosFiscales:
          configFiscal?.habilitado && consecutivoFiscalAsignado
            ? {
                razonSocial: configFiscal.razonSocial,
                nombreComercial: configFiscal.nombreComercial,
                nit: configFiscal.nit,
                dv: configFiscal.dv,
                regimen: configFiscal.regimenFiscal,
                responsabilidad: configFiscal.responsabilidad,
                direccionFiscal: configFiscal.direccionFiscal,
                municipio: configFiscal.municipio,
                departamento: configFiscal.departamento,
                telefono: configFiscal.telefonoContacto,
                consecutivoFiscal: consecutivoFiscalAsignado,
                numeroResolucion: configFiscal.resolucion.numeroResolucion,
                prefijo: configFiscal.resolucion.prefijo,
                rangoTexto: `del ${configFiscal.resolucion.rangoInicial} al ${configFiscal.resolucion.rangoFinal}`,
                vigenciaTexto: `hasta ${configFiscal.resolucion.fechaVencimiento}`,
                baseGravable: baseGravableCalculada,
                impuesto: valorImpuestoCalculado,
                tarifa: configFiscal.tarifaDefault.porcentaje,
                tipoImpuesto: configFiscal.tarifaDefault.tipo,
                leyenda: configFiscal.leyendaFiscal,
              }
            : undefined,
      };

      setTicketComprobante(nuevoTicket);
      setModalTicketOpen(true);
      setItems(limpiarCarrito());
      setClienteSeleccionado(null);
    } catch (error) {
      const mensaje =
        error instanceof Error ? error.message : 'Error al registrar venta';
      createToast(mensaje, 'error');
    } finally {
      checkoutLockRef.current = false;
      setRegistrando(false);
    }
  };

  const handleCanjearRecompensaPOS = async (clienteId: string) => {
    try {
      const res = await canjearRecompensa(clienteId);
      if (clienteSeleccionado && clienteSeleccionado.id === clienteId) {
        setClienteSeleccionado({
          ...clienteSeleccionado,
          recompensasDisponibles: res.recompensasDisponibles,
          recompensasRedimidas: res.recompensasRedimidas,
        });
      }
      createToast('¡Recompensa de fidelización canjeada! Aplica cortesía o descuento en el ticket si corresponde', 'success');
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al canjear recompensa';
      createToast(mensaje, 'error');
    }
  };

  const handleVoiceDirectSale = async (
    voiceItems: SarinVoiceMatchedItem[],
    metodoPago: MetodoPago
  ): Promise<string | void> => {
    if (checkoutLockRef.current || voiceItems.length === 0) return;
    checkoutLockRef.current = true;
    setRegistrando(true);
    try {
      const total = voiceItems.reduce((sum, item) => sum + item.subtotal, 0);
      let voiceConsecutivo: string | undefined;
      let voiceBase: number | undefined;
      let voiceImpuesto: number | undefined;

      if (configFiscal?.habilitado) {
        const desglose = calcularDesgloseFiscal(
          total,
          configFiscal.tarifaDefault.porcentaje,
          configFiscal.preciosIncluyenImpuesto,
          configFiscal.tarifaDefault.tipo
        );
        voiceBase = desglose.baseGravable;
        voiceImpuesto = desglose.valorImpuesto;

        try {
          const cInfo = await asignarConsecutivo();
          voiceConsecutivo = cInfo.consecutivoFiscal;
        } catch {
          voiceConsecutivo = formatearConsecutivoFiscal(
            configFiscal.resolucion.prefijo,
            configFiscal.resolucion.consecutivoActual
          );
        }
      }

      const resultado = await guardarVentaConFallback({
        items: voiceItems,
        total,
        metodoPago,
        tipoEntrega: 'mostrador',
        consecutivoFiscal: voiceConsecutivo,
        baseGravable: voiceBase,
        valorImpuesto: voiceImpuesto,
        tarifaImpuesto: configFiscal?.habilitado ? configFiscal.tarifaDefault.porcentaje : undefined,
        tipoImpuesto: configFiscal?.habilitado ? configFiscal.tarifaDefault.tipo : undefined,
        resolucionDian: configFiscal?.habilitado ? configFiscal.resolucion.numeroResolucion : undefined,
      });

      const ventaIdGenerado =
        resultado.guardadoEn === 'offline' ? resultado.ventaOffline.id : resultado.ventaId;

      const nuevoTicket: TicketVentaData = {
        ventaId: ventaIdGenerado,
        negocioNombre: negocioActual.nombre || 'La Parada',
        negocioSlug: negocioActual.slug,
        negocioDireccion: negocioActual.direccion,
        negocioTelefono: negocioActual.telefono,
        fecha: new Date(),
        items: [...voiceItems],
        total,
        metodoPago,
        tipoEntrega: 'mostrador',
        esOffline: resultado.guardadoEn === 'offline',
        encuestaUrl: generarUrlEncuestaPublica({
          negocioId: negocioActual.id,
          ventaId: ventaIdGenerado,
          canal: 'mostrador_pos',
        }),
        datosFiscales:
          configFiscal?.habilitado && voiceConsecutivo
            ? {
                razonSocial: configFiscal.razonSocial,
                nombreComercial: configFiscal.nombreComercial,
                nit: configFiscal.nit,
                dv: configFiscal.dv,
                regimen: configFiscal.regimenFiscal,
                responsabilidad: configFiscal.responsabilidad,
                direccionFiscal: configFiscal.direccionFiscal,
                municipio: configFiscal.municipio,
                departamento: configFiscal.departamento,
                telefono: configFiscal.telefonoContacto,
                consecutivoFiscal: voiceConsecutivo,
                numeroResolucion: configFiscal.resolucion.numeroResolucion,
                prefijo: configFiscal.resolucion.prefijo,
                rangoTexto: `del ${configFiscal.resolucion.rangoInicial} al ${configFiscal.resolucion.rangoFinal}`,
                vigenciaTexto: `hasta ${configFiscal.resolucion.fechaVencimiento}`,
                baseGravable: voiceBase,
                impuesto: voiceImpuesto,
                tarifa: configFiscal.tarifaDefault.porcentaje,
                tipoImpuesto: configFiscal.tarifaDefault.tipo,
                leyenda: configFiscal.leyendaFiscal,
              }
            : undefined,
      };
      setTicketComprobante(nuevoTicket);

      if (resultado.guardadoEn === 'offline') {
        createToast(
          `🎙️ Sarin guardó venta sin conexión por ${formatCOP(total)} (${metodoPago})`,
          'success'
        );
        return resultado.ventaOffline.id;
      } else {
        createToast(
          `🎙️ Sarin registró venta por ${formatCOP(total)} (${metodoPago})`,
          'success'
        );
        return resultado.ventaId;
      }
    } catch (error) {
      const mensaje =
        error instanceof Error ? error.message : 'Error al registrar venta por voz';
      createToast(mensaje, 'error');
    } finally {
      checkoutLockRef.current = false;
      setRegistrando(false);
    }
  };

  const handleVoiceUndoDirectSale = async (ventaId: string) => {
    if (checkoutLockRef.current) return;
    checkoutLockRef.current = true;
    setRegistrando(true);
    try {
      const estaEnColaOffline = ventasPendientes.some((v) => v.id === ventaId);
      if (estaEnColaOffline) {
        await descartarVentaPendiente(ventaId);
        createToast('↩️ Venta offline anulada de la cola local', 'success');
      } else {
        await anularVentaPorVoz(ventaId, negocioActual.id);
        createToast('↩️ Venta por voz anulada correctamente', 'success');
      }
    } catch (error) {
      const mensaje =
        error instanceof Error ? error.message : 'No se pudo anular la venta';
      createToast(mensaje, 'error');
      throw error;
    } finally {
      checkoutLockRef.current = false;
      setRegistrando(false);
    }
  };

  const handleCargarLoDeSiempre = (itemsLoDeSiempre: ItemVenta[]) => {
    setItems(itemsLoDeSiempre);
    createToast('⚡ ¡Lo de siempre cargado al ticket!', 'success', 2500);
  };

  const handleVoiceAddItems = (voiceItems: SarinVoiceMatchedItem[]) => {
    setItems((current) => {
      let updated = [...current];
      for (const item of voiceItems) {
        for (let i = 0; i < item.cantidad; i++) {
          updated = incrementarItem(
            updated,
            item.tipo,
            item.referenciaId,
            item.nombre,
            item.precioUnitario
          );
        }
      }
      return updated;
    });
  };

  const handleVoiceRemoveItems = (voiceItems: SarinVoiceMatchedItem[]) => {
    setItems((current) => {
      let updated = [...current];
      for (const item of voiceItems) {
        for (let i = 0; i < item.cantidad; i++) {
          updated = decrementarItem(updated, item.tipo, item.referenciaId);
        }
      }
      return updated;
    });
  };

  const totalTicket = calcularSubtotal(items);
  const cantidadTicket = items.reduce((sum, item) => sum + item.cantidad, 0);
  const cotizacionesOperablesCount = cotizacionesActivas.filter((cot) => {
    const est = obtenerEstadoEfectivoCotizacion(cot);
    return est === 'aprobada' || est === 'enviada' || est === 'borrador';
  }).length;

  const handleGuardarCotizacionDesdePos = async (input: CrearCotizacionInput) => {
    setProcesandoCotizacionPos(true);
    try {
      await crearCotizacion(negocioActual.id, input);
      createToast(
        `✅ Cotización ${input.codigo || ''} guardada. Puedes enviarla por WhatsApp desde Cotizaciones.`,
        'success',
        3500
      );
      setModalNuevaCotizacionPosOpen(false);
      setPrefillNuevaCotizacion(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al guardar cotización desde POS';
      createToast(msg, 'error');
      throw err;
    } finally {
      setProcesandoCotizacionPos(false);
    }
  };

  const handleConvertirCotizacionDesdePos = async (params: {
    cotizacion: CotizacionComercial;
    metodoPagoSaldo: MetodoPago;
    enviarAKDS: boolean;
    descontarInventario: boolean;
    notasCocinaExtra?: string;
  }) => {
    setProcesandoCotizacionPos(true);
    try {
      let datosFiscales:
        | {
            consecutivoFiscal?: string;
            baseGravable?: number;
            valorImpuesto?: number;
            tarifaImpuesto?: number;
            tipoImpuesto?: 'inc' | 'iva' | 'ninguno';
            resolucionDian?: string;
            razonSocial?: string;
            nombreComercial?: string;
            nit?: string;
            dv?: string;
            regimen?: string;
            responsabilidad?: string;
            direccionFiscal?: string;
            municipio?: string;
            departamento?: string;
            telefono?: string;
            prefijo?: string;
            rangoTexto?: string;
            vigenciaTexto?: string;
            leyenda?: string;
          }
        | undefined;

      if (configFiscal?.habilitado) {
        const desglose = calcularDesgloseFiscal(
          params.cotizacion.totalCotizado,
          configFiscal.tarifaDefault.porcentaje,
          configFiscal.preciosIncluyenImpuesto,
          configFiscal.tarifaDefault.tipo
        );
        let consecutivoFiscal: string;
        try {
          const cInfo = await asignarConsecutivo();
          consecutivoFiscal = cInfo.consecutivoFiscal;
        } catch {
          consecutivoFiscal = formatearConsecutivoFiscal(
            configFiscal.resolucion.prefijo,
            configFiscal.resolucion.consecutivoActual
          );
        }
        datosFiscales = {
          consecutivoFiscal,
          baseGravable: desglose.baseGravable,
          valorImpuesto: desglose.valorImpuesto,
          tarifaImpuesto: configFiscal.tarifaDefault.porcentaje,
          tipoImpuesto: configFiscal.tarifaDefault.tipo,
          resolucionDian: configFiscal.resolucion.numeroResolucion,
          razonSocial: configFiscal.razonSocial,
          nombreComercial: configFiscal.nombreComercial,
          nit: configFiscal.nit,
          dv: configFiscal.dv,
          regimen: configFiscal.regimenFiscal,
          responsabilidad: configFiscal.responsabilidad,
          direccionFiscal: configFiscal.direccionFiscal,
          municipio: configFiscal.municipio,
          departamento: configFiscal.departamento,
          telefono: configFiscal.telefonoContacto,
          prefijo: configFiscal.resolucion.prefijo,
          rangoTexto: `del ${configFiscal.resolucion.rangoInicial} al ${configFiscal.resolucion.rangoFinal}`,
          vigenciaTexto: `hasta ${configFiscal.resolucion.fechaVencimiento}`,
          leyenda: configFiscal.leyendaFiscal,
        };
      }

      const resultado = await convertirCotizacionAVentaYComanda(
        negocioActual.id,
        params.cotizacion.id,
        {
          metodoPagoSaldo: params.metodoPagoSaldo,
          enviarAKDS: params.enviarAKDS,
          descontarInventario: params.descontarInventario,
          responsableNombre: usuarioNegocio?.nombre || 'Cajero POS',
          notasCocinaExtra: params.notasCocinaExtra,
          negocioNombre: negocioActual.nombre || 'La Parada',
          negocioSlug: negocioActual.slug,
          negocioDireccion: negocioActual.direccion,
          negocioTelefono: negocioActual.telefono,
          datosFiscales,
        },
        { productos, combos }
      );

      setCotizacionConvertirPos(null);
      setModalCotizacionesOpen(false);
      setTicketComprobante(resultado.ticket);
      setModalTicketOpen(true);
      createToast(
        `🔥 Cotización ${params.cotizacion.codigo} convertida a Venta y despachada${resultado.comandaId ? ' a Cocina KDS' : ''}.`,
        'success',
        4000
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al convertir la cotización';
      createToast(msg, 'error');
      throw err;
    } finally {
      setProcesandoCotizacionPos(false);
    }
  };

  return (
    <div className="px-3 pb-24 pt-4 sm:px-6 lg:px-8 lg:pb-8">
      <div className="mx-auto mb-5 max-w-[1500px]">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-500">Venta rápida</p>
            <h1 className="font-display text-2xl font-black text-white sm:text-3xl">Punto de venta</h1>
            <p className="mt-1 text-sm text-neutral-400">Selecciona productos, revisa el ticket y cobra.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setModalControl86Open(true)}
              aria-label="Abrir Control 86 en vivo y porciones"
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                resumen86.totalEn86 > 0
                  ? 'border-red-500/60 bg-red-950/50 text-red-200 hover:bg-red-900/50'
                  : resumen86.totalUltimasPorciones > 0
                    ? 'border-orange-500/60 bg-orange-950/50 text-orange-200 hover:bg-orange-900/50'
                    : 'border-red-500/40 bg-neutral-900 text-red-300 hover:border-red-400 hover:bg-neutral-800'
              }`}
            >
              <Ban className="h-4 w-4 text-red-400" aria-hidden="true" />
              <span>Control 86</span>
              {(resumen86.totalEn86 > 0 || resumen86.totalUltimasPorciones > 0) && (
                <span className="rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-black text-white">
                  {resumen86.totalEn86 > 0 ? resumen86.totalEn86 : `!${resumen86.totalUltimasPorciones}`}
                </span>
              )}
            </button>

            <Link
              to="/tandas"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-500/40 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-amber-400 transition-colors hover:border-amber-400 hover:bg-neutral-800"
              aria-label="Ir a Modo Tandas y Vitrina"
            >
              <Layers className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>Tandas de Vitrina</span>
            </Link>

            <Link
              to="/mesas"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-500/40 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-amber-300 transition-colors hover:border-amber-400 hover:bg-neutral-800"
              aria-label="Ir a Modo Mesas y Salón"
            >
              <Utensils className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>Modo Mesas</span>
            </Link>

            <button
              type="button"
              onClick={() => setModalKioscoOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-purple-500/40 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-purple-300 transition-colors hover:border-purple-400 hover:bg-neutral-800"
              aria-label={`Pedidos de Kiosco: ${pedidosKiosco.length} pendientes`}
            >
              <Tablet className="h-4 w-4 text-purple-400" aria-hidden="true" />
              <span>Kiosco</span>
              {pedidosKiosco.length > 0 && (
                <span className="rounded-full bg-purple-500 px-2 py-0.5 text-[10px] font-black text-black animate-pulse">
                  {pedidosKiosco.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setModalCotizacionesOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-gold-400/40 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-gold-300 transition-colors hover:border-gold-400 hover:bg-neutral-800"
              aria-label={`Cotizaciones y eventos activos: ${cotizacionesOperablesCount}`}
            >
              <Briefcase className="h-4 w-4 text-gold-400" aria-hidden="true" />
              <span>Cotizaciones</span>
              {cotizacionesOperablesCount > 0 && (
                <span className="rounded-full bg-gold-400 px-2 py-0.5 text-[10px] font-black text-black">
                  {cotizacionesOperablesCount}
                </span>
              )}
            </button>

            <Link
              to="/cartera"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-500/40 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-sky-300 transition-colors hover:border-sky-400 hover:bg-neutral-800"
              aria-label="Ir a Cartera y Cuentas Corrientes"
            >
              <Wallet className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>Cartera</span>
              {metricasCartera.clientesEnMora > 0 && (
                <span className="rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-black text-white">
                  {metricasCartera.clientesEnMora}
                </span>
              )}
            </Link>

            <Link
              to="/bonos"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-500/40 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-emerald-300 transition-colors hover:border-emerald-400 hover:bg-neutral-800"
              aria-label="Ir a Bonos y Tarjetas Prepago"
            >
              <Gift className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Bonos</span>
              {metricasBonos.bonosPorVencer > 0 && (
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-neutral-950">
                  {metricasBonos.bonosPorVencer}
                </span>
              )}
            </Link>

            <Link
              to="/tiqueteras"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-gold-400/40 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-gold-300 transition-colors hover:border-gold-400 hover:bg-neutral-800"
              aria-label="Ir a Tiqueteras y Planes de Almuerzos"
            >
              <Ticket className="h-4 w-4 text-gold-400" aria-hidden="true" />
              <span>Tiqueteras</span>
              {(metricasTiqueteras.tiqueterasPorRenovar + metricasTiqueteras.tiqueterasPorVencer) > 0 && (
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-neutral-950">
                  {metricasTiqueteras.tiqueterasPorRenovar + metricasTiqueteras.tiqueterasPorVencer}
                </span>
              )}
            </Link>

            <Link
              to="/caja"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-500/40 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-amber-300 transition-colors hover:border-amber-400 hover:bg-neutral-800"
              aria-label="Ir a Movimientos de Caja, Sangrías y Corte X"
            >
              <Wallet className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>Caja / Corte X</span>
            </Link>

            {ticketComprobante && (
              <button
                type="button"
                onClick={() => setModalTicketOpen(true)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-bold text-neutral-200 transition-colors hover:border-gold-400 hover:text-gold-400"
                aria-label="Ver último comprobante de venta"
              >
                <Receipt className="h-4 w-4 text-gold-400" aria-hidden="true" />
                <span>Último ticket</span>
              </button>
            )}

            {configFiscal?.habilitado && (
              <Link
                to="/facturacion"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs font-semibold text-neutral-300 transition-colors hover:border-amber-400 hover:text-white"
                aria-label="Ver Documento Equivalente POS y resolución DIAN"
              >
                <span className="text-[10px] text-neutral-400 uppercase font-sans">Sig. POS:</span>
                <span className="font-mono text-amber-400 font-bold">
                  {formatearConsecutivoFiscal(
                    configFiscal.resolucion.prefijo,
                    configFiscal.resolucion.consecutivoActual
                  )}
                </span>
              </Link>
            )}

            <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs font-bold text-neutral-300">
              <Clock className="h-4 w-4 text-gold-400" aria-hidden="true" />
              <span>
                Se registrará a las{' '}
                <time dateTime={ahora.toISOString()} className="text-white">
                  {formatHora(ahora)}
                </time>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1500px]">
        {/* Banner y control de estado Offline / Sincronización */}
        <OfflineStatusBanner
          isOnline={isOnline}
          cantidadPendientes={cantidadPendientes}
          sincronizando={sincronizando}
          ventasPendientes={ventasPendientes}
          onSincronizar={() => void sincronizarAhora()}
          onDescartarVenta={descartarVentaPendiente}
        />

        {/* Alerta reactiva si la Resolución DIAN requiere atención */}
        {configFiscal?.habilitado && evaluacionResolucion.requiereAtencion && (
          <div className="mb-4">
            <Link
              to="/facturacion"
              className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-xs transition-colors ${
                evaluacionResolucion.color === 'rojo'
                  ? 'border-red-600/70 bg-red-950/40 text-red-200 hover:bg-red-950/60'
                  : 'border-amber-500/70 bg-amber-950/40 text-amber-200 hover:bg-amber-950/60'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="font-bold">⚠️ Resolución DIAN:</span>
                <span>{evaluacionResolucion.mensaje}</span>
              </div>
              <span className="font-semibold underline">Gestionar en /facturacion →</span>
            </Link>
          </div>
        )}

        <SarinVoiceAssistant
          productos={productos}
          combos={combos}
          currentCartItems={items}
          disabled={registrando}
          onDirectSale={handleVoiceDirectSale}
          onAddItemsToCart={handleVoiceAddItems}
          onRemoveItemsFromCart={handleVoiceRemoveItems}
          onUndoDirectSale={puedeAnularVenta ? handleVoiceUndoDirectSale : undefined}
          onCheckoutCurrentCart={(metodoPago, montoRecibido) =>
            handleRegistrarVenta(metodoPago, 'mostrador', montoRecibido)
          }
          onClearCart={() => setItems(limpiarCarrito())}
          onQueryOperationalStatus={() => getSarinOperationalSnapshot(negocioActual.id)}
          onOpenTicketModal={() => setModalTicketOpen(true)}
        />

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_25rem] xl:grid-cols-[minmax(0,1fr)_27rem]">
          <div className="min-w-0">
            <Catalogo
              combos={combos}
              productos={productos}
              insumos={insumos}
              loading={loading}
              disabled={registrando}
              onAgregarProducto={handleAgregarProducto}
              onAgregarCombo={handleAgregarCombo}
            />
          </div>

          <aside
            id="pos-ticket"
            aria-label="Ticket de venta"
            className={`${items.length === 0 ? 'hidden lg:block' : 'block'} scroll-mt-24 lg:sticky lg:top-24 lg:h-fit`}
          >
            <Carrito
              items={items}
              onActualizarItems={setItems}
              onRegistrarVenta={handleRegistrarVenta}
              loading={registrando}
              clientes={clientes}
              clienteSeleccionado={clienteSeleccionado}
              onSeleccionarCliente={setClienteSeleccionado}
              onCargarLoDeSiempre={handleCargarLoDeSiempre}
              onCanjearRecompensa={handleCanjearRecompensaPOS}
              productos={productos}
              combos={combos}
              insumos={insumos}
              promociones={promociones}
              configZonasDomicilio={configZonas}
              onEditarComboPersonalizado={(item, combo, itemIndex) => {
                setItemComboEditando({ item, index: itemIndex });
                setComboParaPersonalizar(combo);
              }}
              onGuardarComoCotizacion={(prefill) => {
                setPrefillNuevaCotizacion(prefill);
                setModalNuevaCotizacionPosOpen(true);
              }}
              cuentaCorrienteCliente={cuentaCorrienteSeleccionada}
              onRegistrarConsumoCredito={handleRegistrarConsumoCreditoPOS}
              bonos={bonos}
              onRegistrarVentaConBono={handleRegistrarVentaConBonoPOS}
              tiqueteras={tiqueterasActivas}
              onRegistrarVentaConTiquetera={handleRegistrarVentaConTiqueteraPOS}
            />
          </aside>
        </div>
      </div>

      {items.length > 0 && (
        <a
          href="#pos-ticket"
          className="fixed bottom-[5.2rem] left-3 right-3 z-30 flex min-h-12 items-center justify-between rounded-xl bg-[#201f1b] px-4 text-sm font-bold text-[#fffdf8] shadow-2xl lg:hidden"
          aria-label={`Ver ticket con ${cantidadTicket} productos por ${formatCOP(totalTicket)}`}
        >
          <span className="flex items-center gap-2">
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            Ver ticket · {cantidadTicket}
          </span>
          <span>{formatCOP(totalTicket)}</span>
        </a>
      )}

      {/* Modal de Comprobante Térmico y Envío por WhatsApp */}
      <TicketVentaModal
        ticket={ticketComprobante}
        isOpen={modalTicketOpen}
        onClose={() => setModalTicketOpen(false)}
      />

      {/* Modal de Armado de Combos Personalizables */}
      <ArmaTuComboModal
        combo={comboParaPersonalizar}
        isOpen={Boolean(comboParaPersonalizar)}
        productos={productos}
        insumos={insumos}
        initialItem={itemComboEditando?.item || null}
        onClose={() => {
          setComboParaPersonalizar(null);
          setItemComboEditando(null);
        }}
        onConfirm={handleConfirmarComboPersonalizado}
      />

      {/* Drawer de Pedidos de Kiosco por Cobrar */}
      {modalKioscoOpen && (
        <KioscoTurnosDrawer
          pedidos={pedidosKiosco}
          negocioId={negocioActual.id}
          onClose={() => setModalKioscoOpen(false)}
          onCargarAlTicket={(kioscoItems) => {
            setItems(kioscoItems);
          }}
        />
      )}

      {modalControl86Open && (
        <Control86DrawerModal
          isOpen={modalControl86Open}
          onClose={() => setModalControl86Open(false)}
        />
      )}

      {/* Drawer de Cotizaciones y Eventos para Cargar al Ticket o Convertir en 1 Clic */}
      {modalCotizacionesOpen && (
        <CotizacionesPosDrawer
          cotizaciones={cotizacionesActivas}
          onClose={() => setModalCotizacionesOpen(false)}
          onCargarAlTicket={(cotItems, cotizacion) => {
            setItems(cotItems);
            createToast(
              `📋 Cotización ${cotizacion.codigo} (${cotizacion.empresa || cotizacion.clienteNombre}) cargada al ticket`,
              'success',
              3000
            );
          }}
          onConvertirEn1Clic={(cotizacion) => {
            setCotizacionConvertirPos(cotizacion);
          }}
        />
      )}

      {/* Modal de Conversión Atómica 1 Clic desde POS */}
      <ConvertirCotizacionModal
        cotizacion={cotizacionConvertirPos}
        isOpen={Boolean(cotizacionConvertirPos)}
        productos={productos}
        combos={combos}
        insumos={insumos}
        procesando={procesandoCotizacionPos}
        onClose={() => setCotizacionConvertirPos(null)}
        onConfirmarConversion={handleConvertirCotizacionDesdePos}
      />

      {/* Modal para Guardar el Ticket POS Actual como Cotización Formal */}
      <CotizacionFormModal
        isOpen={modalNuevaCotizacionPosOpen}
        onClose={() => {
          setModalNuevaCotizacionPosOpen(false);
          setPrefillNuevaCotizacion(null);
        }}
        onGuardar={handleGuardarCotizacionDesdePos}
        codigoSugerido={generarCodigoCotizacion(cotizacionesActivas)}
        productos={productos}
        combos={combos}
        insumos={insumos}
        prefillPos={prefillNuevaCotizacion}
        responsableNombre={usuarioNegocio?.nombre || 'Cajero POS'}
        guardando={procesandoCotizacionPos}
      />
    </div>
  );
}
