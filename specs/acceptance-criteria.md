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
| La interfaz mantiene una identidad visual consistente | Los tokens "albarán de almacén" (`styles/tokens.css`) se usan en todos los componentes. La pestaña activa del menú se une a la hoja y los radios siguen una jerarquía (2 px en controles, 8 px en hoja y modales). La sombra es dura, sin desenfoque. Revisado con capturas en escritorio y en móvil (375 × 812) | Cumplido |
| Todos los textos están en español | La revisión de código independiente comprobó todas las cadenas visibles y los `aria-label` (0 hallazgos). `index.html` tiene `lang="es"`. Las pruebas consultan la interfaz por sus textos en español | Cumplido |
| Los componentes son reutilizables | 15 archivos de componentes en `src/components/ui/` (18 componentes, contando `EntradaTexto`, `Selector` y `AreaTexto` de `Campo`) y 3 de layout, con props tipadas y sin datos de dominio fijos. Se revisaron uno a uno en el catálogo de desarrollo (`/desarrollo/componentes`), que no llega a producción: no aparece en los recursos publicados por nginx y la ruta muestra "Página no encontrada" | Cumplido |
| No existen errores de navegación ni visualización | La consola del navegador no registró errores en la compilación de producción. Se verificaron en el navegador los estados de carga, vacío y error de la tabla, los avisos de éxito (desaparece a los 5 s) y de error (permanece), el diálogo de confirmación (foco inicial en "Cancelar", estado de carga, aviso final y foco devuelto al disparador) y el menú móvil (foco, Esc, inerte). Se hizo una prueba específica en Chromium: dos Esc durante "Desactivar producto" no cierran el diálogo | Cumplido |

Tareas de la issue cubiertas: layout general, menú lateral, rutas de módulos, componentes reutilizables (tablas, formularios, filtros y modales), campana de notificaciones, mensajes de confirmación y error, indicadores de carga y adaptación a pantallas de menos de 960 px.

Sin datos simulados (AGENTS §1.3): los módulos no implementados muestran "Este módulo todavía no está disponible" junto con lo que podrán hacer. La campana recibe `alertas={null}` hasta que exista `GET /alertas` (issue 08) y no muestra contador. El estado de servicios consume `GET /api/v1/salud` real.

Pruebas automatizadas (última ejecución, 2026-12-07):

| Conjunto | Comando | Resultado |
|---|---|---|
| Frontend (Vitest 5 + Testing Library + jsdom) | `npm test` | 11 archivos, 91 pruebas aprobadas, 0 fallidas |
| Frontend | `npm run typecheck`, `npm run lint`, `npm run build` | Sin errores. Paquete de 280,43 kB (89,83 kB con gzip) |
| Docker Compose | `docker compose up -d --build --wait` | Los 4 servicios `healthy`; `GET /api/v1/salud` a través de nginx → `200` |

Las pruebas que cubren las correcciones de la revisión se comprobaron por mutación: al revertir el cierre del menú al pasar a escritorio, o la exclusión de las redirecciones al mover el foco, la prueba correspondiente falla.

Limitaciones conocidas de las pruebas en jsdom: no reproduce el bloqueo real de `inert` ni el foco nativo de `showModal()`. Ambos se verificaron en el navegador.

