import { describe, expect, it } from 'vitest';
import { estadoCopia } from '../scripts/estado-copia.mjs';

const name = 'projects/laparada-26/databases/(default)';
const db = {
  name, uid: 'actual', locationId: 'us-east1',
  pointInTimeRecoveryEnablement: 'POINT_IN_TIME_RECOVERY_ENABLED',
  versionRetentionPeriod: '604800s', deleteProtectionState: 'DELETE_PROTECTION_ENABLED',
};
const inicio = '2026-12-25T04:23:23Z';
const plan = { name: name + '/backupSchedules/a', dailyRecurrence: {}, createTime: inicio, retention: '604800s' };
const copia = {
  name: 'projects/laparada-26/locations/us-east1/backups/primera',
  database: name, databaseUid: db.uid, state: 'READY',
  snapshotTime: '2026-12-25T07:00:00Z', expireTime: '2027-01-01T07:00:00Z',
};
const ahora = Date.parse('2026-12-25T10:00:00Z');
const comprobar = (backups: typeof copia[], fecha = ahora) => estadoCopia(db, [plan], { backups }, fecha);

describe('Control de la copia programada', () => {
  it('distingue protección activa, creación y disponibilidad real', () => {
    expect(estadoCopia(db, [plan], {}, ahora).estado).toBe('PENDIENTE');
    expect(comprobar([{ ...copia, state: 'CREATING' }]).estado).toBe('CREATING');
    expect(comprobar([copia]).estado).toBe('READY');
  });
  it('omite bases ajenas, recreadas y copias anteriores al calendario', () => {
    expect(comprobar([{ ...copia, database: 'otra' }, { ...copia, databaseUid: 'anterior' },
      { ...copia, snapshotTime: '2026-12-24T18:00:00Z' }]).estado).toBe('PENDIENTE');
  });
  it('selecciona la primera por fecha y señala el estado de la más reciente', () => {
    const otra = { ...copia, name: copia.name + 'b', state: 'CREATING', snapshotTime: '2026-12-26T07:00:00Z' };
    const resultado = comprobar([otra, copia], ahora + 86_400_000);
    expect(resultado.nombre).toBe(copia.name);
    expect(resultado.ultimoEstado).toBe('CREATING');
  });
  it('rechaza respuestas parciales, planes ambiguos o protección insuficiente', () => {
    expect(() => estadoCopia(db, [plan], { unreachable: ['us-east1'] }, ahora)).toThrow();
    expect(() => estadoCopia(db, [plan], { nextPageToken: 'x' }, ahora)).toThrow();
    expect(() => estadoCopia(db, [plan, plan], {}, ahora)).toThrow();
    expect(() => estadoCopia(db, [{ ...plan, retention: '86400s' }], {}, ahora)).toThrow();
    expect(() => estadoCopia({ ...db, versionRetentionPeriod: '3600s' }, [plan], {}, ahora)).toThrow();
  });
  it('no admite datos caducados ni metadatos incoherentes', () => {
    for (const cambio of [{ state: 'NOT_AVAILABLE' }, { expireTime: inicio }, { expireTime: 'fecha' },
      { name: 'otra' }, { snapshotTime: '2026-12-31T00:00:00Z' }]) {
      expect(() => comprobar([{ ...copia, ...cambio }])).toThrow();
    }
    expect(() => comprobar([], ahora + 3 * 86_400_000)).toThrow();
    expect(() => comprobar([copia], ahora + 3 * 86_400_000)).toThrow();
  });
});
