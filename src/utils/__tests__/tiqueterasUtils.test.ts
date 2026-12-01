import { describe, expect, it } from 'vitest';
import type { MovimientoTiquetera, TiqueteraDigital } from '@/types';
import {
  PLANTILLAS_TIQUETERA_DEFAULT,
  calcularMetricasTiqueteras,
  calcularValorUnitarioComida,
  construirFilasTiqueteras,
  construirListaDiariaCocina,
  escaparCeldaCsvTiquetera,
  evaluarEstadoTiquetera,
  evaluarRedencionTiquetera,
  filtrarFilasTiqueteras,
  generarCodigoUnicoTiquetera,
  generarCsvMovimientosTiqueteras,
  generarCsvTiqueteras,
  generarListaDiariaCocinaTexto,
  generarMensajeRecordatorioRenovacionWhatsApp,
  generarMensajeTiqueteraWhatsApp,
  generarUrlWhatsAppTiquetera,
  obtenerDiaSemanaColombia,
  obtenerFechaIsoColombia,
} from '../tiqueterasUtils';

function crearTiqueteraBase(overrides: Partial<TiqueteraDigital> = {}): TiqueteraDigital {
  return {
    id: 'tiq_laparada_TIQ-2026-ABC123',
    negocioId: 'laparada',
    codigo: 'TIQ-2026-ABC123',
    clienteId: 'cli-1',
    titularNombre: 'Carlos Méndez',
    titularTelefono: '3105551234',
    empresa: 'Banco Norte',
    nombrePlan: 'Plan Mensual Laboral / 20 Almuerzos',
    modalidad: 'mensual',
    creditosTotales: 20,
    creditosDisponibles: 14,
    creditosConsumidos: 6,
    creditosTotalesHistorico: 20,
    creditosConsumidosHistorico: 6,
    precioPlanCOP: 270000,
    valorUnitarioComidaCOP: 13500,
    totalRecaudadoHistoricoCOP: 270000,
    cantidadRenovaciones: 0,
    metodoPagoEmision: 'efectivo',
    modalidadEntregaHabitual: 'salon',
    horarioAlmuerzoHabitual: '12:30 PM',
    preferenciasDieteticas: 'Sin cebolla',
    incluyeEnListaDiariaCocina: true,
    estado: 'activa',
    fechaInicio: new Date('2026-11-10T12:00:00Z'),
    fechaVencimiento: new Date('2026-12-20T23:59:59Z'),
    creadoEn: new Date('2026-11-10T12:00:00Z'),
    actualizadoEn: new Date('2026-11-10T12:00:00Z'),
    ...overrides,
  };
}

describe('tiqueterasUtils', () => {
  it('incluye los 4 planes precargados exactos de 10, 15, 20 y 30 comidas', () => {
    expect(PLANTILLAS_TIQUETERA_DEFAULT).toHaveLength(4);
    expect(PLANTILLAS_TIQUETERA_DEFAULT.map((p) => p.cantidadComidas)).toEqual([10, 15, 20, 30]);
    expect(calcularValorUnitarioComida(270000, 20)).toBe(13500);
    expect(generarCodigoUnicoTiquetera(new Date('2026-11-29T12:00:00Z'))).toMatch(
      /^TIQ-2026-[A-Z0-9]{6}$/
    );
  });

  it('evalúa correctamente estado activo, por renovar, por vencer, vencido, agotado y pausado', () => {
    const ahora = new Date('2026-11-29T17:00:00Z');

    const activa = evaluarEstadoTiquetera(crearTiqueteraBase(), ahora);
    expect(activa.estadoEfectivo).toBe('activa');
    expect(activa.puedeRedimir).toBe(true);
    expect(activa.necesitaRecordatorioRenovacion).toBe(false);

    const porRenovar = evaluarEstadoTiquetera(
      crearTiqueteraBase({ creditosDisponibles: 2, creditosConsumidos: 18 }),
      ahora
    );
    expect(porRenovar.estadoEfectivo).toBe('por_renovar');
    expect(porRenovar.puedeRedimir).toBe(true);
    expect(porRenovar.necesitaRecordatorioRenovacion).toBe(true);

    const porVencer = evaluarEstadoTiquetera(
      crearTiqueteraBase({ fechaVencimiento: new Date('2026-12-02T23:59:59Z') }),
      ahora
    );
    expect(porVencer.estadoEfectivo).toBe('por_vencer');
    expect(porVencer.puedeRedimir).toBe(true);
    expect(porVencer.necesitaRecordatorioRenovacion).toBe(true);

    const vencida = evaluarEstadoTiquetera(
      crearTiqueteraBase({ fechaVencimiento: new Date('2026-11-25T23:59:59Z') }),
      ahora
    );
    expect(vencida.estadoEfectivo).toBe('vencida');
    expect(vencida.puedeRedimir).toBe(false);
    expect(vencida.puedeRenovar).toBe(true);

    const agotada = evaluarEstadoTiquetera(
      crearTiqueteraBase({ creditosDisponibles: 0, creditosConsumidos: 20, estado: 'agotada' }),
      ahora
    );
    expect(agotada.estadoEfectivo).toBe('agotada');
    expect(agotada.puedeRedimir).toBe(false);

    const pausada = evaluarEstadoTiquetera(crearTiqueteraBase({ estado: 'pausada' }), ahora);
    expect(pausada.estadoEfectivo).toBe('pausada');
    expect(pausada.puedeRedimir).toBe(false);
  });

  it('valida redención de créditos y rechaza excedentes o tiqueteras vencidas', () => {
    const ahora = new Date('2026-11-29T17:00:00Z');
    const tiq = crearTiqueteraBase({ creditosDisponibles: 3, creditosConsumidos: 17 });

    const ok = evaluarRedencionTiquetera(tiq, 1, ahora);
    expect(ok.valido).toBe(true);
    expect(ok.creditosARedimir).toBe(1);
    expect(ok.creditosRestantes).toBe(2);
    expect(ok.valorReferenciaCOP).toBe(13500);
    expect(ok.requiereRenovacionPronto).toBe(true);

    const excede = evaluarRedencionTiquetera(tiq, 5, ahora);
    expect(excede.valido).toBe(false);
    expect(excede.motivoRechazo).toContain('Solo quedan 3');

    const vencida = evaluarRedencionTiquetera(
      crearTiqueteraBase({ fechaVencimiento: new Date('2026-11-20T23:59:59Z') }),
      1,
      ahora
    );
    expect(vencida.valido).toBe(false);
  });

  it('construye la Lista Diaria de Cocina respetando días habituales, redenciones del día y filtros', () => {
    const ahora = new Date('2026-11-30T17:00:00Z'); // Lunes 30 nov 2026 en Bogotá
    const hoyIso = obtenerFechaIsoColombia(ahora);
    expect(hoyIso).toBe('2026-11-30');
    expect(obtenerDiaSemanaColombia(ahora)).toBe('lun');

    const t1 = crearTiqueteraBase({
      id: 'tiq-1',
      codigo: 'TIQ-2026-000001',
      titularNombre: 'Ana Sofía Ruiz',
      modalidadEntregaHabitual: 'domicilio',
      direccionHabitual: 'Cra 5 #10-20',
      horarioAlmuerzoHabitual: '12:00 PM',
      diasHabituales: ['lun', 'mar', 'mie', 'jue', 'vie'],
    });
    const t2 = crearTiqueteraBase({
      id: 'tiq-2',
      codigo: 'TIQ-2026-000002',
      titularNombre: 'Luis Gómez',
      modalidadEntregaHabitual: 'salon',
      horarioAlmuerzoHabitual: '01:00 PM',
      ultimaRedencionFechaIso: hoyIso,
      creditosDisponibles: 2,
    });
    const tSoloFinSemana = crearTiqueteraBase({
      id: 'tiq-3',
      codigo: 'TIQ-2026-000003',
      titularNombre: 'Marta Díaz',
      diasHabituales: ['sab', 'dom'],
    });

    const movs: MovimientoTiquetera[] = [
      {
        id: 'mov-1',
        negocioId: 'laparada',
        tiqueteraId: 'tiq-2',
        tiqueteraCodigo: 'TIQ-2026-000002',
        titularNombre: 'Luis Gómez',
        tipo: 'redencion',
        creditosCantidad: 1,
        creditosPrevios: 3,
        creditosResultantes: 2,
        montoCOP: 0,
        valorReferenciaCOP: 13500,
        codigoComprobante: 'TER-2026-1111',
        canal: 'pos',
        fechaIso: hoyIso,
        fecha: ahora,
      },
      {
        id: 'mov-2',
        negocioId: 'laparada',
        tiqueteraId: 'tiq-1',
        tiqueteraCodigo: 'TIQ-2026-000001',
        titularNombre: 'Ana Sofía Ruiz',
        tipo: 'emision',
        creditosCantidad: 20,
        creditosPrevios: 0,
        creditosResultantes: 20,
        montoCOP: 270000,
        codigoComprobante: 'TEI-2026-2222',
        metodoPago: 'transferencia',
        fechaIso: hoyIso,
        fecha: ahora,
      },
    ];

    const filas = construirFilasTiqueteras([t1, t2, tSoloFinSemana], movs, ahora);
    const { items, resumen } = construirListaDiariaCocina(filas, movs, ahora);

    expect(items).toHaveLength(2);
    expect(items[0].tiquetera.id).toBe('tiq-1');
    expect(items[0].servidoHoy).toBe(false);
    expect(items[1].tiquetera.id).toBe('tiq-2');
    expect(items[1].servidoHoy).toBe(true);

    expect(resumen.totalEsperadas).toBe(2);
    expect(resumen.totalServidasHoy).toBe(1);
    expect(resumen.totalPendientesHoy).toBe(1);
    expect(resumen.aDomicilio).toBe(1);
    expect(resumen.enSalon).toBe(1);

    const metricas = calcularMetricasTiqueteras(filas, movs, ahora);
    expect(metricas.comidasRedimidasHoy).toBe(1);
    expect(metricas.recaudoMesTransferenciaCOP).toBe(270000);
    expect(metricas.tiqueterasPorRenovar).toBe(1);

    const filtradas = filtrarFilasTiqueteras(filas, {
      busqueda: 'sofia',
      estado: 'todos',
      modalidad: 'todos',
    });
    expect(filtradas).toHaveLength(1);
    expect(filtradas[0].tiquetera.id).toBe('tiq-1');

    const textoLista = generarListaDiariaCocinaTexto(items, resumen, 'La Parada');
    expect(textoLista).toContain('LISTA DIARIA DE ALMUERZOS');
    expect(textoLista).toContain('Ana Sofía Ruiz');
  });

  it('genera mensajes offline de WhatsApp y CSV seguro contra inyección de fórmulas', () => {
    const tiq = crearTiqueteraBase({
      titularNombre: '=CMD("calc")',
      creditosDisponibles: 2,
      creditosConsumidos: 18,
    });
    const evalEst = evaluarEstadoTiquetera(tiq, new Date('2026-11-29T17:00:00Z'));

    const msgEstado = generarMensajeTiqueteraWhatsApp(tiq, 'La Parada');
    expect(msgEstado).toContain('TIQ-2026-ABC123');
    expect(msgEstado).toContain('2 de 20');

    const msgRec = generarMensajeRecordatorioRenovacionWhatsApp(tiq, evalEst, 'La Parada');
    expect(msgRec).toContain('10 comidas: $145.000 COP');
    expect(msgRec).toContain('efectivo');
    expect(msgRec).toContain('transferencia');

    const url = generarUrlWhatsAppTiquetera('3105551234', msgRec);
    expect(url).toContain('https://wa.me/573105551234?text=');

    expect(escaparCeldaCsvTiquetera('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");

    const filas = construirFilasTiqueteras([tiq], []);
    const csvTiq = generarCsvTiqueteras(filas);
    expect(csvTiq.startsWith('\uFEFFCodigo,Titular')).toBe(true);
    expect(csvTiq).toContain('\'=CMD(""calc"")');

    const csvMov = generarCsvMovimientosTiqueteras([
      {
        id: 'm1',
        negocioId: 'laparada',
        tiqueteraId: tiq.id,
        tiqueteraCodigo: tiq.codigo,
        titularNombre: '+Malicioso',
        tipo: 'emision',
        creditosCantidad: 20,
        creditosPrevios: 0,
        creditosResultantes: 20,
        montoCOP: 270000,
        codigoComprobante: 'TEI-2026-1234',
        metodoPago: 'efectivo',
        fechaIso: '2026-11-29',
        fecha: new Date('2026-11-29T12:00:00Z'),
      },
    ]);
    expect(csvMov).toContain("'+Malicioso");
  });
});
