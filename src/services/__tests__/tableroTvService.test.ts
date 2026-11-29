import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetDoc = vi.fn();
const mockSetDoc = vi.fn();
const mockOnSnapshot = vi.fn();
const mockRegistrarAuditoria = vi.fn();

vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db, col, id) => ({ path: `${col}/${id}`, id })),
  getDoc: (...args: unknown[]) => mockGetDoc(...args),
  setDoc: (...args: unknown[]) => mockSetDoc(...args),
  onSnapshot: (...args: unknown[]) => mockOnSnapshot(...args),
}));

vi.mock('@/services/firebase', () => ({ db: {} }));
vi.mock('@/services/auditoriaService', () => ({
  registrarEventoAuditoriaSilencioso: (...args: unknown[]) => mockRegistrarAuditoria(...args),
}));

import {
  getConfiguracionTableroTv,
  guardarConfiguracionTableroTv,
  onConfiguracionTableroTvChange,
  restablecerConfiguracionTableroTv,
} from '../tableroTvService';

describe('tableroTvService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSetDoc.mockResolvedValue(undefined);
  });

  it('retorna configuración por defecto si el documento no existe en Firestore', async () => {
    mockGetDoc.mockResolvedValueOnce({ exists: () => false });

    const config = await getConfiguracionTableroTv('laparada');
    expect(config.negocioId).toBe('laparada');
    expect(config.orientacion).toBe('horizontal_16_9');
    expect(config.activo).toBe(true);
  });

  it('guarda configuración sanitizada acotada al tenant y registra auditoría', async () => {
    const saved = await guardarConfiguracionTableroTv(
      'tenant-tv',
      {
        orientacion: 'vertical_9_16',
        intervaloRotacionSeg: 500,
        qrUrlPersonalizada: 'javascript:alert(1)',
        mensajeCintillo: '  Happy Hour todos los viernes  ',
      },
      { nombre: 'Admin Ana', rol: 'admin' }
    );

    expect(saved.negocioId).toBe('tenant-tv');
    expect(saved.orientacion).toBe('vertical_9_16');
    expect(saved.intervaloRotacionSeg).toBe(120);
    expect('qrUrlPersonalizada' in saved).toBe(false);
    expect(saved.mensajeCintillo).toBe('Happy Hour todos los viernes');
    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    const payload = mockSetDoc.mock.calls[0][1] as Record<string, unknown>;
    expect('id' in payload).toBe(false);
    expect(payload.negocioId).toBe('tenant-tv');
    expect(mockRegistrarAuditoria).toHaveBeenCalledTimes(1);
  });

  it('escucha cambios en tiempo real con fallback por defecto cuando no existe doc', () => {
    const unsub = vi.fn();
    mockOnSnapshot.mockImplementationOnce((_ref, onNext: (snap: unknown) => void) => {
      onNext({ exists: () => false });
      onNext({
        exists: () => true,
        data: () => ({ orientacion: 'vertical_9_16', tema: 'brasa_calida' }),
      });
      return unsub;
    });

    const received: Array<{ orientacion: string; tema: string }> = [];
    const stop = onConfiguracionTableroTvChange('laparada', (cfg) => {
      received.push({ orientacion: cfg.orientacion, tema: cfg.tema });
    });

    expect(received).toEqual([
      { orientacion: 'horizontal_16_9', tema: 'gourmet_oscuro' },
      { orientacion: 'vertical_9_16', tema: 'brasa_calida' },
    ]);
    expect(stop).toBe(unsub);
  });

  it('restablece valores por defecto manteniendo tenantId obligatorio', async () => {
    await expect(getConfiguracionTableroTv('')).rejects.toThrow();

    const reset = await restablecerConfiguracionTableroTv('laparada', { nombre: 'Andrés' });
    expect(reset.negocioId).toBe('laparada');
    expect(reset.orientacion).toBe('horizontal_16_9');
    expect(reset.tema).toBe('gourmet_oscuro');
  });
});
