**# CONTRATO DE IMPLEMENTACIÓN — CONTABILIDAD Y ADMINISTRACIÓN**



\*\*Proyecto:\*\* ERP WILLATEC  

\*\*Origen:\*\* Feedback de reunión del 15/12/2026  

\*\*Prioridad:\*\* Alta  

\*\*Alcance:\*\* Backend, frontend, base de datos, permisos, notificaciones y automatizaciones.



\## 1. OBJETIVO GENERAL



Implementar las mejoras funcionales acordadas durante la reunión del 15/12/2026 para consolidar la operatividad del módulo de Contabilidad y Administración y su integración con Ventas, Compras, Gastos, Logística e Inventario.



No desarrollar funcionalidades aisladas ni duplicar procesos existentes. Revisar previamente la arquitectura actual y reutilizar los servicios, componentes, modelos, permisos y patrones disponibles.



La implementación debe garantizar consistencia financiera, trazabilidad, seguridad y continuidad de los procesos actuales.



\## 2. INSTRUCCIONES GENERALES PARA CODEX



Antes de implementar:



\- Auditar los módulos involucrados y sus relaciones.

\- Identificar funcionalidades existentes, incompletas o pendientes.

\- Revisar modelos, migraciones, controladores, servicios, rutas, componentes React y permisos.

\- Reutilizar los patrones existentes de aprobación de cotizaciones, notificaciones, licencias, hosting, Kardex y atención de órdenes de compra.

\- Identificar posibles impactos sobre registros existentes en producción.

\- Implementar por bloques funcionales, ejecutando pruebas después de cada bloque.



Restricciones:



\- No eliminar información histórica.

\- No ejecutar `migrate:fresh`, `db:wipe` ni operaciones destructivas.

\- No modificar migraciones que ya fueron ejecutadas en producción.

\- No crear tablas o servicios duplicados si existe una estructura reutilizable.

\- No cambiar funcionalidades ajenas al alcance.

\- No modificar permisos existentes de manera indiscriminada.

\- No realizar push ni deploy.

\- Mantener compatibilidad con PostgreSQL local y MySQL en producción.

\- Considerar producción en cPanel, PHP 8.3 y ausencia de SSH.

\- No iniciar servidores Laravel o Vite duplicados.

\- No utilizar servicios externos de pago sin autorización.



\---



\# BLOQUE 01 — GESTIÓN DE COMPROBANTES



\## RF-01. Reestructuración de tablas



\*\*Ubicación:\*\* Contabilidad y Administración → Comprobantes → Ventas, Compras y Gastos.



Modificar las tablas de comprobantes:



\- Retirar la columna Operación.

\- Retirar la columna RUC del emisor o receptor, según corresponda.

\- Incorporar la columna Fecha de vencimiento.

\- Mantener los demás campos necesarios para identificar el comprobante.

\- Conservar acciones, paginación, filtros y comportamiento responsive.



La eliminación de columnas corresponde únicamente a su visualización. No eliminar los campos de la base de datos ni del detalle del comprobante.



\## RF-02. Fecha de vencimiento



La fecha de vencimiento deberá visualizarse en:



\- Tabla de comprobantes.

\- Detalle del comprobante.

\- Módulo de Ventas.

\- Módulo de Compras.

\- Módulo de Gastos.

\- Cuentas por cobrar.

\- Cuentas por pagar.



Utilizar una fuente de información consistente, evitando almacenar fechas duplicadas que puedan quedar desactualizadas.



Si el comprobante no dispone de fecha de vencimiento, permitir su registro según el flujo correspondiente y mostrar claramente que está pendiente de definir.



Cuando existan cuotas con vencimientos independientes, conservar el cronograma de pagos y no reemplazarlo por una única fecha.



\## RF-03. Corrección del lector XML



Revisar el parser XML utilizado para importar comprobantes electrónicos.



El importe principal del comprobante deberá corresponder al monto total final de la factura, incluyendo IGV cuando corresponda.



Aplicar a:



\- Ventas.

\- Compras.

\- Gastos.



Consideraciones:



\- Identificar correctamente los campos del XML UBL.

\- Diferenciar subtotal, impuestos, descuentos, cargos y monto total.

\- No utilizar el subtotal como importe final.

\- No calcular nuevamente el IGV si ya está incluido.

\- Respetar la moneda original del comprobante.

\- Utilizar precisión decimal adecuada para importes monetarios.

\- Validar consistencia entre el XML y los importes registrados.



Revisar los comprobantes históricos potencialmente afectados por el error.



No corregir masivamente registros históricos sin generar previamente un diagnóstico de diferencias e impactos sobre pagos y saldos.



\*\*Criterio de aceptación:\*\* una factura con subtotal de S/ 100.00 e IGV de S/ 18.00 deberá registrarse con un importe total de S/ 118.00.



\---



\# BLOQUE 02 — TRANSFERENCIA ENTRE COMPRAS Y GASTOS



\## RF-04. Solicitud de transferencia



Permitir reclasificar comprobantes mediante los siguientes movimientos:



\- Compra → Gasto.

\- Gasto → Compra.



La clasificación dependerá de los lineamientos internos de WILLATEC y de la decisión del personal autorizado.



El sistema no deberá determinar automáticamente si un comprobante corresponde a compra o gasto.



El personal de Contabilidad podrá solicitar la transferencia desde el detalle o las acciones del comprobante.



El formulario deberá mostrar:



\- Identificación del comprobante.

\- Proveedor.

\- Moneda.

\- Importe total.

\- Clasificación actual.

\- Clasificación solicitada.

\- Cuenta por pagar asociada, si existe.

\- Motivo obligatorio de la solicitud.



\## RF-05. Flujo de aprobación



Reutilizar el patrón de aprobación existente en Cotizaciones.



Estados funcionales:



\- Pendiente.

\- Aprobada.

\- Rechazada.



Flujo:



1\. Contabilidad registra el comprobante manualmente o mediante XML.

2\. Identifica que el comprobante requiere reclasificación.

3\. Registra una solicitud de transferencia.

4\. El sistema notifica a los usuarios autorizados.

5\. Superadmin o Administrador autorizado revisa la solicitud.

6\. El usuario autorizado aprueba o rechaza.

7\. El sistema ejecuta la transferencia únicamente después de la aprobación.

8\. Se notifica el resultado al solicitante.



El rechazo deberá permitir registrar un motivo.



Evitar múltiples solicitudes pendientes para un mismo comprobante.



\## RF-06. Permisos de transferencia



Integrar los permisos con el sistema actual de roles y permisos.



\- Contabilidad: solicitar y consultar transferencias.

\- Superadmin: consultar, aprobar y rechazar.

\- Administrador: aprobar y rechazar únicamente cuando disponga del permiso asignado por Superadmin.



Los permisos deberán validarse en backend. Ocultar acciones no autorizadas en frontend no será suficiente.



\## RF-07. Integridad de la transferencia



Si el comprobante tiene una cuenta por pagar asociada, deberá conservarse dicha relación al cambiar su clasificación.



Mantener:



\- Identificación del comprobante.

\- XML y archivos adjuntos.

\- Proveedor.

\- Moneda.

\- Importe.

\- Fecha de emisión.

\- Fecha de vencimiento.

\- Cuenta por pagar.

\- Cuotas.

\- Pagos registrados.

\- Saldos pendientes.

\- Constancias de pago.

\- Historial y auditoría.



Si no existe cuenta por pagar, transferir únicamente el comprobante.



No duplicar comprobantes, cuentas por pagar, pagos ni movimientos financieros.



Ejecutar la operación mediante una transacción de base de datos.



Si el comprobante tiene relaciones con órdenes de compra, recepciones, inventario o Kardex, validar previamente el impacto. No eliminar ni revertir automáticamente movimientos físicos de inventario por una reclasificación contable.



Registrar usuario solicitante, usuario aprobador, fecha, motivo, clasificación anterior y nueva clasificación.



\---



\# BLOQUE 03 — REPORTE ECONÓMICO REFERENCIAL SUNAT



\## RF-08. Acceso al reporte



\*\*Ubicación:\*\* Módulo de Ventas.



Incorporar un botón denominado:



\*\*Estimación de pago SUNAT\*\*



El nombre deberá indicar que se trata de un cálculo provisional, sujeto a una futura definición tributaria oficial.



\## RF-09. Fórmula provisional



Implementar temporalmente la siguiente fórmula:



RESULTADO = TOTAL VENTAS - (TOTAL COMPRAS + TOTAL GASTOS)



Donde:



\- TOTAL VENTAS: suma de los importes totales de los comprobantes de venta.

\- TOTAL COMPRAS: suma de los importes totales de los comprobantes de compra.

\- TOTAL GASTOS: suma de los importes totales de los comprobantes de gasto.



Todos los importes deberán expresarse en soles.



Considerar los comprobantes independientemente de su estado de cobro o pago.



Una factura pendiente, parcialmente pagada o completamente pagada deberá participar en el cálculo por su importe correspondiente.



La fórmula deberá centralizarse en un servicio de backend para facilitar su modificación posterior.



No implementar todavía cálculos tributarios oficiales, tasas adicionales, reglas de crédito fiscal ni otras fórmulas no proporcionadas.



No generar obligaciones contables ni movimientos financieros a partir de este reporte.



\## RF-10. Periodo del reporte



Permitir seleccionar:



\- Año.

\- Mes específico.

\- Todos los meses del año.



Por defecto:



\- Año actual.

\- Periodo anual completo.



El reporte deberá utilizar el periodo seleccionado y mostrarlo claramente.



Utilizar inicialmente la fecha de emisión del comprobante como referencia temporal.



Revisar el tratamiento actual de comprobantes anulados, notas de crédito y notas de débito. No inventar reglas tributarias definitivas para estos documentos.



\## RF-11. Conversión de moneda



Antes de ejecutar el cálculo, identificar los comprobantes registrados en USD dentro del periodo seleccionado.



Si existen comprobantes en dólares, mostrar un modal con:



\- Tipo de comprobante.

\- Número.

\- Cliente o proveedor.

\- Fecha de emisión.

\- Importe original en USD.

\- Tipo de cambio aplicable.

\- Importe convertido a PEN.



Solicitar al usuario el tipo de cambio del día.



Valor referencial por defecto: 3.30.



Fórmula:



IMPORTE PEN = IMPORTE USD / TIPO DE CAMBIO



Validar que el tipo de cambio sea mayor que cero.



Identificar explícitamente si se utilizó el valor referencial de 3.30 o un valor ingresado por el usuario.



La conversión deberá realizarse exclusivamente para el reporte. No modificar la moneda ni los importes originales de los comprobantes.



\## RF-12. Modal de resultados



Mostrar un modal de resultados organizado en cuatro secciones.



\### Sección A — Ventas



\- Comprobantes considerados.

\- Importes originales.

\- Importes convertidos.

\- Total de ventas en PEN.



\### Sección B — Compras



\- Comprobantes considerados.

\- Importes originales.

\- Importes convertidos.

\- Total de compras en PEN.



\### Sección C — Gastos



\- Comprobantes considerados.

\- Importes originales.

\- Importes convertidos.

\- Total de gastos en PEN.



\### Sección D — Resultado general



\- Periodo seleccionado.

\- Total de ventas.

\- Total de compras.

\- Total de gastos.

\- Total de compras más gastos.

\- Resultado de la fórmula provisional.

\- Tipo de cambio utilizado.

\- Cantidad de comprobantes convertidos.



Identificar visualmente los comprobantes originalmente registrados en USD.



Mostrar el resultado incluso si es negativo. No convertir automáticamente un resultado negativo en cero.



Incluir el siguiente aviso:



"Cálculo referencial basado en una fórmula provisional. No representa una determinación oficial de obligaciones tributarias ante SUNAT."



\## RF-13. Exportación Excel



Permitir descargar el reporte en formato XLSX.



Estructura propuesta:



\- Hoja 1: Resumen general.

\- Hoja 2: Ventas.

\- Hoja 3: Compras.

\- Hoja 4: Gastos.

\- Hoja 5: Conversiones USD a PEN.



Incluir:



\- Periodo.

\- Fecha de generación.

\- Usuario generador.

\- Tipo de cambio.

\- Importes originales.

\- Moneda original.

\- Importes convertidos.

\- Totales.

\- Fórmula provisional.

\- Aviso de cálculo referencial.



Los valores exportados deberán coincidir exactamente con los resultados mostrados en pantalla.



Reutilizar las herramientas de exportación existentes en el ERP.



\---



\# BLOQUE 04 — DETALLE FINANCIERO DE VENTAS, COMPRAS Y GASTOS



\## RF-14. Información financiera



En el detalle de cada venta, compra y gasto, mostrar:



\- Número de comprobante.

\- Fecha de emisión.

\- Fecha de vencimiento.

\- Moneda.

\- Importe total.

\- Importe pagado o cobrado.

\- Saldo pendiente.

\- Estado financiero.

\- Condición de pago.

\- Cantidad de cuotas, cuando corresponda.



\## RF-15. Historial de pagos y cobros



Mostrar los pagos o cobros asociados al comprobante o cuenta financiera.



Por cada movimiento:



\- Fecha del pago.

\- Importe.

\- Moneda.

\- Método de pago.

\- Referencia de operación, si existe.

\- Cuota asociada, cuando corresponda.

\- Usuario responsable del registro.

\- Constancia de pago.



Diferenciar pagos parciales, completos y cuotas.



El saldo deberá calcularse a partir de los movimientos válidos registrados, respetando la lógica financiera existente.



No permitir duplicar pagos ni generar saldos inconsistentes.



\## RF-16. Constancias de pago



Permitir adjuntar constancias a cada movimiento de pago o cobro.



Formatos iniciales propuestos:



\- PDF.

\- JPG.

\- JPEG.

\- PNG.



Permitir:



\- Subir.

\- Visualizar.

\- Descargar.

\- Reemplazar, según permisos.



Validar tipo de archivo, tamaño y autorización.



Los archivos financieros no deberán quedar expuestos mediante URLs públicas sin control de acceso.



Registrar las modificaciones en auditoría.



\## RF-17. Filtros temporales



Incorporar filtros por año y mes en:



\- Ventas.

\- Compras.

\- Gastos.



Comportamiento:



\- Selección de año.

\- Selección de mes.

\- Opción Todos los meses.

\- Compatibilidad con búsqueda y filtros existentes.

\- Reiniciar paginación al modificar filtros.

\- Aplicar los mismos filtros a totales y exportaciones correspondientes.



\---



\# BLOQUE 05 — AUTOMATIZACIÓN DE COBRANZAS



\## RF-18. Configuración del destinatario



Al crear una cuenta por cobrar desde un comprobante de venta, solicitar obligatoriamente el correo electrónico destinado a los recordatorios de cobranza, salvo que el envío automático se encuentre deshabilitado.



Permitir seleccionar un correo registrado del cliente o ingresar otro correo válido.



Mostrar el siguiente aviso:



"Este correo electrónico será utilizado para enviar los recordatorios automáticos relacionados con el vencimiento y pago de la factura."



El correo deberá quedar asociado a la cuenta por cobrar específica.



Modificar el destinatario de una cuenta no deberá modificar automáticamente el correo de otras cuentas del cliente, a no ser que se especifique claramente marcando el recuadro de modificar destinario en todas las cuentas del cliente.



\## RF-19. Exclusión de entidades del Estado



En el mismo modal de creación de la cuenta por cobrar, incorporar un switch:



\*\*¿Es una entidad del Estado?\*\*



Estado predeterminado: desactivado.



Cuando se active:



\- Deshabilitar el campo de correo de cobranza.

\- Eliminar la obligatoriedad del correo.

\- Desactivar los envíos automáticos de esa cuenta.

\- Permitir continuar con su registro.

\- Mostrar el siguiente aviso:



"Según los lineamientos internos de la empresa, no se enviarán correos automáticos de cobranza para esta cuenta."



Esta configuración deberá aplicarse únicamente a la cuenta por cobrar seleccionada.



No afectar otras cuentas del mismo cliente, a no ser que se especifique claramente marcando la casilla de Aplicar en todas las cuentas del cliente.



\## RF-20. Administración del envío automático



En el detalle de cada cuenta por cobrar, permitir habilitar o deshabilitar los recordatorios automáticos.



Al deshabilitar:



\- Solicitar confirmación.

\- Detener futuros envíos.

\- Conservar el historial de correos anteriores.



Al habilitar:



\- Solicitar confirmación.

\- Solicitar o validar el correo destinatario.

\- Informar que los recordatorios se enviarán diariamente a las 10:00 a. m., cuando corresponda.

\- Aplicar las reglas de vencimiento y saldo pendiente.



No generar automáticamente todos los correos correspondientes a días anteriores.



\## RF-21. Programación diaria



Implementar el envío automático de recordatorios a las:



\*\*10:00 a. m. — America/Lima\*\*



Reutilizar el patrón existente de automatizaciones de Licencias y Hosting.



Considerar:



\- Laravel Scheduler.

\- Cron Jobs de cPanel.

\- Compatibilidad con el entorno sin SSH.

\- Prevención de ejecuciones simultáneas.

\- Prevención de correos duplicados.

\- Registro de errores.

\- Reintentos controlados.



No depender exclusivamente de un proceso `queue:work` permanente si el hosting no lo permite.



La ejecución de los recordatorios será diaria, incluyendo fines de semana y feriados, salvo que posteriormente se establezca otra regla de negocio.



\## RF-22. Tipos de correo



\### Tipo 1 — Recordatorio de vencimiento



Condiciones:



\- Cuenta por cobrar con saldo pendiente.

\- Envíos automáticos habilitados.

\- Correo válido.

\- Fecha actual comprendida entre los 10 días anteriores al vencimiento y el mismo día de vencimiento, inclusive.



Frecuencia: una vez al día a las 10:00 a. m.



Contenido:



\- Cliente.

\- Número de factura.

\- Fecha de emisión.

\- Fecha de vencimiento.

\- Moneda.

\- Importe total.

\- Importe abonado.

\- Saldo pendiente.

\- Días restantes.

\- Mensaje de recordatorio.



\### Tipo 2 — Recordatorio de factura vencida



Condiciones:



\- Fecha actual posterior a la fecha de vencimiento.

\- Saldo pendiente mayor que cero.

\- Envíos automáticos habilitados.

\- Correo válido.



Frecuencia: una vez al día a las 10:00 a. m.



Contenido:



\- Cliente.

\- Número de factura.

\- Fecha de vencimiento.

\- Días de atraso.

\- Importe total.

\- Pagos realizados.

\- Saldo pendiente actualizado.

\- Solicitud de regularización.



Si se registra un pago parcial, continuar enviando los recordatorios únicamente por el saldo restante.



Detener los envíos cuando la cuenta quede completamente pagada.



\### Tipo 3 — Confirmación y agradecimiento de pago



Condiciones:



\- Pago completo registrado y validado según el flujo financiero existente.

\- Saldo pendiente igual a cero.

\- Envíos automáticos habilitados.

\- Correo válido.



Frecuencia: una sola vez por liquidación completa de la cuenta.



Enviar automáticamente después de confirmar la transacción financiera.



No esperar hasta las 10:00 a. m. del día siguiente.



Contenido:



\- Confirmación de recepción del pago.

\- Identificación de la factura.

\- Importe cancelado.

\- Agradecimiento por el cumplimiento.

\- Mensaje comercial indicando que WILLATEC queda atento a sus próximos requerimientos.



No enviar un agradecimiento de cancelación completa cuando solamente se haya registrado un pago parcial.



\## RF-23. Plantillas de correo



Implementar tres plantillas diferenciadas, reutilizando la identidad corporativa y estructura de correos existente.



\### Plantilla 1



Asunto: Recordatorio de vencimiento — Factura \[NÚMERO]



Estimado(a) \[CLIENTE]:



Le recordamos que la factura \[NÚMERO], con fecha de vencimiento \[FECHA], mantiene un saldo pendiente de \[MONEDA] \[SALDO].



Agradeceremos considerar su programación de pago dentro del plazo correspondiente.



Quedamos atentos a cualquier consulta.



Saludos cordiales,  

WILLATEC S.A.C.



\### Plantilla 2



Asunto: Recordatorio de factura vencida — \[NÚMERO]



Estimado(a) \[CLIENTE]:



Le informamos que la factura \[NÚMERO], cuyo vencimiento fue el \[FECHA], mantiene un saldo pendiente de \[MONEDA] \[SALDO].



Agradeceremos su apoyo con la regularización del pago o la confirmación de su fecha estimada.



Quedamos atentos a sus comentarios.



Saludos cordiales,  

WILLATEC S.A.C.



\### Plantilla 3



Asunto: Confirmación y agradecimiento de pago — Factura \[NÚMERO]



Estimado(a) \[CLIENTE]:



Confirmamos el registro y validación del pago correspondiente a la factura \[NÚMERO].



Agradecemos su confianza y el cumplimiento de sus compromisos.



Quedamos atentos a sus próximos requerimientos para continuar brindándole nuestras soluciones y servicios.



Saludos cordiales,  

WILLATEC S.A.C.



\## RF-24. Historial de correos



En el detalle de la cuenta por cobrar, incorporar una sección denominada Historial de comunicaciones.



Mostrar:



\- Tipo de correo.

\- Destinatario.

\- Asunto.

\- Fecha.

\- Hora.

\- Estado.

\- Número de intentos, si corresponde.

\- Error registrado, cuando exista.



Estados funcionales:



\- Pendiente.

\- Enviado.

\- Fallido.

\- Omitido, cuando corresponda.



No marcar un correo como enviado si el servicio de correo reportó un error.



Diferenciar el envío aceptado por el servicio de correo de la confirmación efectiva de entrega al destinatario.



\## RF-25. Prevención de duplicados



Garantizar idempotencia en las automatizaciones.



Un mismo recordatorio no deberá enviarse más de una vez por cuenta, tipo de correo y fecha programada.



La confirmación de pago deberá enviarse una sola vez por liquidación completa.



Controlar:



\- Ejecuciones simultáneas del scheduler.

\- Reintentos.

\- Reinicios del servidor.

\- Registros concurrentes de pagos.

\- Fallos parciales del proceso.



Antes de enviar, volver a verificar saldo pendiente, estado financiero y configuración de correos.



\---



\# BLOQUE 06 — ALERTAS DE CHEQUES



\## RF-26. Alertas de vencimiento o cobro



Los cheques registrados que impliquen una salida de fondos deberán generar alertas antes de su fecha programada de cobro.



Objetivo:



Recordar a Administración y Superadmin que deben disponer de fondos suficientes para evitar el rechazo del cheque.



La cantidad de días de anticipación deberá ser configurable.



Como propuesta inicial, utilizar:



\- 10 días antes.

\- 5 día antes.

\- 3 día antes.

\- El mismo día del cobro.



No fijar estos valores permanentemente en el código.



\## RF-27. Notificaciones internas



Generar notificaciones para los usuarios autorizados.



Contenido:



\- Número de cheque.

\- Banco o cuenta bancaria.

\- Beneficiario.

\- Moneda.

\- Importe.

\- Fecha programada de cobro.

\- Días restantes.

\- Enlace al detalle del cheque.



Mensaje referencial:



"El cheque \[NÚMERO] tiene fecha de cobro programada para el \[FECHA] por un importe de \[MONEDA] \[MONTO]. Verifique la disponibilidad de fondos en la cuenta bancaria correspondiente."



\## RF-28. Notificaciones por correo



Enviar también alertas por correo a Administración y Superadmin.



Los destinatarios serán configurables y proporcionados posteriormente.



No utilizar correos inventados ni direcciones fijas dentro del código.



Registrar el historial de envíos y evitar duplicados.



No generar nuevas alertas para cheques anulados, cancelados o cuyo cobro ya fue confirmado.



El sistema deberá recordar la necesidad de disponer de fondos, pero no afirmar que existe saldo bancario suficiente sin una integración bancaria que lo confirme.



\---



\# BLOQUE 07 — COMPRAS, RECEPCIONES E INVENTARIO



\## RF-29. Separación de responsabilidades



Establecer una separación clara entre el registro comercial, financiero y logístico.



\### Contabilidad



Responsable de:



\- Registro de comprobantes.

\- XML y PDF de facturas.

\- Precio y costo de adquisición.

\- Moneda.

\- Impuestos.

\- Condiciones de pago.

\- Cuentas por pagar.

\- Fechas de vencimiento.

\- Pagos y constancias.



\### Logística



Responsable de:



\- Recepción física de productos.

\- Cantidades recibidas.

\- Series.

\- Almacén o ubicación, cuando corresponda.

\- Observaciones de recepción.

\- Evidencias físicas.

\- Preparación y atención de órdenes de compra.



Los campos financieros deberán mantenerse protegidos mediante los permisos correspondientes.



\## RF-30. Modal de recepción



Al registrar o confirmar una recepción parcial o completa, mostrar un modal similar al flujo existente de Kardex.



Reutilizar los componentes y servicios actuales de Inventario.



Mostrar por producto:



\- Código.

\- Descripción.

\- Cantidad solicitada.

\- Cantidad previamente recibida.

\- Cantidad pendiente.

\- Cantidad a recibir.

\- Series, cuando corresponda.

\- Almacén o ubicación, si existe.

\- Observaciones.



Validaciones:



\- No recibir cantidades superiores a las pendientes sin un flujo autorizado.

\- Validar las series obligatorias.

\- No duplicar números de serie.

\- Validar correspondencia entre cantidad recibida y cantidad de series.

\- No generar movimientos duplicados de inventario.

\- Mantener trazabilidad con la compra y recepción.



\## RF-31. Recepciones parciales y completas



Permitir múltiples recepciones para una misma compra.



Cada recepción deberá conservar:



\- Fecha.

\- Usuario responsable.

\- Productos.

\- Cantidades.

\- Series.

\- Observaciones.

\- Evidencias, cuando corresponda.

\- Movimientos de inventario asociados.



Actualizar el estado de recepción de acuerdo con las cantidades efectivamente recibidas.



No incrementar el stock por el simple registro de una factura.



El movimiento de inventario deberá producirse únicamente cuando se confirme la recepción física correspondiente.



Utilizar transacciones e idempotencia para evitar duplicaciones.



\## RF-32. Ubicación de la factura



La factura deberá asociarse al registro de Compra y no depender de una recepción física individual.



Modelo funcional:



\- Compra: información comercial y financiera.

\- Recepción: información física y logística.

\- Comprobante: información tributaria y documental.

\- Cuenta por pagar: obligaciones financieras.

\- Kardex: movimientos de inventario.



Una compra podrá tener múltiples recepciones.



Revisar la cardinalidad existente entre compras y comprobantes para soportar facturación parcial o múltiples comprobantes cuando corresponda.



No obligar a Logística a registrar precios, impuestos o información contable para confirmar una recepción.



Permitir que Contabilidad registre o complete la documentación financiera según el flujo existente, manteniendo su relación con la compra.



\---



\# BLOQUE 08 — DISPONIBILIDAD Y ATENCIÓN DE ÓRDENES DE COMPRA



\## RF-33. Evaluación de disponibilidad



Cuando una recepción u otro movimiento válido incremente el stock, evaluar las órdenes de compra de clientes pendientes de atención.



Determinar si existe stock suficiente para atender todos los productos pendientes de la orden.



Considerar:



\- Stock disponible.

\- Cantidades pendientes de atención.

\- Productos con series.

\- Stock reservado o comprometido, si existe.

\- Atenciones parciales previas.

\- Órdenes concurrentes que requieren los mismos productos.



No considerar como disponible el stock ya comprometido para otra orden cuando exista un mecanismo de reserva.



Si el sistema no dispone de reservas, identificar este riesgo antes de generar alertas de disponibilidad garantizada.



\## RF-34. Notificación de orden lista para atención



Cuando una orden pase de no contar con disponibilidad suficiente a contar con los productos necesarios, generar una notificación a los responsables de su atención.



Mensaje referencial:



"La orden de compra \[NÚMERO] cuenta con los productos necesarios y se encuentra lista para iniciar su atención."



Incluir acceso directo al detalle.



Evitar generar notificaciones repetitivas mientras la disponibilidad no cambie.



La disponibilidad no deberá marcar automáticamente la orden como atendida.



\## RF-35. Preparación de atención



Mantener y reutilizar el flujo de preparación de atención existente dentro de cada orden de compra.



Permitir identificar:



\- Productos a entregar.

\- Cantidades.

\- Series.

\- Responsable de preparación.

\- Estado de preparación.

\- Entregas parciales, cuando corresponda.



No duplicar movimientos de salida si estos ya son gestionados por el flujo actual.



\## RF-36. Confirmación de entrega



Antes de marcar una atención como completada, solicitar:



\- Evidencia de entrega obligatoria.

\- Nombre de la persona que recibió.

\- Lugar o dirección de entrega.

\- Fecha y hora de entrega.

\- Observaciones opcionales.



Permitir adjuntar imágenes y documentos de sustento.



La evidencia deberá asociarse a la atención correspondiente, especialmente cuando existan entregas parciales.



La orden deberá pasar a atendida únicamente cuando se cumplan las cantidades requeridas y las condiciones del flujo actual.



Registrar el usuario que confirmó la entrega.



Mantener el historial de atenciones y evidencias.



\---



\# BLOQUE 09 — SEGURIDAD, AUDITORÍA Y CONSISTENCIA



\## RNF-01. Roles y permisos



Integrar todas las funcionalidades con los roles existentes.



No crear nuevos roles innecesariamente.



Crear únicamente los permisos adicionales requeridos, reutilizando el catálogo de permisos actual.



Los permisos deberán proteger:



\- Solicitudes de transferencia.

\- Aprobaciones y rechazos.

\- Consulta de información financiera.

\- Registro de pagos.

\- Gestión de constancias.

\- Configuración de cobranza.

\- Gestión de cheques.

\- Recepciones.

\- Confirmación de entregas.

\- Exportación de reportes.



\## RNF-02. Auditoría



Registrar acciones relevantes mediante el mecanismo de auditoría existente.



Como mínimo:



\- Usuario.

\- Acción.

\- Entidad afectada.

\- Fecha y hora.

\- Valores anteriores y nuevos, cuando corresponda.

\- Resultado de la operación.



No almacenar credenciales ni información sensible innecesaria en logs.



\## RNF-03. Integridad



Utilizar transacciones para operaciones que involucren múltiples entidades relacionadas.



Aplicar idempotencia donde exista riesgo de duplicación.



Mantener consistencia entre:



\- Comprobantes.

\- Compras.

\- Gastos.

\- Ventas.

\- Cuentas financieras.

\- Pagos.

\- Inventario.

\- Recepciones.

\- Atenciones.

\- Notificaciones.



\## RNF-04. Interfaz



Mantener el diseño actual del ERP.



Reutilizar:



\- Modales.

\- Tablas.

\- Filtros.

\- Selectores.

\- Notificaciones.

\- Badges de estados.

\- Componentes de carga de archivos.

\- Paginación.

\- Modo claro y oscuro.



Incorporar estados de carga, mensajes de error y confirmaciones para operaciones sensibles.



Evitar botones que no ejecuten una funcionalidad completa.



\## RNF-05. Compatibilidad con producción



Garantizar compatibilidad con:



\- Laravel 12.

\- React.

\- PHP 8.3.

\- PostgreSQL local.

\- MySQL en producción.

\- cPanel sin SSH.

\- Cron Jobs disponibles.



Para nuevas migraciones y seeders, entregar también los scripts SQL compatibles con MySQL necesarios para su aplicación controlada desde phpMyAdmin.



Los scripts deberán preservar registros existentes y respetar las dependencias de ejecución.



No aplicar cambios directamente en producción.



\---



\# BLOQUE 10 — PLAN DE IMPLEMENTACIÓN



Ejecutar en el siguiente orden, ajustando dependencias según la auditoría inicial:



\## Fase 1. Base financiera



\- Corrección del parser XML.

\- Fechas de vencimiento.

\- Reestructuración de comprobantes.

\- Filtros temporales.

\- Detalles financieros.

\- Historial de pagos.

\- Constancias.



\## Fase 2. Reclasificación de comprobantes



\- Solicitudes de transferencia.

\- Permisos.

\- Aprobación y rechazo.

\- Notificaciones.

\- Integridad de cuentas por pagar.

\- Auditoría.



\## Fase 3. Reporte económico



\- Selección de periodo.

\- Conversión monetaria.

\- Fórmula provisional.

\- Modal de resultados.

\- Exportación Excel.



\## Fase 4. Automatizaciones financieras



\- Configuración de cobranza.

\- Exclusión de entidades del Estado.

\- Plantillas de correo.

\- Scheduler.

\- Historial de envíos.

\- Idempotencia.

\- Alertas de cheques.



\## Fase 5. Integración logística



\- Recepciones.

\- Series.

\- Kardex.

\- Separación de responsabilidades.

\- Relación entre compras y comprobantes.

\- Disponibilidad de stock.

\- Notificaciones de atención.

\- Evidencias de entrega.



\## Fase 6. Validación integral



\- Pruebas unitarias.

\- Pruebas de integración.

\- Pruebas de permisos.

\- Pruebas de concurrencia.

\- Pruebas de regresión.

\- Build frontend.

\- Validación de compatibilidad con producción.



\---



\# BLOQUE 11 — CRITERIOS DE ACEPTACIÓN



La implementación no deberá considerarse finalizada hasta validar los siguientes escenarios.



\### Comprobantes



\- \[ ] Las columnas solicitadas ya no aparecen en las tablas.

\- \[ ] Las fechas de vencimiento se visualizan correctamente.

\- \[ ] Los XML registran el importe total incluyendo IGV cuando corresponde.

\- \[ ] Se conserva la moneda original.



\### Transferencias



\- \[ ] Contabilidad puede solicitar Compra → Gasto.

\- \[ ] Contabilidad puede solicitar Gasto → Compra.

\- \[ ] Superadmin puede aprobar y rechazar.

\- \[ ] Administrador solo puede aprobar con permiso.

\- \[ ] La cuenta por pagar y sus pagos se conservan.

\- \[ ] No se duplican comprobantes.

\- \[ ] Se conserva la auditoría.



\### Reporte económico



\- \[ ] Se puede seleccionar año y mes.

\- \[ ] Se consideran facturas pagadas y pendientes.

\- \[ ] Se identifican los comprobantes en USD.

\- \[ ] Se solicita el tipo de cambio.

\- \[ ] El cálculo coincide con la fórmula provisional.

\- \[ ] El Excel coincide con el modal.

\- \[ ] Se identifica el carácter referencial del resultado.



\### Gestión financiera



\- \[ ] Se visualizan pagos parciales y completos.

\- \[ ] Se visualizan fechas y métodos de pago.

\- \[ ] Se pueden adjuntar constancias.

\- \[ ] Los saldos son consistentes.



\### Cobranza



\- \[ ] Se solicita correo al crear una cuenta por cobrar.

\- \[ ] Se puede excluir una cuenta individual.

\- \[ ] El recordatorio comienza 10 días antes del vencimiento.

\- \[ ] Se envían recordatorios de vencimiento hasta el mismo día.

\- \[ ] Se envían recordatorios de mora desde el día siguiente.

\- \[ ] Los pagos parciales actualizan el saldo comunicado.

\- \[ ] El pago completo detiene los recordatorios.

\- \[ ] El agradecimiento se envía una sola vez.

\- \[ ] Se conserva el historial de correos.

\- \[ ] No se producen envíos duplicados.

\- \[ ] Los recordatorios se programan a las 10:00 a. m., hora de Lima.



\### Cheques



\- \[ ] Se generan alertas según la anticipación configurada.

\- \[ ] Los destinatarios son configurables.

\- \[ ] Se generan notificaciones internas.

\- \[ ] Se registra el historial de correos.

\- \[ ] No se alerta sobre cheques anulados o cobrados.



\### Logística



\- \[ ] Se pueden registrar recepciones parciales y completas.

\- \[ ] Se registran correctamente las series.

\- \[ ] No se duplican movimientos de Kardex.

\- \[ ] Contabilidad mantiene el control de los datos financieros.

\- \[ ] La factura se relaciona con la compra.

\- \[ ] Se notifica cuando existe disponibilidad para atender una orden.

\- \[ ] Se mantiene el flujo de preparación existente.

\- \[ ] La confirmación de entrega exige evidencia.

\- \[ ] Se conserva la trazabilidad de las atenciones.



\---



\# BLOQUE 12 — ENTREGABLES FINALES



Al finalizar, entregar un informe técnico conciso con:



1\. Diagnóstico inicial.

2\. Funcionalidades existentes reutilizadas.

3\. Requerimientos implementados.

4\. Archivos creados y modificados.

5\. Migraciones y seeders nuevos.

6\. Permisos agregados.

7\. Scripts SQL para producción.

8\. Configuración de Cron Jobs requerida.

9\. Variables de entorno adicionales, si existen.

10\. Resultados de pruebas.

11\. Resultado del build frontend.

12\. Riesgos o incompatibilidades detectadas.

13\. Decisiones técnicas adoptadas.

14\. Requerimientos pendientes de definición empresarial.

15\. Instrucciones de despliegue y validación.



No declarar una funcionalidad como operativa si no fue implementada y probada.



No simular resultados de pruebas.



Si existe un bloqueo técnico o una decisión empresarial pendiente, documentarlo sin inventar reglas de negocio.



\---



\# DEFINICIONES EMPRESARIALES PENDIENTES



Las siguientes decisiones serán proporcionadas o confirmadas posteriormente:



\- Fórmula tributaria oficial para el cálculo relacionado con SUNAT.

\- Correos destinatarios de alertas de cheques.

\- Días definitivos de anticipación de alertas de cheques.

\- Límites de tamaño y conservación de evidencias y constancias.



Estas definiciones no deberán bloquear la implementación de las funcionalidades independientes.



Las reglas provisionales deberán permanecer configurables y claramente identificadas.



\# INSTRUCCIÓN FINAL



Implementar las mejoras de manera incremental, reutilizando la arquitectura actual del ERP.



Priorizar la operatividad real de los procesos, la integridad de los datos, la seguridad y la trazabilidad.



No limitarse a cambios visuales.



No realizar deploy ni modificar producción sin autorización expresa.



Optimizar el consumo de tokens: evitar explicaciones extensas durante la ejecución, lecturas repetitivas, cambios innecesarios y reportes redundantes. Comunicar resultados concretos, bloqueos reales y decisiones relevantes.

