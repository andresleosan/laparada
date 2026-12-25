# Conciliación de transferencias

Entra como administrador en **Caja → Verificar transferencias** o **Contabilidad → Conciliación bancaria**. También puedes abrir [Transferencias](https://laparada.pages.dev/transferencias). Los cobros se verifican manualmente contra el banco. El módulo requiere conexión a Firebase para leer y guardar. Nunca solicita acceso a la banca ni realiza movimientos de dinero.

## Revisar el turno

1. En **Cuentas**, registra un alias y el destino real de cada cuenta del negocio. Puedes desactivar y reactivar cuentas sin borrar verificaciones anteriores.
2. Elige hasta 31 días, pulsa **Actualizar** y selecciona un turno. El día empieza a medianoche de Colombia. Cada corte X inicia el siguiente turno. Sin cortes se muestra un solo turno diario.
3. Abre **Verificar**. Comprueba el movimiento en el banco, incluso si hay una foto. Elige la cuenta e introduce la referencia y el importe recibido en pesos. Si aún no hay información suficiente, cierra el cuadro para mantener el pago pendiente.
4. Registra diferencias con una nota. Si el importe coincide y la referencia original no contradice la bancaria, la fila aparece acreditada. En caso de error, pulsa **Revisar**, introduce los valores corregidos y justifica el cambio. La misma referencia no se puede asignar a dos cobros en la misma cuenta. Se ignoran mayúsculas, espacios y guiones al compararla.
5. Antes de cerrar el turno, actualiza y revisa **Pendiente** y **Discrepancia** con todas las cuentas seleccionadas. Los pendientes aún no tienen cuenta asignada. **Exportar CSV** conserva los filtros, muestra importes en COP, turnos locales y fechas completas en UTC. La diferencia es el monto recibido menos el esperado.

## Alcance y trazabilidad

- POS, domicilios y mesas provienen de ventas cobradas por transferencia. Se incluyen los abonos de cartera registrados por transferencia. Se excluyen ventas anuladas y se descuentan anticipos o saldos de bonos ya aplicados. No se vuelve a sumar la orden original.
- Si un cobro ya revisado se anula o deja de estar en el periodo consultado, la verificación sigue visible como discrepancia. Investiga la operación original antes de cerrar. La revisión no cambia ventas, caja ni asientos.
- Las cuentas, revisiones y reservas se guardan bajo `negocios/{negocioId}` en `cuentas_transferencia`, `conciliaciones_transferencias` y `referencias_bancarias`. Cada revisión conserva una copia inmutable en `historial` con usuario, hora del servidor y versión. Una corrección actualiza la reserva en la misma transacción. Si otra persona modificó el registro, actualiza antes de volver a intentarlo.
- El CSV omite las fotos y enmascara el destino. Compártelo únicamente con personal autorizado.
