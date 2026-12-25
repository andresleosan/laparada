import { describe, expect, it } from 'vitest';
import {
  getAdminRouteMeta,
  getMobilePrimaryItems,
  getVisibleAdminNavigation,
  isAdminRouteActive,
} from '../adminNavigation';

describe('adminNavigation', () => {
  it('impide que un cajero reciba destinos exclusivos de administración o superadministración', () => {
    const groups = getVisibleAdminNavigation({ isAdmin: false, isSuperAdmin: false });
    const paths = groups.flatMap((group) => group.items.map((item) => item.path));

    expect(paths).toContain('/pos');
    expect(paths).toContain('/mesas');
    expect(paths).toContain('/pedidos');
    expect(paths).toContain('/domicilios');
    expect(paths).toContain('/repartidor');
    expect(paths).toContain('/cocina');
    expect(paths).toContain('/reservas');
    expect(paths).toContain('/clientes');
    expect(paths).not.toContain('/productos');
    expect(paths).not.toContain('/inventario');
    expect(paths).not.toContain('/ingenieria-menu');
    expect(paths).not.toContain('/bot');
    expect(paths).not.toContain('/admin-settings');
    expect(paths).not.toContain('/super-admin/negocios');
  });

  it.each([
    { isAdmin: false, isSuperAdmin: false, canConfigure: false, canManageSaaS: false },
    { isAdmin: true, isSuperAdmin: false, canConfigure: true, canManageSaaS: false },
    { isAdmin: false, isSuperAdmin: true, canConfigure: true, canManageSaaS: true },
    { isAdmin: true, isSuperAdmin: true, canConfigure: true, canManageSaaS: true },
  ])('filtra destinos de administración y superadministración correctamente: %j', (access) => {
    const paths = getVisibleAdminNavigation(access)
      .flatMap((group) => group.items.map((item) => item.path));

    expect(paths.includes('/super-admin/negocios')).toBe(access.canManageSaaS);
    expect(paths.includes('/transferencias')).toBe(access.canConfigure);
    expect(paths.includes('/admin-settings')).toBe(access.canConfigure);
  });

  it('separa las tareas de cocina y reparto de la caja también en escritorio', () => {
    for (const rol of [{isCook:true}, {isDelivery:true}]) {
      const paths = getVisibleAdminNavigation({ isAdmin:false, isSuperAdmin:false, ...rol })
        .flatMap(group => group.items.map(item=>item.path));
      expect(paths).not.toContain('/caja');
      expect(paths).not.toContain('/pos');
      expect(paths).not.toContain('/ventas');
      expect(paths).toContain(rol.isCook ? '/cocina' : '/repartidor');
    }
  });

  it('mantiene pocos destinos primarios en móvil y deja el resto para Más', () => {
    expect(getMobilePrimaryItems({ isAdmin: true, isSuperAdmin: false }).map((item) => item.path)).toEqual([
      '/admin',
      '/pos',
      '/pedidos',
      '/productos',
    ]);
    expect(getMobilePrimaryItems({ isAdmin: false, isSuperAdmin: false }).map((item) => item.path)).toEqual([
      '/admin',
      '/pos',
      '/pedidos',
      '/domicilios',
    ]);
    expect(getMobilePrimaryItems({ isAdmin: false, isSuperAdmin: false, isDelivery: true }).map((item) => item.path)).toEqual([
      '/repartidor',
    ]);
    expect(getMobilePrimaryItems({ isAdmin: false, isSuperAdmin: false, isCook: true }).map((item) => item.path)).toEqual([
      '/cocina',
      '/recetario',
      '/bpm',
    ]);
  });

  it('trata pedidos y whatsapp como dos rutas del mismo módulo', () => {
    expect(getAdminRouteMeta('/whatsapp')).toMatchObject({
      title: 'Pedidos',
      section: 'Operación',
    });
    expect(isAdminRouteActive('/whatsapp', '/pedidos')).toBe(true);
    expect(isAdminRouteActive('/pedidos', '/pedidos')).toBe(true);
    expect(isAdminRouteActive('/ventas', '/pedidos')).toBe(false);
  });

  it('reconoce el portal del repartidor y su alias /mis-entregas', () => {
    expect(getAdminRouteMeta('/repartidor')).toMatchObject({
      title: 'Portal Repartidor',
      section: 'Operación',
    });
    expect(getAdminRouteMeta('/mis-entregas')).toMatchObject({
      title: 'Portal Repartidor',
      section: 'Operación',
    });
    expect(isAdminRouteActive('/mis-entregas', '/repartidor')).toBe(true);
  });

  it('reconoce el directorio de clientes en el módulo de gestión', () => {
    expect(getAdminRouteMeta('/clientes')).toMatchObject({
      title: 'Directorio de Clientes',
      section: 'Gestión',
    });
    expect(isAdminRouteActive('/clientes', '/clientes')).toBe(true);
  });

  it('reconoce la pantalla de cocina KDS y su alias /kds', () => {
    expect(getAdminRouteMeta('/cocina')).toMatchObject({
      title: 'Pantalla de cocina (KDS)',
      section: 'Operación',
      badgeKey: 'cocina',
    });
    expect(getAdminRouteMeta('/kds')).toMatchObject({
      title: 'Pantalla de cocina (KDS)',
      section: 'Operación',
      badgeKey: 'cocina',
    });
    expect(isAdminRouteActive('/kds', '/cocina')).toBe(true);
  });

  it('reconoce el módulo de cumplimiento legal y sus aliases /permisos, /fumigacion y /carnets-manipulacion', () => {
    expect(getAdminRouteMeta('/cumplimiento')).toMatchObject({
      title: 'Cumplimiento Legal & Carnets',
      section: 'Operación',
    });
    expect(getAdminRouteMeta('/permisos')).toMatchObject({
      title: 'Cumplimiento Legal & Carnets',
      section: 'Operación',
    });
    expect(isAdminRouteActive('/fumigacion', '/cumplimiento')).toBe(true);
    expect(isAdminRouteActive('/carnets-manipulacion', '/cumplimiento')).toBe(true);
  });

  it('reconoce el módulo de mesas y salón con su alias /salon y badgeKey', () => {
    expect(getAdminRouteMeta('/mesas')).toMatchObject({
      title: 'Modo mesas y salón',
      section: 'Operación',
      badgeKey: 'mesas',
    });
    expect(getAdminRouteMeta('/salon')).toMatchObject({
      title: 'Modo mesas y salón',
      section: 'Operación',
      badgeKey: 'mesas',
    });
    expect(isAdminRouteActive('/salon', '/mesas')).toBe(true);
  });

  it('asigna badgeKey a domicilios para visualización en vivo', () => {
    expect(getAdminRouteMeta('/domicilios')).toMatchObject({
      title: 'Domicilios',
      section: 'Operación',
      badgeKey: 'domicilios',
    });
  });

  it('reconoce el módulo de personal y nómina con su alias /nomina en Gestión', () => {
    expect(getAdminRouteMeta('/personal')).toMatchObject({
      title: 'Personal, Turnos y Nómina',
      section: 'Gestión',
      access: 'admin',
    });
    expect(getAdminRouteMeta('/nomina')).toMatchObject({
      title: 'Personal, Turnos y Nómina',
      section: 'Gestión',
    });
    expect(isAdminRouteActive('/nomina', '/personal')).toBe(true);
  });

  it('reconoce el centro de auditoría y bitácora forense en Análisis con acceso exclusivo admin', () => {
    expect(getAdminRouteMeta('/auditoria')).toMatchObject({
      title: 'Auditoría y Bitácora Forense',
      section: 'Análisis',
      access: 'admin',
    });
    expect(getAdminRouteMeta('/seguridad')).toMatchObject({
      title: 'Auditoría y Bitácora Forense',
      section: 'Análisis',
    });
    expect(isAdminRouteActive('/seguridad', '/auditoria')).toBe(true);
    expect(isAdminRouteActive('/bitacora', '/auditoria')).toBe(true);
  });

  it('reconoce Ingeniería de Menú y sus alias en Análisis con acceso exclusivo admin', () => {
    expect(getAdminRouteMeta('/ingenieria-menu')).toMatchObject({
      title: 'Ingeniería de Menú & Costos',
      section: 'Análisis',
      access: 'admin',
    });
    expect(getAdminRouteMeta('/costos-menu')).toMatchObject({
      title: 'Ingeniería de Menú & Costos',
      section: 'Análisis',
    });
    expect(isAdminRouteActive('/costos-menu', '/ingenieria-menu')).toBe(true);
    expect(isAdminRouteActive('/matriz-bcg', '/ingenieria-menu')).toBe(true);
  });

  it('reconoce Inventario y sus alias /bodega, /produccion-cocina, /sub-recetas, /mermas y /desperdicios en Gestión', () => {
    expect(getAdminRouteMeta('/bodega')).toMatchObject({
      title: 'Inventario',
      section: 'Gestión',
      access: 'admin',
    });
    expect(getAdminRouteMeta('/produccion-cocina')).toMatchObject({
      title: 'Inventario',
      section: 'Gestión',
      access: 'admin',
    });
    expect(getAdminRouteMeta('/mermas')).toMatchObject({
      title: 'Inventario',
      section: 'Gestión',
      access: 'admin',
    });
    expect(isAdminRouteActive('/bodega', '/inventario')).toBe(true);
    expect(isAdminRouteActive('/produccion-cocina', '/inventario')).toBe(true);
    expect(isAdminRouteActive('/sub-recetas', '/inventario')).toBe(true);
    expect(isAdminRouteActive('/mermas', '/inventario')).toBe(true);
    expect(isAdminRouteActive('/desperdicios', '/inventario')).toBe(true);
    expect(isAdminRouteActive('/lotes', '/inventario')).toBe(true);
    expect(isAdminRouteActive('/vencimientos', '/inventario')).toBe(true);
    expect(isAdminRouteActive('/peps', '/inventario')).toBe(true);
    expect(isAdminRouteActive('/pronostico', '/inventario')).toBe(true);
    expect(isAdminRouteActive('/planificacion', '/inventario')).toBe(true);
    expect(isAdminRouteActive('/lista-mercado', '/inventario')).toBe(true);
  });

  it('reconoce el módulo de Cotizaciones y Catering con sus alias /catering y /eventos en Operación', () => {
    expect(getAdminRouteMeta('/cotizaciones')).toMatchObject({
      title: 'Cotizaciones y Catering',
      section: 'Operación',
    });
    expect(getAdminRouteMeta('/catering')).toMatchObject({
      title: 'Cotizaciones y Catering',
      section: 'Operación',
    });
    expect(getAdminRouteMeta('/eventos')).toMatchObject({
      title: 'Cotizaciones y Catering',
      section: 'Operación',
    });
    expect(isAdminRouteActive('/catering', '/cotizaciones')).toBe(true);
    expect(isAdminRouteActive('/eventos', '/cotizaciones')).toBe(true);
  });

  it('reconoce el módulo de Cartera y Cuentas Corrientes con sus alias en Gestión', () => {
    expect(getAdminRouteMeta('/cartera')).toMatchObject({
      title: 'Cartera y Cuentas Corrientes',
      section: 'Gestión',
    });
    expect(getAdminRouteMeta('/fiados')).toMatchObject({
      title: 'Cartera y Cuentas Corrientes',
      section: 'Gestión',
    });
    expect(isAdminRouteActive('/fiados', '/cartera')).toBe(true);
    expect(isAdminRouteActive('/cuentas-corrientes', '/cartera')).toBe(true);
    expect(isAdminRouteActive('/creditos', '/cartera')).toBe(true);
  });

  it('reconoce el módulo de Bonos, Prepago y Vales con sus alias en Gestión', () => {
    expect(getAdminRouteMeta('/bonos')).toMatchObject({
      title: 'Bonos, Prepago & Vales',
      section: 'Gestión',
    });
    expect(getAdminRouteMeta('/tarjetas-prepago')).toMatchObject({
      title: 'Bonos, Prepago & Vales',
      section: 'Gestión',
    });
    expect(isAdminRouteActive('/tarjetas-prepago', '/bonos')).toBe(true);
    expect(isAdminRouteActive('/vales', '/bonos')).toBe(true);
    expect(isAdminRouteActive('/gift-cards', '/bonos')).toBe(true);
  });

  it('reconoce el módulo de Tiqueteras y Planes de Almuerzos con sus alias en Gestión', () => {
    expect(getAdminRouteMeta('/tiqueteras')).toMatchObject({
      title: 'Tiqueteras y Planes de Almuerzos',
      shortTitle: 'Tiqueteras',
      section: 'Gestión',
    });
    expect(isAdminRouteActive('/planes-almuerzo', '/tiqueteras')).toBe(true);
    expect(isAdminRouteActive('/almuerzos-prepagados', '/tiqueteras')).toBe(true);
    expect(isAdminRouteActive('/comidas-prepagadas', '/tiqueteras')).toBe(true);
  });

  it('reconoce el módulo de Caja, Sangrías y Corte X con sus alias en Operación', () => {
    expect(getAdminRouteMeta('/caja')).toMatchObject({
      title: 'Caja, Sangrías y Corte X',
      section: 'Operación',
    });
    expect(getAdminRouteMeta('/corte-x')).toMatchObject({
      title: 'Caja, Sangrías y Corte X',
      section: 'Operación',
    });
    expect(isAdminRouteActive('/movimientos-caja', '/caja')).toBe(true);
    expect(isAdminRouteActive('/sangrias', '/caja')).toBe(true);
    expect(isAdminRouteActive('/corte-x', '/caja')).toBe(true);
  });

  it('reconoce el módulo de Bitácora Sanitaria BPM y sus alias en Operación', () => {
    expect(getAdminRouteMeta('/bpm')).toMatchObject({
      title: 'Bitácora Sanitaria BPM',
      shortTitle: 'BPM',
      section: 'Operación',
    });
    expect(getAdminRouteMeta('/sanidad')).toMatchObject({
      title: 'Bitácora Sanitaria BPM',
      section: 'Operación',
    });
    expect(isAdminRouteActive('/bpm', '/bpm')).toBe(true);
    expect(isAdminRouteActive('/sanidad', '/bpm')).toBe(true);
    expect(isAdminRouteActive('/temperaturas', '/bpm')).toBe(true);
    expect(isAdminRouteActive('/checklists', '/bpm')).toBe(true);
  });

  it('reconoce el módulo de Mantenimiento y Equipos con sus alias en Operación', () => {
    expect(getAdminRouteMeta('/mantenimiento')).toMatchObject({
      title: 'Mantenimiento y Equipos',
      shortTitle: 'Equipos',
      section: 'Operación',
    });
    expect(getAdminRouteMeta('/equipos')).toMatchObject({
      title: 'Mantenimiento y Equipos',
      section: 'Operación',
    });
    expect(isAdminRouteActive('/mantenimiento', '/mantenimiento')).toBe(true);
    expect(isAdminRouteActive('/equipos', '/mantenimiento')).toBe(true);
    expect(isAdminRouteActive('/activos', '/mantenimiento')).toBe(true);
    expect(isAdminRouteActive('/extintores', '/mantenimiento')).toBe(true);
  });

  it('reconoce el módulo de Reclamos, PQRS y Garantías con sus alias en Operación', () => {
    expect(getAdminRouteMeta('/reclamos')).toMatchObject({
      title: 'Reclamos, PQRS & Garantías',
      shortTitle: 'PQRS',
      section: 'Operación',
    });
    expect(getAdminRouteMeta('/pqrs')).toMatchObject({
      title: 'Reclamos, PQRS & Garantías',
      section: 'Operación',
    });
    expect(isAdminRouteActive('/reclamos', '/reclamos')).toBe(true);
    expect(isAdminRouteActive('/pqrs', '/reclamos')).toBe(true);
    expect(isAdminRouteActive('/garantias', '/reclamos')).toBe(true);
    expect(isAdminRouteActive('/incidentes', '/reclamos')).toBe(true);
  });

  it('reconoce Proveedores y sus alias de Comparador de Precios e Inflación de Bodega en Gestión', () => {
    expect(getAdminRouteMeta('/proveedores')).toMatchObject({
      title: 'Proveedores y Cuentas por Pagar',
      section: 'Gestión',
      access: 'admin',
    });
    expect(isAdminRouteActive('/comparador-precios', '/proveedores')).toBe(true);
    expect(isAdminRouteActive('/inflacion-bodega', '/proveedores')).toBe(true);
    expect(isAdminRouteActive('/precios-proveedores', '/proveedores')).toBe(true);
  });

  it('reconoce Control 86, Especiales del Día y Tablero TV como alias administrativos de /productos', () => {
    expect(getAdminRouteMeta('/control-86')).toMatchObject({
      path: '/productos',
      section: 'Gestión',
      access: 'admin',
    });
    expect(getAdminRouteMeta('/especiales')).toMatchObject({
      path: '/productos',
      section: 'Gestión',
      access: 'admin',
    });
    expect(getAdminRouteMeta('/tablero-tv')).toMatchObject({
      path: '/productos',
      section: 'Gestión',
      access: 'admin',
    });
    expect(getAdminRouteMeta('/menu-tv')).toMatchObject({
      path: '/productos',
      section: 'Gestión',
      access: 'admin',
    });
    expect(isAdminRouteActive('/control-86', '/productos')).toBe(true);
    expect(isAdminRouteActive('/especiales', '/productos')).toBe(true);
    expect(isAdminRouteActive('/tablero-tv', '/productos')).toBe(true);
    expect(isAdminRouteActive('/menu-tv', '/productos')).toBe(true);
  });

  it('reconoce los alias de tiempos de servicio, horas pico y rendimiento de cocina en Reportes', () => {
    expect(getAdminRouteMeta('/tiempos-servicio')).toMatchObject({
      path: '/reportes',
      section: 'Análisis',
    });
    expect(getAdminRouteMeta('/horas-pico')).toMatchObject({
      path: '/reportes',
      section: 'Análisis',
    });
    expect(getAdminRouteMeta('/rendimiento-cocina')).toMatchObject({
      path: '/reportes',
      section: 'Análisis',
    });
    expect(isAdminRouteActive('/tiempos-servicio', '/reportes')).toBe(true);
    expect(isAdminRouteActive('/horas-pico', '/reportes')).toBe(true);
    expect(isAdminRouteActive('/rendimiento-cocina', '/reportes')).toBe(true);
  });

  it('reconoce Recetario y Fichas SOP en Operación y sus alias para cocinero, cajero y admin', () => {
    expect(getAdminRouteMeta('/recetario')).toMatchObject({
      path: '/recetario',
      title: 'Recetario y Fichas SOP',
      shortTitle: 'Recetario',
      section: 'Operación',
    });
    expect(isAdminRouteActive('/fichas-tecnicas', '/recetario')).toBe(true);
    expect(isAdminRouteActive('/sop-cocina', '/recetario')).toBe(true);
    expect(isAdminRouteActive('/recetas-cocina', '/recetario')).toBe(true);

    const cookPaths = getVisibleAdminNavigation({
      isAdmin: false,
      isSuperAdmin: false,
      isCook: true,
    }).flatMap((g) => g.items.map((i) => i.path));
    expect(cookPaths).toContain('/recetario');
  });
});
