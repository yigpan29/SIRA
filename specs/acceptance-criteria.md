# Criterios de aceptación — SIRA

Referencia global: casos CP-01 a CP-24 (PRD §14). Cada issue registra aquí sus criterios, cómo se verificaron y la evidencia real obtenida.

## Actualización — Reportes independientes (issues 06 y 08, 2026-12-14)

Decisión de la dirección: cuatro reportes —Inventario, Entradas de inventario, Facturas y Variaciones de costos— y las capturas manuales con número continúan siendo facturas aunque no tengan adjunto. Esta sección sustituye las condiciones históricas de tres reportes y de canceladas dentro del reporte de Facturas.

- Entradas incluye todos los estados y ambos orígenes; filtros combinables de proveedor, producto, origen, estado y fecha de registro, orden por fecha y paginación. Una coincidencia de producto no duplica una entrada.
- Facturas solo incluye documentos confirmados o revertidos; una entrada manual sin factura queda fuera del módulo y del reporte. Una captura manual numerada sin adjunto sigue apareciendo.
- PDF y Excel de los cuatro reportes conservan los filtros y exportan todos los resultados, no solo la página visible. Las fechas de Entradas y Variaciones usan la zona local y un rango semiabierto; Facturas usa fechas impresas inclusivas.
- La pantalla de Entradas tiene una pestaña Canceladas, donde se verificaron las dos entradas existentes.

Validación ejecutada: **127 pruebas backend aprobadas**, **42 pruebas frontend aprobadas**, más una repetición del caso de entradas ampliado con carga por factura (**1 aprobada**). Tipado, lint y compilación correctos; persiste la advertencia de tamaño del paquete JS. No se ejecutó la suite completa del proyecto. [Extractos reales](evidencias/issue-08-reportes/pruebas.txt).

Docker reconstruido y servicios verificados. Navegador: las cuatro pestañas conservan el diseño; Entradas muestra **22** registros y Facturas **17**, incluido T-00981. Las entradas manuales sin factura 13, 14 y 16 figuran solo como entradas. [Consulta SQL](evidencias/issue-08-reportes/consulta.txt), [ocho rutas de reportes y exportación](evidencias/issue-08-reportes/rutas.txt). Revisión humana final pendiente. Sin commits ni push.

Las secciones siguientes conservan la evidencia y el alcance de sus fechas originales.

## Consolidación final — Issue 10 (2026-12-13)

Revisión documental posterior: se comprobó por generación de OpenAPI desde el código
local que las 51 operaciones coinciden con `rutas.txt` (0 diferencias tras normalizar
espacios). No se volvieron a ejecutar las suites: los resultados siguientes conservan
su ejecución y código de origen. Solo cambió documentación desde ese código.

La revisión detectó dos discrepancias normativas que requieren decisión humana:
segunda lectura selectiva automática dentro de `procesar` frente a RNF-13 / AGENTS §5,
y propuesta promocional por descuento frente al texto vigente de RN-16. Los detalles
están en [reglas de negocio](business-rules.md). La existencia de pruebas aprobadas
no resuelve estas discrepancias ni permite declarar cumplimiento íntegro del PRD.

Código probado: `9c95e8a`, sin cambios funcionales durante la consolidación.
Los resultados de las secciones históricas describen sus cortes; la tabla siguiente
es el resultado nuevo del árbol final, no una suma de ejecuciones anteriores.

| Comprobación ejecutada | Resultado real | Salida conservada |
|---|---|---|
| Backend completo, PostgreSQL real, base `sira_entrega_test` | **845 passed in 425.82s** | [backend.txt](evidencias/issue-10/backend.txt) |
| Frontend completo, un trabajador | **611 passed**, 55 archivos | [frontend.txt](evidencias/issue-10/frontend.txt) |
| MCP, sin llamadas reales a OpenAI | **26 passed in 19.14s** | [mcp.txt](evidencias/issue-10/mcp.txt) |
| TypeScript, oxlint y Vite build | Correctos; advertencia de paquete JS mayor a 500 kB | [frontend-estatico.txt](evidencias/issue-10/frontend-estatico.txt) |
| Rutas expuestas | 51 operaciones OpenAPI, sin reversión | [rutas.txt](evidencias/issue-10/rutas.txt) |
| Inventario y documentos actuales | 0 saldos sin conciliar; 8 hashes de documentos válidos | [inspección](evidencias/issue-10/inspeccion-local.json) |
| Restauración conjunta en destinos aislados | 46 productos, 20 facturas, 8 archivos, 594 eventos; hashes restaurados idénticos | [inspección](evidencias/issue-10/inspeccion-local.json), procedimiento en [entrega](entrega.md) |

Los dos fallos de espera observados en una corrida previa de frontend no aparecen
en esta ejecución completa con un trabajador. No se modificaron sus pruebas.

### Matriz global CP-01–CP-24

Numeración conforme al PRD §14; los nombres de archivo son de `backend/tests/`.
"Automatizado" significa API/reglas con PostgreSQL o interfaz de componentes, no E2E
de navegador ni una llamada real al proveedor de IA.

| CP | Cobertura disponible | Estado y límite |
|---|---|---|
| 01 | `test_autenticacion_api.py`, seguridad y reglas | Automatizado: sesión válida/inválida y revocación |
| 02 | `test_entradas_api.py`, contrato y extractor MCP | Automatizado con doble; lectura real histórica en issue 05, sin repetir aquí |
| 03 | `test_entradas_api.py`, suite MCP | Automatizado: errores, ilegibilidad y recuperación manual |
| 04 | `test_confirmacion_api.py` | Automatizado: asociaciones y propuestas de altas al confirmar |
| 05 | `test_confirmacion_api.py` | Automatizado: exclusión sin movimientos/costos |
| 06 | `test_confirmacion_api.py` | Automatizado: idempotencia y concurrencia |
| 07 | `test_confirmacion_api.py` | Automatizado: fallo y rollback de operaciones |
| 08 | `test_costos.py`, confirmación | Automatizado: diferencia y variación normal |
| 09 | `test_costos.py`, confirmación | Automatizado: promoción no reemplaza habitual |
| 10 | `test_costos.py`, `test_historial_costos_api.py` | Automatizado: sin porcentaje inventado |
| 11 | `test_costos.py`, confirmación | Automatizado: conversión a unidad base |
| 12 | `test_reorden.py`, `test_alertas.py` | Automatizado: umbral y alerta |
| 13 | `test_alertas.py`, inventario | Automatizado: agotado sin alerta duplicada |
| 14 | `test_alertas.py`, dashboard | Automatizado: reposición resuelve alerta |
| 15 | `test_inventario.py`, productos API | Automatizado: rechazo de salida superior al saldo |
| 16 | `test_alertas.py`, `test_dashboard_api.py` | Automatizado: desactivado sin alerta |
| 17 | `test_productos_api.py`, `test_facturas_api.py` | Automatizado: filtros por proveedor |
| 18 | `test_facturas_api.py`, `test_entradas_api.py` | Automatizado: documento y sesión |
| 19 | `test_reportes_api.py`, `test_dashboard_api.py` | Automatizado; conciliación SQL real adicional en este corte |
| 20 | Evidencia manual histórica de issue 01; reinicio de backend/frontend en el respaldo actual | No se repitió down/up de todos los contenedores en issue 10 |
| 21 | `test_confirmacion_api.py`, entradas API | Automatizado: cancelación sin efectos en inventario/costos |
| 22 | `test_auditoria_api.py`, `test_inventario.py` | Automatizado: actor, motivo y antes/después |
| 23 | Sin endpoint de reversión | No aplica: RF-35 complementario no implementado |
| 24 | `test_exportaciones_api.py` y botón de exportación | Automatizado: PDF/Excel válidos y filtros |

RF-01–34 y RF-36–51 tienen implementación y cobertura en las secciones por módulo.
RF-35 es la exclusión complementaria declarada; RF-44 usa historial filtrable por
proveedor y RF-48 exporta los cuatro reportes. RF-06 conserva la adaptación visual
pedida por dirección (agotados separados del gráfico), documentada en [outcome](outcome.md).

### Requisitos no funcionales y límites de aceptación

| RNF | Evidencia / pendiente |
|---|---|
| 01 | Volúmenes y prueba histórica de persistencia; respaldo/restauración actual comprobados |
| 02–04 | Suites de autenticación, CSRF, secretos por entorno y archivos validadas; no equivale a auditoría externa de seguridad |
| 05 | Aviso de envío a OpenAI y logs sin documentos; política de retención para uso real pendiente de dirección |
| 06 | Pruebas de restricciones, transacciones, concurrencia e idempotencia aprobadas |
| 07 | Errores simulados de IA y registro manual probado; no se realizó desconexión física de internet |
| 08 | Paginación implementada; objetivo menor a 2 s sin medición consolidada |
| 09 | Componentes y validaciones en español; evidencia móvil histórica. Revisión visual autenticada final pendiente |
| 10 | Tipado, pruebas de capas, migraciones y correspondencia de modelos aprobados |
| 11 | Restauración SQL/documentos y hashes aprobados; segundo despliegue completo desde el respaldo pendiente |
| 12 | Errores manejados, auditoría y pruebas de reintentos; sin nueva llamada de pago en este corte |
| 13 | El procesamiento inicial exige acción explícita, pero puede iniciar una segunda lectura selectiva interna; conformidad pendiente de decisión humana |

No existe suite E2E automatizada de navegador ni medición comparativa de tiempo
manual/asistido. La revisión humana y la trazabilidad de PR pendientes impiden
declarar toda la Definition of Done académica cumplida; ver [entrega](entrega.md).

## Issue 09 — Verificación de la consulta de auditoría (2026-12-13)

- RF-49 a RF-51 / CP-22: `test_auditoria_reglas.py`, `test_auditoria_api.py` y
  `test_arquitectura.py`: **37 passed in 21.13s**, contra PostgreSQL en una base
  separada `sira_auditoria_test`. Incluye filtros, detalle, sesión, rechazo de escritura
  por API y rechazo de `UPDATE`/`DELETE` en PostgreSQL.
- Frontend de auditoría: **13 pruebas aprobadas, 2 archivos**. El detalle destaca
  existencias modificadas y mantiene el motivo visible sin marcarlo como cambio.
  Tipado, lint y compilación correctos; Vite avisa del tamaño del paquete JavaScript.
- API local reconstruida, con sesión: la salida del evento **776** conserva existencias
  **40.0000 → 4.0000** y cuenta **1** campo modificado; motivo y cantidad no se marcan.
  Un alta de producto cuenta **0** modificaciones. La búsqueda `²` responde **200**
  con **0** resultados. Consulta directa a PostgreSQL confirma el disparador
  `trg_auditoria_solo_lectura`.
- Navegador sin sesión: `/auditoria` redirige a iniciar sesión. Revisión visual
  autenticada y revisión humana: pendientes.
- Regresión completa del frontend: **609 aprobadas, 2 fallidas de 611**; los fallos
  esperan contenido en `PaginaEntradas.test.tsx` y `PaginaProductos.test.tsx`.
  Reejecutados ambos archivos con un trabajador: **39 aprobadas**.
- Regresión completa del backend: **844 passed in 462.31s**, contra PostgreSQL
  en `sira_test`. La corrección final de búsqueda se verificó además en las
  **37 pruebas** del módulo y mediante la API local reconstruida.
- Estado al ejecutar aquella revisión: pendiente de cierre. En el corte de issue 10,
  GitHub muestra la #9 cerrada y el PR #18 integrado; no constan revisiones formales
  publicadas. Esa integración no sustituye evidencia de revisión humana.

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

## Issue 04 — Gestión de productos y proveedores

Verificado el 2026-12-08 en Windows 11:

- **Docker Compose:** contenedores reconstruidos con `docker compose up -d --build --wait frontend backend`; migración en `4a33f3ae224e (head)`.
- **Navegador:** el integrado de Claude Code (Chromium), contra la aplicación servida por nginx en `127.0.0.1:8080`.
- **PostgreSQL:** consultas con `docker compose exec db psql`.

La sesión del navegador se abrió con la cuenta del `.env` local sin que la contraseña aparezca en ninguna evidencia. Todos los datos de la verificación son ficticios: categoría "Cementos", unidad "Saco", proveedor "Distribuidora Ficticia del Istmo" y producto `CEM-001`.

| Criterio (issue #4) | Verificación | Resultado |
|---|---|---|
| Los registros se almacenan en PostgreSQL | **Navegador:** se crearon desde la interfaz la categoría, la unidad, el proveedor y el producto `CEM-001` (con código de proveedor `DFI-CG42` y existencias iniciales 25.5); al recargar, los datos vienen de la API.<br>**PostgreSQL:** las filas están en `categoria`, `unidad_medida`, `proveedor`, `producto`, `producto_proveedor` y `movimiento_inventario`.<br>**Pruebas:** CRUD de productos, proveedores y catálogos contra `sira_test` | Cumplido |
| No se permiten códigos internos duplicados | **API:** `POST /productos` con `" Cem-001 "` → `409` "Ya existe un producto con el código interno «CEM-001»." (se normaliza a mayúsculas y sin espacios).<br>**Navegador:** "cementos" como segunda categoría → "Ya existe la categoría «cementos»." (índice único sin distinguir mayúsculas).<br>**Pruebas:** duplicado en alta y en edición, código de proveedor repetido, y la carrera entre dos altas simultáneas que traduce el `IntegrityError` al mismo `409`. Por mutación, la comprobación previa del servicio se verifica capturando el SQL: no se intenta ningún `INSERT` | Cumplido |
| No se permiten existencias negativas | **Navegador:** una salida de 30 sobre 25.5 muestra "No alcanzan" y "La salida supera las existencias registradas (25.5 sco)." sin enviar nada.<br>**API:** salida de 9 sobre 8 → `409` "La salida supera las existencias registradas (8). No se aplicó ningún cambio."; una cantidad negativa → `422` solo con el error de `cantidad`.<br>**PostgreSQL:** `ck_producto_existencias_no_negativas CHECK ((existencias >= 0))`.<br>**Pruebas:** CP-15 en el servicio y en la API, y 12 salidas simultáneas sobre 5 existencias (solo se aplican las que caben). Quitar la regla del servicio hace que el `CHECK` rechace y la API devuelva `500`: la mutación se detecta | Cumplido |
| Las salidas y ajustes actualizan las existencias | **Navegador:** salida de 5.5 (25.5 → 20) y ajuste por conteo físico a 8 (diferencia −12). La ficha pasa a "8 saco" con la insignia "Por reabastecer" (punto de reorden 10).<br>**PostgreSQL:** `producto.existencias = 8.0000` y Σ `movimiento_inventario.cantidad = 8.0000`.<br>**Pruebas:** reconciliación del libro mayor tras secuencias mixtas, y una salida que espera el `FOR UPDATE` de otra transacción. Quitar `with_for_update()` hace fallar dos pruebas | Cumplido |
| Los movimientos mantienen su trazabilidad | **Navegador:** el historial muestra fecha, tipo, cantidad con signo, saldo y motivo de los tres movimientos (existencias iniciales +25.5, salida −5.5, ajuste −12).<br>**PostgreSQL:** `auditoria` registró `CATEGORIA_CREADA`, `UNIDAD_CREADA`, `PROVEEDOR_CREADO`, `PRODUCTO_CREADO`, `EXISTENCIAS_INICIALES`, `SALIDA_REGISTRADA` y `AJUSTE_REGISTRADO`, cada uno en la transacción de su operación.<br>**Pruebas:** si la operación falla, la auditoría tampoco queda escrita | Cumplido |
| Los filtros funcionan correctamente | **API:** `estado_existencias=REABASTECER` → `CEM-001`; `proveedor_id=1` → 1; `busqueda=cg42` (código de proveedor) → 1.<br>**Navegador:** el enlace "Ver productos de Distribuidora Ficticia del Istmo" abre `/productos?proveedor=1&estado=todos` con el producto, aun con el proveedor desactivado.<br>**Pruebas:** cada filtro por separado y combinados, los límites del punto de reorden en SQL y en Python, y los comodines `%` y `_` buscados literalmente | Cumplido |
| La desactivación conserva los registros históricos | **Navegador:** al desactivar el proveedor desaparece de la vista de activos, se consulta con el filtro Estado y sigue asociado al producto.<br>**API y pruebas:** productos, proveedores, categorías y unidades se desactivan con `PATCH {"activo": false}`; ningún endpoint borra. Un producto inactivo rechaza salidas y ajustes con `409` y conserva su historial | Cumplido |

**Tareas de la issue cubiertas:**

- productos: alta, edición, consulta, desactivación, categorías y unidades, código interno y códigos de proveedor, existencias iniciales, salidas, ajustes, movimientos, punto de reorden, búsqueda y filtros;
- proveedores: alta, edición, consulta, desactivación, datos comerciales y de contacto, búsqueda y filtros.

**Restricción de la issue:** los productos de un proveedor se consultan con el filtro de Productos. Sus facturas se consultarán con el filtro del módulo Facturas (issue 06).

**Fuera de esta issue:** `GET /productos/{id}/costos` (RF-15, parte de costos), que corresponde a la issue 07.

**Pruebas automatizadas (última ejecución, 2026-12-08):**

| Conjunto | Comando | Resultado |
|---|---|---|
| Backend (pytest contra PostgreSQL `sira_test`) | `pytest -q` | 327 aprobadas, 0 fallidas (antes de la issue: 108) |
| Frontend (Vitest + Testing Library + jsdom) | `npm test` | 31 archivos y 327 pruebas aprobadas, 0 fallidas (antes de la issue: 215) |
| Frontend | `npm run typecheck`, `npm run lint`, `npm run build` | Sin errores. JS de 356,46 kB (110,05 kB con gzip) y CSS de 39,22 kB (8,02 kB con gzip) |
| Migraciones | `alembic check` | Sin diferencias entre modelos y migraciones |

**Pruebas por mutación:** se alteró cada punto, se ejecutaron sus pruebas y se restauró el archivo, comprobando que quedaba idéntico (`cmp` o `sha256sum`).

| Punto mutado | Detectado por |
|---|---|
| Sin `with_for_update()` en `bloquear_producto` | Salida que espera el bloqueo de otra transacción, y salidas simultáneas |
| Sin la regla de saldo negativo del servicio | CP-15 en el servicio y en la API, salida exacta, reconciliación y concurrencia (el `CHECK` rechaza y la API daría `500`) |
| `<=` → `<` en `estado_de` y en `condicion` (SQL) | Límites del punto de reorden y comparación SQL/Python. La mutación de la condición SQL sobrevivió al principio en la API; se añadió la prueba de límites del filtro |
| Sin la comprobación previa del código interno (alta y edición) | Prueba que captura el SQL y verifica que no se intenta escribir |
| Sin el `flush` entre borrar y añadir códigos de proveedor | Sobrevivió al principio; se añadió la prueba del orden `DELETE` → `INSERT` |
| Sin el escape de comodines | Búsquedas con `%` y `_` |
| `Body(...)` en lugar de `Annotated[…, Body()]` en movimientos | El `422` de una salida solo habla de la salida |
| Sin el bloqueo en la edición de producto | Un cambio de unidad que espera a un ajuste simultáneo y se rechaza |
| Frontend: `restar`, vista previa y bloqueo de una salida insuficiente, `aConsulta`, estado calculado en el frontend (listado y ficha), código sin mayúsculas, ajuste con `cantidad`, filtro de inactivos y enlace "Productos" del proveedor | Las pruebas de cada pantalla (10 mutaciones, todas detectadas) |
| Frontend: borrador de filtros que no sigue a la URL | Prueba del enlace del menú |

**Revisión de código:** un agente en modo solo lectura no encontró defectos críticos. Señaló 2 importantes y 7 menores, todos corregidos con su prueba salvo la nota de documentación, que se resolvió en `specs/`. El detalle está en `AI_DEVELOPMENT_LOG.md`.

---

## Issue 05 — Procesamiento inteligente de facturas (RF-19 a RF-26)

Verificado el 2026-12-09 contra la pila completa en Docker (`db`, `backend`, `mcp`, `frontend`) y con llamadas reales a OpenAI.

| Criterio | Verificación y evidencia | Estado |
|---|---|---|
| Se cargan facturas en imagen y PDF, por selección y arrastre (RF-19) | **Navegador:** arrastrar `factura-ficticia.pdf` sobre la bandeja creó la entrada n.º 2 y abrió su revisión; el campo de archivo acepta PDF, JPEG y PNG. **API:** `POST /entradas` con `factura-ficticia.png` → `201`, 44 873 bytes guardados | Cumplido |
| Se valida formato, tamaño e integridad (RF-19, RNF-04) | 26 pruebas de `services/archivos`: tipo declarado, extensión, tamaño y **firma real** del archivo (un `.pdf` que no es PDF se rechaza; el `.parcial` se borra). 9 pruebas de la validación del navegador | Cumplido |
| El backend llama a OpenAI por el MCP (RF-19, PRD §8) | **Real, extremo a extremo:** `POST /entradas/1/procesar` → `200` en **3.7 s**, `extraccion_modelo = gpt-5.4-mini`. Registro del MCP: `POST https://api.openai.com/v1/responses` desde el contenedor `mcp`, que no tiene acceso a la red de datos | Cumplido |
| Se extraen los datos generales (RF-20) | Lectura real de la factura ficticia: `A-00123`, 2026-11-28, USD, subtotal 835.00, impuesto 58.45, total 893.45 — los valores impresos en el documento | Cumplido |
| Se extraen las líneas con sus detalles (RF-21, RF-22) | Las 5 líneas, con código, descripción, cantidad, unidad, costo e importe. La línea `ALA-20 (PROMOCION)` llegó con `promocion_sugerida: true` | Cumplido |
| Se identifican productos y proveedores existentes (RF-23) | **PostgreSQL:** la línea `CEM-42` coincidió con `CEM-001 Cemento gris 42.5 kg` por nombre; las otras cuatro, `NUEVO`. El proveedor leído (`MATERIALES DEL ISTMO, S.A.`, RUC 8-NT-2-2024) no está en el catálogo → `NUEVO`. 12 pruebas más de coincidencia por RUC, nombre, código de proveedor y código interno | Cumplido |
| Se detecta información incompleta, ilegible o ambigua (RF-24) | **Real:** un PDF casi vacío devolvió todos los campos en `null` más la anotación del modelo, y la pantalla lo muestra como «No legible», nunca como 0. Aviso `DATOS_INCOMPLETOS` con los campos que faltan, en singular y en plural | Cumplido |
| Se detectan facturas posiblemente duplicadas (RF-25) | Pruebas de `DUPLICADO_REGISTRADO` (proveedor + número ya registrados), `DUPLICADO_BORRADOR` y `ARCHIVO_REPETIDO` (mismo SHA-256), con enlace a la entrada implicada | Cumplido |
| Errores, tiempos de espera y reintentos controlados (RF-26, RNF-13) | **Real:** con una clave inválida, `503` "El servicio de lectura rechazó las credenciales configuradas.", **sin reintentar** (un solo `POST` a OpenAI) y con el fallo anotado en auditoría. Pruebas de los cinco fallos (`503`, `504`, `502`, `422`) y de que un fallo no destruye lo leído antes | Cumplido |
| La IA no modifica la base de datos (RN-01, restricción de la issue) | **PostgreSQL tras la lectura real:** `factura.proveedor_id` nulo, los 5 `entrada_detalle.producto_id` nulos, `tipo_costo` nulo, **0 movimientos nuevos** (22 antes y después), 0 productos y 0 proveedores creados. Auditoría: `ENTRADA_CREADA`, `LECTURA_FALLIDA`, `FACTURA_PROCESADA`. **Cambio del 2026-12-13 (decisión de la dirección):** la lectura ya deja elegido el proveedor y asociado el producto de las líneas que el catálogo reconoce **sin ambigüedad** —`entrada.proveedor_id` y `entrada_detalle.producto_id`, que son decisiones revisables y revertibles en la pantalla—; lo que no cambia es que no crea proveedores ni productos, no clasifica el costo y no toca existencias, `movimiento_inventario` ni `historial_costo`. Pruebas: `test_procesar_no_toca_existencias_ni_costos`, `test_procesar_no_registra_proveedores_ni_productos_nuevos`, `test_un_producto_reconocido_sin_ambiguedad_queda_asociado` | Cumplido |
| No se procesa sin acción explícita (RNF-13) | `POST /entradas` deja la entrada en `BORRADOR` y no llama a la IA; hay que pulsar "Leer con IA". Volver a leer exige `forzar=true`; sin él, `409` | Cumplido |
| El documento original solo se sirve con sesión (RNF-04, CP-18) | `GET /entradas/{id}/archivo` es privado, con `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`. El archivo vive en un volumen privado, fuera de toda ruta pública | Cumplido |
| La clave de OpenAI nunca llega al frontend (RNF-03) | Solo el servicio `mcp` la recibe. Ni el backend ni el frontend la tienen; los registros del MCP no la escriben | Cumplido |

**CP cubiertos:** CP-01 (carga y lectura de una factura legible), CP-02 (líneas con sus detalles), CP-03 (documento ilegible → advertencia recuperable, no error), CP-18 (el archivo exige sesión). CP-04 a CP-14 y CP-16 dependen de la confirmación de entradas (issue 06).

**Decisión pendiente resuelta (AGENTS §13.1):** `gpt-5.4-mini` está disponible y **acepta PDF directamente**, sin convertir a imagen. Verificado con lecturas reales de PNG (3.5 s), PDF (3.9 s) y un PDF ilegible (2.1 s, todos los campos `null` y tres advertencias).

### Defectos encontrados y corregidos durante la verificación

| Defecto | Cómo se encontró | Corrección |
|---|---|---|
| El aviso de datos incompletos dejaba un hueco cuando faltaba **un solo** dato ("No se pudo leer . ") | Lectura real en el navegador | Se construye la lista con el caso de un elemento, y el verbo concuerda ("Complétalo" / "Complétalos"). Prueba añadida |
| El proveedor leído no se podía mostrar: la API no lo exponía si no estaba en el catálogo | Lectura real en el navegador (el campo salía «No legible» con la factura delante) | `nombre_leido` y `ruc_leido` en `CoincidenciaProveedorSalida`. Prueba añadida |
| La "Diferencia" comparaba la suma de las líneas con el **total**, que lleva impuestos: marcaba descuadre siempre | Lectura real (diferencia de 58.45, justo el ITBMS) | Se concilia contra el subtotal, como hace el backend |
| El campo del proveedor quedaba en blanco con solo la insignia cuando no había nombre legible | Lectura real de un PDF casi vacío | `DatoLeido` detecta el valor ausente aunque lleve insignia o nota. Prueba añadida |
| "Anotación de la lectura" se presentaba como error ("No se pudo leer la factura") cuando la factura sí se había leído | Lectura real | Tono de advertencia y título propio |
| El motivo de la coincidencia se mostraba crudo ("nombre") | Lectura real | Se escribe como frase: "Encontrado por nombre." |
| Dos proveedores parecidos no se detectaban como ambiguos | Prueba de la API en rojo | `_proveedores_parecidos` compara en los dos sentidos y por palabras características |

**Defecto preexistente corregido:** `test_iniciar_sesion_de_nuevo_revoca_la_sesion_anterior` (issue 03) fallaba por cómo la prueba reponía la cookie: dejaba dos cookies en el tarro y el servidor se quedaba con la válida. Se comprobó que **la aplicación es correcta** (la cookie revocada sola devuelve `401`) y se corrigió la prueba.

---

## Issue 06 — Entradas de inventario y gestión de facturas (RF-27 a RF-39)

Verificado el 2026-12-09 contra la pila completa en Docker (`db`, `backend`, `mcp`) con el servidor de desarrollo del frontend. **Sin llamadas a OpenAI**: la entrada de verificación se escribió a mano y la lectura con IA de la issue 05 se reutilizó tal como quedó.

| Criterio | Verificación y evidencia | Estado |
|---|---|---|
| Se revisan y corrigen los datos extraídos (RF-28) | **Navegador:** en la entrada n.º 3, escribir el factor de conversión y salir del campo guardó solo ese dato (`PATCH /entradas/3/lineas/6` con un cuerpo de un campo) y la pantalla se redibujó con la respuesta del servidor. Pruebas: 20 en `RevisionCorreccion.test.tsx`, 34 en `test_confirmacion_api.py` | Cumplido |
| Se asocian las líneas a productos del catálogo (RF-28) | Diálogo de producto con búsqueda; al elegir uno se envía `producto_id` y se anula cualquier propuesta. Verificado en pruebas de interfaz y de API | Cumplido |
| Se registran productos y proveedores nuevos (RF-29) | La propuesta vive en `entrada.proveedor_nuevo` / `entrada_detalle.producto_nuevo` y **solo se crea dentro de la transacción de confirmación**. Pruebas de API: el alta aparece en el mismo `commit` que el movimiento, y un fallo posterior no deja ni el producto ni el proveedor | Cumplido |
| Se excluyen líneas que no deben entrar (RF-30) | `incluido: false` deja la línea en la factura sin mover existencias ni costos. Una línea **leída** no se puede borrar (`409`); una escrita a mano sí | Cumplido |
| Se añaden líneas y entradas sin factura (RF-31) | `POST /entradas/manual` y `POST /entradas/{id}/lineas`. Sin documento fiscal inventado: el motivo identifica el origen (RN-10) | Cumplido |
| Se previsualiza lo que entrará (RF-32) | **Navegador:** 2 cajas con factor 12 se mostraron como **24 u11** al inventario, costo neto **2.00 USD** por unidad base, «Primer costo» y existencias **0 → 24**, antes de confirmar nada | Cumplido |
| La variación se ve en el renglón y se explica al desplegarlo (RF-32, RF-40, 2026-12-13) | **Navegador, entrada n.º 15 (factura real de TUBOTEC, 5 líneas):** bajo el costo unitario, `↗ +4,57 %` y `↗ +4,92 %` en rojo y `↘ −5,37 %` en verde; las líneas sin producto no llevan marca. Al pulsar la marca de la línea 5: `COSTO ANTERIOR $4.10 · COSTO NUEVO $3.88 · DIFERENCIA -$0.22 · VARIACIÓN «Baja −5.37 %»` y el enlace al historial del producto, que abre `/productos/45#titulo-variaciones-costo` | Cumplido |
| Lo que el catálogo reconoce sin ambigüedad llega hecho (RF-23, RF-28, 2026-12-13) | **Navegador, entrada n.º 15:** al elegir TUBOTEC, S.A. del catálogo, las líneas 3, 4 y 5 quedaron asociadas a `GEN-006`, `ELE-005` y `GEN-002` con el botón «Cambiar»; los contadores pasaron de «4 pendientes · 1 lista» a **«2 pendientes · 3 listas»** y los requisitos quedaron en las dos líneas que no están en el catálogo. 11 pruebas de API nuevas, incluidas las de que una coincidencia ambigua, un producto desactivado y una decisión ya tomada no se tocan | Cumplido |
| La confirmación es atómica y actualiza existencias (RF-33, RN-02 a RN-05, RN-07) | **PostgreSQL tras confirmar la entrada n.º 3:** `producto.existencias = 24.0000`, un `movimiento_inventario` `ENTRADA` de 24.0000 con `existencias_anterior 0.0000 → existencias_posterior 24.0000`, `historial_costo` con `costo_anterior` nulo, `costo_nuevo 2.0000`, `NORMAL`, `VIGENTE`, y `producto.costo_habitual = 2.0000`. Libro mayor y valor derivado reconcilian | Cumplido |
| Reintentar la confirmación no suma dos veces (RN-07, CP-06) | **API real:** segundo `POST /entradas/3/confirmar` → `200` con `ya_estaba_confirmada: true` y `lineas: []`; existencias sin cambio | Cumplido |
| Todo o nada ante un fallo (CP-07) | Prueba que hace fallar el registro del costo de la segunda línea: la transacción se deshace entera (sin movimientos, sin factura, sin productos nuevos, existencias intactas) | Cumplido |
| Se cancela una entrada sin tocar el inventario (RF-34, CP-21) | **API real:** la entrada n.º 4 quedó en `CANCELADA` y su factura también; cero movimientos. El número volvió a quedar libre | Cumplido |
| No se registra dos veces la misma factura (RN-06) | **API real:** «ver 0001» contra «VER-0001» del mismo proveedor → **`409`** "La factura VER-0001 de este proveedor ya está registrada en la entrada n.º 3." Índice parcial `uq_factura_proveedor_numero_registrada` | Cumplido |
| Las facturas se consultan, visualizan, descargan y filtran (RF-36 a RF-39) | **Navegador:** `/facturas` lista las registradas con estado; el detalle muestra el documento junto a lo que entró al inventario. **API real:** `GET /facturas/3/archivo` → `200 image/png`, `inline`; con `?descargar=1`, `attachment`; `Cache-Control: private, no-store`. Filtros combinables por búsqueda, proveedor, producto, fechas y estado | Cumplido |
| El documento solo se sirve con sesión (RNF-04, CP-18) | Sin cookie, `401`. Prueba en `test_facturas_api.py` | Cumplido |
| Los costos los calcula un único servicio (RN-11 a RN-19) | `services/costos.py`; la confirmación lo invoca y no reimplementa nada. 19 pruebas (22 casos con las parametrizadas) en `test_costos.py`: unidades base, costo neto con descuento, promoción que no sustituye al habitual, `N/D` con costo anterior nulo o cero, `Decimal` en todo | Cumplido |
| La auditoría registra lo que ocurrió (RF-49 a RF-51, infraestructura) | **PostgreSQL:** `ENTRADA_CREADA`, cuatro `ENTRADA_CORREGIDA`, `ENTRADA_REGISTRADA` y `COSTO_REGISTRADO` sobre el producto, y `ENTRADA_CONFIRMADA`, todo en la misma transacción de la operación | Cumplido |

**CP cubiertos:** CP-04 (revisión y corrección), CP-05 (confirmación que actualiza existencias), CP-06 (confirmación idempotente), CP-07 (fallo a mitad → nada registrado), CP-08 a CP-11 (costos, promoción, primer costo, factor de conversión), CP-16 (entrada manual), CP-17 (consulta de facturas), CP-18 (documento privado), CP-21 (cancelación sin efecto en inventario).

**Fuera de alcance, declarado:** RF-35 (reversión de una entrada confirmada) es complementario en el PRD §4 y no se pidió en esta issue; no está implementado. La columna `movimiento_inventario.movimiento_revertido_id` ya existe para cuando se aborde.

**Moneda (RN-20):** todos los importes de SIRA están en dólares (decisión de la dirección, 2026-12-12). No se muestra ni se corrige la moneda, no hay aviso por otra moneda y toda línea **normal** mueve `costo_habitual`.

### Defectos encontrados y corregidos durante la verificación

| Defecto | Cómo se encontró | Corrección |
|---|---|---|
| 23 pruebas fallaban con `CheckViolation` en líneas que sí tenían producto | Suite de API en rojo | SQLAlchemy guardaba `None` en JSONB como el valor JSON `null`, no como `NULL`: la propuesta «existía» vacía. `JSONB(none_as_null=True)` en las dos columnas |
| Un duplicado de factura respondía `422` en lugar de `409` | Verificación por API en el navegador | El duplicado se comprueba aparte de los requisitos: es un choque con lo ya registrado, no un dato que falte (AGENTS §6) |
| Una entrada escrita a mano mostraba «Proveedor según la factura: No legible» | Navegador, entrada n.º 3 | Ese bloque solo aparece cuando hubo lectura. Y los huecos de un documento escrito a mano dicen «Sin dato», no «No legible» |
| Tras confirmar, la cabecera seguía mostrando el proveedor **leído** y no el de la entrada | Navegador, tras confirmar | Una vez elegido, manda el proveedor de la entrada |
| «Existencias: Al asociar el producto» con el producto ya asociado | Navegador | Con producto y sin cantidad se muestran las existencias actuales («0 u11 ahora») |
| El panel decía «Faltan 16 datos» sobre una lista de dieciséis puntos repetidos | Navegador, entrada leída con 5 líneas | Los requisitos de línea se resumen señalando las líneas, y el número solo se dice cuando coincide con lo enumerado |
| Una factura con descuento se marcaba como descuadrada sin estarlo | Lectura de una factura real de Lanco (30/08/2025) | El aviso comparaba la suma de las líneas solo contra el subtotal. Cuando el subtotal es anterior al descuento y las líneas ya lo traen aplicado, la diferencia es el descuento exacto. Ahora también se acepta subtotal menos descuento |
| El pie de la tabla descuadraba las columnas | Navegador, entrada n.º 6 filtrada | `display: flex` sobre un `<td>` le quita su comportamiento de celda; el reparto se movió a un `div` interior |
| La tabla pedía desplazamiento horizontal sin necesitarlo | Medición en el navegador: 56 px de exceso | Los tooltips de la última columna salían por la derecha; ahora se abren hacia dentro |
| «1 productos parecidos» | Navegador, factura de Lanco | Concordancia de singular en la sugerencia del catálogo |
| Elegir el proveedor a mano no volvía a emparejar las líneas | Navegador, entrada n.º 6, con el RUC de Lanco mal leído | El emparejamiento leía `factura.proveedor_id`, vacío mientras la entrada es un borrador. Ahora manda `entrada.proveedor_id`, que es la decisión de la persona (RF-28) |
| Una factura con descuento se pintaba en rojo en la pantalla | Navegador, entrada n.º 6 ya confirmada | La conciliación estaba escrita cuatro veces y las tres del navegador comparaban solo contra el subtotal. Un único `lib/conciliacion.ts` aplica ahora la regla del servicio (AGENTS §5) |
| Una entrada confirmada ofrecía «Volver a leer con IA» y «Sustituir documento» | Navegador, tras confirmar la entrada n.º 6 | El backend responde `409` a las dos (RN-09): los botones solo salen mientras la entrada se puede editar |
| Para asociar una línea había que escribir: el catálogo no se podía recorrer | Navegador, al asociar las 12 líneas de Lanco | El buscador arrancaba con el código de la factura y, si no coincidía, la lista salía vacía. Ahora hay selector de categoría, «Ver todo el catálogo», recuento y «Ver más productos»: se elige sin teclear |

---

## Issue 07 — Control e historial de costos (RF-40 a RF-44)

Verificado el 2026-12-12 contra la pila completa en Docker (`db`, `backend`, `frontend`, `mcp`), sobre los datos que dejó la verificación de la issue 06, ampliados con dos compras escritas a mano. **Sin llamadas a OpenAI.**

**Qué ya estaba y qué añade esta issue.** El servicio de costos (RN-11 a RN-19) y la escritura en `historial_costo` nacieron con la issue 06, porque la confirmación no podía existir sin ellos. La issue 07 añade el **lado de consulta**: `GET /productos/{id}/costos` con sus filtros y la sección Variaciones de costo en la ficha del producto. No hay migración: la tabla ya existía.

| Criterio | Verificación y evidencia | Estado |
|---|---|---|
| Las variaciones se calculan correctamente (RF-40, RN-13) | **API real** sobre el producto n.º 45: 4.12 → 4.10 dio `diferencia -0.0200`, `porcentaje -0.49`, `DISMINUCION`; la primera compra, `costo_anterior null`, `diferencia null`, `porcentaje null`, `SIN_REFERENCIA`. **Pruebas:** 24 en `test_historial_costos_api.py` y 19 en `test_costos.py` | Cumplido |
| Los costos normales actualizan el costo habitual (RF-42, RN-15, RN-19) | **PostgreSQL:** tras la compra normal a 4.10 del 12/12, `producto.costo_habitual = 4.1000`. La primera compra normal de un producto sin costo lo establece (CP-10) | Cumplido |
| Los costos promocionales no reemplazan el costo habitual (RN-14, CP-09) | **API real:** entrada manual n.º 16, 2 cajas de 10 a 30.00 → costo neto **3.0000**, `PROMOCIONAL`. **PostgreSQL inmediatamente después:** `producto.costo_habitual = 4.1000`, sin cambio | Cumplido |
| Las promociones quedan registradas en el historial (RN-14) | **PostgreSQL:** fila `historial_costo` n.º 24, `costo_nuevo 3.0000`, `tipo PROMOCIONAL`, `estado VIGENTE`, `proveedor_id 2`. **Navegador:** aparece con la insignia «Promoción» junto a su costo | Cumplido |
| Se comparan costos equivalentes entre unidades (RN-05, RN-12, CP-11) | Las 2 cajas de 10 se guardaron como **3.0000 por unidad base**, no 30.00: el historial compara 4.10 con 3.00, no 4.10 con 30.00. Prueba dedicada con 2 cajas de 12 a 24.00 → 2.0000, y la compra siguiente a 1.50 la unidad → −25 % | Cumplido |
| Si el costo no cambia no se genera un registro de variación | **PostgreSQL:** el producto n.º 45 tiene **4** filas en `historial_costo` (la n.º 25 es la compra a 4.1000 con habitual 4.1000). **API real:** `GET /productos/45/costos` devuelve **3**; la n.º 25 no está. La compra sigue completa: entrada n.º 17 `CONFIRMADA`, línea n.º 50, 5 und a 4.1000. **Navegador:** la tabla dice «3 variaciones» y el libro mayor que hay debajo sigue mostrando las **4** entradas | Cumplido |
| Las entradas canceladas y las líneas excluidas no modifican los costos (RN-17, CP-21) | Pruebas de API: cancelar una entrada deja el historial y el costo habitual intactos; una línea excluida no escribe fila y el producto excluido se queda sin costo habitual | Cumplido |
| Una entrada manual sin costo no mueve el costo habitual | La confirmación la rechaza antes: `422` con el requisito «Línea 1: escribe el costo unitario». No hay ruta por la que una compra sin costo llegue al historial | Cumplido |
| Cada variación dice costo anterior, nuevo, diferencia, fecha y proveedor (RF-43) | **Navegador:** columnas Fecha · Proveedor · Origen · Costo anterior · Costo por und · Variación. Ejemplo real: `12 dic 2026, 9:59 p. m.` · TUBOTEC, S.A. · $4.12 → **$4.10** · −$0.02 «Baja −0.49 %». Ninguna columna se oculta al estrecharse: el costo anterior es la mitad de la comparación | Cumplido |
| El historial permite identificar el origen de cada costo (RF-43, RN-17) | **Navegador:** cada fila lleva proveedor y un enlace que abre la factura (`T-00981 · 12 de diciembre de 2026` → `/facturas/11`) o la entrada manual cuando no hubo documento. Comprobado haciendo clic: la factura se abrió con sus líneas | Cumplido |
| El historial se consulta y se filtra desde Productos (RF-43, RF-44) | **API real** sobre el producto n.º 45: `tipo=NORMAL` → 3; `tipo=PROMOCIONAL` → 1; `proveedor_id=2` → 1; `proveedor_id=10` → 3; `desde=2026-12-13T00:00:00Z` → 3; `hasta=2026-12-12T23:59:59Z` → 1; combinados → 2; `pagina=2&por_pagina=2` → las 2 más antiguas. **Navegador:** pestaña «Promociones» → 1 costo y «Limpiar filtros» | Cumplido |
| Se comparan costos entre proveedores (RF-44, complementario) | El filtro de proveedor ofrece **solo a los dos que vendieron este producto**, y los costos salen en la misma unidad base y en dólares, así que son comparables | Cumplido |
| Integridad transaccional entre existencias, movimientos e historial | Sin cambios respecto a la issue 06, y vuelto a comprobar: tras las dos compras nuevas, `producto.existencias = 52.0000` y el libro mayor reconcilia con el valor derivado. `CP-07` sigue cubierto por su prueba de fallo a mitad | Cumplido |
| Es solo consulta | Prueba dedicada: dos llamadas al historial dejan `auditoria`, `historial_costo` y `movimiento_inventario` con el mismo número de filas | Cumplido |
| Sin módulo independiente de costos (restricción de la issue) | No hay ruta `/costos` en el menú ni router propio: el historial es una sección de `/productos/:id` y la comparación vive en la revisión de entradas | Cumplido |

**CP cubiertos:** CP-08 (aumento 10 → 12), CP-09 (promoción que no sustituye al habitual), CP-10 (producto sin costo anterior), CP-11 (conversión de cajas a unidades).

**Fuera de alcance, declarado:** la segunda frase de RN-19 —al revertir una entrada, recuperar el último costo normal no revertido— no está implementada, porque la reversión de una entrada confirmada (RF-35) es complementaria y no se pidió en esta issue. La columna `historial_costo.estado` ya tiene el valor `REVERTIDO` previsto para cuando se aborde; hoy todas las filas son `VIGENTE`.

**Decisión de la dirección del proyecto (2026-12-12), resuelta.** Sobre «si el costo no cambia, evitar generar registros de variación innecesarios»: **se mantiene el registro de todas las compras** —forman parte del historial de entradas y de `historial_costo`, donde consta lo que se pagó de verdad (RF-43, RN-17)— **y el historial de variaciones lista únicamente los cambios de precio**, con costo anterior, costo nuevo, diferencia, fecha y proveedor. No se duplica nada: la lista se arma leyendo los registros de compra que ya existen, filtrados por `costo_anterior IS NULL OR costo_anterior <> costo_nuevo`. La primera compra sí aparece, porque es la que explica de dónde salió el costo habitual con el que se comparan todas las demás (RN-15).

---

## Issue 08 — Dashboard, puntos de reorden, alertas y reportes (RF-03 a RF-08, RF-45 a RF-47)

**Rama:** `issue-08-dashboard-alertas-reportes` · **Verificado el 2026-12-13** contra la aplicación en `http://127.0.0.1:8080` (Docker Compose, imágenes reconstruidas) y la base `sira` en PostgreSQL 17.

**Sin migración.** Las alertas y el estado de reorden se calculan en la consulta (PRD §9); no hay estructura nueva que versionar.

| Criterio | Verificación y evidencia | Estado |
|---|---|---|
| El dashboard muestra indicadores generales correctos (RF-03) | **Navegador:** 32 productos activos (18 disponibles, 10 por reabastecer, 4 agotados), 3 proveedores activos, 4 facturas registradas. **PostgreSQL**, misma hora: `count(*) FILTER…` sobre `producto` → `activos 32 / disponibles 18 / reabastecer 10 / agotados 4 / inactivos 1`; `proveedor WHERE activo` → 3; `factura WHERE estado='CONFIRMADA'` → 4. Coinciden exactamente (CP-19) | Cumplido |
| Facturas recientes y variaciones recientes en el dashboard (RF-04) | **Navegador:** las 4 facturas registradas (T-00981 $21.94, 0000435162 $338.51, 0000431195 $137.92, 0000429651 $385.94), cada una enlazada a su documento, y las 5 últimas variaciones con su producto, proveedor, costo y sentido («Baja −5.37 %», «Sube +4.92 %», «Primer costo») | Cumplido |
| Gráficos de los registros recientes del dashboard (RF-04) | **Navegador + PostgreSQL:** las reglas de las facturas miden 5.684 %, 87.71 %, 35.736 % y 100 %, que son 21.94, 338.51, 137.92 y 385.94 sobre 385.94 (los cuatro totales de `factura` con estado `CONFIRMADA`; el borrador 0000039644 no entra). El eje de variaciones dibuja −5.37 % a la izquierda (50 %, la mayor de la serie), +4.92 % y +4.57 % a la derecha (45.81 % y 42.551 %), y las dos filas sin costo anterior en `historial_costo` no dibujan barra y dicen «N/D» | Cumplido |
| Gráfico de distribución de productos según estado (RF-05) | **Navegador:** cinta con tres tramos proporcionales —18 / 10 / 4— y leyenda «Disponible 18 56 %», «Por reabastecer 10 31 %», «Agotado 4 13 %». Cada tramo abre Productos con ese estado filtrado | Cumplido |
| Gráfico comparativo de existencias frente al punto de reorden (RF-06) | **Navegador:** un carril por producto con la marca del punto de reorden en el mismo sitio y las cifras al lado («0 de 40 und», «1 de 9 und», «35 de 50 und»). Las cifras y el estado acompañan siempre al gráfico | Cumplido |
| Lista de productos que requieren reabastecimiento (RF-07) | **Navegador:** es el mismo bloque, ordenado por urgencia (los 4 agotados primero, luego los que están más lejos de su umbral), cada renglón enlazado a la ficha del producto, y «Ver los 14 productos que requieren atención» cuando hay más de los mostrados | Cumplido |
| Navegación desde los indicadores con los filtros aplicados (RF-03, RF-04) | **Navegador:** cada renglón del recuento es un enlace (`/productos`, `/productos?existencias=DISPONIBLE`, `…=REABASTECER`, `…=AGOTADO`, `/proveedores`, `/facturas`); los contadores de la tarjeta de reabastecimiento llevan a los listados filtrados y «Ver el reporte» a `/reportes?tipo=variaciones` | Cumplido |
| El estado se evalúa según el punto de reorden (RN-21, PRD §6.3) | **Pruebas:** `test_reorden.py` (22) incluye el ejemplo del PRD §6.3 y los límites; `test_alertas.py` (16) recorre el ciclo. **Navegador:** Martillo de uña con 14 und y punto 5 → Disponible; con 4 → Por reabastecer; con 0 → Agotado en los productos sembrados | Cumplido |
| Alertas automáticas de reabastecimiento y críticas de agotados (RF-08, RN-21) | **Navegador:** la campana muestra «14 vigentes», con nivel **Crítica** para los 4 agotados y **Advertencia** para los 10 por reabastecer, cada uno con icono y texto. **PostgreSQL:** 4 + 10 = 14 | Cumplido |
| Contador de la campana y acceso al producto desde la alerta | **Navegador:** el contador es el total vigente (no la longitud de la lista mostrada); el pie dice «Se muestran las N más urgentes de M» y cada alerta abre `/productos/{id}` | Cumplido |
| Se notifica cuando una entrada, salida o ajuste cambia el estado (RN-22) | **Navegador, ciclo completo sobre HER-001 Martillo de uña (punto de reorden 5):** salida de 10 und → avisos «Salida registrada» y «**Martillo de uña 16 oz está en su punto de reorden o por debajo** — Requiere reabastecimiento: su alerta ya aparece en la campana», y la campana pasó de **14 a 15**. **PostgreSQL:** movimiento `SALIDA −10.0000`, `14.0000 → 4.0000` | Cumplido |
| Las alertas se resuelven automáticamente al superar el punto de reorden (RN-24) | **Navegador, mismo ciclo:** ajuste por conteo a 14 und → avisos «Ajuste registrado» y «**Martillo de uña 16 oz superó su punto de reorden** — Su alerta de reabastecimiento se resolvió y sale de la campana», y la campana volvió a **14**. **PostgreSQL:** movimiento `AJUSTE +10.0000`, `4.0000 → 14.0000`, `producto.existencias = 14.0000` | Cumplido |
| No se generan alertas duplicadas (RN-23) | Una alerta no es un registro: su identidad es el producto y la consulta devuelve una fila por producto. Prueba dedicada en `test_alertas.py`: dos salidas seguidas sobre el mismo producto dejan **una** alerta | Cumplido |
| Los productos desactivados no generan alertas (RN-26, CP-16) | **Pruebas:** `test_alertas.py` y `test_dashboard_api.py` comprueban que un producto agotado y desactivado no aparece en `/alertas` ni en `atencion`, y que no entra en la distribución | Cumplido |
| Reporte de inventario y puntos de reorden (RF-45) | **Navegador:** `/reportes` → 33 productos (32 activos + 1 inactivo), con código, producto, categoría, existencias, punto de reorden, costo habitual y estado. Pestaña «Agotados» → **4 productos**, los mismos cuatro del dashboard y de la campana. **PostgreSQL:** 33 filas en `producto` | Cumplido |
| Reporte de facturas registradas por proveedor, producto y período (RF-46) | **Navegador:** filtros de proveedor, producto y rango aplicados desde la barra; con «Distribuidora Ficticia Andina» → «0 facturas» y el mensaje que explica qué revisar, consistente con que las 4 facturas son de TUBOTEC | Cumplido |
| Reporte de variaciones de costos (RF-47) | **Navegador:** 15 variaciones con fecha, producto, proveedor, origen (factura enlazada), costo anterior, costo por unidad base y variación; «N/D» y «Primer costo» donde no hay costo anterior (RN-13). **PostgreSQL:** `historial_costo` tiene 16 filas y 15 cumplen `costo_anterior IS NULL OR costo_anterior <> costo_nuevo` | Cumplido |
| Los reportes son consistentes con los registros del sistema | Por construcción: cada reporte es la consulta de su módulo (`services/productos`, `services/facturas`, `services/costos`) y el estado lo calcula `services/reorden` (RN-25). **Pruebas:** `test_reportes_api.py` compara el reporte con el módulo y con el dashboard fila a fila | Cumplido |
| Solo existen los tres reportes del PRD §5.9 | Prueba dedicada: compara el conjunto de rutas de `/api/openapi.json` con las tres esperadas; `/reportes/proveedores` → `404` | Cumplido |
| El estado de reorden se calcula una sola vez (RN-25) | No hay umbral en el frontend: el estado, el nivel y el faltante llegan del backend. `test_arquitectura.py` sigue en verde y el filtro, el orden, la campana, el dashboard y los reportes consumen las expresiones de `services/reorden` | Cumplido |
| Sin datos simulados | Con el catálogo vacío el dashboard invita a registrar productos en lugar de mostrar ceros; sin alertas, la tarjeta lo dice con texto. Prueba dedicada en `PaginaDashboard.test.tsx` | Cumplido |
| Es solo consulta | Ninguna de las cinco rutas nuevas escribe: no hay `POST`, `PATCH` ni `DELETE` en dashboard, alertas ni reportes, y ninguna llama a servicios de escritura | Cumplido |

**CP cubiertos:** CP-12 (producto que baja al punto de reorden), CP-13 (producto agotado), CP-14 (alerta que se resuelve al reponer), CP-16 (producto desactivado sin alerta), CP-19 (indicadores que coinciden con la base de datos).

**Evidencia de pruebas automatizadas (salidas reales del 2026-12-13):**

- Backend, suite completa: **`1 failed, 740 passed in 360.38s`**. Las 50 pruebas nuevas de esta issue pasan: `test_alertas.py` 16, `test_dashboard_api.py` 14, `test_reportes_api.py` 18, más 2 añadidas a `test_reorden.py` (22 en total).
- Frontend: **`Test Files 50 passed (50)`, `Tests 578 passed (578)`**; `npx tsc -b`, `oxlint` y `vite build` sin errores.

**Defecto pre-existente, no introducido por esta issue y no corregido aquí:** `tests/test_facturas_api.py::test_el_documento_se_visualiza_y_se_descarga_con_sesion` falla con `422 {"detail":"Revisa el importe o descuento marcado en esta línea."}` desde el ayudante `confirmar_ok`. **Ya fallaba antes de tocar nada en esta rama** (ejecución inicial: `1 failed, 690 passed`): viene de la validación monetaria del commit `f994e57` (issue 06/07). Se escala a la dirección del proyecto para que se corrija donde corresponde.

**Fuera de alcance, declarado:** no se añadieron predicciones de demanda, órdenes de compra automáticas ni notificaciones externas, por restricción expresa de la issue. **La exportación de reportes (RF-48) se declaró fuera de alcance en esta tabla y se implementó después, a pedido de la dirección del proyecto, en esta misma rama**; sus criterios y su evidencia están más abajo.


### Exportación de los reportes a PDF y Excel (RF-48) — verificación del 13 de diciembre de 2026

**A pedido de la dirección del proyecto**, después de haberse declarado fuera de alcance arriba. Verificado contra la aplicación en `http://127.0.0.1:8080` (Docker Compose, imágenes reconstruidas) y la base `sira` en PostgreSQL 17. **Sin migración.**

| Criterio | Verificación y evidencia | Estado |
|---|---|---|
| Los reportes se exportan a PDF y a Excel (RF-48) | **Navegador:** en `/reportes` el botón «Exportar» abre un menú con «PDF — Documento listo para compartir» y «Excel — Hoja de cálculo con formato». Con la pestaña «Por reabastecer» activa, la opción PDF pidió `GET /api/v1/reportes/inventario/exportar?estado_existencias=REABASTECER&formato=pdf&zona_horaria=America%2FPanama` → `200 OK`, con `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="SIRA-inventario-20261213-213748.pdf"` y `Cache-Control: no-store` | Cumplido |
| Se exportan todos los registros del filtro, no la página visible | **Navegador + API:** el reporte de inventario sin filtros muestra **20 de 46** en pantalla; el Excel descargado con los mismos parámetros (`pagina=1&por_pagina=20`) trae **46 filas de datos** y su cabecera dice «Registros exportados: 46» | Cumplido |
| Se respetan los filtros seleccionados | **Navegador + PostgreSQL:** con `estado_existencias=REABASTECER` el PDF y el Excel traen **10 filas**, las mismas 10 de la pestaña y las mismas que `count(*)` sobre `producto` para ese estado. El PDF escribe el filtro en palabras: «Filtros aplicados: Estado: Por reabastecer» | Cumplido |
| El PDF tiene diseño profesional, encabezado, fecha y tablas legibles | **Texto extraído del PDF generado:** encabezado «SIRA · Sistema de Inventario y Registro Automatizado» con «Generado: 13/12/2026 21:37:48 (America/Panama)», título del reporte, filtros, «10 registros exportados», la fila de encabezados («Código, Producto, Categoría, Existencias, Unidad, Costo habitual, Moneda, Punto de reorden, Estado») y el pie «SIRA \| Inventario y puntos de reorden \| 10 registros — Página 1». En apaisado; A3 cuando el reporte pasa de diez columnas. El encabezado se repite en cada página (`repeatRows=1`), comprobado en la prueba de 103 registros | Cumplido |
| El Excel tiene encabezados, formatos numéricos y columnas organizadas | **Libro descargado:** `A1`–`A5` llevan SIRA, el título, la generación con su zona, los filtros y el recuento; la fila 7 son los encabezados, con `freeze_panes = A8` y autofiltro `A7:I17`. Las existencias son **números** con formato `#,##0.0000` (4, 8, 35), los importes `#,##0.00`, los porcentajes `+0.00%;-0.00%;0.00%` y las fechas `dd/mm/yyyy`. Anchos por columna y ajuste de texto | Cumplido |
| Un dato ausente no se inventa (RN-13) | **Libro descargado:** los diez productos sin costo habitual escriben `N/D` en esa celda, nunca `0` | Cumplido |
| El texto del catálogo no se convierte en fórmula | Prueba dedicada: un producto llamado `=SUM(1,2)` llega a la celda como **texto** (`data_type == 's'`) y conserva su nombre | Cumplido |
| Un reporte sin filas sigue siendo un documento válido | Prueba dedicada sobre los tres reportes y los dos formatos: encabezados presentes y la frase «No se encontraron registros con los filtros aplicados» | Cumplido |
| Los parámetros se validan y la descarga exige sesión | Prueba dedicada: `formato=csv` → `422`; `zona_horaria=NoExiste/Zona` → `422`; rangos invertidos → `422`; sin sesión, las tres rutas → `401` | Cumplido |
| La exportación no inventa cifras distintas del reporte | Por construcción: cada ruta de exportación es **la misma función** del reporte, con los mismos filtros y las mismas traducciones (`api/presentacion`); solo cambia que consulta sin paginación | Cumplido |

**Evidencia de pruebas automatizadas (salidas reales del 2026-12-13, posteriores a estos cambios):**

- Backend, suite completa: **`1 failed, 757 passed in 351.55s`** (exit 0). Las 13 pruebas nuevas de `test_exportaciones_api.py` pasan, y `test_dashboard_api.py` pasa a 18 con las 4 nuevas del reabastecimiento separado y de la inversión por proveedor.
- Frontend: **`Test Files 53 passed (53)`, `Tests 598 passed (598)`**; `tsc -b`, `oxlint` y `vite build` sin errores.
- **El único fallo es el defecto pre-existente ya declarado arriba** (`test_facturas_api.py::test_el_documento_se_visualiza_y_se_descarga_con_sesion`, `422` de la validación monetaria del commit `f994e57`): ya fallaba antes de esta rama y sigue sin corregirse aquí.


### Dashboard: lo reconocido se enseña como se puede medir (2026-12-13, decisión de la dirección)

| Criterio | Verificación y evidencia | Estado |
|---|---|---|
| El gráfico de reabastecimiento dibuja los productos por reabastecer | **Navegador (`/dashboard`):** las cuatro barras visibles son las de TUBOTEC SCH40 C/C 4X20 NSF (1 de 9 und), Llave de paso 1/2 pulgada (2 de 10 und), Cemento blanco 40 kg (4 de 10 sco) y Codo PVC 1/2 pulgada (35 de 50 und); las cuatro con `data-estado="REABASTECER"`. Ninguna barra en cero | Cumplido |
| Los agotados siguen estando, enumerados | **Navegador:** la lista «Productos agotados» trae las cuatro fichas —Bombillo LED 9 W, Cinta métrica 5 m, Mortero seco 40 kg, Sellador acrílico—, cada una enlazada a su ficha, más el contador «4 agotados» y el pie «Ver los 14 productos que requieren atención». **PostgreSQL:** 4 agotados y 10 por reabastecer | Cumplido |
| Inversión por proveedor (RF-04) | **Navegador:** «TUBOTEC, S.A. $884.31» con barra al **100 %** y «Mayoreo Ferretero, S.A. $262.21» al **29.651 %** (262.21 / 884.31). **PostgreSQL**, misma hora: `sum(total)` de `factura` con estado `CONFIRMADA` agrupado por proveedor → `TUBOTEC, S.A. 884.31` y `Mayoreo Ferretero, S.A. 262.21`. Coinciden exactamente | Cumplido |
| La «Evolución de costos» ya no está en el dashboard | **Navegador:** la tarjeta no aparece; el historial completo sigue en la ficha del producto (RF-43) y en `/reportes?tipo=variaciones` (RF-47). El dashboard conserva el eje de variaciones recientes (RF-04) | Cumplido |


### Rediseño visual del dashboard — validación del 13 de diciembre de 2026

- RF-03 a RF-08: se conservan origen de indicadores, estados, orden de atención, enlaces a detalle y actualización de campana. Dona con leyenda y enlaces; reorden con filtro local sobre los estados ya recibidos y cuatro alertas iniciales expandibles.
- RF-04/RF-43: facturas y variaciones siguen visibles. Gráfico de evolución por producto/tipo, consulta del historial existente (hasta 30 registros con variación; no presenta las compras normales sin cambio como serie completa). Búsqueda del catálogo para explorar otros productos; N/D y cero diferenciados; moneda y unidad visibles.
- Pruebas: `npm --prefix frontend test -- --maxWorkers=2` → **594 aprobadas, 52 archivos**; TypeScript y lint correctos. Incluye pruebas nuevas de filtros/enlaces de entradas, selección de tipo, búsqueda y conservación del producto elegido, N/D sin curva inventada, reintento de histórico, actualización de conteos y tooltip descartable con Escape.
- Compilación/revisión manual: `docker compose up -d --build --no-deps frontend` correcto. Navegador con sesión real, curva normal del producto 45 ($4.12 → $4.10 → $3.88), filtro de reabastecimiento y móvil de 390 px sin desbordamiento. El tamaño de navegador se restauró al finalizar.
- Reconciliación SQL real: activos 45 = disponibles 31 + reabastecer 10 + agotados 4; proveedores activos 4; facturas confirmadas 5. Entradas: confirmadas 7, canceladas 2, pendientes de revisión 1; coincide con lo observado en el navegador.
- Sin migraciones ni cambios de reglas en backend. No se ejecutó suite backend en este rediseño de frontend. Revisión humana pendiente; sin commits ni operaciones remotas de Git.
