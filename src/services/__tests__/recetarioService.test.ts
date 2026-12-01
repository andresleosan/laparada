import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetDoc = vi.fn();
const mockGetDocs = vi.fn();
const mockSetDoc = vi.fn();
const mockUpdateDoc = vi.fn();
const mockDeleteDoc = vi.fn();
const mockOnSnapshot = vi.fn();
const mockRegistrarAuditoria = vi.fn();

vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db, col) => ({ col })),
  query: vi.fn((...args) => ({ args })),
  where: vi.fn((field, op, value) => ({ field, op, value })),
  doc: vi.fn((_db, col, id) => ({ path: `${col}/${id}`, id })),
  getDoc: (...args: unknown[]) => mockGetDoc(...args),
  getDocs: (...args: unknown[]) => mockGetDocs(...args),
  setDoc: (...args: unknown[]) => mockSetDoc(...args),
  updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
  deleteDoc: (...args: unknown[]) => mockDeleteDoc(...args),
  onSnapshot: (...args: unknown[]) => mockOnSnapshot(...args),
  Timestamp: {
    now: () => ({ seconds: 1700000000, nanoseconds: 0 }),
  },
}));

vi.mock('@/services/firebase', () => ({ db: {} }));
vi.mock('@/services/auditoriaService', () => ({
  registrarEventoAuditoriaSilencioso: (...args: unknown[]) =>
    mockRegistrarAuditoria(...args),
}));

import {
  eliminarFichaTecnica,
  getFichasTecnicas,
  guardarFichaTecnica,
} from '../recetarioService';

const validInput = {
  tipoEntidad: 'producto' as const,
  entidadId: 'prod-1',
  entidadNombre: 'Hamburguesa La Parada',
  estacionCocina: 'plancha' as const,
  dificultad: 'intermedia' as const,
  porcionesBase: 1,
  unidadRendimiento: 'porciones',
  tiempoMiseEnPlaceMin: 2,
  tiempoCoccionMin: 8,
  temperaturaCoccionMinC: 190,
  temperaturaCoccionMaxC: 210,
  equiposUtensilios: ['Plancha / Parrilla', 'Espátula'],
  pasos: [
    {
      orden: 1,
      titulo: 'Sellado de carne',
      instruccion: 'Sellar a 200 °C hasta alcanzar 74 °C internos.',
      duracionMin: 6,
      temperaturaC: 200,
      puntoCriticoControl: true,
      notaControl: 'Mínimo 74 °C centro',
    },
  ],
  emplatado: {
    vajillaEmpaqueSalon: 'Tabla de madera con papel antigrasa',
    temperaturaServicioC: 68,
  },
};

describe('recetarioService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSetDoc.mockResolvedValue(undefined);
    mockUpdateDoc.mockResolvedValue(undefined);
    mockDeleteDoc.mockResolvedValue(undefined);
  });

  it('exige negocioId válido al consultar fichas', async () => {
    await expect(getFichasTecnicas('')).rejects.toThrow();

    mockGetDocs.mockResolvedValueOnce({
      docs: [
        {
          id: 'laparada__producto__prod-1',
          data: () => ({
            negocioId: 'laparada',
            entidadNombre: 'Hamburguesa La Parada',
            version: 1,
          }),
        },
      ],
    });

    const lista = await getFichasTecnicas('laparada');
    expect(lista).toHaveLength(1);
    expect(lista[0].id).toBe('laparada__producto__prod-1');
  });

  it('crea ficha nueva con version 1 y sin campo id embebido', async () => {
    mockGetDoc.mockResolvedValueOnce({ exists: () => false });

    const saved = await guardarFichaTecnica('laparada', validInput, {
      nombre: 'Chef Andrés',
      rol: 'admin',
    });

    expect(saved.id).toBe('laparada__producto__prod-1');
    expect(saved.version).toBe(1);
    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    const payload = mockSetDoc.mock.calls[0][1] as Record<string, unknown>;
    expect('id' in payload).toBe(false);
    expect(payload.negocioId).toBe('laparada');
    expect(payload.version).toBe(1);
    expect(mockRegistrarAuditoria).toHaveBeenCalledTimes(1);
  });

  it('actualiza ficha existente incrementando version y preservando creadoEn', async () => {
    const creadoEnPrevio = { seconds: 1690000000, nanoseconds: 0 };
    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        negocioId: 'laparada',
        version: 2,
        creadoEn: creadoEnPrevio,
      }),
    });

    const updated = await guardarFichaTecnica('laparada', validInput, {
      nombre: 'Chef Andrés',
      rol: 'admin',
    });

    expect(updated.version).toBe(3);
    expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
    const payload = mockUpdateDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(payload.version).toBe(3);
    expect(payload.creadoEn).toBe(creadoEnPrevio);
  });

  it('rechaza actualización o eliminación cross-tenant', async () => {
    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        negocioId: 'otro_negocio',
        version: 1,
      }),
    });

    await expect(guardarFichaTecnica('laparada', validInput)).rejects.toThrow(
      'no pertenece al negocio activo'
    );

    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        negocioId: 'otro_negocio',
        version: 1,
      }),
    });

    await expect(
      eliminarFichaTecnica('laparada', 'otro_negocio__producto__prod-1')
    ).rejects.toThrow('no pertenece al negocio activo');
  });

  it('rechaza payloads inválidos antes de escribir en Firestore', async () => {
    await expect(
      guardarFichaTecnica('laparada', {
        ...validInput,
        pasos: [],
      })
    ).rejects.toThrow('Agrega al menos 1 paso');
    expect(mockSetDoc).not.toHaveBeenCalled();
  });
});
