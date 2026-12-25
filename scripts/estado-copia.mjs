// El recurso Backup no indica el ID del calendario. Una segunda frecuencia exige revisión manual.
const proyecto = 'projects/laparada-26';
const base = proyecto + '/databases/(default)';
const region = 'us-east1';
const ruta = proyecto + '/locations/' + region + '/backups/';
const dia = 86_400_000;

export function estadoCopia(db, programas, resultado, ahora = Date.now()) {
  if (db.name !== base || !db.uid || db.locationId !== region) throw Error('Base o región inesperada.');
  if (db.pointInTimeRecoveryEnablement !== 'POINT_IN_TIME_RECOVERY_ENABLED' ||
      db.versionRetentionPeriod !== '604800s' || db.deleteProtectionState !== 'DELETE_PROTECTION_ENABLED') {
    throw Error('Revisar recuperación puntual, retención o protección contra borrado.');
  }
  const [diaria] = programas;
  const inicio = Date.parse(diaria?.createTime);
  if (programas.length !== 1 || !diaria?.dailyRecurrence ||
      !diaria.name?.startsWith(base + '/backupSchedules/') || diaria.retention !== '604800s' ||
      !Number.isFinite(inicio) || inicio > ahora) {
    throw Error('Se requiere revisar el calendario diario y los siete días de retención.');
  }
  if (!resultado || resultado.unreachable?.length || resultado.nextPageToken) {
    throw Error('Listado incompleto o ubicación inaccesible. No se puede verificar la primera copia.');
  }
  const resumen = { base, region, programadaDesde: diaria.createTime, retencionDias: 7,
    consulta: new Date(ahora).toISOString(), recuperacionPuntual: true, proteccionBorrado: true };
  const candidatas = (resultado.backups ?? []).filter(b => b.database === base && b.databaseUid === db.uid)
    .filter(b => {
      if (!b.name?.startsWith(ruta) || !b.name.slice(ruta.length) || !Number.isFinite(Date.parse(b.snapshotTime))) {
        throw Error('Faltan región, nombre o fecha en los metadatos de la copia.');
      }
      return Date.parse(b.snapshotTime) >= inicio;
    }).sort((a, b) => Date.parse(a.snapshotTime) - Date.parse(b.snapshotTime));
  if (!candidatas.length) {
    if (ahora - inicio > 2 * dia) throw Error('Sin copias en 48 h. Revisar el servicio.');
    return { ...resumen, estado: 'PENDIENTE' };
  }
  const primera = candidatas[0];
  const ultima = candidatas.at(-1);
  for (const copia of new Set([primera, ultima])) {
    const fecha = Date.parse(copia.snapshotTime);
    if (fecha > ahora || !['CREATING', 'READY'].includes(copia.state)) {
      throw Error('Estado o fecha de la copia no válidos. Revisar en Firestore.');
    }
    const caduca = Date.parse(copia.expireTime);
    if (copia.state === 'READY' && (!(caduca > ahora) || Math.abs(caduca - fecha - 7 * dia) > dia)) {
      throw Error('Vencimiento ausente, vencido o incompatible con el calendario diario.');
    }
  }
  if (ahora - Date.parse(ultima.snapshotTime) > 2 * dia) throw Error('Sin copias recientes en 48 h.');
  return { ...resumen, estado: primera.state, nombre: primera.name,
    instantanea: primera.snapshotTime, vence: primera.expireTime, copias: candidatas.length,
    ultimaInstantanea: ultima.snapshotTime, ultimoEstado: ultima.state };
}
