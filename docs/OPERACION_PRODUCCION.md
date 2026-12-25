# Operación de La Parada

Corte del 25 de diciembre de 2026, hora de Colombia. Proyecto laparada-26, negocio laparada. WhatsApp queda fuera de esta entrega.

## Antes de aceptar el primer turno

En [Configuración](https://laparada.pages.dev/admin-settings) se consultan once controles y, cuando hay cuentas activas, las acreditaciones de hoy en Colombia. Un apartado sin verificar exige comprobar la conexión y los permisos. La pantalla indica qué falta sin crear datos de muestra.

| Auditoría | Control disponible | Condición de cierre |
|---|---|---|
| 1 | El perfil oficial activo conserva nombre, ciudad y logo. La tienda solo muestra turnos guardados y vuelve a comprobar la hora al confirmar. Separación de cocina y reparto de las vistas de caja. | Confirmar teléfono, dirección, días y horarios. Crear usuarios individuales para las funciones que sí se presten. Validar en el equipo real. |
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
| 15 | Dos comprobaciones HTTPS cada cinco minutos desde tres regiones y tres políticas de incidentes de disponibilidad y errores de servidor. | Las tres políticas usan el correo indicado por el titular. Se recibieron el aviso de prueba y el de recuperación el 24 de diciembre. Definir suplente y umbral de gasto. |
| 16 | Publicación condicionada a App Check, proyecto, presupuesto de JS y manifiesto. Verificación de artefactos y primera recarga sin red en los dos dominios. | La prueba local recupera el contenido de la imagen. Repetir con cuenta autorizada en los dos orígenes reales. |
| 17 | Se reutiliza un contador por negocio y cliente en ventanas de diez minutos. No se borra el historial al vencer el contador. | Definir retención de registros inactivos y destino del usuario heredado. No migrar ni borrar sin copia y simulación. |

## Si ocurre una incidencia

1. Abrir [incidentes](https://console.cloud.google.com/monitoring/alerting?project=laparada-26) y comparar [principal](https://laparada.pages.dev/tienda/laparada) y [respaldo](https://laparada-26.web.app/tienda/laparada). Comparten Firestore, Auth, Storage y Functions. Una caída de los datos puede afectar a ambos.
2. Si hay ventas pendientes, mantener la pestaña, el perfil del navegador y el origen utilizados. No limpiar los datos del navegador ni repetir la venta en el otro sitio. El respaldo no comparte IndexedDB. Anotar identificador, hora y valor sin fotografiar datos del cliente.
3. Al volver la red, regresar al POS y sincronizar. Comprobar la cola, el historial y el recaudo real antes de emitir o anular. Un error de inventario se resuelve corrigiendo la causa y reintentando la operación original. Si persiste, conservar el identificador y escalar a administración.
4. Revisar los errores 5xx de la revisión afectada en [Cloud Run](https://console.cloud.google.com/run?project=laparada-26) y los registros del intervalo. El evento del 21 de diciembre a las 17:24:07 UTC registró un HTTP 500 sin causa detallada en la consulta. Hubo ejecuciones correctas posteriores. No se modificó esa tarea.
5. Para revertir la interfaz, elegir la última compilación compatible con las reglas actuales y verificarla en los dos alojamientos. Mantener los registros de operaciones. No restaurar reglas que permitan escrituras públicas de pedidos. Comprobar la recuperación, conciliar los pendientes y documentar impacto, responsable y hora de cierre.

## Comprobaciones con el responsable de la sede

1. Abrir [Preparación del negocio](https://laparada.pages.dev/admin-settings). Revisar los campos sin verificar, la dirección, el teléfono, los días de apertura y las personas que operarán cada perfil. No utilizar la cuenta de administración como caja compartida.
2. Simular primero un barrio cubierto y después uno ajeno en [Tarifas](https://laparada.pages.dev/domicilios?zonas=1). Comprobar mínimo, tiempo y total. Revisar con el responsable la tarifa base aplicada fuera de zona. Guardar únicamente el tarifario aprobado. Sin tarifario, en POS un campo vacío deja el envío por confirmar. Escribir cero indica que ya se acordó un envío sin cargo adicional.
3. Si hay salón, dar de alta una [mesa física](https://laparada.pages.dev/mesas?nueva=1) con número, capacidad, nombre y ubicación. El QR conserva el dominio desde el cual se genera. Usar el dominio principal, abrir el enlace con el celular y comparar la lectura antes de imprimir. No tramitar un pedido de prueba.
4. Confirmar el catálogo, las unidades y las cantidades por porción y por empaque. Registrar el conteo inicial y contrastarlo con los mínimos. Verificar cada destino de transferencia con el responsable. Una cuenta configurada y una acreditación conciliada hoy son comprobaciones diferentes.
5. En [Facturación](https://laparada.pages.dev/facturacion), abrir **Prueba de impresión**. Elegir 58 u 80 mm, escala 100 %, sin márgenes ni cabecera. Medir la línea de 40 mm, verificar ambos extremos, acentos y final del patrón. Registrar equipo, ancho, medida, fecha y operador. Esta prueba no consume un folio.
6. Para la primera transferencia legítima, abrir el mismo comprobante en los dos alojamientos con sesiones autorizadas de la misma sede. Verificar que la imagen coincide, conciliar una sola vez y cerrar las sesiones. No compartir el enlace privado ni duplicar la operación.

## Recuperación y retención

El ensayo local se reproduce con `pnpm run test:restauracion`. Crea dos entornos sucesivos con Auth, Firestore y Storage, exporta datos sintéticos e importa la copia. Se verifican dos usuarios, cuatro ventas por $76.000, existencias, cajas y dos imágenes privadas. El ensayo no valida una copia real.

En la base principal el titular autorizó la protección el 24 de diciembre. Se habilitaron una copia diaria con siete días de retención y recuperación puntual de hasta siete días. La ventana se completa gradualmente. El primer ensayo aislado de recuperación puntual se realizó con el estado de las 23:23 de Colombia. Coincidieron 78 documentos en las comprobaciones y los 111 índices quedaron listos. Se eliminó la base temporal. La copia diaria sigue un ciclo independiente.

Con Firebase CLI autenticado, ejecutar `pnpm run verify:backup` fuera de los emuladores. Solo consulta metadatos de la base principal en us-east1, calendario y copias. El código 2 distingue una espera (PENDIENTE o CREATING), el 1 requiere revisión y el 0 confirma READY en la primera y la última copias conservadas. Verifica la identidad de la base, fechas, caducidad y el detalle individual. Si hay otra frecuencia, una lista incompleta o más de 48 horas sin copia reciente, el control pide revisión. Las 48 horas son un umbral interno. [Google elige el momento de la copia diaria](https://docs.cloud.google.com/firestore/native/docs/backups). Registrar la fecha, la región y el identificador antes de que caduque la primera. El control no demuestra por sí mismo una restauración.

En un futuro ensayo autorizado de restauración de una copia diaria, usar una base nueva sin tráfico, con acceso restringido. Comparar por negocio conteos, totales de ventas, caja, anulaciones e inventario. Validar por separado las rutas y el contenido de Storage y el acceso de los usuarios de Auth. Documentar las diferencias y cronometrar el ensayo. Una restauración de prueba no sustituye la base original.

El inventario agregado de las colecciones operativas con documentos dio 11 categorías, dos productos, un combo y tres cajas con negocioId laparada. No se identificaron ventas, domicilios ni registros de personal. Se detectó un registro de la colección histórica users sin identificador de negocio de texto. Este perfil histórico, creado y modificado el 9 de noviembre, no pertenece al sistema actual de permisos. Las reglas deniegan la lectura y la escritura de esa colección a los clientes. No se le asigna rol ni sede automáticamente. Mantenerlo intacto mientras el titular decide el plazo de conservación y documenta su procedencia. La colección de límites de pedidos estaba vacía en el corte. Sin TTL, un contador inactivo puede permanecer almacenado aunque haya vencido. Consultar [plan de migración](../MIGRACION_MULTI_TENANT.md) antes de cambiar datos.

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
