import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNegocio } from '@/context/NegocioContext';
import { db } from '@/services/firebase';
import type {
  ActualizarCarnetManipulacionInput,
  ActualizarDocumentoCumplimientoInput,
  ActualizarFumigacionInput,
  AlertaCumplimientoOperativa,
  CarnetManipulacionEvaluado,
  CarnetManipulacionPersonal,
  CertificadoFumigacion,
  CrearCarnetManipulacionInput,
  CrearDocumentoCumplimientoInput,
  DocumentoCumplimientoEvaluado,
  DocumentoCumplimientoLegal,
  EstadoSemaforoCumplimiento,
  FiltrosCumplimientoLegal,
  FumigacionEvaluada,
  RegistrarFumigacionInput,
  RenovarCarnetManipulacionInput,
  RenovarDocumentoCumplimientoInput,
  ResumenCumplimientoLegal,
} from '@/types/cumplimiento';
import type { EmpleadoPersonal } from '@/types/personal';
import {
  actualizarCarnetManipulacion,
  actualizarCertificadoFumigacion,
  actualizarDocumentoCumplimiento,
  crearCarnetManipulacion,
  crearDocumentoCumplimiento,
  despacharAlertasCumplimientoOperativas,
  eliminarCarnetManipulacion,
  eliminarCertificadoFumigacion,
  eliminarDocumentoCumplimiento,
  getCarnetsManipulacion,
  getCertificadosFumigacion,
  getDocumentosCumplimiento,
  inicializarPlantillaCumplimientoLegal,
  onCarnetsManipulacionChange,
  onCertificadosFumigacionChange,
  onDocumentosCumplimientoChange,
  registrarCertificadoFumigacion,
  renovarCarnetManipulacion,
  renovarDocumentoCumplimiento,
} from '@/services/cumplimientoService';
import {
  getEmpleadosPersonal,
  onEmpleadosPersonalChange,
} from '@/services/personalService';
import {
  calcularResumenCumplimientoLegal,
  construirAlertasCumplimientoOperativas,
  descargarCsvCarpetaCumplimiento,
  detectarEmpleadosSinCarnet,
  evaluarCarnetManipulacion,
  evaluarDocumentoCumplimiento,
  evaluarFumigacionCumplimiento,
  filtrarCarnetsManipulacion,
  filtrarDocumentosCumplimiento,
} from '@/utils/cumplimientoUtils';
import { createScopedRequestGuard } from '@/utils/scopedRequestGuard';

export interface UseCumplimientoLegalOptions {
  incluirPersonal?: boolean;
  initialFiltros?: Partial<FiltrosCumplimientoLegal>;
}

export interface UseCumplimientoLegalResult {
  documentos: DocumentoCumplimientoLegal[];
  fumigaciones: CertificadoFumigacion[];
  carnets: CarnetManipulacionPersonal[];
  empleados: EmpleadoPersonal[];
  documentosEvaluados: DocumentoCumplimientoEvaluado[];
  documentosFiltrados: DocumentoCumplimientoEvaluado[];
  fumigacionesEvaluadas: FumigacionEvaluada[];
  ultimaFumigacionEvaluada: FumigacionEvaluada | null;
  carnetsEvaluados: CarnetManipulacionEvaluado[];
  carnetsFiltrados: CarnetManipulacionEvaluado[];
  empleadosSinCarnet: EmpleadoPersonal[];
  resumen: ResumenCumplimientoLegal;
  alertasOperativas: AlertaCumplimientoOperativa[];
  loading: boolean;
  error: string | null;
  filtros: FiltrosCumplimientoLegal;
  setFiltros: React.Dispatch<React.SetStateAction<FiltrosCumplimientoLegal>>;
  resetFiltros: () => void;
  busquedaCarnets: string;
  setBusquedaCarnets: (value: string) => void;
  semaforoCarnets: EstadoSemaforoCumplimiento | 'todos';
  setSemaforoCarnets: (value: EstadoSemaforoCumplimiento | 'todos') => void;
  crearDocumento: (
    input: Omit<CrearDocumentoCumplimientoInput, 'negocioId'>
  ) => Promise<DocumentoCumplimientoLegal>;
  actualizarDocumento: (
    documentoId: string,
    updates: ActualizarDocumentoCumplimientoInput
  ) => Promise<void>;
  renovarDocumento: (
    documentoId: string,
    input: RenovarDocumentoCumplimientoInput
  ) => Promise<{ gastoId?: string }>;
  eliminarDocumento: (documentoId: string) => Promise<void>;
  inicializarPlantilla: (
    creadoPor?: string
  ) => Promise<{ creadosCount: number }>;
  registrarFumigacion: (
    input: Omit<RegistrarFumigacionInput, 'negocioId'>
  ) => Promise<CertificadoFumigacion>;
  actualizarFumigacion: (
    certificadoId: string,
    updates: ActualizarFumigacionInput
  ) => Promise<void>;
  eliminarFumigacion: (certificadoId: string) => Promise<void>;
  crearCarnet: (
    input: Omit<CrearCarnetManipulacionInput, 'negocioId'>
  ) => Promise<CarnetManipulacionPersonal>;
  actualizarCarnet: (
    carnetId: string,
    updates: ActualizarCarnetManipulacionInput
  ) => Promise<void>;
  renovarCarnet: (
    carnetId: string,
    input: RenovarCarnetManipulacionInput
  ) => Promise<void>;
  eliminarCarnet: (carnetId: string) => Promise<void>;
  enviarAlertasABandeja: (
    responsableNombre?: string
  ) => Promise<{ enviadasCount: number }>;
  exportarCarpetaCsv: (nombreOverride?: string) => void;
  refresh: () => Promise<void>;
}

const DEFAULT_FILTROS: FiltrosCumplimientoLegal = {
  busqueda: '',
  categoria: 'todas',
  semaforo: 'todos',
  soloObligatorios: false,
};

export function useCumplimientoLegal(
  options: UseCumplimientoLegalOptions = {}
): UseCumplimientoLegalResult {
  const incluirPersonal = options.incluirPersonal ?? true;

  let tenantId = 'laparada';
  let nombreNegocio = 'La Parada';
  try {
    const negocioCtx = useNegocio();
    tenantId = negocioCtx.negocioActual.id;
    nombreNegocio = negocioCtx.negocioActual.nombre;
  } catch {
    // Fallback seguro en renderizado aislado para pruebas
  }

  const [documentos, setDocumentos] = useState<DocumentoCumplimientoLegal[]>([]);
  const [fumigaciones, setFumigaciones] = useState<CertificadoFumigacion[]>([]);
  const [carnets, setCarnets] = useState<CarnetManipulacionPersonal[]>([]);
  const [empleados, setEmpleados] = useState<EmpleadoPersonal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stateScope, setStateScope] = useState(tenantId);

  const [filtros, setFiltros] = useState<FiltrosCumplimientoLegal>({
    ...DEFAULT_FILTROS,
    ...(options.initialFiltros || {}),
  });
  const [busquedaCarnets, setBusquedaCarnets] = useState('');
  const [semaforoCarnets, setSemaforoCarnets] = useState<
    EstadoSemaforoCumplimiento | 'todos'
  >('todos');

  const activeScopeRef = useRef(tenantId);
  const refreshGuardRef = useRef(createScopedRequestGuard());
  activeScopeRef.current = tenantId;

  useEffect(() => {
    setStateScope(tenantId);
    setDocumentos([]);
    setFumigaciones([]);
    setCarnets([]);
    setEmpleados([]);
    setLoading(true);
    setError(null);

    if (!db) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    let docsListo = false;
    let fumListo = false;
    let carnetsListo = false;
    let empListo = !incluirPersonal;
    const isActiveScope = () => !cancelled && activeScopeRef.current === tenantId;

    const marcarCargaSiCompleta = () => {
      if (docsListo && fumListo && carnetsListo && empListo) {
        setLoading(false);
        clearTimeout(timeoutId);
      }
    };

    const timeoutId = setTimeout(() => {
      if (isActiveScope()) {
        setLoading(false);
      }
    }, 3000);

    const unsubDocs = onDocumentosCumplimientoChange(
      tenantId,
      (lista) => {
        if (!isActiveScope()) return;
        setDocumentos(lista);
        setError(null);
        docsListo = true;
        marcarCargaSiCompleta();
      },
      (err) => {
        if (!isActiveScope()) return;
        setError(err.message || 'No pudimos cargar los permisos legales');
        docsListo = true;
        marcarCargaSiCompleta();
      }
    );

    const unsubFum = onCertificadosFumigacionChange(
      tenantId,
      (lista) => {
        if (!isActiveScope()) return;
        setFumigaciones(lista);
        fumListo = true;
        marcarCargaSiCompleta();
      },
      (err) => {
        if (!isActiveScope()) return;
        setError((prev) => prev || err.message || 'No pudimos cargar fumigaciones');
        fumListo = true;
        marcarCargaSiCompleta();
      }
    );

    const unsubCarnets = onCarnetsManipulacionChange(
      tenantId,
      (lista) => {
        if (!isActiveScope()) return;
        setCarnets(lista);
        carnetsListo = true;
        marcarCargaSiCompleta();
      },
      (err) => {
        if (!isActiveScope()) return;
        setError((prev) => prev || err.message || 'No pudimos cargar carnets');
        carnetsListo = true;
        marcarCargaSiCompleta();
      }
    );

    const unsubEmpleados = incluirPersonal
      ? onEmpleadosPersonalChange(tenantId, (lista) => {
          if (!isActiveScope()) return;
          setEmpleados(lista);
          empListo = true;
          marcarCargaSiCompleta();
        })
      : () => {};

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
      unsubDocs();
      unsubFum();
      unsubCarnets();
      unsubEmpleados();
    };
  }, [tenantId, incluirPersonal]);

  const refresh = useCallback(async () => {
    const req = refreshGuardRef.current.begin(tenantId);
    setLoading(true);
    setError(null);
    try {
      const [docsRes, fumRes, carnetsRes, empRes] = await Promise.all([
        getDocumentosCumplimiento(tenantId),
        getCertificadosFumigacion(tenantId),
        getCarnetsManipulacion(tenantId),
        incluirPersonal ? getEmpleadosPersonal(tenantId) : Promise.resolve([]),
      ]);
      if (!refreshGuardRef.current.isCurrent(req, activeScopeRef.current)) {
        return;
      }
      setStateScope(tenantId);
      setDocumentos(docsRes);
      setFumigaciones(fumRes);
      setCarnets(carnetsRes);
      setEmpleados(empRes);
    } catch (err) {
      if (!refreshGuardRef.current.isCurrent(req, activeScopeRef.current)) {
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'No pudimos actualizar la carpeta de cumplimiento legal'
      );
    } finally {
      if (refreshGuardRef.current.isCurrent(req, activeScopeRef.current)) {
        setLoading(false);
      }
    }
  }, [tenantId, incluirPersonal]);

  const docsScope = useMemo(
    () => (stateScope === tenantId ? documentos : []),
    [stateScope, tenantId, documentos]
  );
  const fumScope = useMemo(
    () => (stateScope === tenantId ? fumigaciones : []),
    [stateScope, tenantId, fumigaciones]
  );
  const carnetsScope = useMemo(
    () => (stateScope === tenantId ? carnets : []),
    [stateScope, tenantId, carnets]
  );
  const empleadosScope = useMemo(
    () => (stateScope === tenantId ? empleados : []),
    [stateScope, tenantId, empleados]
  );

  const documentosEvaluados = useMemo(
    () =>
      docsScope
        .filter((d) => d.activo !== false)
        .map((d) => evaluarDocumentoCumplimiento(d)),
    [docsScope]
  );

  const documentosFiltrados = useMemo(
    () => filtrarDocumentosCumplimiento(documentosEvaluados, filtros),
    [documentosEvaluados, filtros]
  );

  const fumigacionesEvaluadas = useMemo(
    () =>
      [...fumScope]
        .sort((a, b) => b.fechaEjecucionIso.localeCompare(a.fechaEjecucionIso))
        .map((c) => evaluarFumigacionCumplimiento(c)),
    [fumScope]
  );

  const ultimaFumigacionEvaluada = fumigacionesEvaluadas[0] ?? null;

  const carnetsEvaluados = useMemo(
    () =>
      carnetsScope
        .filter((c) => c.activo !== false)
        .map((c) => evaluarCarnetManipulacion(c)),
    [carnetsScope]
  );

  const carnetsFiltrados = useMemo(
    () =>
      filtrarCarnetsManipulacion(
        carnetsEvaluados,
        busquedaCarnets,
        semaforoCarnets
      ),
    [carnetsEvaluados, busquedaCarnets, semaforoCarnets]
  );

  const empleadosSinCarnet = useMemo(
    () =>
      incluirPersonal
        ? detectarEmpleadosSinCarnet(empleadosScope, carnetsScope)
        : [],
    [incluirPersonal, empleadosScope, carnetsScope]
  );

  const resumen = useMemo(
    () =>
      calcularResumenCumplimientoLegal({
        documentos: docsScope,
        fumigaciones: fumScope,
        carnets: carnetsScope,
        empleados: incluirPersonal ? empleadosScope : undefined,
      }),
    [docsScope, fumScope, carnetsScope, incluirPersonal, empleadosScope]
  );

  const alertasOperativas = useMemo(
    () =>
      construirAlertasCumplimientoOperativas({
        documentosEvaluados,
        ultimaFumigacionEvaluada,
        carnetsEvaluados,
        empleadosSinCarnet,
      }),
    [
      documentosEvaluados,
      ultimaFumigacionEvaluada,
      carnetsEvaluados,
      empleadosSinCarnet,
    ]
  );

  const resetFiltros = useCallback(() => {
    setFiltros(DEFAULT_FILTROS);
  }, []);

  const crearDocumento = useCallback(
    (input: Omit<CrearDocumentoCumplimientoInput, 'negocioId'>) =>
      crearDocumentoCumplimiento(
        { ...input, negocioId: tenantId },
        docsScope.length
      ),
    [tenantId, docsScope.length]
  );

  const actualizarDocumento = useCallback(
    (documentoId: string, updates: ActualizarDocumentoCumplimientoInput) =>
      actualizarDocumentoCumplimiento(tenantId, documentoId, updates),
    [tenantId]
  );

  const renovarDocumento = useCallback(
    (documentoId: string, input: RenovarDocumentoCumplimientoInput) =>
      renovarDocumentoCumplimiento(tenantId, documentoId, input),
    [tenantId]
  );

  const eliminarDocumento = useCallback(
    (documentoId: string) => eliminarDocumentoCumplimiento(tenantId, documentoId),
    [tenantId]
  );

  const inicializarPlantilla = useCallback(
    (creadoPor = 'Administrador') =>
      inicializarPlantillaCumplimientoLegal(tenantId, creadoPor),
    [tenantId]
  );

  const registrarFumigacion = useCallback(
    (input: Omit<RegistrarFumigacionInput, 'negocioId'>) =>
      registrarCertificadoFumigacion(
        { ...input, negocioId: tenantId },
        fumScope.length
      ),
    [tenantId, fumScope.length]
  );

  const actualizarFumigacion = useCallback(
    (certificadoId: string, updates: ActualizarFumigacionInput) =>
      actualizarCertificadoFumigacion(tenantId, certificadoId, updates),
    [tenantId]
  );

  const eliminarFumigacion = useCallback(
    (certificadoId: string) =>
      eliminarCertificadoFumigacion(tenantId, certificadoId),
    [tenantId]
  );

  const crearCarnet = useCallback(
    (input: Omit<CrearCarnetManipulacionInput, 'negocioId'>) =>
      crearCarnetManipulacion({ ...input, negocioId: tenantId }),
    [tenantId]
  );

  const actualizarCarnet = useCallback(
    (carnetId: string, updates: ActualizarCarnetManipulacionInput) =>
      actualizarCarnetManipulacion(tenantId, carnetId, updates),
    [tenantId]
  );

  const renovarCarnet = useCallback(
    (carnetId: string, input: RenovarCarnetManipulacionInput) =>
      renovarCarnetManipulacion(tenantId, carnetId, input),
    [tenantId]
  );

  const eliminarCarnet = useCallback(
    (carnetId: string) => eliminarCarnetManipulacion(tenantId, carnetId),
    [tenantId]
  );

  const enviarAlertasABandeja = useCallback(
    (responsableNombre = 'Administrador') =>
      despacharAlertasCumplimientoOperativas(
        tenantId,
        alertasOperativas,
        responsableNombre
      ),
    [tenantId, alertasOperativas]
  );

  const exportarCarpetaCsv = useCallback(
    (nombreOverride?: string) => {
      descargarCsvCarpetaCumplimiento({
        nombreNegocio: nombreOverride || nombreNegocio || 'La Parada',
        documentosEvaluados,
        fumigacionesEvaluadas,
        carnetsEvaluados,
      });
    },
    [
      nombreNegocio,
      documentosEvaluados,
      fumigacionesEvaluadas,
      carnetsEvaluados,
    ]
  );

  return {
    documentos: docsScope,
    fumigaciones: fumScope,
    carnets: carnetsScope,
    empleados: empleadosScope,
    documentosEvaluados,
    documentosFiltrados,
    fumigacionesEvaluadas,
    ultimaFumigacionEvaluada,
    carnetsEvaluados,
    carnetsFiltrados,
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
  };
}
