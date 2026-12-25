# WhatsApp Business en La Parada

## Estado verificado el 24 de diciembre de 2026

La función `whatsappWebhook` está activa en `laparada-26`. El desafío devolvió el valor esperado con HTTP 200 y el acceso sin verificación fue rechazado con HTTP 403. Las tres versiones de secretos de WhatsApp asociadas a la función están habilitadas.

**Meta rechazó la consulta del número con HTTP 401 y código 190.** Falta validar las credenciales de acceso y confirmar el identificador del número en Meta Business. El bot está desactivado porque aún no existe `configuracion/laparada`. No se enviaron mensajes.

## Cómo comprobarlo

Ejecuta `node scripts/verify-whatsapp.mjs` con una cuenta autorizada para consultar las funciones y sus secretos. El script comprueba el desafío y consulta el número por HTTPS en Meta. Devuelve un código de salida distinto de cero si falla cualquiera de las dos verificaciones. Playwright conserva las pruebas de rechazo para el token incorrecto y las solicitudes sin firma.

## Pasos para activar

1. En Meta Business, confirma el número y los permisos de la cuenta de sistema. Renueva el token de acceso y comprueba la configuración de la aplicación.
2. Rota el token de verificación del webhook porque apareció en el historial del repositorio. Usa Secret Manager para los secretos. Mantén los valores fuera de Git, de los argumentos de consola y de las trazas de pruebas.
3. Actualiza los parámetros de producción, despliega las funciones afectadas y repite la verificación. Registra en Meta el [webhook de producción](https://us-central1-laparada-26.cloudfunctions.net/whatsappWebhook) con el nuevo token y confirma la suscripción a mensajes.
4. Con un número de prueba autorizado, completa la [prueba de sandbox](PHASE_7_ENV_SETUP.md#gate-de-sandbox-pendiente). Antes de activar el bot en `/bot`, revisa la cola pendiente para evitar respuestas atrasadas. Confirma una única entrada, una respuesta y su estado de entrega en Meta. Desactiva el bot si falla la prueba.

El desafío y el acceso al número por sí solos no prueban la entrega. Consulta también la [guía del bot](PHASE_8_BOT_GUIDE.md).
