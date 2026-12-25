import { describe, expect, it } from 'vitest';

const host = process.env.FIRESTORE_EMULATOR_HOST;
const demo = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents/';
function mutation(method: string) {
  return async (url: string, opts?: { data: unknown }) => {
    if (!url.startsWith(demo) || new URL(url).origin !== 'http://127.0.0.1:8080') {
      throw new Error('Solo se permiten pruebas en el emulador local');
    }
    const response = await fetch(url, {
      method, redirect: 'error', headers: { 'Content-Type': 'application/json' },
      body: opts ? JSON.stringify(opts.data) : undefined,
    });
    return { status: () => response.status };
  };
}

const request = { post: mutation('POST'), patch: mutation('PATCH'), delete: mutation('DELETE') };
describe.runIf(Boolean(host))('Pruebas de escritura solo en Firebase Emulator', () => {
  it('rechaza las mutaciones anónimas del escenario 45', async () => {
    const endpoint = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents/lotes_inventario';
    const writeRes = await request.post(endpoint, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          insumoId: { stringValue: 'insumo-qa-test' },
          insumoNombre: { stringValue: 'Insumo QA Test' },
          codigoLote: { stringValue: 'LOT-QA-01' },
          cantidadInicial: { doubleValue: 10 },
          cantidadDisponible: { doubleValue: 10 },
          cantidadConsumida: { doubleValue: 0 },
          costoUnitario: { integerValue: '1000' },
          estado: { stringValue: 'activo' },
        },
      },
    });
    expect(writeRes.status()).toBe(403);
  });

  it('rechaza las mutaciones anónimas del escenario 47', async () => {
    const base = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents';
    const configWriteRes = await request.patch(`${base}/configuraciones_bpm/laparada`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
        },
      },
    });
    expect(configWriteRes.status()).toBe(403);
    const tempWriteRes = await request.post(`${base}/registros_temperatura_bpm`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          equipoId: { stringValue: 'eq-qa-1' },
          equipoNombre: { stringValue: 'Nevera QA' },
          tipoEquipo: { stringValue: 'nevera_refrigeracion' },
          temperaturaC: { doubleValue: 3.5 },
          estadoConformidad: { stringValue: 'conforme' },
          franja: { stringValue: 'apertura' },
          fechaIso: { stringValue: '2026-11-24' },
          responsableNombre: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(tempWriteRes.status()).toBe(403);
    const aceiteWriteRes = await request.post(`${base}/registros_aceite_bpm`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          freidoraId: { stringValue: 'fr-qa-1' },
          freidoraNombre: { stringValue: 'Freidora QA' },
          tipoEvento: { stringValue: 'inspeccion_calidad' },
          colorAceite: { stringValue: 'claro_optimo' },
          estadoAceite: { stringValue: 'optimo' },
          fechaIso: { stringValue: '2026-11-24' },
          responsableNombre: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(aceiteWriteRes.status()).toBe(403);
    const checklistWriteRes = await request.post(`${base}/checklists_bpm`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          tipo: { stringValue: 'apertura' },
          estado: { stringValue: 'en_progreso' },
          fechaIso: { stringValue: '2026-11-24' },
          porcentajeCumplimiento: { integerValue: '100' },
          totalItems: { integerValue: '1' },
          responsableNombre: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(checklistWriteRes.status()).toBe(403);
  });

  it('rechaza las mutaciones anónimas del escenario 49', async () => {
    const base = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents';
    const equiposWriteRes = await request.post(`${base}/equipos_mantenimiento`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          codigoActivo: { stringValue: 'EQ-QA-01' },
          nombre: { stringValue: 'Freidora QA' },
          categoria: { stringValue: 'coccion' },
          ubicacion: { stringValue: 'Cocina Principal' },
          estadoOperativo: { stringValue: 'operativo' },
          frecuenciaPreventivoDias: { integerValue: '30' },
        },
      },
    });
    expect(equiposWriteRes.status()).toBe(403);
    const ordenesWriteRes = await request.post(`${base}/ordenes_mantenimiento`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          equipoId: { stringValue: 'eq-qa-01' },
          equipoNombre: { stringValue: 'Freidora QA' },
          tipo: { stringValue: 'preventivo' },
          descripcion: { stringValue: 'Mantenimiento QA preventivo' },
          fechaIso: { stringValue: '2026-11-24' },
          costo: { integerValue: '0' },
          metodoPago: { stringValue: 'sin_costo' },
          origenFondo: { stringValue: 'sin_costo' },
          responsableNombre: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(ordenesWriteRes.status()).toBe(403);
    const fallasWriteRes = await request.post(`${base}/reportes_falla_equipos`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          equipoNombre: { stringValue: 'Freidora QA' },
          severidad: { stringValue: 'media' },
          descripcion: { stringValue: 'Falla de prueba QA' },
          estado: { stringValue: 'abierta' },
          origenReporte: { stringValue: 'cocina_kds' },
          fechaIso: { stringValue: '2026-11-24' },
          reportadoPor: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(fallasWriteRes.status()).toBe(403);
  });

  it('rechaza las mutaciones anónimas del escenario 51', async () => {
    const endpoint = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents/reclamos_pqrs';
    const writeRes = await request.post(endpoint, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          codigoRadicado: { stringValue: 'PQR-20261125-999' },
          tipo: { stringValue: 'reclamo' },
          canal: { stringValue: 'domicilio' },
          causaRaiz: { stringValue: 'producto_faltante' },
          prioridad: { stringValue: 'alta' },
          estado: { stringValue: 'abierto' },
          slaObjetivoMin: { integerValue: '30' },
          clienteNombre: { stringValue: 'QA Bot' },
          descripcion: { stringValue: 'Prueba de reglas no autenticada' },
          fechaIso: { stringValue: '2026-11-25' },
          registradoPor: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(writeRes.status()).toBe(403);
    const patchRes = await request.patch(`${endpoint}/reclamo-qa-bloqueo`, {
      data: {
        fields: {
          estado: { stringValue: 'resuelto' },
        },
      },
    });
    expect(patchRes.status()).toBe(403);
  });

  it('rechaza las mutaciones anónimas del escenario 53', async () => {
    const endpoint = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents/historial_precios_insumos';
    const writeRes = await request.post(endpoint, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          insumoId: { stringValue: 'insumo-qa-01' },
          insumoNombre: { stringValue: 'Queso Mozzarella QA' },
          unidad: { stringValue: 'kg' },
          proveedorNombre: { stringValue: 'Proveedor QA' },
          costoUnitarioCOP: { integerValue: '24500' },
          origen: { stringValue: 'cotizacion_manual' },
          fechaIso: { stringValue: '2026-11-27' },
          registradoPor: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(writeRes.status()).toBe(403);
    const patchRes = await request.patch(`${endpoint}/precio-qa-bloqueo`, {
      data: {
        fields: {
          costoUnitarioCOP: { integerValue: '20000' },
        },
      },
    });
    expect(patchRes.status()).toBe(403);
    const deleteRes = await request.delete(`${endpoint}/precio-qa-bloqueo`);
    expect(deleteRes.status()).toBe(403);
  });

  it('rechaza las mutaciones anónimas del escenario 55', async () => {
    const base = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents';
    const prodCreateRes = await request.post(`${base}/productos`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          nombre: { stringValue: 'Producto QA Control 86' },
          precio: { integerValue: '15000' },
          disponible: { booleanValue: true },
        },
      },
    });
    expect(prodCreateRes.status()).toBe(403);
    const prodPatchRes = await request.patch(`${base}/productos/producto-qa-control86`, {
      data: {
        fields: {
          disponible: { booleanValue: false },
          control86: {
            mapValue: {
              fields: {
                agotado86: { booleanValue: true },
                contadorActivo: { booleanValue: false },
              },
            },
          },
        },
      },
    });
    expect(prodPatchRes.status()).toBe(403);
    const prodDeleteRes = await request.delete(`${base}/productos/producto-qa-control86`);
    expect(prodDeleteRes.status()).toBe(403);
    const comboCreateRes = await request.post(`${base}/combos`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          nombre: { stringValue: 'Combo QA Control 86' },
          precioEspecial: { integerValue: '35000' },
          disponible: { booleanValue: true },
        },
      },
    });
    expect(comboCreateRes.status()).toBe(403);
    const comboPatchRes = await request.patch(`${base}/combos/combo-qa-control86`, {
      data: {
        fields: {
          disponible: { booleanValue: false },
          control86: {
            mapValue: {
              fields: {
                agotado86: { booleanValue: true },
                contadorActivo: { booleanValue: false },
              },
            },
          },
        },
      },
    });
    expect(comboPatchRes.status()).toBe(403);
    const comboDeleteRes = await request.delete(`${base}/combos/combo-qa-control86`);
    expect(comboDeleteRes.status()).toBe(403);
  });

  it('rechaza las mutaciones anónimas del escenario 57', async () => {
    const base = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents';
    const domPatchRes = await request.patch(`${base}/domicilios/domicilio-qa-tiempos`, {
      data: {
        fields: {
          enPreparacionEn: { timestampValue: '2026-11-29T05:00:00Z' },
          listoCocinaEn: { timestampValue: '2026-11-29T05:10:00Z' },
        },
      },
    });
    expect(domPatchRes.status()).toBe(403);
    const domDeleteRes = await request.delete(`${base}/domicilios/domicilio-qa-tiempos`);
    expect(domDeleteRes.status()).toBe(403);
  });

  it('rechaza las mutaciones anónimas del escenario 59', async () => {
    const base = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents';
    const ocWriteRes = await request.post(`${base}/ordenes_compra`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          proveedorNombre: { stringValue: 'Proveedor QA' },
          estado: { stringValue: 'borrador' },
          totalEstimado: { integerValue: '15000' },
        },
      },
    });
    expect(ocWriteRes.status()).toBe(403);
  });

  it('rechaza las mutaciones anónimas del escenario 62', async () => {
    const base = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents';
    const createRes = await request.post(`${base}/configuraciones_tablero_tv`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          activo: { booleanValue: true },
          orientacion: { stringValue: 'horizontal_16_9' },
        },
      },
    });
    expect(createRes.status()).toBe(403);
    const patchRes = await request.patch(`${base}/configuraciones_tablero_tv/laparada`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          activo: { booleanValue: false },
          orientacion: { stringValue: 'vertical_9_16' },
        },
      },
    });
    expect(patchRes.status()).toBe(403);
    const deleteRes = await request.delete(`${base}/configuraciones_tablero_tv/laparada`);
    expect(deleteRes.status()).toBe(403);
  });

  it('rechaza las mutaciones anónimas del escenario 64', async () => {
    const base = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents';
    const tiqCreateRes = await request.post(`${base}/tiqueteras_comidas`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          codigo: { stringValue: 'TIQ-QA98' },
          titularNombre: { stringValue: 'Cliente QA' },
          nombrePlan: { stringValue: 'Plan 10 Almuerzos' },
          modalidad: { stringValue: 'semanal' },
          creditosTotales: { integerValue: '10' },
          creditosDisponibles: { integerValue: '10' },
          creditosConsumidos: { integerValue: '0' },
          precioPlanCOP: { integerValue: '150000' },
          metodoPagoEmision: { stringValue: 'efectivo' },
          estado: { stringValue: 'activa' },
        },
      },
    });
    expect(tiqCreateRes.status()).toBe(403);
    const tiqPatchRes = await request.patch(`${base}/tiqueteras_comidas/tiq-qa-98`, {
      data: {
        fields: {
          creditosDisponibles: { integerValue: '99' },
        },
      },
    });
    expect(tiqPatchRes.status()).toBe(403);
    const tiqDeleteRes = await request.delete(`${base}/tiqueteras_comidas/tiq-qa-98`);
    expect(tiqDeleteRes.status()).toBe(403);
    const movCreateRes = await request.post(`${base}/movimientos_tiqueteras`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          tiqueteraId: { stringValue: 'tiq-qa-98' },
          tiqueteraCodigo: { stringValue: 'TIQ-QA98' },
          titularNombre: { stringValue: 'Cliente QA' },
          tipo: { stringValue: 'redencion' },
          creditosCantidad: { integerValue: '1' },
          creditosPrevios: { integerValue: '10' },
          creditosResultantes: { integerValue: '9' },
          montoCOP: { integerValue: '0' },
          codigoComprobante: { stringValue: 'MOV-QA98' },
          fechaIso: { stringValue: '2026-12-01' },
        },
      },
    });
    expect(movCreateRes.status()).toBe(403);
    const movPatchRes = await request.patch(`${base}/movimientos_tiqueteras/mov-qa-98`, {
      data: {
        fields: {
          creditosCantidad: { integerValue: '0' },
        },
      },
    });
    expect(movPatchRes.status()).toBe(403);
    const movDeleteRes = await request.delete(`${base}/movimientos_tiqueteras/mov-qa-98`);
    expect(movDeleteRes.status()).toBe(403);
  });

  it('rechaza las mutaciones anónimas del escenario 66', async () => {
    const base = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents';
    const createRes = await request.post(`${base}/fichas_tecnicas_cocina`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          tipoEntidad: { stringValue: 'producto' },
          entidadId: { stringValue: 'prod-qa-100' },
          entidadNombre: { stringValue: 'Arepa QA' },
          dificultad: { stringValue: 'basica' },
          porcionesBase: { integerValue: '1' },
          unidadRendimiento: { stringValue: 'porción' },
          tiempoMiseEnPlaceMin: { integerValue: '5' },
          tiempoCoccionMin: { integerValue: '8' },
          equiposUtensilios: { arrayValue: { values: [] } },
          pasos: {
            arrayValue: {
              values: [
                {
                  mapValue: {
                    fields: {
                      orden: { integerValue: '1' },
                      titulo: { stringValue: 'Preparar' },
                      descripcion: { stringValue: 'Paso QA' },
                    },
                  },
                },
              ],
            },
          },
          emplatado: { mapValue: { fields: {} } },
          version: { integerValue: '1' },
        },
      },
    });
    expect(createRes.status()).toBe(403);
    const patchRes = await request.patch(`${base}/fichas_tecnicas_cocina/laparada__producto__prod-qa-100`, {
      data: {
        fields: {
          entidadNombre: { stringValue: 'Arepa QA Modificada' },
        },
      },
    });
    expect(patchRes.status()).toBe(403);
    const deleteRes = await request.delete(`${base}/fichas_tecnicas_cocina/laparada__producto__prod-qa-100`);
    expect(deleteRes.status()).toBe(403);
  });

  it('rechaza las mutaciones anónimas del escenario 68', async () => {
    const base = 'http://127.0.0.1:8080/v1/projects/demo-la-parada-rules-test/databases/(default)/documents';
    const docCreateRes = await request.post(`${base}/documentos_cumplimiento`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          codigoDocumento: { stringValue: 'DOC-QA-102' },
          nombre: { stringValue: 'Concepto Sanitario QA' },
          categoria: { stringValue: 'sanitario_invima' },
          entidadEmisora: { stringValue: 'Secretaría de Salud' },
          esPermanente: { booleanValue: false },
          obligatorioInspeccion: { booleanValue: true },
          estadoTramite: { stringValue: 'vigente' },
          activo: { booleanValue: true },
        },
      },
    });
    expect(docCreateRes.status()).toBe(403);
    const docPatchRes = await request.patch(`${base}/documentos_cumplimiento/doc-qa-102`, {
      data: {
        fields: {
          nombre: { stringValue: 'Modificado' },
        },
      },
    });
    expect(docPatchRes.status()).toBe(403);
    const docDeleteRes = await request.delete(`${base}/documentos_cumplimiento/doc-qa-102`);
    expect(docDeleteRes.status()).toBe(403);
    const fumCreateRes = await request.post(`${base}/certificados_fumigacion`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          codigoCertificado: { stringValue: 'FUM-QA-102' },
          empresaFumigadora: { stringValue: 'Fumiga QA' },
          tecnicoAplicador: { stringValue: 'Técnico QA' },
          tipoServicio: { stringValue: 'integral' },
          fechaEjecucionIso: { stringValue: '2026-12-01' },
          proximaFumigacionIso: { stringValue: '2027-03-01' },
          frecuenciaDias: { integerValue: '90' },
          areasTratadas: {
            arrayValue: {
              values: [{ stringValue: 'Cocina' }],
            },
          },
          hallazgosPlagas: { stringValue: 'sin_evidencia' },
          costoCOP: { integerValue: '120000' },
          conciliadoConGasto: { booleanValue: false },
          responsableNombre: { stringValue: 'Admin QA' },
        },
      },
    });
    expect(fumCreateRes.status()).toBe(403);
    const fumPatchRes = await request.patch(`${base}/certificados_fumigacion/fum-qa-102`, {
      data: {
        fields: {
          costoCOP: { integerValue: '0' },
        },
      },
    });
    expect(fumPatchRes.status()).toBe(403);
    const fumDeleteRes = await request.delete(`${base}/certificados_fumigacion/fum-qa-102`);
    expect(fumDeleteRes.status()).toBe(403);
    const carCreateRes = await request.post(`${base}/carnets_manipulacion`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          empleadoNombre: { stringValue: 'Cocinero QA' },
          cargo: { stringValue: 'Cocinero' },
          entidadCapacitadora: { stringValue: 'SENA' },
          fechaVencimientoCarnetIso: { stringValue: '2027-12-01' },
          examenesMedicosVigentes: { booleanValue: true },
          aptoManipulacion: { booleanValue: true },
          requiereCarnet: { booleanValue: true },
          activo: { booleanValue: true },
        },
      },
    });
    expect(carCreateRes.status()).toBe(403);
    const carPatchRes = await request.patch(`${base}/carnets_manipulacion/car-qa-102`, {
      data: {
        fields: {
          aptoManipulacion: { booleanValue: false },
        },
      },
    });
    expect(carPatchRes.status()).toBe(403);
    const carDeleteRes = await request.delete(`${base}/carnets_manipulacion/car-qa-102`);
    expect(carDeleteRes.status()).toBe(403);
  });
});
