# Brechas funcionales y de validación

| Brecha | AS-IS | TO-BE o validación pendiente | Estado |
| --- | --- | --- | --- |
| Conciliación de provisiones · D05 · RF-32 | Una compra puede tener varias facturas. La provisión elegible se vincula a una factura. Pagos históricos, cuotas, cheques o moneda distinta impiden ese enlace y bloquean generar otra obligación desde la factura mientras siga la provisión activa. | Decidir cómo distribuir adelantos entre facturas, tratar un cheque pendiente o ya cobrado, resolver diferencias de moneda y revertir aplicaciones. Después, registrar aplicaciones auditables que conserven los movimientos y Kardex. | REQUIERE DEFINICIÓN DE NEGOCIO |
| Concurrencia de reservas · D04 · RF-33–36 | Bloqueos y revalidación en preparación y entrega. Competencia entre órdenes e idempotencia comprobadas secuencialmente en SQLite. | Ejecutar dos conexiones independientes en MySQL y PostgreSQL para competir por stock, liberar, preparar y confirmar entregas simultáneas. | PARCIAL |
| Archivos financieros y permisos · D03–D05 · RF-29–30 | La API restringe campos y escrituras de Logística. Los PDF nuevos de OC emitidas se guardan en privado. Constancias CxP/CxC privadas y probadas. | Migrar adjuntos financieros que aún usan disco público, revocar enlaces heredados y verificar la matriz visual de permisos y exportaciones. | PARCIAL |
| Automatizaciones financieras · D07 · RF-18–28 | Avisos internos independientes del correo. Envíos financieros desactivados por defecto. Hay exclusiones, historial, reintentos y revisión de resultados inciertos. | Probar ejecución concurrente en motores de producción y validar configuración, destinatarios y cron de Lima con transporte simulado. | PARCIAL |
| Vistas y navegación · D02–D07 · RF-01–02, 12, 17, 30, 34 | La matriz documenta las rutas y distingue las pruebas previas de API. El XLSX ya fue comparado con el JSON para PEN y USD. | Verificar filtros y columnas en pantalla, formularios por rol y navegación desde avisos al detalle de OC. | IMPLEMENTADO — VALIDACIÓN PENDIENTE |
| Validación de migraciones | Se cotejaron seis scripts MySQL con sus migraciones. | Validar instalación y recuperación en bases aisladas. | PENDIENTE |
| Estimación SUNAT · RF-08–13 | Cálculo referencial con tipo de cambio ingresado y exportación cotejada. | Para cualquier uso tributario definitivo, acordar y verificar la fórmula oficial. | REQUIERE DEFINICIÓN DE NEGOCIO |

## Distinciones entre el contrato y el código

- **Aprobación parcial.** La acción de aprobación fija el estado `aprobada` para la cotización. La parcialidad representada corresponde a ítems y cantidades que se registran en la OC del cliente.
- **Compartir cotización.** Se verificaron la exportación de PDF y el envío a revisión interna. El diagrama ubica la entrega al cliente como acción comercial, sin presentar un envío automático.
- **Cobertura y entrega.** El campo heredado `comprado` puede indicar stock cubierto. La entrega y los documentos incompletos se siguen en estados separados. Un aviso de disponibilidad es referencial y puede cambiar antes de confirmar.
- **Cheque y pago.** Registrar o entregar un cheque mantiene el desembolso pendiente. Marcarlo cobrado genera pagos por aplicación. Devolverlo o anularlo desde cobrado revierte esos pagos. Conciliar un intento de correo es una operación distinta de conciliar un adelanto financiero.
- **Vigencia de pruebas.** El estado técnico conserva resultados históricos y recientes. Para XLSX y constancias CxC prevalecen las validaciones recientes aprobadas. Los recorridos de interfaz y la simultaneidad permanecen abiertos.

Fuente de estado y evidencia previa. [Estado de implementación](../ESTADO_IMPLEMENTACION_CONT_ADM.md).
