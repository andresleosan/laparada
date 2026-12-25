# Operación de La Parada

Corte del 24 de diciembre de 2026, hora de Colombia. Proyecto laparada-26, negocio laparada. WhatsApp queda fuera de esta entrega.

## Antes de aceptar el primer turno

En [Configuración](https://laparada.pages.dev/admin-settings) se consultan ocho apartados con datos del servidor. Un apartado sin verificar exige comprobar la conexión y los permisos. La pantalla indica qué falta sin crear datos de muestra.

| Auditoría | Control disponible | Condición de cierre |
|---|---|---|
| 1 | El perfil oficial activo conserva nombre, ciudad y logo. Separación de cocina y reparto de las vistas de caja. | Confirmar teléfono, dirección, días y horarios. Crear usuarios individuales para las funciones que sí se presten. Validar en el equipo real. |
| 2 | Sin datos válidos se entrega comprobante provisional. El servidor reserva un número por venta y conserva el original al reimprimir. | En Facturación registrar razón social, NIT, DV, régimen, resolución, vigencia, rango, prefijo e impuestos confirmados antes de habilitar. La numeración interna no transmite documentos electrónicos a la DIAN. |
| 3 | La venta se guarda primero en el dispositivo. La transacción usa la misma clave y fecha original aunque se reintente. | Comprobadas concurrencia y reconexión con un solo cobro. |
| 4 | El recaudo resta los saldos ya aplicados y separa abonos. | Validar el plan contable propio antes de exportar. En una venta por $50.000 con $30.000 anticipados entran $20.000 nuevos. |
| 5 | El servidor valida los productos, las opciones de combo, el cupón y la tarifa contra el importe aceptado. | Definir cobertura, cobro y mínimos en Domicilios. Sin tarifario el importe aceptado excluye el envío. Hay que confirmarlo antes del despacho. |
| 6 | Protección de borrado de Firestore activa. Storage permite recuperar eliminaciones durante siete días. | Copia diaria y recuperación puntual activadas, ambas con siete días de retención. Verificar que la primera copia programada alcance READY y auditar la recuperación por separado. |
| 7 | Las escrituras de prueba se ejecutan en Firebase Emulator. Las pruebas públicas utilizan lectura y navegación. | Los permisos denegados se comprueban con datos desechables. |
| 8 | No se ofrecen mesas inexistentes. Ronda y cobro se confirman en transacciones. Una comanda de salón no vuelve a cobrarse como domicilio. | Crear solo las mesas físicas, asignar su capacidad y comprobar cada QR antes de imprimirlo. Si no hay salón, dejar el registro vacío. |
| 9 | El panel revisa insumos, recetas y cuentas. La tienda y el POS bloquean transferencias sin una cuenta activa. | Revisar los dos productos y el combo. Cargar insumos, costos, existencias y recetas si se controla bodega. Registrar y verificar la cuenta del negocio si se aceptan transferencias. |
| 10 | Stock, porciones e historial quedan asociados a la transacción. | Una transacción fallida se reintenta con su identificador original. |
| 11 | La voz utiliza anulación con responsable, motivo y reversión. No se permite eliminar la venta. | Verificar el movimiento original y su anulación antes del cierre. |
| 12 | La liquidación toma la entrega en el intervalo de medianoche a medianoche siguiente de Colombia. | Revisar aparte registros históricos sin entregadoEn. Nunca imputar la fecha de creación como fecha de entrega sin evidencia. |
| 13 | Ensayo con cuatro roles y dos negocios en Chromium y WebKit. Pruebas de pedidos, cocina, entrega, duplicados, conciliación, comprobante y CSV. | Pendiente aceptación con equipo e impresora reales y comprobante privado en los dos dominios bajo sesión autorizada. |
| 14 | Reapertura sin red en Chromium, misma pestaña de POS, usuario válido y catálogo menor de una hora. | Solo efectivo en mostrador y productos del catálogo local. Sin folio definitivo. La tienda avisa sin conexión. |
| 15 | Dos comprobaciones HTTPS cada cinco minutos desde tres regiones y tres políticas de incidentes de disponibilidad y errores de servidor. | Las tres políticas usan el correo indicado por el titular. Definir suplente y umbral de gasto. Confirmar el aviso recibido durante un simulacro programado. |
| 16 | Publicación condicionada a App Check, proyecto, presupuesto de JS y manifiesto. Verificación de artefactos y primera recarga sin red en los dos dominios. | La prueba local recupera el contenido de la imagen. Repetir con cuenta autorizada en los dos orígenes reales. |
| 17 | Se reutiliza un contador por negocio y cliente en ventanas de diez minutos. No se borra el historial al vencer el contador. | Definir retención de registros inactivos y destino del usuario heredado. No migrar ni borrar sin copia y simulación. |

## Si ocurre una incidencia

1. Abrir [incidentes](https://console.cloud.google.com/monitoring/alerting?project=laparada-26) y comparar [principal](https://laparada.pages.dev/tienda/laparada) y [respaldo](https://laparada-26.web.app/tienda/laparada). Comparten Firestore, Auth, Storage y Functions. Una caída de los datos puede afectar a ambos.
2. Si hay ventas pendientes, mantener la pestaña, el perfil del navegador y el origen utilizados. No limpiar los datos del navegador ni repetir la venta en el otro sitio. El respaldo no comparte IndexedDB. Anotar identificador, hora y valor sin fotografiar datos del cliente.
3. Al volver la red, regresar al POS y sincronizar. Comprobar la cola, el historial y el recaudo real antes de emitir o anular. Un error de inventario se resuelve corrigiendo la causa y reintentando la operación original. Si persiste, conservar el identificador y escalar a administración.
4. Revisar los errores 5xx de la revisión afectada en [Cloud Run](https://console.cloud.google.com/run?project=laparada-26) y los registros del intervalo. El evento del 21 de diciembre a las 17:24:07 UTC registró un HTTP 500 sin causa detallada en la consulta. Hubo ejecuciones correctas posteriores. No se modificó esa tarea.
5. Para revertir la interfaz, elegir la última compilación compatible con las reglas actuales y verificarla en los dos alojamientos. Mantener los registros de operaciones. No restaurar reglas que permitan escrituras públicas de pedidos. Comprobar la recuperación, conciliar los pendientes y documentar impacto, responsable y hora de cierre.

## Recuperación y retención

El ensayo local se reproduce con `pnpm run test:restauracion`. Crea dos entornos sucesivos con Auth, Firestore y Storage, exporta datos sintéticos e importa la copia. Se verifican dos usuarios, cuatro ventas por $76.000, existencias, cajas y dos imágenes privadas. El ensayo no valida una copia real.

En la base principal el titular autorizó la protección el 24 de diciembre. Se habilitaron una copia diaria con siete días de retención y recuperación puntual de hasta siete días. La ventana se completa gradualmente. El primer ensayo aislado usa el estado de las 23:23 de Colombia mediante recuperación puntual. La copia diaria sigue un ciclo independiente. Registrar la primera copia finalizada, fecha, región e identificador. Restaurarla en una base nueva sin tráfico, con acceso restringido. Comparar por negocio conteos, totales de ventas, caja, anulaciones e inventario. Validar por separado las rutas y el contenido de Storage y el acceso de los usuarios de Auth. Documentar las diferencias y cronometrar el ensayo. Una restauración de prueba no sustituye la base original.

El inventario agregado de las colecciones operativas con documentos dio 11 categorías, dos productos, un combo y tres cajas con negocioId laparada. No se identificaron ventas, domicilios ni registros de personal. Se detectó un registro de la colección histórica users sin identificador de negocio de texto. No se le asigna rol ni sede automáticamente. La colección de límites de pedidos estaba vacía en el corte. Sin TTL, un contador inactivo puede permanecer almacenado aunque haya vencido. Consultar [plan de migración](../MIGRACION_MULTI_TENANT.md) antes de cambiar datos.

## Verificación de una entrega

Ejecutar en orden con Node 22, pnpm y Java 21. Los ensayos de Firebase comparten puertos y deben ejecutarse por separado.

```sh
pnpm run lint
pnpm run build:all
pnpm run check:publicacion
pnpm exec vitest run --reporter=dot --no-file-parallelism
pnpm run test:rules
pnpm run test:restauracion
pnpm exec playwright install chromium webkit
pnpm run test:turno
```

Después del despliegue, ejecutar `pnpm run verify:publicacion` y `pnpm run test:e2e`. El primer comando comprueba el archivo de entrada y los bytes de los recursos JS y CSS precargados. El segundo valida las rutas públicas. No usar ventas de prueba en producción.

Revisar antes del 1 de septiembre de 2027 los [precios de alertas de Google Cloud](https://cloud.google.com/products/observability/pricing) y las [tarifas de copias y recuperación de Firestore](https://cloud.google.com/firestore/pricing) al definir el presupuesto.
