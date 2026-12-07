# Criterios de aceptación — SIRA

Referencia global: casos CP-01 a CP-24 (PRD §14). Cada issue registra aquí sus criterios, cómo se verificaron y la evidencia real obtenida.

## Issue 01 — Configuración inicial y base de datos

Verificado el 2026-12-07 en Windows 11, Docker 29.6.1, Docker Compose v5.2.0.

| Criterio | Verificación | Resultado |
|---|---|---|
| Los servicios se ejecutan mediante Docker Compose | `docker compose up -d --build --wait` levanta `db`, `backend`, `mcp` y `frontend`; `docker compose ps` los muestra `healthy` | Cumplido |
| Existe comunicación entre frontend, backend y PostgreSQL | `GET http://127.0.0.1:8080/api/v1/salud` (navegador → nginx → FastAPI → PostgreSQL) responde `200` con `base_datos: ok`. En el navegador, la pantalla "Estado de los servicios" muestra *Conectado* en API, base de datos y archivos. Con el backend detenido muestra *Con error* y el mensaje en español; al reintentar con el backend activo se recupera | Cumplido |
| Las migraciones se ejecutan correctamente | El log del backend muestra `Running upgrade -> c22c215cf9d6`. `\dt` lista las 13 tablas del PRD más `alembic_version`. En el segundo arranque no reaplica nada. Pruebas automatizadas: upgrade, downgrade a `base`, upgrade otra vez y `alembic check` sin diferencias | Cumplido |
| Los datos persisten al reiniciar los contenedores (CP-20) | Se insertó la categoría `VERIFICACION-PERSISTENCIA-ISSUE-01` y el archivo `verificacion-persistencia.txt` en el volumen `archivos`. Tras `docker compose down` (sin `-v`) y `docker compose up -d`, la fila conserva su `id` y `creado_en`, y el archivo conserva su contenido | Cumplido |

Comprobaciones adicionales:

- Restricciones en el motor: PostgreSQL rechaza existencias negativas (`ck_producto_existencias_no_negativas`), facturas registradas duplicadas, saldos de movimiento inconsistentes, signos inválidos por tipo, dobles reversiones y estados fuera de dominio, así como salidas y ajustes sin motivo, reversiones sin referencia e importes negativos (40 pruebas en `backend/tests/test_restricciones.py`).
- Aislamiento de redes: desde los contenedores `mcp` y `frontend`, el nombre `db` no se resuelve.
- Comunicación backend → MCP por la red interna: el handshake MCP `initialize` a `http://mcp:8001/mcp` responde `200` e identifica `sira-mcp`. El contenedor `mcp` no tiene variables de conexión a la base de datos.
- Fallo del backend: nginx responde `502` en unos 4 s (antes esperaba 60 s), y tras recrear el backend con otra IP la comunicación se restablece sin reiniciar el frontend.

Pruebas automatizadas (última ejecución, 2026-12-07):

| Conjunto | Comando | Resultado |
|---|---|---|
| Backend contra PostgreSQL 17 (`sira_test`) | `pytest` | 58 aprobadas, 0 fallidas (incluye 7 de arquitectura). Un aviso de deprecación de Starlette sobre `httpx` en `TestClient` |
| Servidor MCP | `pytest` | 3 aprobadas, 0 fallidas |
| Frontend | `npm run typecheck`, `npm run lint`, `npm run build` | Sin errores ni advertencias |

Las pruebas automatizadas del frontend (componentes) se definen en la issue 02, según AGENTS §10 (ver abajo).

## Issue 02 — Interfaz y navegación

Verificado el 2026-12-07 en Windows 11, en el navegador integrado de Claude Code (Chromium): servidor de desarrollo de Vite en `localhost:5173` y compilación de producción servida por nginx en Docker (`127.0.0.1:8080`). Diseño: `specs/interfaz.md`.

| Criterio (issue #2) | Verificación | Resultado |
|---|---|---|
| La navegación funciona correctamente | El menú muestra los 7 módulos del PRD §11 en orden. `/` redirige a `/dashboard`, cada ruta muestra su título y cambia el título de la pestaña (`<Módulo> \| SIRA`), y solo el enlace actual lleva `aria-current="page"`. Una ruta desconocida muestra "Página no encontrada" sin módulo activo. En producción, nginx responde `200` en los enlaces profundos (`/productos`, `/auditoria`, rutas inexistentes) y React Router resuelve la página. Al navegar con el teclado, el foco pasa a `main#contenido`, sin anillo sobre la hoja. La redirección inicial no mueve el foco. Pruebas en `RutasApp.test.tsx` y `LayoutPrincipal.test.tsx` | Cumplido |
| La interfaz mantiene una identidad visual consistente | Los tokens "albarán de almacén" (`styles/tokens.css`) se usan en todos los componentes. La pestaña activa del menú se une a la hoja (expandido y contraído) y los radios siguen una jerarquía (4 px en controles, 6 px en tarjetas y tablas, 8 px en hoja y modales). La sombra se reserva para lo que flota. Con la paleta "tinta azul calco" (menú lateral en azul tinta) se volvieron a revisar escritorio expandido y contraído, catálogo de componentes y panel móvil; todos los pares de texto cumplen AA. Tras el rediseño sobrio se revisaron con capturas los 7 módulos y la 404 a 1280 × 800, 1024 × 768, 768 × 1024 y 375 × 812: en todos, `h1` de 28 px, contenido en `Tarjeta`, un único enlace activo y sin desbordamiento horizontal | Cumplido |
| Todos los textos están en español | La revisión de código independiente comprobó todas las cadenas visibles y los `aria-label` (0 hallazgos). `index.html` tiene `lang="es"`. Las pruebas consultan la interfaz por sus textos en español | Cumplido |
| Los componentes son reutilizables | 15 archivos de componentes en `src/components/ui/` (18 componentes, contando `EntradaTexto`, `Selector` y `AreaTexto` de `Campo`) y 3 de layout, con props tipadas y sin datos de dominio fijos. Se revisaron uno a uno en el catálogo de desarrollo (`/desarrollo/componentes`), que no llega a producción: no aparece en los recursos publicados por nginx y la ruta muestra "Página no encontrada" | Cumplido |
| Menú lateral plegable (mejora de diseño solicitada por la dirección) | En escritorio: "Contraer menú" lo reduce a 64 px con solo iconos; cada enlace conserva su nombre accesible y lo muestra como tooltip al pasar el puntero o al enfocar con el teclado; Esc oculta el tooltip. "Ocultar menú" lo deja en 0 px e inerte, la hoja ocupa todo el ancho y el foco permanece en "Mostrar menú". La preferencia sobrevive a una recarga completa, en desarrollo y en producción. En móvil se ignora y el panel superpuesto se abre siempre expandido. Pruebas en `LayoutPrincipal.test.tsx` y `usePreferenciaMenu.test.ts`, comprobadas por mutación.<br>**Cambio en la issue 03 (decisión de la dirección):** queda un solo control, "Contraer menú" / "Expandir menú" en la barra superior, que alterna entre completo y solo iconos; se retiraron el estado oculto y el botón de la cabecera del menú | Cumplido |
| No existen errores de navegación ni visualización | La consola del navegador no registró errores en la compilación de producción. Se verificaron en el navegador los estados de carga, vacío y error de la tabla, los avisos de éxito (desaparece a los 5 s) y de error (permanece), el diálogo de confirmación (foco inicial en "Cancelar", estado de carga, aviso final y foco devuelto al disparador) y el menú móvil (foco, Esc, inerte). Se hizo una prueba específica en Chromium: dos Esc durante "Desactivar producto" no cierran el diálogo | Cumplido |

Tareas de la issue cubiertas: layout general, menú lateral, rutas de módulos, componentes reutilizables (tablas, formularios, filtros y modales), campana de notificaciones, mensajes de confirmación y error, indicadores de carga y adaptación a pantallas de menos de 960 px.

Sin datos simulados (AGENTS §1.3): los módulos no implementados muestran "Este módulo todavía no está disponible" junto con lo que podrán hacer. La campana recibe `alertas={null}` hasta que exista `GET /alertas` (issue 08) y no muestra contador. El estado de servicios consume `GET /api/v1/salud` real.

Pruebas automatizadas (última ejecución, 2026-12-07):

| Conjunto | Comando | Resultado |
|---|---|---|
| Frontend (Vitest 5 + Testing Library + jsdom) | `npm test` | 15 archivos, 117 pruebas aprobadas, 0 fallidas |
| Frontend | `npm run typecheck`, `npm run lint`, `npm run build` | Sin errores. Paquete de 285,61 kB (91,29 kB con gzip) y CSS de 19,74 kB (4,66 kB con gzip) |
| Docker Compose | `docker compose up -d --build --wait` | Los 4 servicios `healthy`; `GET /api/v1/salud` a través de nginx → `200` |

Las pruebas que cubren las correcciones de la revisión se comprobaron por mutación: al revertir el cierre del menú al pasar a escritorio, o la exclusión de las redirecciones al mover el foco, la prueba correspondiente falla.

Limitaciones conocidas de las pruebas en jsdom: no reproduce el bloqueo real de `inert` ni el foco nativo de `showModal()`. Ambos se verificaron en el navegador.


## Issue 03 — Autenticación y seguridad

Verificado el 2026-12-07 en Windows 11:

- **Docker Compose:** API en `127.0.0.1:8000` y la aplicación servida por nginx en `127.0.0.1:8080`.
- **Navegador:** el integrado de Claude Code (Chromium), en desarrollo (`localhost:5173`) y en producción (`127.0.0.1:8080`).
- **PostgreSQL:** consultas con `docker compose exec db psql`.

La contraseña de la cuenta se generó al azar en el `.env` local y no aparece en ninguna evidencia.

| Criterio (issue #3) | Verificación | Resultado |
|---|---|---|
| Las credenciales válidas permiten acceder al sistema | **curl (8000 y 8080):** `POST /api/v1/sesion` → `200` con la cookie `sira_sesion` (`HttpOnly`, `SameSite=Strict`, `Path=/api`, `Max-Age=28800`); `GET /sesion` con la cookie → `200`.<br>**Navegador:** el inicio de sesión lleva a la ruta que se había pedido y la cookie no es accesible desde JavaScript.<br>**PostgreSQL:** fila en `sesion` con `hash_token` de 64 caracteres y una duración de `08:00:00`.<br>**Pruebas:** `test_credenciales_validas_inician_sesion_con_cookie_segura` y, en el frontend, el acceso a los 7 módulos | Cumplido |
| Las credenciales incorrectas son rechazadas | **curl:** `401` con "Usuario o contraseña incorrectos.", el mismo mensaje con usuario inexistente o cuenta inactiva.<br>**Navegador:** el mensaje aparece en el formulario.<br>**Límite de intentos:** tras 5 fallos en 15 minutos responde `429` con `Retry-After`; un acierto reinicia el conteo. Con 8 peticiones simultáneas quedan exactamente 5 fallos y 3 bloqueos.<br>**PostgreSQL:** `intento_inicio_sesion` guarda solo la huella SHA-256 del identificador | Cumplido |
| Las rutas privadas requieren autenticación | **Backend:** sin sesión, todo endpoint privado responde `401`. Una prueba recorre el esquema OpenAPI y otra comprueba que el router privado exige la dependencia de sesión; quitarla la hace fallar (mutación). Las peticiones con efectos sin `X-CSRF-Token` responden `403`.<br>**Frontend:** sin sesión, los 7 módulos, `/`, una ruta inexistente y `/desarrollo/componentes` llevan a `/iniciar-sesion`. Si `GET /sesion` falla por red o con 5xx, aparece "Reintentar" en vez de mandar al login.<br>**Expiración:** a los 30 minutos de inactividad y a las 8 horas, simulada con un reloj sustituible | Cumplido |
| El cierre de sesión invalida el acceso | **curl:** `DELETE /sesion` sin token CSRF → `403`, con token → `204`; la misma cookie vuelve a dar `401`.<br>**PostgreSQL:** `revocada_en` queda informada.<br>**Navegador:** aparece "Cerraste sesión." y una ruta privada vuelve a pedir el inicio de sesión.<br>**Pruebas:** un `GET /sesion` obsoleto que llega después de cerrar sesión no reabre el acceso ni restaura el token CSRF. Iniciar sesión de nuevo revoca la sesión anterior del navegador | Cumplido |
| Las contraseñas no se almacenan en texto plano | **PostgreSQL:** `cuenta_acceso.hash_contrasena` empieza por `$argon2id$v=19$m=65536,t=3,p=4$` (97 caracteres).<br>**Pruebas:** comprueban que la contraseña no aparece en la cuenta ni en los intentos (aunque se escriba en el campo de usuario). El motor oculta los parámetros SQL en los errores y el sembrado no registra la contraseña | Cumplido |

**Tareas de la issue cubiertas:**

- pantalla de inicio de sesión (diseñada con `frontend-design`);
- cuenta administrativa sembrada desde variables de entorno;
- inicio y cierre de sesión;
- hash Argon2id;
- validación y expiración de sesiones;
- rutas privadas del frontend y endpoints del backend protegidos;
- límite de intentos.

**Pantalla de inicio de sesión independiente** (segunda pasada, a pedido de la dirección):

- **En producción (`127.0.0.1:8080`, 1280 × 800), con el diseño vigente "portada institucional":**
  - sin sesión, `/reportes` lleva a `/iniciar-sesion`, sin `nav` ni `header` y con un solo `main`;
  - un usuario ficticio muestra "Usuario o contraseña incorrectos.";
  - al iniciar sesión con la cuenta local, vuelve a `/reportes` con el menú lateral, la barra superior y la campana;
  - "Cerrar sesión" muestra "Cerraste sesión." en la portada, y `/dashboard` vuelve a pedir el inicio de sesión;
  - en PostgreSQL, la última fila de `sesion` (`id` 4) tiene `revocada_en` informado.
- **Consola:** solo los `401` esperados de `GET /sesion` sin sesión.

**Fuera de alcance**, por la restricción de la issue: gestión de usuarios, registro público, roles y permisos.

**Pruebas automatizadas (última ejecución, 2026-12-07):**

| Conjunto | Comando | Resultado |
|---|---|---|
| Backend (pytest contra PostgreSQL `sira_test`) | `pytest -q` | 108 aprobadas, 0 fallidas (1 aviso de Starlette sobre `httpx`) |
| Frontend (Vitest + Testing Library + jsdom) | `npm test` | 22 archivos y 215 pruebas aprobadas, 0 fallidas, con la portada institucional (3 ejecuciones seguidas). Antes del rediseño, 211 pruebas pasaron 8 veces seguidas |
| Frontend | `npm run typecheck`, `npm run lint`, `npm run build` | Sin errores. JS de 300,16 kB (95,47 kB con gzip) y CSS de 27,59 kB (6,09 kB con gzip) |
| Docker Compose | `docker compose up -d --build` y la prueba con curl a través de nginx | Backend `healthy`. Sin sesión `401`, credenciales incorrectas `401`, inicio de sesión `200`, consulta `200`, cierre `204` y después `401` |

Las correcciones de la revisión de seguridad se comprobaron por mutación:

- router privado abierto;
- intento no borrado cuando no hay turno para Argon2id;
- `401` obsoleto que borraba el token nuevo;
- verificación de CSRF, revocación, inactividad y límite de intentos.

Al revertir cualquiera de ellas, falla al menos una prueba.
