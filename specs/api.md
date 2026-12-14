# API REST — SIRA

Prefijo `/api/v1`. Documentación OpenAPI generada por FastAPI en `/api/docs` (JSON en `/api/openapi.json`). Este documento recoge los contratos **implementados**; la lista completa de rutas previstas está en PRD §10.

Corte final de la issue 10: código `9c95e8a`. Salud e inicio de sesión son públicos;
el resto de rutas de negocio exige sesión. Las escrituras requieren `X-CSRF-Token`.
No existe endpoint de reversión (RF-35). Un estado previsto en el modelo no implica
que su transición esté disponible. El inventario exacto de métodos/rutas se conserva
en [evidencias/issue-10/rutas.txt](evidencias/issue-10/rutas.txt), obtenido de OpenAPI local.

## Implementado

### `GET /api/v1/salud` — issue 01

Verifica la comunicación del backend con PostgreSQL y con el volumen de archivos. Es pública (no expone datos de negocio). La usan el healthcheck de Docker Compose y la pantalla de estado del frontend.

Respuesta (`EstadoSalud`, `backend/app/schemas/salud.py`):

```json
{
  "estado": "ok",
  "base_datos": "ok",
  "revision_migracion": "3e0d7a16c4b2",
  "archivos": "ok"
}
```

| Campo | Valores | Significado |
|---|---|---|
| `estado` | `ok` \| `error` | `ok` solo si todos los componentes están bien |
| `base_datos` | `ok` \| `error` | Se pudo consultar `alembic_version` en PostgreSQL |
| `revision_migracion` | texto \| `null` | Revisión Alembic aplicada; `null` si no se pudo consultar |
| `archivos` | `ok` \| `error` | El directorio `ARCHIVOS_DIR` existe y admite escritura |

Códigos: `200` si todo está bien; `503` si algún componente falla, con el mismo cuerpo para identificar cuál. Los detalles técnicos del fallo solo se registran en el log del servidor, nunca en la respuesta.

## Autenticación y sesión — issue 03 (RF-01, RF-02, RNF-02)

Sesión con estado en el servidor (decisión de la dirección, 2026-12-07, AGENTS §13.3). Tras iniciar sesión, el backend envía una cookie `sira_sesion` con estas características:

- **Contenido:** un token aleatorio de 256 bits. PostgreSQL solo guarda su hash SHA-256 (tabla `sesion`).
- **Atributos:** `HttpOnly`, `SameSite=Strict`, `Path=/api` y `Max-Age` igual a la duración máxima. Lleva `Secure` cuando `SESION_COOKIE_SEGURA=true`, que es lo que corresponde detrás de HTTPS.

**Expiración:**

- Por inactividad: 30 minutos sin peticiones autenticadas (`SESION_INACTIVIDAD_MINUTOS`).
- Por duración máxima: 8 horas desde el inicio (`SESION_DURACION_MAXIMA_HORAS`).

**CSRF (RNF-02):**

- Toda petición autenticada con método `POST`, `PUT`, `PATCH` o `DELETE` debe enviar la cabecera `X-CSRF-Token` con el `token_csrf` de la sesión. Si falta o no coincide, responde `403`.
- `SameSite=Strict` añade una segunda barrera.
- El inicio de sesión no lleva token CSRF, porque todavía no hay sesión.

### Errores

Todos los mensajes van en español y ninguno expone trazas, consultas ni secretos. El cuerpo es `{"detail": "<mensaje>"}`; los `422` añaden `errores`:

```json
{
  "detail": "Revisa los datos enviados.",
  "errores": [{ "campo": "identificador", "mensaje": "Ingresa tu usuario." }]
}
```

| Código | Cuándo | `detail` |
|---|---|---|
| `401` | Credenciales incorrectas (mismo mensaje si el usuario no existe o la cuenta está inactiva) | `Usuario o contraseña incorrectos.` |
| `401` | Petición sin sesión, con sesión revocada o expirada | `Tu sesión no es válida o expiró. Inicia sesión de nuevo.` |
| `403` | Falta el token CSRF o no coincide | `La solicitud no se pudo verificar. Recarga la página e inténtalo de nuevo.` |
| `422` | Datos con formato inválido | `Revisa los datos enviados.` + `errores` |
| `429` | Demasiados intentos fallidos. Incluye la cabecera `Retry-After` (segundos) | `Demasiados intentos fallidos. Espera N minutos e inténtalo de nuevo.` |
| `503` | Inicio de sesión sin turno para verificar la contraseña (demasiados a la vez). Incluye `Retry-After: 2` | `El servicio está ocupado. Inténtalo de nuevo en unos segundos.` |

### `POST /api/v1/sesion` — iniciar sesión (pública)

Cuerpo (`CredencialesEntrada`):

```json
{ "identificador": "admin", "contrasena": "••••••••" }
```

- `identificador`: se recortan los espacios y se compara sin distinguir mayúsculas; de 1 a 100 caracteres.
- `contrasena`: de 1 a 256 caracteres; no se recorta.

`200`: devuelve `SesionSalida` y envía la cookie.

```json
{ "identificador": "admin", "expira_en": "2026-12-07T23:00:00Z", "token_csrf": "…" }
```

- `expira_en`: el límite absoluto de la sesión, a las 8 horas.
- Errores posibles: `401`, `422`, `429` y `503`.
- Si el navegador ya traía una cookie de sesión, esa sesión anterior se revoca al iniciar la nueva (solo si el nuevo inicio tiene éxito).

**Límite de intentos:**

- Con 5 intentos fallidos en 15 minutos para el mismo identificador e IP (`INTENTOS_MAXIMOS`, `INTENTOS_VENTANA_MINUTOS`), los siguientes responden `429` sin verificar la contraseña. Esto dura hasta que el quinto fallo más reciente cumple 15 minutos.
- Un inicio correcto deja de contar los fallos anteriores.
- Los intentos bloqueados no se registran, así que no alargan el bloqueo.
- La IP es la del par directo de la conexión. A través de nginx todas las peticiones comparten la IP del proxy, por lo que en la práctica el límite actúa por identificador.

**Concurrencia (revisión de seguridad):**

- El intento se apunta como fallido en una transacción corta, con un bloqueo consultivo por identificador e IP (`pg_advisory_xact_lock`), antes de verificar la contraseña. Así, peticiones simultáneas no superan el límite.
- Argon2id se calcula sin conexión a la base ni bloqueo retenidos. Como máximo 4 verificaciones a la vez (64 MiB cada una). Una petición espera su turno como mucho 1 segundo; si no lo obtiene, responde `503` y su intento se borra, porque no se comprobó ninguna contraseña.
- Si la contraseña es correcta, una segunda transacción marca el intento como acierto y crea la sesión.

### `GET /api/v1/sesion` — sesión actual (privada)

- `200`: devuelve `SesionSalida`, con el mismo `token_csrf`, y renueva la marca de actividad (como mucho una escritura por minuto).
- `401` si no hay sesión válida.
- El frontend la usa al cargar la aplicación y para recuperar el token CSRF después de recargar la página.

### `DELETE /api/v1/sesion` — cerrar sesión (privada, requiere `X-CSRF-Token`)

- `204`: revoca la sesión en PostgreSQL (`revocada_en`) y borra la cookie. El token deja de servir aunque alguien conserve una copia de la cookie.
- `401` si no hay sesión válida.
- `403` si falta el token CSRF o no coincide.

### Endpoints públicos y privados

Las respuestas correctas de `/sesion` llevan `Cache-Control: no-store`, porque contienen el token CSRF. Las de error (`401`, `422`, `429`, `503`) no la llevan, ya que no contienen el token.

Son públicos solo `GET /api/v1/salud` (healthcheck de Docker y estado de servicios), `POST /api/v1/sesion` y la documentación OpenAPI (`/api/docs`, `/api/openapi.json`). Swagger UI solo funciona por el puerto 8000 del backend: a través de nginx (8080), la política de seguridad de contenido bloquea sus recursos externos. Todo router nuevo se incluye en el router privado de `api/v1/router.py`, que exige sesión con `Depends(requerir_sesion)`. Una prueba recorre todas las rutas de la aplicación y falla si alguna fuera de esa lista responde sin sesión.

## Productos, proveedores y catálogos — issue 04 (RF-09 a RF-18)

Todas las rutas son privadas: exigen sesión, y las de escritura exigen además `X-CSRF-Token`. Los contratos están en `backend/app/schemas/{comunes,catalogos,proveedores,productos}.py`.

**Convenciones comunes:**

- **Decimales:**
  - Las respuestas envían cantidades, costos y factores como **texto con la escala de su columna**: `"21.0000"` (cantidades y costos, `NUMERIC(14,4)`) y `"12.000000"` (factores, `NUMERIC(14,6)`). Nunca como número JSON, para que el cliente no los lea como coma flotante (RN-18).
  - Las peticiones los aceptan como texto o número.
  - Más decimales que los de la columna → `422` ("Admite como máximo 4 decimales."). No se redondea en silencio.
- **Cuerpos de escritura estrictos:** un campo desconocido → `422` ("Este dato no se puede enviar aquí."). Por ejemplo, `existencias` en un `PATCH` de producto (RN-02).
- **`PATCH` parcial:** solo se aplican los campos presentes.
  - Los opcionales se vacían con `null`.
  - Los obligatorios (nombre, código, unidad, punto de reorden, `activo`) responden `422` "Este dato es obligatorio." si llegan como `null`.
- **Desactivar** es `PATCH {"activo": false}` y **reactivar** es `PATCH {"activo": true}`. Nada se borra (RN-08).
- **Colecciones paginadas** (`Pagina[T]`): `{elementos, total, pagina, por_pagina, total_paginas}`. Parámetros `pagina` (≥ 1, por defecto 1) y `por_pagina` (1–100, por defecto 20).
- **Búsqueda de texto:** sin distinguir mayúsculas y sin comodines (`%` y `_` se buscan literalmente).
- **Errores ligados a un campo:** un error de negocio que corresponde a un campo también trae `errores`, igual que un `422`, para que el formulario lo muestre junto a él (`api/errores.error_en_campo`):
  - código interno repetido (`409`, campo `codigo_interno`);
  - categoría no válida (`422`, `categoria_id`);
  - unidad no válida o no modificable (`422` o `409`, `unidad_base_id`).

  Por ejemplo: `{"detail": "Ya existe un producto con el código interno «P-001».", "errores": [{"campo": "codigo_interno", "mensaje": "…"}]}`.
- **Nombres de campo en `errores`:** sin el origen (`body`, `query`) ni la etiqueta de una unión discriminada. Una salida con cantidad negativa da `campo: "cantidad"`, no `SALIDA.cantidad`. Las filas de una lista llevan su índice: `codigos_proveedor.1.codigo`.
- **Auditoría:** cada alta, modificación, desactivación, reactivación, salida y ajuste escribe un evento en `auditoria` en la misma transacción. Guarda el actor, la acción, la entidad y los valores anteriores y posteriores, con los decimales como texto. La consulta de auditoría está implementada; su contrato figura al final de este documento.

### Catálogos (RF-10)

| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `GET /categorias?solo_activas=` | — | `CategoriaSalida[]` (`id`, `nombre`, `activo`), por nombre | — |
| `POST /categorias` | `{nombre}` (1–100) | `201` `CategoriaSalida` | `409` "Ya existe la categoría «…»." (sin distinguir mayúsculas) |
| `PATCH /categorias/{id}` | `{nombre?, activo?}` | `CategoriaSalida` | `404`, `409` |
| `GET /unidades?solo_activas=` | — | `UnidadSalida[]` (`id`, `nombre`, `abreviatura`, `activo`) | — |
| `POST /unidades` | `{nombre (1–50), abreviatura (1–20)}` | `201` `UnidadSalida` | `409` "Ya existe una unidad con ese nombre o esa abreviatura." |
| `PATCH /unidades/{id}` | `{nombre?, abreviatura?, activo?}` | `UnidadSalida` | `404`, `409` |

### Proveedores (RF-17, RF-18)

| Método y ruta | Descripción |
|---|---|
| `GET /proveedores?busqueda=&activo=&orden=&pagina=&por_pagina=` | `Pagina[ProveedorSalida]`. `busqueda` compara con el nombre comercial o el RUC. Sin `activo`, incluye activos e inactivos. Sin `orden`: activos primero y luego por nombre. `orden` admite `nombre`, `-nombre`, `ruc` y `-ruc` (el `-` invierte el sentido); por RUC, los proveedores sin RUC van al final en los dos sentidos. Empates por nombre e id, para que la paginación no repita filas. Otro valor → `422` |
| `POST /proveedores` | `{nombre_comercial (1–200), ruc?, telefono?, correo?, direccion?}` → `201`. El correo se valida por su forma |
| `GET /proveedores/{id}` | `ProveedorSalida` o `404` "El proveedor no existe." |
| `PATCH /proveedores/{id}` | Edición parcial, desactivación y reactivación |

`ProveedorSalida`: `id`, `nombre_comercial`, `ruc`, `telefono`, `correo`, `direccion` y `activo`.

No hay rutas de "productos del proveedor" ni de "facturas del proveedor" (PRD §5.4). Esas consultas usan el filtro `proveedor_id` de `GET /productos` y, en la issue 06, el de `GET /facturas` (CP-17).

### Productos (RF-09, RF-11, RF-12, RF-14 a RF-16)

| Método y ruta | Descripción |
|---|---|
| `GET /productos` | `Pagina[ProductoResumen]` con filtros **combinables** (todos se aplican a la vez, RF-16). Sin `orden`: activos primero y luego por nombre |
| `POST /productos` | Alta (`ProductoEntrada`) → `201` `ProductoDetalle` |
| `GET /productos/{id}` | `ProductoDetalle` o `404` "El producto no existe." |
| `PATCH /productos/{id}` | Edición parcial (`ProductoActualizar`), desactivación y reactivación |

Filtros de `GET /productos`:

| Parámetro | Efecto |
|---|---|
| `busqueda` | Nombre, código interno o código de proveedor (contiene) |
| `categoria_id` | Productos de esa categoría |
| `proveedor_id` | Productos con al menos un código de ese proveedor |
| `activo` | `true` / `false`; sin valor, todos |
| `estado_existencias` | `AGOTADO` \| `REABASTECER` \| `DISPONIBLE` \| `INACTIVO`. La condición SQL sale de `services/reorden.condicion`, la misma regla que calcula el estado de cada fila |
| `orden` | `codigo`, `nombre`, `estado`, `existencias` o `punto_reorden`, con `-` delante para el sentido descendente (`-existencias`). `estado` ordena por urgencia (AGOTADO, REABASTECER, DISPONIBLE, INACTIVO) con `services/reorden.orden_de_atencion`, construido sobre la misma `condicion`: el frontend no repite el umbral (RN-25). Empates por nombre e id. Otro valor → `422` |

`ProductoEntrada`:

```json
{
  "codigo_interno": "p-001",
  "nombre": "Cemento gris 42.5 kg",
  "descripcion": null,
  "categoria_id": 1,
  "unidad_base_id": 1,
  "punto_reorden": "20",
  "existencias_iniciales": "21",
  "codigos_proveedor": [{ "proveedor_id": 1, "codigo": "cem-50", "factor_conversion": null }]
}
```

- **`codigo_interno`** (opcional en el alta y en `producto_nuevo`):
  - sin él, el sistema asigna `PREFIJO-NNN`: las tres primeras letras de la categoría, sin acentos (`GEN` sin categoría), y el siguiente consecutivo de ese prefijo (`FON-006`); cambiar después la categoría no lo cambia;
  - no puede ser igual al código de un proveedor del producto (`422`);
  - se normaliza a mayúsculas y sin espacios en los extremos (`"p-001"` → `"P-001"`);
  - es único: si se repite → `409` "Ya existe un producto con el código interno «P-001».".
- **`codigos_proveedor`:** el código también se guarda en mayúsculas.
  - Una pareja proveedor + código no apunta a dos productos (RF-11): `409` con el nombre del producto que ya lo usa.
  - Repetida en la misma solicitud → `422`.
  - El proveedor de un código **nuevo** debe estar activo (`422`). Un código que el producto ya tenía se conserva aunque su proveedor se haya desactivado después.
  - En `PATCH`, la lista reemplaza por completo a la anterior. Los códigos que siguen se conservan (solo cambia su factor) y los retirados se borran antes de insertar los nuevos.
- **Categoría y unidad:** deben existir y estar activas al asignarlas (`422`). La categoría actual de un producto se conserva aunque se desactive.
- **Unidad base:** no se cambia si el producto ya tiene movimientos → `409` (RN-05).
- **`existencias_iniciales`** (≥ 0): genera el movimiento `INICIAL` en la misma transacción que el alta (RF-12). Con `0` no se genera movimiento.
- **`punto_reorden`** (≥ 0, por defecto 0, RN-21): al modificarlo se recalcula el estado, porque este se calcula en cada consulta.

`ProductoResumen`:

- `id`, `codigo_interno` y `nombre`;
- `categoria` (`{id, nombre, activo}` o `null`) y `unidad_base` (`{id, nombre, abreviatura, activo}`);
- `existencias` y `punto_reorden`;
- `costo_habitual` (`null` mientras no haya una compra **normal** confirmada, RN-15);
- `activo` y `estado_existencias`, calculado por el backend.

`ProductoDetalle` añade:

- `descripcion`;
- `codigos_proveedor` (`[{proveedor: {id, nombre_comercial, activo}, codigo, factor_conversion}]`);
- `creado_en` y `actualizado_en`.

### Movimientos de inventario (RF-12, RF-13, RF-15)

**`GET /productos/{id}/movimientos?pagina=&por_pagina=`** devuelve `Pagina[MovimientoSalida]`, del más reciente al más antiguo:

- `id`, `tipo`, `motivo` y `fecha`;
- `cantidad`, con signo y en la unidad base;
- `existencias_anterior` y `existencias_posterior`.

El proveedor y la factura de origen se añadirán con las entradas de la issue 06. En esta issue solo hay movimientos `INICIAL`, `SALIDA` y `AJUSTE`.

**`POST /productos/{id}/movimientos`** registra una salida manual o un ajuste por conteo físico (PRD §7.2):

```json
{ "tipo": "SALIDA", "cantidad": "5", "motivo": "Consumo en obra" }
{ "tipo": "AJUSTE", "conteo_fisico": "18", "motivo": "Conteo mensual" }
```

- **`cantidad`** (salida): mayor que 0. Se resta de las existencias.
- **`conteo_fisico`** (ajuste): 0 o más. Se registra la diferencia con las existencias registradas (RN-03). Un conteo igual deja constancia con una diferencia de 0.
- **`motivo`:** de 3 a 500 caracteres, obligatorio (RF-13).
- **Respuesta `201`:** `ResultadoMovimientoSalida`, con `movimiento_id`, `producto_id`, `tipo`, `cantidad`, `existencias_anterior`, `existencias_posterior` y `estado_existencias`.
- **Errores:**
  - `409` "La salida supera las existencias registradas (N). No se aplicó ningún cambio." (RN-04, CP-15);
  - `409` si el producto está desactivado;
  - `404` si no existe;
  - `422` si los datos no son válidos. El discriminador `tipo` elige el esquema, así que el `422` de una salida solo habla de los campos de la salida.

**Concurrencia:**

- El servicio de inventario bloquea la fila del producto (`SELECT … FOR UPDATE`) antes de calcular. Dos salidas simultáneas se aplican una tras otra, y la segunda ve el saldo actualizado.
- `PATCH /productos/{id}` toma el mismo bloqueo. Un cambio de unidad base que coincide con un movimiento espera a que este termine, y entonces se rechaza con `409`.

### Costos de un producto — issue 07 (RF-40 a RF-44)

El control de costos no tiene módulo propio: vive en Productos y en Entradas de inventario.

**`GET /productos/{id}/variacion-costo?costo_nuevo=`** → `VariacionSalida`. Qué pasaría con el costo habitual si el producto entrara a ese costo. No escribe nada: es el mismo cálculo que luego registra la confirmación.

**`GET /productos/{id}/costos?tipo=&proveedor_id=&desde=&hasta=&pagina=&por_pagina=`** → historial de **variaciones** de costo, de la más reciente a la más antigua (RF-43).

- **Qué hay aquí:** solo compras **confirmadas** que **cambiaron el costo**. Una entrada cancelada y una línea excluida no escriben historial (RN-17), y una línea sin costo unitario no se puede confirmar, así que una entrada manual sin costo no mueve nada. Los costos promocionales se listan junto a los normales, distinguidos por `tipo`: el historial registra lo que se pagó de verdad (RN-14).
- **Qué no hay:** las compras al **mismo costo**. Siguen registradas en la entrada y en `historial_costo` —ahí consta lo que se pagó de verdad—, pero no son una variación y no se listan aquí (decisión de la dirección del proyecto, 2026-12-12). La condición es `costo_anterior IS NULL OR costo_anterior <> costo_nuevo`, así que la **primera** compra sí aparece: es la fila que explica de dónde salió el costo con el que se comparan todas las demás (RN-15), con `costo_anterior` nulo y `sentido` `SIN_REFERENCIA`.
- **Filtros:** `tipo` (`NORMAL` | `PROMOCIONAL`), `proveedor_id` y rango, combinables.
- **`desde` y `hasta` son instantes ISO-8601 con zona horaria**, no fechas, porque `historial_costo.fecha` es `timestamptz` y el día que ve la persona depende de su zona (AGENTS §9). La interfaz convierte el día elegido en el instante que lo abre y el que lo cierra. En `GET /facturas` esos mismos nombres sí son fechas, porque ahí filtran la fecha **impresa** en el documento, que es un `date`.
  - Un instante **sin zona** es un `422`: interpretarlo con la del servidor desplazaría la ventana sin que nadie se entere.
  - El rango es **semiabierto**: `desde <= fecha < hasta`. Un día completo son dos medianoches consecutivas; así no hay que escribir un `23:59:59.999` que dejaría fuera los últimos microsegundos.
  - `desde >= hasta` es un `422` en el campo `hasta`: "La fecha final debe ser posterior a la inicial.". La interfaz ya lo impide con `min`/`max`, y el backend lo vuelve a comprobar (AGENTS §6).
- **Respuesta:** `Pagina[CostoHistoricoSalida]` más `proveedores[]` (`{id, nombre_comercial, activo}`), los que aparecen en **todas** las variaciones del producto —no en una página ni bajo el filtro aplicado— y, por lo mismo, sin los que solo le vendieron al mismo costo: filtrar por ellos no devolvería ninguna fila. Son las únicas opciones que tiene sentido ofrecer: si dependieran del filtro, elegir un proveedor vaciaría la lista desde la que se eligió.
- **`CostoHistoricoSalida`:** `id`, `fecha`, `tipo`, `estado` (`VIGENTE` | `REVERTIDO`), `moneda`, `proveedor` (`null` en una entrada manual sin proveedor), `factura` (`{id, numero_original, fecha}`, `null` si la compra no tuvo documento), `entrada_id` y `variacion`.
- **`variacion`** es el mismo contrato que en la revisión de una entrada (`costo_anterior`, `costo_nuevo`, `diferencia`, `porcentaje`, `sentido`) y la calcula `services/costos.comparar` a partir de los dos costos guardados. **No se guarda calculada**: una sola aritmética, en un solo sitio (AGENTS §5). Con costo anterior nulo o cero, `porcentaje` es `null` → `N/D` en la interfaz (RN-13).
- **No hay un campo «actualizó el costo habitual»:** lo dice `tipo`. Un costo `NORMAL` lo actualizó; un `PROMOCIONAL` no lo sustituyó nunca (RN-14).
- **Errores:** `404` si el producto no existe (distingue «sin costos» de «no existe»); `422` si `tipo` no es un valor del enumerado, si un instante no trae zona horaria o si el rango está al revés.
- **Es solo consulta:** no escribe auditoría, ni costos, ni movimientos.

---

## Entradas y lectura de facturas con IA — issue 05 (RF-19 a RF-26)

Todas las rutas son privadas (cookie de sesión) y las que modifican datos exigen `X-CSRF-Token`.

**Nada de esta issue toca existencias ni costos.** La IA solo sugiere (RN-01): confirmar la entrada y registrar la mercancía son la issue 06.

**Lo reconocido queda elegido.** Al leer el documento, `POST /entradas/{id}/procesar` deja elegido el proveedor cuando la coincidencia es `EXACTA`, y asocia cada línea cuyo producto el catálogo reconoce sin ambigüedad (código de ese proveedor, código interno o nombre idéntico, y el producto activo). `PATCH /entradas/{id}` con `proveedor_id` asocia las líneas que ese proveedor identifica, que es cuando aparecen sus códigos. Son puntos de partida: se cambian y se quitan con el mismo `PATCH`, y quitarlos no los repone. Lo ambiguo y lo nuevo se quedan sin asignar. Decisión de la dirección del proyecto (2026-12-12).

### `GET /entradas?estado=&proveedor_id=&busqueda=&orden=&pagina=&por_pagina=`

`Pagina[EntradaResumen]`, de la más reciente a la más antigua. `busqueda` mira el número de factura y el nombre del archivo. Cada elemento trae `id`, `origen`, `estado`, `fecha`, `proveedor` (el **confirmado**, no el sugerido), `numero_factura`, `fecha_factura`, `total`, `nombre_archivo`, `total_lineas` y `extraccion_error`.

### `GET /entradas/conteos`

`[{ "estado": "...", "total": N }]`, un elemento por estado con al menos una entrada. Lo consumirá el dashboard (RF-07, issue 08).

### `POST /entradas` — cargar una factura (`multipart/form-data`)

Campo `archivo`. Guarda el documento y abre el borrador; **no llama a la IA** (RNF-13: se procesa solo por acción explícita).

- **Archivo repetido (RF-25):** si el mismo contenido ya está en otra entrada no cancelada, `409` con `errores[0].campo = "archivo"` y no se crea nada. Con `?permitir_repetido=true` se carga de todos modos. Vale igual para `POST /entradas/{id}/archivo`.

- **`201`** `EntradaDetalleSalida` con el borrador en `BORRADOR`.
- **Validación del archivo (RNF-04, CP-18):** tipo declarado, extensión, tamaño (`ARCHIVO_MAXIMO_MB`, 20 por defecto) y **contenido real** (firma del archivo: `%PDF-`, `\xff\xd8\xff`, `\x89PNG`). Un `.pdf` que no es un PDF se rechaza.
- **Errores:** `422` tipo, tamaño o contenido no admitidos; `401` sin sesión.
- El archivo se escribe primero como `.parcial` y se renombra al validarlo; si algo falla, se borra. Nunca queda un borrador apuntando a un archivo inexistente.

### `GET /entradas/{id}` — detalle y revisión

`EntradaDetalleSalida`: la entrada, la factura leída, el archivo, **las coincidencias con el catálogo**, los avisos y la conciliación.

La vista de revisión se **calcula en cada consulta** contra el catálogo del momento; no se guarda. Registrar el producto que faltaba y recargar la pantalla basta para que aparezca como reconocido: no hace falta pagar otra lectura.

- `proveedor_sugerido`: `tipo` (`EXACTA` | `AMBIGUA` | `NUEVO`), `motivo`, `proveedor` (solo con `EXACTA`), `candidatos`, y `nombre_leido` / `ruc_leido` tal como vienen en la factura.
- `lineas[]`: los valores leídos más `coincidencia` (misma forma, con `producto`, `candidatos` y `factor_conversion_conocido`) y `observaciones` (lo que no se pudo leer de esa línea, RF-24).
- `avisos[]`: `DUPLICADO_REGISTRADO`, `DUPLICADO_BORRADOR`, `ARCHIVO_REPETIDO`, `DATOS_INCOMPLETOS`, `TOTALES_NO_CUADRAN` y `LECTURA` (lo que la IA anotó). Los de duplicado traen `entrada_id` y `factura_id` para enlazar.
- `suma_lineas`: suma de los importes de las líneas incluidas, o `null` si alguno no se pudo leer. Es la base del subtotal calculado.
- `factura.subtotal`, `impuesto` y `total`: **calculados** de las líneas incluidas (subtotal = suma de importes; impuesto = 7 % de subtotal menos `descuento`, que es el global; total = base + impuesto). Sin cambios frente al documento se conserva su impuesto impreso; si cobraba menos del 7 %, se mantiene la proporción. `TOTALES_NO_CUADRAN` compara todas las líneas con lo que imprime la factura.

### `POST /entradas/{id}/archivo` — sustituir el documento (`multipart/form-data`)

Misma validación. Reemplaza el archivo del borrador (foto borrosa, documento equivocado) y borra el anterior. `409` si la entrada ya está confirmada.

### `GET /entradas/{id}/archivo?descargar=`

Devuelve el documento original con `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`. Sin `descargar`, `inline` (para verlo en la pantalla de revisión); con él, `attachment`. **Solo con sesión válida** (RNF-04, CP-18).

### `POST /entradas/{id}/procesar?forzar=` — leer la factura con IA (RF-19 a RF-26)

Única acción que llama a la IA, y solo cuando la persona la pide (RNF-13).

1. Bloquea la fila (`SELECT … FOR UPDATE`), comprueba el estado y marca `PROCESANDO`; `409` si ya se está procesando, o si ya se leyó y no se pasa `forzar=true`.
2. Llama al MCP **fuera de la transacción**: la base de datos no queda bloqueada mientras se espera a OpenAI.
3. Valida la respuesta con Pydantic (capa anticorrupción) y escribe la factura y las líneas; deja `PENDIENTE_REVISION`.

Antes de guardar, el código evalúa la coherencia monetaria. Si detecta problemas,
puede solicitar una segunda lectura solo de las filas afectadas; adopta una propuesta
si conserva código/orden y supera la validación con importe conocido. El rastro
conserva original y segunda lectura. No es un endpoint adicional. Este comportamiento
requiere validación de dirección frente a la prohibición de reprocesos automáticos
de RNF-13 / AGENTS §5; no se declara aprobado por estar implementado.

- **`200`** `EntradaDetalleSalida` ya con la revisión calculada.
- **Errores (RF-26), con el estado y el contador de intentos guardados:**

| Situación | HTTP | Mensaje |
|---|---|---|
| Falta la clave o el modelo, o OpenAI las rechaza | `503` | "El servicio de lectura rechazó las credenciales configuradas." |
| OpenAI no disponible | `503` | "El servicio de lectura no está disponible…" |
| Tiempo agotado | `504` | "El servicio de lectura no respondió a tiempo…" |
| Respuesta que no cumple el contrato | `502` | "La respuesta del servicio de lectura no se pudo interpretar." |
| Documento que el servicio no admite | `422` | — |
| Sin archivo cargado | `409` | — |

Un fallo **no destruye** lo leído antes: queda anotado en `extraccion_error` y la entrada vuelve a su estado anterior.

## Revisión, confirmación y facturas — issue 06 (RF-27 a RF-39)

Todas privadas; las que escriben exigen `X-CSRF-Token`. **`POST /entradas/{id}/confirmar` es la única ruta de toda la API que mueve existencias**, y lo hace en una sola transacción.

### Corrección del borrador (RF-28 a RF-31)

Mientras la entrada está en `BORRADOR` o `PENDIENTE_REVISION`. Todas devuelven el `EntradaDetalleSalida` completo y recalculado, de modo que la pantalla nunca deduce por su cuenta en qué quedó la corrección.

| Ruta | Qué hace |
|---|---|
| `POST /entradas/manual` | Abre una entrada escrita a mano, sin documento ni IA (RF-31). Admite `proveedor_id`, `motivo`, `numero` y `fecha`. Con número, la entrada lleva factura: exige proveedor (RN-06) y la fecha es opcional. Sin número no se crea ningún documento fiscal y se exige el motivo (RN-10); enviar `fecha` sin número responde `422` y borrar el número quita la factura del borrador. |
| `PATCH /entradas/{id}` | Corrige los datos generales: `numero`, `fecha`, `descuento`, `motivo`, `proveedor_id`, `proveedor_nuevo`. |
| `POST /entradas/{id}/lineas` | Añade una línea a mano (RF-31). |
| `PATCH /entradas/{id}/lineas/{linea_id}` | Corrige una línea: `producto_id`, `producto_nuevo`, `codigo`, `descripcion`, `cantidad`, `unidad`, `factor_conversion`, `costo_unitario`, `descuento`, `tipo_costo`, `incluido`. |
| `GET /entradas/{id}/lineas/{linea_id}/codigo-previsto` | Código interno que recibiría el producto que se está proponiendo (`categoria_id`, `codigo_proveedor` opcionales). Solo consulta, no reserva nada. |
| `DELETE /entradas/{id}/lineas/{linea_id}` | Borra una línea **escrita a mano**. Una línea leída del documento no se borra: se excluye con `incluido: false` y sigue visible (RF-30, `409`). |

**Campos parciales, no un formulario completo.** Un campo ausente no se toca; un campo con `null` se borra. Así un dato ilegible sigue siendo ilegible y no pasa a ser cero (PRD §8.1).

Los `PATCH` de entrada y línea admiten también `revision_monetaria`: motivo de
10 a 500 caracteres para dejar constancia de revisión humana de las cifras.
La revisión se vincula a actor y huella de valores; si estos cambian, deja de resolver
las inconsistencias. No suprime el control de coherencia aritmética de la línea.
`EntradaDetalleSalida.inconsistencias_monetarias` y
`lineas[].inconsistencias_monetarias` enumeran los problemas;
`lineas[].evidencia_monetaria` muestra referencias de la transcripción. Los problemas
pendientes forman parte de los requisitos que bloquean la confirmación.

El contrato interno de extracción admite `orden_documento` y el objeto `monetario`
con precio neto unitario, porcentaje/descuento por unidad, impuesto, importes,
indicación de descuento incluido y evidencia impresa. La cabecera distingue
`GENERAL_ADICIONAL`, `RESUMEN_LINEAS` e `INCLUIDO`. El modelo transcribe datos
explícitos; los cálculos y la validación corresponden al backend con `Decimal`.

`producto_id` y `producto_nuevo` son excluyentes, igual que `proveedor_id` y `proveedor_nuevo`: fijar uno pone el otro a `null`, y la base de datos lo exige con un `CHECK` (ver `data-model.md`). Un producto o un proveedor propuestos **no existen todavía**: se crean dentro de la transacción de confirmación, nunca antes (RF-29).

### Qué añade `GET /entradas/{id}` en esta issue

- `lineas[].codigo_previsto`: código interno que recibiría el producto nuevo de la línea si se confirmara ahora, contando las altas de las líneas anteriores; `null` sin propuesta, en líneas excluidas o en entradas que ya no se editan. No queda reservado.
- `lineas[].leida`: `true` si vino del documento. La interfaz las excluye en vez de borrarlas.
- `lineas[].producto`, `producto_nuevo`, `cantidad_base`, `costo_neto`, `variacion`, `existencias_anterior`, `existencias_resultantes`: **la previsualización de lo que entraría si se confirmara ahora** (RF-32). La calcula el mismo servicio de costos que usará la confirmación, así que lo que se ve es lo que se registrará (RN-12).
- `variacion`: `costo_anterior`, `costo_nuevo`, `diferencia`, `porcentaje` y `sentido` (`SUBE` | `BAJA` | `IGUAL` | `SIN_REFERENCIA`). Con costo anterior nulo o cero, `porcentaje` es **`null`** y la interfaz escribe `N/D`: nunca un 0 % inventado (RN-13).
- `lineas[].factor_efectivo` y `lineas[].tipo_costo_efectivo`: **con qué se registraría la línea aunque nadie lo haya escrito.** `factor_conversion` y `tipo_costo` siguen siendo lo que la persona eligió —`null` si no eligió nada—; los campos `_efectivo` son el valor por omisión que aplicaría la confirmación:
  - **factor:** el escrito, o `1` cuando la factura vende por unidad (`und`, `unidad`, `pza`…, haya o no producto; decisión de la dirección, 2026-12-12) o cuando su unidad es la unidad base del producto. RN-05 solo exige confirmar el factor «si la factura usa otra presentación»; con la misma unidad no hay presentación que convertir. Para otras unidades, sin producto asociado no hay unidad base con la que comparar y vale `null`.
  - **clasificación:** la elegida, o `PROMOCIONAL` cuando la línea **tiene descuento** o el documento marcó la promoción, y `NORMAL` cuando no hay ni lo uno ni lo otro. **Un descuento es una oferta** (decisión de la dirección del proyecto, 2026-12-13): por eso se da. Es una propuesta y se cambia línea por línea antes de confirmar (RN-16); lo que decide es que una promoción no sustituye el costo habitual (RN-14). Solo queda `null`, y con él su requisito, si el descuento leído es negativo: ahí no hay nada que proponer.
  - Un `null` en estos campos siempre viene acompañado de su requisito. Al confirmar, el valor efectivo **se escribe en la línea**: en la factura registrada y en el historial no queda una regla por volver a aplicar, queda el dato.
- `requisitos[]`: `{ mensaje, linea_id }`, todo lo que falta para poder confirmar, y `puede_confirmarse`. La pantalla bloquea el botón con ese valor y **el servidor lo vuelve a comprobar** al recibir la petición: la validación de la interfaz y la del backend son literalmente la misma función (AGENTS §6).

### `POST /entradas/{id}/confirmar` — registrar la entrada (RF-33)

Una transacción, en este orden: bloquea la fila (`SELECT … FOR UPDATE`), comprueba el estado, crea el proveedor y los productos propuestos, registra la factura, y por cada línea incluida escribe el movimiento de inventario, actualiza `producto.existencias`, registra el costo y anota la auditoría.

- **`200`** `ConfirmacionSalida`: `entrada` (ya confirmada), `lineas[]` con lo aplicado (`cantidad_base`, `existencias_anterior`, `existencias_resultantes`, `costo_neto`, `variacion`), `productos_creados`, `proveedor_creado_id`, `factura_id` y `ya_estaba_confirmada`.
- **Idempotente (RN-07, CP-06):** repetir la petición sobre una entrada ya confirmada responde `200` con `ya_estaba_confirmada: true` y `lineas: []`. No vuelve a sumar nada.
- **Errores:** `404` no existe; `409` duplicado de factura (RN-06), estado no confirmable, producto desactivado, código interno o de proveedor en uso; `422` requisitos pendientes (faltan datos). La distinción importa: `409` es un choque con lo ya registrado, `422` es un dato que falta.
- **Todo o nada:** si cualquier paso falla, la transacción se deshace entera y no queda ni media entrada (CP-07).

### `POST /entradas/{id}/cancelar` — descartar sin registrar (RF-34)

Admite `motivo`. Deja la entrada y su factura en `CANCELADA`, **sin tocar existencias ni costos**, y libera el número de factura para que pueda registrarse de verdad más tarde (el índice de unicidad solo cuenta las registradas). `409` si ya estaba confirmada.

### `POST /entradas/{id}/anotaciones/descartar` — quitar una anotación de la lectura

Recibe `mensaje` (el texto del aviso `LECTURA`) y devuelve la entrada sin él. La anotación sigue en el rastro de la extracción; no cambia datos ni inventario, así que vale en cualquier estado y repetirlo no falla. `404` si la entrada no existe.

## Facturas — issue 06 (RF-36 a RF-39)

Privadas. Solo lectura: una factura nace al confirmar una entrada, no por esta API.

### `GET /facturas?busqueda=&proveedor_id=&producto_id=&desde=&hasta=&estado=&orden=&pagina=&por_pagina=`

Sin `estado` se listan los tres estados visibles (`CONFIRMADA`, `REVERTIDA`, `CANCELADA`): una cancelación se ve en el módulo donde se la busca (decisión de la dirección del proyecto, 2026-12-13). `estado=CANCELADA` las aísla y `estado=CONFIRMADA` las deja fuera. Un borrador no es todavía una factura y no aparece aquí.

`Pagina[FacturaResumen]` con los filtros de RF-39 combinables. `busqueda` mira el número y el nombre del proveedor; `producto_id` encuentra las facturas que contienen ese producto, y cada factura aparece una sola vez aunque coincidan varias de sus líneas. `orden`: `fecha`, `numero` o `total`, con «-» delante para descendente.

### `GET /facturas/{id}`

`FacturaDetalleSalida`: la factura, su proveedor, el archivo si lo hay, la entrada de la que salió y las líneas con lo que decía el documento **y** lo que entró de verdad al inventario (cantidad en unidades base, costo neto y clasificación).

### `GET /facturas/{id}/archivo?descargar=`

El documento original, con las mismas cabeceras y la misma privacidad que el de la entrada (RNF-04, CP-18). `404` si la factura se registró a mano, sin documento.

---

## Dashboard, alertas y reportes — issue 08 (RF-03 a RF-08, RF-45 a RF-47)

Privadas y **solo lectura**: ninguna de estas rutas escribe nada, ni auditoría. No hay tabla
de alertas ni tareas programadas: el estado de reorden y las alertas se calculan en la
consulta (PRD §9) con la única función que los decide, `services/reorden` (RN-25). Por eso
una cifra del dashboard, una fila del reporte de inventario y el contador de la campana no
pueden discrepar: salen de la misma expresión SQL.

### `GET /dashboard` — todo el tablero en una respuesta (RF-03 a RF-07)

Una sola llamada para que los indicadores, los gráficos y las listas correspondan al mismo
instante de la base de datos. `DashboardSalida`:

- **`indicadores`** (RF-03): `productos_activos`, `productos_disponibles`,
  `productos_por_reabastecer`, `productos_agotados`, `productos_inactivos`,
  `proveedores_activos` y `facturas_registradas`. Cada producto activo cuenta en **un solo**
  estado, así que disponibles + por reabastecer + agotados = activos. `facturas_registradas`
  cuenta solo las `CONFIRMADA`: un borrador todavía no registró nada, y una cancelada o
  revertida no dejó inventario.
- **`distribucion`** (RF-05): `[{estado, cantidad}]` de los tres estados activos, contados
  en la misma consulta que los indicadores.
- **`por_reabastecer`** (RF-06 y RF-07): hasta 8 productos con existencias por debajo de su
  punto de reorden, con la misma forma que una alerta de la campana (`AlertaSalida`) y el
  mismo orden de urgencia. Alimenta a la vez el gráfico comparativo de existencias frente al
  punto de reorden y el listado de productos que requieren reabastecimiento: son los mismos
  productos, y mostrarlos dos veces solo daría ocasión de que un día no coincidan.
- **`agotados`** (RF-07): hasta 8 productos en cero, en la misma forma. Van **aparte** porque
  su barra siempre mediría lo mismo y, cuando son muchos, desplazaban del gráfico a los
  productos que sí tienen algo que mostrar (decisión de la dirección del proyecto,
  2026-12-13).
- **`total_alertas`, `criticas`, `advertencias`**: los contadores completos, que **no**
  dependen del recorte de las dos listas.
- **`inversion_por_proveedor`** (RF-04): hasta 6 `{proveedor_id, nombre_comercial, total}`,
  de mayor a menor. `total` es la suma de las facturas **confirmadas** de ese proveedor, con
  dos decimales como texto; son las mismas facturas que cuenta `facturas_registradas`, de
  modo que un total de aquí no puede discrepar del módulo de Facturas. Un proveedor sin
  facturas confirmadas no aparece.
- **`facturas_recientes`**: las 5 últimas `FacturaResumen` registradas, de la más reciente a
  la más antigua.
- **`variaciones_recientes`**: las 5 últimas `CostoHistoricoSalida`, cada una con su
  `producto` (el mismo `ProductoCandidato` de la revisión de entradas) para poder nombrarla y
  enlazarla.

`401` sin sesión. Sin registros devuelve ceros y listas vacías; nunca datos de muestra.

### `GET /alertas?limite=` — alertas vigentes y su contador (RF-08)

`AlertasSalida`: `total`, `criticas`, `advertencias` y `alertas[]`.

- **Qué es una alerta:** un producto **activo** cuyo estado es `AGOTADO` (nivel `CRITICA`) o
  `REABASTECER` (nivel `ADVERTENCIA`), según RN-21 y la tabla del PRD §6.3. Los desactivados
  quedan fuera (RN-26, CP-16).
- **Nunca hay duplicados** (RN-23): la identidad de una alerta es su producto, porque no es
  un registro guardado sino el estado del producto en el momento de la consulta. Por lo mismo
  **se resuelve sola** en cuanto un movimiento sube las existencias por encima del punto de
  reorden (RN-24): deja de cumplir la condición y desaparece.
- **Orden:** primero las críticas, y dentro de cada nivel el mayor déficit relativo
  (`(punto_reorden - existencias) / punto_reorden`), luego nombre e id. Lo más urgente arriba,
  y el orden no depende de unidades distintas entre productos.
- **`AlertaSalida`:** `producto_id`, `codigo_interno`, `nombre`, `unidad_base`,
  `existencias`, `punto_reorden`, `faltante` (cuánto falta para el punto de reorden, en la
  unidad base), `estado` y `nivel`. No lleva `id` propio ni texto redactado: el mensaje lo
  escribe la interfaz.
- **`limite`** (1 a 100, por omisión 20) recorta solo la lista; `total` sigue siendo el
  número real de alertas vigentes. Fuera de rango, `422`.
- **No hay `POST` ni `DELETE`:** una alerta no se crea, no se marca como leída y no se
  descarta. Se resuelve reponiendo existencias o cambiando el punto de reorden.

### Aviso de cambio de estado en las operaciones (RF-08, RN-22)

Para que la interfaz pueda avisar de que una operación cruzó el punto de reorden sin volver
a aplicar la regla, las respuestas que mueven existencias dicen de dónde venía el producto:

- `ResultadoMovimientoSalida` (`POST /productos/{id}/movimientos`) añade **`estado_anterior`**
  junto al `estado_existencias` que ya devolvía.
- `LineaAplicadaSalida` (`POST /entradas/{id}/confirmar`) añade **`estado_anterior`** y
  **`estado_posterior`** por línea.

Los dos los calcula `services/reorden` dentro de la misma transacción de la operación, antes
y después de actualizar existencias.

### Reportes (RF-45 a RF-47)

Son **cuatro**, según la decisión de la dirección del proyecto del 2026-12-14, y cada uno tiene su propia ruta en lugar de un
`/reportes/{tipo}` con un parámetro: así cada reporte declara sus filtros con su tipo y
FastAPI los valida y los documenta (decisión técnica de la issue 08). **No hay servicio de
reportes**: cada ruta llama al servicio del módulo correspondiente y presenta sus filas con
las mismas traducciones (`api/presentacion`), de modo que un reporte no puede decir de un
registro algo distinto de su módulo (AGENTS §5). No hay reporte por proveedor ni por
categoría: el proveedor y la categoría son **filtros**.

**`GET /reportes/inventario?categoria_id=&proveedor_id=&estado_existencias=&activo=&busqueda=&orden=&pagina=&por_pagina=`**
→ `Pagina[ProductoResumen]`, la consulta de `GET /productos`. `estado_existencias` admite
también `INACTIVO`, que es el estado de un producto desactivado. `orden`: `codigo`, `nombre`,
`estado`, `existencias`, `punto_reorden`, con «-» para descendente.

**`GET /reportes/entradas?proveedor_id=&producto_id=&estado=&origen=&desde=&hasta=&orden=&pagina=&por_pagina=`**
→ `Pagina[EntradaResumen]`, la consulta compartida de Entradas: incluye todas las entradas, manuales y por factura, sin excluir estados por defecto. `origen`: `MANUAL` o `IA`; `estado`: los estados de entrada. El producto se filtra con `EXISTS`, evitando duplicados. `desde` y `hasta` son instantes con zona horaria sobre la fecha de registro, con rango semiabierto (`desde <= fecha < hasta`). El frontend convierte los días locales a ese rango. Rango invertido o fechas sin zona: `422`. `orden`: `fecha` o `-fecha`.

**`GET /reportes/facturas?proveedor_id=&producto_id=&desde=&hasta=&estado=&busqueda=&orden=&pagina=&por_pagina=`**
→ `Pagina[FacturaResumen]`, la consulta de `GET /facturas` con los filtros de RF-46. `desde`
y `hasta` son **fechas** (la impresa en el documento) e inclusivas; `desde > hasta` es un
`422` en `hasta`. El reporte incluye solo facturas confirmadas o revertidas; borradores y canceladas quedan fuera incluso si se solicita ese estado. Las capturas manuales con número siguen siendo facturas aunque no tengan adjunto; las entradas sin factura quedan fuera.

**`GET /reportes/variaciones-costo?producto_id=&proveedor_id=&tipo=&desde=&hasta=&pagina=&por_pagina=`**
→ `HistorialCostosSalida`, el mismo contrato que `GET /productos/{id}/costos` pero sin acotar
a un producto: aumentos, disminuciones y promociones (RF-47). Cada fila trae su `producto`.
`desde` y `hasta` son **instantes con zona horaria** y el rango es semiabierto, con las
mismas reglas y los mismos `422` que el historial de la ficha. `proveedores[]` son los que
aparecen en todas las variaciones, no solo en la página o bajo el filtro.

### Exportación de los reportes (RF-48)

**`GET /reportes/inventario/exportar`**, **`GET /reportes/entradas/exportar`**, **`GET /reportes/facturas/exportar`** y
**`GET /reportes/variaciones-costo/exportar`** aceptan **los mismos filtros** que su reporte,
más `formato` (`pdf` —por defecto— o `xlsx`) y `zona_horaria` (un nombre IANA; por defecto
`America/Panama`). Un formato distinto o una zona que no existe son `422`.

Cada ruta es la **misma función** que su reporte: comparten filtros, validaciones y
consulta, y por eso un PDF nunca puede decir algo distinto de lo que se ve en pantalla. La
única diferencia es que la exportación consulta **sin paginación**: `pagina` y `por_pagina`
se ignoran y se exportan todas las filas que cumplen los filtros, no la página visible.

Responden con el archivo (`application/pdf` o la hoja de cálculo de OOXML),
`Content-Disposition: attachment` con el nombre `SIRA-<reporte>-<AAAAMMDD-HHMMSS>.<ext>`,
`Cache-Control: no-store` y `X-Content-Type-Options: nosniff`. `401` sin sesión.

El documento lo arma `services/exportaciones`: encabezado de SIRA, fecha de generación con
su zona, los filtros aplicados escritos en palabras, la tabla con el encabezado repetido por
página (PDF) o congelado y con autofiltro (Excel), y los formatos numéricos de cada columna.
Un valor ausente es `N/D`, nunca un cero (RN-13), y todo texto del catálogo se escribe como
texto, nunca como fórmula. Un reporte sin filas devuelve igualmente un documento válido.

## Auditoría — issue 09 (RF-49 a RF-51)

- `GET /auditoria`: listado paginado, con filtros combinables `desde`, `hasta`,
  `entidad`, `entidad_id`, `accion` y `busqueda`. Las fechas requieren zona horaria y
  el rango es semiabierto (`desde <= fecha < hasta`). Orden `fecha` o `-fecha`;
  por omisión, más reciente primero, con desempate por id.
- `GET /auditoria/{evento_id}`: detalle con actor, fecha, acción, entidad y valores
  anteriores y posteriores. Un evento inexistente responde `404`.
- Ambas rutas requieren sesión (`401` sin sesión). Filtros desconocidos o rango
  invertido responden `422`. No hay rutas para crear, editar ni eliminar eventos.
- `cambios[].cambio` identifica un campo presente en los valores anteriores cuyo
  valor posterior difiere. Los datos de un alta y los metadatos que solo aparecen
  después (motivo, cantidad, tipo) se conservan visibles sin marcarlos como
  modificaciones. Pasar de un valor anterior `null` a un valor sí es un cambio.
  `campos_cambiados` cuenta esas mismas marcas en el listado y en el detalle.
- Los eventos se escriben desde los servicios de negocio en su transacción.
  PostgreSQL rechaza `UPDATE` y `DELETE` mediante el disparador de la migración
  `3e0d7a16c4b2`.
