import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { ToastContainer } from '@/components/ui/Toast';
import { LandingTiendaPage } from '@/pages/LandingTiendaPage';

const RastreoPedidoPage = lazy(() => import('@/pages/RastreoPedidoPage'));
const EncuestaSatisfaccionPage = lazy(() => import('@/pages/EncuestaSatisfaccionPage'));
const MenuMesaPage = lazy(() => import('@/pages/MenuMesaPage'));
const TableroMenuTvPage = lazy(() => import('@/pages/TableroMenuTvPage'));
const ProtectedApp = lazy(() => import('@/ProtectedApp'));

function LoadingSpinner() {
  return (
    <div className="min-h-screen bg-base-dark flex items-center justify-center" role="status">
      <div className="animate-spin h-8 w-8 border-4 border-gold-400 border-t-transparent rounded-full" />
      <span className="sr-only">Cargando...</span>
    </div>
  );
}

function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<LandingTiendaPage />} />
      <Route path="/tienda" element={<LandingTiendaPage />} />
      <Route path="/tienda/:slug" element={<LandingTiendaPage />} />
      <Route
        path="/rastreo/:token"
        element={
          <Suspense fallback={<LoadingSpinner />}>
            <RastreoPedidoPage />
          </Suspense>
        }
      />
      <Route
        path="/orden/:id"
        element={
          <Suspense fallback={<LoadingSpinner />}>
            <RastreoPedidoPage />
          </Suspense>
        }
      />
      <Route
        path="/calificar"
        element={
          <Suspense fallback={<LoadingSpinner />}>
            <EncuestaSatisfaccionPage />
          </Suspense>
        }
      />
      <Route
        path="/evaluar"
        element={
          <Suspense fallback={<LoadingSpinner />}>
            <EncuestaSatisfaccionPage />
          </Suspense>
        }
      />
      <Route
        path="/mesa/:slug/:numeroMesa"
        element={
          <Suspense fallback={<LoadingSpinner />}>
            <MenuMesaPage />
          </Suspense>
        }
      />
      <Route
        path="/m/:slug/:numeroMesa"
        element={
          <Suspense fallback={<LoadingSpinner />}>
            <MenuMesaPage />
          </Suspense>
        }
      />
      <Route
        path="/tv"
        element={
          <Suspense fallback={<LoadingSpinner />}>
            <TableroMenuTvPage />
          </Suspense>
        }
      />
      <Route
        path="/tv/:slug"
        element={
          <Suspense fallback={<LoadingSpinner />}>
            <TableroMenuTvPage />
          </Suspense>
        }
      />
      <Route
        path="/pantalla-menu"
        element={
          <Suspense fallback={<LoadingSpinner />}>
            <TableroMenuTvPage />
          </Suspense>
        }
      />
      <Route
        path="/pantalla-menu/:slug"
        element={
          <Suspense fallback={<LoadingSpinner />}>
            <TableroMenuTvPage />
          </Suspense>
        }
      />
      <Route
        path="/*"
        element={
          <Suspense fallback={<LoadingSpinner />}>
            <ProtectedApp />
          </Suspense>
        }
      />
    </Routes>
  );
}

function Conectividad() {
  const [sinRed, setSinRed] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const actualizar = () => setSinRed(!navigator.onLine);
    window.addEventListener('online', actualizar);
    window.addEventListener('offline', actualizar);
    return () => {
      window.removeEventListener('online', actualizar);
      window.removeEventListener('offline', actualizar);
    };
  }, []);
  if (!sinRed || location.pathname === '/pos') return null;
  return <aside role="status" className="fixed inset-x-0 bottom-0 z-[110] flex flex-wrap items-center justify-center gap-3 bg-amber-200 px-4 py-2 text-sm font-semibold text-black">
    Sin conexión. Los datos pueden estar desactualizados. No se pueden enviar pedidos.
    <button className="min-h-11 underline" onClick={() => location.reload()}>Reintentar</button>
  </aside>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Conectividad />
        <AppRouter />
        <ToastContainer position="top-right" />
      </BrowserRouter>
    </ErrorBoundary>
  );
}
