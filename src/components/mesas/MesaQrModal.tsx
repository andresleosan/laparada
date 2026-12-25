import React, { useState, useEffect, useId } from 'react';
import {
  QrCode,
  X,
  Copy,
  Check,
  ExternalLink,
  Download,
  Sparkles,
} from 'lucide-react';
import type { Mesa } from '@/types/mesa';
import {
  generarUrlMenuMesa,
  coincideQrMesa,
  comprobarImagenQrMesa,
  generarQrMesaDataUrl,
  generarTarjetonMesaBlob,
} from '@/utils/menuMesaUtils';
import { createToast } from '@/components/ui/Toast';

export interface MesaQrModalProps {
  isOpen: boolean;
  mesa: Mesa | null;
  negocioNombre?: string;
  negocioSlug?: string;
  numeroDuplicado?: boolean;
  onClose: () => void;
}

export const MesaQrModal: React.FC<MesaQrModalProps> = ({
  isOpen,
  mesa,
  negocioNombre = 'La Parada',
  negocioSlug = '',
  numeroDuplicado = false,
  onClose,
}) => {
  const idPrefix = useId();
  const [imagen, setImagen] = useState<{ destino: string; datos: string } | null>(null);
  const [lectura, setLectura] = useState('');
  const [estadoQr, setEstadoQr] = useState<'generando' | 'error' | 'coincide' | 'distinto' | 'manual'>('generando');
  const [copiado, setCopiado] = useState(false);
  const [generandoTarjeton, setGenerandoTarjeton] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const origin = typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://laparada.pages.dev';

  const urlMesa = mesa?.id && !numeroDuplicado
    ? generarUrlMenuMesa(origin, negocioSlug, mesa.numero)
    : '';

  const qrDataUrl = imagen?.destino === urlMesa ? imagen.datos : '';
  useEffect(() => {
    setLectura('');
    setImagen(null);
    setEstadoQr('generando');
    if (!isOpen || !urlMesa) return;
    let cancelada = false;
    void generarQrMesaDataUrl(urlMesa).then(async datos => {
      if (cancelada) return;
      const img = new Image();
      img.src = datos;
      await img.decode();
      const estado = await comprobarImagenQrMesa(img, urlMesa);
      if (cancelada) return;
      setEstadoQr(estado);
      if (estado !== 'distinto') setImagen({ destino: urlMesa, datos });
    }).catch(() => { if (!cancelada) setEstadoQr('error'); });
    return () => { cancelada = true; };
  }, [isOpen, urlMesa]);

  if (!isOpen || !mesa) return null;

  const handleCopiarEnlace = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(urlMesa);
        setCopiado(true);
        createToast('Enlace de mesa copiado al portapapeles', 'success');
        setTimeout(() => setCopiado(false), 2000);
      }
    } catch {
      createToast('No se pudo copiar el enlace', 'info');
    }
  };

  const handleDescargarQrPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `QR-${negocioSlug}-Mesa-${mesa.numero}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    createToast('Código QR descargado', 'success');
  };

  const handleDescargarTarjeton = async () => {
    if (!qrDataUrl || generandoTarjeton) return;
    setGenerandoTarjeton(true);
    try {
      const blob = await generarTarjetonMesaBlob({
        negocioNombre,
        mesaNumero: mesa.numero,
        mesaNombre: mesa.nombre,
        zona: mesa.zona,
        urlMesa,
      });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `Tarjeton-${negocioSlug}-Mesa-${mesa.numero}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
      createToast('Tarjetón de mesa generado y descargado', 'success');
    } catch (err) {
      console.error('Error al generar tarjetón de mesa:', err);
      createToast('Error al generar el tarjetón de mesa', 'error');
    } finally {
      setGenerandoTarjeton(false);
    }
  };

  const handleAbrirVistaComensal = () => {
    window.open(urlMesa, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${idPrefix}-title`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm transition-all"
    >
      <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl border border-neutral-800 bg-neutral-950 p-6 shadow-2xl space-y-4">
        {/* Cabecera */}
        <div className="flex items-start justify-between border-b border-neutral-800 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 id={`${idPrefix}-title`} className="font-display text-lg font-bold text-white">
                Código QR de Mesa
              </h2>
              <p className="text-xs text-neutral-400">
                {mesa.nombre || `Mesa ${mesa.numero}`} · {mesa.zona || 'Salón Principal'}
              </p>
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

        {/* Visualización del Código QR */}
        <div className="flex flex-col items-center justify-center p-4 rounded-2xl border border-neutral-800 bg-neutral-900/60">
          {!urlMesa || estadoQr === 'error' || estadoQr === 'distinto' ? (
            <p role="alert" className="text-sm text-amber-300">
              {numeroDuplicado ? 'Hay varias mesas con este número. Corrige el salón antes de imprimir.'
                : !urlMesa ? 'Revisa el número y la dirección pública del negocio antes de generar el QR.'
                : 'No se pudo verificar el código QR. Vuelve a abrir la mesa antes de imprimir.'}
            </p>
          ) : qrDataUrl ? (
            <div className="rounded-2xl bg-white p-3 shadow-xl">
              <img
                src={qrDataUrl}
                alt={`QR de ${mesa.nombre}`}
                className="h-48 w-48 object-contain"
              />
            </div>
          ) : (
            <div className="h-48 w-48 flex items-center justify-center">
              <div className="animate-spin h-8 w-8 border-4 border-amber-400 border-t-transparent rounded-full" />
            </div>
          )}

          <div className="mt-3 text-center">
            <span className="font-display text-lg font-black text-white block">
              {mesa.nombre}
            </span>
            <span className="text-[11px] text-neutral-400 block break-all max-w-[280px]">
              {urlMesa}
            </span>
          </div>
        </div>

        {urlMesa && (
          <div className="space-y-2 text-sm text-neutral-300">
            <h3 className="font-bold text-white">Comprueba el QR antes de imprimir</h3>
            {estadoQr === 'coincide' && (
              <p className="text-xs text-emerald-300">El lector del navegador reconoció el enlace de esta mesa.</p>
            )}
            <p className="text-xs leading-relaxed">Escanea el QR con un celular. Comprueba que se abre {negocioNombre} y aparece {mesa.nombre}. No necesitas hacer un pedido.</p>
            <label className="block text-xs font-medium">
              Comparar enlace escaneado
              <input type="url" value={lectura} onChange={e => setLectura(e.target.value)}
                placeholder="Pega aquí la dirección que leyó el celular"
                className="mt-1 w-full min-h-11 rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm text-white" />
            </label>
            {lectura.trim() && (coincideQrMesa(lectura, urlMesa)
              ? <p role="status" className="text-emerald-300">El enlace corresponde a esta mesa.</p>
              : <p role="alert" className="text-amber-300">El enlace no coincide. Revisa el dominio, el negocio y el número de mesa.</p>)}
          </div>
        )}

        {/* Acciones Rápidas */}
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!urlMesa}
              onClick={handleCopiarEnlace}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs font-bold text-neutral-200 hover:bg-neutral-800 hover:text-white transition-all active:scale-95"
            >
              {copiado ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4 text-amber-400" />}
              <span>{copiado ? 'Copiado' : 'Copiar Link'}</span>
            </button>

            <button
              type="button"
              disabled={!urlMesa}
              onClick={handleAbrirVistaComensal}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs font-bold text-neutral-200 hover:bg-neutral-800 hover:text-white transition-all active:scale-95"
            >
              <ExternalLink className="h-4 w-4 text-sky-400" />
              <span>Probar Vista</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!qrDataUrl || Boolean(lectura.trim() && !coincideQrMesa(lectura, urlMesa))}
              onClick={handleDescargarQrPng}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs font-bold text-neutral-200 hover:bg-neutral-800 hover:text-white transition-all active:scale-95"
            >
              <Download className="h-4 w-4 text-amber-400" />
              <span>Solo QR (PNG)</span>
            </button>

            <button
              type="button"
              onClick={handleDescargarTarjeton}
              disabled={generandoTarjeton || !qrDataUrl || Boolean(lectura.trim() && !coincideQrMesa(lectura, urlMesa))}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 px-3 py-2 text-xs font-black text-neutral-950 shadow-lg hover:brightness-110 active:scale-95 transition-all disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              <span>{generandoTarjeton ? 'Generando...' : 'Tarjetón Mesa'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
