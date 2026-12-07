# Modelo de datos — SIRA

Estado: implementado en la migración `c22c215cf9d6` (issue 01). Fuente: PRD §9. Los modelos SQLAlchemy están en `backend/app/models/` (uno por archivo). La prueba `test_modelos_y_migraciones_no_tienen_diferencias` impide que modelos y migraciones se desincronicen.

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
Cuenta preconfigurada del MVP, sin CRUD de usuarios. `identificador` es único (`uq_cuenta_acceso_identificador`). Además tiene `hash_contrasena` y `activo`. El sembrado se hace desde variables de entorno en la issue 03.

### categoria · unidad_medida
`nombre`, `activo`; `unidad_medida` también tiene `abreviatura`. El PRD no exige unicidad de nombres. Se decidirá en la issue 04 si hace falta.

### producto
| Campo | Tipo | Notas |
|---|---|---|
| `codigo_interno` | varchar(50) | **Único** (`uq_producto_codigo_interno`), RF-09 |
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

### entrada
| Campo | Notas |
|---|---|
| `origen` | `IA` \| `MANUAL` |
| `estado` | `BORRADOR` \| `PROCESANDO` \| `PENDIENTE_REVISION` \| `CONFIRMADA` \| `CANCELADA` \| `REVERTIDA` (PRD §7.4); def. `BORRADOR` |
| `fecha`, `fecha_confirmacion` | timestamptz |
| `proveedor_id` | FK nullable |
| `motivo` | Origen o motivo de una entrada manual sin factura (RF-31, RN-10) |

Las transiciones de estado y la confirmación atómica e idempotente (RN-07) se implementan en la issue 06.

### factura
| Campo | Notas |
|---|---|
| `entrada_id` | FK, **único** (`uq_factura_entrada_id`): una factura por entrada; una entrada manual sin factura no tiene fila (RN-10) |
| `proveedor_id` | FK, nullable mientras está en borrador |
| `numero_original`, `numero_normalizado` | nullable mientras está en borrador |
| `fecha`, `moneda` | `moneda` conserva el código original (RN-20) |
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

La conciliación `producto.existencias` = saldo del libro mayor la garantiza el servicio de inventario dentro de una transacción (issue 04) y se verificará con una prueba de reconciliación.

### historial_costo
`producto_id`, `proveedor_id` (nullable), `entrada_detalle_id` (nullable), `costo_anterior` (nullable: sin costo previo la variación es N/D, RN-13), `costo_nuevo` (`>= 0`; una bonificación puede costar 0, RN-14), `moneda`, `tipo` (`NORMAL` \| `PROMOCIONAL`), `fecha` y `estado` (`VIGENTE` \| `REVERTIDO`, def. `VIGENTE`, RN-19).

### auditoria
`actor_id` (FK → cuenta_acceso, obligatorio), `accion`, `entidad`, `entidad_id`, `valores_anteriores` y `valores_posteriores` (JSONB) y `fecha`. Índices en `fecha`, `accion`, `actor_id` y (`entidad`, `entidad_id`) para los filtros de RF-51. Nunca contiene contraseñas, claves, cookies ni contenido de archivos.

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
```

Todas las claves foráneas usan el comportamiento por defecto (`NO ACTION`): no se eliminan registros referenciados; se desactivan (RN-08).

## Diferencias con el PRD que conviene validar

1. `factura.proveedor_id` es **nullable** mientras la factura está en borrador, aunque el diagrama del PRD lo muestra obligatorio. El motivo: RF-29 crea el proveedor nuevo al confirmar. Una factura registrada sí lo exige, mediante `CHECK`.
2. `archivo_factura` se asocia a `entrada` (borrador) o a `factura` (PRD: "factura_id o borrador asociado"). El diagrama del PRD solo muestra la relación con factura.
3. La unicidad de facturas incluye las `REVERTIDA`: una factura revertida no puede volver a registrarse con el mismo proveedor y número. Si la dirección prefiere permitirlo, basta una migración que limite el índice a `CONFIRMADA`.
4. RF-29 (crear un producto o proveedor nuevo durante la revisión, que se materializa al confirmar): hoy el borrador solo puede dejar `producto_id` o `proveedor_id` en nulo. Dónde se guardan los datos del alta pendiente se resolverá con una migración en la issue 06.
5. Columnas añadidas que el PRD no enumera, pero que se necesitan para cumplir requisitos: `entrada_detalle.orden` (orden estable de las líneas), `entrada_detalle.datos_originales` ("datos de línea original y corregidos"), `cuenta_acceso.activo` y las marcas de tiempo.
