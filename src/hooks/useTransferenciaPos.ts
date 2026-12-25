import { useEffect, useState } from 'react';
import type { MetodoPago } from '@/types';

async function consultar(negocioId: string) {
  if (!negocioId || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
  try {
    const { transferenciaDisponible } = await import('@/services/publicOrderService');
    return await transferenciaDisponible(negocioId);
  } catch {
    return false;
  }
}

// Verificar de nuevo al cobrar aunque el selector se haya abierto antes de desactivar la cuenta.
export async function validarTransferenciaPos(negocioId: string, metodo: MetodoPago, monto: number) {
  if (metodo !== 'transferencia' || monto === 0) return;
  if (!await consultar(negocioId)) {
    throw new Error('No se pudo verificar una cuenta receptora activa. Revisa la conexión o las cuentas en Transferencias.');
  }
}

export function useTransferenciaPos(negocioId: string) {
  const [activo, setActivo] = useState<string | null>(null);
  useEffect(() => {
    let version = 0;
    const actualizar = () => {
      const actual = ++version;
      void consultar(negocioId).then(disponible => {
        if (actual === version) setActivo(disponible ? negocioId : null);
      });
    };
    actualizar();
    window.addEventListener('focus', actualizar);
    window.addEventListener('online', actualizar);
    window.addEventListener('offline', actualizar);
    return () => {
      version++;
      window.removeEventListener('focus', actualizar);
      window.removeEventListener('online', actualizar);
      window.removeEventListener('offline', actualizar);
    };
  }, [negocioId]);
  return !!negocioId && activo === negocioId;
}
