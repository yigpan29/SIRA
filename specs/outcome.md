# Resultado y alcance final — SIRA

Fuente: [PRD_SIRA.md](../PRD_SIRA.md), §§2–5 y 16. Corte documental de la issue 10:
13 de diciembre de 2026, código base `9c95e8a` (mismo árbol funcional que `origin/main`).

## Problema y objetivo

La transcripción manual de facturas consume tiempo y facilita errores en cantidades,
costos y existencias. La información dispersa dificulta comparar compras y saber qué
productos requieren reposición.

El objetivo es asistir el registro y la revisión de compras, mantener inventario y
costos trazables y presentar información para reabastecer, con control humano antes
de registrar cualquier entrada.

## Alcance y resultados esperados

Se espera reducir la transcripción, evitar registros duplicados, conservar documentos
y movimientos y facilitar la consulta de costos y reorden. Son resultados esperados;
la reducción de tiempo y la precisión de lectura requieren medición para cuantificarse.

SIRA permite registrar mercancía desde una factura PDF/JPEG/PNG o una entrada manual.
La extracción asistida produce un borrador revisable; solo la confirmación humana
registra movimientos, costos e inventario en una transacción.

| Resultado implementado | Módulos / requisitos | Verificación |
|---|---|---|
| Acceso con cuenta administrativa, sesión revocable y CSRF | RF-01–02 | Pruebas de autenticación y protección de todas las rutas |
| Productos, proveedores, categorías, unidades, salidas y ajustes | RF-09–18 | Pruebas de API, restricciones y conciliación del libro mayor |
| Carga, extracción por MCP y corrección con original visible | RF-19–32 | Pruebas de archivos, extracción simulada e interfaz; evidencia histórica de lectura real |
| Confirmación atómica, idempotencia y cancelación de borradores | RF-33–34 | Pruebas de concurrencia y rollback |
| Consulta de facturas y documentos con sesión | RF-36–39 | Pruebas de filtros, descarga y acceso autenticado |
| Costo habitual, promociones e historial comparable por proveedor | RF-40–44 | Pruebas de costos y del historial en la unidad base, en USD |
| Dashboard, alertas calculadas y cuatro reportes | RF-03–08, RF-45–47 | Misma regla de reorden; pruebas de consultas y filtros |
| Exportación PDF y Excel | RF-48, complementario | Archivos generados abiertos por pypdf/openpyxl en pruebas |
| Auditoría consultable e inmutable por API | RF-49–51 | Pruebas de filtros y disparador PostgreSQL contra UPDATE/DELETE |

RF-35 (reversión) no está implementado. Los estados y columnas previstos para una
reversión no constituyen una funcionalidad disponible. RF-44 está cubierto mediante
historial y filtro de proveedor, sin un módulo independiente de comparación.

La revisión documental identificó diferencias entre código y texto normativo en la
segunda lectura selectiva y en la propuesta promocional por descuento; requieren
decisión humana. Ver [business-rules](business-rules.md). El inventario de módulos
implementados no equivale a declarar todos los requisitos aceptados.

Los agotados se presentan como fichas y los productos por reabastecer en el gráfico,
según la decisión de dirección registrada en el historial de la issue 08. Es una
adaptación visual respecto a la redacción inicial de RF-06; requiere conservar esa
decisión al evaluar el requisito.

No se incluyen ventas, contabilidad, gestión de usuarios, pronósticos, notificaciones
externas, sincronización con nube ni agentes autónomos en ejecución.

La reducción de tiempo manual, exactitud porcentual de extracción y objetivo de
respuesta menor a dos segundos **no tienen una medición consolidada**. No se declara
un porcentaje de mejora ni se usa el número de pruebas como medición de esas metas.

La [matriz de aceptación](acceptance-criteria.md) distingue las pruebas automatizadas,
la evidencia manual histórica y los pendientes. La [entrega](entrega.md) reúne
trazabilidad, preparación de demostración y revisión humana pendiente.
