# Interacciones y decisiones de IA — SIRA

Síntesis de solicitudes, decisiones y resultados históricos atribuidos a Claude,
del 7 al 13 de diciembre de 2026. Las solicitudes se parafrasean; no es una
transcripción completa de las conversaciones. Modelos, roles y skills se detallan en
[AI_DEVELOPMENT_LOG.md](AI_DEVELOPMENT_LOG.md).

| Fecha / contexto | Qué se solicitó | Respuesta o resultado registrado | Decisión humana / límite |
|---|---|---|---|
| 07/12 · Configuración | Preparar el entorno y resolver decisiones bloqueantes | Se consultaron precisión decimal y transporte MCP antes de implementar | Dirección eligió las escalas `NUMERIC` y MCP HTTP como servicio Compose |
| 07/12 · Arquitectura | Revisar el diseño con `architecture-patterns` | Capas más claras, dependencias comprobadas y configuración inyectada | Revisión final pendiente en la entrada histórica |
| 07/12 · Diseño | Proponer identidad visual y navegación | Propuestas visuales y componentes adaptables | Dirección eligió «albarán de almacén», «tinta azul calco» y React Router |
| 07/12 · Autenticación | Resolver sesión, caducidad y contraseñas | Sesión con estado, CSRF, registro de intentos y Argon2id | Dirección eligió 30 min de inactividad y 8 h máximas; pidió mínimo de contraseña de 8 caracteres |
| 07/12 · Menú | Conservar iconos y un solo control de plegado | Primera interpretación eliminó el modo de iconos y fue descartada | Dirección corrigió la interpretación; se conservó el modo solicitado |
| 08/12 · Catálogos | Completar productos/proveedores y mejorar su uso | Formularios, filtros, búsqueda, orden y movimientos auditados | Revisión pendiente; el origen del backend parcial recibido no estaba registrado |
| 09/12 · Facturas | Leer y preparar dos documentos reales | Coincidencias revisadas, líneas asociadas y líneas sin cargo excluidas | Se esperó autorización; dirección permitió confirmar las dos compras y se comprobaron 17 movimientos |
| 09/12 · Revisión | Reducir espacio y separar datos leídos, editables y calculados | Tabla compacta, contadores y detalles desplegables; reducción de altura medida | Ajuste pedido por dirección; no consta aprobación final de toda la implementación |
| 12/12 · Moneda y códigos | Usar dólares y separar códigos internos de los del proveedor | Interfaz en dólares, generación de códigos y renombrado auditado | Cambios solicitados; actualización de requisitos de moneda autorizada |
| 12/12 · Confirmación | Resolver un error interno al registrar un producto nuevo | Orden del factor corregido, regresión y ensayo sobre copia temporal | La entrada real no se confirmó durante el ensayo |
| 12/12 · Totales y entrada manual | Recalcular importes y prever códigos de alta | Totales calculados por backend y código previsto con regla compartida | Quedaron anotadas validaciones pendientes de impuesto y fecha opcional |
| 12–13/12 · Costos | Evitar variaciones sin cambio y preguntas repetidas | Consulta de cambios de precio, preselección revisable y marcas compactas | Dirección decidió conservar todas las compras y filtrar solo la vista de variaciones |
| 13/12 · Cantidades | Añadir contadores y usar cantidades enteras en revisión | Controles reutilizados y validación de entrada manual entera | Dirección aceptó la limitación para introducir fracciones en esas pantallas |
| 13/12 · Escaneo | Corregir unidades, descuentos y filas desplazadas | Ajustes de prompt mejoraron parte de la lectura, pero persistió el cruce de filas | Conversión previa a imágenes propuesta, pendiente de autorización en esa sesión |
| 13/12 · Promociones | Tratar el descuento como oferta propuesta | Se mantuvo propuesta promocional, modificable antes de confirmar | Decisión humana histórica; el texto vigente de RN-16 requiere conciliación con ese comportamiento |
| 13/12 · Dashboard/reportes | Ajustar gráficos y descargar reportes | Datos contrastados con SQL; exportaciones PDF/Excel abiertas y verificadas | Dirección pidió cambios de presentación; revisión final pendiente |
| 13/12 · Demostración | Completar fichas y añadir variaciones realistas | Archivo de 46 fichas y 12 compras ficticias, sembrado por servicios de negocio | Datos ficticios autorizados; no se reactivaron productos desactivados |
| 13/12 · Canceladas y asociaciones | Mostrar canceladas y evitar pedir otra vez productos reconocidos | Criterio de proveedor corregido; se descartó asociar al consultar | Se preservó la decisión de quitar una asociación; no se repone con cada consulta |

Este archivo describe decisiones históricas, no acredita aprobación final ni
cumplimiento íntegro del sistema. Las pruebas vigentes y discrepancias normativas
están en [acceptance-criteria](specs/acceptance-criteria.md) y
[business-rules](specs/business-rules.md). No se atribuyen a Claude intervenciones
sin respaldo en el registro histórico.
