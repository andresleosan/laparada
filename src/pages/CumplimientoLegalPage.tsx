import { useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Bell,
  Bug,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  FolderCheck,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useNegocio } from '@/context/NegocioContext';
import { useCumplimientoLegal } from '@/hooks/useCumplimientoLegal';
import {
  CarnetManipulacionModal,
  CarpetaAuditoriaPrintModal,
  DocumentoCumplimientoModal,
  FumigacionModal,
} from '@/components/cumplimiento';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { createToast } from '@/components/ui/Toast';
import type {
  CarnetManipulacionPersonal,
  CategoriaDocumentoCumplimiento,
  CertificadoFumigacion,
  DocumentoCumplimientoLegal,
  EstadoSemaforoCumplimiento,
} from '@/types/cumplimiento';
import type { EmpleadoPersonal } from '@/types/personal';
import { formatCOP } from '@/utils/formatCOP';
import {
  CATEGORIA_DOCUMENTO_CUMPLIMIENTO_META,
  CATEGORIA_DOCUMENTO_CUMPLIMIENTO_ORDEN,
  ESTADO_TRAMITE_CUMPLIMIENTO_META,
  generarMensajeWhatsAppRenovacionCarnet,
  generarResumenCumplimientoWhatsApp,
  NIVEL_HALLAZGO_PLAGAS_META,
  SEMAFORO_CUMPLIMIENTO_META,
  TIPO_SERVICIO_PLAGAS_META,
} from '@/utils/cumplimientoUtils';

type TabCumplimiento = 'permisos' | 'plagas' | 'carnets' | 'carpeta';

const SEMAFORO_FILTROS: Array<{
  id: EstadoSemaforoCumplimiento | 'todos';
  label: string;
}> = [
  { id: 'todos', label: 'Todos' },
  { id: 'vencido', label: 'Vencidos' },
  { id: 'critico_15d', label: '≤ 15 días' },
  { id: 'proximo_30d', label: '16–30 días' },
  { id: 'vigente', label: 'Vigentes' },
  { id: 'sin_fecha', label: 'Sin fecha' },
];

export function CumplimientoLegalPage() {
  const hasRouter = useInRouterContext();

  let nombreNegocio = 'La Parada';
  let esAdmin = false;
  try {
    const negCtx = useNegocio();
    nombreNegocio = negCtx.negocioActual.nombre || 'La Parada';
    esAdmin = negCtx.esSuperAdmin || negCtx.usuarioNegocio?.rol === 'admin';
  } catch {
    // Fallback seguro para pruebas aisladas
  }

  let responsableNombre = 'Administrador';
  try {
    const authCtx = useAuth();
    responsableNombre =
      authCtx.user?.displayName || authCtx.user?.email || 'Administrador';
  } catch {
    // Fallback seguro
  }

  const {
    documentos,
    documentosEvaluados,
    documentosFiltrados,
    fumigacionesEvaluadas,
    ultimaFumigacionEvaluada,
    carnetsEvaluados,
    carnetsFiltrados,
    empleados,
    empleadosSinCarnet,
    resumen,
    alertasOperativas,
    loading,
    error,
    filtros,
    setFiltros,
    resetFiltros,
    busquedaCarnets,
    setBusquedaCarnets,
    semaforoCarnets,
    setSemaforoCarnets,
    crearDocumento,
    actualizarDocumento,
    renovarDocumento,
    eliminarDocumento,
    inicializarPlantilla,
    registrarFumigacion,
    actualizarFumigacion,
    eliminarFumigacion,
    crearCarnet,
    actualizarCarnet,
    renovarCarnet,
    eliminarCarnet,
    enviarAlertasABandeja,
    exportarCarpetaCsv,
    refresh,
  } = useCumplimientoLegal();

  const [tab, setTab] = useState<TabCumplimiento>('permisos');
  const [inicializandoPlantilla, setInicializandoPlantilla] = useState(false);
  const [enviandoAlertas, setEnviandoAlertas] = useState(false);

  const [modalDocOpen, setModalDocOpen] = useState(false);
  const [docEditar, setDocEditar] = useState<DocumentoCumplimientoLegal | null>(
    null
  );
  const [modoRenovarDoc, setModoRenovarDoc] = useState(false);

  const [modalFumOpen, setModalFumOpen] = useState(false);
  const [fumEditar, setFumEditar] = useState<CertificadoFumigacion | null>(null);

  const [modalCarnetOpen, setModalCarnetOpen] = useState(false);
  const [carnetEditar, setCarnetEditar] =
    useState<CarnetManipulacionPersonal | null>(null);
  const [modoRenovarCarnet, setModoRenovarCarnet] = useState(false);
  const [empleadoParaCarnet, setEmpleadoParaCarnet] =
    useState<EmpleadoPersonal | null>(null);

  const [modalCarpetaOpen, setModalCarpetaOpen] = useState(false);

  const handleInicializarPlantilla = async () => {
    try {
      setInicializandoPlantilla(true);
      const res = await inicializarPlantilla(responsableNombre);
      if (res.creadosCount > 0) {
        createToast(
          `Se agregaron ${res.creadosCount} documentos legales estándar para inspección`,
          'success'
        );
      } else {
        createToast(
          'Los 8 documentos base de cumplimiento ya se encuentran cargados',
          'info'
        );
      }
    } catch (err) {
      createToast(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la plantilla legal',
        'error'
      );
    } finally {
      setInicializandoPlantilla(false);
    }
  };

  const handleEnviarAlertas = async () => {
    try {
      setEnviandoAlertas(true);
      const res = await enviarAlertasABandeja(responsableNombre);
      if (res.enviadasCount > 0) {
        createToast(
          `Se enviaron ${res.enviadasCount} alerta(s) prioritaria(s) a /notificaciones`,
          'success'
        );
      } else {
        createToast(
          'No hay alertas vencidas o críticas pendientes por notificar',
          'info'
        );
      }
    } catch (err) {
      createToast(
        err instanceof Error ? err.message : 'No pudimos enviar las alertas',
        'error'
      );
    } finally {
      setEnviandoAlertas(false);
    }
  };

  const handleCompartirWhatsApp = () => {
    const encoded = generarResumenCumplimientoWhatsApp({
      nombreNegocio,
      resumen,
      alertas: alertasOperativas,
    });
    window.open(`https://wa.me/?text=${encoded}`, '_blank', 'noopener,noreferrer');
  };

  const handleEliminarDoc = async (docItem: DocumentoCumplimientoLegal) => {
    if (!window.confirm(`¿Eliminar el documento "${docItem.nombre}"?`)) return;
    try {
      await eliminarDocumento(docItem.id);
      createToast('Documento legal eliminado', 'success');
    } catch (err) {
      createToast(
        err instanceof Error ? err.message : 'No se pudo eliminar',
        'error'
      );
    }
  };

  const handleEliminarFum = async (cert: CertificadoFumigacion) => {
    if (
      !window.confirm(
        `¿Eliminar certificado ${cert.codigoCertificado} (${cert.empresaFumigadora})?`
      )
    ) {
      return;
    }
    try {
      await eliminarFumigacion(cert.id);
      createToast('Certificado de fumigación eliminado', 'success');
    } catch (err) {
      createToast(
        err instanceof Error ? err.message : 'No se pudo eliminar',
        'error'
      );
    }
  };

  const handleEliminarCarnet = async (carnet: CarnetManipulacionPersonal) => {
    if (
      !window.confirm(
        `¿Eliminar el carnet de manipulación de ${carnet.empleadoNombre}?`
      )
    ) {
      return;
    }
    try {
      await eliminarCarnet(carnet.id);
      createToast('Carnet eliminado', 'success');
    } catch (err) {
      createToast(
        err instanceof Error ? err.message : 'No se pudo eliminar',
        'error'
      );
    }
  };

  if (error && !loading && documentos.length === 0) {
    return (
      <div className="min-h-screen bg-base-dark px-4 pb-24 pt-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl rounded-2xl border border-neutral-800 bg-neutral-900">
          <EmptyState
            icon={AlertTriangle}
            title="No pudimos cargar el módulo de Cumplimiento Legal"
            description={error}
            action={{ label: 'Reintentar', onClick: refresh }}
          />
        </div>
      </div>
    );
  }

  const estadoGlobalMeta =
    resumen.estadoGlobal === 'apto_inspeccion'
      ? {
          label: 'Apto para Inspección',
          badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
          scoreColor: 'text-emerald-400',
          desc: 'Permisos, fumigación y carnets al día',
        }
      : resumen.estadoGlobal === 'atencion_requerida'
      ? {
          label: 'Atención Preventiva',
          badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
          scoreColor: 'text-amber-300',
          desc: 'Vencimientos próximos o requisitos por completar',
        }
      : {
          label: 'Riesgo de Sanción',
          badgeClass: 'border-red-500/50 bg-red-500/15 text-red-300',
          scoreColor: 'text-red-400',
          desc: 'Documentos/carnets vencidos o hallazgos críticos',
        };

  return (
    <div className="min-h-screen bg-base-dark px-4 pb-28 pt-5 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Cabecera */}
        <header className="flex flex-col justify-between gap-4 border-b border-neutral-800 pb-4 lg:flex-row lg:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
                <FileCheck2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-black tracking-tight text-white sm:text-3xl">
                    Cumplimiento Legal &amp; Inspecciones
                  </h1>
                  <Badge
                    variant="outline"
                    className={`text-xs font-bold ${estadoGlobalMeta.badgeClass}`}
                  >
                    {estadoGlobalMeta.label}
                  </Badge>
                </div>
                <p className="text-xs text-neutral-400 sm:text-sm">
                  Permisos de funcionamiento, certificados de fumigación y carnets de manipulación de alimentos (semáforo 30d / 15d / vencido)
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {esAdmin && (
              <>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setDocEditar(null);
                    setModoRenovarDoc(false);
                    setModalDocOpen(true);
                  }}
                  className="min-h-[44px] gap-1.5 text-xs font-bold"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>+ Permiso</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFumEditar(null);
                    setModalFumOpen(true);
                  }}
                  className="min-h-[44px] gap-1.5 text-xs font-bold"
                >
                  <Bug className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  <span>+ Fumigación</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setCarnetEditar(null);
                    setModoRenovarCarnet(false);
                    setEmpleadoParaCarnet(null);
                    setModalCarnetOpen(true);
                  }}
                  className="min-h-[44px] gap-1.5 text-xs font-bold"
                >
                  <Award className="h-4 w-4 text-gold-400" aria-hidden="true" />
                  <span>+ Carnet</span>
                </Button>
              </>
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setModalCarpetaOpen(true)}
              className="min-h-[44px] gap-1.5 border-gold-400/40 text-xs font-semibold text-gold-300"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Carpeta Auditoría</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => exportarCarpetaCsv(nombreNegocio)}
              className="min-h-[44px] gap-1.5 text-xs"
            >
              <Download className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Exportar CSV</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCompartirWhatsApp}
              aria-label="Compartir resumen de cumplimiento por WhatsApp"
              className="min-h-[44px] gap-1.5 text-xs"
            >
              <Share2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span className="hidden sm:inline">WhatsApp</span>
            </Button>

            {esAdmin && alertasOperativas.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={enviandoAlertas}
                onClick={handleEnviarAlertas}
                className="min-h-[44px] gap-1.5 border-amber-500/40 text-xs text-amber-300"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span>Alertar</span>
              </Button>
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={refresh}
              aria-label="Actualizar cumplimiento legal"
              className="min-h-[44px] text-xs"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? 'animate-spin text-gold-400' : ''}`}
                aria-hidden="true"
              />
            </Button>
          </div>
        </header>

        {/* 4 KPIs */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Card className="border-neutral-800 bg-neutral-900/90 p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Índice de Inspección
            </span>
            <div className="mt-2 flex items-baseline gap-2">
              {loading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <span
                  className={`font-display text-2xl font-black sm:text-3xl ${estadoGlobalMeta.scoreColor}`}
                >
                  {resumen.scoreInspeccionPct}%
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-neutral-400">
              {estadoGlobalMeta.desc}
            </p>
          </Card>

          <Card className="border-neutral-800 bg-neutral-900/90 p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Semáforo de Vencimientos
            </span>
            <div className="mt-2 flex items-baseline gap-2">
              {loading ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <span
                  className={`font-display text-2xl font-black sm:text-3xl ${
                    resumen.totalVencidosGlobal > 0
                      ? 'text-red-400'
                      : resumen.totalCriticos15dGlobal > 0
                      ? 'text-orange-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {resumen.totalVencidosGlobal} venc.
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-neutral-400">
              {resumen.totalCriticos15dGlobal} en ≤ 15d · {resumen.totalProximos30dGlobal} en 16–30d
            </p>
          </Card>

          <Card className="border-neutral-800 bg-neutral-900/90 p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Control de Plagas (MIP)
            </span>
            <div className="mt-2 flex items-baseline gap-2">
              {loading ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <span
                  className={`font-display text-xl font-black sm:text-2xl ${
                    SEMAFORO_CUMPLIMIENTO_META[resumen.semaforoFumigacion]
                      .textClass
                  }`}
                >
                  {
                    SEMAFORO_CUMPLIMIENTO_META[resumen.semaforoFumigacion]
                      .shortLabel
                  }
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-neutral-400">
              {ultimaFumigacionEvaluada
                ? `Próxima: ${ultimaFumigacionEvaluada.certificado.proximaFumigacionIso}`
                : 'Sin certificado registrado'}
            </p>
          </Card>

          <Card className="border-neutral-800 bg-neutral-900/90 p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Carnets de Manipulación
            </span>
            <div className="mt-2 flex items-baseline gap-2">
              {loading ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <span className="font-display text-2xl font-black text-white sm:text-3xl">
                  {resumen.carnetsVigentesCount}/{resumen.totalCarnetsActivos}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-neutral-400">
              {resumen.empleadosSinCarnetCount > 0
                ? `${resumen.empleadosSinCarnetCount} colaborador(es) sin carnet`
                : 'Personal cubierto en nómina'}
            </p>
          </Card>
        </section>

        {/* Franja de alertas prioritarias */}
        {!loading && alertasOperativas.length > 0 && (
          <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-300">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Alertas Activas de Cumplimiento ({alertasOperativas.length})
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                {hasRouter ? (
                  <>
                    <Link
                      to="/bpm"
                      className="rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-neutral-200 hover:border-gold-400/50"
                    >
                      Ir a Bitácora BPM
                    </Link>
                    <Link
                      to="/mantenimiento"
                      className="rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-neutral-200 hover:border-gold-400/50"
                    >
                      Ver Extintores / Gas
                    </Link>
                  </>
                ) : (
                  <>
                    <a
                      href="/bpm"
                      className="rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-neutral-200"
                    >
                      Ir a Bitácora BPM
                    </a>
                    <a
                      href="/mantenimiento"
                      className="rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-neutral-200"
                    >
                      Ver Extintores / Gas
                    </a>
                  </>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
              {alertasOperativas.slice(0, 6).map((alerta) => (
                <div
                  key={alerta.clave}
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    alerta.urgencia === 'critica'
                      ? 'border-red-500/40 bg-red-500/10 text-red-200'
                      : alerta.urgencia === 'alta'
                      ? 'border-orange-500/40 bg-orange-500/10 text-orange-200'
                      : 'border-amber-500/30 bg-neutral-900 text-amber-200'
                  }`}
                >
                  <p className="font-bold">{alerta.titulo}</p>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    {alerta.mensaje}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Pestañas */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-neutral-800 sm:gap-2">
          {[
            {
              id: 'permisos' as const,
              label: `Permisos y Licencias (${documentosEvaluados.length})`,
              icon: FileCheck2,
            },
            {
              id: 'plagas' as const,
              label: `Control de Plagas (${fumigacionesEvaluadas.length})`,
              icon: Bug,
            },
            {
              id: 'carnets' as const,
              label: `Carnets de Personal (${carnetsEvaluados.length})`,
              icon: Award,
            },
            {
              id: 'carpeta' as const,
              label: 'Carpeta de Auditoría',
              icon: FolderCheck,
            },
          ].map((item) => {
            const Icon = item.icon;
            const activa = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={activa}
                onClick={() => setTab(item.id)}
                className={`flex min-h-[44px] items-center gap-2 whitespace-nowrap border-b-2 px-4 text-xs font-bold transition sm:text-sm ${
                  activa
                    ? 'border-gold-400 bg-gold-400/5 text-gold-400'
                    : 'border-transparent text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Contenido Tab 1: Permisos y Licencias */}
        {tab === 'permisos' && (
          <section className="space-y-4">
            <div className="flex flex-col gap-3 rounded-2xl border border-neutral-800 bg-neutral-900/70 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Buscar permiso o documento legal"
                  value={filtros.busqueda}
                  onChange={(e) =>
                    setFiltros((prev) => ({ ...prev, busqueda: e.target.value }))
                  }
                  placeholder="Buscar por permiso, entidad, código o radicado..."
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 pl-9 pr-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filtrar por categoría legal"
                  value={filtros.categoria}
                  onChange={(e) =>
                    setFiltros((prev) => ({
                      ...prev,
                      categoria: e.target.value as
                        | CategoriaDocumentoCumplimiento
                        | 'todas',
                    }))
                  }
                  className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs text-white"
                >
                  <option value="todas">Todas las categorías</option>
                  {CATEGORIA_DOCUMENTO_CUMPLIMIENTO_ORDEN.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORIA_DOCUMENTO_CUMPLIMIENTO_META[cat].shortLabel}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtrar por semáforo de vencimiento"
                  value={filtros.semaforo}
                  onChange={(e) =>
                    setFiltros((prev) => ({
                      ...prev,
                      semaforo: e.target.value as
                        | EstadoSemaforoCumplimiento
                        | 'todos',
                    }))
                  }
                  className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs text-white"
                >
                  {SEMAFORO_FILTROS.map((sem) => (
                    <option key={sem.id} value={sem.id}>
                      Semáforo: {sem.label}
                    </option>
                  ))}
                </select>

                {esAdmin && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={inicializandoPlantilla}
                    onClick={handleInicializarPlantilla}
                    className="min-h-[44px] gap-1.5 text-xs"
                  >
                    <Sparkles
                      className="h-4 w-4 text-gold-400"
                      aria-hidden="true"
                    />
                    <span>Cargar Plantilla Colombia (8)</span>
                  </Button>
                )}
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-44 rounded-2xl" />
                ))}
              </div>
            ) : documentosEvaluados.length === 0 ? (
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/70 p-8 text-center">
                <FileCheck2
                  className="mx-auto mb-3 h-12 w-12 text-neutral-600"
                  aria-hidden="true"
                />
                <h2 className="font-display text-lg font-bold text-white">
                  Aún no hay permisos ni documentos legales cargados
                </h2>
                <p className="mx-auto mt-1 max-w-lg text-xs text-neutral-400 sm:text-sm">
                  Carga en 1 clic los 8 documentos obligatorios para restaurantes en Colombia (Concepto Sanitario, Bomberos, Cámara de Comercio, Uso de Suelo, Sayco, RUT, PSB y Tanque de Agua) o registra uno manualmente.
                </p>
                {esAdmin && (
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      loading={inicializandoPlantilla}
                      onClick={handleInicializarPlantilla}
                      className="min-h-[44px] gap-2"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      Cargar 8 Permisos Estándar
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setDocEditar(null);
                        setModoRenovarDoc(false);
                        setModalDocOpen(true);
                      }}
                      className="min-h-[44px]"
                    >
                      + Registrar Permiso Manual
                    </Button>
                  </div>
                )}
              </div>
            ) : documentosFiltrados.length === 0 ? (
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/70">
                <EmptyState
                  icon={Search}
                  title="Sin permisos que coincidan con el filtro"
                  description="Prueba limpiando la búsqueda o cambiando la categoría / semáforo."
                  action={{ label: 'Limpiar filtros', onClick: resetFiltros }}
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {documentosFiltrados.map((item) => {
                  const docItem = item.documento;
                  const semMeta = SEMAFORO_CUMPLIMIENTO_META[item.semaforo];
                  const catMeta =
                    CATEGORIA_DOCUMENTO_CUMPLIMIENTO_META[docItem.categoria];
                  const tramMeta =
                    ESTADO_TRAMITE_CUMPLIMIENTO_META[docItem.estadoTramite];

                  return (
                    <Card
                      key={docItem.id}
                      className={`flex flex-col justify-between border bg-neutral-900/95 p-4 ${semMeta.borderClass}`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md border border-neutral-700 bg-neutral-950 px-2 py-0.5 font-mono text-[11px] font-bold text-neutral-300">
                              {docItem.codigoDocumento}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${catMeta.badgeClass}`}
                            >
                              {catMeta.shortLabel}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${tramMeta.badgeClass}`}
                            >
                              {tramMeta.label}
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${semMeta.badgeClass}`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${semMeta.dotClass}`}
                            />
                            {semMeta.shortLabel}
                          </span>
                        </div>

                        <div>
                          <h3 className="font-display text-base font-bold text-white">
                            {docItem.nombre}
                          </h3>
                          <p className="text-xs text-neutral-400">
                            {docItem.entidadEmisora}
                            {docItem.numeroRadicado
                              ? ` · Radicado: ${docItem.numeroRadicado}`
                              : ''}
                          </p>
                        </div>

                        <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 px-3 py-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className={semMeta.textClass}>
                              {item.motivoSemaforo}
                            </span>
                            <span className="font-mono text-neutral-300">
                              {docItem.esPermanente
                                ? 'Permanente'
                                : docItem.fechaVencimientoIso || 'Sin fecha'}
                            </span>
                          </div>
                          {docItem.ubicacionFisica && (
                            <p className="mt-1 text-[11px] text-neutral-400">
                              Archivo físico: {docItem.ubicacionFisica}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-800 pt-3">
                        <div className="flex items-center gap-2">
                          {docItem.enlaceSoporte && (
                            <a
                              href={docItem.enlaceSoporte}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs font-semibold text-sky-300 hover:border-sky-500/50"
                            >
                              <ExternalLink
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Ver Soporte</span>
                            </a>
                          )}
                        </div>

                        {esAdmin && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setDocEditar(docItem);
                                setModoRenovarDoc(true);
                                setModalDocOpen(true);
                              }}
                              className="min-h-[44px] gap-1 border-emerald-500/40 text-xs text-emerald-300"
                            >
                              <RefreshCw
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Renovar</span>
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setDocEditar(docItem);
                                setModoRenovarDoc(false);
                                setModalDocOpen(true);
                              }}
                              className="min-h-[44px] text-xs"
                            >
                              Editar
                            </Button>
                            <button
                              type="button"
                              onClick={() => handleEliminarDoc(docItem)}
                              aria-label={`Eliminar ${docItem.nombre}`}
                              className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-400 transition hover:border-red-500/40 hover:text-red-400"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Contenido Tab 2: Control de Plagas */}
        {tab === 'plagas' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-800 bg-neutral-900/70 p-4">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Historial de Control Integrado de Plagas (Fumigación)
                </h2>
                <p className="text-xs text-neutral-400">
                  Inversión en el año: {formatCOP(resumen.gastoFumigacionAnioCOP)} · Ciclos preventivos cada 60–90 días
                </p>
              </div>
              {esAdmin && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setFumEditar(null);
                    setModalFumOpen(true);
                  }}
                  className="min-h-[44px] gap-1.5 text-xs font-bold"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Registrar Certificado</span>
                </Button>
              )}
            </div>

            {fumigacionesEvaluadas.length === 0 ? (
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/70 p-8 text-center">
                <Bug
                  className="mx-auto mb-3 h-12 w-12 text-neutral-600"
                  aria-hidden="true"
                />
                <h3 className="font-display text-lg font-bold text-white">
                  Sin certificados de fumigación registrados
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs text-neutral-400">
                  Registra el certificado de desinsectación y desratización con su fecha de próxima visita y concilia el pago offline con /gastos.
                </p>
                {esAdmin && (
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setFumEditar(null);
                      setModalFumOpen(true);
                    }}
                    className="mt-4 min-h-[44px] gap-2"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Registrar Primer Certificado
                  </Button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {fumigacionesEvaluadas.map((item) => {
                  const cert = item.certificado;
                  const semMeta = SEMAFORO_CUMPLIMIENTO_META[item.semaforo];
                  const hallazgoMeta =
                    NIVEL_HALLAZGO_PLAGAS_META[cert.hallazgosPlagas];
                  const tipoMeta = TIPO_SERVICIO_PLAGAS_META[cert.tipoServicio];

                  return (
                    <Card
                      key={cert.id}
                      className={`flex flex-col justify-between border bg-neutral-900/95 p-4 ${semMeta.borderClass}`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md border border-neutral-700 bg-neutral-950 px-2 py-0.5 font-mono text-[11px] font-bold text-neutral-300">
                              {cert.codigoCertificado}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${tipoMeta.badgeClass}`}
                            >
                              {tipoMeta.label}
                            </span>
                          </div>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${semMeta.badgeClass}`}
                          >
                            {semMeta.shortLabel}
                          </span>
                        </div>

                        <div>
                          <h3 className="font-display text-base font-bold text-white">
                            {cert.empresaFumigadora}
                          </h3>
                          <p className="text-xs text-neutral-400">
                            Técnico: {cert.tecnicoAplicador}
                            {cert.numeroCertificado
                              ? ` · Cert. #${cert.numeroCertificado}`
                              : ''}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2 rounded-xl border border-neutral-800 bg-neutral-950/70 p-3 text-xs">
                          <div>
                            <span className="block text-[10px] uppercase text-neutral-500">
                              Ejecutada
                            </span>
                            <span className="font-mono font-bold text-white">
                              {cert.fechaEjecucionIso}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase text-neutral-500">
                              Próxima visita
                            </span>
                            <span
                              className={`font-mono font-bold ${semMeta.textClass}`}
                            >
                              {cert.proximaFumigacionIso}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase text-neutral-500">
                              Costo
                            </span>
                            <span className="font-bold text-gold-400">
                              {formatCOP(cert.costoCOP)}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase text-neutral-500">
                              Hallazgos
                            </span>
                            <span
                              className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${hallazgoMeta.badgeClass}`}
                            >
                              {hallazgoMeta.label}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {cert.areasTratadas.map((area) => (
                            <span
                              key={area}
                              className="rounded-lg border border-neutral-800 bg-neutral-950 px-2 py-0.5 text-[11px] text-neutral-300"
                            >
                              {area}
                            </span>
                          ))}
                        </div>
                      </div>

                      {esAdmin && (
                        <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-neutral-800 pt-3">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setFumEditar(cert);
                              setModalFumOpen(true);
                            }}
                            className="min-h-[44px] text-xs"
                          >
                            Editar
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleEliminarFum(cert)}
                            aria-label={`Eliminar certificado ${cert.codigoCertificado}`}
                            className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-400 transition hover:border-red-500/40 hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Contenido Tab 3: Carnets de Personal */}
        {tab === 'carnets' && (
          <section className="space-y-4">
            {empleadosSinCarnet.length > 0 && (
              <div className="rounded-2xl border border-orange-500/40 bg-orange-500/10 p-4">
                <p className="text-xs font-bold text-orange-200 sm:text-sm">
                  Colaboradores activos en /personal sin carnet de manipulación registrado ({empleadosSinCarnet.length}):
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {empleadosSinCarnet.map((emp) => (
                    <button
                      key={emp.id}
                      type="button"
                      disabled={!esAdmin}
                      onClick={() => {
                        setCarnetEditar(null);
                        setModoRenovarCarnet(false);
                        setEmpleadoParaCarnet(emp);
                        setModalCarnetOpen(true);
                      }}
                      className="min-h-[40px] rounded-xl border border-orange-400/40 bg-neutral-950 px-3 text-xs font-semibold text-orange-200 transition hover:border-gold-400 disabled:opacity-60"
                    >
                      + Registrar carnet a {emp.nombre} ({emp.cargo})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 rounded-2xl border border-neutral-800 bg-neutral-900/70 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Buscar carnet de colaborador"
                  value={busquedaCarnets}
                  onChange={(e) => setBusquedaCarnets(e.target.value)}
                  placeholder="Buscar por nombre, cédula, cargo o número de carnet..."
                  className="min-h-[44px] w-full rounded-xl border border-neutral-700 bg-neutral-950 pl-9 pr-3 text-sm text-white focus:border-gold-400 focus:outline-none"
                />
              </div>

              <select
                aria-label="Filtrar carnets por semáforo"
                value={semaforoCarnets}
                onChange={(e) =>
                  setSemaforoCarnets(
                    e.target.value as EstadoSemaforoCumplimiento | 'todos'
                  )
                }
                className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-xs text-white"
              >
                {SEMAFORO_FILTROS.filter((f) => f.id !== 'sin_fecha').map(
                  (sem) => (
                    <option key={sem.id} value={sem.id}>
                      Semáforo: {sem.label}
                    </option>
                  )
                )}
              </select>
            </div>

            {carnetsEvaluados.length === 0 ? (
              <div className="rounded-2xl border border-neutral-800 bg-neutral-900/70 p-8 text-center">
                <Award
                  className="mx-auto mb-3 h-12 w-12 text-neutral-600"
                  aria-hidden="true"
                />
                <h3 className="font-display text-lg font-bold text-white">
                  Sin carnets de manipulación de alimentos registrados
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs text-neutral-400">
                  Controla la vigencia anual del curso de manipulación y exámenes médicos (KOH, frotis faríngeo y coprológico) de todo el equipo.
                </p>
                {esAdmin && (
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setCarnetEditar(null);
                      setModoRenovarCarnet(false);
                      setEmpleadoParaCarnet(null);
                      setModalCarnetOpen(true);
                    }}
                    className="mt-4 min-h-[44px] gap-2"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Registrar Primer Carnet
                  </Button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {carnetsFiltrados.map((item) => {
                  const carnet = item.carnet;
                  const semMeta = SEMAFORO_CUMPLIMIENTO_META[item.semaforo];
                  const telefonoLimpio = (carnet.telefono || '').replace(
                    /\D/g,
                    ''
                  );
                  const waHref = telefonoLimpio
                    ? `https://wa.me/${
                        telefonoLimpio.startsWith('57')
                          ? telefonoLimpio
                          : `57${telefonoLimpio}`
                      }?text=${generarMensajeWhatsAppRenovacionCarnet({
                        nombreNegocio,
                        carnetEvaluado: item,
                      })}`
                    : undefined;

                  return (
                    <Card
                      key={carnet.id}
                      className={`flex flex-col justify-between border bg-neutral-900/95 p-4 ${semMeta.borderClass}`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display text-base font-bold text-white">
                              {carnet.empleadoNombre}
                            </h3>
                            <p className="text-xs text-neutral-400">
                              {carnet.cargo}
                              {carnet.documentoIdentidad
                                ? ` · CC ${carnet.documentoIdentidad}`
                                : ''}
                            </p>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${semMeta.badgeClass}`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${semMeta.dotClass}`}
                            />
                            {semMeta.shortLabel}
                          </span>
                        </div>

                        <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-3 text-xs space-y-1">
                          <div className="flex justify-between gap-2">
                            <span className="text-neutral-400">Entidad:</span>
                            <span className="font-semibold text-white text-right">
                              {carnet.entidadCapacitadora}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-neutral-400">
                              Vence carnet:
                            </span>
                            <span className="font-mono font-bold text-white">
                              {carnet.fechaVencimientoCarnetIso}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-neutral-400">
                              Exámenes médicos:
                            </span>
                            <span
                              className={`font-semibold ${
                                carnet.examenesMedicosVigentes
                                  ? 'text-emerald-400'
                                  : 'text-red-400'
                              }`}
                            >
                              {carnet.examenesMedicosVigentes
                                ? carnet.fechaVencimientoExamenIso || 'Vigentes'
                                : 'Pendientes'}
                            </span>
                          </div>
                          <p className={`pt-1 text-[11px] ${semMeta.textClass}`}>
                            {item.motivoSemaforo}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-800 pt-3">
                        <div>
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Recordar renovación por WhatsApp a ${carnet.empleadoNombre}`}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-300"
                            >
                              <MessageCircle
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                              <span>Recordar</span>
                            </a>
                          )}
                        </div>
                        {esAdmin && (
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setCarnetEditar(carnet);
                                setModoRenovarCarnet(true);
                                setEmpleadoParaCarnet(null);
                                setModalCarnetOpen(true);
                              }}
                              className="min-h-[44px] gap-1 border-emerald-500/40 text-xs text-emerald-300"
                            >
                              <RefreshCw
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Renovar</span>
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setCarnetEditar(carnet);
                                setModoRenovarCarnet(false);
                                setEmpleadoParaCarnet(null);
                                setModalCarnetOpen(true);
                              }}
                              className="min-h-[44px] text-xs"
                            >
                              Editar
                            </Button>
                            <button
                              type="button"
                              onClick={() => handleEliminarCarnet(carnet)}
                              aria-label={`Eliminar carnet de ${carnet.empleadoNombre}`}
                              className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-400 transition hover:border-red-500/40 hover:text-red-400"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Contenido Tab 4: Carpeta de Auditoría */}
        {tab === 'carpeta' && (
          <section className="space-y-4">
            <Card className="border-neutral-800 bg-neutral-900/90 p-5 space-y-4">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
                    <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      Carpeta Digital Lista para Visita de Inspección
                    </h2>
                    <p className="text-xs text-neutral-400">
                      Presenta en pantalla, imprime en PDF o descarga el consolidado CSV para Secretaría de Salud, Bomberos, Alcaldía y Policía.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => setModalCarpetaOpen(true)}
                    className="min-h-[44px] gap-2"
                  >
                    <Printer className="h-4 w-4" aria-hidden="true" />
                    Abrir Vista Imprimible
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => exportarCarpetaCsv(nombreNegocio)}
                    className="min-h-[44px] gap-2"
                  >
                    <Download
                      className="h-4 w-4 text-emerald-400"
                      aria-hidden="true"
                    />
                    Descargar CSV Oficial
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                  <span className="text-xs font-bold uppercase text-neutral-400">
                    1. Permisos Legales
                  </span>
                  <p className="mt-1 font-display text-2xl font-black text-white">
                    {resumen.documentosVigentesCount}/{resumen.totalDocumentos}
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">
                    Vigentes · {resumen.documentosVencidosCount} vencidos ·{' '}
                    {resumen.documentosSinFechaCount} sin fecha
                  </p>
                </div>

                <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                  <span className="text-xs font-bold uppercase text-neutral-400">
                    2. Control de Plagas
                  </span>
                  <p className="mt-1 font-display text-2xl font-black text-white">
                    {
                      SEMAFORO_CUMPLIMIENTO_META[resumen.semaforoFumigacion]
                        .shortLabel
                    }
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">
                    {resumen.totalFumigaciones} certificado(s) en historial
                  </p>
                </div>

                <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                  <span className="text-xs font-bold uppercase text-neutral-400">
                    3. Carnets del Equipo
                  </span>
                  <p className="mt-1 font-display text-2xl font-black text-white">
                    {resumen.carnetsVigentesCount}/{resumen.totalCarnetsActivos}
                  </p>
                  <p className="mt-1 text-xs text-neutral-400">
                    {resumen.empleadosSinCarnetCount} pendiente(s) por registrar
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-3 text-xs text-neutral-300">
                <CheckCircle2
                  className="h-4 w-4 text-emerald-400"
                  aria-hidden="true"
                />
                <span>
                  Complementa esta carpeta con los registros diarios de temperatura y checklists en{' '}
                  {hasRouter ? (
                    <Link
                      to="/bpm"
                      className="font-bold text-gold-400 underline"
                    >
                      Bitácora Sanitaria BPM
                    </Link>
                  ) : (
                    <a href="/bpm" className="font-bold text-gold-400 underline">
                      Bitácora Sanitaria BPM
                    </a>
                  )}{' '}
                  y certificados de extintores/gas en{' '}
                  {hasRouter ? (
                    <Link
                      to="/mantenimiento"
                      className="font-bold text-gold-400 underline"
                    >
                      Mantenimiento Preventivo
                    </Link>
                  ) : (
                    <a
                      href="/mantenimiento"
                      className="font-bold text-gold-400 underline"
                    >
                      Mantenimiento Preventivo
                    </a>
                  )}
                  .
                </span>
              </div>
            </Card>
          </section>
        )}
      </div>

      {/* Modales */}
      <DocumentoCumplimientoModal
        isOpen={modalDocOpen}
        onClose={() => setModalDocOpen(false)}
        documentoEditar={docEditar}
        modoRenovar={modoRenovarDoc}
        onCrear={crearDocumento}
        onActualizar={actualizarDocumento}
        onRenovar={renovarDocumento}
      />

      <FumigacionModal
        isOpen={modalFumOpen}
        onClose={() => setModalFumOpen(false)}
        certificadoEditar={fumEditar}
        onRegistrar={registrarFumigacion}
        onActualizar={actualizarFumigacion}
      />

      <CarnetManipulacionModal
        isOpen={modalCarnetOpen}
        onClose={() => setModalCarnetOpen(false)}
        carnetEditar={carnetEditar}
        modoRenovar={modoRenovarCarnet}
        empleadoPreseleccionado={empleadoParaCarnet}
        empleados={empleados}
        onCrear={crearCarnet}
        onActualizar={actualizarCarnet}
        onRenovar={renovarCarnet}
      />

      <CarpetaAuditoriaPrintModal
        isOpen={modalCarpetaOpen}
        onClose={() => setModalCarpetaOpen(false)}
        nombreNegocio={nombreNegocio}
        resumen={resumen}
        documentosEvaluados={documentosEvaluados}
        fumigacionesEvaluadas={fumigacionesEvaluadas}
        carnetsEvaluados={carnetsEvaluados}
        onExportarCsv={() => exportarCarpetaCsv(nombreNegocio)}
        onCompartirWhatsApp={handleCompartirWhatsApp}
      />
    </div>
  );
}
