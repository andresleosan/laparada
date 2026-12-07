import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/services/firebase';
import { requireTenantId } from '@/security/tenantScope';
import { registrarGastoDetallado } from '@/services/gastosService';
import { registrarEventoAuditoriaSilencioso } from '@/services/auditoriaService';
import { crearAlertaSilenciosa } from '@/services/notificacionesService';
import type {
  ActualizarCarnetManipulacionInput,
  ActualizarDocumentoCumplimientoInput,
  ActualizarFumigacionInput,
  AlertaCumplimientoOperativa,
  CarnetManipulacionPersonal,
  CertificadoFumigacion,
  CrearCarnetManipulacionInput,
  CrearDocumentoCumplimientoInput,
  DocumentoCumplimientoLegal,
  RegistrarFumigacionInput,
  RenovarCarnetManipulacionInput,
  RenovarDocumentoCumplimientoInput,
} from '@/types/cumplimiento';
import { formatCOP } from '@/utils/formatCOP';
import {
  esFechaIsoValida,
  obtenerFechaIsoColombia,
  sumarDiasAFechaIso,
} from '@/utils/lotesInventarioUtils';
import {
  DOCUMENTOS_CUMPLIMIENTO_PLANTILLA_DEFAULT,
  generarCodigoCumplimiento,
  NIVEL_HALLAZGO_PLAGAS_META,
  sanitizarCostoCumplimiento,
  sanitizarFrecuenciaCumplimiento,
  sanitizarUrlSoporte,
  sugerirProximaFechaFumigacion,
} from '@/utils/cumplimientoUtils';

export const COLECCION_DOCUMENTOS_CUMPLIMIENTO = 'documentos_cumplimiento';
export const COLECCION_CERTIFICADOS_FUMIGACION = 'certificados_fumigacion';
export const COLECCION_CARNETS_MANIPULACION = 'carnets_manipulacion';

function assertFechaIsoOpcional(
  valor: string | undefined,
  campo: string
): string | undefined {
  const limpio = valor?.trim();
  if (!limpio) return undefined;
  if (!esFechaIsoValida(limpio)) {
    throw new Error(`La fecha "${campo}" debe tener formato válido YYYY-MM-DD`);
  }
  return limpio;
}

function assertFechaIsoRequerida(valor: string | undefined, campo: string): string {
  const limpio = (valor || '').trim();
  if (!esFechaIsoValida(limpio)) {
    throw new Error(`La fecha "${campo}" es obligatoria en formato YYYY-MM-DD`);
  }
  return limpio;
}

function assertEnlaceSoporte(valor?: string): string | undefined {
  const raw = (valor || '').trim();
  if (!raw) return undefined;
  const limpio = sanitizarUrlSoporte(raw);
  if (!limpio) {
    throw new Error('El enlace de soporte debe iniciar con https:// o http://');
  }
  return limpio;
}

async function assertDocumentoTenant(
  documentoId: string,
  negocioId: string
): Promise<DocumentoCumplimientoLegal> {
  const tenantId = requireTenantId(negocioId);
  if (!documentoId.trim()) {
    throw new Error('Identificador de documento legal requerido');
  }
  const snap = await getDoc(doc(db, COLECCION_DOCUMENTOS_CUMPLIMIENTO, documentoId));
  if (!snap.exists()) {
    throw new Error('El permiso o documento legal no existe');
  }
  const data = snap.data() as Omit<DocumentoCumplimientoLegal, 'id'>;
  if (data.negocioId !== tenantId) {
    throw new Error('Acceso denegado: el documento pertenece a otro negocio');
  }
  return {
    ...data,
    id: snap.id,
  };
}

async function assertFumigacionTenant(
  certificadoId: string,
  negocioId: string
): Promise<CertificadoFumigacion> {
  const tenantId = requireTenantId(negocioId);
  if (!certificadoId.trim()) {
    throw new Error('Identificador de certificado de fumigación requerido');
  }
  const snap = await getDoc(doc(db, COLECCION_CERTIFICADOS_FUMIGACION, certificadoId));
  if (!snap.exists()) {
    throw new Error('El certificado de fumigación no existe');
  }
  const data = snap.data() as Omit<CertificadoFumigacion, 'id'>;
  if (data.negocioId !== tenantId) {
    throw new Error('Acceso denegado: el certificado pertenece a otro negocio');
  }
  return {
    ...data,
    id: snap.id,
  };
}

async function assertCarnetTenant(
  carnetId: string,
  negocioId: string
): Promise<CarnetManipulacionPersonal> {
  const tenantId = requireTenantId(negocioId);
  if (!carnetId.trim()) {
    throw new Error('Identificador de carnet requerido');
  }
  const snap = await getDoc(doc(db, COLECCION_CARNETS_MANIPULACION, carnetId));
  if (!snap.exists()) {
    throw new Error('El carnet de manipulación no existe');
  }
  const data = snap.data() as Omit<CarnetManipulacionPersonal, 'id'>;
  if (data.negocioId !== tenantId) {
    throw new Error('Acceso denegado: el carnet pertenece a otro negocio');
  }
  return {
    ...data,
    id: snap.id,
  };
}

// ==========================================
// 1. PERMISOS Y DOCUMENTOS DE FUNCIONAMIENTO
// ==========================================

export async function getDocumentosCumplimiento(
  negocioId: string,
  maxLimite = 200
): Promise<DocumentoCumplimientoLegal[]> {
  const tenantId = requireTenantId(negocioId);
  if (!db) return [];

  const q = query(
    collection(db, COLECCION_DOCUMENTOS_CUMPLIMIENTO),
    where('negocioId', '==', tenantId),
    orderBy('nombre', 'asc'),
    limit(maxLimite)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map(
    (docSnap) =>
      ({
        ...docSnap.data(),
        id: docSnap.id,
      }) as DocumentoCumplimientoLegal
  );
}

export function onDocumentosCumplimientoChange(
  negocioId: string,
  callback: (docs: DocumentoCumplimientoLegal[]) => void,
  onError?: (error: Error) => void,
  maxLimite = 200
): () => void {
  const tenantId = requireTenantId(negocioId);
  if (!db) {
    callback([]);
    return () => {};
  }

  const q = query(
    collection(db, COLECCION_DOCUMENTOS_CUMPLIMIENTO),
    where('negocioId', '==', tenantId),
    orderBy('nombre', 'asc'),
    limit(maxLimite)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const lista = snapshot.docs.map(
        (docSnap) =>
          ({
            ...docSnap.data(),
            id: docSnap.id,
          }) as DocumentoCumplimientoLegal
      );
      callback(lista);
    },
    (error) => {
      console.error('Error escuchando documentos_cumplimiento:', error);
      if (onError) onError(error);
    }
  );
}

export async function crearDocumentoCumplimiento(
  input: CrearDocumentoCumplimientoInput,
  existentesCount = 0
): Promise<DocumentoCumplimientoLegal> {
  const tenantId = requireTenantId(input.negocioId);
  const nombre = (input.nombre || '').trim();
  const entidadEmisora = (input.entidadEmisora || '').trim();
  if (nombre.length < 2) {
    throw new Error('El nombre del documento debe tener al menos 2 caracteres');
  }
  if (entidadEmisora.length < 2) {
    throw new Error('La entidad emisora debe tener al menos 2 caracteres');
  }

  const codigoDocumento = (
    input.codigoDocumento?.trim() || generarCodigoCumplimiento('CUM', existentesCount)
  ).slice(0, 40);

  const esPermanente = Boolean(input.esPermanente);
  const fechaEmisionIso = assertFechaIsoOpcional(
    input.fechaEmisionIso,
    'Fecha de emisión'
  );
  const fechaVencimientoIso = esPermanente
    ? undefined
    : assertFechaIsoOpcional(input.fechaVencimientoIso, 'Fecha de vencimiento');
  const enlaceSoporte = assertEnlaceSoporte(input.enlaceSoporte);

  const ahora = Timestamp.now();
  const payload: Omit<DocumentoCumplimientoLegal, 'id'> = {
    negocioId: tenantId,
    codigoDocumento,
    nombre: nombre.slice(0, 180),
    categoria: input.categoria,
    entidadEmisora: entidadEmisora.slice(0, 160),
    esPermanente,
    obligatorioInspeccion: input.obligatorioInspeccion ?? true,
    estadoTramite: input.estadoTramite || 'vigente',
    activo: true,
    creadoEn: ahora,
    actualizadoEn: ahora,
    ...(input.numeroRadicado?.trim()
      ? { numeroRadicado: input.numeroRadicado.trim().slice(0, 120) }
      : {}),
    ...(fechaEmisionIso ? { fechaEmisionIso } : {}),
    ...(fechaVencimientoIso ? { fechaVencimientoIso } : {}),
    ...(input.periodicidadDias !== undefined && input.periodicidadDias > 0
      ? {
          periodicidadDias: sanitizarFrecuenciaCumplimiento(
            input.periodicidadDias,
            365,
            3650
          ),
        }
      : {}),
    ...(input.responsableNombre?.trim()
      ? { responsableNombre: input.responsableNombre.trim().slice(0, 120) }
      : {}),
    ...(input.costoRenovacionCOP !== undefined
      ? {
          costoRenovacionCOP: sanitizarCostoCumplimiento(input.costoRenovacionCOP),
        }
      : {}),
    ...(enlaceSoporte ? { enlaceSoporte } : {}),
    ...(input.ubicacionFisica?.trim()
      ? { ubicacionFisica: input.ubicacionFisica.trim().slice(0, 200) }
      : {}),
    ...(input.notas?.trim() ? { notas: input.notas.trim().slice(0, 1500) } : {}),
    ...(input.creadoPor?.trim()
      ? { creadoPor: input.creadoPor.trim().slice(0, 120) }
      : {}),
  };

  const docRef = await addDoc(
    collection(db, COLECCION_DOCUMENTOS_CUMPLIMIENTO),
    payload
  );
  return {
    ...payload,
    id: docRef.id,
  };
}

export async function actualizarDocumentoCumplimiento(
  negocioId: string,
  documentoId: string,
  updates: ActualizarDocumentoCumplimientoInput
): Promise<void> {
  const actual = await assertDocumentoTenant(documentoId, negocioId);
  const patch: Record<string, unknown> = {
    actualizadoEn: Timestamp.now(),
  };

  if (updates.codigoDocumento !== undefined) {
    const cod = updates.codigoDocumento.trim();
    if (!cod) throw new Error('El código del documento no puede quedar vacío');
    patch.codigoDocumento = cod.slice(0, 40);
  }
  if (updates.nombre !== undefined) {
    const nombre = updates.nombre.trim();
    if (nombre.length < 2) {
      throw new Error('El nombre del documento debe tener al menos 2 caracteres');
    }
    patch.nombre = nombre.slice(0, 180);
  }
  if (updates.categoria !== undefined) patch.categoria = updates.categoria;
  if (updates.entidadEmisora !== undefined) {
    const entidad = updates.entidadEmisora.trim();
    if (entidad.length < 2) {
      throw new Error('La entidad emisora debe tener al menos 2 caracteres');
    }
    patch.entidadEmisora = entidad.slice(0, 160);
  }
  if (updates.numeroRadicado !== undefined) {
    patch.numeroRadicado = updates.numeroRadicado.trim().slice(0, 120);
  }
  if (updates.esPermanente !== undefined) {
    patch.esPermanente = Boolean(updates.esPermanente);
  }
  if (updates.fechaEmisionIso !== undefined) {
    const f = assertFechaIsoOpcional(updates.fechaEmisionIso, 'Fecha de emisión');
    if (f) patch.fechaEmisionIso = f;
  }
  if (updates.fechaVencimientoIso !== undefined) {
    const f = assertFechaIsoOpcional(
      updates.fechaVencimientoIso,
      'Fecha de vencimiento'
    );
    if (f) patch.fechaVencimientoIso = f;
  }
  if (updates.periodicidadDias !== undefined && updates.periodicidadDias > 0) {
    patch.periodicidadDias = sanitizarFrecuenciaCumplimiento(
      updates.periodicidadDias,
      actual.periodicidadDias || 365,
      3650
    );
  }
  if (updates.obligatorioInspeccion !== undefined) {
    patch.obligatorioInspeccion = Boolean(updates.obligatorioInspeccion);
  }
  if (updates.estadoTramite !== undefined) {
    patch.estadoTramite = updates.estadoTramite;
  }
  if (updates.responsableNombre !== undefined) {
    patch.responsableNombre = updates.responsableNombre.trim().slice(0, 120);
  }
  if (updates.costoRenovacionCOP !== undefined) {
    patch.costoRenovacionCOP = sanitizarCostoCumplimiento(
      updates.costoRenovacionCOP
    );
  }
  if (updates.enlaceSoporte !== undefined) {
    const raw = updates.enlaceSoporte.trim();
    patch.enlaceSoporte = raw ? assertEnlaceSoporte(raw) : '';
  }
  if (updates.ubicacionFisica !== undefined) {
    patch.ubicacionFisica = updates.ubicacionFisica.trim().slice(0, 200);
  }
  if (updates.notas !== undefined) {
    patch.notas = updates.notas.trim().slice(0, 1500);
  }
  if (updates.activo !== undefined) {
    patch.activo = Boolean(updates.activo);
  }

  await updateDoc(doc(db, COLECCION_DOCUMENTOS_CUMPLIMIENTO, documentoId), patch);
}

export async function renovarDocumentoCumplimiento(
  negocioId: string,
  documentoId: string,
  input: RenovarDocumentoCumplimientoInput
): Promise<{ gastoId?: string }> {
  const actual = await assertDocumentoTenant(documentoId, negocioId);
  const tenantId = actual.negocioId;
  const fechaEmisionIso = assertFechaIsoRequerida(
    input.fechaEmisionIso,
    'Fecha de emisión / renovación'
  );
  const esPermanente = input.esPermanente ?? actual.esPermanente;
  const fechaVencimientoIso = esPermanente
    ? undefined
    : assertFechaIsoRequerida(
        input.fechaVencimientoIso ||
          sumarDiasAFechaIso(
            fechaEmisionIso,
            actual.periodicidadDias || 365
          ),
        'Nueva fecha de vencimiento'
      );

  const responsableNombre = (input.responsableNombre || '').trim();
  if (responsableNombre.length < 2) {
    throw new Error('El nombre del responsable es obligatorio');
  }

  const costoRenovacionCOP =
    input.costoRenovacionCOP !== undefined
      ? sanitizarCostoCumplimiento(input.costoRenovacionCOP)
      : actual.costoRenovacionCOP;

  const enlaceSoporte =
    input.enlaceSoporte !== undefined
      ? input.enlaceSoporte.trim()
        ? assertEnlaceSoporte(input.enlaceSoporte)
        : ''
      : undefined;

  let gastoId: string | undefined;
  if (input.conciliarEnGastos && costoRenovacionCOP && costoRenovacionCOP > 0) {
    const gasto = await registrarGastoDetallado({
      negocioId: tenantId,
      concepto: `Renovación permiso: ${actual.nombre} (${actual.codigoDocumento})`,
      monto: costoRenovacionCOP,
      categoria: 'otros',
      origenFondo: input.origenFondoGasto || 'caja_turno',
      metodoPago: input.metodoPagoGasto || 'efectivo',
      proveedorNombre: actual.entidadEmisora,
      numeroComprobante: input.numeroRadicado?.trim() || actual.numeroRadicado,
      responsableNombre,
      deducible: true,
      notas: input.notas?.trim() || `Vigencia renovada desde ${fechaEmisionIso}`,
    });
    gastoId = gasto.id;
  }

  const patch: Record<string, unknown> = {
    fechaEmisionIso,
    esPermanente,
    estadoTramite: 'vigente',
    responsableNombre: responsableNombre.slice(0, 120),
    actualizadoEn: Timestamp.now(),
    ...(fechaVencimientoIso ? { fechaVencimientoIso } : {}),
    ...(input.numeroRadicado?.trim()
      ? { numeroRadicado: input.numeroRadicado.trim().slice(0, 120) }
      : {}),
    ...(costoRenovacionCOP !== undefined ? { costoRenovacionCOP } : {}),
    ...(enlaceSoporte !== undefined ? { enlaceSoporte } : {}),
    ...(input.notas?.trim() ? { notas: input.notas.trim().slice(0, 1500) } : {}),
  };

  await updateDoc(doc(db, COLECCION_DOCUMENTOS_CUMPLIMIENTO, documentoId), patch);

  registrarEventoAuditoriaSilencioso({
    negocioId: tenantId,
    categoria: gastoId ? 'movimiento_caja' : 'acceso_personal',
    severidad: 'informativa',
    titulo: `Permiso Legal Renovado: ${actual.nombre}`,
    descripcion: `Nueva emisión ${fechaEmisionIso}${
      fechaVencimientoIso ? ` · vence ${fechaVencimientoIso}` : ' · Permanente'
    }${
      costoRenovacionCOP ? ` · Costo ${formatCOP(costoRenovacionCOP)}` : ''
    }${gastoId ? ' (Conciliado en /gastos)' : ''}.`,
    montoImpacto: costoRenovacionCOP || 0,
    responsableNombre,
    entidadTipo: 'seguridad',
    referenciaId: documentoId,
  });

  return { gastoId };
}

export async function eliminarDocumentoCumplimiento(
  negocioId: string,
  documentoId: string
): Promise<void> {
  await assertDocumentoTenant(documentoId, negocioId);
  await deleteDoc(doc(db, COLECCION_DOCUMENTOS_CUMPLIMIENTO, documentoId));
}

export async function inicializarPlantillaCumplimientoLegal(
  negocioId: string,
  creadoPor = 'Administrador'
): Promise<{ creadosCount: number }> {
  const tenantId = requireTenantId(negocioId);
  const existentes = await getDocumentosCumplimiento(tenantId);
  const nombresExistentes = new Set(
    existentes.map((d) => d.nombre.trim().toLowerCase())
  );

  let creadosCount = 0;
  let contadorCodigo = existentes.length;

  for (const item of DOCUMENTOS_CUMPLIMIENTO_PLANTILLA_DEFAULT) {
    if (nombresExistentes.has(item.nombre.trim().toLowerCase())) {
      continue;
    }
    await crearDocumentoCumplimiento(
      {
        ...item,
        negocioId: tenantId,
        codigoDocumento: generarCodigoCumplimiento('CUM', contadorCodigo),
        creadoPor,
      },
      contadorCodigo
    );
    contadorCodigo += 1;
    creadosCount += 1;
  }

  return { creadosCount };
}

// ==========================================
// 2. CONTROL DE PLAGAS Y FUMIGACIÓN
// ==========================================

export async function getCertificadosFumigacion(
  negocioId: string,
  maxLimite = 150
): Promise<CertificadoFumigacion[]> {
  const tenantId = requireTenantId(negocioId);
  if (!db) return [];

  const q = query(
    collection(db, COLECCION_CERTIFICADOS_FUMIGACION),
    where('negocioId', '==', tenantId),
    orderBy('fechaEjecucionIso', 'desc'),
    limit(maxLimite)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map(
    (docSnap) =>
      ({
        ...docSnap.data(),
        id: docSnap.id,
      }) as CertificadoFumigacion
  );
}

export function onCertificadosFumigacionChange(
  negocioId: string,
  callback: (certs: CertificadoFumigacion[]) => void,
  onError?: (error: Error) => void,
  maxLimite = 150
): () => void {
  const tenantId = requireTenantId(negocioId);
  if (!db) {
    callback([]);
    return () => {};
  }

  const q = query(
    collection(db, COLECCION_CERTIFICADOS_FUMIGACION),
    where('negocioId', '==', tenantId),
    orderBy('fechaEjecucionIso', 'desc'),
    limit(maxLimite)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const lista = snapshot.docs.map(
        (docSnap) =>
          ({
            ...docSnap.data(),
            id: docSnap.id,
          }) as CertificadoFumigacion
      );
      callback(lista);
    },
    (error) => {
      console.error('Error escuchando certificados_fumigacion:', error);
      if (onError) onError(error);
    }
  );
}

export async function registrarCertificadoFumigacion(
  input: RegistrarFumigacionInput,
  existentesCount = 0
): Promise<CertificadoFumigacion> {
  const tenantId = requireTenantId(input.negocioId);
  const empresaFumigadora = (input.empresaFumigadora || '').trim();
  const tecnicoAplicador = (input.tecnicoAplicador || '').trim();
  const responsableNombre = (input.responsableNombre || '').trim();

  if (empresaFumigadora.length < 2) {
    throw new Error('El nombre de la empresa fumigadora es obligatorio');
  }
  if (tecnicoAplicador.length < 2) {
    throw new Error('El nombre del técnico aplicador es obligatorio');
  }
  if (responsableNombre.length < 2) {
    throw new Error('El nombre del responsable del negocio es obligatorio');
  }

  const fechaEjecucionIso = assertFechaIsoRequerida(
    input.fechaEjecucionIso,
    'Fecha de ejecución'
  );
  const frecuenciaDias = sanitizarFrecuenciaCumplimiento(
    input.frecuenciaDias,
    90,
    365
  );
  const proximaFumigacionIso = assertFechaIsoRequerida(
    input.proximaFumigacionIso ||
      sugerirProximaFechaFumigacion(fechaEjecucionIso, frecuenciaDias),
    'Próxima fumigación'
  );

  const areasLimpias = Array.isArray(input.areasTratadas)
    ? input.areasTratadas
        .map((a) => String(a || '').trim())
        .filter(Boolean)
        .slice(0, 20)
    : [];
  if (areasLimpias.length === 0) {
    throw new Error('Selecciona al menos un área tratada en el certificado');
  }

  const costoCOP = sanitizarCostoCumplimiento(input.costoCOP);
  const codigoCertificado = (
    input.codigoCertificado?.trim() || generarCodigoCumplimiento('FUM', existentesCount)
  ).slice(0, 40);

  let conciliadoConGasto = false;
  let gastoId: string | undefined;
  const origenFondoGasto = input.origenFondoGasto || 'caja_turno';
  const metodoPagoGasto = input.metodoPagoGasto || 'efectivo';

  if (input.conciliarEnGastos && costoCOP > 0) {
    const gasto = await registrarGastoDetallado({
      negocioId: tenantId,
      concepto: `Control de Plagas / Fumigación (${empresaFumigadora})`,
      monto: costoCOP,
      categoria: 'aseo',
      origenFondo: origenFondoGasto,
      metodoPago: metodoPagoGasto,
      proveedorNombre: empresaFumigadora,
      numeroComprobante: input.numeroCertificado?.trim() || codigoCertificado,
      responsableNombre,
      deducible: true,
      notas: `Servicio ${input.tipoServicio} · Próxima visita: ${proximaFumigacionIso}`,
    });
    conciliadoConGasto = true;
    gastoId = gasto.id;
  }

  const ahora = Timestamp.now();
  const payload: Omit<CertificadoFumigacion, 'id'> = {
    negocioId: tenantId,
    codigoCertificado,
    empresaFumigadora: empresaFumigadora.slice(0, 160),
    tecnicoAplicador: tecnicoAplicador.slice(0, 120),
    tipoServicio: input.tipoServicio,
    fechaEjecucionIso,
    proximaFumigacionIso,
    frecuenciaDias,
    areasTratadas: areasLimpias,
    hallazgosPlagas: input.hallazgosPlagas,
    costoCOP,
    conciliadoConGasto,
    responsableNombre: responsableNombre.slice(0, 120),
    creadoEn: ahora,
    actualizadoEn: ahora,
    ...(input.nitEmpresa?.trim()
      ? { nitEmpresa: input.nitEmpresa.trim().slice(0, 60) }
      : {}),
    ...(input.conceptoSanitarioEmpresa?.trim()
      ? {
          conceptoSanitarioEmpresa: input.conceptoSanitarioEmpresa
            .trim()
            .slice(0, 120),
        }
      : {}),
    ...(input.telefonoEmpresa?.trim()
      ? { telefonoEmpresa: input.telefonoEmpresa.trim().slice(0, 40) }
      : {}),
    ...(input.productosQuimicos?.trim()
      ? { productosQuimicos: input.productosQuimicos.trim().slice(0, 400) }
      : {}),
    ...(input.numeroCertificado?.trim()
      ? { numeroCertificado: input.numeroCertificado.trim().slice(0, 120) }
      : {}),
    ...(input.recomendaciones?.trim()
      ? { recomendaciones: input.recomendaciones.trim().slice(0, 1500) }
      : {}),
    ...(gastoId ? { gastoId, origenFondoGasto, metodoPagoGasto } : {}),
    ...(input.notas?.trim() ? { notas: input.notas.trim().slice(0, 1500) } : {}),
  };

  const docRef = await addDoc(
    collection(db, COLECCION_CERTIFICADOS_FUMIGACION),
    payload
  );

  if (
    input.hallazgosPlagas === 'critico' ||
    input.hallazgosPlagas === 'moderado'
  ) {
    crearAlertaSilenciosa(tenantId, {
      modulo: 'sistema',
      tipo: 'cumplimiento_hallazgo_plagas',
      titulo: `Hallazgo de plagas en fumigación (${NIVEL_HALLAZGO_PLAGAS_META[input.hallazgosPlagas].label})`,
      mensaje: `${empresaFumigadora} reportó novedad el ${fechaEjecucionIso}. ${
        input.recomendaciones?.trim() || 'Revisar plan de choque sanitario.'
      }`,
      urgencia: input.hallazgosPlagas === 'critico' ? 'critica' : 'alta',
      enlace: '/cumplimiento',
      origen: 'automatico',
      creadaPor: responsableNombre,
    });
  }

  registrarEventoAuditoriaSilencioso({
    negocioId: tenantId,
    categoria: conciliadoConGasto ? 'movimiento_caja' : 'ajuste_inventario',
    severidad:
      input.hallazgosPlagas === 'critico'
        ? 'critica'
        : input.hallazgosPlagas === 'moderado'
        ? 'alta'
        : 'informativa',
    titulo: `Certificado Control de Plagas ${codigoCertificado}: ${empresaFumigadora}`,
    descripcion: `Ejecutada ${fechaEjecucionIso} · Próxima ${proximaFumigacionIso} · Costo ${formatCOP(
      costoCOP
    )}${conciliadoConGasto ? ' (Conciliado en /gastos)' : ''}.`,
    montoImpacto: costoCOP,
    responsableNombre,
    entidadTipo: 'seguridad',
    referenciaId: docRef.id,
  });

  return {
    ...payload,
    id: docRef.id,
  };
}

export async function actualizarCertificadoFumigacion(
  negocioId: string,
  certificadoId: string,
  updates: ActualizarFumigacionInput
): Promise<void> {
  await assertFumigacionTenant(certificadoId, negocioId);
  const patch: Record<string, unknown> = {
    actualizadoEn: Timestamp.now(),
  };

  if (updates.empresaFumigadora !== undefined) {
    const emp = updates.empresaFumigadora.trim();
    if (emp.length < 2) {
      throw new Error('El nombre de la empresa fumigadora es obligatorio');
    }
    patch.empresaFumigadora = emp.slice(0, 160);
  }
  if (updates.nitEmpresa !== undefined) {
    patch.nitEmpresa = updates.nitEmpresa.trim().slice(0, 60);
  }
  if (updates.conceptoSanitarioEmpresa !== undefined) {
    patch.conceptoSanitarioEmpresa = updates.conceptoSanitarioEmpresa
      .trim()
      .slice(0, 120);
  }
  if (updates.tecnicoAplicador !== undefined) {
    const tec = updates.tecnicoAplicador.trim();
    if (tec.length < 2) {
      throw new Error('El nombre del técnico aplicador es obligatorio');
    }
    patch.tecnicoAplicador = tec.slice(0, 120);
  }
  if (updates.telefonoEmpresa !== undefined) {
    patch.telefonoEmpresa = updates.telefonoEmpresa.trim().slice(0, 40);
  }
  if (updates.tipoServicio !== undefined) patch.tipoServicio = updates.tipoServicio;
  if (updates.fechaEjecucionIso !== undefined) {
    patch.fechaEjecucionIso = assertFechaIsoRequerida(
      updates.fechaEjecucionIso,
      'Fecha de ejecución'
    );
  }
  if (updates.proximaFumigacionIso !== undefined) {
    patch.proximaFumigacionIso = assertFechaIsoRequerida(
      updates.proximaFumigacionIso,
      'Próxima fumigación'
    );
  }
  if (updates.frecuenciaDias !== undefined) {
    patch.frecuenciaDias = sanitizarFrecuenciaCumplimiento(
      updates.frecuenciaDias,
      90,
      365
    );
  }
  if (updates.areasTratadas !== undefined) {
    const areas = updates.areasTratadas
      .map((a) => String(a || '').trim())
      .filter(Boolean)
      .slice(0, 20);
    if (areas.length === 0) {
      throw new Error('Selecciona al menos un área tratada');
    }
    patch.areasTratadas = areas;
  }
  if (updates.productosQuimicos !== undefined) {
    patch.productosQuimicos = updates.productosQuimicos.trim().slice(0, 400);
  }
  if (updates.numeroCertificado !== undefined) {
    patch.numeroCertificado = updates.numeroCertificado.trim().slice(0, 120);
  }
  if (updates.hallazgosPlagas !== undefined) {
    patch.hallazgosPlagas = updates.hallazgosPlagas;
  }
  if (updates.recomendaciones !== undefined) {
    patch.recomendaciones = updates.recomendaciones.trim().slice(0, 1500);
  }
  if (updates.costoCOP !== undefined) {
    patch.costoCOP = sanitizarCostoCumplimiento(updates.costoCOP);
  }
  if (updates.notas !== undefined) {
    patch.notas = updates.notas.trim().slice(0, 1500);
  }

  await updateDoc(doc(db, COLECCION_CERTIFICADOS_FUMIGACION, certificadoId), patch);
}

export async function eliminarCertificadoFumigacion(
  negocioId: string,
  certificadoId: string
): Promise<void> {
  await assertFumigacionTenant(certificadoId, negocioId);
  await deleteDoc(doc(db, COLECCION_CERTIFICADOS_FUMIGACION, certificadoId));
}

// ==========================================
// 3. CARNETS DE MANIPULACIÓN DE ALIMENTOS
// ==========================================

export async function getCarnetsManipulacion(
  negocioId: string,
  maxLimite = 200
): Promise<CarnetManipulacionPersonal[]> {
  const tenantId = requireTenantId(negocioId);
  if (!db) return [];

  const q = query(
    collection(db, COLECCION_CARNETS_MANIPULACION),
    where('negocioId', '==', tenantId),
    orderBy('empleadoNombre', 'asc'),
    limit(maxLimite)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map(
    (docSnap) =>
      ({
        ...docSnap.data(),
        id: docSnap.id,
      }) as CarnetManipulacionPersonal
  );
}

export function onCarnetsManipulacionChange(
  negocioId: string,
  callback: (carnets: CarnetManipulacionPersonal[]) => void,
  onError?: (error: Error) => void,
  maxLimite = 200
): () => void {
  const tenantId = requireTenantId(negocioId);
  if (!db) {
    callback([]);
    return () => {};
  }

  const q = query(
    collection(db, COLECCION_CARNETS_MANIPULACION),
    where('negocioId', '==', tenantId),
    orderBy('empleadoNombre', 'asc'),
    limit(maxLimite)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const lista = snapshot.docs.map(
        (docSnap) =>
          ({
            ...docSnap.data(),
            id: docSnap.id,
          }) as CarnetManipulacionPersonal
      );
      callback(lista);
    },
    (error) => {
      console.error('Error escuchando carnets_manipulacion:', error);
      if (onError) onError(error);
    }
  );
}

export async function crearCarnetManipulacion(
  input: CrearCarnetManipulacionInput
): Promise<CarnetManipulacionPersonal> {
  const tenantId = requireTenantId(input.negocioId);
  const empleadoNombre = (input.empleadoNombre || '').trim();
  const cargo = (input.cargo || '').trim();
  const entidadCapacitadora = (input.entidadCapacitadora || '').trim();

  if (empleadoNombre.length < 2) {
    throw new Error('El nombre del colaborador debe tener al menos 2 caracteres');
  }
  if (cargo.length < 2) {
    throw new Error('El cargo del colaborador es obligatorio');
  }
  if (entidadCapacitadora.length < 2) {
    throw new Error('La entidad capacitadora o certificadora es obligatoria');
  }

  const fechaVencimientoCarnetIso = assertFechaIsoRequerida(
    input.fechaVencimientoCarnetIso,
    'Fecha de vencimiento del carnet'
  );
  const fechaCursoIso = assertFechaIsoOpcional(
    input.fechaCursoIso,
    'Fecha del curso'
  );
  const fechaExamenMedicoIso = assertFechaIsoOpcional(
    input.fechaExamenMedicoIso,
    'Fecha de examen médico'
  );
  const fechaVencimientoExamenIso = assertFechaIsoOpcional(
    input.fechaVencimientoExamenIso,
    'Vencimiento de exámenes médicos'
  );

  const aptoManipulacion = input.aptoManipulacion ?? true;
  const examenesMedicosVigentes = input.examenesMedicosVigentes ?? true;
  const requiereCarnet = input.requiereCarnet ?? true;

  const ahora = Timestamp.now();
  const payload: Omit<CarnetManipulacionPersonal, 'id'> = {
    negocioId: tenantId,
    empleadoNombre: empleadoNombre.slice(0, 160),
    cargo: cargo.slice(0, 80),
    entidadCapacitadora: entidadCapacitadora.slice(0, 160),
    fechaVencimientoCarnetIso,
    examenesMedicosVigentes,
    aptoManipulacion,
    requiereCarnet,
    activo: true,
    creadoEn: ahora,
    actualizadoEn: ahora,
    ...(input.empleadoId?.trim()
      ? { empleadoId: input.empleadoId.trim().slice(0, 120) }
      : {}),
    ...(input.documentoIdentidad?.trim()
      ? { documentoIdentidad: input.documentoIdentidad.trim().slice(0, 60) }
      : {}),
    ...(input.telefono?.trim()
      ? { telefono: input.telefono.trim().slice(0, 40) }
      : {}),
    ...(input.numeroCarnet?.trim()
      ? { numeroCarnet: input.numeroCarnet.trim().slice(0, 60) }
      : {}),
    ...(fechaCursoIso ? { fechaCursoIso } : {}),
    ...(fechaExamenMedicoIso ? { fechaExamenMedicoIso } : {}),
    ...(fechaVencimientoExamenIso ? { fechaVencimientoExamenIso } : {}),
    ...(input.notas?.trim() ? { notas: input.notas.trim().slice(0, 1500) } : {}),
    ...(input.creadoPor?.trim()
      ? { creadoPor: input.creadoPor.trim().slice(0, 120) }
      : {}),
  };

  const docRef = await addDoc(
    collection(db, COLECCION_CARNETS_MANIPULACION),
    payload
  );

  if (
    !aptoManipulacion ||
    fechaVencimientoCarnetIso < obtenerFechaIsoColombia()
  ) {
    crearAlertaSilenciosa(tenantId, {
      modulo: 'sistema',
      tipo: 'cumplimiento_carnet_novedad',
      titulo: !aptoManipulacion
        ? `Colaborador NO APTO para manipulación: ${empleadoNombre}`
        : `Carnet de manipulación vencido: ${empleadoNombre}`,
      mensaje: `Cargo: ${cargo} · Vencimiento carnet: ${fechaVencimientoCarnetIso}.`,
      urgencia: 'critica',
      enlace: '/cumplimiento',
      origen: 'automatico',
      creadaPor: input.creadoPor || 'Administrador',
    });
  }

  return {
    ...payload,
    id: docRef.id,
  };
}

export async function actualizarCarnetManipulacion(
  negocioId: string,
  carnetId: string,
  updates: ActualizarCarnetManipulacionInput
): Promise<void> {
  await assertCarnetTenant(carnetId, negocioId);
  const patch: Record<string, unknown> = {
    actualizadoEn: Timestamp.now(),
  };

  if (updates.empleadoId !== undefined) {
    patch.empleadoId = updates.empleadoId.trim().slice(0, 120);
  }
  if (updates.empleadoNombre !== undefined) {
    const nombre = updates.empleadoNombre.trim();
    if (nombre.length < 2) {
      throw new Error('El nombre del colaborador debe tener al menos 2 caracteres');
    }
    patch.empleadoNombre = nombre.slice(0, 160);
  }
  if (updates.documentoIdentidad !== undefined) {
    patch.documentoIdentidad = updates.documentoIdentidad.trim().slice(0, 60);
  }
  if (updates.cargo !== undefined) {
    const cargo = updates.cargo.trim();
    if (cargo.length < 2) {
      throw new Error('El cargo del colaborador es obligatorio');
    }
    patch.cargo = cargo.slice(0, 80);
  }
  if (updates.telefono !== undefined) {
    patch.telefono = updates.telefono.trim().slice(0, 40);
  }
  if (updates.numeroCarnet !== undefined) {
    patch.numeroCarnet = updates.numeroCarnet.trim().slice(0, 60);
  }
  if (updates.entidadCapacitadora !== undefined) {
    const ent = updates.entidadCapacitadora.trim();
    if (ent.length < 2) {
      throw new Error('La entidad capacitadora es obligatoria');
    }
    patch.entidadCapacitadora = ent.slice(0, 160);
  }
  if (updates.fechaCursoIso !== undefined) {
    const f = assertFechaIsoOpcional(updates.fechaCursoIso, 'Fecha del curso');
    if (f) patch.fechaCursoIso = f;
  }
  if (updates.fechaVencimientoCarnetIso !== undefined) {
    patch.fechaVencimientoCarnetIso = assertFechaIsoRequerida(
      updates.fechaVencimientoCarnetIso,
      'Vencimiento del carnet'
    );
  }
  if (updates.examenesMedicosVigentes !== undefined) {
    patch.examenesMedicosVigentes = Boolean(updates.examenesMedicosVigentes);
  }
  if (updates.fechaExamenMedicoIso !== undefined) {
    const f = assertFechaIsoOpcional(
      updates.fechaExamenMedicoIso,
      'Fecha examen médico'
    );
    if (f) patch.fechaExamenMedicoIso = f;
  }
  if (updates.fechaVencimientoExamenIso !== undefined) {
    const f = assertFechaIsoOpcional(
      updates.fechaVencimientoExamenIso,
      'Vencimiento examen médico'
    );
    if (f) patch.fechaVencimientoExamenIso = f;
  }
  if (updates.aptoManipulacion !== undefined) {
    patch.aptoManipulacion = Boolean(updates.aptoManipulacion);
  }
  if (updates.requiereCarnet !== undefined) {
    patch.requiereCarnet = Boolean(updates.requiereCarnet);
  }
  if (updates.activo !== undefined) {
    patch.activo = Boolean(updates.activo);
  }
  if (updates.notas !== undefined) {
    patch.notas = updates.notas.trim().slice(0, 1500);
  }

  await updateDoc(doc(db, COLECCION_CARNETS_MANIPULACION, carnetId), patch);
}

export async function renovarCarnetManipulacion(
  negocioId: string,
  carnetId: string,
  input: RenovarCarnetManipulacionInput
): Promise<void> {
  const actual = await assertCarnetTenant(carnetId, negocioId);
  const fechaCursoIso = assertFechaIsoRequerida(
    input.fechaCursoIso,
    'Fecha del curso'
  );
  const fechaVencimientoCarnetIso = assertFechaIsoRequerida(
    input.fechaVencimientoCarnetIso,
    'Nuevo vencimiento del carnet'
  );
  const fechaExamenMedicoIso = assertFechaIsoOpcional(
    input.fechaExamenMedicoIso,
    'Fecha de examen médico'
  );
  const fechaVencimientoExamenIso = assertFechaIsoOpcional(
    input.fechaVencimientoExamenIso,
    'Vencimiento examen médico'
  );

  const patch: Record<string, unknown> = {
    fechaCursoIso,
    fechaVencimientoCarnetIso,
    examenesMedicosVigentes: input.examenesMedicosVigentes ?? true,
    aptoManipulacion: input.aptoManipulacion ?? true,
    actualizadoEn: Timestamp.now(),
    ...(input.numeroCarnet?.trim()
      ? { numeroCarnet: input.numeroCarnet.trim().slice(0, 60) }
      : {}),
    ...(input.entidadCapacitadora?.trim()
      ? { entidadCapacitadora: input.entidadCapacitadora.trim().slice(0, 160) }
      : {}),
    ...(fechaExamenMedicoIso ? { fechaExamenMedicoIso } : {}),
    ...(fechaVencimientoExamenIso ? { fechaVencimientoExamenIso } : {}),
    ...(input.notas?.trim() ? { notas: input.notas.trim().slice(0, 1500) } : {}),
  };

  await updateDoc(doc(db, COLECCION_CARNETS_MANIPULACION, carnetId), patch);

  registrarEventoAuditoriaSilencioso({
    negocioId: actual.negocioId,
    categoria: 'acceso_personal',
    severidad: 'informativa',
    titulo: `Carnet Manipulación Renovado: ${actual.empleadoNombre}`,
    descripcion: `Curso ${fechaCursoIso} · Vigente hasta ${fechaVencimientoCarnetIso}.`,
    montoImpacto: 0,
    responsableNombre: input.responsableNombre || 'Administrador',
    entidadTipo: 'personal',
    referenciaId: carnetId,
  });
}

export async function eliminarCarnetManipulacion(
  negocioId: string,
  carnetId: string
): Promise<void> {
  await assertCarnetTenant(carnetId, negocioId);
  await deleteDoc(doc(db, COLECCION_CARNETS_MANIPULACION, carnetId));
}

export async function despacharAlertasCumplimientoOperativas(
  negocioId: string,
  alertas: AlertaCumplimientoOperativa[],
  responsableNombre = 'Administrador'
): Promise<{ enviadasCount: number }> {
  const tenantId = requireTenantId(negocioId);
  const relevantes = alertas.filter(
    (a) => a.urgencia === 'critica' || a.urgencia === 'alta'
  );
  if (relevantes.length === 0) {
    return { enviadasCount: 0 };
  }

  const seleccion = relevantes.slice(0, 10);
  for (const alerta of seleccion) {
    crearAlertaSilenciosa(tenantId, {
      modulo: 'sistema',
      tipo: `cumplimiento_${alerta.origen}`,
      titulo: alerta.titulo,
      mensaje: alerta.mensaje,
      urgencia: alerta.urgencia,
      enlace: '/cumplimiento',
      origen: 'manual',
      creadaPor: responsableNombre,
    });
  }

  return { enviadasCount: seleccion.length };
}
