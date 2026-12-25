# La Parada — Registro de Tareas de Producción & Matriz de Esfuerzo (TASKS.md)

Este documento sincroniza el progreso del proyecto con el comando `/avanzar` y establece el nivel óptimo de modelo y razonamiento para maximizar la eficiencia de tokens y precisión técnica.

---

## Matriz de 6 Niveles de Modelo y Esfuerzo (3.8 Flash + Argon)

Cada tarea pendiente debe estar clasificada con exactamente uno de estos 6 niveles:

1. **`3.8 Flash (Low)`**: Tareas mecánicas, de higiene, textos, normalización de saltos de línea (LF), documentación simple.
2. **`3.8 Flash (Medium)`**: Componentes modulares aislados, utilidades puras y sus pruebas unitarias en Vitest.
3. **`3.8 Flash (High)`**: Vistas interactivas completas, pantallas táctiles KDS/POS con estado rico y múltiples componentes.
4. **`Argon (Low)`**: Contratos de datos TypeScript (`src/types/`), sincronización tipada frontend-backend, optimización de bundles.
5. **`Argon (Medium)`**: Lógica de negocio crítica, cálculos financieros, inventario atómico, auditoría, reglas de seguridad Firestore.
6. **`Argon (High)`**: Arquitectura core profunda, subsistemas nuevos completos, boundaries de sincronización offline masivos.

---

## Tareas Completadas Recientes

- [x] **Tarea 24 — Módulo de Descuentos Comerciales, Cortesías de la Casa (100%) y Auditoría:** `Argon (Medium)`
- [x] **Tarea 25 — Módulo de Anulación y Cancelación Controlada de Ventas con Auditoría:** `Argon (Medium)`
- [x] **Tarea 26 — Rediseño Ergonómico del Menú y Navegación de La Parada POS (Patrón Toast POS / Square Rail):** `3.8 Flash (High)`
- [x] **Tarea 27 — Módulo de Traslado y Reasignación de Mesas (Cambio de Mesa) y Unión / Fusión de Cuentas en Salón (`/mesas`):** `Argon (Medium)`
- [x] **Tarea 28 — Kardex Contable de Inventario, Registro Detallado de Movimientos (Entradas, Salidas, Ajustes de Merma) y Exportación a Excel (CSV) en `/inventario`:** `Argon (Medium)`
- [x] **Tarea 29 — Centro de Analítica Financiera, Estado de Resultados (P&L: Ingresos, Costo de Insumos CMV, Mermas y Gastos Operativos), Margen de Utilidad Neta y Exportación Contable en `/reportes`:** `Argon (Medium)`
- [x] **Tarea 30 — Módulo de Proveedores y Cuentas por Pagar (Compras a Crédito / Plazos), Registro de Facturas de Compra y Programación de Pagos en `/proveedores`:** `Argon (Medium)`
- [x] **Tarea 31 — Módulo de Control de Turnos de Personal, Distribución de Propinas del Equipo, Registro de Vales/Adelantos y Liquidación de Nómina Operativa en `/personal`:** `Argon (Medium)`
- [x] **Tarea 32 — Centro de Fidelización VIP, Tarjeta Digital de Sellos/Recompensas por Visita, Detección de Clientes en Riesgo de Inactividad y Campañas Directas por WhatsApp en `/clientes` y `/pos`:** `3.8 Flash (High)`
- [x] **Tarea 33 — Modo Kiosco de Autoservicio / Terminal Táctil para Clientes (`/kiosco`), Personalización de Pedido, Emisión de Ticket de Turno para Pago en Caja y Pantalla de Llamador de Pedidos en Salón (`/turnos`):** `3.8 Flash (High)`

---

## Próximas Tareas Pendientes (`[ ]`)

- [x] **Tarea 34 — Centro de Auditoría y Bitácora de Seguridad Operativa (Log Inmutable de Anulaciones de Venta, Cortesías/Descuentos, Ajustes de Merma en Inventario, Cancelaciones de Comandas y Accesos de Personal) con Filtros Forenses y Exportación Contable en `/auditoria`:** `Argon (Medium)`
- [x] **Tarea 35 — Módulo de Gestión de Meseros y Asignación de Comandas en Salón (Desempeño Operativo, Ticket Promedio por Mesero, Comisiones/Incentivos y Liquidación de Propinas por Mesero) en `/meseros` y `/mesas`:** `Argon (Medium)`
- [x] **Tarea 36 — Módulo de Promociones Automatizadas, Happy Hour (Descuentos Dinámicos por Franja Horaria y Día de la Semana: 2x1, % OFF en Categorías) y Cupones Digitales con Código QR para Mostrador POS y Storefront Web en `/promociones` y `/pos`:** `3.8 Flash (High)`
- [x] **Tarea 37 — Centro de Notificaciones Operativas en Tiempo Real, Bandeja de Alertas Gastronómicas y Campana Flotante en Cabecera (Alertas Web Audio Diferenciadas por Urgencia, Filtro por Módulos: Pedidos Web/Kiosco, Comandas Demoradas en Cocina, Stock Mínimo en Bodega y Llamados de Meseros en Salón) en `/notificaciones` y Header:** `3.8 Flash (High)`
- [x] **Tarea 38 — Módulo de Configuración Fiscal, Impoconsumo (INC 8% / IVA), Rangos Consecutivos DIAN de Documento Equivalente POS, Comprobante Z Diario de Corte y Alerta de Vencimiento de Resolución en `/facturacion` y `/pos`:** `Argon (Medium)`
- [x] **Tarea 39 — Módulo de Conciliación Contable, Libro Fiscal de Operaciones Diarias (Art. 616 del E.T.), Consolidado Tributario para Declaración de Impoconsumo (Formulario 310 / IVA) y Exportación Parametrizada para Software Contable (Siigo, World Office, Helisa) en `/contabilidad` y `/reportes`:** `Argon (Medium)`
- [x] **Tarea 40 — Centro de Satisfacción del Cliente y Calificación Post-Venta (NPS 1-5 Estrellas, Encuesta Móvil a 1 Toque para Comensal en Mesa y Domicilio, Evaluación de Calidad de Comida y Servicio, Alerta de Quejas al Administrador y Redirección a Google Reviews para 5 Estrellas) en `/satisfaccion` y `/clientes`:** `3.8 Flash (High)`
- [x] **Tarea 41 — Menú Digital Interactivo en Mesa con Código QR por Mesa (`/mesa/:slug/:numeroMesa`), Llamado de Mesero / Asistencia en Salón, Solicitud de Pre-Cuenta desde el Móvil del Comensal y Autopedido Directo (Self-Ordering Opcional a la Comanda de Mesa) en `/mesas` y Storefront:** `3.8 Flash (High)`

---

## Próximas Tareas Pendientes (`[ ]`)

- [x] **Tarea 42 — Módulo de Lista de Espera Inteligente y Walk-ins en Salón (Gestión de Comensales en Puerta, Estimación Dinámica de Tiempo de Espera según Ocupación de Mesas, Asignación Directa al Desocupar y Llamado Automatizado por WhatsApp "Tu Mesa Está Lista") en `/espera` y `/mesas`:** `3.8 Flash (High)`
- [x] **Tarea 43 — Reportes Históricos y Analítica de Tandas de Vitrina + Rentabilidad por Producto (Historial de Tandas Cerradas, Tasa de Merma, Top Productos de Vitrina y Exportación CSV) en `/tandas` y `/reportes`:** `3.8 Flash (High)`

---

## Próximas Tareas Pendientes (`[ ]`)

- [x] **Tarea 44 — Centro de Control de Costos, Ingeniería de Menú (Matriz BCG Gastronómica: Platos Estrella, Caballos de Batalla, Rompecabezas y Perros) y Simulador de Precios Sugeridos según Food Cost Objetivo en `/ingenieria-menu` y `/productos`:** `3.8 Flash (High)`
- [x] **Tarea 45 — Módulo de Órdenes de Compra Inteligentes a Proveedores y Conteo Físico Rápido de Bodega (Sugerencia Automática por Quiebre de Stock Mínimo, Envío Directo por WhatsApp y Recepción en 1 Clic al Kardex con Actualización de Costo Unitario) en `/proveedores` y `/inventario`:** `Argon (Medium)`
- [x] **Tarea 46 — Centro de Metas Comerciales, Presupuesto Operativo Mensual, Punto de Equilibrio (Break-Even Point) en Tiempo Real y Alertas de Desviación de Gastos en `/reportes` y `/dashboard`:** `3.8 Flash (High)`
- [x] **Tarea 47 — Sincronización y Despliegue Integral a Producción (`laparada-26`: Reglas Firestore, Índices Compuestos, Storage Rules, Cloud Functions y Frontend Cloudflare Pages) + Suite E2E Expandida con Playwright:** `Argon (Medium)`
- [x] **Tarea 48 — Auditoría y Endurecimiento de Seguridad Multi-Tenant, Reglas de Menú QR en Salón (`firestore.rules`) y Tipado Estricto TypeScript:** `Argon (Medium)`
- [x] **Tarea 49 — Centro de Despacho Logístico de Domicilios, Tarifario de Zonas/Barrios de Cobertura, Asignación de Repartidores, Semáforo SLA en Vivo y Exportación Contable en `/domicilios` y `/pos`:** `Argon (Medium)`
- [x] **Tarea 50 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore de Salón QR y Zonas de Domicilio, Cloud Functions y Frontend Cloudflare Pages) + Pruebas E2E de Despacho Logístico con Playwright:** `Argon (Medium)`
- [x] **Tarea 51 — Módulo de Combos Personalizables y "Arma tu Combo" con Grupos de Elección (Selección de Bebida, Acompañamiento y Salsas con Recálculo Automático de Escandallo e Inventario) en `/productos`, `/pos` y Storefront:** `3.8 Flash (High)`
- [x] **Tarea 52 — Sincronización y Despliegue a Producción (`laparada-26`: Frontend Cloudflare Pages con Combos Personalizables y Escandallo Dinámico) + Pruebas E2E de "Arma tu Combo" con Playwright:** `Argon (Medium)`
- [x] **Tarea 53 — Módulo de Libro de Reservas con Mapa de Mesas, Anticipos Offline por Transferencia y Confirmación Recordatoria por WhatsApp + Integración de Combos Personalizables en Kiosco (`/reservas`, `/mesas` y `/kiosco`):** `3.8 Flash (High)`
- [x] **Tarea 54 — Sincronización y Despliegue a Producción (`laparada-26`: Frontend Cloudflare Pages con Libro de Reservas, Mapa de Mesas, Anticipos Offline y Combos Personalizables en Kiosco) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 55 — Módulo de Gestión de Producción de Cocina, Sub-Recetas / Preparaciones Base (Salsas de la Casa, Carnes Marinadas, Masas de Tequeños/Pancerotis) con Conversión Automática de Insumos Primarios a Lotes Preparados en Bodega y Kardex en `/inventario` y `/productos`:** `Argon (Medium)`
- [x] **Tarea 56 — Sincronización y Despliegue a Producción (`laparada-26`: Frontend Cloudflare Pages con Producción de Lotes y Sub-Recetas en Bodega) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 57 — Módulo de Control de Mermas Operativas, Desperdicios de Cocina y Devoluciones de Producto con Impacto en P&L, Auditoría Forense y Alerta de Umbral de Merma en `/inventario`, `/cocina` y `/reportes`:** `Argon (Medium)`
- [x] **Tarea 58 — Sincronización y Despliegue a Producción (`laparada-26`: Frontend Cloudflare Pages con Control de Mermas Operativas, Desperdicios de Cocina, Devoluciones por Escandallo y Alerta de Umbral en P&L) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 59 — Módulo de Cotizaciones Comerciales, Eventos Corporativos y Catering (Armador de Propuestas para Empresas y Fiestas, Simulador de Costo de Insumos y Margen del Evento, Registro de Anticipo Offline por Transferencia, Conversión Atómica a Venta/Comanda de Cocina en 1 Clic y Exportación/Envío Formal por WhatsApp) en `/cotizaciones` y `/pos`:** `Argon (Medium)`
- [x] **Tarea 60 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore e Índices Compuestos de `/cotizaciones`, Frontend Cloudflare Pages con Cotizaciones Comerciales/Catering y Asistente Público de Cotización de Eventos en Storefront) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 61 — Módulo de Cuentas Corrientes de Clientes, Fiado Controlado y Cartera por Cobrar (Cupo de Crédito Offline por Cliente/Empresa, Registro de Consumos a Crédito en POS y Mesas, Abonos Parciales/Totales en Efectivo o Transferencia, Estado de Cuenta y Recordatorio de Cobro por WhatsApp + Reporte de Cartera Vencida) en `/cartera`, `/clientes` y `/pos`:** `Argon (Medium)`
- [x] **Tarea 62 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore e Índices Compuestos de `/cuentas_corrientes` y `/movimientos_cartera`, Frontend Cloudflare Pages con Cuentas Corrientes, Fiado Controlado y Cartera por Cobrar) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 63 — Módulo de Bonos de Regalo Digitales, Tarjetas Prepago y Vales de Consumo Offline (Emisión con Código QR Único, Carga de Saldo en Efectivo o Transferencia, Redención Parcial o Total en POS y Mesas, Control de Vigencia y Auditoría de Saldos) en `/bonos`, `/pos` y `/mesas`:** `Argon (Medium)`
- [x] **Tarea 64 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore e Índices Compuestos de `/bonos_prepago` y `/movimientos_bonos`, Frontend Cloudflare Pages con Bonos de Regalo Digitales, Tarjetas Prepago y Vales Offline + Asistente Público de Bonos de Regalo en Storefront) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 65 — Módulo de Movimientos de Caja en Turno, Sangrías / Retiros a Caja Fuerte, Caja Menor, Ingresos de Sencillo y Corte X (Arqueo Parcial de Relevo) con Impacto Exacto en Efectivo Esperado y Auditoría Forense en `/caja`, `/pos` y `/dashboard`:** `Argon (Medium)`
- [x] **Tarea 66 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore e Índices Compuestos de `/movimientos_caja` y `/cortes_x`, Frontend Cloudflare Pages con Movimientos de Caja en Turno, Sangrías, Caja Menor y Corte X) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 67 — Módulo de Gastos Operativos Detallados, Control de Caja Menor por Categorías (Servicios Públicos, Arriendo, Aseo, Mantenimiento, Transporte) y Conciliación en Estado de Resultados (P&L) y Cierre de Turno en `/gastos`, `/caja` y `/reportes`:** `Argon (Medium)`
- [x] **Tarea 68 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore endurecidas de `/gastos`, Frontend Cloudflare Pages con Gastos Operativos Detallados, Control de Caja Menor por Categorías y Conciliación en P&L y Cierre de Turno) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 69 — Módulo de Horarios de Atención por Día, Control de Disponibilidad Operativa (Abierto / Cerrado / Pausa Temporal en Cocina) y Validación Automática en Storefront, Kiosco y WhatsApp Bot (`/admin-settings`, Storefront y Cloud Functions):** `Argon (Medium)`
- [x] **Tarea 70 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore de `/negocios` con `configHorarios`, Cloud Functions con validación de horarios en `crearPedidoPublico` y WhatsApp Bot, y Frontend Cloudflare Pages con Horarios y Pausa de Cocina) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 71 — Módulo de Base de Sencillo en Ruta, Liquidación Formal de Domiciliarios y Conciliación con Caja en Turno (Entrega de Base Inicial al Repartidor, Rendición de Efectivo/Transferencias por Carrera y Acta de Liquidación) en `/repartidor`, `/domicilios` y `/caja`:** `Argon (Medium)`
- [x] **Tarea 72 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore e Índices Compuestos de `/liquidaciones_domiciliarios`, y Frontend Cloudflare Pages con Base de Sencillo en Ruta, Liquidación Formal de Domiciliarios y Conciliación con Caja en Turno) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 73 — Módulo de Comandas por Estación de Cocina (Fritura, Plancha, Bebidas / Barra) y Tiempos Objetivo de Preparación por Producto en `/cocina`, `/productos` y `/pos`:** `3.8 Flash (High)`
- [x] **Tarea 74 — Sincronización y Despliegue a Producción (`laparada-26`: Frontend Cloudflare Pages con Comandas por Estación de Cocina y Tiempos Objetivo de Preparación por Producto en `/cocina`, `/productos` y `/pos`) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 75 — Módulo de Empaques, Bolsas y Desechables por Canal (Costo Automático de Empaque en Domicilios/Para Llevar, Deducción Atómica de Bodega por Pedido y Conciliación en Escandallo/P&L) en `/productos`, `/inventario`, `/pos` y `/reportes`:** `Argon (Medium)`
- [x] **Tarea 76 — Sincronización y Despliegue a Producción (`laparada-26`: Frontend Cloudflare Pages con Empaques, Bolsas y Desechables por Canal, Deducción Atómica y Conciliación en P&L) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 77 — Módulo de Alérgenos, Restricciones Alimentarias e Información Nutricional por Producto (Declaración de Alérgenos y Etiquetas Vegetariano/Sin Gluten en `/productos`, Filtros y Badges en Storefront, Kiosco y Menú QR, y Advertencia Destacada de Alergias del Comensal en Comanda POS/Mesas y KDS):** `3.8 Flash (High)`
- [x] **Tarea 78 — Sincronización y Despliegue a Producción (`laparada-26`: Frontend Cloudflare Pages con Alérgenos, Restricciones Alimentarias y Advertencias de Alergia en Comanda) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 79 — Módulo de Control de Lotes, Fechas de Vencimiento (PEPS / FIFO) y Semáforo Sanitario de Insumos en Bodega (Registro de Lote y Caducidad en Entradas de Inventario, Consumo Automático PEPS por Escandallo, Alerta de Próximos a Vencer 7d/3d/Vencidos, Baja Rápida a Merma Operativa y Exportación de Trazabilidad Sanitaria) en `/inventario`, `/notificaciones` y `/dashboard`:** `Argon (Medium)`
- [x] **Tarea 80 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore e Índices Compuestos de `/lotes_inventario`, Frontend Cloudflare Pages con Control de Lotes, Fechas de Vencimiento PEPS/FIFO y Semáforo Sanitario) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 81 — Módulo de Bitácora Sanitaria BPM, Registro Diario de Temperaturas de Cadena de Frío (Neveras/Congeladores), Control de Cambio de Aceite de Freidoras y Checklists de Apertura/Cierre de Turno (Cumplimiento Secretaría de Salud / INVIMA y Exportación Sanitaria CSV) en `/bpm`, `/cocina` y `/dashboard`:** `Argon (Medium)`
- [x] **Tarea 82 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore e Índices Compuestos de Bitácora BPM y Checklists de Turno, Frontend Cloudflare Pages y Respaldo Firebase Hosting) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 83 — Módulo de Mantenimiento Preventivo de Equipos de Cocina, Hoja de Vida de Activos, Control de Extintores/Red de Gas y Reporte de Fallas desde KDS (Calendario Preventivo, Alertas de Vencimiento, Registro de Reparaciones Conciliado con `/gastos` y Exportación CSV) en `/mantenimiento`, `/cocina` y `/dashboard`:** `Argon (Medium)`
- [x] **Tarea 84 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore e Índices Compuestos de Mantenimiento Preventivo, Hoja de Vida, Extintores/Red de Gas y Fallas KDS, Frontend Cloudflare Pages y Respaldo Firebase Hosting) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 85 — Módulo de Gestión de Reclamos, PQRS y Garantías de Pedido (Registro de Incidentes en Domicilios/Salón/Mostrador con Causa Raíz, Resolución Offline mediante Reenvío, Bono de Cortesía en `/bonos` o Devolución en Caja, Seguimiento SLA y Respuesta por WhatsApp + Analítica de Tasa de Reclamos y Exportación CSV) en `/reclamos`, `/domicilios` y `/dashboard`:** `Argon (Medium)`
- [x] **Tarea 86 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore e Índices Compuestos de `/reclamos_pqrs`, Frontend Cloudflare Pages y Respaldo Firebase Hosting con Gestión de Reclamos, PQRS y Garantías) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 87 — Módulo de Comparador de Precios entre Proveedores, Histórico de Costos de Insumos e Índice de Inflación de Bodega (Registro Automático de Evolución de Precios al Recibir Compras, Alerta de Alza > 10% con Impacto en Food Cost de Recetas/Escandallos, Recomendación de Mejor Proveedor y Exportación CSV) en `/proveedores`, `/inventario` e `/ingenieria-menu`:** `Argon (Medium)`
- [x] **Tarea 88 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore e Índices Compuestos de `/historial_precios_insumos`, Frontend Cloudflare Pages y Respaldo Firebase Hosting con Comparador de Precios entre Proveedores, Histórico de Costos e Índice de Inflación de Bodega) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 89 — Módulo de Control "86" en Vivo (Agotado Rápido en 1 Toque y Contador Regresivo de Porciones Disponibles por Producto/Combo) + Programación de Especiales del Día con Sincronización en Tiempo Real en `/cocina`, `/pos`, `/productos`, Storefront, Kiosco y Menú QR:** `Argon (Medium)`
- [x] **Tarea 90 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore de Control "86" en `/productos` y `/combos`, Cloud Functions con validación y descuento atómico de porciones en `crearPedidoPublico` y WhatsApp Bot, Frontend Cloudflare Pages y Respaldo Firebase Hosting) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 91 — Módulo de Analítica de Tiempos de Servicio, Mapa de Calor de Horas Pico (Día × Hora) y Rendimiento Operativo de Cocina KDS / Despacho (Tiempo Promedio por Estación y Producto, Tasa de Cumplimiento SLA de Cocina, Detección de Cuellos de Botella, Recomendación de Refuerzo de Turno y Exportación CSV) en `/reportes`, `/cocina` y `/dashboard`:** `3.8 Flash (High)`
- [x] **Tarea 92 — Sincronización y Despliegue a Producción (`laparada-26`: Frontend Cloudflare Pages y Respaldo Firebase Hosting con Analítica de Tiempos de Servicio, Mapa de Calor de Horas Pico y Rendimiento KDS) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 93 — Módulo de Pronóstico de Demanda Semanal, Planificación de Producción Diaria y Sugerencias Inteligentes de Compra de Insumos (Proyección Basada en Histórico Día × Hora y Tendencia de Ventas, Explosión Automática de Escandallos/Recetas a Lista de Mercado, Comparación con Stock Actual y Conversión a Orden de Compra al Mejor Proveedor en 1 Clic) en `/inventario`, `/proveedores` y `/reportes`:** `Argon (Medium)`
- [x] **Tarea 94 — Sincronización y Despliegue a Producción (`laparada-26`: Frontend Cloudflare Pages y Respaldo Firebase Hosting con Pronóstico de Demanda Semanal, Planificación de Producción Diaria y Sugerencias Inteligentes de Compra de Insumos) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 95 — Módulo de Tablero Digital de Menú para TV y Pantallas de Mostrador (Digital Menu Board 16:9 / 9:16 en `/tv/:slug` y `/pantalla-menu`, Sincronización en Vivo con Control "86", Especiales del Día y Happy Hour, Rotación Automática de Categorías/Combos, Código QR de Autopedido en Esquina y Panel de Personalización en `/productos`):** `3.8 Flash (High)`
- [x] **Tarea 96 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas Firestore de `/configuraciones_tablero_tv`, Frontend Cloudflare Pages y Respaldo Firebase Hosting con Tablero Digital de Menú para TV `/tv/:slug` y `/pantalla-menu`) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 97 — Módulo de Tiqueteras Digitales y Planes de Almuerzos Prepagados Offline (Planes Semanales/Mensuales de 10, 15, 20 o 30 Comidas, Control de Créditos Consumidos/Disponibles, Vigencia, Redención Atómica en 1 Toque en POS/Domicilios/Mesas, Lista Diaria de Cocina y Recordatorio de Renovación por WhatsApp) en `/tiqueteras`, `/clientes` y `/pos`:** `Argon (Medium)`
- [x] **Tarea 98 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas e Índices Firestore de `/tiqueteras_comidas` y `/movimientos_tiqueteras`, Frontend Cloudflare Pages y Respaldo Firebase Hosting con Tiqueteras Digitales y Planes de Almuerzos `/tiqueteras`) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 99 — Módulo de Recetario Digital Interactivo, Fichas Técnicas de Cocina (SOP Paso a Paso, Estándar de Emplatado, Escalador de Porciones 1x–20x, Temperaturas/Alérgenos e Impresión de Tarjetas de Cocina) y Consulta Rápida desde KDS en `/recetario`, `/productos` y `/cocina`:** `3.8 Flash (High)`
- [x] **Tarea 100 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas e Índices Firestore de `/fichas_tecnicas_cocina`, Frontend Cloudflare Pages y Respaldo Firebase Hosting con Recetario Digital Interactivo, Fichas Técnicas SOP y Consulta Rápida KDS en `/recetario`, `/productos` y `/cocina`) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 101 — Módulo de Cumplimiento Legal, Permisos de Funcionamiento, Control de Plagas (Fumigación) y Carnets de Manipulación de Alimentos del Personal (Semáforo de Vencimientos 30d/15d/Vencido para Inspecciones Sanitarias y Municipales, Carpeta de Auditoría Digital, Alertas Operativas y Exportación CSV) en `/cumplimiento`, `/bpm` y `/personal`:** `Argon (Medium)`
- [x] **Tarea 102 — Sincronización y Despliegue a Producción (`laparada-26`: Reglas e Índices Firestore de `/documentos_cumplimiento`, `/certificados_fumigacion` y `/carnets_manipulacion`, Frontend Cloudflare Pages y Respaldo Firebase Hosting con Cumplimiento Legal, Control de Plagas y Carnets de Manipulación en `/cumplimiento`, `/bpm` y `/personal`) + Pruebas E2E con Playwright:** `Argon (Medium)`
- [x] **Tarea 103 — Módulo de Conciliación Bancaria Offline y Control de Cuentas de Transferencia (Cuentas Receptoras Nequi, Daviplata, Bancolombia y Llaves Bre-B, Verificación de Comprobantes Pendientes/Acreditados por Turno, Detección de Discrepancias de Transferencias en POS/Domicilios/Mesas/Cartera y Exportación Contable CSV) en `/transferencias`, `/caja` y `/contabilidad`:** `Argon (Medium)`

- [x] **Tarea 104 — Despliegue de conciliación, reglas, 14 funciones y sincronización del sitio principal y su respaldo con App Check. Verificación en producción con 70/70 pruebas Playwright:** `Argon (Medium)`

## Estado operativo al 24 de diciembre de 2026

Se cerraron las tareas 103 y 104. Consulta la [guía de conciliación](docs/CONCILIACION_BANCARIA.md) y la [hoja de ruta](docs/HOJA_DE_RUTA_PRODUCCION.md). WhatsApp se validó sin envíos ni activación, por decisión del propietario. [Estado de la conexión y requisitos de una futura activación](PENDIENTE_WHATSAPP.md).

## Intervención de producción del 24 de diciembre de 2026

Las tareas completadas son cambios técnicos. Los criterios de aceptación operativa que requieren datos, costes o pruebas reales siguen identificados por separado en la [guía de operación](docs/OPERACION_PRODUCCION.md).

- [x] **Tarea 105 — Perfil oficial, panel de preparación por negocio y permisos de los cuatro perfiles.** `Argon (High)`
- [x] **Tarea 106 — Emisión provisional y reserva fiscal por venta en el servidor.** `Argon (High)`
- [x] **Tarea 107 — Cobros POS persistentes por clave y fecha de origen, con reintentos sin duplicados.** `Argon (High)`
- [x] **Tarea 108 — Recaudo neto de anticipos, bonos y abonos en caja e informes.** `Argon (High)`
- [x] **Tarea 109 — Validación en servidor de tarifa, total, cupón, opciones y disponibilidad de transferencia.** `Argon (High)`
- [x] **Tarea 110 — Protección contra borrado y recuperación ensayada en emuladores.** `Argon (High)`
- [x] **Tarea 111 — Pruebas de escritura aisladas y controles de lectura en producción.** `Argon (Medium)`
- [x] **Tarea 112 — Salón QR sin mesas simuladas, cuenta y cierre transaccionales.** `Argon (High)`
- [x] **Tarea 113 — Comprobaciones de preparación del catálogo, inventario y cuentas de cobro.** `Argon (Medium)`
- [x] **Tarea 114 — Efectos de inventario, porciones y cliente en las transacciones de venta.** `Argon (High)`
- [x] **Tarea 115 — Anulación de voz con registro, autorización y reversión.** `Argon (High)`
- [x] **Tarea 116 — Liquidación por fecha de entrega en Colombia e índice de producción.** `Argon (Medium)`
- [x] **Tarea 117 — Ensayo autenticado con dos negocios, cuatro perfiles, comprobante y CSV.** `Argon (High)`
- [x] **Tarea 118 — Primera recarga sin conexión y POS provisional con sesión limitada.** `Argon (High)`
- [x] **Tarea 119 — Disponibilidad de los dos sitios e incidentes de servicio en Cloud Monitoring.** `Argon (Medium)`
- [x] **Tarea 120 — Verificación de App Check, recursos de los dos sitios y CORS de respaldo.** `Argon (High)`
- [x] **Tarea 121 — Inventario histórico agregado y contadores por cliente con ventanas reutilizables.** `Argon (Medium)`

## Preparación técnica para el primer turno

- [x] **Tarea 128 — Distinguir los datos pendientes de sede, personal, horarios, recetas, inventario y acreditaciones.** `Argon (Medium)`
- [x] **Tarea 129 — Validar la numeración antes de habilitarla y comprobar patrones de impresión de 58 y 80 mm sin crear ventas.** `Argon (High)`
- [x] **Tarea 130 — Simular tarifas antes de guardar y distinguir el envío acordado del pendiente en caja.** `Argon (High)`
- [x] **Tarea 131 — Retirar las mesas simuladas, evitar altas duplicadas y comparar el enlace de cada QR.** `Argon (High)`
- [x] **Tarea 132 — Comprobar los metadatos de la copia con un comando de lectura y verificar el aislamiento de los perfiles antiguos en emuladores.** `Argon (High)`
- [x] **Tarea 133 — Confirmar la recepción por correo del simulacro de alerta y su recuperación.** `Argon (Medium)`
- [x] **Tarea 134 — Retirar los horarios, tiempos y coberturas de ejemplo de la tienda y reevaluar el horario al confirmar.** `Argon (Medium)`

## Cierre operativo pendiente

- [ ] **Tarea 122 — Confirmar sede, contacto, horarios, personal, tarifas, mesas, menú y existencias reales.** `Argon (Medium)`
- [ ] **Tarea 123 — Validar datos fiscales, cuentas y PUC con el operador antes de habilitar los servicios que correspondan.** `Argon (High)`
- [x] **Tarea 127 — Copia diaria y recuperación puntual de siete días autorizadas y activas. Correo vinculado a las tres políticas de alerta.** `Argon (High)`
- [ ] **Tarea 124 — Validar la primera copia diaria completada y decidir la retención del registro heredado.** `Argon (High)`
- [ ] **Tarea 125 — Definir suplente y umbral de gasto.** `Argon (Medium)`
- [ ] **Tarea 126 — Aceptación en la caja física, impresión y lectura privada autorizada en ambos alojamientos.** `Argon (High)`

WhatsApp queda aplazado por solicitud del propietario.
