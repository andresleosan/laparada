const enviar = vi.hoisted(() => vi.fn());
vi.mock('firebase/functions', () => ({ httpsCallable: () => enviar }));
vi.mock('@/services/firebase', () => ({ functions: {}, appCheckConfigured: true }));
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  enviarLlamadoMesero,
  solicitarPrecuentaDesdeMesa,
  enviarAutopedidoMesa,
} from '@/services/menuMesaService';
import * as notificacionesService from '@/services/notificacionesService';
import * as mesasService from '@/services/mesasService';

vi.mock('@/services/notificacionesService', () => ({
  crearNotificacion: vi.fn().mockResolvedValue('notif_123'),
}));

vi.mock('@/services/mesasService', () => ({
  actualizarLlamadoMesa: vi.fn().mockResolvedValue(undefined),
  solicitarPrecierreMesa: vi.fn().mockResolvedValue(undefined),
  abrirCuentaMesa: vi.fn().mockResolvedValue('cuenta_creada_999'),
  agregarRondaACuenta: vi.fn().mockResolvedValue({
    id: 'ronda_1_test',
    numero: 1,
    enviadoEn: { seconds: 1700000000, nanoseconds: 0 },
    items: [{ tipo: 'producto', referenciaId: 'p1', nombre: 'Burger', precioUnitario: 20000, cantidad: 1, subtotal: 20000 }],
    total: 20000,
    enviadoCocina: true,
  }),
}));

describe('menuMesaService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('enviarLlamadoMesero', () => {
    it('crea notificación operativa y actualiza llamado en mesa', async () => {
      const res = await enviarLlamadoMesero({
        negocioId: 'laparada',
        mesaId: 'm_4',
        mesaNumero: 4,
        mesaNombre: 'Mesa 4',
        motivo: 'servilletas',
        notas: 'Traer salsas también',
        clienteNombre: 'Andrés',
      });

      expect(res).toBe('notif_123');
      expect(notificacionesService.crearNotificacion).toHaveBeenCalledWith(
        'laparada',
        expect.objectContaining({
          modulo: 'salon',
          tipo: 'llamado_mesero',
          titulo: 'Mesa 4 · Llamado de Mesero',
          urgencia: 'alta',
          metadata: expect.objectContaining({
            mesaId: 'm_4',
            motivo: 'servilletas',
            clienteNombre: 'Andrés',
          }),
        })
      );
      expect(mesasService.actualizarLlamadoMesa).toHaveBeenCalledWith(
        'laparada',
        'm_4',
        expect.objectContaining({
          tipo: 'llamado',
          motivo: 'Servilletas / Cubiertos',
        })
      );
    });
  });

  describe('solicitarPrecuentaDesdeMesa', () => {
    it('solicita pre-cierre, emite notificación y actualiza mesa', async () => {
      await solicitarPrecuentaDesdeMesa({
        negocioId: 'laparada',
        mesaId: 'm_2',
        mesaNumero: 2,
        mesaNombre: 'Mesa 2',
        cuentaId: 'cta_555',
        metodoPagoPreferido: 'efectivo',
        necesitaFactura: true,
        datosFactura: { nit: '901234567-1', razonSocial: 'Empresa SAS' },
        notas: 'Tengo cambio de $100.000',
      });

      expect(mesasService.solicitarPrecierreMesa).toHaveBeenCalledWith('laparada', 'm_2', 'cta_555');
      expect(notificacionesService.crearNotificacion).toHaveBeenCalledWith(
        'laparada',
        expect.objectContaining({
          modulo: 'salon',
          tipo: 'solicitud_precuenta',
          titulo: 'Mesa 2 · Solicitud de Pre-Cuenta',
        })
      );
      expect(mesasService.actualizarLlamadoMesa).toHaveBeenCalledWith(
        'laparada',
        'm_2',
        expect.objectContaining({
          tipo: 'cuenta',
        })
      );
    });
  });

  describe('enviarAutopedidoMesa', () => {
    const input = {
      negocioId: 'laparada', mesaId: 'm_4', mesaNumero: 4, mesaNombre: 'Mesa 4',
      idempotencyKey: 'id-1234567890-123456', clienteNombre: 'Andrés',
      items: [{ tipo: 'producto' as const, referenciaId: 'p1', cantidad: 1, nombre: 'Burger', precioUnitario: 20000, subtotal: 20000 }],
    };
    it('delega apertura y ronda al servidor sin enviar precios ni identificador de cuenta', async () => {
      enviar.mockResolvedValueOnce({ data: { id: 'ronda1' } });
      const ronda = await enviarAutopedidoMesa({ ...input, cuentaId: 'seleccion-ajena' });
      expect(ronda.id).toBe('ronda1');
      expect(enviar).toHaveBeenCalledWith({
        negocioId: 'laparada', mesaId: 'm_4', idempotencyKey: input.idempotencyKey, clienteNombre: 'Andrés',
        items: [{ tipo: 'producto', referenciaId: 'p1', cantidad: 1 }], montoConfirmadoCOP: 20000,
      });
      expect(mesasService.abrirCuentaMesa).not.toHaveBeenCalled();
      expect(mesasService.agregarRondaACuenta).not.toHaveBeenCalled();
    });
    it('rechaza un carrito vacío antes de llamar a la función', async () => {
      await expect(enviarAutopedidoMesa({ ...input, items: [] })).rejects.toThrow();
      expect(enviar).not.toHaveBeenCalled();
    });
  });
});
