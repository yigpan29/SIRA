# Arquitectura — SIRA

Estado: implementado hasta la **issue 01** (configuración inicial y base de datos). Este documento describe lo que existe; se actualiza en cada issue.

## Servicios (Docker Compose)

```mermaid
flowchart LR
 U[Navegador] -->|HTTP 127.0.0.1:8080| FE[frontend<br/>nginx + SPA React]
 FE -->|/api/* proxy, red interna| BE[backend<br/>FastAPI :8000]
 BE -->|SQLAlchemy / psycopg| DB[(db<br/>PostgreSQL 17)]
 BE -->|lectura/escritura| VOL[(volumen archivos)]
 DB --- PG[(volumen pgdata)]
 BE -.->|HTTP streamable /mcp<br/>desde la issue 05| MCP[mcp<br/>servidor MCP :8001]
 MCP -.->|desde la issue 05| AI[OpenAI API]
```

| Servicio | Imagen / base | Responsabilidad | Red |
|---|---|---|---|
| `frontend` | `node:22-alpine` (compilación) → `nginx:1.29-alpine` | Sirve la SPA y reenvía `/api/` a `backend:8000` | Publica `127.0.0.1:8080` |
| `backend` | `python:3.12-slim` | API REST, reglas de negocio, migraciones al arrancar | Publica `127.0.0.1:8000` |
| `db` | `postgres:17-alpine` | Persistencia, transacciones y restricciones | Publica `127.0.0.1:5433` (psql y pruebas) |
| `mcp` | `python:3.12-slim` | Herramienta `procesar_factura` (issue 05) | Sin puertos publicados |

### Decisiones aprobadas por la dirección del proyecto (2026-12-07)

- **Transporte MCP** (AGENTS §13.2): servicio propio de Docker Compose con transporte HTTP streamable en `http://mcp:8001/mcp`. El backend es el único cliente. El servidor acepta solo las cabeceras `Host` `mcp:8001`, `localhost:8001` y `127.0.0.1:8001` (protección contra DNS rebinding del SDK).
- **Precisión decimal** (AGENTS §13.5): ver [data-model.md](data-model.md#tipos-y-precisión).

### Decisiones técnicas de la issue 01

- **Frontend en contenedor:** compilación estática servida por nginx en lugar del servidor de desarrollo de Vite, para que el contenedor se parezca al despliegue real. nginx resuelve `backend` con el DNS interno de Docker (`resolver 127.0.0.11`), así que tolera que el backend se recree con otra IP, y corta en 5 s si el backend no responde (502 en lugar de esperar 60 s).
- **Migraciones al arrancar:** el contenedor del backend ejecuta `alembic upgrade head` antes de `uvicorn`. Si la migración falla, la API no arranca.
- **Usuarios sin privilegios:** backend y MCP se ejecutan con el usuario `sira` (uid 1000), y el directorio de archivos le pertenece.
- **Puertos solo en 127.0.0.1:** ningún servicio se expone fuera del equipo local.
- **MCP sin acceso a datos:** el contenedor `mcp` no recibe credenciales de PostgreSQL ni monta el volumen de archivos. Además, está en una red distinta a la de PostgreSQL (PRD §8).
- **Redes aisladas:** `datos` (db y backend), `ia` (backend y mcp), `web` (frontend y backend). Verificado: desde `mcp` y `frontend`, el nombre `db` no es alcanzable.
- **Conexión a PostgreSQL:** el backend recibe `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER` y `POSTGRES_PASSWORD` y arma la URL con `sqlalchemy.URL.create`, de modo que la contraseña admite cualquier carácter. `DATABASE_URL`, si existe, tiene prioridad (la usan las pruebas). El tiempo máximo de conexión es de 3 s, para que `/salud` no quede colgado.

## Backend

```text
backend/
├── alembic.ini                 # sin URL; se toma de DATABASE_URL
├── app/
│   ├── main.py                 # app FastAPI, OpenAPI en /api/docs
│   ├── core/config.py          # configuración por variables de entorno (pydantic-settings)
│   ├── db/base.py              # Base declarativa, convención de nombres, tipos decimales, columna_enum
│   ├── db/session.py           # motor diferido (lru_cache) y sesión por petición
│   ├── models/                 # una entidad por archivo (PRD §9); enums.py en Python puro
│   ├── schemas/                # contratos Pydantic
│   ├── services/               # reglas de negocio: salud, autenticación, inventario, reorden, auditoría…
│   ├── api/v1/                 # routers bajo /api/v1: solo traducen HTTP ↔ servicio
│   ├── repositories/           # cuentas, sesiones e intentos (03); productos, proveedores y catálogos (04)
│   └── migrations/             # Alembic
└── tests/                      # pytest contra PostgreSQL real
```

- **Dependencias de ejecución:** FastAPI, Uvicorn, Pydantic, pydantic-settings, SQLAlchemy 2.1, psycopg 3, Alembic y `argon2-cffi` (hash Argon2id, RNF-02; aprobada en la issue 03).
- **Convención de nombres de restricciones:** `pk_<tabla>`, `fk_<tabla>_<columna>_<tabla_ref>`, `uq_<tabla>_<columnas>`, `ck_<tabla>_<nombre>`, `ix_<tabla>_<columna>`. Así las migraciones son deterministas y los errores de integridad se pueden identificar por nombre.
- **Configuración:** solo por variables de entorno (`POSTGRES_*` o `DATABASE_URL`, `ARCHIVOS_DIR`), sin leer archivos `.env` desde el backend. Se inyecta en los routers con `Depends(obtener_configuracion)`, y las pruebas la sustituyen con `app.dependency_overrides`.

### Capas y regla de dependencias

Revisado con la skill `architecture-patterns` (2026-12-07). Se aplica una **arquitectura en capas pragmática**: la regla de dependencias de Clean Architecture sobre la estructura que fija AGENTS §3, sin capa de dominio separada del ORM.

```text
api/v1 (HTTP) ──> services (reglas de negocio) ──> repositories (consultas) ──> models (ORM) ──> db
     │                  │                                                         ▲
     └──> schemas <─────┘   core (configuración) <── todas                  models/enums.py (Python puro,
                                                                            compartido por todas las capas)
```

| Capa | Responsabilidad | No puede importar |
|---|---|---|
| `api/v1` | Validar la entrada, llamar al servicio y traducir el resultado a HTTP | — |
| `services` | Reglas de negocio; recibe la `Session` y la configuración como parámetros | `fastapi`, `starlette`, `app.api` |
| `repositories` | Consultas reutilizables | `fastapi`, `app.api`, `app.services`, `app.schemas` |
| `schemas` | Contratos Pydantic de la API | `sqlalchemy`, `app.db`, `app.models` (salvo `models.enums`), `app.services`, `app.api` |
| `models` | Tablas y restricciones; sin reglas de negocio | `fastapi`, `pydantic`, `app.api`, `app.services`, `app.repositories`, `app.schemas` |
| `db`, `core` | Infraestructura y configuración | Capas superiores |

`tests/test_arquitectura.py` comprueba estas reglas analizando el código con `ast`. Una importación prohibida hace fallar la suite.

**Patrones de la skill que no se adoptan, y por qué:**

- *Entidades de dominio puras separadas de los modelos ORM, con mapeadores y repositorios abstractos.* Duplicaría las 13 entidades sin beneficio. AGENTS §5 y §10 exigen que las reglas críticas se apoyen en PostgreSQL (restricciones `CHECK`, `SELECT ... FOR UPDATE`, idempotencia) y que se prueben contra PostgreSQL real, cosa que un repositorio en memoria no reproduce.
- *Eventos de dominio y outbox.* El PRD §9 prohíbe tareas programadas, y la auditoría se escribe en la misma transacción (AGENTS §5).
- *Contenedor de inyección de dependencias.* `Depends` de FastAPI cubre el cableado.

### Autenticación (issue 03)

Diseñada con la skill `architecture-patterns`, sobre las mismas capas. Las decisiones de la dirección (2026-12-07) son:

- sesión con estado en el servidor (cookie y PostgreSQL);
- intentos registrados en PostgreSQL;
- expiración a los 30 minutos de inactividad o a las 8 horas de iniciar la sesión;
- `argon2-cffi` como dependencia.

```text
POST/GET/DELETE /api/v1/sesion        router privado (Depends(requerir_sesion))
            │                                   │
   api/v1/sesion.py ──────────────> api/dependencias.py: cookie → validar_sesion → CSRF
            │                                   │
            └──> services/autenticacion.py <────┘   reglas puras: normalizar_identificador,
                     │        │                     segundos_de_bloqueo, sesion_vigente
                     │        └──> core/seguridad.py (Argon2id, tokens, SHA-256; sin BD ni HTTP)
                     └──> repositories/{cuentas,sesiones,intentos}.py ──> models/{sesion,intento_inicio_sesion}.py
services/cuenta_administrativa.py <── app/sembrar_cuenta.py (al arrancar el contenedor)
```

- **Las reglas de tiempo son funciones puras** (bloqueo, vigencia de la sesión), con pruebas unitarias sin base de datos. La orquestación (bloqueo consultivo por clave con `pg_advisory_xact_lock`, registro del intento, creación y revocación) se prueba contra PostgreSQL.
- **El reloj es una dependencia** (`obtener_ahora`), y las pruebas lo sustituyen para simular la expiración sin esperar.
- **Inicio de sesión en tres fases** (tras la revisión de seguridad):
  1. Transacción corta con bloqueo consultivo: comprobar el límite y apuntar el intento como fallido.
  2. Argon2id sin conexión ni bloqueo retenidos.
  3. Transacción que marca el acierto, revoca la sesión anterior del navegador y crea la nueva.
  - Un semáforo limita Argon2id a 4 cálculos simultáneos y espera como máximo 1 s. Sin turno, el servicio lanza `ServicioOcupado` (`503`) en lugar de acumular hilos bloqueados que dejarían sin atender al resto de la API.
- **Protección por defecto:**
  - `api/v1/router.py` tiene un router privado con `dependencies=[Depends(requerir_sesion)]`, y todo router nuevo se incluye allí.
  - Los únicos endpoints públicos son `GET /salud`, `POST /sesion` y la documentación OpenAPI.
  - `test_todas_las_rutas_salvo_las_publicas_exigen_sesion` recorre el esquema OpenAPI y falla si un endpoint nuevo queda abierto.
- **Errores en español:** `api/errores.py` traduce los `422` de validación, los `404`/`405` de Starlette y los `500` no controlados a `{"detail": …}`, sin trazas.
- **Lo que no se adopta:**
  - Un puerto abstracto para el almacén de sesiones, porque solo existe PostgreSQL y las pruebas usan la base real.
  - Un middleware de autenticación global, porque la dependencia por router es explícita y deja públicos solo los endpoints declarados.
  - JWT, porque no permitiría invalidar la sesión al cerrarla (RF-01).

**Pautas para las próximas issues:**

- **Funciones puras para el cálculo (issues 04, 07 y 08).** El estado de reorden, la variación de costo (N/D si el anterior es nulo o cero) y la conversión de unidades se escriben como funciones puras en `services/`, con pruebas unitarias sin base de datos. La orquestación transaccional (bloqueos, movimientos, auditoría) se prueba contra PostgreSQL.
- **Puerto y adaptador en la frontera con la IA (issue 05).** `services` define una interfaz (`typing.Protocol`), por ejemplo `ExtractorFacturas.extraer(archivo) -> ExtraccionFactura`. Hay un adaptador MCP en el backend y un doble de prueba en las pruebas (AGENTS §10). El esquema Pydantic del contrato PRD §8.1 actúa como capa anticorrupción: ningún dato de la IA entra al dominio sin validarse.
- **Agregado `entrada` (issue 06).** `entrada` es la raíz de su agregado (`entrada_detalle`, `factura`, `archivo_factura`). Su confirmación es una única operación del servicio de entradas, que llama a los servicios de inventario y de costos. `movimiento_inventario`, `historial_costo` y `auditoria` son libros mayores que solo crecen.

### Productos, proveedores y catálogos (issue 04)

Diseñada con la skill `architecture-patterns`, sobre las mismas capas. Ninguna capa nueva.

```text
api/v1/{productos,proveedores,catalogos}.py   router privado; traducen excepciones de negocio a 404/409/422
        │
        ├──> services/productos.py ──────┬──> services/inventario.py  (único que mueve existencias, RN-02 a RN-05)
        ├──> services/proveedores.py     ├──> services/reorden.py     (único que decide el estado, RN-25)
        ├──> services/catalogos.py       ├──> services/auditoria.py   (escribe en la misma transacción)
        │                                └──> services/integridad.py  (traduce violaciones de unicidad)
        └──> repositories/{productos,proveedores,catalogos,busqueda}.py ──> models
```

- **Servicio único de inventario** (`services/inventario.py`):
  - `asentar` bloquea la fila del producto (`SELECT … FOR UPDATE`) y calcula el saldo posterior. Rechaza un saldo negativo antes de que lo haga el `CHECK` de PostgreSQL.
  - Escribe el movimiento, actualiza `producto.existencias` y registra la auditoría sin confirmar: confirma quien orquesta (`registrar_salida`, `registrar_ajuste` o `productos.crear` con existencias iniciales).
  - La issue 06 reutilizará `asentar` para las entradas confirmadas.
- **Función única de reorden** (`services/reorden.py`):
  - `estado_de` es una función pura (inactivo → `INACTIVO`; ≤ 0 → `AGOTADO`; ≤ punto de reorden → `REABASTECER`; si no, `DISPONIBLE`).
  - `condicion` expresa la misma regla en SQL para el filtro de existencias. Una prueba recorre todos los estados y comprueba que ambas coinciden.
  - `orden_de_atencion` construye con esas mismas `condicion` un `CASE` SQL (AGOTADO, REABASTECER, DISPONIBLE, INACTIVO) para ordenar el listado por estado. No hay una segunda copia del umbral.
  - El frontend recibe `estado_existencias` ya calculado y no conoce el umbral.
- **Auditoría** (`services/auditoria.py`): acciones con nombre fijo y valores serializables (`Decimal` como texto, sin contraseñas ni contenidos de archivos), en la misma sesión que la operación.
- **Unicidad con dos defensas.** El servicio comprueba antes de escribir y responde `409` con un mensaje claro. `services/integridad.py` captura el `IntegrityError` de una petición simultánea, identifica la restricción por su nombre (convención de nombres) y lanza la misma excepción de negocio.
- **La edición también bloquea.** `productos.actualizar` toma el mismo `FOR UPDATE` que el inventario: un cambio de unidad base no puede cruzarse con un movimiento simultáneo (RN-05).
- **Errores ligados a un campo.** `api/errores.error_en_campo` añade `errores` a un `409` o `422` de negocio, como el código repetido o la unidad no modificable, para que el formulario lo muestre junto al campo.
- **Orden en el servidor.** `GET /productos` y `GET /proveedores` aceptan `orden` con un `StrEnum` cerrado (`-` para descendente). El servicio traduce el campo a expresiones SQL y añade nombre e id como desempate, para que la paginación no repita ni pierda filas; el repositorio solo aplica `order_by`. Ordenar en el cliente solo ordenaría la página visible.
- **Búsqueda con `ILIKE`.** `repositories/busqueda.py` escapa `%`, `_` y `\`, así que buscar "50%" no se convierte en un comodín.
- **Contrato estricto de entrada.** Los esquemas de entrada rechazan campos desconocidos (`extra="forbid"`) y `null` en campos obligatorios de un `PATCH`, para que nunca lleguen a la base de datos como `500`.
- **Salida decimal con escala fija.** `CantidadSalida` y `CostoSalida` tienen 4 decimales, y `FactorSalida` tiene 6. El frontend calcula con `BigInt` escalado, nunca con `float` (RN-18).
- **Lo que no se adopta:**
  - Repositorio genérico o paginador abstracto: hay dos listados paginados y comparten `Pagina[T]`.
  - Capa de dominio separada: se mantiene la decisión de la issue 01.
  - `GET /productos/{id}/costos` (RF-15, parte de costos) se añadió en la issue 07, sobre el servicio de costos que creó la 06.

## Frontend

```text
frontend/src/
├── main.tsx                 # monta App e importa los estilos globales
├── App.tsx                  # BrowserRouter > ProveedorAvisos > RutasApp
├── api/                     # cliente fetch (/api/v1, errores en español), salud, sesión e inventario
├── types/                   # tipos alineados con los esquemas Pydantic
├── routes/
│   ├── modulos.ts           # fuente única: menú, rutas y títulos de los 7 módulos
│   └── RutasApp.tsx         # layout, una ruta por módulo, 404 y catálogo solo en desarrollo
├── components/
│   ├── layout/              # LayoutPrincipal, MenuLateral, EstadoServicios
│   └── ui/                  # componentes reutilizables (Boton, BotonIcono, Tarjeta, Tabla, Modal, Campana, avisos, tooltip…)
├── features/
│   ├── modulos/             # página provisional de módulo y página no encontrada
│   ├── productos/           # listado, detalle (ficha de kárdex), formulario, movimientos y catálogos (issue 04)
│   ├── proveedores/         # listado y formulario (issue 04)
│   └── desarrollo/          # catálogo de componentes (excluido de producción)
├── hooks/                   # useConsultaMedia, useTituloDocumento, usePreferenciaMenu, useTooltipDescartable, useConsulta
├── lib/                     # cantidades (aritmética decimal con BigInt), fechas y errores de formulario
├── styles/                  # tokens.css (diseño "albarán de almacén") y base.css
└── test/configuracion.ts    # configuración de Vitest (jsdom, polyfill de <dialog>, matchMedia)
```

Diseño, rutas y catálogo de componentes: [`specs/interfaz.md`](interfaz.md) (issue 02).

- **Ruteo:** React Router 7 en modo declarativo (decisión de la dirección, 2026-12-07). Cada módulo vive en `features/<modulo>/` cuando su issue lo implementa; mientras tanto, `PaginaModulo` muestra un estado vacío honesto, sin datos de ejemplo.
- **Estilos:** CSS Modules por componente y variables CSS en `styles/tokens.css`. No se añadió biblioteca de componentes ni de estilos.
- **Iconos:** `lucide-react` (aprobado por la dirección).
- **Preferencias de interfaz:** el estado del menú lateral (contraído / oculto) se guarda en `localStorage` del navegador (`usePreferenciaMenu`). Es una preferencia de presentación local; no se envía al backend ni se guarda en la base de datos.
- **Consultas HTTP (issue 04):** no se añade biblioteca. El hook propio `useConsulta` (unas 60 líneas) cubre lo que necesitan los listados y el detalle:
  - estado de carga y de error;
  - cancelación con `AbortController` al cambiar los filtros;
  - descarte de respuestas obsoletas por clave;
  - `recargar()` tras una mutación.

  No hay caché compartida ni reintentos. Si las issues 06 u 08 los necesitan, la dirección valorará una biblioteca (AGENTS §13.4). **Pendiente de validar por la dirección.**
- **Filtros en la URL:** los listados guardan búsqueda, filtros y página en la cadena de consulta. Así se pueden enlazar, sobreviven a recargar y el botón Atrás funciona. "Productos de este proveedor" es un enlace a `/productos?proveedor=ID`.
- **Catálogo de componentes:** `/desarrollo/componentes` se carga con `lazy` solo si `import.meta.env.DEV`; Vite elimina la rama en producción.
- **Pruebas:** Vitest + Testing Library + jsdom (`npm test`).

Pendiente para la issue 05: nginx limita el cuerpo de las peticiones a 1 MB por defecto. Para admitir facturas de 20 MB (RNF-04) habrá que configurar `client_max_body_size` al implementar la carga de archivos.

TypeScript con `strict: true`, lint con oxlint (plantilla oficial de Vite). Biblioteca pendiente (AGENTS §13.4): gráficos (issue 08).

## Servidor MCP

Los nombres de host permitidos (`mcp:8001`, …) están fijos en el código y dependen del nombre del servicio en Compose. Si la issue 10 cambia ese nombre o el despliegue, conviene llevarlos a una variable de entorno.

`mcp-server/app/server.py` crea un `MCPServer` (SDK `mcp` 2.x) llamado `sira-mcp`, con un endpoint `/salud` para el healthcheck.

### Herramienta `procesar_factura` (issue 05)

Recibe `nombre_archivo`, `tipo_mime` y `contenido_base64`, y devuelve un `ResultadoProcesamiento`: la extracción o un error tipificado. Está anotada como `readOnlyHint=True`: **no escribe en ningún sitio**, y no tiene forma de alcanzar PostgreSQL (red `ia`, PRD §8).

- `configuracion.py`: todo por variables de entorno. Sin clave **o sin modelo** no se intenta ninguna llamada (`SIN_CONFIGURACION`): así una instalación a medio configurar no genera costo.
- `contrato.py`: los modelos del contrato PRD §8.1 y el **esquema JSON estricto** que se le envía a OpenAI. Está escrito a mano, no derivado de Pydantic, porque el modo estricto exige que *todas* las propiedades estén en `required` y `additionalProperties: false`; lo opcional se expresa con tipos nulos (`["string", "null"]`).
- `lector_openai.py`: una llamada a `/v1/responses` con `httpx` (ya estaba en el árbol; no se añade el SDK de OpenAI). Un PDF viaja como `input_file` y una imagen como `input_image`: **el modelo lee el PDF directamente**, sin convertirlo a imagen (decisión AGENTS §13.1, verificada en la issue 05).

Reintentos y costo (RNF-13): solo se reintenta lo que puede ser pasajero (`408`, `409`, `429`, `5xx`), una vez por defecto. Un `401`/`403` (credenciales) o un `400`/`413` (documento) **no se reintentan**: repetirlos cuesta y no cambiaría nada.

El documento es **dato no confiable**: las instrucciones del prompt le dicen al modelo que no obedezca lo que encuentre dentro, y que lo anote en `advertencias`. Los registros nunca incluyen el contenido del archivo ni la clave.

#### Lo que las instrucciones corrigen de una tabla escaneada (2026-12-13)

Con la factura escaneada de un proveedor cuyo bloque de cifras va impreso medio renglón más alto que las descripciones, la lectura falló de forma sistemática: el precio de una unidad acababa en `importe`, el costo era el de lista en vez del ya descontado y la moneda quedaba en `null` por estar impresa como símbolo. Las instrucciones y las descripciones del esquema ahora fijan, además de lo anterior:

- **Qué es cada columna.** `costo_unitario` es el precio de una unidad **antes del descuento de la fila**; `importe` es el de la línea entera **ya descontado y sin impuestos**, es decir `cantidad × costo_unitario − descuento`, nunca la columna de total de la fila, que suele llevar el impuesto dentro.
- **El descuento de la línea se recoge siempre, y siempre en dinero** (decisión de la dirección del proyecto, 2026-12-13). Si la factura lo imprime en dinero, se copia; si lo imprime en porcentaje, el modelo lo convierte sobre las cifras de esa misma fila (`cantidad × costo_unitario × % / 100`) y anota el porcentaje en `observaciones`; si solo imprime dos precios, es `cantidad × (lista − descontado)`. `descuento` es un importe, nunca un porcentaje, y `null` solo cuando la fila no tiene descuento. Es la única cuenta que se le pide al modelo además del importe de la línea: convertir un porcentaje impreso no es inventar un dato, y sin ella el descuento de la fila se perdía.
- **El descuento no se cuenta dos veces.** Con un importe en `descuento`, el `costo_unitario` es el precio **sin** descontar. El cálculo del backend es `importe_neto = cantidad × costo_unitario − descuento` (`services/costos.py`), así que un precio ya descontado con descuento aparte lo restaría dos veces.
- **Emparejar por posición, leyendo columna por columna** (2026-12-13). El escaneo de este proveedor está ligeramente girado, y por eso las columnas de la derecha aparecen impresas hasta un renglón entero más arriba que la descripción de su propia fila: guiarse por la altura es justo lo que cruza las cifras. Las instrucciones piden contar primero las descripciones (N), recorrer después cada columna entera de arriba abajo comprobando que da N valores —las filas con `0.00` también ocupan su sitio— y emparejar el valor número k con la descripción número k. Se completa con la comprobación de cada fila contra el total que ella misma imprime, con un ejemplo resuelto, y con la de la suma de los importes contra el neto impreso.
- **La unidad se copia de su columna**, fila por fila y tal como está escrita (`und`, `Paquete`, `caja`): en una misma factura no todas las filas comparten presentación, y uniformarlas falsea con qué se compró.
- **Un `0.00` impreso en el descuento es un dato.** `descuento` vale `"0"` cuando la factura muestra que la fila no lleva descuento, y `null` solo cuando la columna no se puede leer. Es la única excepción a «`null` nunca es cero» (decisión de la dirección del proyecto, 2026-12-13), y se sostiene porque el 0 está impreso.
- **La moneda** se deduce del símbolo impreso (`B/.` es PAB, `$` es USD, `€` es EUR), que es un dato del documento, no una suposición.
- **Códigos y lotes** se copian carácter por carácter y lo dudoso se anota en `observaciones`.

`OPENAI_ESFUERZO_RAZONAMIENTO` (nuevo) envía `reasoning.effort` en la petición; vacío o con un valor desconocido, el parámetro no se envía, para modelos que no lo admiten. **Queda en `medium`**: con `high` y `gpt-5.4-mini` la misma factura de una página pasó de 150 s y la lectura se cortó por tiempo, y con un tope de salida de 8000 o 20000 tokens volvía «incompleta» porque el razonamiento consume ese mismo tope. De ahí que el tope por omisión suba a 48000 y el tiempo de espera del MCP a 150 s, por debajo de los 180 s del backend.

**El descuento global del documento no se suma al de las líneas.** Hay facturas —la de este proveedor, sin ir más lejos— que imprimen un «Total Descuento» que es solo el resumen de los descuentos ya aplicados en cada fila. `_descuento_global` (`services/entradas.py`) lo detecta: si los importes de las líneas ya suman el neto del documento, el descuento global pasa a `0.00` y no se vuelve a restar.

**Lo que no arregla el prompt.** En esa misma factura, con el documento borroso, el modelo sigue emparejando mal las cifras de varias filas intermedias y la lectura varía entre intentos. El prompt no puede compensar la resolución con la que el modelo ve un escaneo; el siguiente paso, si la dirección lo aprueba, es convertir las páginas del PDF a imagen a alta resolución antes de enviarlas, en lugar de mandar el PDF tal cual (revisaría la decisión AGENTS §13.1).

### Lectura de facturas en el backend (issue 05)

Puertos y adaptadores, para que la suite no dependa nunca de OpenAI:

- `services/extraccion.py` define el **puerto**: `ExtractorFacturas` (protocolo), `Documento`, `ResultadoExtraccion` y `FalloExtraccion`.
- `services/extractor_mcp.py` es el **adaptador** real (cliente MCP). `interpretar_resultado` es una función pura que traduce lo que responde el MCP, y se prueba sin red.
- Las pruebas inyectan un doble por `obtener_extractor`, que es una dependencia de FastAPI.

`schemas/extraccion.py` es la **capa anticorrupción**: revalida todo lo que viene de la IA antes de que toque el dominio. Limita el número de líneas y de observaciones, recorta textos, rechaza cifras ambiguas (una coma decimal puede ser separador de miles) y convierte a `Decimal` con la escala de cada columna. `null` sigue significando «desconocido», nunca cero.

`services/coincidencias.py` identifica proveedor y productos (RF-23) **sin escribir nada**: compara el RUC normalizado, el nombre, el código del proveedor y el código interno, y devuelve `EXACTA`, `AMBIGUA` o `NUEVO` con sus candidatos. Es una vista del catálogo, no un cambio: no escribe en ninguna tabla.

**Lo que el catálogo reconoce sin ambigüedad queda hecho** (decisión de la dirección del proyecto, 2026-12-12). Quien escribe es `services/entradas.py`, en dos momentos y solo en esos dos:

| Momento | Qué deja hecho | Función |
|---|---|---|
| Al leer el documento (`procesar`) | El proveedor de la entrada, si la coincidencia es `EXACTA` | `_preseleccionar_proveedor` |
| Al leer el documento y al elegir el proveedor a mano (`borradores.corregir`) | El `producto_id` de cada línea con coincidencia `EXACTA` y producto activo | `asociar_productos_reconocidos` |

Nunca al **consultar** la revisión: si se escribiera ahí, quitar una asociación sería imposible —la siguiente consulta la repondría—. Y nunca sobre una decisión ya tomada: un proveedor o un producto elegido, o una propuesta de alta, mandan sobre la coincidencia. Esto no afloja RN-01: la coincidencia exacta la calcula una consulta SQL contra el catálogo (RUC, código del proveedor, código interno, nombre idéntico), no el modelo de lenguaje, y nada entra al inventario hasta que una persona confirma la entrada. Lo ambiguo y lo nuevo se quedan sin asignar, que es donde sí hay algo que decidir.

`services/archivos.py` guarda el documento fuera de rutas públicas, comprueba la firma real del archivo y calcula su SHA-256 (para advertir cargas repetidas).

`services/entradas.py` orquesta: marca `PROCESANDO` dentro de una transacción corta, **llama al extractor fuera de ella** y escribe el resultado. Nada de lo que escribe toca `producto.existencias`, `movimiento_inventario` ni `historial_costo`.

### Confirmación de entradas y costos (issue 06)

Tres servicios nuevos, cada regla en un solo sitio (AGENTS §5):

- **`services/costos.py`** aplica RN-11 a RN-19 y es el único que calcula costos. `unidades_base(cantidad, factor)`, `costo_neto_unitario(...)`, `comparar(anterior, nuevo)` y `registrar(...)` trabajan en `Decimal` de principio a fin. `costo_habitual` solo lo mueve una línea **normal** (todos los importes de SIRA están en dólares (decisión de la dirección, 2026-12-12)): una promoción se registra en `historial_costo` y nunca sustituye al costo habitual (RN-14). Con costo anterior nulo o cero la variación porcentual es `None` — `N/D`, nunca cero (RN-13).
- **`services/borradores.py`** es la corrección del borrador (RF-28 a RF-31): valida cada campo, mantiene excluyentes `producto_id`/`producto_nuevo` y `proveedor_id`/`proveedor_nuevo`, y no deja borrar una línea leída del documento.
- **`services/confirmacion.py`** es la única escritura de inventario de toda la aplicación. `requisitos(bd, entrada)` enumera lo que falta —y lo consume tanto la pantalla como la propia confirmación, así que no hay dos validaciones—, y `confirmar(...)` ejecuta la transacción: bloqueo de la fila, alta del proveedor y los productos propuestos, registro de la factura, y por cada línea incluida el movimiento, las existencias, el costo y la auditoría. Si la fila ya estaba confirmada, deshace y devuelve el resultado vacío: reintentar es inocuo (RN-07).

La confirmación **llama** a `services/inventario.py` (el mismo servicio que usan los movimientos manuales de la issue 04) y a `services/costos.py`; no reimplementa ninguno de los dos. El servicio de facturas (`services/facturas.py`) es solo consulta: una factura nace dentro de la transacción de confirmación.

Dependencias entre issues: el servicio de costos es la pieza que la issue 07 amplía con sus pantallas. Aquí ya queda escrito en `historial_costo` todo lo que esas pantallas necesitan leer.

### Control e historial de costos (issue 07)

La issue 07 **no añade capa ni módulo**: amplía el lado de consulta del servicio de costos que ya existía y lo presenta donde la mercancía se registra y se consulta.

- **Sin migración.** `historial_costo` nació con el modelo inicial y la issue 06 ya la llenaba al confirmar. No había estructura que cambiar, y por eso esta issue no crea una revisión de Alembic.
- **`services/costos.py`** gana el lado de lectura: `FiltrosHistorial` (tipo, proveedor, rango de instantes), `CAMBIO_DE_COSTO` —la condición que deja fuera las compras al mismo costo, porque el historial lista **variaciones**, no compras; la primera queda dentro, porque ahí `costo_anterior` es nulo (decisión de la dirección del proyecto, 2026-12-12)—, `historial(...)` —que trae cargados el proveedor y, por la línea de origen, la entrada y su factura, para que la pantalla enlace al documento sin una consulta por fila— y `proveedores_del_historial(...)`, las opciones de su filtro. La escritura (`registrar`) no cambia: sigue siendo la confirmación la que la invoca, dentro de su transacción.
- **`api/presentacion.variacion_salida(...)`** es la única traducción de una `Variacion` al contrato de la API. La consumen la revisión de una entrada, el comparador de un producto y el historial: tres pantallas, una aritmética (AGENTS §5). Vive en la capa de API y no en el contrato porque `app.schemas` no puede importar servicios ni `app.services` importar contratos; la API es la única capa que ve a las dos, y `tests/test_arquitectura.py` lo comprueba.
- **`schemas/costos.py`** existe porque sus contratos mezclan producto, proveedor y factura y no caben en ninguno de los tres. Importa de `facturas`, que importa de `entradas`, que importa de `productos`: queda como hoja del grafo y no introduce un ciclo.
- **Frontend:** `features/productos/HistorialCostos.tsx`, la sección «Variaciones de costo» de la ficha del producto. Reutiliza `InsigniaVariacion`, `InsigniaPromocion` y `presentacionCosto` de la revisión de entradas: la misma variación se lee igual en las dos pantallas. No recalcula nada; la variación y el porcentaje llegan del backend.

### Dashboard, alertas y reportes (issue 08)

La issue 08 es sobre todo **consulta**, y no añade ninguna regla de negocio nueva: reutiliza
la función única de reorden y la amplía con dos expresiones SQL.

- **Sin migración.** Las alertas no son registros: se calculan al consultar (PRD §9), y el
  estado de reorden es una expresión sobre `producto.existencias` y `producto.punto_reorden`.
  No hay tabla de alertas, ni columna de estado, ni tareas programadas.
- **`services/reorden.py`** sigue siendo el único sitio donde se decide
  AGOTADO / REABASTECER / DISPONIBLE / INACTIVO (RN-25). Gana `condicion_con_alerta()` —los
  productos activos que requieren atención— y `deficit_relativo()` —cuánto falta para el
  punto de reorden, en proporción—, que es lo que ordena las alertas por urgencia sin
  comparar cantidades de productos distintos.
- **`services/alertas.py`** (nuevo, solo lectura) traduce esa condición a alertas:
  `contar(bd)` y `vigentes(bd, limite=…)`, con el nivel (`CRITICA` para agotado,
  `ADVERTENCIA` para el punto de reorden o por debajo) y el faltante. No guarda nada, no
  deduplica nada —la identidad de una alerta es su producto (RN-23)— y no «resuelve» nada: al
  dejar de cumplirse la condición, la alerta desaparece (RN-24).
- **`services/dashboard.py`** (nuevo) **compone y no calcula**: pide los conteos al
  repositorio de indicadores, las alertas a `services/alertas`, las facturas a
  `services/facturas` y las variaciones a `services/costos`. Si algún día una cifra del
  dashboard no cuadrara con su módulo, sería un error, no una regla distinta.
- **`repositories/indicadores.py`** (nuevo) agrega los conteos en **una sola** consulta
  (`count() FILTER (WHERE …)`). Recibe las condiciones como argumento porque un repositorio
  no puede importar servicios (regla de capas); quien las pasa es el servicio de dashboard,
  con las de `services/reorden`.
- **`api/presentacion.py`** crece con las traducciones compartidas que esta issue necesita en
  más de un sitio: `producto_resumen`, `factura_resumen`, `costo_historico`, `alerta_salida` y
  `alertas_salida`. Los routers de productos, facturas, dashboard y reportes las consumen, así
  que el mismo registro se presenta igual en su módulo y en su reporte.
- **Routers nuevos:** `api/v1/dashboard.py`, `api/v1/alertas.py` y `api/v1/reportes.py`. El de
  reportes **no tiene servicio detrás**: cada reporte es la consulta de su módulo con los
  filtros del PRD §5.9. Son tres rutas concretas en lugar de `/reportes/{tipo}` para que
  FastAPI valide y documente los filtros de cada reporte; una prueba compara el conjunto de
  rutas del OpenAPI para que no aparezca un cuarto reporte.
- **Aviso de cambio de estado (RN-22):** `services/inventario.asentar` guarda el estado
  **anterior** antes de mutar existencias y lo devuelve en `ResultadoMovimiento`;
  `services/confirmacion` hace lo mismo por línea. La interfaz avisa con esos dos valores y no
  vuelve a comparar nada con el umbral (RN-25).
- **Frontend:** `features/dashboard` (la pantalla, la cinta de distribución, el gráfico de
  reorden, la columna de importes de las facturas recientes y el eje de las variaciones de
  costo; las escalas de los gráficos viven en `escalaReorden.ts` y `escalaGraficos.ts`, que se
  prueban solas), `features/alertas` (el proveedor de alertas que alimenta la campana, dentro de la
  ruta protegida porque `GET /alertas` es privado, y el texto del aviso de cambio de estado),
  `features/reportes` (una pantalla con las tres pestañas) y `features/costos`
  (`columnasVariacion`, las columnas de una variación de costo, compartidas por la ficha del
  producto y el reporte). Los cuatro gráficos están hechos con CSS y aritmética en `BigInt`:
  **no se añadió biblioteca de gráficos**, porque elegirla es una decisión pendiente de la
  dirección del proyecto (AGENTS §13.4) y no hacía falta para resolver RF-04, RF-05 y RF-06.
  Ninguno de ellos consulta nada aparte: todos dibujan los datos que ya traía
  `GET /dashboard`, de modo que las barras y las cifras son del mismo instante.


### Dashboard visual — revisión del 13 de diciembre de 2026

El bloque principal conserva `GET /dashboard` y sus servicios. Un bloque independiente reutiliza `GET /entradas/conteos`. Cada consulta conserva carga, error y reintento donde corresponde; Actualizar renueva dashboard, campana y gráficos. Son consultas independientes: no se afirma una instantánea transaccional compartida entre estos endpoints. SVG y escalas existentes con BigInt, sin biblioteca nueva; las proporciones solo dibujan geometría, nunca deciden estado o costo. La clasificación normal/promocional siempre viene del backend.

### Segunda revisión del dashboard (2026-12-13), a pedido de la dirección

- **Las alertas llegan separadas por nivel.** `services/alertas.vigentes` acepta ahora un
  `estado`, que es un filtro de la **misma** consulta y el mismo orden, y `services/dashboard`
  la llama dos veces: `por_reabastecer` y `agotados`. La barra de un agotado siempre mide cero
  y, con muchos, desplazaba del gráfico a los productos cuya barra dice algo; la pantalla
  dibuja las barras de los primeros y enumera los segundos como fichas. `contar` sigue
  contando todas, así que los contadores no cambian.
- **`inversion_por_proveedor`** (RF-04) es una consulta agregada nueva en
  `repositories/indicadores`: la suma de `factura.total` de las facturas **confirmadas**,
  agrupada por proveedor y recortada a seis. Son las mismas facturas que ya cuenta
  `contar_facturas_registradas`, sumadas en vez de contadas, de modo que no hay dos versiones
  de la misma cifra. No hay regla nueva: el servicio de dashboard sigue sin calcular nada.
- **Retirada «Evolución de costos» del dashboard.** Era el único bloque de la pantalla que
  consultaba `GET /productos/{id}/costos` y `GET /productos?busqueda=…`, con selector de
  producto y de tipo de costo: una pantalla de análisis dentro del panel. El historial completo
  sigue estando en la ficha del producto (RF-43) y en el reporte de variaciones (RF-47), que es
  donde el PRD lo pide; el dashboard conserva el eje de variaciones recientes (RF-04).

### Exportación de los reportes a PDF y Excel (RF-48)

- **`services/exportaciones.py`** (nuevo) arma el documento y **no consulta nada**: recibe el
  título, las columnas con su tipo, las filas ya presentadas y el texto de los filtros, y
  devuelve los bytes del PDF (`reportlab`) o del Excel (`openpyxl`). Es el único sitio donde
  se decide cómo se ve un reporte exportado, de modo que los tres salen iguales.
- **`api/exportaciones.py`** (nuevo, capa de API) traduce las filas de cada reporte a celdas y
  declara sus columnas. Está en `api/` y no en `services/` porque es presentación: usa los
  mismos esquemas de salida que el reporte en pantalla (`api/presentacion`), y por eso un PDF
  no puede decir de un registro algo distinto de su módulo.
- **Las rutas no son nuevas funciones.** `api/v1/reportes.py` añade un segundo decorador
  `@router.get(".../exportar")` a cada reporte: misma función, mismos filtros, mismas
  validaciones, y la única diferencia es que la exportación consulta sin paginación
  (`por_pagina=None`). Escribir tres rutas aparte habría duplicado los filtros de cada reporte,
  que es justo lo que AGENTS §5 prohíbe.
- **Dependencias:** `reportlab` y `openpyxl` en producción, exigidas por RF-48 (tablas
  multipágina y formatos numéricos de hoja de cálculo); `pypdf` solo en las pruebas, para leer
  el texto y las páginas del PDF generado y no dar por buena una descarga sin mirarla.

### Datos de demostración (`app/sembrar_demostracion.py`)

- **Es un ejecutable de línea de órdenes, no una capa.** Como `sembrar_cuenta` y
  `sembrar_catalogo`, vive en `app/` y **solo llama a servicios**: `catalogos.crear_categoria`,
  `productos.actualizar`, `borradores.crear_manual`, `confirmacion.confirmar` e
  `inventario.registrar_salida`. No escribe en `producto.existencias`, en `costo_habitual` ni
  en `historial_costo`: esas tres cosas siguen teniendo un único autor (AGENTS §5), y una
  prueba lee el propio archivo para comprobarlo.
- **Las existencias y los costos que se ven en pantalla provienen de compras confirmadas.**
  Las compras se registran como entradas manuales con factura (RF-31) y se confirman, que es
  lo único que mueve inventario y escribe costos (RN-02, RN-12). La cifra final de existencias
  se alcanza con una salida de almacén (RF-13), no forzando la columna.
- **Idempotente por la regla del negocio, no por una marca propia:** una factura ya registrada
  para ese proveedor se omite (RN-06). Un producto desactivado no se compra ni se reactiva
  (RN-08): reactivarlo es una decisión de quien lleva el catálogo.
- **Los datos son ficticios y el archivo lo dice** (`app/datos/demostracion.json`). Son datos
  de demostración, no funcionalidad simulada: nada de lo que muestran las pantallas está
  escrito a mano; lo calculan los servicios a partir de estas compras (PRD §16).
