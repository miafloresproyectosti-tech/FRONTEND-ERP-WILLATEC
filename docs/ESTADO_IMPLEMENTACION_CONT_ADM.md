# Estado de Contabilidad y Administración

| RF | Estado | Evidencia o pendiente |
| --- | --- | --- |
| 01 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Tabla sin Operación. Confirmar presentación por pestaña. |
| 02 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Registro manual y XML admiten fecha pendiente. Prueba funcional de definición posterior y sincronización de la CxP aprobada. Pendiente validación visual. |
| 03 | IMPLEMENTADO Y VALIDADO PARA XML UBL | Se previsualizó y registró una factura con subtotal 100.00, IGV 18.00 y total 118.00. Pendiente diagnóstico de históricos. |
| 04 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Solicitud de transferencia y motivo registrados. |
| 05 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Aprobación y rechazo administrativos. Reclasificación cubierta en la suite histórica. |
| 06 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Permiso de aprobación delegado y denegación por rol cubiertos en reclasificación. |
| 07 | IMPLEMENTADO Y VALIDADO | Transferencia conserva identificador, cuenta, cronograma, abono asignado y constancia privada. |
| 08 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Acceso contable al reporte. Pendiente comprobar en interfaz. |
| 09 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Cálculo referencial incluido en pruebas históricas. Fórmula oficial pendiente. |
| 10 | IMPLEMENTADO Y VALIDADO EN API | El mes incluye el primero y el último día y excluye documentos de los meses adyacentes. |
| 11 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Conversión USD mediante tipo de cambio editable, cubierta en pruebas históricas. |
| 12 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Resultados del backend en el modal. Pendiente cotejo visual. |
| 13 | IMPLEMENTADO Y VALIDADO | Se generó y reabrió un XLSX a partir del JSON real de la API de prueba y se compararon resumen, filas y conversiones. |
| 14 | IMPLEMENTADO Y VALIDADO | Cronograma y saldos individuales de CxP y CxC. Pruebas P02 aprobadas. |
| 15 | IMPLEMENTADO Y VALIDADO | Abonos y asignación explícita por cuota con historial. Pruebas P02 aprobadas. |
| 16 | IMPLEMENTADO Y VALIDADO | CxP y CxC con subida, reemplazo, descarga y denegación por rol. |
| 17 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Probados límites mensuales de SUNAT. Falta recorrido de filtros de emisión en pantallas de CxP y CxC. |
| 18 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Destinatario configurable por cuenta. |
| 19 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Exclusión de entidades estatales. |
| 20 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Interruptor global desactivado por defecto. |
| 21 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Cobranza diaria a las 10:00 hora Lima. |
| 22 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Recordatorios y agradecimientos con correo simulado en pruebas históricas. |
| 23 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Plantillas de cobranza implementadas. Pendiente cotejo administrativo. |
| 24 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Historial y conciliación administrativa de resultados inciertos de cobranza. |
| 25 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Tres intentos, clave única y bloqueo de reenvío automático ante incertidumbre. |
| 26 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Alertas por vencimiento y plazo configurable. |
| 27 | IMPLEMENTADO — VALIDACIÓN PENDIENTE | Una alerta interna por cheque, vencimiento y plazo. |
| 28 | PARCIAL | Recuperación de intento interrumpido, conciliación administrativa y reintento simulado validados. Pendiente validar concurrencia en MySQL/PostgreSQL. |
| 29 | PARCIAL | Protección de costos y facturas en la API logística y redacción anidada, con pruebas por rol. Falta revisar acceso directo a archivos almacenados en el disco público y probar los permisos de exportación en todos los perfiles. |
| 30 | IMPLEMENTADO — VALIDACIÓN VISUAL PENDIENTE | Cantidades y series se conservan. Costos de recepción omitidos en escritura y lectura de Logística. Factura de proveedor oculta en su formulario. |
| 31 | IMPLEMENTADO Y VALIDADO | Pruebas de recepciones parciales, duplicados de serie y movimiento Kardex único aprobadas. |
| 32 | PARCIAL POR DEFINICIÓN FUNCIONAL | Obligaciones separadas por factura y bloqueo probado para provisiones con abono o cheque. Conciliación definitiva fuera de este cierre. |
| 33 | VALIDACIÓN PARCIAL | Competencia secuencial entre dos OC con y sin series, reserva propia y ajena. Falta concurrencia real en MySQL y PostgreSQL. |
| 34 | IMPLEMENTADO — VALIDACIÓN VISUAL PENDIENTE | Aviso idempotente en pruebas de transición. Pendiente abrir el enlace desde el centro de notificaciones. |
| 35 | VALIDACIÓN PARCIAL | Preparación con cantidades y series, validación de reserva vigente y rechazo de reserva ajena. Falta preparación simultánea con dos conexiones. |
| 36 | VALIDACIÓN PARCIAL | Confirmación parcial, evidencia privada y salida Kardex idempotente probadas. Falta confirmar simultaneidad con dos conexiones. |


## Decisiones, migraciones y validación pendiente

- P02. Conservar los movimientos históricos sin cuota. Crear cronogramas explícitos sobre el saldo disponible. Sin asignación retroactiva ni FIFO.
- P05. La conciliación explícita debe permitir asignar movimientos existentes a facturas sin duplicar obligaciones ni modificar Kardex. Falta definir el tratamiento de cheques pendientes cuando se facturan varios montos o monedas.
- Disponibilidad referencial. Validar reservas y stock en la transacción de entrega, especialmente si dos OC compiten por el mismo stock.
- Historial del contrato. 33 pruebas aprobadas, 229 aserciones y build aprobado. Los resultados focalizados de P02 corresponden a la ejecución anterior.

### MySQL

Ejecutar en orden, solo si la migración equivalente está pendiente. Revisar esquema e historial antes de cada paso.

1. [Constancias](fase-1-constancias.mysql.sql)
2. [Transferencias](fase-2-transferencias.mysql.sql)
3. [Cobranza](fase-4-cobranza.mysql.sql)
4. [Evidencias](fase-5-evidencias.mysql.sql)
5. [Disponibilidad](cierre-disponibilidad.mysql.sql)
6. [Cuotas explícitas](cierre-cuotas.mysql.sql)

Delegar aprobación de transferencias con `contabilidad.comprobantes.transferencias.aprobar`. Mantener `CONTABILIDAD_ENVIAR_CORREOS=false` y revisar plazos y destinatarios de cheques y el cron de Laravel cada minuto antes de producción. Validar migraciones sobre copias de MySQL y PostgreSQL.

### Pasos de comprobación visual

1. Abrir Comprobantes con rol contable y recorrer Compra, Venta y Gastos. Cotejar columnas Operación y RUC según RF-01. Revisar un vencimiento definido y otro pendiente.
2. Filtrar CxP y CxC por emisión con un registro en cada límite y otro fuera. Comparar las filas con la API.
3. Generar estimación SUNAT con datos PEN y USD y descargar el XLSX. Cotejar periodo, tipo de cambio, subtotales y saldo contra el JSON.
4. Abrir la OC desde su notificación. Preparar y confirmar una atención parcial con evidencia. Cotejar saldo pendiente y salida única de Kardex.

## Validación de esta continuación

- SQLite en memoria. Transferencia con relaciones financieras, constancia CxP privada, facturación parcial, recuperación de cheque, filtrado JSON y atenciones con series y sin series. Estimación SUNAT contrastada en backend. Se corrigieron datos de preparación de las pruebas de transferencia y reservas.
- Build frontend aprobado con advertencias de tamaño de paquetes. En esa ejecución quedaron pendientes el cotejo de XLSX, el recorrido visual, las constancias CxC y la concurrencia.
- Conciliación administrativa de cheques desde el servidor con `cheques:conciliar-correo {alerta} {destinatario} {resultado} {motivo}`. Registrar `enviado` o `fallido_confirmado` solo tras verificar el resultado. Un fallo confirmado admite hasta tres intentos mientras el mismo cheque y vencimiento sigan vigentes.
- Esta continuación reutiliza el historial JSON de cheques y las migraciones existentes. Sin SQL incremental nuevo, push, deploy, cambios en producción ni correo real.

## Cierre técnico

### Resultados de esta ejecución

- Suite focalizada en SQLite. 14 pruebas y 156 aserciones aprobadas. La prueba separada de previsualización y PDF autorizado de OC emitida pasó con 23 aserciones. Incluye transferencias, abonos y cheques provisionales, constancias CxC, XML, recepción, Kardex y disponibilidad.
- XLSX generado en memoria y cotejado con el JSON capturado del endpoint SUNAT. Coinciden encabezado, totales, detalle y fila USD. La estimación se conserva como referencial.
- Build frontend aprobado. Vite advierte sobre el tamaño de algunos paquetes.
- La ruta declarada para la notificación coincide con el enlace generado. El recorrido visual continúa pendiente.

### Diagnóstico P05

- `Compra` tiene varios `Comprobante`. `CuentaPorPagar` referencia la compra y, después de facturar, el comprobante. La provisión usa `comprobante_id = null`. Los `Pago` referencian una sola cuenta y sus asignaciones JSON corresponden a cuotas de esa misma cuenta.
- `Cheque` se relaciona con varias cuentas por `cheque_aplicaciones`, que registra compra, cuenta e importe. Los estados son registrado, entregado, cobrado, anulado y devuelto. Cobrar genera pagos y la devolución o anulación del cheque cobrado revierte sus pagos vinculados.
- Una provisión con pago histórico, cuotas, cheques o moneda distinta queda sin vincular automáticamente. Crear una obligación por factura mientras la provisión está activa duplica el compromiso.
- Propuesta mínima después de definir reglas. Conservar cada pago o cheque original y registrar su aplicación explícita a cuentas por factura con importe, moneda, referencia y auditoría. Bloquear compra, provisión y cuentas en orden, comprobar límites y evitar doble descuento del pasivo. Un cheque ya cobrado debe rastrearse a través de su pago para que ambos objetos representen un único desembolso.
- Si se aprueba, agregar una tabla de aplicaciones con claves foráneas, restricciones de importe e idempotencia. Definir si se permite aplicar un cheque pendiente, cómo revertir aplicaciones y qué tipo de cambio, fecha y redondeo corresponden. Esta ejecución conserva el bloqueo y no agrega migraciones.

### Pendientes funcionales y QA

- Seguridad. Queda pendiente migrar a almacenamiento privado las facturas y los comprobantes adjuntos de los flujos que aún usan el disco público, y revocar los enlaces heredados. Los PDF nuevos de OC emitidas se guardan en disco privado. Quitar las rutas del JSON no revoca enlaces públicos previamente emitidos. Validar la matriz de roles en exportaciones y los adjuntos heredados antes de producción.
- Disponibilidad. La OC se bloquea antes de leer reservas o bloquear la atención. Las salidas adquieren bloqueos de producto en orden estable. Las pruebas SQLite demuestran las reglas y la idempotencia secuencial. Para aceptación se necesitan dos conexiones independientes a MySQL y PostgreSQL con una base aislada. Casos obligatorios: completar y cancelar al mismo tiempo, reservar con productos en orden inverso, liberar reservas, confirmar dos veces y comprobar stock, Kardex, atenciones y notificaciones al terminar ambas transacciones.
- El cotejo estático confirmó la correspondencia de los seis scripts con las migraciones 000001 a 000006. Falta ejecutar instalación y recuperación tras DDL parcial en una copia aislada de MySQL y migraciones equivalentes en PostgreSQL. Se detectó un servicio PostgreSQL local, sin una base QA identificada, y no se usó ninguna base real.
- Pendientes visuales. Matriz de botones de Logística y Contabilidad, pestañas de comprobantes, filtros CxP/CxC y navegación desde la notificación.
- El interruptor de correo permanece desactivado por defecto. Únicamente se ejecutaron simulaciones con el transporte interceptado. Sin push, merge, deploy ni cambios en producción.
