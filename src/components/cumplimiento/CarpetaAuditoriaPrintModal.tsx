import { useId } from 'react';
import { Download, Printer, Share2, ShieldCheck, X } from 'lucide-react';
import { StorefrontDialog } from '@/components/storefront/StorefrontDialog';
import { Button } from '@/components/ui/Button';
import type {
  CarnetManipulacionEvaluado,
  DocumentoCumplimientoEvaluado,
  FumigacionEvaluada,
  ResumenCumplimientoLegal,
} from '@/types/cumplimiento';
import {
  CATEGORIA_DOCUMENTO_CUMPLIMIENTO_META,
  SEMAFORO_CUMPLIMIENTO_META,
  TIPO_SERVICIO_PLAGAS_META,
} from '@/utils/cumplimientoUtils';

export interface CarpetaAuditoriaPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  nombreNegocio: string;
  resumen: ResumenCumplimientoLegal;
  documentosEvaluados: DocumentoCumplimientoEvaluado[];
  fumigacionesEvaluadas: FumigacionEvaluada[];
  carnetsEvaluados: CarnetManipulacionEvaluado[];
  onExportarCsv: () => void;
  onCompartirWhatsApp: () => void;
}

export function CarpetaAuditoriaPrintModal({
  isOpen,
  onClose,
  nombreNegocio,
  resumen,
  documentosEvaluados,
  fumigacionesEvaluadas,
  carnetsEvaluados,
  onExportarCsv,
  onCompartirWhatsApp,
}: CarpetaAuditoriaPrintModalProps) {
  const generatedId = useId();
  const titleId = `carpeta-auditoria-${generatedId.replace(/:/g, '')}-title`;

  if (!isOpen) return null;

  const estadoTexto =
    resumen.estadoGlobal === 'apto_inspeccion'
      ? 'APTO PARA INSPECCIÓN'
      : resumen.estadoGlobal === 'atencion_requerida'
      ? 'ATENCIÓN PREVENTIVA'
      : 'RIESGO DE SANCIÓN';

  return (
    <StorefrontDialog
      labelledBy={titleId}
      onClose={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4"
    >
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-neutral-800 bg-neutral-900 text-white shadow-2xl">
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 bg-neutral-900/95 px-5 py-4 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-400">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id={titleId}
                className="font-display text-lg font-bold text-white"
              >
                Carpeta de Auditoría Digital · Inspección Sanitaria y Municipal
              </h2>
              <p className="text-xs text-neutral-400">
                Consolidado oficial listo para imprimir o presentar ante Secretaría de Salud, Bomberos y Alcaldía
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onExportarCsv}
              className="min-h-[44px] gap-1.5 text-xs"
            >
              <Download className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              CSV
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onCompartirWhatsApp}
              className="min-h-[44px] gap-1.5 text-xs"
            >
              <Share2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              WhatsApp
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => window.print()}
              className="min-h-[44px] gap-1.5 text-xs font-bold"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Imprimir Carpeta
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar carpeta de auditoría"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-800 bg-neutral-950 text-neutral-400 transition hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-5">
          <div
            id="carpeta-cumplimiento-impresion"
            className="space-y-6 rounded-2xl border border-neutral-800 bg-white p-6 text-neutral-900"
          >
            <header className="flex flex-col justify-between gap-4 border-b-2 border-neutral-900 pb-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">
                  CARPETA OFICIAL DE CUMPLIMIENTO LEGAL Y SANITARIO
                </p>
                <h3 className="font-display text-2xl font-black text-neutral-950">
                  {nombreNegocio}
                </h3>
                <p className="text-xs text-neutral-600">
                  Fecha de corte: {resumen.fechaHoyIso} · Resolución 2674 de 2013 / Ley 1801
                </p>
              </div>
              <div className="rounded-xl border border-neutral-300 bg-neutral-100 px-4 py-2 text-right">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  Índice de Inspección
                </span>
                <span className="font-display text-2xl font-black text-neutral-950">
                  {resumen.scoreInspeccionPct}%
                </span>
                <span className="block text-xs font-bold text-neutral-700">
                  {estadoTexto}
                </span>
              </div>
            </header>

            <section className="space-y-2">
              <h4 className="border-b border-neutral-300 pb-1 text-sm font-black uppercase tracking-wider text-neutral-900">
                1. Permisos y Licencias de Funcionamiento ({documentosEvaluados.length})
              </h4>
              {documentosEvaluados.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  Sin documentos legales registrados aún.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-neutral-300 bg-neutral-100 text-neutral-700">
                        <th className="p-2">Código</th>
                        <th className="p-2">Documento</th>
                        <th className="p-2">Categoría</th>
                        <th className="p-2">Entidad / Radicado</th>
                        <th className="p-2">Vencimiento</th>
                        <th className="p-2">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {documentosEvaluados.map((item) => (
                        <tr
                          key={item.documento.id}
                          className="border-b border-neutral-200"
                        >
                          <td className="p-2 font-mono font-bold">
                            {item.documento.codigoDocumento}
                          </td>
                          <td className="p-2 font-semibold">
                            {item.documento.nombre}
                          </td>
                          <td className="p-2">
                            {
                              CATEGORIA_DOCUMENTO_CUMPLIMIENTO_META[
                                item.documento.categoria
                              ]?.shortLabel
                            }
                          </td>
                          <td className="p-2">
                            {item.documento.entidadEmisora}
                            {item.documento.numeroRadicado
                              ? ` · ${item.documento.numeroRadicado}`
                              : ''}
                          </td>
                          <td className="p-2 font-mono">
                            {item.documento.esPermanente
                              ? 'Permanente'
                              : item.documento.fechaVencimientoIso || 'Sin fecha'}
                          </td>
                          <td className="p-2 font-bold">
                            {SEMAFORO_CUMPLIMIENTO_META[item.semaforo].shortLabel}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="space-y-2">
              <h4 className="border-b border-neutral-300 pb-1 text-sm font-black uppercase tracking-wider text-neutral-900">
                2. Control de Plagas y Certificados de Fumigación ({fumigacionesEvaluadas.length})
              </h4>
              {fumigacionesEvaluadas.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  Sin certificados de fumigación registrados aún.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-neutral-300 bg-neutral-100 text-neutral-700">
                        <th className="p-2">Código</th>
                        <th className="p-2">Empresa / Técnico</th>
                        <th className="p-2">Servicio</th>
                        <th className="p-2">Ejecución</th>
                        <th className="p-2">Próxima Visita</th>
                        <th className="p-2">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fumigacionesEvaluadas.map((item) => (
                        <tr
                          key={item.certificado.id}
                          className="border-b border-neutral-200"
                        >
                          <td className="p-2 font-mono font-bold">
                            {item.certificado.codigoCertificado}
                          </td>
                          <td className="p-2">
                            <span className="font-semibold">
                              {item.certificado.empresaFumigadora}
                            </span>{' '}
                            · {item.certificado.tecnicoAplicador}
                          </td>
                          <td className="p-2">
                            {
                              TIPO_SERVICIO_PLAGAS_META[
                                item.certificado.tipoServicio
                              ]?.label
                            }
                          </td>
                          <td className="p-2 font-mono">
                            {item.certificado.fechaEjecucionIso}
                          </td>
                          <td className="p-2 font-mono">
                            {item.certificado.proximaFumigacionIso}
                          </td>
                          <td className="p-2 font-bold">
                            {SEMAFORO_CUMPLIMIENTO_META[item.semaforo].shortLabel}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="space-y-2">
              <h4 className="border-b border-neutral-300 pb-1 text-sm font-black uppercase tracking-wider text-neutral-900">
                3. Carnets de Manipulación de Alimentos y Exámenes Médicos ({carnetsEvaluados.length})
              </h4>
              {carnetsEvaluados.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  Sin carnets de manipulación registrados aún.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-neutral-300 bg-neutral-100 text-neutral-700">
                        <th className="p-2">Colaborador</th>
                        <th className="p-2">Cargo</th>
                        <th className="p-2">Entidad / Carnet</th>
                        <th className="p-2">Vence Carnet</th>
                        <th className="p-2">Exámenes</th>
                        <th className="p-2">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {carnetsEvaluados.map((item) => (
                        <tr
                          key={item.carnet.id}
                          className="border-b border-neutral-200"
                        >
                          <td className="p-2 font-semibold">
                            {item.carnet.empleadoNombre}
                            {item.carnet.documentoIdentidad
                              ? ` (CC ${item.carnet.documentoIdentidad})`
                              : ''}
                          </td>
                          <td className="p-2">{item.carnet.cargo}</td>
                          <td className="p-2">
                            {item.carnet.entidadCapacitadora}
                            {item.carnet.numeroCarnet
                              ? ` · #${item.carnet.numeroCarnet}`
                              : ''}
                          </td>
                          <td className="p-2 font-mono">
                            {item.carnet.fechaVencimientoCarnetIso}
                          </td>
                          <td className="p-2">
                            {item.carnet.examenesMedicosVigentes
                              ? item.carnet.fechaVencimientoExamenIso || 'Vigentes'
                              : 'Pendientes'}
                          </td>
                          <td className="p-2 font-bold">
                            {SEMAFORO_CUMPLIMIENTO_META[item.semaforo].shortLabel}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </StorefrontDialog>
  );
}
