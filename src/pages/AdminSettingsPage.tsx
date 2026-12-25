// src/pages/AdminSettingsPage.tsx
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Settings,
  ArrowLeft,
  Users,
  UserPlus,
  Store,
  Loader2,
  ShoppingCart,
  ShieldCheck,
  Bike,
  ChefHat,
  Mail,
  Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { createToast } from '@/components/ui/Toast';
import { useNegocio } from '@/context/NegocioContext';
import {
  toggleUsuarioActivo,
  actualizarDatosNegocio,
} from '@/services/negociosService';
import { registrarUsuarioParaNegocio } from '@/services/staffService';
import { UsuarioNegocio } from '@/types/negocio';
import { EmptyState } from '@/components/ui/EmptyState';
import { consultarPreparacion } from '@/services/alistamientoService';
import { formularioNegocio, cambiosNegocio } from '@/utils/preferenciasNegocio';
import { AlistamientoNegocio } from '@/components/admin/AlistamientoNegocio';
import { NegocioQRCard } from '@/components/admin/NegocioQRCard';
import { HorariosDisponibilidadCard } from '@/components/admin/HorariosDisponibilidadCard';

export function AdminSettingsPage() {
  const { negocioActual } = useNegocio();
  return <ConfiguracionSede key={negocioActual.id} />;
}

function ConfiguracionSede() {
  const navigate = useNavigate();
  const { negocioActual, refrescarNegocio, usuarioNegocio } = useNegocio();

  const [tabActiva, setTabActiva] = useState<'usuarios' | 'negocio' | 'horarios'>('usuarios');

  // ================= ESTADOS DE USUARIOS DEL NEGOCIO =================
  const [revisionNegocio, setRevisionNegocio] = useState(0);
  const [estado, setEstado] = useState<Awaited<ReturnType<typeof consultarPreparacion>>>();
  const [cargando, setCargando] = useState(true);
  const [editandoUid, setEditandoUid] = useState('');
  const usuarios = estado?.usuarios;
  const datos = estado?.negocio;
  const recargar = () => setRevisionNegocio(r => r + 1);
  const [modalCrearUsuario, setModalCrearUsuario] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoEmail, setNuevoEmail] = useState('');
  const [nuevoPassword, setNuevoPassword] = useState('');
  const [nuevoRol, setNuevoRol] = useState<'admin' | 'cajero' | 'domiciliario' | 'cocinero'>('cajero');
  const [guardandoUsuario, setGuardandoUsuario] = useState(false);

  // ================= ESTADOS DE DATOS DEL NEGOCIO =================
  const [edicion, setEdicion] = useState<Partial<ReturnType<typeof formularioNegocio>>>({});
  const guardado = formularioNegocio(datos);
  const form = { ...guardado, ...edicion };
  const nombreSede = guardado.nombre || negocioActual.id;
  const [guardandoNegocio, setGuardandoNegocio] = useState(false);
  const actualizar = (campos: typeof edicion) => setEdicion(prev => ({ ...prev, ...campos }));

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    consultarPreparacion(negocioActual.id)
      .then(resultado => { if (vigente) setEstado(resultado); })
      .catch(() => { if (vigente) setEstado(undefined); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [negocioActual.id, revisionNegocio]);

  const refrescarSede = async () => {
    recargar();
    try {
      await refrescarNegocio();
    } catch {
      createToast('Se guardaron los datos. Vuelve a cargar la sede para ver los cambios.', 'info');
    }
  };

  // Handler: Crear nuevo usuario para el negocio
  const handleCrearUsuario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevoNombre.trim() || !nuevoEmail.trim() || !nuevoPassword.trim()) {
      createToast('Por favor completa todos los campos', 'error');
      return;
    }

    if (nuevoPassword.length < 10 || !/[A-Za-z]/.test(nuevoPassword) || !/\d/.test(nuevoPassword)) {
      createToast('La contraseña debe tener al menos 10 caracteres, letras y números', 'error');
      return;
    }

    setGuardandoUsuario(true);
    try {
      await registrarUsuarioParaNegocio({
        negocioId: negocioActual.id,
        nombre: nuevoNombre.trim(),
        email: nuevoEmail.trim(),
        password: nuevoPassword,
        rol: nuevoRol,
      });

      createToast('Usuario creado exitosamente', 'success');
      setModalCrearUsuario(false);
      setNuevoNombre('');
      setNuevoEmail('');
      setNuevoPassword('');
      setNuevoRol('cajero');
      recargar();
    } catch (err: unknown) {
      createToast(err instanceof Error ? err.message : 'Error al crear usuario', 'error');
    } finally {
      setGuardandoUsuario(false);
    }
  };

  // Handler: Cambiar estado de usuario (Activo / Inactivo)
  const handleToggleUsuario = async (u: UsuarioNegocio) => {
    if (u.negocioId !== negocioActual.id || u.uid === usuarioNegocio?.uid || editandoUid || cargando) return;
    setEditandoUid(u.uid);
    try {
      await toggleUsuarioActivo(u.uid, !u.activo);
      createToast(`Usuario ${!u.activo ? 'activado' : 'desactivado'}`, 'success');
      recargar();
    } catch (err) {
      console.error('Error:', err);
      createToast('Error al actualizar estado del usuario', 'error');
    } finally {
      setEditandoUid('');
    }
  };

  // Handler: Guardar datos del negocio
  const handleGuardarNegocio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!datos || cargando || guardandoNegocio) return;
    setGuardandoNegocio(true);
    try {
      const cambios = cambiosNegocio(datos, form);
      if (!Object.keys(cambios).length) {
        createToast('No hay cambios para guardar.', 'info');
        return;
      }
      await actualizarDatosNegocio(negocioActual.id, cambios);
      setEdicion({});
      createToast('Datos del negocio actualizados', 'success');
      await refrescarSede();
    } catch (error) {
      createToast(error instanceof Error && !('code' in error) ? error.message : 'No se pudieron guardar los datos.', 'error');
    } finally {
      setGuardandoNegocio(false);
    }
  };

  return (
    <div className="min-h-screen bg-base-dark pb-28 pt-6 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header */}
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-neutral-800 transition-colors"
            title="Volver"
            aria-label="Volver al dashboard"
          >
            <ArrowLeft size={20} className="text-neutral-400" />
          </button>
          <div className="min-w-0">
            <h1 className="flex min-w-0 items-start gap-2 text-2xl font-black text-white font-display sm:text-3xl">
              <Settings size={28} className="shrink-0 text-amber-400" aria-hidden="true" />
              <span className="min-w-0 break-words">Configuración &amp; Equipo</span>
            </h1>
            <p className="text-xs sm:text-sm text-neutral-400 mt-0.5">
              Administra los usuarios de tu negocio ({nombreSede}) y la seguridad del sistema.
            </p>
          </div>
        </div>

        <AlistamientoNegocio
          controles={estado?.controles}
          cargando={cargando}
          actualizar={recargar}
          abrirSeccion={seccion => {
            setTabActiva(seccion);
            requestAnimationFrame(() => document.getElementById('secciones-negocio')?.scrollIntoView({ block: 'start' }));
          }}
        />

        {/* Selector de Pestañas */}
        <div id="secciones-negocio" className="grid grid-cols-3 gap-2 rounded-2xl border border-neutral-800 bg-neutral-900 p-1 text-xs" role="group" aria-label="Sección de configuración">
          <button
            type="button"
            onClick={() => setTabActiva('usuarios')}
            aria-pressed={tabActiva === 'usuarios'}
            className={`min-w-0 px-2 sm:px-4 py-2.5 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${
              tabActiva === 'usuarios'
                ? 'bg-amber-500 text-neutral-950 shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Users size={15} />
            <span className="sm:hidden">Equipo {usuarios && !cargando ? '(' + usuarios.length + ')' : ''}</span>
            <span className="hidden sm:inline">Equipo &amp; Usuarios {usuarios && !cargando ? '(' + usuarios.length + ')' : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => setTabActiva('negocio')}
            aria-pressed={tabActiva === 'negocio'}
            className={`min-w-0 px-2 sm:px-4 py-2.5 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${
              tabActiva === 'negocio'
                ? 'bg-amber-500 text-neutral-950 shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Store size={15} />
            <span className="sm:hidden">Negocio</span>
            <span className="hidden sm:inline">Datos del Negocio</span>
          </button>

          <button
            type="button"
            onClick={() => setTabActiva('horarios')}
            aria-pressed={tabActiva === 'horarios'}
            className={`min-w-0 px-2 sm:px-4 py-2.5 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${
              tabActiva === 'horarios'
                ? 'bg-amber-500 text-neutral-950 shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Clock size={15} />
            <span className="sm:hidden">Horarios</span>
            <span className="hidden sm:inline">Horarios &amp; Cocina</span>
          </button>

        </div>

        {/* PESTAÑA 1: EQUIPO & USUARIOS */}
        {tabActiva === 'usuarios' && (
          <div className="space-y-4">
            <div className="flex flex-col items-start justify-between gap-3 rounded-3xl border border-neutral-800 bg-neutral-900 p-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <Users size={18} className="text-amber-400" />
                  Operadores de {nombreSede}
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Crea cuentas adicionales para administradores o cajeros de tu negocio.
                </p>
              </div>

              <Button
                variant="primary"
                disabled={!usuarios || cargando}
                onClick={() => setModalCrearUsuario(true)}
                className="flex w-full items-center gap-1.5 bg-amber-500 text-xs font-bold text-neutral-950 hover:bg-amber-400 sm:w-auto"
              >
                <UserPlus size={15} />
                <span>Crear Usuario</span>
              </Button>
            </div>

            {/* Modal para Crear Usuario */}
            <Modal
              isOpen={modalCrearUsuario}
              onClose={() => {
                if (!guardandoUsuario) setModalCrearUsuario(false);
              }}
              title={`Nuevo usuario · ${negocioActual.nombre}`}
            >
                  <form onSubmit={handleCrearUsuario} className="space-y-3">
                    <Input
                      label="Nombre Completo *"
                      value={nuevoNombre}
                      onChange={(e) => setNuevoNombre(e.target.value)}
                      placeholder="Ej: Daniel Gómez"
                      required
                    />

                    <Input
                      label="Correo Electrónico *"
                      type="email"
                      value={nuevoEmail}
                      onChange={(e) => setNuevoEmail(e.target.value)}
                      placeholder="cajero@elpunto.com"
                      required
                    />

                    <Input
                      label="Contraseña de Acceso *"
                      type="password"
                      value={nuevoPassword}
                      onChange={(e) => setNuevoPassword(e.target.value)}
                      placeholder="Mínimo 10 caracteres, letras y números"
                      minLength={10}
                      required
                    />

                    <fieldset className="space-y-1">
                      <legend className="text-xs font-semibold text-neutral-300">Rol del usuario</legend>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setNuevoRol('cajero')}
                          aria-pressed={nuevoRol === 'cajero'}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                            nuevoRol === 'cajero'
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                              : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                          }`}
                        >
                          <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                          <span>Cajero / POS</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setNuevoRol('admin')}
                          aria-pressed={nuevoRol === 'admin'}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                            nuevoRol === 'admin'
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                              : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                          }`}
                        >
                          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                          <span>Administrador</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setNuevoRol('domiciliario')}
                          aria-pressed={nuevoRol === 'domiciliario'}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                            nuevoRol === 'domiciliario'
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                              : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                          }`}
                        >
                          <Bike className="h-4 w-4" aria-hidden="true" />
                          <span>Domiciliario</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setNuevoRol('cocinero')}
                          aria-pressed={nuevoRol === 'cocinero'}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                            nuevoRol === 'cocinero'
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                              : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                          }`}
                        >
                          <ChefHat className="h-4 w-4" aria-hidden="true" />
                          <span>Cocinero / KDS</span>
                        </button>
                      </div>
                    </fieldset>

                    <div className="flex gap-2 pt-3">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setModalCrearUsuario(false)}
                        className="flex-1 text-xs"
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        loading={guardandoUsuario}
                        disabled={guardandoUsuario}
                        className="flex-1 text-xs font-bold bg-amber-500 text-neutral-950 hover:bg-amber-400"
                      >
                        Guardar Usuario
                      </Button>
                    </div>
                  </form>
            </Modal>

            {/* Listado de Usuarios */}
            {cargando ? (
              <div className="text-center py-10 text-neutral-400">
                <Loader2 size={24} className="animate-spin mx-auto mb-2" />
                <span className="text-xs">Cargando equipo...</span>
              </div>
            ) : !usuarios ? (
              <EmptyState title="No se pudo consultar el equipo" action={{ label: 'Reintentar', onClick: recargar }} />
            ) : usuarios.length === 0 ? (
              <div className="p-8 text-center bg-neutral-900 rounded-3xl border border-neutral-800 text-neutral-400 space-y-2">
                <Users size={32} className="mx-auto text-neutral-600 mb-1" />
                <p className="font-semibold text-white text-xs">No hay usuarios adicionales creados</p>
                <p className="text-[11px] text-neutral-500">
                  Haz clic en "Crear Usuario" para añadir un cajero o segundo administrador a tu negocio.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {usuarios.map((u) => (
                  <div
                    key={u.uid}
                    className="p-4 bg-neutral-900 rounded-2xl border border-neutral-800 flex items-center justify-between gap-3 shadow-md"
                  >
                    <div className="flex items-center gap-3 truncate">
                      <div className="w-10 h-10 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-center font-bold text-amber-400 text-sm shrink-0">
                        {u.nombre.charAt(0).toUpperCase() || '?'}
                      </div>
                      <div className="truncate">
                        <h4 className="font-bold text-xs text-white truncate">{u.nombre || 'Sin nombre'}</h4>
                        <p className="text-[11px] text-neutral-400 truncate">{u.email}</p>
                        <span className="inline-block mt-0.5 text-[9px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-neutral-800 text-amber-400 font-extrabold border border-neutral-700">
                          {u.rol || 'Sin rol'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(editandoUid) || usuarioNegocio?.uid === u.uid}
                      aria-label={(u.activo ? 'Desactivar ' : 'Activar ') + (u.nombre || u.email || 'usuario')}
                      onClick={() => handleToggleUsuario(u)}
                      className={`min-h-11 text-xs px-2.5 py-1 rounded-lg font-bold transition-colors disabled:opacity-60 ${
                        u.activo
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30'
                          : 'bg-neutral-800 text-neutral-500 border border-neutral-700 hover:bg-emerald-500/10 hover:text-emerald-400'
                      }`}
                      title="Haz clic para cambiar estado"
                    >
                      {u.activo ? 'Activo' : 'Inactivo'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PESTAÑA 2: DATOS DEL NEGOCIO */}
        {tabActiva !== 'usuarios' && !datos && (cargando
          ? <p role="status" className="p-5 text-neutral-300">Consultando los datos de la sede…</p>
          : <EmptyState title={datos === null ? 'No se encontró la sede' : 'No se pudo consultar la sede'}
              description="Confirma el negocio activo antes de editar sus datos."
              action={{ label: 'Reintentar', onClick: recargar }} />)}
        {tabActiva === 'negocio' && datos && (
          <div className="space-y-6">
            {guardado.nombre && <NegocioQRCard negocio={{ ...negocioActual, nombre: guardado.nombre, telefono: guardado.telefono }} />}

            <Card className="p-6 bg-neutral-900 border border-neutral-800 rounded-3xl">
              <form onSubmit={handleGuardarNegocio} noValidate>
                <fieldset className="min-w-0 space-y-4" disabled={guardandoNegocio || cargando}>
                <div className="flex items-center gap-2 pb-2 border-b border-neutral-800">
                  <Store size={20} className="text-amber-400" />
                  <h3 className="font-bold text-white text-base">Información de {nombreSede}</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Nombre del Negocio"
                    value={form.nombre}
                    onChange={(e) => actualizar({ nombre: e.target.value })}
                  />
                  <Input
                    label="Teléfono de contacto"
                    type="tel"
                    value={form.telefono}
                    onChange={(e) => actualizar({ telefono: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Ciudad"
                    value={form.ciudad}
                    onChange={(e) => actualizar({ ciudad: e.target.value })}
                  />
                  <Input
                    label="Dirección"
                    value={form.direccion}
                    onChange={(e) => actualizar({ direccion: e.target.value })}
                  />
                </div>

                {/* Preferencias de Notificaciones por Correo */}
                <div className="pt-4 border-t border-neutral-800 space-y-3">
                  <div className="flex items-center gap-2">
                    <Mail size={18} className="text-amber-400" />
                    <h4 className="font-bold text-white text-sm">Resumen Diario y Notificaciones</h4>
                  </div>
                  
                  <div className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3">
                    <label className="block text-sm text-white">
                      Resumen diario por correo
                      <select className="mt-2 block min-h-11 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3"
                        value={form.recibirResumenDiarioEmail === undefined ? '' : String(form.recibirResumenDiarioEmail)}
                        onChange={e => actualizar({ recibirResumenDiarioEmail: e.target.value === 'true' })}>
                        {guardado.recibirResumenDiarioEmail === undefined && <option value="" disabled>Sin preferencia guardada</option>}
                        <option value="true">Recibir el resumen</option>
                        <option value="false">No recibir el resumen</option>
                      </select>
                    </label>
                    {form.recibirResumenDiarioEmail === undefined && (
                      <p className="text-xs text-neutral-300">
                        El envío puede seguir activo por defecto. Guardar el contacto conserva la preferencia y el destinatario actuales.
                      </p>
                    )}
                    {form.recibirResumenDiarioEmail === true && (
                      <Input label="Correo del resumen diario" type="email" autoComplete="off"
                        value={form.emailNotificacionesResumen}
                        onChange={e => actualizar({ emailNotificacionesResumen: e.target.value })}
                        placeholder="Escribe el correo autorizado"
                      />
                    )}
                  </div>
                </div>

                <div className="pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    loading={guardandoNegocio}
                    disabled={guardandoNegocio || cargando || !Object.keys(edicion).length}
                    className="text-xs font-bold bg-amber-500 text-neutral-950 hover:bg-amber-400"
                  >
                    Guardar Cambios del Negocio
                  </Button>
                </div>
                </fieldset>
              </form>
            </Card>
          </div>
        )}

        {/* PESTAÑA 3: HORARIOS Y DISPONIBILIDAD */}
        {tabActiva === 'horarios' && datos && (
          <HorariosDisponibilidadCard
            negocioId={negocioActual.id}
            configInicial={datos.configHorarios}
            onGuardado={refrescarSede}
          />
        )}

      </div>
    </div>
  );
}

export default AdminSettingsPage;
