# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Cada entrada indica la issue de origen.

## [Sin publicar]

### Añadido — Issue 06: Entradas de inventario y gestión de facturas

- **Revisión y corrección (RF-27 a RF-31):**
  - `PATCH /api/v1/entradas/{id}` corrige los datos de la factura y el proveedor de la entrada;
  - `POST`, `PATCH` y `DELETE` sobre `/entradas/{id}/lineas` añaden, corrigen y borran líneas;
  - una línea leída del documento se **excluye** (`incluido: false`), no se borra: sigue estando en la factura;
  - `POST /api/v1/entradas/manual` abre una entrada sin factura, con motivo y sin inventar un documento fiscal (RN-10);
  - productos y proveedores **propuestos** (`producto_nuevo`, `proveedor_nuevo`) que solo se crean al confirmar (RF-29).
- **Previsualización de lo que entrará (RF-32):** cantidad en unidades base, costo neto por unidad base, variación contra el costo habitual y existencias antes → después, calculadas por el mismo servicio que usará la confirmación.
- **Confirmación y cancelación (RF-33, RF-34):**
  - `POST /api/v1/entradas/{id}/confirmar` registra la factura, los movimientos, las existencias y los costos **en una sola transacción**, con bloqueo de fila y auditoría;
  - es **idempotente**: repetirla no vuelve a sumar nada (RN-07);
  - `POST /api/v1/entradas/{id}/cancelar` descarta la entrada sin tocar el inventario y libera el número de factura.
- **Control de costos (RN-11 a RN-19, base de la issue 07):** `services/costos.py`, único servicio que calcula costos; `historial_costo` y `producto.costo_habitual` se escriben al confirmar. Una promoción nunca sustituye al costo habitual (RN-14) y con costo anterior nulo o cero la variación es `N/D` (RN-13).
- **Facturas (RF-36 a RF-39):** `GET /api/v1/facturas`, `GET /api/v1/facturas/{id}` y `GET /api/v1/facturas/{id}/archivo`, con filtros combinables por búsqueda, proveedor, producto, fechas y estado, y el documento original servido solo con sesión.
- **Interfaz:** la pantalla de revisión pasa a ser corregible en el sitio (campos que guardan al salir, fichas de línea con la previsualización, diálogo de producto, panel de requisitos y confirmación) y se añade el módulo de **Facturas** con su listado filtrable y el detalle junto al documento.
- **Base de datos:** migración `5771027b1f60` con `entrada.proveedor_nuevo` y `entrada_detalle.producto_nuevo` (JSONB), sus `CHECK` de exclusión mutua y el índice parcial `uq_factura_proveedor_numero_registrada` que impide registrar dos veces la misma factura del mismo proveedor (RN-06).

**Fuera de alcance:** RF-35 (reversión de una entrada confirmada), complementario en el PRD §4.


### Añadido — Issue 05: Procesamiento inteligente de facturas

- **Carga de facturas (RF-19):**
  - `POST /api/v1/entradas` (multiparte) guarda el documento y abre el borrador, sin llamar a la IA;
  - `POST /api/v1/entradas/{id}/archivo` lo sustituye; `GET /api/v1/entradas/{id}/archivo` lo sirve solo con sesión;
  - validación de tipo declarado, extensión, tamaño (`ARCHIVO_MAXIMO_MB`) y **contenido real** del archivo;
  - se guarda fuera de rutas públicas, con su SHA-256 para advertir cargas repetidas.
- **Lectura con IA (RF-19 a RF-26):**
  - herramienta MCP `procesar_factura`, que llama a OpenAI con un esquema JSON estricto;
  - el modelo lee PDF e imágenes directamente, sin convertir;
  - `POST /api/v1/entradas/{id}/procesar` es la única acción que llama a la IA, y solo a petición de la persona (RNF-13);
  - errores tipificados con su código HTTP (`502`, `503`, `504`, `422`), tiempos de espera y reintentos acotados;
  - el contenido del documento se trata como dato no confiable: nunca como instrucciones.
- **Revisión (RF-20 a RF-25, RF-27):**
  - `GET /api/v1/entradas` y `GET /api/v1/entradas/{id}` con la vista de revisión calculada;
  - identificación de proveedor y productos contra el catálogo (`EXACTA`, `AMBIGUA`, `NUEVO`), recalculada en cada consulta;
  - avisos de duplicado (factura registrada, otro borrador, archivo repetido), datos incompletos, descuadre de totales, moneda y anotaciones de la lectura;
  - `GET /api/v1/entradas/conteos` para el dashboard (issue 08).
- **Interfaz:** pantalla de entradas con bandeja de carga (arrastrar y soltar o elegir archivo) y pantalla de revisión con el documento original junto a los datos leídos, las líneas y lo que el catálogo ya tiene registrado.
- **Base de datos:** migración `719b4362ae1e` con el rastro de la lectura en `entrada` (`extraccion`, `extraccion_modelo`, `extraccion_fecha`, `extraccion_error`, `extraccion_intentos`).
- **Configuración:** `ARCHIVO_MAXIMO_MB`, `MCP_URL`, `MCP_TIMEOUT_SEGUNDOS`, `OPENAI_MODEL`, `OPENAI_BASE_URL`, `OPENAI_TIMEOUT_SEGUNDOS`, `OPENAI_MAXIMO_TOKENS_SALIDA` y `OPENAI_REINTENTOS`.
- **Facturas de prueba** ficticias (PDF, PNG, JPG y un PDF ilegible) en `tests/facturas/`, con el script que las genera.

Nada de esta issue modifica existencias ni costos: la IA solo sugiere (RN-01) y la confirmación de entradas es la issue 06.

### Corregido

- `test_iniciar_sesion_de_nuevo_revoca_la_sesion_anterior` (issue 03) fallaba por cómo reponía la cookie revocada: dejaba dos cookies en el tarro y el servidor atendía la válida. La aplicación era correcta; se corrigió la prueba.
- `formatearTamano` usaba coma decimal; ahora usa el punto decimal de es-PA, como el resto de las cifras.
- Nueva `formatearFechaSola` para las fechas sin hora (la fecha impresa en una factura), que antes podían mostrarse un día antes según la zona horaria.

### Añadido — Issue 04: Gestión de productos y proveedores

- **Productos (RF-09 a RF-16):**
  - `GET/POST /api/v1/productos`, `GET/PATCH /api/v1/productos/{id}`;
  - código interno único, guardado en mayúsculas;
  - categoría, unidad base, punto de reorden y descripción;
  - códigos de proveedor (únicos por proveedor) con factor de conversión opcional;
  - existencias iniciales al crear, como primer movimiento `EXISTENCIAS_INICIALES` del libro mayor;
  - desactivar y reactivar, sin borrar nunca (RN-08);
  - no se puede cambiar la unidad base si el producto ya tiene movimientos.
- **Movimientos (RF-13 a RF-15):**
  - `POST /api/v1/productos/{id}/movimientos` registra salidas manuales y ajustes por conteo físico, siempre con motivo;
  - `GET /api/v1/productos/{id}/movimientos` devuelve el historial paginado con saldo anterior y posterior.
- **Servicio único de inventario** (`services/inventario.py`):
  - bloqueo `SELECT … FOR UPDATE`;
  - rechaza existencias negativas antes del `CHECK` de PostgreSQL;
  - movimiento, existencias y auditoría en la misma transacción.
- **Función única de reorden** (`services/reorden.py`): estados AGOTADO, REABASTECER, DISPONIBLE e INACTIVO, en Python y en SQL, con una prueba que exige que ambos coincidan.
- **Búsqueda y filtros (RF-16):**
  - por nombre, código interno o código de proveedor;
  - por categoría, proveedor, estado del producto y estado de existencias;
  - paginados, con `%` y `_` escapados.
- **Proveedores (RF-17, RF-18):**
  - `GET/POST /api/v1/proveedores`, `GET/PATCH /api/v1/proveedores/{id}`;
  - datos comerciales, de contacto y RUC;
  - búsqueda por nombre o RUC, filtro de estado, desactivar y reactivar.
- **Catálogos:**
  - `GET/POST/PATCH /api/v1/categorias` y `/api/v1/unidades`, con desactivación;
  - migración `4a33f3ae224e`: índices únicos sin distinguir mayúsculas para nombres de categoría y de unidad, y abreviaturas de unidad.
- **Auditoría** (`services/auditoria.py`): creación, modificación, desactivación y reactivación de productos y proveedores; creación y modificación de catálogos (la desactivación se registra como modificación de `activo`); y cada movimiento. Todo en la misma transacción de la operación.
- **Errores:** `409` con mensaje en español para duplicados, también en peticiones simultáneas (`services/integridad.py`). Los `422` rechazan campos desconocidos y `null` en campos obligatorios.
- **Frontend:**
  - módulos Productos (listado, detalle con ficha de kárdex, formulario, salidas, ajustes y catálogos) y Proveedores (listado y formulario), diseñados con la skill `frontend-design`;
  - filtros en la URL;
  - aritmética decimal con `BigInt`;
  - hook `useConsulta` para las consultas, sin biblioteca nueva;
  - `Modal` admite `ancho="amplio"`.
- **Pruebas:**
  - backend: de 108 a 327, contra PostgreSQL `sira_test`. Cubren reorden (Python y SQL), inventario y concurrencia, la API de productos, proveedores y catálogos, y la seguridad de las 16 rutas nuevas;
  - frontend: de 215 a 327. Cubren cantidades, filtros, validaciones, páginas y diálogos;
  - se comprobaron por mutación 10 puntos del backend y 11 del frontend.
- **Correcciones durante la verificación** (navegador y agente de revisión):
  - en un `POST /movimientos`, `Body(...)` perdía el discriminador `tipo` y el `422` de una salida mezclaba errores del ajuste; ahora se usa `Annotated[…, Body()]`, y `errores` nombra el campo sin la etiqueta de la unión;
  - la coma solo se aceptaba como decimal al escribir, pero se muestra como separador de miles; ahora se rechaza con un mensaje, para que "1,250" no se registre como 1.25;
  - reorden y existencias iniciales ya no empiezan con un "0" escrito, que convertía "10" en "100";
  - fechas con el mes en letras, sin el ambiguo "12/08/2026";
  - si fallaban los catálogos, el formulario de producto se quedaba cargando; ahora muestra el error con "Reintentar";
  - la edición de producto bloquea la fila, igual que el inventario, para que un cambio de unidad no se cruce con un movimiento simultáneo;
  - los errores de negocio de un campo (código repetido, unidad no modificable) y los de cada fila de códigos de proveedor se muestran junto a su campo;
  - el listado vacío por defecto ya no dice "Todavía no hay…" cuando existen registros desactivados;
  - una página fuera de rango ofrece volver a la primera;
  - los filtros siguen a la URL al usar Atrás o el menú;
  - los diálogos no se cierran mientras se guarda.

### Cambiado — Issue 04: usabilidad de Productos y Proveedores (quinta pasada con la skill `frontend-design`)

- **Orden en el servidor:**
  - parámetro `orden` en `GET /productos` (`codigo`, `nombre`, `estado`, `existencias`, `punto_reorden`) y `GET /proveedores` (`nombre`, `ruc`), con `-` para descendente;
  - un valor no admitido responde `422`;
  - "estado" ordena por urgencia con `reorden.orden_de_atencion`, construido sobre la misma `condicion` (RN-25);
  - los proveedores sin RUC van al final;
  - desempate por nombre e id para una paginación estable.
- **Listados:**
  - búsqueda automática (300 ms; Intro inmediato; Esc o "Borrar búsqueda" la vacían);
  - categoría y proveedor se aplican al elegirlos; ya no hay botón "Aplicar filtros";
  - pestañas de vista: Activos, Agotados, Por reabastecer, Disponibles, Inactivos y Todos en Productos; Activos, Inactivos y Todos en Proveedores. En Productos sustituyen a los dos selectores de estado y existencias, que admitían combinaciones imposibles; la URL conserva los parámetros `estado` y `existencias`;
  - total de registros, un chip por filtro aplicado (cada uno con su botón para quitarlo) y "Limpiar filtros";
  - columnas ordenables con `aria-sort`;
  - filas inactivas atenuadas;
  - paginación con rango ("21–40 de 45 productos") y "Filas por página" (20, 50, 100);
  - cambiar un filtro, el orden o el tamaño de página vuelve a la página 1;
  - estados vacíos propios de cada vista.
- **Acciones de fila siempre visibles en Productos:** "Registrar salida" y "Ajustar por conteo" abren el diálogo sin salir del listado, y "Abrir ficha" lleva al detalle. En Proveedores: "Productos", editar, y desactivar o reactivar. Los tooltips se abren a la izquierda.
- **Ficha de producto:**
  - "Registrar salida" es la acción principal y "Desactivar" pasa a secundaria (no borra y se revierte);
  - la paginación de movimientos muestra el total;
  - volver al listado conserva búsqueda, filtros, orden y página.
- **Formularios agrupados:**
  - producto: Identificación, Inventario y Códigos de proveedor;
  - proveedor: Identificación y Contacto.
- **Sin desplazamiento horizontal:**
  - las columnas secundarias (punto de reorden, contacto) se ocultan cuando la tabla mide 46 rem o menos (consulta de contenedor, que tiene en cuenta el menú lateral abierto);
  - por debajo de 600 px cada fila es una tarjeta con etiquetas;
  - antes, la tabla de productos se desbordaba en móvil, en tableta y en 1024 px.
- **Componentes nuevos:** `CampoBusqueda`, `PestanasFiltro`, `FiltrosAplicados`, `EnlaceIcono` y `lib/ordenListado.ts`. `Tabla` admite `orden`, `prioridad`, `pestanas`, `barra`, `pie` y `filaAtenuada`. `Paginacion` admite total y tamaño de página. El tooltip admite la posición `izquierda`.
- **Pruebas:**
  - backend: de 327 a 346 (orden de cada columna, combinación con filtros y paginación sin repetir filas, `422` con valores no válidos, y orden de atención en SQL);
  - frontend: de 327 a 375 en 34 archivos.

### Añadido — Issue 03: Autenticación y seguridad

- **Cuenta administrativa única** sembrada al arrancar el contenedor (`python -m app.sembrar_cuenta`) desde `SIRA_ADMIN_IDENTIFICADOR` y `SIRA_ADMIN_CONTRASENA`:
  - la contraseña es obligatoria y tiene al menos 8 caracteres (decisión de la dirección; al principio eran 12);
  - si cambia la contraseña, se actualiza el hash y se revocan las sesiones abiertas.
- **Contraseñas con Argon2id** (`argon2-cffi`, dependencia aprobada por la dirección), con rehash automático si cambian los parámetros.
- **Sesión con estado en el servidor:**
  - `POST`, `GET` y `DELETE /api/v1/sesion`;
  - cookie `sira_sesion` `HttpOnly`, `SameSite=Strict`, `Path=/api` y `Secure` configurable;
  - tabla `sesion` con el hash SHA-256 del token;
  - token CSRF en la cabecera `X-CSRF-Token`;
  - expiración a los 30 minutos de inactividad o a las 8 horas.
- **Límite de intentos:** 5 fallos en 15 minutos por identificador e IP responden `429` con `Retry-After`. Tabla `intento_inicio_sesion` (solo la huella SHA-256 del identificador) y bloqueo consultivo para las peticiones simultáneas.
- **Protección de endpoints:** router privado con `Depends(requerir_sesion)`. Solo son públicos `GET /salud`, `POST /sesion` y la documentación OpenAPI.
- **Errores en español** (`api/errores.py`): `422` con errores por campo, `404`/`405` traducidos y `500` genérico sin trazas.
- **Migración `b1f1d149bb63`:** tablas `sesion` e `intento_inicio_sesion`.
- **Frontend:**
  - pantalla "Iniciar sesión" diseñada con la skill `frontend-design`, con mostrar u ocultar la contraseña y estado de los servicios (rediseñada después como pantalla independiente; ver "Cambiado");
  - `ProveedorSesion` y `RutaProtegida`: todas las rutas privadas y vuelta a la ruta pedida;
  - "Cerrar sesión" y la cuenta en la barra superior;
  - avisos de sesión expirada y de sesión cerrada.
- **Cabeceras de seguridad en nginx:** CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` y sin versión del servidor.
- **Pruebas:**
  - backend: de 58 a 108 (50 nuevas: reglas, API, cuenta administrativa y seguridad);
  - frontend: de 117 a 211, incluidas las de criterios de aceptación y las de seguridad escritas por el agente de QA.

### Cambiado — Issue 03: pantalla de inicio de sesión independiente (segunda pasada con la skill `frontend-design`)

- **Layout de autenticación propio:** nuevo `LayoutAutenticacion`, a ventana completa y sin menú lateral, barra superior, campana ni navegación. El layout principal solo aparece tras iniciar sesión.
- **Diseño "portada institucional"**, elegido por la dirección entre tres propuestas formales:
  - panel de tinta con retícula técnica, el nombre completo del sistema como titular, el estado de los servicios y el año;
  - panel de papel con el formulario y la nota de acceso restringido.
  - Sustituye a la versión que imitaba el menú lateral y a la del albarán con troquel.
- **Campos y botón** de 44 px; campos de solo lectura mientras se envía; aviso de Bloq Mayús en la contraseña.
- **Responsive:** paneles 11 : 9 en escritorio, a partes iguales en tabletas y banda de tinta sobre el formulario en teléfonos.
- **Pruebas:** 4 nuevas (layout independiente, cambio de layout al iniciar sesión, solo lectura y Bloq Mayús) y 3 adaptadas. Frontend: 215 pruebas.

### Cambiado — Issue 03: un solo botón para el menú lateral

- **Un único control en escritorio:** "Contraer menú" / "Expandir menú" en la barra superior, a pedido de la dirección. Alterna entre el menú completo (240 px) y solo iconos (64 px); los iconos siempre quedan visibles.
- **Retirados** el botón de la cabecera del menú y el estado "oculto" (0 px, inerte), con sus estilos.
- **Se mantiene** el modo de solo iconos: tooltips con el nombre del módulo (Esc los oculta), estado de servicios compacto y marca SIRA en la barra cuando el menú está contraído.
- **Preferencia guardada:** ahora es `{ contraido }`. Una preferencia anterior con `oculto` se sigue leyendo; solo se usa `contraido`, así que el menú ya no puede quedar escondido.
- **Móvil:** sin cambios ("Abrir menú" y "Cerrar menú").
- **Pruebas:** frontend con 215 pruebas (control único en la barra, contraer a iconos, preferencia antigua y móvil).

### Corregido — Issue 03: hallazgos de la revisión de seguridad y de QA

- **Argon2id** se calcula sin retener conexión ni bloqueo (inicio de sesión en tres fases) y con un máximo de 4 cálculos simultáneos. Sin turno en 1 s, la API responde `503` y no cuenta el intento, en lugar de bloquear los hilos del servidor.
- **Intentos de inicio de sesión:** guardan la huella SHA-256 del identificador, no el texto.
- **Datos sensibles fuera de los mensajes:** el motor oculta los parámetros SQL en los errores, y el sembrado solo informa del tipo de error.
- **Sesiones:**
  - las respuestas correctas de `/sesion` llevan `Cache-Control: no-store`;
  - iniciar sesión de nuevo revoca la sesión anterior del navegador;
  - un JSON mal formado devuelve `campo: "solicitud"`.
- **Frontend:**
  - una respuesta obsoleta de `GET /sesion` ya no restaura el token CSRF de una sesión cerrada;
  - un `401` de una petición lanzada con una sesión anterior ya no cierra la sesión nueva;
  - la fase de la sesión se sincroniza en la fase de layout, así que un foco inmediato ya no se ignora.

### Cambiado — Issue 03

- `docker-compose.yml` exige `SIRA_ADMIN_CONTRASENA` y añade las variables de sesión e intentos (documentadas en `.env.example` y `README.md`).
- El `Dockerfile` del backend siembra la cuenta entre las migraciones y uvicorn.

### Añadido — Issue 02: Interfaz y navegación

- Diseño "albarán de almacén", elaborado con la skill `frontend-design` y aprobado por la dirección: tokens de color, tipografía Bahnschrift (DIN) sin fuentes descargadas y pestaña activa del menú unida a la hoja de trabajo. Documentado en `specs/interfaz.md`.
- Layout principal con menú lateral, encabezado con campana, enlace "Saltar al contenido" y estado de los servicios (consume `GET /api/v1/salud`). En pantallas de menos de 960 px, el menú pasa a panel lateral con foco gestionado y cierre con Esc.
- Rutas con React Router para los 7 módulos del PRD §11 (`/dashboard`, `/productos`, `/proveedores`, `/entradas`, `/facturas`, `/reportes`, `/auditoria`), con redirección desde `/`, página no encontrada y título de documento por módulo. Mientras un módulo no esté implementado, muestra un estado vacío sin datos de ejemplo.
- Componentes reutilizables en `src/components/ui/`: `Boton`, `EnlaceBoton`, `EncabezadoPagina`, `Tabla`, `Paginacion`, `BarraFiltros`, `Campo` (`EntradaTexto`, `Selector`, `AreaTexto`), `Modal`, `DialogoConfirmacion`, avisos (`ProveedorAvisos` / `useAvisos`), `Alerta`, `EstadoVacio`, `IndicadorCarga`, `Insignia` y `Campana`.
- Campana de alertas preparada para la lista real de la issue 08. Hoy no muestra contador ni alertas inventadas.
- Catálogo de componentes solo para desarrollo en `/desarrollo/componentes`, excluido de la compilación de producción.
- Pruebas del frontend con Vitest + Testing Library + jsdom (`npm test`): 117 pruebas de navegación, menú lateral plegable, menú móvil, campana, modales, avisos, tabla, paginación, filtros, formulario y estado de servicios.
- Accesibilidad: enlace de salto, foco al contenido al navegar, menú móvil modal con foco gestionado, foco visible en Alto contraste de Windows, botones que no pierden el foco al bloquearse y avisos que detienen su plazo con el puntero o el foco encima.
- Dependencias aprobadas por la dirección: `react-router`, `lucide-react`; de desarrollo: `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event` y `@testing-library/jest-dom`.

### Cambiado — Issue 02

- La pantalla temporal "Estado de los servicios" de la issue 01 se reemplaza por el layout. El estado de los servicios pasa al pie del menú lateral.
- `src/index.css` se reemplaza por `src/styles/tokens.css` y `src/styles/base.css`.

### Cambiado — Issue 02: rediseño sobrio y menú lateral plegable (segunda pasada con la skill `frontend-design`)

- Menú lateral plegable en escritorio, con tres estados: expandido (240 px), contraído (64 px, solo iconos con el nombre del módulo como tooltip) y oculto (la hoja de trabajo usa todo el ancho). Controles accesibles: "Contraer menú" / "Expandir menú" en la cabecera del menú y "Ocultar menú" / "Mostrar menú" en la barra superior, con `aria-expanded` y `aria-controls`. El contenido se ajusta con una transición de rejilla de 200 ms, que se anula con `prefers-reduced-motion`.
- La preferencia del menú se conserva al recargar (`localStorage`, clave `sira.preferencias.menu`). En móvil el menú sigue siendo un panel superpuesto y la preferencia de escritorio se mantiene guardada.
- Tooltips accesibles: aparecen al pasar el puntero y al enfocar con el teclado, se pueden recorrer con el puntero y se ocultan con Esc (WCAG 1.4.13).
- Paleta más sobria (mismos materiales del almacén, menos saturados) con contraste AA verificado, escala tipográfica 12–28 px, radios jerarquizados (4 px en controles, 6 px en tarjetas y tablas, 8 px en la hoja) y sombra solo en lo que flota (modal, campana, avisos, tooltips). Se elimina la sombra dura.
- Tablas, botones, campos, filtros, encabezados, alertas, modales, avisos, campana, insignias y paginación rediseñados con controles de 36 px, filas de 44 px, cabeceras de tabla en papel tenue y bordes de 1 px.
- Componentes nuevos: `BotonIcono`, `Tarjeta`, tooltip (`Tooltip.module.css` + `useTooltipDescartable`) y hook `usePreferenciaMenu`. `EstadoServicios` admite el modo `compacto`. Las páginas de módulo y la 404 presentan su estado vacío dentro de una `Tarjeta`.
- Sin cambios de funcionalidad, rutas ni datos: los módulos siguen sin datos simulados.

### Cambiado — Issue 02: paleta "tinta azul calco" (más colorido y premium, a pedido de la dirección)

- Menú lateral en azul tinta `#14234A`; la pestaña activa de papel se une a la hoja con más contraste. Dentro del menú, los tokens neutros se redefinen para que botones y estado de servicios se adapten solos.
- Azul de acción más vivo (`#2952C4`), neutros enfriados hacia el azul, cabeceras de tabla en azul calco tenue y fondo azul tenue en el icono de los estados vacíos.
- Cinta amarilla de señalización en la marca SIRA y anillo de foco amarillo dentro del menú.
- `EncabezadoPagina` admite `icono`: las páginas de módulo muestran el sello del módulo (su icono del menú sobre tinta). El estado vacío de los módulos pendientes usa un icono de obra en curso.
- Todos los pares de texto mantienen contraste AA (tabla en `specs/interfaz.md`). Sin degradados.

### Añadido — Issue 01: Configuración inicial y base de datos

- Docker Compose con los servicios `frontend`, `backend`, `db` y `mcp`, healthchecks, puertos publicados solo en `127.0.0.1` y volúmenes persistentes `pgdata` y `archivos`.
- `.env.example` con las variables necesarias y sin valores reales.
- Backend FastAPI (Python 3.12) con configuración por variables de entorno, SQLAlchemy 2.1, psycopg 3 y Alembic. Las migraciones se aplican al arrancar el contenedor.
- Modelo de datos completo del PRD §9 (13 tablas) en la migración `c22c215cf9d6`, con claves foráneas, unicidades, índices y restricciones `CHECK` en PostgreSQL. Incluye un índice único parcial para facturas registradas y un libro mayor de inventario con saldo y signo verificados por el motor.
- Precisión decimal aprobada por la dirección: cantidades y costos unitarios `NUMERIC(14,4)`, importes `NUMERIC(14,2)` y factores de conversión `NUMERIC(14,6)`.
- Endpoint `GET /api/v1/salud`, que informa el estado de PostgreSQL, la revisión de migración y el volumen de archivos.
- Frontend React + TypeScript (Vite, `strict`) servido por nginx, con proxy `/api`. La pantalla temporal "Estado de los servicios" usa datos reales del endpoint de salud.
- Estructura del servidor MCP (SDK `mcp` 2.3, HTTP streamable, `sira-mcp`) con protección de cabecera `Host`, todavía sin herramientas registradas.
- Redes internas aisladas (`datos`, `ia`, `web`): el MCP y el frontend no alcanzan PostgreSQL.
- Pruebas: 49 del backend contra PostgreSQL real (configuración, migraciones, sincronía modelo-migración, restricciones y salud) y 3 del servidor MCP.
- Documentación: `README.md`, `specs/architecture.md`, `specs/data-model.md`, `specs/api.md`, `specs/acceptance-criteria.md` y `skills/crear-migracion.md`.

### Cambiado — Issue 01: revisión de arquitectura (skill `architecture-patterns`)

- La verificación de salud pasa a `services/salud.py`; el router solo traduce a HTTP y recibe la configuración por `Depends`.
- El motor de base de datos se crea de forma diferida, sin efectos al importar.
- `models/enums.py` queda en Python puro; `columna_enum` pasa a `db/base.py`.
- Nueva prueba `test_arquitectura.py`, que verifica la regla de dependencias entre capas, y pruebas de salud con base de datos caída. En total, 58 pruebas del backend.
