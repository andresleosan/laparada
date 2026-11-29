import type {
  CategoriaProducto,
  Combo,
  ConfiguracionTableroTv,
  DensidadTableroTv,
  DestinoQrTableroTv,
  DiapositivaMenuTv,
  ItemMenuTv,
  ModoControl86Tv,
  Negocio,
  OrientacionTableroTv,
  Producto,
  Promocion,
  PromocionTvActiva,
  ResumenTableroTv,
  TemaTableroTv,
} from '@/types';
import {
  construirLookupPerfilDietetico,
  construirPerfilDietetico,
} from './alergenosUtils';
import { evaluarDisponibilidadItem86 } from './control86Utils';
import { formatCOP } from './formatCOP';
import { getGourmetImage } from './productImages';
import {
  estaPromocionVigente,
  formatearHorarioPromocion,
} from './promocionesUtils';

export const INTERVALO_ROTACION_MIN_SEG = 5;
export const INTERVALO_ROTACION_MAX_SEG = 120;
export const INTERVALO_ROTACION_DEFAULT_SEG = 12;

export const TEMAS_TABLERO_TV_META: Record<
  TemaTableroTv,
  { label: string; descripcion: string; acento: string }
> = {
  gourmet_oscuro: {
    label: 'Gourmet Oscuro',
    descripcion: 'Fondo carbón #0A0A0A con acentos oro #C9A84C de alto contraste.',
    acento: '#C9A84C',
  },
  brasa_calida: {
    label: 'Brasa Cálida',
    descripcion: 'Degradado nocturno con destellos ámbar y brasa para comida rápida.',
    acento: '#F59E0B',
  },
  oro_editorial: {
    label: 'Oro Editorial',
    descripcion: 'Estética minimalista de carta premium con bordes dorados finos.',
    acento: '#E5C158',
  },
};

export const DENSIDAD_TABLERO_TV_META: Record<
  DensidadTableroTv,
  { label: string; descripcion: string }
> = {
  compacto: {
    label: 'Compacto',
    descripcion: 'Hasta 8 platos (16:9) o 6 platos (9:16) por pantalla.',
  },
  equilibrado: {
    label: 'Equilibrado',
    descripcion: 'Hasta 6 platos (16:9) o 4 platos (9:16) con lectura cómoda.',
  },
  grande: {
    label: 'Letra Grande',
    descripcion: 'Hasta 4 platos (16:9) o 3 platos (9:16) para larga distancia.',
  },
};

const ORIENTACIONES_VALIDAS: ReadonlySet<OrientacionTableroTv> = new Set([
  'horizontal_16_9',
  'vertical_9_16',
]);

const TEMAS_VALIDOS: ReadonlySet<TemaTableroTv> = new Set([
  'gourmet_oscuro',
  'brasa_calida',
  'oro_editorial',
]);

const DENSIDADES_VALIDAS: ReadonlySet<DensidadTableroTv> = new Set([
  'compacto',
  'equilibrado',
  'grande',
]);

const MODOS_86_VALIDOS: ReadonlySet<ModoControl86Tv> = new Set([
  'ocultar',
  'mostrar_agotado',
]);

const DESTINOS_QR_VALIDOS: ReadonlySet<DestinoQrTableroTv> = new Set([
  'tienda',
  'whatsapp',
  'personalizado',
]);

function normalizarClave(texto?: string): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function esUrlQrSegura(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function crearConfiguracionTableroTvDefault(negocioId: string): ConfiguracionTableroTv {
  return {
    negocioId: negocioId.trim() || 'laparada',
    activo: true,
    orientacion: 'horizontal_16_9',
    tema: 'gourmet_oscuro',
    densidad: 'equilibrado',
    rotacionAutomatica: true,
    intervaloRotacionSeg: INTERVALO_ROTACION_DEFAULT_SEG,
    mostrarFotos: true,
    mostrarDescripciones: true,
    mostrarCombos: true,
    mostrarEspecialesDelDia: true,
    mostrarHappyHour: true,
    mostrarAlergenos: true,
    modoControl86: 'mostrar_agotado',
    mostrarUltimasPorciones: true,
    mostrarReloj: true,
    mostrarQrAutopedido: true,
    destinoQr: 'tienda',
    qrTitulo: 'Pide desde tu celular',
    qrSubtitulo: 'Escanea para ver carta y ordenar',
    categoriasIncluidas: [],
  };
}

export function sanitizarConfiguracionTableroTv(
  negocioId: string,
  raw?: Partial<ConfiguracionTableroTv> | null
): ConfiguracionTableroTv {
  const base = crearConfiguracionTableroTvDefault(negocioId);
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const orientacion = ORIENTACIONES_VALIDAS.has(raw.orientacion as OrientacionTableroTv)
    ? (raw.orientacion as OrientacionTableroTv)
    : base.orientacion;

  const tema = TEMAS_VALIDOS.has(raw.tema as TemaTableroTv)
    ? (raw.tema as TemaTableroTv)
    : base.tema;

  const densidad = DENSIDADES_VALIDAS.has(raw.densidad as DensidadTableroTv)
    ? (raw.densidad as DensidadTableroTv)
    : base.densidad;

  const modoControl86 = MODOS_86_VALIDOS.has(raw.modoControl86 as ModoControl86Tv)
    ? (raw.modoControl86 as ModoControl86Tv)
    : base.modoControl86;

  const destinoQr = DESTINOS_QR_VALIDOS.has(raw.destinoQr as DestinoQrTableroTv)
    ? (raw.destinoQr as DestinoQrTableroTv)
    : base.destinoQr;

  const rawIntervalo = Number(raw.intervaloRotacionSeg);
  const intervaloRotacionSeg = Number.isFinite(rawIntervalo)
    ? Math.min(
        INTERVALO_ROTACION_MAX_SEG,
        Math.max(INTERVALO_ROTACION_MIN_SEG, Math.round(rawIntervalo))
      )
    : base.intervaloRotacionSeg;

  const categoriasIncluidas = Array.isArray(raw.categoriasIncluidas)
    ? Array.from(
        new Set(
          raw.categoriasIncluidas
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter(Boolean)
        )
      ).slice(0, 40)
    : [];

  const qrUrlLimpia =
    typeof raw.qrUrlPersonalizada === 'string' && esUrlQrSegura(raw.qrUrlPersonalizada)
      ? raw.qrUrlPersonalizada.trim().slice(0, 300)
      : undefined;

  const qrTitulo =
    typeof raw.qrTitulo === 'string' && raw.qrTitulo.trim()
      ? raw.qrTitulo.trim().slice(0, 60)
      : base.qrTitulo;

  const qrSubtitulo =
    typeof raw.qrSubtitulo === 'string' && raw.qrSubtitulo.trim()
      ? raw.qrSubtitulo.trim().slice(0, 100)
      : base.qrSubtitulo;

  const tituloHeader =
    typeof raw.tituloHeader === 'string' && raw.tituloHeader.trim()
      ? raw.tituloHeader.trim().slice(0, 80)
      : undefined;

  const subtituloHeader =
    typeof raw.subtituloHeader === 'string' && raw.subtituloHeader.trim()
      ? raw.subtituloHeader.trim().slice(0, 120)
      : undefined;

  const mensajeCintillo =
    typeof raw.mensajeCintillo === 'string' && raw.mensajeCintillo.trim()
      ? raw.mensajeCintillo.trim().slice(0, 220)
      : undefined;

  const actualizadoPor =
    typeof raw.actualizadoPor === 'string' && raw.actualizadoPor.trim()
      ? raw.actualizadoPor.trim().slice(0, 120)
      : undefined;

  const actualizadoEnIso =
    typeof raw.actualizadoEnIso === 'string' && raw.actualizadoEnIso.trim()
      ? raw.actualizadoEnIso.trim().slice(0, 40)
      : undefined;

  return {
    negocioId: base.negocioId,
    activo: typeof raw.activo === 'boolean' ? raw.activo : base.activo,
    orientacion,
    tema,
    densidad,
    rotacionAutomatica:
      typeof raw.rotacionAutomatica === 'boolean'
        ? raw.rotacionAutomatica
        : base.rotacionAutomatica,
    intervaloRotacionSeg,
    mostrarFotos: typeof raw.mostrarFotos === 'boolean' ? raw.mostrarFotos : base.mostrarFotos,
    mostrarDescripciones:
      typeof raw.mostrarDescripciones === 'boolean'
        ? raw.mostrarDescripciones
        : base.mostrarDescripciones,
    mostrarCombos: typeof raw.mostrarCombos === 'boolean' ? raw.mostrarCombos : base.mostrarCombos,
    mostrarEspecialesDelDia:
      typeof raw.mostrarEspecialesDelDia === 'boolean'
        ? raw.mostrarEspecialesDelDia
        : base.mostrarEspecialesDelDia,
    mostrarHappyHour:
      typeof raw.mostrarHappyHour === 'boolean' ? raw.mostrarHappyHour : base.mostrarHappyHour,
    mostrarAlergenos:
      typeof raw.mostrarAlergenos === 'boolean' ? raw.mostrarAlergenos : base.mostrarAlergenos,
    modoControl86,
    mostrarUltimasPorciones:
      typeof raw.mostrarUltimasPorciones === 'boolean'
        ? raw.mostrarUltimasPorciones
        : base.mostrarUltimasPorciones,
    mostrarReloj: typeof raw.mostrarReloj === 'boolean' ? raw.mostrarReloj : base.mostrarReloj,
    mostrarQrAutopedido:
      typeof raw.mostrarQrAutopedido === 'boolean'
        ? raw.mostrarQrAutopedido
        : base.mostrarQrAutopedido,
    destinoQr,
    ...(qrUrlLimpia ? { qrUrlPersonalizada: qrUrlLimpia } : {}),
    qrTitulo,
    qrSubtitulo,
    ...(tituloHeader ? { tituloHeader } : {}),
    ...(subtituloHeader ? { subtituloHeader } : {}),
    ...(mensajeCintillo ? { mensajeCintillo } : {}),
    categoriasIncluidas,
    ...(actualizadoPor ? { actualizadoPor } : {}),
    ...(actualizadoEnIso ? { actualizadoEnIso } : {}),
  };
}

export function construirUrlTableroTv(
  origin: string,
  slugOrId: string,
  orientacion: OrientacionTableroTv = 'horizontal_16_9'
): string {
  const baseOrigin = (origin || 'https://laparada.pages.dev').replace(/\/+$/, '');
  const slugLimpio = (slugOrId || 'laparada').trim() || 'laparada';
  const baseUrl = `${baseOrigin}/tv/${encodeURIComponent(slugLimpio)}`;
  return orientacion === 'vertical_9_16' ? `${baseUrl}?orientacion=vertical` : baseUrl;
}

function normalizarTelefonoWhatsAppCO(telefono?: string): string {
  const digitos = (telefono || '').replace(/\D/g, '');
  if (!digitos) return '';
  if (digitos.startsWith('57') && digitos.length >= 12) return digitos;
  if (digitos.length === 10) return `57${digitos}`;
  return digitos;
}

export function resolverUrlQrAutopedido(
  origin: string,
  negocio: Pick<Negocio, 'id' | 'slug' | 'telefono' | 'nombre'>,
  config: ConfiguracionTableroTv
): string {
  const baseOrigin = (origin || 'https://laparada.pages.dev').replace(/\/+$/, '');
  const slug = (negocio.slug || negocio.id || 'laparada').trim();
  const urlTienda =
    negocio.id === 'laparada' || slug === 'la-parada' || slug === 'laparada'
      ? `${baseOrigin}/`
      : `${baseOrigin}/tienda/${encodeURIComponent(slug)}`;

  if (config.destinoQr === 'personalizado' && esUrlQrSegura(config.qrUrlPersonalizada)) {
    const custom = (config.qrUrlPersonalizada || '').trim();
    return custom.startsWith('/') ? `${baseOrigin}${custom}` : custom;
  }

  if (config.destinoQr === 'whatsapp') {
    const tel = normalizarTelefonoWhatsAppCO(negocio.telefono);
    if (tel) {
      const saludo = `Hola ${negocio.nombre || 'La Parada'}, vi el menú en pantalla y quiero hacer un pedido (pago en efectivo o transferencia).`;
      return `https://wa.me/${tel}?text=${encodeURIComponent(saludo)}`;
    }
  }

  return urlTienda;
}

export function filtrarPromocionesActivasTv(
  promociones: Promocion[],
  ahora: Date = new Date()
): PromocionTvActiva[] {
  const resultado: PromocionTvActiva[] = [];

  for (const promo of promociones) {
    if (!estaPromocionVigente(promo, ahora)) continue;

    let etiquetaBeneficio = '';
    if (promo.tipo === 'dos_por_uno' || promo.tipoDescuento === 'dos_por_uno') {
      etiquetaBeneficio = '2x1';
    } else if (promo.tipoDescuento === 'porcentaje') {
      const pct = Math.min(100, Math.max(0, Math.round(promo.valorDescuento)));
      etiquetaBeneficio = `${pct}% OFF`;
    } else {
      etiquetaBeneficio = `-${formatCOP(Math.max(0, promo.valorDescuento))}`;
    }

    resultado.push({
      id: promo.id,
      nombre: promo.nombre,
      ...(promo.descripcion ? { descripcion: promo.descripcion } : {}),
      tipo: promo.tipo,
      etiquetaBeneficio,
      horarioTexto: formatearHorarioPromocion(promo.horaInicio, promo.horaFin),
      ...(promo.codigoCupon ? { codigoCupon: promo.codigoCupon } : {}),
      promocion: promo,
    });
  }

  return resultado;
}

function promoAplicaAItem(
  promo: Promocion,
  itemId: string,
  categoriaNombre: string,
  categoriasLookup: Map<string, string>
): boolean {
  if (promo.tipo === 'cupon_descuento') return false;

  const tieneFiltroProd = Boolean(promo.productoIds && promo.productoIds.length > 0);
  const tieneFiltroCat = Boolean(promo.categoriaIds && promo.categoriaIds.length > 0);
  if (!tieneFiltroProd && !tieneFiltroCat) {
    return true;
  }

  if (tieneFiltroProd && promo.productoIds?.includes(itemId)) {
    return true;
  }

  if (tieneFiltroCat && promo.categoriaIds) {
    const catKey = normalizarClave(categoriaNombre);
    const catId = categoriasLookup.get(catKey);
    return promo.categoriaIds.some(
      (target) =>
        target === catId || normalizarClave(target) === catKey
    );
  }

  return false;
}

export function calcularPrecioPromocionalItemTv(
  precioBase: number,
  itemId: string,
  categoriaNombre: string,
  promocionesActivas: PromocionTvActiva[],
  categoriasLookup: Map<string, string>
): { precioFinal: number; tieneDescuentoPromo: boolean; etiquetaPromo?: string } {
  const precioSeguro = Math.max(0, Math.round(precioBase || 0));
  if (precioSeguro <= 0 || promocionesActivas.length === 0) {
    return { precioFinal: precioSeguro, tieneDescuentoPromo: false };
  }

  let mejorPrecio = precioSeguro;
  let etiquetaMejor: string | undefined;
  let etiqueta2x1: string | undefined;

  for (const active of promocionesActivas) {
    const promo = active.promocion;
    if (!promoAplicaAItem(promo, itemId, categoriaNombre, categoriasLookup)) {
      continue;
    }

    if (promo.tipo === 'dos_por_uno' || promo.tipoDescuento === 'dos_por_uno') {
      if (!etiqueta2x1) {
        etiqueta2x1 = active.nombre ? `2x1 · ${active.nombre}` : '2x1';
      }
      continue;
    }

    let descuento = 0;
    if (promo.tipoDescuento === 'porcentaje') {
      const pct = Math.min(100, Math.max(0, promo.valorDescuento));
      descuento = Math.round((precioSeguro * pct) / 100);
    } else {
      descuento = Math.round(Math.max(0, promo.valorDescuento));
    }

    if (
      typeof promo.topeDescuentoMaximoCOP === 'number' &&
      promo.topeDescuentoMaximoCOP > 0
    ) {
      descuento = Math.min(descuento, promo.topeDescuentoMaximoCOP);
    }

    const precioCandidato = Math.max(0, precioSeguro - descuento);
    if (precioCandidato < mejorPrecio) {
      mejorPrecio = precioCandidato;
      etiquetaMejor = active.etiquetaBeneficio;
    }
  }

  if (mejorPrecio < precioSeguro && etiquetaMejor) {
    return {
      precioFinal: mejorPrecio,
      tieneDescuentoPromo: true,
      etiquetaPromo: etiquetaMejor,
    };
  }

  if (etiqueta2x1) {
    return {
      precioFinal: precioSeguro,
      tieneDescuentoPromo: false,
      etiquetaPromo: etiqueta2x1,
    };
  }

  return { precioFinal: precioSeguro, tieneDescuentoPromo: false };
}

export function obtenerCapacidadPorDiapositivaTv(
  orientacion: OrientacionTableroTv,
  densidad: DensidadTableroTv
): number {
  if (orientacion === 'vertical_9_16') {
    if (densidad === 'compacto') return 6;
    if (densidad === 'grande') return 3;
    return 4;
  }
  if (densidad === 'compacto') return 8;
  if (densidad === 'grande') return 4;
  return 6;
}

function dividirEnPaginas<T>(items: T[], tamanoPagina: number): T[][] {
  if (items.length === 0) return [];
  const cap = Math.max(1, tamanoPagina);
  const paginas: T[][] = [];
  for (let i = 0; i < items.length; i += cap) {
    paginas.push(items.slice(i, i + cap));
  }
  return paginas;
}

function ordenarItemsMenuTv(a: ItemMenuTv, b: ItemMenuTv): number {
  // Disponibles antes que agotados 86
  if (a.evaluacion86.agotado86 !== b.evaluacion86.agotado86) {
    return a.evaluacion86.agotado86 ? 1 : -1;
  }
  // Especiales vigentes y destacados primero
  if (a.evaluacion86.especial.esEspecialVigente !== b.evaluacion86.especial.esEspecialVigente) {
    return a.evaluacion86.especial.esEspecialVigente ? -1 : 1;
  }
  if (a.destacado !== b.destacado) {
    return a.destacado ? -1 : 1;
  }
  return a.nombre.localeCompare(b.nombre, 'es');
}

export interface ConstruirDiapositivasParams {
  productos: Producto[];
  combos: Combo[];
  categorias: CategoriaProducto[];
  promociones: Promocion[];
  config: ConfiguracionTableroTv;
  ahora?: Date;
}

export function construirDiapositivasMenuTv({
  productos,
  combos,
  categorias,
  promociones,
  config,
  ahora = new Date(),
}: ConstruirDiapositivasParams): {
  diapositivas: DiapositivaMenuTv[];
  promocionesActivas: PromocionTvActiva[];
  resumen: ResumenTableroTv;
} {
  const promocionesActivas = config.mostrarHappyHour
    ? filtrarPromocionesActivasTv(promociones, ahora)
    : [];

  const categoriasActivas = [...categorias]
    .filter((c) => c.activo !== false)
    .sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99) || a.nombre.localeCompare(b.nombre, 'es'));

  const categoriaIdPorClave = new Map<string, string>();
  const categoriaMetaPorClave = new Map<string, CategoriaProducto>();
  for (const cat of categoriasActivas) {
    const key = normalizarClave(cat.nombre);
    if (!key) continue;
    categoriaIdPorClave.set(key, cat.id);
    categoriaMetaPorClave.set(key, cat);
  }

  const perfilDieteticoLookup = construirLookupPerfilDietetico(productos, combos);
  let totalOcultosPor86 = 0;
  let totalAgotados86Visibles = 0;

  const productosVisibles: ItemMenuTv[] = [];
  for (const producto of productos) {
    const evaluacion86 = evaluarDisponibilidadItem86(producto, ahora);
    if (!evaluacion86.disponibleBase || evaluacion86.estado === 'fuera_horario_especial') {
      continue;
    }
    if (evaluacion86.agotado86) {
      if (config.modoControl86 === 'ocultar') {
        totalOcultosPor86 += 1;
        continue;
      }
      totalAgotados86Visibles += 1;
    }

    const catNombre = producto.categoria?.trim() || 'Especialidades';
    const catMeta = categoriaMetaPorClave.get(normalizarClave(catNombre));
    const promoPrecio = calcularPrecioPromocionalItemTv(
      producto.precio,
      producto.id,
      catNombre,
      promocionesActivas,
      categoriaIdPorClave
    );
    const perfil =
      perfilDieteticoLookup.get(producto.id) ?? construirPerfilDietetico(producto);

    productosVisibles.push({
      id: producto.id,
      tipo: 'producto',
      nombre: producto.nombre,
      descripcion: producto.descripcion || '',
      categoria: catNombre,
      precioOriginal: producto.precio,
      precioFinal: promoPrecio.precioFinal,
      tieneDescuentoPromo: promoPrecio.tieneDescuentoPromo,
      ...(promoPrecio.etiquetaPromo ? { etiquetaPromo: promoPrecio.etiquetaPromo } : {}),
      imagenUrl: getGourmetImage(producto.nombre, producto.imagenUrl) || catMeta?.imagenUrl,
      destacado: Boolean(producto.destacado),
      alergenos: perfil.alergenos,
      etiquetasDieteticas: perfil.etiquetas,
      evaluacion86,
    });
  }

  const combosVisibles: ItemMenuTv[] = [];
  if (config.mostrarCombos) {
    for (const combo of combos) {
      const evaluacion86 = evaluarDisponibilidadItem86(combo, ahora);
      if (!evaluacion86.disponibleBase || evaluacion86.estado === 'fuera_horario_especial') {
        continue;
      }
      if (evaluacion86.agotado86) {
        if (config.modoControl86 === 'ocultar') {
          totalOcultosPor86 += 1;
          continue;
        }
        totalAgotados86Visibles += 1;
      }

      const catNombre = combo.categoria?.trim() || 'Combos';
      const promoPrecio = calcularPrecioPromocionalItemTv(
        combo.precioEspecial,
        combo.id,
        catNombre,
        promocionesActivas,
        categoriaIdPorClave
      );
      const perfil =
        perfilDieteticoLookup.get(combo.id) ?? construirPerfilDietetico(combo);

      combosVisibles.push({
        id: combo.id,
        tipo: 'combo',
        nombre: combo.nombre,
        descripcion: combo.descripcion || '',
        categoria: catNombre,
        precioOriginal: combo.precioEspecial,
        precioFinal: promoPrecio.precioFinal,
        tieneDescuentoPromo: promoPrecio.tieneDescuentoPromo,
        ...(promoPrecio.etiquetaPromo ? { etiquetaPromo: promoPrecio.etiquetaPromo } : {}),
        imagenUrl: getGourmetImage(combo.nombre, combo.imagenUrl),
        destacado: Boolean(combo.destacado),
        alergenos: perfil.alergenos,
        etiquetasDieteticas: perfil.etiquetas,
        evaluacion86,
      });
    }
  }

  const capacidad = obtenerCapacidadPorDiapositivaTv(config.orientacion, config.densidad);
  const diapositivas: DiapositivaMenuTv[] = [];

  // 1. Diapositiva destacada de Especiales del Día
  const todosVisibles = [...productosVisibles, ...combosVisibles];
  const especialesVigentes = todosVisibles
    .filter((item) => item.evaluacion86.especial.esEspecialVigente)
    .sort(ordenarItemsMenuTv);

  if (config.mostrarEspecialesDelDia && especialesVigentes.length > 0) {
    const paginasEsp = dividirEnPaginas(especialesVigentes, capacidad);
    paginasEsp.forEach((itemsPagina, idx) => {
      diapositivas.push({
        id: `especiales-${idx + 1}`,
        tipo: 'especiales',
        titulo: 'Especiales de Hoy',
        subtitulo: 'Sugerencias del chef disponibles por tiempo limitado',
        icono: '⭐',
        pagina: idx + 1,
        totalPaginasGrupo: paginasEsp.length,
        items: itemsPagina,
      });
    });
  }

  // 2. Diapositivas por categoría
  const filtroCategoriasSet = new Set(config.categoriasIncluidas.map(normalizarClave).filter(Boolean));
  const gruposPorClave = new Map<string, { nombreDisplay: string; icono?: string; items: ItemMenuTv[] }>();

  for (const cat of categoriasActivas) {
    const key = normalizarClave(cat.nombre);
    if (!key) continue;
    if (filtroCategoriasSet.size > 0 && !filtroCategoriasSet.has(key)) continue;
    gruposPorClave.set(key, {
      nombreDisplay: cat.nombre,
      icono: cat.icono,
      items: [],
    });
  }

  for (const item of productosVisibles) {
    const key = normalizarClave(item.categoria);
    if (filtroCategoriasSet.size > 0 && !filtroCategoriasSet.has(key)) continue;
    let grupo = gruposPorClave.get(key);
    if (!grupo) {
      grupo = { nombreDisplay: item.categoria, items: [] };
      gruposPorClave.set(key, grupo);
    }
    grupo.items.push(item);
  }

  const categoriasVisibles: string[] = [];
  for (const [key, grupo] of gruposPorClave.entries()) {
    if (grupo.items.length === 0) continue;
    categoriasVisibles.push(grupo.nombreDisplay);
    const ordenados = [...grupo.items].sort(ordenarItemsMenuTv);
    const paginasCat = dividirEnPaginas(ordenados, capacidad);
    paginasCat.forEach((itemsPagina, idx) => {
      diapositivas.push({
        id: `cat-${key}-${idx + 1}`,
        tipo: 'categoria',
        titulo: grupo.nombreDisplay,
        icono: grupo.icono,
        pagina: idx + 1,
        totalPaginasGrupo: paginasCat.length,
        items: itemsPagina,
      });
    });
  }

  // 3. Diapositivas de Combos
  if (config.mostrarCombos && combosVisibles.length > 0) {
    const combosOrdenados = [...combosVisibles].sort(ordenarItemsMenuTv);
    const paginasCombos = dividirEnPaginas(combosOrdenados, capacidad);
    paginasCombos.forEach((itemsPagina, idx) => {
      diapositivas.push({
        id: `combos-${idx + 1}`,
        tipo: 'combos',
        titulo: 'Combos y Promociones',
        subtitulo: 'Arma tu combo ideal y ahorra en grupo',
        icono: '🔥',
        pagina: idx + 1,
        totalPaginasGrupo: paginasCombos.length,
        items: itemsPagina,
      });
    });
  }

  return {
    diapositivas,
    promocionesActivas,
    resumen: {
      totalItemsVisibles: productosVisibles.length + combosVisibles.length,
      totalEspecialesVigentes: especialesVigentes.length,
      totalCombosVisibles: combosVisibles.length,
      totalPromosActivas: promocionesActivas.length,
      totalAgotados86Visibles,
      totalOcultosPor86,
      totalDiapositivas: diapositivas.length,
      categoriasVisibles,
    },
  };
}

export function generarMensajeWhatsAppEnlaceTv(
  nombreNegocio: string,
  urlTv: string,
  orientacion: OrientacionTableroTv
): string {
  const formato = orientacion === 'vertical_9_16' ? 'Vertical 9:16' : 'Horizontal 16:9';
  return [
    `📺 *TABLERO DIGITAL DE MENÚ TV — ${nombreNegocio.toUpperCase()}*`,
    `🖥️ Formato configurado: ${formato}`,
    '✅ Sincronizado en tiempo real con Control 86, Especiales del Día y Happy Hour.',
    '',
    `🔗 Abre este enlace en el Smart TV o pantalla del mostrador:\n${urlTv}`,
  ].join('\n');
}
