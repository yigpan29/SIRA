# Reglas de negocio implementadas — SIRA

La definición normativa está en [PRD_SIRA.md §6](../PRD_SIRA.md). Este documento
identifica dónde se aplica y verifica, sin sustituir el PRD.

| Reglas | Implementación y garantía | Pruebas de referencia en `backend/tests/` |
|---|---|---|
| RN-01 | `services/entradas.py` prepara borradores; `services/extraccion.py` define el puerto. MCP no tiene credenciales ni red de PostgreSQL. La IA no confirma operaciones | `test_entradas_api.py`, `test_extractor_mcp.py` |
| RN-02–04 | `services/inventario.asentar` bloquea producto, registra movimiento, actualiza saldo y auditoría en la transacción del llamador. CHECK de saldo no negativo y consistencia de movimiento | `test_inventario.py`, `test_restricciones.py` |
| RN-05 | Cantidad revisada × factor confirmado = cantidad en unidad base. La cantidad de la línea se conserva en la unidad de factura | `test_confirmacion_api.py`, `test_costos.py` |
| RN-06 | Número normalizado y proveedor; índice único parcial sobre facturas CONFIRMADA/REVERTIDA. Una cancelada libera el número | `test_confirmacion_api.py`, `test_restricciones.py` |
| RN-07 | `services/confirmacion.py` bloquea entrada; reintentar una confirmada devuelve su resultado sin repetir movimientos. Un error revierte el conjunto | `test_confirmacion_api.py` |
| RN-08–09 | Desactivación, referencias históricas y bloqueo de cambios en documentos confirmados. Sin endpoint de reversión | `test_productos_api.py`, `test_proveedores_api.py`, `test_confirmacion_api.py` |
| RN-10 | Entrada manual sin factura exige origen/motivo y no inventa una factura | `test_confirmacion_api.py` |
| RN-11–12 | `services/costos.py`: último costo normal confirmado, neto y convertido a unidad base. Costo neto explícito si no se puede derivar; conciliación monetaria antes de confirmar | `test_costos.py`, `test_confirmacion_api.py` |
| RN-13 | Diferencia nuevo − anterior; porcentaje N/D si anterior nulo o cero | `test_costos.py`, `test_historial_costos_api.py` |
| RN-14–17 | Clasificación humana NORMAL/PROMOCIONAL. Promociones y bonificaciones se historizan sin sustituir costo habitual; excluidas no escriben movimientos ni costos | `test_costos.py`, `test_confirmacion_api.py` |
| RN-18 | Decimal en backend, NUMERIC en PostgreSQL, decimales serializados como texto. El frontend usa los resultados del backend para las reglas de negocio | `test_costos.py`, `test_restricciones.py` |
| RN-19 | Actualización por orden de confirmación. Recuperación del costo tras reversión no implementada porque RF-35 no está disponible | `test_costos.py`, `test_historial_costos_api.py` |
| RN-20 | Operación en USD; sin selección ni conversión de moneda en interfaz | `test_costos.py`, contratos de facturas y reportes |
| RN-21–25 | `services/reorden.py` centraliza estado, condición SQL y prioridad. Alertas consultadas, sin tabla ni tareas programadas | `test_reorden.py`, `test_alertas.py`, `test_dashboard_api.py`, `test_reportes_api.py` |
| RN-26 | Salidas y ajustes manuales con motivo; no existe integración con ventas | `test_inventario.py` |

## Estado único de existencias

| Condición evaluada en orden | Estado |
|---|---|
| Producto desactivado | INACTIVO |
| Producto activo con existencias = 0 | AGOTADO |
| Producto activo con 0 < existencias ≤ punto de reorden | REABASTECER |
| Producto activo con existencias > punto de reorden | DISPONIBLE |

Las pruebas comparan la función Python y la expresión SQL para evitar discrepancias.
El estado no se persiste; se consume desde productos, dashboard, campana y reportes.

## Auditoría y campos desconocidos

Los servicios registran actor, fecha, acción, entidad y valores anteriores/posteriores
en su misma transacción. No registran contraseñas, claves, cookies ni contenido de
archivos. El disparador `trg_auditoria_solo_lectura` rechaza UPDATE/DELETE de eventos;
no protege contra operaciones administrativas de estructura como TRUNCATE o DROP.

En extracción, `null` significa desconocido. Mostrar descuento ausente como 0 en la
interfaz no cambia el dato original extraído. Los datos de un alta y los metadatos
de una operación siguen visibles en auditoría sin contarse como campos modificados.

## Límites explícitos

La validación monetaria (`services/validacion_monetaria.py`) contrasta descuentos,
precios e importes con `Decimal`. Los problemas de línea/factura forman parte de los
requisitos para confirmar. Una revisión manual registra motivo, actor y huella de
las cifras; cambiar las cifras invalida esa revisión. Referencias:
`test_validacion_monetaria.py` y `test_validacion_monetaria_api.py`.

Hay dos puntos pendientes de validación normativa: `entradas.procesar` puede ejecutar
una segunda lectura selectiva sin un nuevo clic (RNF-13 / AGENTS §5), y
`costos.clasificacion_efectiva` propone PROMOCIONAL ante un descuento positivo,
según la decisión humana histórica, aunque RN-16 del PRD vigente dice que un
descuento no se considera automáticamente una promoción temporal. La persona puede
cambiar la clasificación antes de confirmar. Documentar estas diferencias no modifica
el PRD ni constituye una nueva aprobación de producto.

Las entradas pendientes, canceladas y líneas excluidas no alteran existencias ni
costos. La lectura puede preseleccionar coincidencias exactas en el borrador, siempre
revisables. Ninguna sugerencia crea altas definitivas antes de confirmar.


## Consulta de entradas y facturas — decisión del 2026-12-14

Una entrada manual sin factura se conserva en Entradas de inventario y su reporte; no crea ni representa una factura (RN-10). Una captura manual con número sí corresponde a una factura, aunque no tenga documento adjunto (RF-31, RF-38). El reporte de Entradas incluye ambos orígenes y todos los estados. El reporte de Facturas se limita a confirmadas y revertidas; el módulo conserva su consulta de documentos cancelados numerados.

Los cuatro reportes comparten consultas con sus módulos. Pantalla y exportación aplican los mismos filtros; la exportación omite la paginación. El reporte no modifica inventario, costos ni documentos.
