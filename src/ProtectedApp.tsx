import { Suspense, lazy, useEffect, useState } from 'react';
import { recordarCaja } from '@/utils/sesionCaja';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { NegocioProvider, useNegocio } from '@/context/NegocioContext';
import { getAdminRouteMeta, rutaOperativaPermitida } from '@/components/layout/adminNavigation';
import { AdminShell } from '@/components/layout/AdminShell';
import { LoginPage } from '@/pages/LoginPage';
import { canAccessAdmin } from '@/security/adminAuthorization';
import { auth } from '@/services/firebase';

const CajaSinRed = lazy(() => import('@/pages/CajaSinRed'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const POSPage = lazy(() => import('@/pages/POSPage').then((module) => ({ default: module.POSPage })));
const ProductosPage = lazy(() => import('@/pages/ProductosPage').then((module) => ({ default: module.ProductosPage })));
const InventarioPage = lazy(() => import('@/pages/InventarioPage').then((module) => ({ default: module.InventarioPage })));
const DomiciliosPage = lazy(() => import('@/pages/DomiciliosPage').then((module) => ({ default: module.DomiciliosPage })));
const ReservasPage = lazy(() => import('@/pages/ReservasPage').then((module) => ({ default: module.ReservasPage })));
const VentasPage = lazy(() => import('@/pages/VentasPage').then((module) => ({ default: module.VentasPage })));
const GastosPage = lazy(() => import('@/pages/GastosPage').then((module) => ({ default: module.GastosPage })));
const ReportesPage = lazy(() => import('@/pages/ReportesPage').then((module) => ({ default: module.ReportesPage })));
const BotConfigPage = lazy(() => import('@/pages/BotConfigPage').then((module) => ({ default: module.BotConfigPage })));
const AdminSettingsPage = lazy(() => import('@/pages/AdminSettingsPage').then((module) => ({ default: module.AdminSettingsPage })));
const WhatsAppPage = lazy(() => import('@/pages/WhatsAppPage').then((module) => ({ default: module.WhatsAppPage })));
const ChatsPage = lazy(() => import('@/pages/ChatsPage').then((module) => ({ default: module.ChatsPage })));
const AnalyticsPage = lazy(() => import('@/pages/AnalyticsPage'));
const SuperAdminNegociosPage = lazy(() => import('@/pages/SuperAdminNegociosPage').then((module) => ({ default: module.SuperAdminNegociosPage })));
const RegistroNegocioPage = lazy(() => import('@/pages/RegistroNegocioPage').then((module) => ({ default: module.RegistroNegocioPage })));
const RepartidorPage = lazy(() => import('@/pages/RepartidorPage').then((module) => ({ default: module.RepartidorPage })));
const ClientesPage = lazy(() => import('@/pages/ClientesPage').then((module) => ({ default: module.ClientesPage })));
const CocinaPage = lazy(() => import('@/pages/CocinaPage').then((module) => ({ default: module.CocinaPage })));
const MesasPage = lazy(() => import('@/pages/MesasPage').then((module) => ({ default: module.MesasPage })));
const ProveedoresPage = lazy(() => import('@/pages/ProveedoresPage').then((module) => ({ default: module.ProveedoresPage })));
const PersonalPage = lazy(() => import('@/pages/PersonalPage').then((module) => ({ default: module.PersonalPage })));
const KioscoPage = lazy(() => import('@/pages/KioscoPage').then((module) => ({ default: module.KioscoPage })));
const TurnosSalonPage = lazy(() => import('@/pages/TurnosSalonPage').then((module) => ({ default: module.TurnosSalonPage })));
const AuditoriaPage = lazy(() => import('@/pages/AuditoriaPage').then((module) => ({ default: module.AuditoriaPage })));
const MeserosPage = lazy(() => import('@/pages/MeserosPage').then((module) => ({ default: module.MeserosPage })));
const PromocionesPage = lazy(() => import('@/pages/PromocionesPage').then((module) => ({ default: module.PromocionesPage })));
const NotificacionesPage = lazy(() => import('@/pages/NotificacionesPage').then((module) => ({ default: module.NotificacionesPage })));
const FacturacionPage = lazy(() => import('@/pages/FacturacionPage').then((module) => ({ default: module.FacturacionPage })));
const TransferenciasPage = lazy(() => import('@/pages/TransferenciasPage').then(module => ({ default: module.TransferenciasPage })));
const ContabilidadPage = lazy(() => import('@/pages/ContabilidadPage').then((module) => ({ default: module.ContabilidadPage })));
const SatisfaccionPage = lazy(() => import('@/pages/SatisfaccionPage').then((module) => ({ default: module.SatisfaccionPage })));
const TandasPage = lazy(() => import('@/pages/TandasPage').then((module) => ({ default: module.TandasPage })));
const EsperaPage = lazy(() => import('@/pages/EsperaPage').then((module) => ({ default: module.EsperaPage })));
const IngenieriaMenuPage = lazy(() => import('@/pages/IngenieriaMenuPage').then((module) => ({ default: module.IngenieriaMenuPage })));
const CotizacionesPage = lazy(() => import('@/pages/CotizacionesPage').then((module) => ({ default: module.CotizacionesPage })));
const CarteraPage = lazy(() => import('@/pages/CarteraPage').then((module) => ({ default: module.CarteraPage })));
const BonosPage = lazy(() => import('@/pages/BonosPage').then((module) => ({ default: module.BonosPage })));
const TiqueterasPage = lazy(() => import('@/pages/TiqueterasPage').then((module) => ({ default: module.TiqueterasPage })));
const CajaTurnoPage = lazy(() => import('@/pages/CajaTurnoPage').then((module) => ({ default: module.CajaTurnoPage })));
const BitacoraBpmPage = lazy(() => import('@/pages/BitacoraBpmPage').then((module) => ({ default: module.BitacoraBpmPage })));
const CumplimientoLegalPage = lazy(() => import('@/pages/CumplimientoLegalPage').then((module) => ({ default: module.CumplimientoLegalPage })));
const MantenimientoPage = lazy(() => import('@/pages/MantenimientoPage').then((module) => ({ default: module.MantenimientoPage })));
const ReclamosPage = lazy(() => import('@/pages/ReclamosPage').then((module) => ({ default: module.ReclamosPage })));
const RecetarioPage = lazy(() => import('@/pages/RecetarioPage').then((module) => ({ default: module.RecetarioPage })));

function LoadingSpinner() {
  return (
    <div className="min-h-screen bg-base-dark flex items-center justify-center" role="status">
      <div className="animate-spin h-8 w-8 border-4 border-gold-400 border-t-transparent rounded-full" />
      <span className="sr-only">Cargando...</span>
    </div>
  );
}

function ProtectedLayout() {
  const { user, loading: authLoading } = useAuth();
  const {
    cargandoNegocio,
    identidadResueltaUid,
    estadoAprobacion,
    esSuperAdmin,
    usuarioNegocio,
  } = useNegocio();

  const { pathname } = useLocation();
  const { negocioActual } = useNegocio();
  useEffect(() => {
    if (authLoading || cargandoNegocio) return;
    if (!user || !usuarioNegocio?.activo || estadoAprobacion !== 'activo'
      || !['admin', 'superadmin', 'cajero'].includes(usuarioNegocio.rol)) {
      recordarCaja(null);
      return;
    }
    if (pathname !== '/pos' || !navigator.onLine || user.uid !== identidadResueltaUid) return;
    let actual = true;
    const renovar = () => {
      if (!navigator.onLine) return;
      void user.getIdTokenResult().then(result => {
        if (actual) recordarCaja({ uid: user.uid, negocioId: negocioActual.id, vence: Date.parse(result.expirationTime) });
      }).catch(() => { if (actual) recordarCaja(null); });
    };
    renovar();
    const timer = setInterval(renovar, 240000);
    return () => { actual = false; clearInterval(timer); };
  }, [user, authLoading, cargandoNegocio, identidadResueltaUid, negocioActual.id, usuarioNegocio, estadoAprobacion, pathname]);

  if (
    authLoading
    || cargandoNegocio
    || (!user && Boolean(auth?.currentUser))
    || (Boolean(user) && identidadResueltaUid !== user?.uid)
  ) {
    return <LoadingSpinner />;
  }

  if (
    !canAccessAdmin({
      isAuthenticated: Boolean(user),
      isSuperAdmin: esSuperAdmin,
      profile: usuarioNegocio,
    })
  ) {
    return <Navigate to="/login" replace />;
  }

  if (!esSuperAdmin && estadoAprobacion !== 'activo') {
    return <Navigate to="/login" replace />;
  }

  const isAdmin = esSuperAdmin || usuarioNegocio?.rol === 'admin';
  const isCourier = usuarioNegocio?.rol === 'domiciliario';
  const isCook = usuarioNegocio?.rol === 'cocinero';

  if (!esSuperAdmin && !rutaOperativaPermitida(getAdminRouteMeta(pathname).path, usuarioNegocio?.rol)) {
    return <Navigate to={isCourier ? '/repartidor' : '/cocina'} replace />;
  }

  const defaultHome = isCourier
    ? <Navigate to="/repartidor" replace />
    : isCook
      ? <Navigate to="/cocina" replace />
      : <DashboardPage />;

  return (
    <AdminShell>
      <Suspense fallback={<LoadingSpinner />}>
        <Routes>
            <Route path="/" element={defaultHome} />
            <Route path="/admin" element={defaultHome} />
            <Route path="/cocina" element={<CocinaPage />} />
            <Route path="/kds" element={<CocinaPage />} />
            <Route path="/recetario" element={<RecetarioPage />} />
            <Route path="/fichas-tecnicas" element={<RecetarioPage />} />
            <Route path="/sop-cocina" element={<RecetarioPage />} />
            <Route path="/recetas-cocina" element={<RecetarioPage />} />
            <Route path="/bpm" element={<BitacoraBpmPage />} />
            <Route path="/sanidad" element={<BitacoraBpmPage />} />
            <Route path="/temperaturas" element={<BitacoraBpmPage />} />
            <Route path="/checklists" element={<BitacoraBpmPage />} />
            <Route path="/cumplimiento" element={<CumplimientoLegalPage />} />
            <Route path="/permisos" element={<CumplimientoLegalPage />} />
            <Route path="/fumigacion" element={<CumplimientoLegalPage />} />
            <Route path="/carnets-manipulacion" element={<CumplimientoLegalPage />} />
            <Route path="/mantenimiento" element={<MantenimientoPage />} />
            <Route path="/equipos" element={<MantenimientoPage />} />
            <Route path="/activos" element={<MantenimientoPage />} />
            <Route path="/extintores" element={<MantenimientoPage />} />
            <Route path="/reclamos" element={<ReclamosPage />} />
            <Route path="/pqrs" element={<ReclamosPage />} />
            <Route path="/garantias" element={<ReclamosPage />} />
            <Route path="/incidentes" element={<ReclamosPage />} />
            <Route path="/mesas" element={<MesasPage />} />
            <Route path="/salon" element={<MesasPage />} />
            <Route path="/espera" element={<EsperaPage />} />
            <Route path="/lista-espera" element={<EsperaPage />} />
            <Route path="/walk-ins" element={<EsperaPage />} />
            <Route path="/meseros" element={<MeserosPage />} />
            <Route path="/camareros" element={<MeserosPage />} />
            <Route path="/promociones" element={isAdmin ? <PromocionesPage /> : <Navigate to="/admin" replace />} />
            <Route path="/happy-hour" element={isAdmin ? <PromocionesPage /> : <Navigate to="/admin" replace />} />
            <Route path="/cupones" element={isAdmin ? <PromocionesPage /> : <Navigate to="/admin" replace />} />
            <Route path="/repartidor" element={<RepartidorPage />} />
            <Route path="/mis-entregas" element={<RepartidorPage />} />
            <Route path="/pos" element={isCourier ? <Navigate to="/repartidor" replace /> : isCook ? <Navigate to="/cocina" replace /> : <POSPage />} />
            <Route path="/tandas" element={<TandasPage />} />
            <Route path="/vitrina" element={<TandasPage />} />
            <Route path="/kiosco" element={<KioscoPage />} />
            <Route path="/turnos" element={<TurnosSalonPage />} />
            <Route path="/llamador" element={<TurnosSalonPage />} />
            <Route path="/productos" element={isAdmin ? <ProductosPage /> : <Navigate to="/admin" replace />} />
            <Route path="/control-86" element={isAdmin ? <ProductosPage defaultTab="control86" /> : <Navigate to="/admin" replace />} />
            <Route path="/especiales" element={isAdmin ? <ProductosPage defaultTab="control86" /> : <Navigate to="/admin" replace />} />
            <Route path="/tablero-tv" element={isAdmin ? <ProductosPage defaultTab="tableroTv" /> : <Navigate to="/admin" replace />} />
            <Route path="/menu-tv" element={isAdmin ? <ProductosPage defaultTab="tableroTv" /> : <Navigate to="/admin" replace />} />
            <Route path="/ventas" element={<VentasPage />} />
            <Route path="/clientes" element={<ClientesPage />} />
            <Route path="/cartera" element={<CarteraPage />} />
            <Route path="/fiados" element={<CarteraPage />} />
            <Route path="/cuentas-corrientes" element={<CarteraPage />} />
            <Route path="/creditos" element={<CarteraPage />} />
            <Route path="/bonos" element={<BonosPage />} />
            <Route path="/tarjetas-prepago" element={<BonosPage />} />
            <Route path="/vales" element={<BonosPage />} />
            <Route path="/gift-cards" element={<BonosPage />} />
            <Route path="/tiqueteras" element={<TiqueterasPage />} />
            <Route path="/planes-almuerzo" element={<TiqueterasPage />} />
            <Route path="/almuerzos-prepagados" element={<TiqueterasPage />} />
            <Route path="/comidas-prepagadas" element={<TiqueterasPage />} />
            <Route path="/caja" element={isCourier ? <Navigate to="/repartidor" replace /> : isCook ? <Navigate to="/cocina" replace /> : <CajaTurnoPage />} />
            <Route path="/movimientos-caja" element={isCourier ? <Navigate to="/repartidor" replace /> : isCook ? <Navigate to="/cocina" replace /> : <CajaTurnoPage />} />
            <Route path="/sangrias" element={isCourier ? <Navigate to="/repartidor" replace /> : isCook ? <Navigate to="/cocina" replace /> : <CajaTurnoPage />} />
            <Route path="/corte-x" element={isCourier ? <Navigate to="/repartidor" replace /> : isCook ? <Navigate to="/cocina" replace /> : <CajaTurnoPage />} />
            <Route path="/inventario" element={isAdmin ? <InventarioPage /> : <Navigate to="/admin" replace />} />
            <Route path="/bodega" element={isAdmin ? <InventarioPage /> : <Navigate to="/admin" replace />} />
            <Route path="/produccion-cocina" element={isAdmin ? <InventarioPage /> : <Navigate to="/admin" replace />} />
            <Route path="/sub-recetas" element={isAdmin ? <InventarioPage /> : <Navigate to="/admin" replace />} />
            <Route path="/mermas" element={isAdmin ? <InventarioPage /> : <Navigate to="/admin" replace />} />
            <Route path="/desperdicios" element={isAdmin ? <InventarioPage /> : <Navigate to="/admin" replace />} />
            <Route path="/lotes" element={isAdmin ? <InventarioPage /> : <Navigate to="/admin" replace />} />
            <Route path="/vencimientos" element={isAdmin ? <InventarioPage /> : <Navigate to="/admin" replace />} />
            <Route path="/peps" element={isAdmin ? <InventarioPage /> : <Navigate to="/admin" replace />} />
            <Route path="/pronostico" element={isAdmin ? <InventarioPage /> : <Navigate to="/admin" replace />} />
            <Route path="/planificacion" element={isAdmin ? <InventarioPage /> : <Navigate to="/admin" replace />} />
            <Route path="/lista-mercado" element={isAdmin ? <InventarioPage /> : <Navigate to="/admin" replace />} />
            <Route path="/gastos" element={<GastosPage />} />
            <Route path="/proveedores" element={isAdmin ? <ProveedoresPage /> : <Navigate to="/admin" replace />} />
            <Route path="/comparador-precios" element={isAdmin ? <ProveedoresPage /> : <Navigate to="/admin" replace />} />
            <Route path="/inflacion-bodega" element={isAdmin ? <ProveedoresPage /> : <Navigate to="/admin" replace />} />
            <Route path="/precios-proveedores" element={isAdmin ? <ProveedoresPage /> : <Navigate to="/admin" replace />} />
            <Route path="/personal" element={isAdmin ? <PersonalPage /> : <Navigate to="/admin" replace />} />
            <Route path="/nomina" element={isAdmin ? <PersonalPage /> : <Navigate to="/admin" replace />} />
            <Route path="/domicilios" element={<DomiciliosPage />} />
            <Route path="/reservas" element={<ReservasPage />} />
            <Route path="/cotizaciones" element={<CotizacionesPage />} />
            <Route path="/catering" element={<CotizacionesPage />} />
            <Route path="/eventos" element={<CotizacionesPage />} />
            <Route path="/notificaciones" element={<NotificacionesPage />} />
            <Route path="/alertas" element={<NotificacionesPage />} />
            <Route path="/bandeja-alertas" element={<NotificacionesPage />} />
            <Route path="/chats" element={<ChatsPage />} />
            <Route path="/pedidos" element={<WhatsAppPage />} />
            <Route path="/whatsapp" element={<WhatsAppPage />} />
            <Route path="/reportes" element={<ReportesPage />} />
            <Route path="/tiempos-servicio" element={<ReportesPage />} />
            <Route path="/horas-pico" element={<ReportesPage />} />
            <Route path="/rendimiento-cocina" element={<ReportesPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/auditoria" element={isAdmin ? <AuditoriaPage /> : <Navigate to="/admin" replace />} />
            <Route path="/seguridad" element={isAdmin ? <AuditoriaPage /> : <Navigate to="/admin" replace />} />
            <Route path="/bitacora" element={isAdmin ? <AuditoriaPage /> : <Navigate to="/admin" replace />} />
            <Route path="/facturacion" element={isAdmin ? <FacturacionPage /> : <Navigate to="/admin" replace />} />
            <Route path="/resolucion-dian" element={isAdmin ? <FacturacionPage /> : <Navigate to="/admin" replace />} />
            <Route path="/comprobante-z" element={isAdmin ? <FacturacionPage /> : <Navigate to="/admin" replace />} />
            <Route path="/transferencias" element={isAdmin ? <TransferenciasPage /> : <Navigate to="/admin" replace />} />
            <Route path="/contabilidad" element={isAdmin ? <ContabilidadPage /> : <Navigate to="/admin" replace />} />
            <Route path="/libro-fiscal" element={isAdmin ? <ContabilidadPage /> : <Navigate to="/admin" replace />} />
            <Route path="/conciliacion" element={isAdmin ? <ContabilidadPage /> : <Navigate to="/admin" replace />} />
            <Route path="/impoconsumo-310" element={isAdmin ? <ContabilidadPage /> : <Navigate to="/admin" replace />} />
            <Route path="/ingenieria-menu" element={isAdmin ? <IngenieriaMenuPage /> : <Navigate to="/admin" replace />} />
            <Route path="/costos-menu" element={isAdmin ? <IngenieriaMenuPage /> : <Navigate to="/admin" replace />} />
            <Route path="/matriz-bcg" element={isAdmin ? <IngenieriaMenuPage /> : <Navigate to="/admin" replace />} />
            <Route path="/satisfaccion" element={<SatisfaccionPage />} />
            <Route path="/calificaciones" element={<SatisfaccionPage />} />
            <Route path="/nps" element={<SatisfaccionPage />} />
            <Route path="/encuestas" element={<SatisfaccionPage />} />
            <Route path="/bot" element={isAdmin ? <BotConfigPage /> : <Navigate to="/admin" replace />} />
            <Route
              path="/admin-settings"
              element={
                isAdmin
                  ? <AdminSettingsPage />
                  : <Navigate to="/admin" replace />
              }
            />
            <Route
              path="/super-admin/negocios"
              element={
                esSuperAdmin
                  ? <SuperAdminNegociosPage />
                  : <Navigate to="/admin" replace />
              }
            />
            <Route
              path="/superadmin/negocios"
              element={
                esSuperAdmin
                  ? <SuperAdminNegociosPage />
                  : <Navigate to="/admin" replace />
              }
            />
            <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </Suspense>
    </AdminShell>
  );
}

function ProtectedRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/registro-negocio"
        element={
          <Suspense fallback={<LoadingSpinner />}>
            <RegistroNegocioPage />
          </Suspense>
        }
      />
      <Route path="/*" element={<ProtectedLayout />} />
    </Routes>
  );
}

export default function ProtectedApp() {
  const [reapertura] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false && location.pathname === '/pos');
  return (
    <AuthProvider>
      {reapertura ? <Suspense fallback={<LoadingSpinner />}><CajaSinRed /></Suspense> :
        <NegocioProvider>
          <ProtectedRouter />
        </NegocioProvider>}
    </AuthProvider>
  );
}
