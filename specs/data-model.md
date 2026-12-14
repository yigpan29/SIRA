# Modelo de datos — SIRA

Estado final: 15 tablas de aplicación, más `alembic_version`, con seis migraciones
hasta `3e0d7a16c4b2`. Fuente: PRD §9 y modelos en `backend/app/models/`.
`test_modelos_y_migraciones_no_tienen_diferencias` comprueba la correspondencia entre
modelos y migraciones; PostgreSQL local tiene aplicada esa revisión.

| Revisión | Cambio |
|---|---|
| `c22c215cf9d6` | Modelo inicial |
| `b1f1d149bb63` | Sesiones e intentos de inicio de sesión |
| `4a33f3ae224e` | Unicidad normalizada de categorías y unidades |
| `719b4362ae1e` | Rastro de extracción en entrada |
| `5771027b1f60` | Propuestas JSONB de proveedor y producto |
| `3e0d7a16c4b2` | Disparador que impide UPDATE/DELETE de auditoría |

## Tipos y precisión

Decisión de la dirección del proyecto (2026-12-07, AGENTS §13.5). Nunca se usa `float`: `Decimal` en Python, `NUMERIC` en PostgreSQL (RN-18).

| Uso | Tipo PostgreSQL | Columnas |
|---|---|---|
| Cantidades (unidad base) | `NUMERIC(14,4)` | `producto.existencias`, `producto.punto_reorden`, `entrada_detalle.cantidad`, `movimiento_inventario.cantidad`, `existencias_anterior`, `existencias_posterior` |
| Costos unitarios | `NUMERIC(14,4)` | `producto.costo_habitual`, `entrada_detalle.costo_unitario`, `historial_costo.costo_anterior`, `costo_nuevo` |
| Importes | `NUMERIC(14,2)` | `factura.subtotal`, `descuento`, `impuesto`, `total`; `entrada_detalle.descuento`, `importe` |
| Factor de conversión | `NUMERIC(14,6)` | `producto_proveedor.factor_conversion`, `entrada_detalle.factor_conversion` |

Otros tipos:

- Identificadores: `BIGINT GENERATED ALWAYS AS IDENTITY`.
- Fechas y horas: `timestamptz` en UTC. `factura.fecha` es `date`.
- Dominios cerrados (estados, tipos, origen): `VARCHAR` + `CHECK` con los valores permitidos, en lugar de `ENUM` nativo, para que ampliarlos sea una migración simple.

## Entidades

`creado_en` y `actualizado_en` (timestamptz) existen en `categoria`, `unidad_medida`, `producto`, `proveedor`, `producto_proveedor`, `entrada`, `factura` y `entrada_detalle`. Los registros de libro mayor (`movimiento_inventario`, `historial_costo`, `auditoria`) solo tienen `fecha`, porque no se editan.

### cuenta_acceso
Cuenta preconfigurada del MVP, sin CRUD de usuarios. `identificador` es único (`uq_cuenta_acceso_identificador`) y se guarda normalizado (sin espacios a los lados y en minúsculas). Además tiene `hash_contrasena` y `activo`.

- `hash_contrasena` es siempre un hash Argon2id (`$argon2id$…`); la contraseña nunca se guarda en claro.
- La cuenta se siembra al arrancar el backend con `python -m app.sembrar_cuenta`, desde `SIRA_ADMIN_IDENTIFICADOR` y `SIRA_ADMIN_CONTRASENA` (mínimo 8 caracteres, decisión de la dirección del 2026-12-07). Si cambian, se actualiza la única cuenta y se revocan sus sesiones (issue 03).

### sesion (issue 03)
Sesión con estado en el servidor (RF-01; decisión de la dirección, AGENTS §13.3). El PRD §9 no la enumera: se añade para que cerrar sesión invalide el acceso.

| Campo | Tipo | Notas |
|---|---|---|
| `cuenta_id` | FK → cuenta_acceso | Índice `ix_sesion_cuenta_id` |
| `hash_token` | char(64) | SHA-256 del token de la cookie. **Único** (`uq_sesion_hash_token`). El token en claro nunca se guarda |
| `token_csrf` | varchar(64) | Token sincronizador para `X-CSRF-Token`. Por sí solo no da acceso |
| `creada_en`, `ultima_actividad_en` | timestamptz | La actividad se anota como máximo una vez por minuto. `CHECK ultima_actividad_en >= creada_en` |
| `expira_en` | timestamptz | `creada_en` + duración máxima (8 h). `CHECK expira_en > creada_en` |
| `revocada_en` | timestamptz, nullable | Se rellena al cerrar sesión o al cambiar la contraseña desde el entorno. Las filas no se borran al cerrar |

Las sesiones expiradas hace más de un día se borran al iniciar una sesión nueva (sin tareas programadas, PRD §9).

### intento_inicio_sesion (issue 03)
Registro de intentos para limitar los fallidos (RNF-02). `identificador_hash` (varchar(64): SHA-256 en hexadecimal del identificador normalizado, exista o no la cuenta), `ip` (par directo), `exitoso` y `fecha`. Índices `ix_intento_inicio_sesion_identificador_hash_ip_fecha` y `ix_intento_inicio_sesion_fecha`. Nunca guarda la contraseña ni el identificador en claro, por si alguien teclea su contraseña en el campo de usuario. El SHA-256 no lleva sal, así que un identificador de diccionario se puede recuperar; se acepta por la retención de un día (decisión pendiente de la dirección, ver `AI_DEVELOPMENT_LOG.md`). Los registros de más de un día se borran al registrar un intento nuevo.

### categoria · unidad_medida
`nombre`, `activo`; `unidad_medida` también tiene `abreviatura`. Se desactivan, nunca se borran (RN-08).

**Unicidad sin distinguir mayúsculas (issue 04, migración `4a33f3ae224e`).** El PRD no la exige, pero "Cemento" y "cemento" como dos categorías distintas romperían los filtros de RF-16 y los reportes de RF-45. Hay tres índices únicos de expresión:

- `uq_categoria_nombre_normalizado` sobre `lower(nombre)`;
- `uq_unidad_medida_nombre_normalizado` sobre `lower(nombre)`;
- `uq_unidad_medida_abreviatura_normalizada` sobre `lower(abreviatura)`.

El servicio responde `409` antes de llegar a la base de datos. Los índices cubren las peticiones simultáneas: `services/integridad.py` traduce la violación al mismo `409`.

### producto
| Campo | Tipo | Notas |
|---|---|---|
| `codigo_interno` | varchar(50) | **Único** (`uq_producto_codigo_interno`), RF-09. El servicio lo guarda en mayúsculas y sin espacios en los extremos, así que `p-001` y `P-001` son el mismo código |
| `nombre`, `descripcion` | varchar(200), text | |
| `categoria_id` | FK → categoria, nullable | RF-10 ("puede asociarse") |
| `unidad_base_id` | FK → unidad_medida, obligatorio | RF-10, RN-05 |
| `existencias` | NUMERIC(14,4), def. 0 | `CHECK >= 0` (RN-04). Valor derivado del libro mayor |
| `punto_reorden` | NUMERIC(14,4), def. 0 | `CHECK >= 0` (RN-21) |
| `costo_habitual` | NUMERIC(14,4), nullable | `CHECK >= 0`. Nulo hasta el primer costo normal (RN-15) |
| `activo` | boolean | Se desactiva, nunca se elimina (RN-08) |

### proveedor
`nombre_comercial` (obligatorio), `ruc`, `telefono`, `correo`, `direccion` (opcionales) y `activo`. Hay un índice en `ruc` para la búsqueda de RF-18.

### producto_proveedor
`producto_id`, `proveedor_id`, `codigo_proveedor` y `factor_conversion` (nullable, `CHECK > 0`). **Único (`proveedor_id`, `codigo_proveedor`)**: un código de proveedor no apunta a dos productos (RF-11). Un producto admite códigos de distintos proveedores.

- El código se guarda en mayúsculas (lo normaliza el servicio de productos).
- Relación usada para reconocer códigos y filtrar productos por proveedor (CP-17).
  Las entradas confirmadas también aportan trazabilidad por movimientos e historial.

### entrada
| Campo | Notas |
|---|---|
| `origen` | `IA` \| `MANUAL` |
| `estado` | `BORRADOR` \| `PROCESANDO` \| `PENDIENTE_REVISION` \| `CONFIRMADA` \| `CANCELADA` \| `REVERTIDA` (PRD §7.4); def. `BORRADOR` |
| `fecha`, `fecha_confirmacion` | timestamptz |
| `proveedor_id` | FK nullable |
| `motivo` | Origen o motivo de una entrada manual sin factura (RF-31, RN-10) |

Las transiciones y confirmación atómica e idempotente viven en `services/entradas.py`
y `services/confirmacion.py`. `REVERTIDA` está previsto en el esquema; no hay operación
de reversión implementada.

Rastro de extracción: `extraccion` (JSONB), `extraccion_modelo` (varchar 100),
`extraccion_fecha` (timestamptz), `extraccion_error` (varchar 500) y
`extraccion_intentos` (integer, por omisión 0). Se guardan datos generales y
advertencias; las líneas originales permanecen en `entrada_detalle.datos_originales`.

### factura
| Campo | Notas |
|---|---|
| `entrada_id` | FK, **único** (`uq_factura_entrada_id`): una factura por entrada; una entrada manual sin factura no tiene fila (RN-10) |
| `proveedor_id` | FK, nullable mientras está en borrador |
| `numero_original`, `numero_normalizado` | nullable mientras está en borrador |
| `fecha`, `moneda` | `moneda` ya no se escribe ni se expone: todos los importes de SIRA están en dólares (decisión de la dirección, 2026-12-12) |
| `subtotal`, `descuento`, `impuesto`, `total` | NUMERIC(14,2), `CHECK >= 0`, nullable (null = desconocido, PRD §8.1) |
| `estado` | `BORRADOR` \| `CONFIRMADA` \| `CANCELADA` \| `REVERTIDA`; def. `BORRADOR` |

Restricciones de duplicado (RN-06, RF-25):

- `uq_factura_proveedor_numero_registrada`: índice **único parcial** sobre (`proveedor_id`, `numero_normalizado`) `WHERE estado IN ('CONFIRMADA','REVERTIDA')`. Los borradores pueden coincidir (el duplicado se advierte en la revisión). No se pueden registrar dos facturas con el mismo proveedor y número.
- `ck_factura_registrada_con_proveedor_y_numero`: una factura `CONFIRMADA` o `REVERTIDA` debe tener proveedor y número normalizado no vacío (RN-06: "los documentos sin número legible requieren corrección antes de confirmar").

### archivo_factura
`factura_id` (nullable), `entrada_id` (nullable, el borrador asociado antes de que exista la factura), `nombre_original`, `ruta_interna` (**única**, relativa al volumen privado), `tipo_mime`, `tamano_bytes` (`CHECK > 0`) y `hash_sha256` (indexado, para advertir archivos repetidos). Restricción `CHECK` (`factura_id` o `entrada_id` no nulo). El contenido nunca se guarda en la base de datos (RNF-04).

### entrada_detalle
| Campo | Notas |
|---|---|
| `entrada_id`, `orden` | **Único (`entrada_id`, `orden`)** |
| `producto_id` | FK nullable hasta asociar o crear el producto (RF-23, RF-29) |
| `datos_originales` | JSONB: la línea tal como se extrajo (contrato PRD §8.1) |
| `codigo`, `descripcion`, `cantidad`, `unidad`, `factor_conversion`, `costo_unitario`, `descuento`, `importe` | Valores revisados. `cantidad > 0`, `factor_conversion > 0`, `costo_unitario >= 0`, `descuento >= 0` |
| `tipo_costo` | `NORMAL` \| `PROMOCIONAL`, nullable hasta que la persona lo confirme (RN-16) |
| `incluido` | boolean, def. true. Las líneas excluidas se conservan (RF-30) |

`cantidad` está en la unidad de la factura; `cantidad × factor_conversion` = unidades base (RN-05).

### movimiento_inventario (libro mayor)
| Campo | Notas |
|---|---|
| `producto_id`, `entrada_detalle_id` (nullable) | |
| `tipo` | `INICIAL` \| `ENTRADA` \| `SALIDA` \| `AJUSTE` \| `REVERSION` |
| `cantidad` | Con signo, en unidad base |
| `existencias_anterior`, `existencias_posterior` | `CHECK >= 0` ambas |
| `motivo`, `fecha` | |
| `movimiento_revertido_id` | FK a sí misma, **única**: un movimiento no se compensa dos veces (RF-35) |

Restricciones:

- `ck_movimiento_inventario_saldo_consistente`: `existencias_posterior = existencias_anterior + cantidad`.
- `ck_movimiento_inventario_signo_segun_tipo` (RN-03): `INICIAL >= 0`, `ENTRADA > 0`, `SALIDA < 0`, `REVERSION < 0`, `AJUSTE` con cualquier signo (diferencia del conteo físico).
- `ck_movimiento_inventario_motivo_obligatorio` (RF-13, RF-35): `SALIDA`, `AJUSTE` y `REVERSION` exigen un `motivo` no vacío.
- `ck_movimiento_inventario_reversion_con_referencia`: un movimiento `REVERSION` siempre tiene `movimiento_revertido_id`, y solo una reversión puede tenerlo.

La conciliación `producto.existencias` = saldo del libro mayor la garantiza el servicio único de inventario (`services/inventario.py`, issue 04):

- bloquea la fila del producto (`SELECT … FOR UPDATE`);
- escribe el movimiento;
- actualiza `producto.existencias` y registra la auditoría, todo en la misma transacción.

Las pruebas de reconciliación comprueban que `existencias` = Σ `cantidad`, y que cada movimiento parte del saldo posterior del anterior, también con salidas simultáneas.

### historial_costo
`producto_id`, `proveedor_id` (nullable), `entrada_detalle_id` (nullable), `costo_anterior` (nullable: sin costo previo la variación es N/D, RN-13), `costo_nuevo` (`>= 0`; una bonificación puede costar 0, RN-14), `moneda` (siempre `USD`), `tipo` (`NORMAL` \| `PROMOCIONAL`), `fecha` y `estado` (`VIGENTE` \| `REVERTIDO`, def. `VIGENTE`, RN-19).

La variación **no se guarda**: se calcula al leerla, a partir de `costo_anterior` y `costo_nuevo` (RN-13). Tampoco se guarda si la fila actualizó el costo habitual: lo dice `tipo`, porque solo una compra `NORMAL` lo mueve (RN-14). Guardar dos veces lo mismo es pedir que un día se contradigan.

`entrada_detalle_id` es la vía por la que una fila llega a su entrada y a su factura: no hay columnas `entrada_id` ni `factura_id` que puedan quedar desalineadas con la línea.

La issue 07 **no cambia esta tabla**: ya nació con el modelo inicial y la issue 06 la llenaba al confirmar. Esa issue solo añadió su consulta (`GET /productos/{id}/costos`) y su pantalla.

Se guardan **todas** las compras confirmadas, cambie o no el costo: aquí consta lo que se pagó de verdad. Que el historial de variaciones muestre solo los cambios es una condición de la **consulta** (`costo_anterior IS NULL OR costo_anterior <> costo_nuevo`), no una regla de escritura: filtrar al escribir perdería el dato para siempre.

### auditoria
`actor_id` (FK → cuenta_acceso, obligatorio), `accion`, `entidad`, `entidad_id`, `valores_anteriores` y `valores_posteriores` (JSONB) y `fecha`. Índices en `fecha`, `accion`, `actor_id` y (`entidad`, `entidad_id`) para los filtros de RF-51. Nunca contiene contraseñas, claves, cookies ni contenido de archivos.

`trg_auditoria_solo_lectura` rechaza UPDATE/DELETE. No impide TRUNCATE/DROP ni cambios
administrativos del esquema. La inmutabilidad no se extiende por ese disparador a
las otras tablas de libro mayor.

## Relaciones

```mermaid
erDiagram
 CATEGORIA ||--o{ PRODUCTO : "categoria_id (nullable)"
 UNIDAD_MEDIDA ||--o{ PRODUCTO : unidad_base_id
 PRODUCTO ||--o{ PRODUCTO_PROVEEDOR : producto_id
 PROVEEDOR ||--o{ PRODUCTO_PROVEEDOR : proveedor_id
 PROVEEDOR o|--o{ ENTRADA : "proveedor_id (nullable)"
 ENTRADA ||--o| FACTURA : "entrada_id (único)"
 PROVEEDOR o|--o{ FACTURA : "proveedor_id (nullable en borrador)"
 FACTURA o|--o{ ARCHIVO_FACTURA : factura_id
 ENTRADA o|--o{ ARCHIVO_FACTURA : "entrada_id (borrador)"
 ENTRADA ||--o{ ENTRADA_DETALLE : entrada_id
 PRODUCTO o|--o{ ENTRADA_DETALLE : "producto_id (nullable)"
 PRODUCTO ||--o{ MOVIMIENTO_INVENTARIO : producto_id
 ENTRADA_DETALLE o|--o{ MOVIMIENTO_INVENTARIO : entrada_detalle_id
 MOVIMIENTO_INVENTARIO o|--o| MOVIMIENTO_INVENTARIO : movimiento_revertido_id
 PRODUCTO ||--o{ HISTORIAL_COSTO : producto_id
 ENTRADA_DETALLE o|--o{ HISTORIAL_COSTO : entrada_detalle_id
 PROVEEDOR o|--o{ HISTORIAL_COSTO : proveedor_id
 CUENTA_ACCESO ||--o{ AUDITORIA : actor_id
 CUENTA_ACCESO ||--o{ SESION : cuenta_id
 INTENTO_INICIO_SESION {
  bigint id PK
  varchar identificador_hash
  varchar ip
  boolean exitoso
  timestamptz fecha
 }
```

Las relaciones de negocio conservan sus referencias; productos y proveedores se
desactivan. Los intentos de sesión no tienen FK a cuenta: también registran accesos
fallidos con identificadores inexistentes, sin guardarlos en claro.

## Adaptaciones del modelo respecto al PRD

1. `factura.proveedor_id` es **nullable** mientras la factura está en borrador, aunque el diagrama del PRD lo muestra obligatorio. El motivo: RF-29 crea el proveedor nuevo al confirmar. Una factura registrada sí lo exige, mediante `CHECK`.
2. `archivo_factura` se asocia a `entrada` (borrador) o a `factura` (PRD: "factura_id o borrador asociado"). El diagrama del PRD solo muestra la relación con factura.
3. La unicidad de facturas incluye las `REVERTIDA`: una factura revertida no puede volver a registrarse con el mismo proveedor y número. Si la dirección prefiere permitirlo, basta una migración que limite el índice a `CONFIRMADA`.
4. RF-29 está resuelto con `entrada.proveedor_nuevo` y `entrada_detalle.producto_nuevo`
   (JSONB, migración `5771027b1f60`), descritos abajo. Los datos propuestos se
   materializan al confirmar, sin crear altas definitivas al guardar el borrador.
5. Columnas añadidas que el PRD no enumera, pero que se necesitan para cumplir requisitos: `entrada_detalle.orden` (orden estable de las líneas), `entrada_detalle.datos_originales` ("datos de línea original y corregidos"), `cuenta_acceso.activo` y las marcas de tiempo. En la issue 03 se añadieron las tablas `sesion` e `intento_inicio_sesion` (migración `b1f1d149bb63`), que el PRD §9 no enumera.

---

## Rastro de la lectura con IA — issue 05

Migración `20261208_719b4362ae1e`. Cinco columnas nuevas en `entrada`; **ninguna afecta a inventario ni a costos**.

| Campo | Notas |
|---|---|
| `extraccion` | JSONB: la respuesta de la IA tal como se validó, con sus advertencias. Es el original contra el que se compara lo revisado |
| `extraccion_modelo` | Modelo que la leyó (`gpt-5.4-mini`), para saber qué produjo cada lectura |
| `extraccion_fecha` | timestamptz de la última lectura |
| `extraccion_error` | Motivo del último fallo, en español y sin trazas (RF-26) |
| `extraccion_intentos` | Contador; `CHECK >= 0`, def. 0. Sirve para no repetir lecturas sin querer (RNF-13) |

La lectura puede preseleccionar `entrada.proveedor_id` y asociar
`entrada_detalle.producto_id` cuando el catálogo reconoce una coincidencia exacta;
esas asociaciones son revisables y no crean movimientos ni altas definitivas.
`factura.proveedor_id` no representa por sí solo el proveedor elegido del borrador.
`tipo_costo` conserva la elección explícita; `tipo_costo_efectivo` propone el valor
que se aplicaría al confirmar y no es una columna adicional.

Las coincidencias con el catálogo **no se almacenan**: se recalculan en cada consulta contra el catálogo del momento.

La respuesta de coincidencias se recalcula; las asociaciones elegidas o preseleccionadas
sí se conservan. Consultar no repone una asociación retirada por la persona.
El JSONB `extraccion` puede contener `original`, `datos`, `segunda_lectura`,
`lecturas_previas`, `revisiones_monetarias` y `revision_monetaria_factura`.
Estos datos guardan lecturas y motivos de revisión con actor y huella de cifras;
no requieren tablas ni migraciones adicionales.

---

## Productos y proveedores propuestos — issue 06

Migración `20261209_5771027b1f60`. Dos columnas JSONB para que una entrada pueda **proponer** altas que todavía no existen (RF-29):

| Campo | Notas |
|---|---|
| `entrada.proveedor_nuevo` | Datos del proveedor por registrar. `NULL` si se eligió uno del catálogo |
| `entrada_detalle.producto_nuevo` | Datos del producto por registrar para esa línea |

Reglas en el motor, no solo en el código:

- `ck_entrada_proveedor_o_propuesta` y `ck_entrada_detalle_producto_o_propuesta`: una entrada (o una línea) **no apunta a uno existente y propone otro a la vez**.
- Ambas columnas se mapean con `JSONB(none_as_null=True)`. Sin eso SQLAlchemy guardaría `None` como el valor JSON `null` en lugar de `NULL`, y la propuesta «existiría» estando vacía: el `CHECK` lo detectó en las pruebas.

El alta real ocurre **dentro de la transacción de confirmación**: hasta entonces no hay ni producto ni proveedor. Al confirmar, la propuesta se vacía y queda la referencia real.

### Unicidad de la factura registrada (RN-06)

`uq_factura_proveedor_numero_registrada` es un índice **parcial** sobre (`proveedor_id`, `numero_normalizado`) limitado a los estados `CONFIRMADA` y `REVERTIDA`. Así:

- dos borradores pueden tener el mismo número mientras se revisan (y la pantalla avisa del duplicado);
- cancelar una entrada libera el número para registrarlo de verdad más tarde;
- lo que no se puede es registrar dos veces la misma factura del mismo proveedor.

El número se compara **normalizado** (`numero_normalizado`): «A-00123», «a 00123» y «A00123» son el mismo documento.
