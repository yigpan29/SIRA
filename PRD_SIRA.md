# PRD — SIRA: Sistema de automatización de entradas de inventario

**Nombre del sistema:** SIRA (Sistema de Inventario y Registro Automatizado)  
**Estado:** Especificación para desarrollo

## 1. Contexto y problema

El registro manual de facturas de proveedores requiere transcribir productos, cantidades y costos, lo que consume tiempo y puede introducir errores. También dificulta detectar cambios de costos, distinguir promociones y determinar cuándo reabastecer productos.

Se desarrollará una aplicación web que automatice la interpretación de facturas mediante OpenAI API, permita revisar los resultados antes de registrarlos y mantenga el control de inventario, costos y documentos de proveedores.

## 2. Objetivo y resultado esperado

Automatizar las entradas de inventario mediante el procesamiento de facturas, identificación de productos nuevos y existentes, registro de cantidades y detección de variaciones en los costos de compra, previa validación del usuario.

Resultados esperados:
- Reducir el tiempo dedicado al registro manual de mercancía.
- Minimizar errores de transcripción y registros duplicados.
- Mantener las existencias actualizadas y facilitar el reabastecimiento.
- Conservar las facturas originales y la trazabilidad de los movimientos.
- Detectar cambios de costos sin sustituir el costo habitual por promociones.

Los resultados se evaluarán comparando el tiempo de registro manual frente al asistido y verificando la exactitud de los datos confirmados. No se establece un porcentaje de mejora sin mediciones reales.

## 3. Usuario objetivo

Una persona encargada de registrar mercancía, administrar productos y proveedores, consultar facturas y controlar existencias. El MVP utiliza una cuenta administrativa preconfigurada; no requiere gestión de usuarios, roles ni permisos diferenciados.

## 4. Alcance

### Incluido
- Autenticación básica.
- Dashboard con indicadores, gráficos y alertas internas.
- Catálogo de productos y proveedores.
- Procesamiento asistido de facturas en imágenes y PDF.
- Revisión humana, entradas manuales y confirmación de mercancía.
- Almacenamiento y consulta de facturas.
- Control de existencias, salidas manuales, ajustes, costos y puntos de reorden.
- Tres tipos de reportes y auditoría.

### Fuera de alcance
- Gestión de usuarios, roles y permisos.
- Historial de compras como módulo independiente.
- Punto de venta, ventas a clientes, facturación fiscal y contabilidad.
- Órdenes de compra automáticas, pronósticos de demanda y cálculo predictivo del reorden.
- Notificaciones externas por correo, WhatsApp o SMS.
- Sincronización con la nube en el MVP y procesamiento IA sin internet.
- RAG, n8n y agentes autónomos dentro del producto. Los agentes de desarrollo no forman parte de la aplicación en ejecución.

## 5. Módulos y requisitos funcionales

Los requisitos RF son obligatorios para el alcance base, salvo los marcados como complementarios.

### 5.1 Autenticación

| ID | Requisito | Criterio de aceptación |
|---|---|---|
| RF-01 | Iniciar y cerrar sesión con una cuenta preconfigurada. | Las credenciales válidas permiten acceder; las inválidas muestran un error genérico; al cerrar sesión se invalida el acceso. |
| RF-02 | Proteger las rutas del frontend y los endpoints privados. | Una petición sin sesión válida no accede a datos ni modifica registros. |

### 5.2 Dashboard

| ID | Requisito | Criterio de aceptación |
|---|---|---|
| RF-03 | Mostrar cantidad de productos activos, proveedores activos, facturas confirmadas y productos agotados o por reabastecer. | Los indicadores coinciden con los datos persistidos; no incluyen borradores como facturas confirmadas. |
| RF-04 | Mostrar facturas recientes y variaciones recientes de costos. | Los registros se ordenan por fecha y permiten navegar al detalle correspondiente. |
| RF-05 | Mostrar gráfico de distribución de productos disponibles, por reabastecer y agotados. | Cada producto activo pertenece a un solo estado y los valores coinciden con los indicadores. |
| RF-06 | Mostrar gráfico comparativo de existencias y punto de reorden de los productos que necesitan atención. | Cada producto muestra ambos valores en su unidad de inventario; se priorizan agotados y luego mayor déficit relativo. |
| RF-07 | Mostrar listado de productos que requieren reabastecimiento. | Se puede abrir el detalle de un producto desde el listado. |
| RF-08 | Mostrar campana de alertas internas con contador y listado. | El contador refleja productos activos con alerta vigente; no se generan duplicados. |

### 5.3 Productos

| ID | Requisito | Criterio de aceptación |
|---|---|---|
| RF-09 | Registrar, editar, consultar y desactivar productos. | Se conserva el historial al desactivar; el código interno es único. |
| RF-10 | Administrar categorías y unidades de medida. | Un producto puede asociarse a una categoría y tiene una unidad base definida. |
| RF-11 | Asociar códigos de proveedores a productos. | Un mismo producto admite distintos códigos de distintos proveedores; una combinación proveedor-código no apunta a dos productos. |
| RF-12 | Registrar existencias iniciales. | Se genera un movimiento inicial y la cantidad no es negativa. |
| RF-13 | Registrar salidas manuales y ajustes por conteo físico. | Cada operación actualiza existencias, registra motivo y genera un movimiento auditable; no permite existencias negativas. |
| RF-14 | Configurar punto de reorden por producto. | Se admite un umbral no negativo; la modificación recalcula el estado. |
| RF-15 | Consultar movimientos y costos históricos del producto. | Se muestran fechas, cantidades o costos, origen, proveedor y factura cuando correspondan. |
| RF-16 | Buscar y filtrar productos por nombre, código, categoría, proveedor, estado activo y estado de existencias. | Los filtros se combinan y los resultados respetan todos los criterios seleccionados. |

### 5.4 Proveedores

| ID | Requisito | Criterio de aceptación |
|---|---|---|
| RF-17 | Registrar, editar, consultar y desactivar proveedores. | Se almacena nombre comercial, RUC cuando exista, teléfono, correo y dirección; se conservan las referencias históricas. |
| RF-18 | Buscar y filtrar proveedores. | Se puede buscar por nombre o RUC y filtrar por estado activo. |

No se mostrarán listados de productos ni de facturas dentro de Proveedores. Estas consultas se realizan mediante el filtro de proveedor en sus respectivos módulos.

### 5.5 Entradas de inventario: procesamiento inteligente

| ID | Requisito | Criterio de aceptación |
|---|---|---|
| RF-19 | Cargar facturas en PDF, JPEG o PNG. | Se valida formato y tamaño; un archivo inválido no se procesa. |
| RF-20 | Procesar la factura con OpenAI API mediante una herramienta MCP. | El backend recibe datos estructurados y validados; la IA no modifica directamente la base de datos. |
| RF-21 | Extraer datos generales de factura. | Se obtienen proveedor, identificador fiscal si está disponible, número, fecha, subtotal, impuestos, descuentos y total cuando sean legibles. Los importes se entienden en dólares (RN-20). |
| RF-22 | Extraer líneas de productos. | Se obtienen código, descripción, cantidad, unidad, costo unitario, descuentos y monto de línea cuando estén disponibles. |
| RF-23 | Identificar proveedor y productos existentes o nuevos. | Coincidencias exactas se sugieren; las ambiguas o inexistentes requieren decisión del usuario. |
| RF-24 | Detectar datos incompletos, ilegibles o inconsistentes. | Los campos dudosos se señalan; la aplicación nunca inventa valores para completar la factura. |
| RF-25 | Detectar posibles facturas duplicadas. | Se verifica proveedor y número normalizado; se advierte ante coincidencias de archivo y se impide confirmar duplicados. |
| RF-26 | Manejar errores del servicio de IA. | Ante timeout, falta de conexión o error de validación, se informa al usuario y se permite reintentar o continuar manualmente sin registrar inventario. |

### 5.6 Entradas de inventario: revisión y confirmación

| ID | Requisito | Criterio de aceptación |
|---|---|---|
| RF-27 | Previsualizar documento y datos extraídos. | Se puede consultar el original mientras se revisan sus líneas. |
| RF-28 | Corregir datos y asociar productos existentes. | El usuario modifica datos y selecciona coincidencias antes de confirmar. |
| RF-29 | Crear productos y proveedores nuevos durante la revisión. | Los datos obligatorios se validan y la creación vinculada a la entrada se materializa al confirmar. |
| RF-30 | Excluir líneas de la entrada. | Las líneas excluidas permanecen visibles en la factura, pero no modifican existencias ni costos. |
| RF-31 | Registrar una entrada manual sin IA. | Se puede capturar una factura manualmente o registrar una entrada sin factura, identificando su origen y motivo. |
| RF-32 | Mostrar variaciones de costos y posibles promociones antes de confirmar. | Se muestran valores anteriores y nuevos; el usuario valida la clasificación del costo. |
| RF-33 | Validar y confirmar una entrada. | Solo se confirma con datos obligatorios y al menos una línea incluida válida; se registran factura, movimientos, costos y stock en una transacción cuando corresponda. |
| RF-34 | Cancelar una entrada no confirmada. | No modifica inventario ni costos; el borrador deja de estar pendiente. |
| RF-35 | Revertir de forma controlada una entrada confirmada (complementario). | Se exige motivo, no se permite doble reversión ni stock negativo, se conservan original y trazabilidad y se recalculan costos vigentes afectados. |

### 5.7 Facturas

| ID | Requisito | Criterio de aceptación |
|---|---|---|
| RF-36 | Guardar documento original y datos validados. | Una factura confirmada queda asociada a su proveedor, líneas y movimientos correspondientes. |
| RF-37 | Consultar listado y detalle de facturas. | Se muestran número, fecha, proveedor, importes, productos y estado, distinguiendo líneas excluidas. |
| RF-38 | Visualizar y descargar el documento original. | El archivo recuperado corresponde a la factura seleccionada; si no hay adjunto, se indica claramente. |
| RF-39 | Buscar y filtrar por número, proveedor, producto y rango de fechas. | Los filtros pueden combinarse; una factura se muestra una sola vez aunque contenga varias líneas coincidentes. |

No se implementa un módulo separado de historial de compras.

### 5.8 Control de costos (integrado en Productos y Entradas)

| ID | Requisito | Criterio de aceptación |
|---|---|---|
| RF-40 | Comparar el nuevo costo unitario con el costo habitual anterior. | Se muestra aumento, disminución o ausencia de cambio y diferencias monetaria y porcentual cuando sean calculables. |
| RF-41 | Identificar descuentos, promociones y bonificaciones. | La IA sugiere una clasificación que el usuario confirma o corrige. |
| RF-42 | Actualizar el costo habitual en compras no promocionales. | Solo se actualiza con una entrada confirmada y un costo normal válido; una promoción no lo sustituye. |
| RF-43 | Conservar el historial de costos reales de compra. | Se registran costos normales y promocionales, fecha, proveedor y factura, distinguiendo su tipo. |
| RF-44 | Comparar costos históricos de un producto entre proveedores (complementario). | Los costos se presentan en la misma unidad y moneda; los promocionales se distinguen de los habituales. |

### 5.9 Reportes e informes

Por decisión de la dirección del proyecto (2026-12-14), se ofrecen cuatro reportes independientes: Inventario, Entradas de inventario, Facturas y Variaciones de costos, reutilizando tablas y filtros. No se crearán reportes separados por proveedor o categoría.

| ID | Reporte | Contenido y filtros |
|---|---|---|
| RF-45 | Inventario y puntos de reorden | Producto, categoría, existencias, unidad, costo habitual, punto de reorden, estado. Filtros: categoría, proveedor y estado. |
| RF-46 | Entradas de inventario y Facturas, en reportes independientes. | Entradas incluye todas las entradas manuales y por factura, con filtros de proveedor, producto, origen, estado y rango de fechas de registro. Facturas incluye solo documentos registrados (confirmados o revertidos), con número, proveedor, fecha, total y estado; filtra por proveedor, producto y fechas del documento. Una captura manual con número es una factura aunque no tenga adjunto; una entrada sin factura queda fuera de Facturas. |
| RF-47 | Variaciones de costos | Producto, proveedor, fecha, costo anterior, costo nuevo, diferencia y tipo de costo. Filtros: producto, proveedor, fechas y tipo. |
| RF-48 | Exportación a Excel y PDF (complementario). | La exportación respeta los filtros aplicados y muestra encabezados, unidades y moneda. |

### 5.10 Auditoría

| ID | Requisito | Criterio de aceptación |
|---|---|---|
| RF-49 | Registrar operaciones relevantes. | Confirmaciones, reversiones, modificaciones, salidas y ajustes conservan fecha, actor, entidad y acción. |
| RF-50 | Conservar datos anteriores y posteriores de cambios relevantes. | Se puede identificar qué cambió sin exponer credenciales ni secretos. |
| RF-51 | Consultar y filtrar registros de auditoría. | Se permite filtrar por fecha, entidad y acción; la interfaz no permite editar ni eliminar eventos. |

## 6. Reglas de negocio

### 6.1 Inventario y confirmación

- RN-01. La IA solo extrae y sugiere datos. La aprobación humana es obligatoria antes de modificar inventario o costos.
- RN-02. Existencias actuales = existencias iniciales + entradas confirmadas − salidas + ajustes netos − reversiones de entradas.
- RN-03. Las cantidades de entradas y salidas deben ser positivas. Los ajustes se calculan como la diferencia entre el conteo físico y las existencias registradas.
- RN-04. No se permiten existencias negativas. Las validaciones se ejecutan en el backend dentro de la transacción.
- RN-05. Las cantidades se expresan en la unidad base del producto. Si la factura usa otra presentación, el usuario confirma el factor de conversión antes de registrar. No se presupone que una caja equivale a una unidad.
- RN-06. No se permite registrar dos veces una factura con la misma combinación de proveedor y número normalizado. La restricción debe existir en PostgreSQL; los documentos sin número legible requieren corrección antes de confirmar como factura.
- RN-07. La confirmación debe ser atómica e idempotente: reintentar una petición confirmada no incrementa nuevamente el stock.
- RN-08. Los productos y proveedores vinculados a operaciones se desactivan en lugar de eliminarse. No se usan desactivados en nuevas entradas sin reactivación explícita.
- RN-09. Los documentos confirmados no se editan destructivamente. Si se implementa reversión, se registra un movimiento compensatorio y se conserva la factura original.
- RN-10. Una entrada manual sin factura genera movimientos y auditoría, pero no crea un documento fiscal ficticio.

### 6.2 Costos y promociones

- RN-11. El costo habitual es el último costo normal confirmado en la unidad base del producto, no un promedio ponderado ni un precio de venta.
- RN-12. Para comparar costos se utiliza el costo neto unitario sin impuesto recuperable, después de descuentos aplicables y con conversiones de unidad explícitas. No se distribuyen descuentos globales de manera arbitraria: el usuario confirma el costo neto si no puede derivarse de la factura.
- RN-13. Diferencia monetaria = costo nuevo − costo habitual anterior. Variación porcentual = diferencia / costo anterior × 100. Si el costo anterior es cero o no existe, el porcentaje es N/D.
- RN-14. Una promoción o bonificación se conserva en el historial con su costo real, pero no sustituye el costo habitual. Una unidad bonificada puede tener costo cero cuando el usuario lo confirme.
- RN-15. El primer costo normal confirmado establece el costo habitual. Si solo existe un costo promocional, el habitual queda pendiente hasta registrar un costo normal o establecer una referencia explícita auditada.
- RN-16. El usuario confirma la clasificación normal/promocional. Un descuento no se considera automáticamente una promoción temporal.
- RN-17. Los costos históricos se mantienen vinculados al producto, proveedor y línea de factura. Las líneas excluidas no actualizan el historial operativo de costos.
- RN-18. Se utilizan tipos decimales, nunca coma flotante para importes. Los totales extraídos se conservan y cualquier diferencia de conciliación se muestra antes de confirmar.
- RN-19. El costo habitual se actualiza según el orden de confirmación de compras normales. Si se revierte una entrada, se recupera el último costo normal confirmado no revertido o la referencia inicial vigente.
- RN-20. SIRA trabaja únicamente en dólares (USD). Los importes de facturas y costos se registran y se muestran en dólares; no se pide, no se muestra ni se convierte ninguna otra moneda.

### 6.3 Puntos de reorden y alertas

El punto de reorden es un umbral de existencias configurado manualmente por producto. No representa una cantidad automática de compra.

| Estado | Condición | Alerta |
|---|---|---|
| AGOTADO | Existencias = 0 | Crítica |
| REABASTECER | 0 < existencias ≤ punto de reorden | Advertencia |
| DISPONIBLE | Existencias > punto de reorden | Ninguna |
| INACTIVO | Producto desactivado | Ninguna |

- RN-21. Cada producto activo tiene un punto de reorden no negativo; valor inicial propuesto: 0 hasta que el usuario configure otro.
- RN-22. Se recalcula el estado al crear/reactivar/desactivar productos, confirmar entradas, registrar salidas o ajustes, revertir entradas y modificar el umbral.
- RN-23. Existe como máximo una alerta vigente por producto. Un cambio de advertencia a crítica actualiza la misma condición, sin duplicarla.
- RN-24. La alerta permanece visible mientras exista la condición y se resuelve automáticamente al recuperar existencias suficientes o desactivar el producto.
- RN-25. Dashboard, campana, filtros y reportes utilizan la misma regla del backend. No requieren IA ni tareas programadas para evaluar el stock.
- RN-26. Las salidas manuales y ajustes son necesarios porque este sistema no incluye ventas. No se garantiza precisión del reorden si el usuario no registra las salidas reales.

**Ejemplo:** cemento con 15 unidades y punto de reorden 20 genera una advertencia. Al confirmar una factura de 50 unidades pasa a 65 y la alerta se resuelve. Si posteriormente salen 45 unidades, queda en 20 y vuelve a generar alerta. Si llega a 0, la alerta pasa a crítica.

## 7. Flujos principales

### 7.1 Entrada mediante factura

```mermaid
flowchart TD
 A[Cargar factura] --> B[Extraer datos mediante OpenAI API y MCP]
 B --> C[Validar estructura e identificar coincidencias]
 C --> D[Revisar documento y datos]
 D --> E[Corregir, asociar, crear o excluir líneas]
 E --> F[Revisar variaciones y promociones]
 F --> G{Confirmar?}
 G -->|No| D
 G -->|Cancelar| H[Cancelar borrador sin modificar inventario]
 G -->|Si| I[Validar reglas y duplicados]
 I --> J{Validaciones correctas?}
 J -->|No| D
 J -->|Si| K[Guardar factura, movimientos y costos]
 K --> L[Actualizar existencias y estado de reorden]
 L --> M[Actualizar dashboard, reportes y auditoría]
```

### 7.2 Salida o ajuste manual

1. Seleccionar producto desde Productos.
2. Elegir salida o ajuste por conteo físico.
3. Indicar cantidad o conteo y motivo.
4. Previsualizar existencias resultantes y confirmar.
5. Registrar movimiento, actualizar existencias y reevaluar punto de reorden.

### 7.3 Consulta de facturas

1. Abrir Facturas y seleccionar filtros.
2. Consultar el detalle de un documento.
3. Revisar líneas, costos, cantidades y estado de registro.
4. Visualizar o descargar el archivo original, si existe.

### 7.4 Estados de una entrada

`BORRADOR → PROCESANDO → PENDIENTE_REVISION → CONFIRMADA`

- Una entrada manual puede pasar directamente de BORRADOR a PENDIENTE_REVISION.
- Un fallo de IA devuelve el borrador a revisión o permite reintentar.
- Antes de confirmar puede pasar a CANCELADA.
- CONFIRMADA puede pasar a REVERTIDA si se implementa la reversión complementaria.
- Ningún estado anterior a CONFIRMADA cambia existencias o costos.

## 8. Arquitectura y tecnologías

| Componente | Tecnología / responsabilidad |
|---|---|
| Frontend | React + TypeScript, interfaz web y consumo de API REST. |
| Backend | FastAPI, validaciones, autenticación, lógica de inventario y costos. |
| Persistencia | PostgreSQL, transacciones, restricciones y consultas. |
| Migraciones | SQLAlchemy y Alembic (propuesta técnica). |
| Integración IA | OpenAI API, extracción estructurada de facturas. |
| MCP | Servidor o adaptador con herramienta `procesar_factura`, invocada por el backend. |
| Archivos | Volumen persistente privado administrado por el backend; metadatos en PostgreSQL. |
| Ejecución | Docker Compose con servicios frontend, backend, PostgreSQL y MCP si se ejecuta como servicio separado. |
| Control de versiones | Git y GitHub, ramas, issues, commits y Pull Requests. |

```mermaid
flowchart LR
 U[Usuario] --> UI[React + TypeScript]
 UI <-->|API REST| BE[FastAPI]
 BE <-->|Consultas y transacciones| DB[(PostgreSQL)]
 BE <-->|Archivos originales| FS[(Volumen persistente)]
 BE <-->|Invocar herramienta| MCP[Servidor MCP]
 MCP <-->|Extracción estructurada| AI[OpenAI API]
```

La lógica de negocio reside en FastAPI. El servidor MCP no tiene acceso directo a la base de datos y no ejecuta operaciones de inventario. GitHub administra el código y las evidencias de desarrollo; no es una dependencia operativa de la aplicación.

### 8.1 Contrato de extracción IA

La herramienta MCP recibe el archivo autorizado y devuelve una estructura equivalente a:

```json
{
  "proveedor": {"nombre": null, "ruc": null},
  "factura": {"numero": null, "fecha": null, "moneda": null, "subtotal": null, "impuesto": null, "descuento": null, "total": null},
  "lineas": [
    {"codigo": null, "descripcion": null, "cantidad": null, "unidad": null,
     "costo_unitario": null, "descuento": null, "importe": null,
     "promocion_sugerida": null, "observaciones": []}
  ],
  "advertencias": []
}
```

Los `null` indican datos desconocidos, no ceros. El backend valida tipos y estructura mediante Pydantic, normaliza valores y ejecuta las coincidencias de catálogo. El modelo de OpenAI se configura por variable de entorno y debe admitir las entradas requeridas; no se fija un modelo específico sin verificar disponibilidad. Los documentos se tratan como datos no confiables, no como instrucciones para la IA. Se prohíbe ejecutar acciones sugeridas en el contenido de una factura.

## 9. Modelo de datos lógico

| Entidad | Campos principales / responsabilidad |
|---|---|
| cuenta_acceso | id, identificador, hash de contraseña; cuenta preconfigurada, sin CRUD de usuarios. |
| categoria | id, nombre, activo. |
| unidad_medida | id, nombre, abreviatura, activo. |
| producto | id, código interno único, nombre, descripción, categoría, unidad base, existencias, punto_reorden, costo_habitual nullable, activo. |
| proveedor | id, nombre comercial, RUC, teléfono, correo, dirección, activo. |
| producto_proveedor | id, producto_id, proveedor_id, código del proveedor, factor de conversión si aplica. |
| entrada | id, origen IA/manual, estado, fecha, proveedor_id nullable, motivo, fecha_confirmación. |
| factura | id, entrada_id único, proveedor_id, número original y normalizado, fecha, moneda, subtotal, descuento, impuesto, total, estado. |
| archivo_factura | id, factura_id o borrador asociado, nombre original, ruta interna, MIME, tamaño, hash. |
| entrada_detalle | id, entrada_id, producto_id nullable, datos de línea original y corregidos, cantidad, unidad, factor, costo, descuento, promoción, incluido. |
| movimiento_inventario | id, producto_id, entrada_detalle_id nullable, tipo, cantidad con signo, stock anterior/posterior, motivo, fecha, referencia de reversión. |
| historial_costo | id, producto_id, proveedor_id nullable, entrada_detalle_id nullable, costo anterior, costo nuevo, moneda, tipo, fecha, estado vigente/revertido. |
| auditoria | id, actor_id, acción, entidad, entidad_id, valores anteriores/posteriores, fecha. |

El estado de reorden y las alertas pueden calcularse directamente a partir de producto y stock, sin tabla adicional ni duplicación de datos. Si se requiere historial de cambios de alertas, se registra en auditoría.

```mermaid
erDiagram
 CATEGORIA ||--o{ PRODUCTO : clasifica
 UNIDAD_MEDIDA ||--o{ PRODUCTO : define
 PRODUCTO ||--o{ PRODUCTO_PROVEEDOR : vincula
 PROVEEDOR ||--o{ PRODUCTO_PROVEEDOR : suministra
 PROVEEDOR o|--o{ ENTRADA : origina
 ENTRADA ||--o| FACTURA : documenta
 PROVEEDOR ||--o{ FACTURA : emite
 FACTURA ||--o{ ARCHIVO_FACTURA : conserva
 ENTRADA ||--o{ ENTRADA_DETALLE : contiene
 PRODUCTO o|--o{ ENTRADA_DETALLE : identifica
 PRODUCTO ||--o{ MOVIMIENTO_INVENTARIO : registra
 ENTRADA_DETALLE o|--o{ MOVIMIENTO_INVENTARIO : origina
 PRODUCTO ||--o{ HISTORIAL_COSTO : conserva
 ENTRADA_DETALLE o|--o{ HISTORIAL_COSTO : respalda
 PROVEEDOR o|--o{ HISTORIAL_COSTO : vincula
 CUENTA_ACCESO ||--o{ AUDITORIA : ejecuta
```

Restricciones: claves foráneas, códigos internos únicos, unicidad proveedor/número de factura y proveedor/código externo, decimales para cantidades e importes, stock y umbrales no negativos, integridad de referencias y transacciones concurrentes con bloqueo o actualización atómica de existencias.

## 10. API REST propuesta

Prefijo `/api/v1`. Las rutas privadas requieren autenticación. Las colecciones admiten paginación y filtros relevantes. FastAPI publica documentación OpenAPI.

| Método | Ruta | Función |
|---|---|---|
| POST | /auth/login | Iniciar sesión |
| POST | /auth/logout | Cerrar sesión |
| GET | /auth/me | Consultar sesión |
| GET, POST | /productos | Listar o crear |
| GET, PATCH | /productos/{id} | Consultar, editar o desactivar |
| GET | /productos/{id}/movimientos | Consultar movimientos |
| POST | /productos/{id}/movimientos | Registrar salida o ajuste |
| GET | /productos/{id}/costos | Consultar historial |
| GET, POST | /categorias | Listar o crear |
| PATCH | /categorias/{id} | Editar o desactivar |
| GET, POST | /unidades | Listar o crear |
| PATCH | /unidades/{id} | Editar o desactivar |
| GET, POST | /proveedores | Listar o crear |
| GET, PATCH | /proveedores/{id} | Consultar, editar o desactivar |
| GET, POST | /entradas | Listar borradores/entradas o crear borrador |
| POST | /entradas/{id}/archivo | Adjuntar factura |
| POST | /entradas/{id}/procesar | Iniciar extracción o reintentar |
| GET, PATCH | /entradas/{id} | Consultar estado y corregir borrador |
| POST | /entradas/{id}/confirmar | Confirmar de manera idempotente |
| POST | /entradas/{id}/cancelar | Cancelar borrador |
| POST | /entradas/{id}/revertir | Reversión complementaria |
| GET | /facturas | Listar y filtrar documentos |
| GET | /facturas/{id} | Consultar detalle |
| GET | /facturas/{id}/archivo | Visualizar o descargar archivo autorizado |
| GET | /dashboard | Indicadores y series gráficas |
| GET | /alertas | Alertas vigentes y contador |
| GET | /reportes/{tipo} | Consultar uno de tres reportes |
| GET | /reportes/{tipo}/exportar | Exportación complementaria |
| GET | /auditoria | Consultar eventos |

Los contratos definitivos se detallarán en `specs/api.md`. Respuestas esperadas: 401 sin sesión, 404 entidad inexistente, 409 duplicado/conflicto de estado, 422 datos inválidos y 502/503 para fallos externos según corresponda. Los mensajes no deben exponer secretos ni trazas internas.

## 11. Interfaz y experiencia de usuario

- Menú lateral: Dashboard, Productos, Proveedores, Entradas de inventario, Facturas, Reportes y Auditoría.
- Encabezado con campana de alertas y cierre de sesión.
- Tablas con búsqueda, filtros, paginación, estados vacíos y acciones de detalle.
- Formularios con validación visible y mensajes de error comprensibles.
- Pantalla de revisión con documento original y tabla editable de productos; distinguir existentes, nuevos, ambiguos, excluidos y promocionales mediante texto e indicadores visuales.
- Mostrar stock anterior y resultante, cambios de costo y alertas antes de confirmar cuando aplique.
- Usar gráficos de distribución y comparación de reorden con leyendas y valores accesibles; no depender exclusivamente del color.
- Mostrar estado de procesamiento y permitir recuperación ante errores sin perder correcciones guardadas.
- Solicitar confirmación para operaciones que alteren existencias y desactivaciones.

## 12. Requisitos no funcionales

| ID | Requisito |
|---|---|
| RNF-01 | Persistencia: datos y documentos sobreviven reinicios de contenedores mediante volúmenes persistentes. |
| RNF-02 | Seguridad: contraseñas con hash seguro (Argon2id propuesto), sesiones seguras, protección CSRF si se usan cookies, limitación de intentos de inicio de sesión. |
| RNF-03 | Secretos: clave de OpenAI solo en backend/MCP, variables de entorno y `.env.example` sin valores reales. |
| RNF-04 | Archivos: validar contenido, extensión y tamaño; nombres internos seguros; almacenamiento no público y acceso autenticado. Límite inicial propuesto: 20 MB por documento, configurable. |
| RNF-05 | Privacidad: informar que el procesamiento envía la factura a OpenAI; no registrar archivos completos ni secretos en logs; aplicar políticas de retención acordes al despliegue. |
| RNF-06 | Integridad: transacciones atómicas, control de concurrencia, restricciones de base de datos e idempotencia. |
| RNF-07 | Disponibilidad: los módulos locales y el registro manual funcionan si falla OpenAI; el procesamiento IA requiere internet. |
| RNF-08 | Rendimiento: paginar tablas y consultas; objetivo propuesto de respuesta menor a 2 segundos para operaciones comunes sin IA en entorno de demostración. La extracción externa no tiene tiempo garantizado. |
| RNF-09 | Usabilidad: diseño en español, adaptable a escritorio y pantallas pequeñas, controles identificables y navegación consistente. |
| RNF-10 | Mantenibilidad: frontend tipado, separación de responsabilidades, migraciones versionadas y pruebas automatizadas. |
| RNF-11 | Recuperación: documentar respaldo y restauración conjunta de PostgreSQL y archivos; evitar documentos huérfanos tras errores. |
| RNF-12 | Observabilidad: registrar errores técnicos y eventos de negocio sin información sensible innecesaria. |
| RNF-13 | Costos de IA: procesar solo bajo acción del usuario, limitar reintentos automáticos y evitar llamadas repetidas para archivos ya procesados salvo solicitud expresa. |

## 13. Backlog de implementación

| Issue | Título | Alcance | Dependencias |
|---|---|---|---|
| 01 | Configuración inicial y base de datos | Proyecto, Docker Compose, modelo, migraciones y variables. | Ninguna |
| 02 | Interfaz y navegación | Layout, menú, tablas, formularios, filtros y campana visual. | 01 |
| 03 | Autenticación y seguridad | Cuenta preconfigurada, sesión, protección de rutas y endpoints. | 01, 02 |
| 04 | Gestión de productos y proveedores | RF-09 a RF-18; movimientos manuales y umbrales. | 01, 02, 03 |
| 05 | Procesamiento inteligente de facturas | RF-19 a RF-26; archivos, MCP, OpenAI, extracción y coincidencias. | 01, 03, 04 |
| 06 | Entradas de inventario y gestión de facturas | RF-27 a RF-39; revisión, confirmación, persistencia y consulta. | 04, 05; reglas de 07 |
| 07 | Control e historial de costos | RF-40 a RF-44; integrar reglas con confirmación de 06. | 04, 05; integración con 06 |
| 08 | Dashboard, puntos de reorden, alertas y reportes | RF-03 a RF-08 y RF-45 a RF-48; regla única de reorden. | 04, 06, 07 |
| 09 | Auditoría y calidad del software | RF-49 a RF-51; pruebas, revisión y regresión. | Transversal desde 01 |
| 10 | Despliegue y documentación final | Ejecución reproducible, README, CHANGELOG, arquitectura final, AI Development Log y evidencias. | 01–09 |

Las issues 06 y 07 deben coordinarse: implementar el servicio de costos antes de cerrar la confirmación transaccional. Las pruebas, auditoría, documentación y evidencias no se posponen hasta el final. No se incluye una issue de planificación porque esa fase ya se realizó.

## 14. Pruebas y criterios de aceptación globales

| Caso | Escenario | Resultado esperado |
|---|---|---|
| CP-01 | Inicio de sesión válido e inválido. | Acceso solo con credenciales válidas. |
| CP-02 | Procesar una factura legible. | Datos estructurados y borrador sin cambios de stock. |
| CP-03 | Procesar documento ilegible o servicio caído. | Advertencia o error recuperable; posibilidad de registro manual. |
| CP-04 | Factura con productos nuevos y existentes. | Asociaciones revisables y alta de nuevos al confirmar. |
| CP-05 | Excluir una línea y confirmar. | Solo las líneas incluidas afectan stock y costos; se conserva el documento. |
| CP-06 | Confirmar dos veces o enviar duplicados concurrentes. | Una sola entrada efectiva. |
| CP-07 | Forzar un fallo durante la confirmación. | Rollback sin cambios parciales en stock, factura ni costos. |
| CP-08 | Costo habitual 10, nuevo costo normal 12. | Aumento de 2 y 20%; habitual pasa a 12. |
| CP-09 | Costo habitual 12, costo promocional 8. | Historial registra 8 promocional; habitual permanece en 12. |
| CP-10 | Producto sin costo anterior. | Sin porcentaje ficticio; se establece habitual solo si corresponde. |
| CP-11 | Factura de 2 cajas de 12 unidades. | Tras validar conversión, stock aumenta 24 unidades. |
| CP-12 | Stock 21, umbral 20; salida de 1. | Estado REABASTECER y una alerta. |
| CP-13 | Stock 20, umbral 20; salida de 20. | Estado AGOTADO; alerta crítica sin duplicados. |
| CP-14 | Stock 0, umbral 20; entrada de 50. | Estado DISPONIBLE y alerta resuelta. |
| CP-15 | Intentar salida superior al stock. | Rechazo sin cambios. |
| CP-16 | Desactivar producto con alerta. | No aparece en alertas vigentes. |
| CP-17 | Filtrar productos y facturas por proveedor. | Solo registros asociados; no se requiere consulta duplicada en Proveedores. |
| CP-18 | Consultar y descargar factura. | Documento y datos correctos; acceso no autenticado rechazado. |
| CP-19 | Filtrar tres reportes y comparar dashboard. | Los valores coinciden con datos de base y reglas de reorden. |
| CP-20 | Reiniciar contenedores. | Registros y archivos permanecen disponibles. |
| CP-21 | Cancelar entrada pendiente. | No afecta inventario ni costos. |
| CP-22 | Revisar auditoría de un ajuste. | Actor, fecha, motivo y valores anterior/posterior registrados. |
| CP-23 | Revertir entrada, si está implementada. | Movimiento compensatorio, costo recalculado y rechazo de doble reversión. |
| CP-24 | Exportar reporte, si está implementado. | Archivo válido con los mismos filtros y resultados. |

Estrategia: pruebas unitarias de reglas de negocio; pruebas de integración con PostgreSQL y MCP simulado; pruebas de interfaz y extremo a extremo para el flujo principal. Usar facturas ficticias o anonimizadas en el repositorio. No depender de llamadas reales a OpenAI para ejecutar toda la suite; realizar una prueba de integración real controlada para la demostración.

## 15. Desarrollo asistido por IA y entregables

La persona responsable dirige el proyecto, aprueba las decisiones y revisa el trabajo. Los agentes de desarrollo pueden asumir funciones de análisis, arquitectura, implementación y QA/revisión. Estos roles no son módulos ni cuentas de la aplicación.

- Mantener una rama por issue o cambio relacionado; vincular PR e issue.
- Identificar contribuciones humanas y asistidas por agentes en commits o PR, sin atribuciones ficticias.
- Registrar en `AI_DEVELOPMENT_LOG.md` fecha, issue, agente/herramienta, tarea, resultado, revisión humana y evidencia.
- Documentar skills reutilizables para desarrollo, validación y pruebas en Markdown.
- Mantener `README.md`, `CHANGELOG.md`, `PRD.md`, y especificaciones de outcome, arquitectura, modelo de datos, reglas de negocio, API y aceptación.
- Conservar diagramas de arquitectura y sus cambios, pruebas automatizadas, evidencias de revisión, ramas y Pull Requests.
- Preparar datos de demostración y documentar instalación, configuración, ejecución y respaldo.

Estructura sugerida:

```text
/
├── PRD.md
├── README.md
├── CHANGELOG.md
├── AI_DEVELOPMENT_LOG.md
├── .env.example
├── docker-compose.yml
├── frontend/
├── backend/
├── mcp-server/
├── specs/
│   ├── outcome.md
│   ├── architecture.md
│   ├── data-model.md
│   ├── business-rules.md
│   ├── api.md
│   └── acceptance-criteria.md
├── skills/
└── tests/
```

## 16. Definition of Done

Una issue está terminada cuando sus requisitos y criterios de aceptación se cumplen, la lógica relevante tiene pruebas, se verifican errores y permisos, los cambios están documentados y existe un PR revisado. No se consideran implementadas funcionalidades simuladas exclusivamente en la interfaz.

El MVP se considera listo cuando puede ejecutarse desde el repositorio con Docker Compose, registrar y confirmar una factura real de prueba, actualizar existencias y costos correctamente, consultar el documento guardado, generar y resolver alertas de reorden, mostrar los cuatro reportes y conservar la auditoría. Los requisitos complementarios no deben bloquear el flujo principal.

## 17. Decisiones técnicas propuestas y pendientes de validación

- Nombre oficial: SIRA. La expansión propuesta del acrónimo es Sistema de Inventario y Registro Automatizado. El cambio de nombre no modifica el alcance funcional ni técnico.
- Cuenta única preconfigurada, almacenamiento de archivos en volumen privado, SQLAlchemy/Alembic, límite inicial de 20 MB, importes en dólares (USD) y stock no negativo: propuestas de implementación para concretar el MVP.
- MCP se conserva por el backlog actualizado; los multiagentes se limitan al proceso de desarrollo. Esto reemplaza la decisión inicial de excluir MCP del sistema.
- La sincronización con la nube queda fuera de esta versión, según el backlog actualizado.
- Los tres reportes son obligatorios; exportación PDF/Excel, reversión y comparación avanzada entre proveedores son complementarios para evitar ampliar el alcance innecesariamente.
- El punto de reorden usa un umbral manual y alertas calculadas en tiempo de consulta/actualización. No se incluye predicción de demanda.
- Antes de implementar, verificar modelo de OpenAI disponible, límites reales de archivos, presupuesto de API y entorno de despliegue. No fijar versiones o precios sin validarlos.
- La precisión de la extracción depende de la calidad de los documentos; la revisión humana y el ingreso manual son mecanismos obligatorios de recuperación.
