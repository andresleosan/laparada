// src/types/offline.ts
import type { ItemVenta, MetodoPago, TipoEntrega, Producto, Combo, CanalEmpaque } from './index';

export type EstadoSyncVenta = 'pendiente' | 'sincronizando' | 'error';

export interface VentaPendienteOffline {
  id: string;
  negocioId: string;
  items: ItemVenta[];
  subtotal?: number;
  descuento?: number;
  descuentoMotivo?: string;
  propina?: number;
  total: number;
  metodoPago: MetodoPago;
  tipoEntrega: TipoEntrega;
  tipoServicio?: CanalEmpaque;
  costoEmpaque?: number;
  direccion?: string;
  barrio?: string;
  clienteTelefono?: string;
  clienteNombre?: string;
  fotoTransferenciaPath?: string;
  consecutivoFiscal?: string;
  baseGravable?: number;
  valorImpuesto?: number;
  tarifaImpuesto?: number;
  tipoImpuesto?: 'inc' | 'iva' | 'ninguno';
  resolucionDian?: string;
  anulacionPorVoz?: string;
  fechaCreacion: string; // ISO
  estadoSync: EstadoSyncVenta;
  errorDetalle?: string;
  intentos: number;
}

export interface CatalogoCacheOffline {
  negocioId: string;
  productos: Producto[];
  combos: Combo[];
  actualizadoEn: string; // ISO
}

export interface SyncResult {
  exitosas: number;
  fallidas: number;
  errores: Array<{ id: string; error: string }>;
}
