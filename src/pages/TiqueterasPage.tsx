import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChefHat,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Ticket,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import { useNegocio } from '@/context/NegocioContext';
import { useTiqueteras } from '@/hooks/useTiqueteras';
import { useClientes } from '@/hooks/useClientes';
import type {
  CambiarEstadoTiqueteraInput,
  EmitirTiqueteraInput,
  EstadoEfectivoTiquetera,
  ModalidadPlanTiquetera,
  RenovarTiqueteraInput,
  TiqueteraDigital,
} from '@/types';
import {
  EmitirTiqueteraModal,
  HistorialTiqueteraModal,
  ListaDiariaCocinaView,
  RenovarTiqueteraModal,
  TiqueteraCard,
} from '@/components/tiqueteras';
import {
  filtrarFilasTiqueteras,
  generarCsvMovimientosTiqueteras,
  generarCsvTiqueteras,
  generarMensajeRecordatorioRenovacionWhatsApp,
  generarMensajeTiqueteraWhatsApp,
  generarUrlWhatsAppTiquetera,
  getBadgeEstadoTiquetera,
  parseFechaTiquetera,
} from '@/utils/tiqueterasUtils';
import { formatCOP } from '@/utils/formatCOP';
import { createToast } from '@/components/ui/Toast';

type TabTiqueteras = 'tiqueteras' | 'cocina' | 'renovaciones' | 'movimientos';
type FiltroEstado =
  | EstadoEfectivoTiquetera
  | 'todos'
  | 'con_creditos'
  | 'requiere_atencion';
type FiltroModalidad = ModalidadPlanTiquetera | 'todos';

interface TiqueterasPageProps {
  defaultTab?: TabTiqueteras;
}

export function TiqueterasPage({ defaultTab }: TiqueterasPageProps) {
  const { negocioActual, usuarioNegocio } = useNegocio();
  const [searchParams] = useSearchParams();
  const {
    movimientos,
    filas,
    metricas,
    listaDiariaCocina,
    loading,
    error,
    emitirTiquetera,
    renovarTiquetera,
    redimirCreditoDirecto,
    cambiarEstado,
    marcarRecordatorioWhatsApp,
  } = useTiqueteras(negocioActual.id);
  const { clientes } = useClientes(negocioActual.id);

  const tabInicial = useMemo<TabTiqueteras>(() => {
    if (defaultTab) return defaultTab;
    const qp = searchParams.get('tab');
    if (qp === 'cocina' || qp === 'renovaciones' || qp === 'movimientos') {
      return qp;
    }
    return 'tiqueteras';
  }, [defaultTab, searchParams]);

  const [tab, setTab] = useState<TabTiqueteras>(tabInicial);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('todos');
  const [filtroModalidad, setFiltroModalidad] = useState<FiltroModalidad>('todos');

  const [modalEmitirOpen, setModalEmitirOpen] = useState(false);
  const [tiqueteraParaRenovar, setTiqueteraParaRenovar] =
    useState<TiqueteraDigital | null>(null);
  const [tiqueteraParaHistorial, setTiqueteraParaHistorial] =
    useState<TiqueteraDigital | null>(null);
  const [procesando, setProcesando] = useState(false);

  const responsableNombre =
    usuarioNegocio?.nombre || usuarioNegocio?.email || 'Administrador';
  const negocioNombre = negocioActual.nombre || 'La Parada';

  const filasFiltradas = useMemo(
    () =>
      filtrarFilasTiqueteras(filas, {
        busqueda,
        estado: filtroEstado,
        modalidad: filtroModalidad,
      }),
    [filas, busqueda, filtroEstado, filtroModalidad]
  );

  const filasPorRenovar = useMemo(
    () =>
      filas.filter(
        ({ evaluacion }) =>
          evaluacion.necesitaRecordatorioRenovacion ||
          evaluacion.estadoEfectivo === 'agotada' ||
          evaluacion.estadoEfectivo === 'vencida'
      ),
    [filas]
  );

  const movimientosFiltrados = useMemo(() => {
    const term = busqueda.trim().toLowerCase();
    if (!term) return movimientos;
    return movimientos.filter((m) =>
      [
        m.tiqueteraCodigo,
        m.titularNombre,
        m.codigoComprobante,
        m.notas || '',
        m.mesaNombre || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(term)
    );
  }, [movimientos, busqueda]);

  const handleEmitir = async (input: EmitirTiqueteraInput) => {
    setProcesando(true);
    try {
      const res = await emitirTiquetera({ ...input, responsableNombre });
      setModalEmitirOpen(false);
      createToast(
        `Tiquetera ${res.tiquetera.codigo} activada (${res.tiquetera.creditosTotales} comidas)`,
        'success'
      );
    } finally {
      setProcesando(false);
    }
  };

  const handleRenovar = async (input: RenovarTiqueteraInput) => {
    setProcesando(true);
    try {
      const res = await renovarTiquetera({ ...input, responsableNombre });
      createToast(
        `Renovación aplicada a ${res.tiquetera.codigo} (${res.tiquetera.creditosDisponibles} disp.)`,
        'success'
      );
      return res;
    } finally {
      setProcesando(false);
    }
  };

  const handleRedimirUno = async (
    tiquetera: TiqueteraDigital,
    enviarComandaCocina: boolean = true,
    canal: 'pos' | 'lista_cocina' = 'pos'
  ) => {
    setProcesando(true);
    try {
      const res = await redimirCreditoDirecto({
        tiqueteraId: tiquetera.id,
        creditosARedimir: 1,
        canal,
        enviarComandaCocina,
        responsableNombre,
      });
      createToast(
        `🍽️ -1 comida en ${res.tiquetera.codigo} (${res.tiquetera.creditosDisponibles} disponibles)`,
        'success'
      );
    } catch (err) {
      createToast(
        err instanceof Error ? err.message : 'No se pudo redimir la comida',
        'error'
      );
    } finally {
      setProcesando(false);
    }
  };

  const handleCambiarEstado = async (input: CambiarEstadoTiqueteraInput) => {
    setProcesando(true);
    try {
      const res = await cambiarEstado({ ...input, responsableNombre });
      if (tiqueteraParaHistorial?.id === res.tiquetera.id) {
        setTiqueteraParaHistorial(res.tiquetera);
      }
      createToast(`Estado actualizado para ${res.tiquetera.codigo}`, 'success');
    } finally {
      setProcesando(false);
    }
  };

  const handleWhatsApp = async (tiquetera: TiqueteraDigital, esRecordatorio: boolean) => {
    const fila = filas.find((f) => f.tiquetera.id === tiquetera.id);
    const msg =
      esRecordatorio && fila
        ? generarMensajeRecordatorioRenovacionWhatsApp(
            tiquetera,
            fila.evaluacion,
            negocioNombre
          )
        : generarMensajeTiqueteraWhatsApp(tiquetera, negocioNombre);

    const url = generarUrlWhatsAppTiquetera(tiquetera.titularTelefono, msg);
    window.open(url, '_blank', 'noopener,noreferrer');

    if (esRecordatorio) {
      try {
        await marcarRecordatorioWhatsApp(tiquetera.id);
      } catch {
        // Silencioso para no bloquear la apertura de WhatsApp
      }
    }
  };

  const handleExportarCsv = () => {
    if (tab === 'movimientos') {
      if (movimientosFiltrados.length === 0) {
        createToast('No hay movimientos para exportar', 'info');
        return;
      }
      const csv = generarCsvMovimientosTiqueteras(movimientosFiltrados);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `movimientos_tiqueteras_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      createToast(`CSV (${movimientosFiltrados.length} movimientos) descargado`, 'success');
      return;
    }

    if (filasFiltradas.length === 0) {
      createToast('No hay tiqueteras en el filtro actual para exportar', 'info');
      return;
    }
    const csv = generarCsvTiqueteras(filasFiltradas);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tiqueteras_almuerzos_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    createToast(`CSV (${filasFiltradas.length} tiqueteras) descargado`, 'success');
  };

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="rounded-full bg-gold-400/20 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-gold-400 border border-gold-400/30">
              {negocioNombre}
            </span>
            <span className="rounded-full bg-emerald-500/15 text-emerald-400 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider border border-emerald-500/30">
              Almuerzos Prepagados 100% Offline
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-black text-white mt-1">
            Tiqueteras Digitales & Planes de Almuerzos
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1">
            Planes semanales/mensuales de 10, 15, 20 o 30 comidas, redención en 1 toque y lista diaria de cocina.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportarCsv}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-800 px-3.5 text-xs font-bold text-neutral-200 hover:bg-neutral-700 transition-colors"
          >
            <Download className="h-4 w-4 text-gold-400" aria-hidden="true" />
            Exportar CSV
          </button>

          <button
            type="button"
            onClick={() => setModalEmitirOpen(true)}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gold-400 px-4 text-xs font-black text-base-dark hover:bg-gold-500 transition-all shadow-lg shadow-gold-400/10"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nueva Tiquetera (10/15/20/30)
          </button>
        </div>
      </div>

      {/* 4 KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/90 p-4 shadow-lg">
          <div className="flex items-center justify-between text-neutral-400 mb-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Tiqueteras Activas
            </span>
            <Ticket className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-black text-emerald-400">
            {metricas.tiqueterasActivas}
          </p>
          <p className="text-[11px] text-neutral-400 mt-1">
            {metricas.creditosCirculantes} comidas disponibles por servir
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/90 p-4 shadow-lg">
          <div className="flex items-center justify-between text-neutral-400 mb-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Servidas Hoy / Mes
            </span>
            <Utensils className="h-4 w-4 text-gold-400" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-black text-white">
            {metricas.comidasRedimidasHoy}
          </p>
          <p className="text-[11px] text-neutral-400 mt-1">
            {metricas.comidasRedimidasMes} en el mes · {metricas.tasaConsumoPorcentaje}% uso
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/90 p-4 shadow-lg">
          <div className="flex items-center justify-between text-neutral-400 mb-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Recaudo del Mes
            </span>
            <TrendingUp className="h-4 w-4 text-gold-400" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-black text-gold-400">
            {formatCOP(metricas.recaudoMesCOP)}
          </p>
          <p className="text-[11px] text-neutral-400 mt-1">
            Efec: {formatCOP(metricas.recaudoMesEfectivoCOP)} · Transf:{' '}
            {formatCOP(metricas.recaudoMesTransferenciaCOP)}
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/90 p-4 shadow-lg">
          <div className="flex items-center justify-between text-neutral-400 mb-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Por Renovar & Vigencia
            </span>
            <AlertTriangle
              className={`h-4 w-4 ${
                filasPorRenovar.length > 0 ? 'text-amber-400' : 'text-emerald-400'
              }`}
              aria-hidden="true"
            />
          </div>
          <p
            className={`font-display text-2xl font-black ${
              filasPorRenovar.length > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {filasPorRenovar.length}
          </p>
          <p className="text-[11px] text-neutral-400 mt-1">
            {metricas.tiqueterasPorRenovar} con ≤ 3 · {metricas.tiqueterasAgotadas} agotadas
          </p>
        </div>
      </div>

      {/* Pestañas */}
      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-800 pb-3">
        <button
          type="button"
          aria-pressed={tab === 'tiqueteras'}
          onClick={() => setTab('tiqueteras')}
          className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
            tab === 'tiqueteras'
              ? 'bg-gold-400 text-base-dark'
              : 'border border-neutral-800 bg-neutral-900 text-neutral-300 hover:text-white'
          }`}
        >
          <Ticket className="h-4 w-4" aria-hidden="true" />
          Tiqueteras ({filas.length})
        </button>

        <button
          type="button"
          aria-pressed={tab === 'cocina'}
          onClick={() => setTab('cocina')}
          className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
            tab === 'cocina'
              ? 'bg-emerald-400 text-base-dark'
              : 'border border-neutral-800 bg-neutral-900 text-neutral-300 hover:text-white'
          }`}
        >
          <ChefHat className="h-4 w-4" aria-hidden="true" />
          Lista Diaria de Cocina ({listaDiariaCocina.resumen.totalPendientesHoy}/
          {listaDiariaCocina.resumen.totalEsperadas})
        </button>

        <button
          type="button"
          aria-pressed={tab === 'renovaciones'}
          onClick={() => setTab('renovaciones')}
          className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
            tab === 'renovaciones'
              ? 'bg-amber-400 text-base-dark'
              : 'border border-neutral-800 bg-neutral-900 text-neutral-300 hover:text-white'
          }`}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Renovaciones & Vigencia ({filasPorRenovar.length})
        </button>

        <button
          type="button"
          aria-pressed={tab === 'movimientos'}
          onClick={() => setTab('movimientos')}
          className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
            tab === 'movimientos'
              ? 'bg-gold-400 text-base-dark'
              : 'border border-neutral-800 bg-neutral-900 text-neutral-300 hover:text-white'
          }`}
        >
          <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
          Libro de Movimientos ({movimientos.length})
        </button>
      </div>

      {/* Buscador y filtros */}
      {(tab === 'tiqueteras' || tab === 'movimientos') && (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar código TIQ-..., titular, teléfono, empresa..."
              aria-label="Buscar tiqueteras digitales"
              className="min-h-[44px] w-full rounded-xl border border-neutral-800 bg-neutral-900 pl-10 pr-4 text-sm text-white placeholder-neutral-500 focus:border-gold-400 focus:outline-none"
            />
          </div>

          {tab === 'tiqueteras' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'semanal', label: 'Semanal' },
                  { id: 'quincenal', label: 'Quincenal' },
                  { id: 'mensual', label: 'Mensual' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={filtroModalidad === opt.id}
                  onClick={() => setFiltroModalidad(opt.id)}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                    filtroModalidad === opt.id
                      ? 'border-gold-400 bg-gold-400/20 text-gold-300'
                      : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}

              <select
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value as FiltroEstado)}
                aria-label="Filtrar tiqueteras por estado"
                className="min-h-[44px] rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-xs font-bold text-neutral-200 focus:border-gold-400 focus:outline-none"
              >
                <option value="todos">Todos los estados</option>
                <option value="con_creditos">Con comidas disponibles</option>
                <option value="requiere_atencion">Requieren renovación</option>
                <option value="activa">Activas</option>
                <option value="por_renovar">Por renovar (≤ 3)</option>
                <option value="por_vencer">Por vencer (≤ 5d)</option>
                <option value="agotada">Agotadas</option>
                <option value="vencida">Vencidas</option>
                <option value="pausada">Pausadas</option>
              </select>
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-56 animate-pulse rounded-2xl border border-neutral-800 bg-neutral-900/60"
            />
          ))}
        </div>
      ) : tab === 'tiqueteras' ? (
        filasFiltradas.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-800 bg-neutral-900/50 p-10 text-center space-y-3">
            <Ticket className="mx-auto h-10 w-10 text-neutral-600" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-white">
              {filas.length === 0
                ? 'Aún no hay tiqueteras de almuerzos emitidas'
                : 'Ninguna tiquetera coincide con los filtros'}
            </h2>
            <p className="text-xs text-neutral-400 max-w-md mx-auto">
              Crea planes prepagados de 10, 15, 20 o 30 almuerzos para clientes frecuentes y oficinas, con cobro offline y redención en 1 toque.
            </p>
            <button
              type="button"
              onClick={() => setModalEmitirOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gold-400 px-4 text-xs font-black text-base-dark hover:bg-gold-500"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Emitir Primera Tiquetera
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filasFiltradas.map((fila) => (
              <TiqueteraCard
                key={fila.tiquetera.id}
                fila={fila}
                procesando={procesando}
                onRedimirUno={() => void handleRedimirUno(fila.tiquetera, true, 'pos')}
                onRenovar={() => setTiqueteraParaRenovar(fila.tiquetera)}
                onVerHistorial={() => setTiqueteraParaHistorial(fila.tiquetera)}
                onWhatsApp={() =>
                  void handleWhatsApp(
                    fila.tiquetera,
                    fila.evaluacion.necesitaRecordatorioRenovacion
                  )
                }
              />
            ))}
          </div>
        )
      ) : tab === 'cocina' ? (
        <ListaDiariaCocinaView
          items={listaDiariaCocina.items}
          resumen={listaDiariaCocina.resumen}
          negocioNombre={negocioNombre}
          telefonoNegocio={negocioActual.telefono}
          procesando={procesando}
          onServirYRedimir={async (tiq, enviarKds) => {
            await handleRedimirUno(tiq, enviarKds, 'lista_cocina');
          }}
        />
      ) : tab === 'renovaciones' ? (
        filasPorRenovar.length === 0 ? (
          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-950/20 p-8 text-center space-y-2">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-400" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-white">
              Sin tiqueteras pendientes por renovar
            </h3>
            <p className="text-xs text-neutral-400">
              Todas las tiqueteras activas tienen más de 3 comidas disponibles y vigencia holgada.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filasPorRenovar.map(({ tiquetera, evaluacion }) => {
              const badge = getBadgeEstadoTiquetera(evaluacion.estadoEfectivo);
              const ultRec = parseFechaTiquetera(tiquetera.recordatorioWhatsAppEn);
              return (
                <div
                  key={tiquetera.id}
                  className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-neutral-800 bg-neutral-900/90 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-black text-gold-400">
                        {tiquetera.codigo}
                      </span>
                      <span className="text-sm font-bold text-white">
                        {tiquetera.titularNombre}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${badge.badgeCls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400">
                      Disponibles:{' '}
                      <strong className="text-white">{tiquetera.creditosDisponibles}</strong>{' '}
                      de {tiquetera.creditosTotales} ·{' '}
                      {evaluacion.estaVencida
                        ? `Venció hace ${evaluacion.diasVencida} día(s)`
                        : `Vence en ${evaluacion.diasParaVencer} día(s)`}
                      {ultRec
                        ? ` · Último recordatorio: ${ultRec.toLocaleDateString('es-CO')}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => void handleWhatsApp(tiquetera, true)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-black text-base-dark hover:bg-emerald-400"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      Recordar WhatsApp
                    </button>
                    <button
                      type="button"
                      disabled={procesando}
                      onClick={() => setTiqueteraParaRenovar(tiquetera)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gold-400 px-3.5 text-xs font-black text-base-dark hover:bg-gold-500"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                      Renovar
                    </button>
                    <button
                      type="button"
                      disabled={procesando}
                      onClick={() =>
                        void handleCambiarEstado({
                          tiqueteraId: tiquetera.id,
                          accion: 'extender_vigencia',
                          diasExtension: 15,
                        })
                      }
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-800 px-3 text-xs font-bold text-neutral-200 hover:bg-neutral-700"
                    >
                      <CalendarClock className="h-4 w-4 text-gold-400" aria-hidden="true" />
                      Extender +15d
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : movimientosFiltrados.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-800 bg-neutral-900/50 p-10 text-center text-sm text-neutral-400">
          No hay movimientos registrados en el libro de tiqueteras todavía.
        </div>
      ) : (
        <div className="space-y-2">
          {movimientosFiltrados.map((mov) => {
            const esCarga = mov.tipo === 'emision' || mov.tipo === 'renovacion';
            const esRedencion = mov.tipo === 'redencion';
            const fecha = parseFechaTiquetera(mov.fecha);

            return (
              <div
                key={mov.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-900/90 p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${
                      esCarga
                        ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400'
                        : esRedencion
                          ? 'border-amber-500/30 bg-amber-500/15 text-amber-400'
                          : 'border-neutral-700 bg-neutral-800 text-neutral-300'
                    }`}
                  >
                    {esCarga ? (
                      <ArrowDownLeft className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-black text-gold-400">
                        {mov.tiqueteraCodigo}
                      </span>
                      <span className="text-sm font-bold text-white truncate">
                        {mov.titularNombre}
                      </span>
                      <span className="font-mono text-[10px] rounded bg-neutral-800 px-1.5 py-0.5 text-neutral-300">
                        {mov.codigoComprobante}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400">
                      <span className="capitalize">{mov.tipo.replace('_', ' ')}</span>
                      {mov.metodoPago ? ` · ${mov.metodoPago}` : ''}
                      {mov.canal ? ` · ${mov.canal}` : ''}
                      {fecha
                        ? ` · ${fecha.toLocaleString('es-CO', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : ''}
                      {mov.notas ? ` · ${mov.notas}` : ''}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`font-display text-base font-black ${
                      esCarga
                        ? 'text-emerald-400'
                        : esRedencion
                          ? 'text-amber-300'
                          : 'text-neutral-300'
                    }`}
                  >
                    {mov.creditosCantidad > 0
                      ? `${esCarga ? '+' : '-'}${mov.creditosCantidad} com.`
                      : 'Estado'}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    Disp: {mov.creditosResultantes}
                    {mov.montoCOP > 0 ? ` · ${formatCOP(mov.montoCOP)}` : ''}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modales */}
      <EmitirTiqueteraModal
        isOpen={modalEmitirOpen}
        clientes={clientes}
        guardando={procesando}
        onClose={() => setModalEmitirOpen(false)}
        onEmitir={handleEmitir}
      />

      <RenovarTiqueteraModal
        isOpen={Boolean(tiqueteraParaRenovar)}
        tiquetera={tiqueteraParaRenovar}
        negocioNombre={negocioNombre}
        guardando={procesando}
        onClose={() => setTiqueteraParaRenovar(null)}
        onConfirmarRenovacion={handleRenovar}
      />

      <HistorialTiqueteraModal
        isOpen={Boolean(tiqueteraParaHistorial)}
        tiquetera={tiqueteraParaHistorial}
        movimientos={movimientos}
        negocioNombre={negocioNombre}
        procesando={procesando}
        onClose={() => setTiqueteraParaHistorial(null)}
        onCambiarEstado={handleCambiarEstado}
      />
    </div>
  );
}
