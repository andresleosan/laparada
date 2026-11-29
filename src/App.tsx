import { Suspense, lazy } from 'react';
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

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppRouter />
        <ToastContainer position="top-right" />
      </BrowserRouter>
    </ErrorBoundary>
  );
}
