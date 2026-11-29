import type { AlergenoId, EtiquetaDietetica } from './alergenos';
import type { EvaluacionControl86 } from './control86';
import type { Promocion } from './promocion';

export type OrientacionTableroTv = 'horizontal_16_9' | 'vertical_9_16';

export type TemaTableroTv = 'gourmet_oscuro' | 'brasa_calida' | 'oro_editorial';

export type DensidadTableroTv = 'compacto' | 'equilibrado' | 'grande';

export type ModoControl86Tv = 'ocultar' | 'mostrar_agotado';

export type DestinoQrTableroTv = 'tienda' | 'whatsapp' | 'personalizado';

export interface ConfiguracionTableroTv {
  negocioId: string;
  activo: boolean;
  orientacion: OrientacionTableroTv;
  tema: TemaTableroTv;
  densidad: DensidadTableroTv;
  rotacionAutomatica: boolean;
  intervaloRotacionSeg: number;
  mostrarFotos: boolean;
  mostrarDescripciones: boolean;
  mostrarCombos: boolean;
  mostrarEspecialesDelDia: boolean;
  mostrarHappyHour: boolean;
  mostrarAlergenos: boolean;
  modoControl86: ModoControl86Tv;
  mostrarUltimasPorciones: boolean;
  mostrarReloj: boolean;
  mostrarQrAutopedido: boolean;
  destinoQr: DestinoQrTableroTv;
  qrUrlPersonalizada?: string;
  qrTitulo: string;
  qrSubtitulo: string;
  tituloHeader?: string;
  subtituloHeader?: string;
  mensajeCintillo?: string;
  categoriasIncluidas: string[];
  actualizadoPor?: string;
  actualizadoEnIso?: string;
}

export interface PromocionTvActiva {
  id: string;
  nombre: string;
  descripcion?: string;
  tipo: Promocion['tipo'];
  etiquetaBeneficio: string;
  horarioTexto: string;
  codigoCupon?: string;
  promocion: Promocion;
}

export interface ItemMenuTv {
  id: string;
  tipo: 'producto' | 'combo';
  nombre: string;
  descripcion: string;
  categoria: string;
  precioOriginal: number;
  precioFinal: number;
  tieneDescuentoPromo: boolean;
  etiquetaPromo?: string;
  imagenUrl?: string;
  destacado: boolean;
  alergenos: AlergenoId[];
  etiquetasDieteticas: EtiquetaDietetica[];
  evaluacion86: EvaluacionControl86;
}

export type TipoDiapositivaMenuTv = 'especiales' | 'categoria' | 'combos';

export interface DiapositivaMenuTv {
  id: string;
  tipo: TipoDiapositivaMenuTv;
  titulo: string;
  subtitulo?: string;
  icono?: string;
  pagina: number;
  totalPaginasGrupo: number;
  items: ItemMenuTv[];
}

export interface ResumenTableroTv {
  totalItemsVisibles: number;
  totalEspecialesVigentes: number;
  totalCombosVisibles: number;
  totalPromosActivas: number;
  totalAgotados86Visibles: number;
  totalOcultosPor86: number;
  totalDiapositivas: number;
  categoriasVisibles: string[];
}
