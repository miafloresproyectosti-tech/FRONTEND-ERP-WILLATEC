# Procesos del ERP WILLATEC

Los diagramas describen el flujo operativo **AS-IS**. El flujo objetivo **TO-BE** figura en [Brechas funcionales](BRECHAS_FUNCIONALES.md). Los números entre corchetes remiten a la [matriz de trazabilidad](MATRIZ_TRAZABILIDAD.md). La evidencia de Contabilidad y Administración se conserva en su [documento de estado](../ESTADO_IMPLEMENTACION_CONT_ADM.md).

| Diagrama | Uso |
| --- | --- |
| [D01 · Flujo integral](D01-flujo-integral.puml) | Visión de gerencia y coordinación entre áreas |
| [D02 · Cotizaciones](D02-cotizaciones.puml) | Revisión, versiones y OC del cliente |
| [D03 · Compras y recepciones](D03-compras-recepciones.puml) | Abastecimiento por proveedor, autorizaciones y Kardex |
| [D04 · Inventario y entregas](D04-inventario-entregas.puml) | Reservas, preparación, evidencia y salida |
| [D05 · Cuentas por pagar](D05-cuentas-por-pagar.puml) | Facturas, provisiones, cuotas, cheques y reversiones |
| [D06 · Cuentas por cobrar](D06-cuentas-por-cobrar.puml) | Facturas de venta, cuotas, cobros y liquidación |
| [D07 · Automatizaciones](D07-automatizaciones.puml) | Avisos internos, elegibilidad, reintentos e incertidumbre |

## Lectura y responsabilidades

| Estado | Lectura |
| --- | --- |
| IMPLEMENTADO Y VALIDADO | Flujo respaldado por las pruebas previas citadas en la matriz |
| IMPLEMENTADO — VALIDACIÓN PENDIENTE | Código identificado y validación pendiente o sin evidencia localizada |
| PARCIAL | Existe un tramo operativo y queda una brecha de cobertura o aceptación |
| PENDIENTE | Fuera de la ruta operativa del diagrama |
| REQUIERE DEFINICIÓN DE NEGOCIO | Punto donde el flujo se bloquea o el objetivo requiere una decisión |

- **Comercial** corresponde a Ventas y usuarios con permisos de cotización y OC. **Compras** agrupa funciones de abastecimiento ejercidas por Ventas, Logística o Administración según ruta y permisos. El carril describe una función operativa.
- **Logística** registra hechos físicos, cantidades, series e inventario. **Contabilidad** gestiona comprobantes, importes, vencimientos, pagos, cobros y constancias. Administración y Superadministración intervienen en las aprobaciones según rol o permiso delegado.
- **Sistema** representa acciones transaccionales, notificaciones y tareas programadas. **Administración operativa** en D07 se refiere al operador con acceso a la consola del servidor. **Cliente** y **Proveedor** son participantes externos.
- Las ramas paralelas representan actividades independientes. Una entrega, un pago al proveedor y un cobro al cliente pueden evolucionar por separado. Los estados del expediente comercial, logístico, documental y financiero se consultan por separado.

Los archivos PlantUML son autónomos. Se revisaron las referencias, los nodos de inicio y fin y el balance de decisiones, bucles y bifurcaciones. La validación con el motor PlantUML y el render SVG quedaron pendientes porque no se encontró un mecanismo local disponible.
