import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validarTransferenciaPos } from '../useTransferenciaPos';

const consulta = vi.hoisted(() => vi.fn());
vi.mock('@/services/publicOrderService', () => ({ transferenciaDisponible: consulta }));

describe('Cobros por transferencia en POS', () => {
  beforeEach(() => consulta.mockReset());

  it('no condiciona el efectivo ni un bono con saldo cubierto a la conexión', async () => {
    await validarTransferenciaPos('local', 'efectivo', 15000);
    await validarTransferenciaPos('local', 'transferencia', 0);
    expect(consulta).not.toHaveBeenCalled();
  });

  it('verifica la cuenta de la sede antes de cada cobro y bloquea si se desactiva', async () => {
    consulta.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await validarTransferenciaPos('local', 'transferencia', 10000);
    expect(consulta).toHaveBeenCalledWith('local');
    await expect(validarTransferenciaPos('local', 'transferencia', 5000)).rejects.toThrow(/cuenta receptora/);
    expect(consulta).toHaveBeenCalledTimes(2);
  });

  it('bloquea una transferencia si falla la verificación o falta la sede', async () => {
    consulta.mockRejectedValueOnce(new Error('sin conexión'));
    await expect(validarTransferenciaPos('local', 'transferencia', 1)).rejects.toThrow(/cuenta receptora/);
    await expect(validarTransferenciaPos('', 'transferencia', 1)).rejects.toThrow(/cuenta receptora/);
    expect(consulta).toHaveBeenCalledTimes(1);
  });
});
