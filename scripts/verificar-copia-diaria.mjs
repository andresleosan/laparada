// Solo lectura. No crea restauraciones ni descarga documentos.
import firebase from 'firebase-tools';
import { estadoCopia } from './estado-copia.mjs';

firebase.logger.logger.silent = true;
const opciones = { project: 'laparada-26', nonInteractive: true };
const api = firebase.firestore;
try {
  if (process.env.FIRESTORE_EMULATOR_HOST) throw Error('Ejecuta este control fuera del emulador.');
  const db = await api.databases.get('(default)', { ...opciones });
  const programas = await api.backups.schedules.list({ ...opciones, database: '(default)' });
  const resultado = await api.backups.list({ ...opciones, location: 'us-east1' });
  const estado = estadoCopia(db, programas, resultado);
  if (estado.nombre) {
    const detalle = await api.backups.get(estado.nombre, { ...opciones });
    const control = estadoCopia(db, programas, {
      backups: resultado.backups.map(b => b.name === estado.nombre ? detalle : b),
    });
    if (control.nombre !== estado.nombre || control.instantanea !== estado.instantanea ||
        control.estado !== estado.estado || control.vence !== estado.vence) {
      throw Error('El detalle cambió durante la lectura. Repetir la consulta.');
    }
  }
  console.log(JSON.stringify(estado, null, 2));
  if (estado.estado !== 'READY' || estado.ultimoEstado !== 'READY') process.exitCode = 2;
} catch (e) {
  console.error(e.name === 'FirebaseError' ? 'Revisa el acceso de Firebase CLI y la conexión a Firestore.' : e.message);
  process.exitCode = 1;
}
