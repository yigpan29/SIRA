# AI Development Log — SIRA

Registro del desarrollo asistido por IA (PRD §15, AGENTS §9 y §11). Cada entrada refleja lo que ocurrió realmente; no hay atribuciones ficticias. La evidencia detallada está en `specs/acceptance-criteria.md`.

## 2026-12-13 — Issue 10: consolidación documental y preparación de entrega

**Rama:** `issue-10-documentacion-entregables`. **Código base:** `9c95e8a`, mismo
árbol funcional que `origin/main` (`dcac873`). **Revisión humana:** pendiente de la
directora; cambios sin commit, push, PR ni merge por su instrucción expresa.

**Herramientas y procedimiento:** skill `architecture-patterns`, Git y GitHub CLI,
Docker Compose, Python, pytest, Vitest, TypeScript, oxlint, Vite y PostgreSQL.
Esta entrada registra tareas y salidas comprobadas; las atribuciones históricas a
Claude se conservan en las entradas originales, sin añadir contribuciones nominales
no acreditadas ni aprobación de un agente sobre su propio trabajo.

| Tarea ejecutada | Resultado y evidencia |
|---|---|
| Revisar PRD, Issue #10 y código de las issues anteriores | Alcance base/complementario delimitado; sin nuevas funcionalidades |
| Revisar arquitectura con `architecture-patterns` | Capas con dependencia ORM explícita, puerto/adaptador de IA, aislamiento MCP y fronteras de consistencia documentados; sin refactorización |
| Actualizar documentación | README, CHANGELOG, este registro, arquitectura, modelo, API y aceptación; añadidos outcome, business-rules y entrega |
| Contrastar Git/GitHub | Issues 01–09 cerradas; 8 PR integrados; sin PR propio observado para issue 04 ni revisiones formales publicadas. [Consulta](specs/evidencias/issue-10/trazabilidad.json) |
| Consolidar pruebas del árbol final | Backend **845 passed in 425.82s**, frontend **611 passed** en 55 archivos, MCP **26 passed in 19.14s**; tipado/lint/build correctos. [Salidas](specs/evidencias/issue-10/) |
| Comprobar datos para demostración | 46 productos, 45 activos con fichas completas; 12 compras ficticias disponibles en el archivo versionado. No se volvieron a sembrar compras en la base actual |
| Verificar respaldo y restauración | Corte coordinado de SQL/archivos, restauración en base y volumen aislados; 8 documentos idénticos por SHA-256 y 0 saldos sin conciliar. [Inspección](specs/evidencias/issue-10/inspeccion-local.json) |

Los autores Git observados son Yini Pan / Yipan29 y los PR corresponden a `yigpan29`.
No hay trailers de coautoría de agentes. Por eso se distingue la responsabilidad
humana de los commits y la asistencia declarada en el historial, sin inferir autoría
de cada línea. La revisión de issues cerradas no acredita por sí sola revisión humana.

**Skills:** `architecture-patterns` aplicada en esta consolidación; `frontend-design`
consta en las sesiones históricas y en `7117e73`. `skills/crear-migracion.md` es el
procedimiento propio versionado. Inventario y decisiones finales en
[specs/entrega.md](specs/entrega.md) y [specs/architecture.md](specs/architecture.md).

**Límites y pendientes:** no se repitió una llamada real a OpenAI, no hay nueva
verificación visual autenticada ni suite E2E de navegador, no se midió mejora de
tiempo manual/asistido y no se arrancó una segunda instalación completa desde el
respaldo. La revisión humana, acreditación del PR de issue 04 y evidencias de revisión
de PR siguen pendientes. RF-35 no está implementado. No se despliega en internet ni
se contratan servicios; issue #10 permanece abierta para decisión de dirección.

Las entradas siguientes son historia de sus respectivas ejecuciones: sus fallos,
pendientes y atribuciones no se reescriben como si hubieran ocurrido de otra forma.
La matriz final de aceptación contiene los resultados nuevos del código consolidado.

## 2026-12-07 — Issue 01: Configuración inicial y base de datos

**Rama:** `issue-01-configuracion-inicial` · **Dirección del proyecto:** responsable humana del repositorio.

| # | Agente / herramienta | Rol (AGENTS §11) | Tarea | Resultado | Revisión humana |
|---|---|---|---|---|---|
| 1 | Claude Code (Claude Sonnet 5.5), sesión principal | Análisis | Lectura de `PRD_SIRA.md`, `AGENTS.md` y la issue #1 de GitHub. Identificó dos decisiones pendientes que bloqueaban la issue: precisión decimal (§13.5) y transporte MCP (§13.2) | Las dos preguntas se escalaron a la directora antes de implementar | La directora eligió NUMERIC(14,4) para cantidades y costos, (14,2) para importes y (14,6) para factores, y un servicio MCP HTTP en Compose |
| 2 | Claude Code, sesión principal | Arquitectura y desarrollo | Docker Compose (4 servicios, volúmenes, healthchecks), backend FastAPI, modelo de datos de 13 tablas con restricciones, migración Alembic, endpoint `/api/v1/salud`, frontend React + TS + Vite con nginx y esqueleto del servidor MCP | Código, migración `c22c215cf9d6` y pruebas | Pendiente: revisión del PR |
| 3 | Claude Code, sesión principal | Pruebas / QA | Ejecución de pruebas contra PostgreSQL real. Verificación manual con `curl`, `psql` y el navegador integrado de Claude Code: estado conectado, backend caído y recuperación. Prueba de persistencia con `docker compose down`/`up` | Se detectó y corrigió un defecto: nginx cacheaba la IP del backend y esperaba 60 s si estaba caído. Se resolvió con `resolver` de Docker y `proxy_connect_timeout 5s` | — |
| 4 | Subagente de Claude Code (general-purpose), en modo solo lectura | Revisión de código | Revisión independiente frente al PRD §9, AGENTS, seguridad y alcance | 0 hallazgos bloqueantes, 3 importantes y 7 menores (detalle abajo) | — |
| 5 | Claude Code, sesión principal | Desarrollo | Corrección de los hallazgos de la revisión, nueva ejecución de las pruebas y nueva verificación manual | Ver la tabla de hallazgos | Pendiente: revisión del PR |

### Hallazgos de la revisión de código y su resolución

| Hallazgo | Severidad | Resolución |
|---|---|---|
| Una contraseña con `@ : / # %` rompía `DATABASE_URL` en Compose | Importante | Corregido: el backend arma la URL con `URL.create` a partir de `POSTGRES_*`. Prueba `test_configuracion.py` |
| El MCP compartía la red con PostgreSQL | Importante | Corregido: redes `datos`, `ia` y `web`. Verificado que `db` no es alcanzable desde `mcp` ni desde `frontend` |
| Diferencias de modelo frente al PRD §9 (proveedor de factura nullable en borrador, unicidad que incluye `REVERTIDA`, columnas añadidas) | Importante | **Escalado a la directora** en el PR; documentado en `specs/data-model.md` |
| Sin `connect_timeout` a PostgreSQL | Menor | Corregido: 3 s |
| Sin motivo obligatorio en salidas, ajustes y reversiones, y reversión sin referencia | Menor | Corregido con `CHECK` y pruebas |
| `numero_normalizado` vacío aceptado en una factura registrada | Menor | Corregido con `CHECK` y prueba |
| Sin pruebas de los `CHECK` de importes de factura y `tamano_bytes` | Menor | Corregido: pruebas añadidas |
| `env_file=".env"` dependía del directorio de trabajo | Menor | Corregido: eliminado |
| nginx limita el cuerpo a 1 MB (afecta las cargas de 20 MB) | Menor | Anotado para la issue 05 en `specs/architecture.md` |
| Sin espacio para los datos de un producto o proveedor nuevo pendiente (RF-29) | Menor | Anotado para la issue 06 en `specs/data-model.md` |

### Evidencia (salidas reales)

- Backend: `49 passed, 1 warning` (aviso de deprecación de Starlette sobre `httpx`).
- MCP: `3 passed`.
- Frontend: `tsc -b`, `oxlint` y `vite build` sin errores.
- `GET /api/v1/salud` → `{"estado":"ok","base_datos":"ok","revision_migracion":"c22c215cf9d6","archivos":"ok"}` (HTTP 200).
- Persistencia: la fila `VERIFICACION-PERSISTENCIA-ISSUE-01` (id 1, `creado_en` 2026-12-07 16:59:35 UTC) y el archivo del volumen siguen presentes tras `docker compose down` y `up`.

### Observaciones

- La migración inicial se ajustó antes de integrarse a `main` para incluir los `CHECK` de la revisión, en lugar de añadir una segunda migración en el mismo PR. Por eso la base de desarrollo se recreó con `alembic downgrade base` y `upgrade head`.
- Los commits y el PR los realiza la responsable del proyecto. La IA no hizo commits.

## 2026-12-07 — Issue 01: revisión de arquitectura con la skill `architecture-patterns`

**Solicitud de la dirección:** revisar la arquitectura de la issue 01 con la skill `architecture-patterns`, corregir problemas de diseño sin sobreingeniería y documentar el resultado.

**Skill usada:** `architecture-patterns` (origen `wshobson/agents`, instalada localmente en `.claude/skills/` y `.agents/skills/` y no versionada según `.gitignore`). Se leyeron `SKILL.md` y `references/advanced-patterns.md`, en particular las secciones sobre inyección de dependencias y ciclos de dependencias. La skill la ejecutó Claude Code (Claude Sonnet 5.5) en la sesión principal, en los roles de arquitectura y desarrollo.

**Método:** mapa de importaciones entre capas (`grep` sobre `backend/app`), comparación con las reglas de la skill (dependencias hacia dentro, controladores delgados, sin efectos al importar, dominio sin frameworks, pruebas sin infraestructura) y contraste con AGENTS §3, §5 y §10, que prevalecen sobre la skill.

### Hallazgos y cambios

| # | Problema (patrón de la skill) | Cambio | Archivos |
|---|---|---|---|
| 1 | El router `salud` ejecutaba SQL y accedía al sistema de archivos ("toda la lógica en el controlador") | Se extrajo `services/salud.py::verificar_salud(sesion, archivos_dir)`, sin FastAPI. El router solo traduce a HTTP (200/503) | `app/services/salud.py` (nuevo), `app/api/v1/salud.py` |
| 2 | La configuración se leía dentro del router con una llamada directa, lo que obligaba a parchear módulos en las pruebas | Inyección con `Depends(obtener_configuracion)`; las pruebas usan `app.dependency_overrides` | `app/api/v1/salud.py`, `tests/test_salud.py` |
| 3 | `db/session.py` creaba el motor al importarse (efecto secundario al importar; acoplaba cualquier import a la configuración) | Motor y fábrica de sesiones diferidos con `lru_cache` | `app/db/session.py`, `tests/conftest.py` (comentario) |
| 4 | `models/enums.py` mezclaba enumerados de dominio con una fábrica de tipos SQLAlchemy ("framework en el dominio") | `columna_enum` pasa a `db/base.py`, y `enums.py` queda en Python puro, reutilizable por schemas y servicios | `app/models/enums.py`, `app/db/base.py`, 5 modelos |
| 5 | Nada impedía que la regla de capas se degradara (la skill sugiere `pydeps`) | `tests/test_arquitectura.py` comprueba con `ast` las importaciones prohibidas por capa, sin dependencias nuevas | `tests/test_arquitectura.py` (nuevo) |
| 6 | El caso de PostgreSQL caído no tenía prueba (la skill propone dobles en memoria para probar sin infraestructura) | Doble de prueba de sesión que falla: el servicio informa `base_datos: error` y el endpoint devuelve 503 sin exponer detalles | `tests/test_salud.py` |

### Decisiones: qué no se adoptó

- **Entidades de dominio puras con mapeadores y repositorios abstractos (Clean y Hexagonal completas):** se rechazaron por sobreingeniería. Duplicarían 13 entidades, y AGENTS §5 y §10 exigen restricciones y bloqueos en PostgreSQL probados contra la base real, cosa que un repositorio en memoria no reproduce.
- **Eventos de dominio y outbox:** no aplican (PRD §9: sin tareas programadas; la auditoría va en la misma transacción).
- **Contenedor de inyección de dependencias:** `Depends` de FastAPI basta.
- **Frontend y MCP:** sin cambios. La pantalla temporal se reemplaza en la issue 02, y los hosts permitidos del MCP se anotaron como deuda para la issue 10.
- **Pautas para issues futuras** (documentadas en `specs/architecture.md`): funciones puras para el reorden, la variación de costos y la conversión de unidades (04, 07 y 08); puerto `ExtractorFacturas` con adaptador MCP y doble de prueba, y el esquema PRD §8.1 como capa anticorrupción (05); `entrada` como raíz de agregado y libros mayores que solo crecen (06).

### Resultados (salidas reales)

- Una primera ejecución falló en el `conftest` con `ConnectionTimeout` porque los contenedores estaban detenidos (`Exited (0)`, detenidos fuera de esta sesión). Tras `docker compose up -d --build --wait`, los 4 servicios quedaron `healthy`.
- Backend: `58 passed, 1 warning` (antes 49). Se añadieron 7 pruebas de arquitectura y 2 de salud con doble de prueba.
- Comprobación manual de la regla de capas: `services → fastapi` y `models → app.services` se detectan como violaciones, y `schemas → app.models.enums` se permite.
- MCP: `3 passed`. Frontend: `typecheck`, `lint` y `build` con código de salida 0.
- `GET /api/v1/salud` a través del frontend → HTTP 200. La fila de persistencia (id 1) sobrevivió también a la detención externa de los contenedores.

**Revisión humana:** pendiente en el PR de la issue 01.

## 2026-12-07 — Issue 02: Interfaz y navegación

**Rama:** `issue-02-interfaz-navegacion`, creada desde `issue-01-configuracion-inicial` porque el PR de la issue 01 todavía no está fusionado en `main`.

**Skill usada:** `frontend-design` (instalada localmente en `.claude/skills/` y no versionada). La ejecutó Claude Code (Claude Sonnet 5.5) en la sesión principal, siguiendo el proceso de su `SKILL.md`:

1. **Tema y público.** Se fijaron antes de diseñar:
   - Tema: recepción de mercancía en un negocio de materiales de construcción.
   - Público: una persona que registra facturas y decide qué reabastecer.
   - Tarea principal: registrar entradas sin errores y ver de inmediato qué falta.
2. **Plan de tokens.** Color, tipografía, disposición y principios, con bocetos ASCII.
3. **Revisión del plan frente a los valores por defecto de la skill.** Se descartaron:
   - el menú azul marino de "panel SaaS";
   - las tarjetas con sombra suave;
   - las etiquetas en mayúsculas;
   - Inter/Roboto y la monoespaciada para cifras;
   - el anillo de foco del navegador.

   El detalle está en `specs/interfaz.md`.
4. **Construcción y autocrítica con capturas.** Se usaron capturas del navegador integrado en escritorio (800 × 600) y móvil (375 × 812).

**Decisiones de la dirección (2026-12-07), tomadas antes de implementar:**

| Decisión | Resultado |
|---|---|
| Dirección visual | "Albarán de almacén", la propuesta recomendada entre las tres que se presentaron |
| Ruteo | React Router |
| Biblioteca de consultas HTTP | Se decide en la issue 04 |
| Dependencias | Se aprobaron Vitest + Testing Library y `lucide-react`. No se aprobó empaquetar la fuente Archivo, por lo que se usa Bahnschrift (DIN), incluida en Windows, sin descargas |

**Decisiones de diseño:**

- **Elemento memorable:** la pestaña activa del menú es papel unido a la hoja de trabajo, con esquinas cóncavas.
- **Paleta de materiales del almacén:**
  - cemento `#E3E6E2`
  - papel `#FBFBF8`
  - grafito `#22272B`
  - azul calco `#2B4C9B`
  - amarillo señal `#F5C400`
  - rojo sello `#B83220`
- **Anillo de foco:** grafito con halo amarillo de cinta de seguridad.
- **Estados:** nunca se expresan solo con color; siempre llevan icono y texto.
- **Sin datos simulados:** los módulos no implementados muestran un estado vacío que explica lo que podrán hacer. La campana acepta la lista real de alertas, pero hasta la issue 08 recibe `null` y no inventa alertas.
- **Catálogo de componentes:** con datos de demostración, solo en desarrollo (`/desarrollo/componentes`). Vite lo excluye de la compilación de producción.

| # | Agente / herramienta | Rol (AGENTS §11) | Tarea | Resultado | Revisión humana |
|---|---|---|---|---|---|
| 1 | Claude Code (Claude Sonnet 5.5), sesión principal | Análisis y diseño | Lectura del PRD §11, de la issue #2 y de la implementación de la issue 01. Plan de diseño con la skill `frontend-design` | Tres preguntas escaladas a la directora (dirección visual, ruteo y dependencias). `specs/interfaz.md` | La directora eligió la dirección visual, el ruteo y las dependencias (tabla de arriba) |
| 2 | Claude Code, sesión principal | Desarrollo | Tokens, estilos base, layout, menú lateral, rutas, páginas de módulo y 404, `Boton`, `Alerta`, `Modal`, `DialogoConfirmacion`, avisos, `Campana`, `EstadoServicios` y catálogo de desarrollo | Código en `frontend/src/` | Pendiente: revisión del PR |
| 3 | Subagente de Claude Code (general-purpose) | Desarrollo | `Tabla`, `Paginacion`, `BarraFiltros` y `Campo` (`EntradaTexto`, `Selector`, `AreaTexto`), con sus pruebas, a partir de la especificación y de los tokens | 4 componentes y 19 pruebas aprobadas. La sesión principal los revisó y verificó en el navegador | — |
| 4 | Claude Code, sesión principal | Pruebas / QA | Verificación manual en el navegador integrado: escritorio, móvil, menú, campana, tabla (datos, carga, vacío y error), avisos, diálogo de confirmación y 404 | Se encontraron y corrigieron tres defectos: el foco se perdía al abrir el menú móvil, no volvía tras Esc y el diálogo de confirmación lo ponía en la X en vez de en "Cancelar" | — |
| 5 | Subagente de Claude Code (general-purpose) | Pruebas / QA | Suites de navegación, menú móvil, campana, modal, confirmación, avisos y estado de servicios, sin modificar código de producción | 7 archivos y 61 pruebas nuevas, 80 en total aprobadas. No encontró defectos. Señaló que un `500` de salud se mostraba como "Sin conexión" | — |
| 6 | Subagente de Claude Code (general-purpose), solo lectura | Revisión de código | Revisión independiente: alcance, español, accesibilidad, diseño, React, arquitectura y seguridad. Calculó el contraste WCAG de los tokens y comprobó que el catálogo no llega a `dist` | 0 bloqueantes, 3 importantes y 11 menores (detalle abajo) | — |
| 7 | Claude Code, sesión principal | Desarrollo y QA | Corrección de los hallazgos, pruebas nuevas, comprobación por mutación, nueva verificación en el navegador y en Docker | 91 pruebas aprobadas; ver la tabla de hallazgos | Pendiente: revisión del PR |

### Hallazgos de la revisión de código y su resolución

| Hallazgo | Severidad | Resolución |
|---|---|---|
| `Modal` no se sincronizaba si el navegador cerraba el `<dialog>` por su cuenta (Chrome, segundo Esc mientras está bloqueado) | Importante | Corregido: `onClose` vuelve a mostrarlo si está bloqueado y, si no, llama a `alCerrar`; el foco vuelve igualmente al disparador. Dos pruebas nuevas. Verificado en Chromium: dos Esc durante "Desactivar producto" no cierran el diálogo |
| Sin indicador de foco en Alto contraste de Windows (`outline: none` y solo `box-shadow`) | Importante | Corregido: `outline: 2px solid transparent` |
| En móvil, la marca de la pestaña activa tapaba el anillo de foco (especificidad) | Importante | Corregido: se combinan ambas sombras en `:focus-visible`. Verificado con captura |
| Botones que se deshabilitan a sí mismos pierden el foco ("Desactivar producto" al cargar, "Siguiente" en la última página, "Verificar la conexión") | Menor | Corregido: `Boton` usa `aria-disabled` e ignora los clics (`cargando`, nueva prop `noDisponible`), y lo mismo hace `EstadoServicios`. Pruebas de conservación del foco |
| El menú móvil abierto no se cerraba al pasar a escritorio y se reabría al volver | Menor | Corregido con un ajuste de estado durante el renderizado. Prueba con `matchMedia` cambiante, comprobada por mutación |
| El enlace "Saltar al contenido" escapaba del panel móvil, y el panel no se declaraba modal | Menor | Corregido: el enlace queda inerte con el menú abierto y el panel lleva `role="dialog"` y `aria-modal` |
| Halo de foco sobre toda la hoja al navegar, y la redirección inicial movía el foco | Menor | Corregido: sin anillo en `main` y sin mover el foco en navegaciones `REPLACE`. Prueba comprobada por mutación |
| `useConsultaMedia` volvía a suscribirse en cada renderizado | Menor | Corregido con `useCallback` |
| Avisos: temporizadores sin limpiar, posible doble anuncio de errores y sin pausa para leer | Menor | Corregido: un temporizador por aviso que se limpia al desmontar, errores fuera de la zona `aria-live` y pausa con el puntero o el foco. Tres pruebas nuevas |
| El panel móvil usaba `100vh` (el pie quedaba tapado en iOS y Android) | Menor | Corregido: altura por `inset` |
| La campana no se cerraba al salir con Tab | Menor | Corregido: se cierra en `blur` hacia fuera. Prueba nueva |
| `AlertaExistencias` estaba definido en `components/ui` | Menor | Movido a `types/alertas.ts` y marcado como provisional hasta el contrato de `GET /alertas` (issue 08) |
| Desviaciones de `specs/interfaz.md`: borde de la hoja, ancho de lectura, sombra difusa, celdas en DIN condensada, contraste 6:1 | Menor | Sombra cambiada a dura y celdas en SemiCondensed. En la especificación se documentan la hoja sin borde (para que la pestaña se funda con ella), el ancho de lectura limitado a los textos y el contraste real de 5,8:1 |
| `align-items` declarado dos veces | Menor | Corregido |

QA aportó además un hallazgo propio: un `500` o una respuesta inválida de salud se mostraba como "Sin conexión con el servidor". Se corrigió: ahora aparece "El servidor respondió con un error", con prueba.

### Resultados (salidas reales)

- Frontend: `Test Files 11 passed (11)` · `Tests 91 passed (91)`. `npm run typecheck`, `npm run lint` y `npm run build` terminan con código 0. Paquete de 280,43 kB (89,83 kB con gzip).
- Contraste WCAG calculado por el revisor: todos los pares de texto cumplen AA. El menor es el grafito suave sobre cemento, con 4,79:1.
- Docker: `docker compose up -d --build --wait` levanta los 4 servicios `healthy`. Por nginx, `/`, `/dashboard`, `/productos`, `/auditoria` y una ruta inexistente → `200`; `GET /api/v1/salud` → `200`.
- Compilación de producción en el navegador: la consola no registra errores y `/desarrollo/componentes` muestra "Página no encontrada". Buscar `DEMO-01`, "Catálogo de componentes" o `desarrollo/componentes` en `/usr/share/nginx/html/assets` no devuelve ninguna coincidencia.
- Backend, MCP y `docker-compose.yml`: sin cambios en esta issue.

### Observaciones

- Durante la verificación en desarrollo, la consola mostró un error de orden de hooks tras una recarga en caliente de `useConsultaMedia`. Es propio del reemplazo de módulos en caliente de Vite: no apareció tras recargar ni en la compilación de producción.
- Los commits y el PR los realiza la responsable del proyecto. La IA no hizo commits.

---

## 2026-12-07 — Issue 02: rediseño sobrio y menú lateral plegable (skill `frontend-design`, segunda pasada)

**Rama:** `issue-02-interfaz-navegacion` (la misma de la issue 02; el cambio queda dentro de su alcance).

**Petición de la dirección:** una interfaz más profesional, limpia y consistente para un sistema empresarial de inventario. Incluye:

- Menú lateral que se pueda expandir, contraer y ocultar.
- Contraído, solo iconos con tooltip.
- Botón accesible para plegar o mostrar el menú.
- Contenido que se ajusta solo.
- Preferencia conservada al recargar.
- Paleta sobria, sin decoración, sombras exageradas ni degradados.
- Transiciones discretas.
- Diseño adaptable y accesible.
- Revisión de todos los módulos en el navegador.

**Skill usada:** `frontend-design` (local, en `.claude/skills/`, no versionada). La ejecutó Claude Code (Claude Sonnet 5.5) en la sesión principal, siguiendo el proceso de su `SKILL.md`:

1. **Plan de tokens.** Paleta, escala tipográfica, radios, sombra, duraciones y bocetos ASCII de los tres estados del menú.
2. **Revisión del plan frente a los valores por defecto.** Se descartaron:
   - la plantilla blanco + gris-50 + Inter + azul `#2563EB`;
   - las tarjetas con sombra gris;
   - los tooltips de píldora con flecha;
   - un único botón hamburguesa que cicla tres estados;
   - la sombra desplazada de la primera pasada;
   - los títulos de 40 px.

   La tabla está en `specs/interfaz.md`, en "Segunda pasada".
3. **Construcción y autocrítica con capturas** del navegador integrado a 1280 × 800, 1024 × 768, 768 × 1024 y 375 × 812.

No se usaron subagentes en esta pasada: el diseño, el código, las pruebas y la verificación los hizo la sesión principal.

### Cambios

| Área | Antes (primera pasada) | Después |
|---|---|---|
| Paleta | cemento `#E3E6E2`, grafito `#22272B`, azul calco `#2B4C9B`, rojo sello `#B83220`, amarillo `#F5C400` | cemento `#E8EAE7`, papel `#FCFCFB`, grafito `#1D2327`, azul calco `#24458F`, rojo sello `#B0301E`, amarillo `#F2C200`; nuevos `borde-control` `#7C858B` (3,66:1, WCAG 1.4.11) y fondos tenues para estados. Todos los textos cumplen AA; el menor es el grafito suave sobre cemento, con 5,38:1 |
| Tipografía | Títulos de 40 px | Escala 12/13/14/15 (cuerpo)/18/22/28 px; encabezados con peso 600 |
| Forma y sombra | Radio de 2 px en controles; sombra dura `4px 4px 0` | Radios de 4 px en controles, 6 px en tarjetas y tablas y 8 px en la hoja; `--sombra-flotante` solo en modal, campana, avisos y tooltips |
| Menú lateral | Fijo de 240 px | Expandido (240 px), contraído (64 px, iconos con tooltip) u oculto (0 px, inerte). La pestaña activa unida a la hoja se mantiene también contraído. Transición de rejilla de 200 ms, anulada con `prefers-reduced-motion` |
| Preferencia | — | `usePreferenciaMenu`: `localStorage` `sira.preferencias.menu`; valores ilegibles o almacenamiento no disponible vuelven al estado inicial. En móvil se ignora sin borrarse |
| Componentes nuevos | — | `BotonIcono` (etiqueta como nombre accesible y tooltip), `Tarjeta`, tooltip (`Tooltip.module.css` + `useTooltipDescartable`, Esc lo oculta) y `EstadoServicios compacto` |
| Componentes rediseñados | — | `Boton`, `Campo`, `Tabla`, `BarraFiltros`, `EncabezadoPagina`, `EstadoVacio`, `Insignia`, `Alerta`, `Modal`, `Campana`, `ProveedorAvisos` y `Paginacion`: controles de 36 px, filas de 44 px, bordes de 1 px, cabeceras en papel tenue |
| Páginas | Estado vacío suelto en la hoja | Páginas de módulo y 404 con el estado vacío dentro de una `Tarjeta`; catálogo de desarrollo reorganizado en tarjetas |

Fuera de alcance, sin cambios: rutas, funcionalidades, backend, MCP y `docker-compose.yml`. No se añadieron dependencias ni datos simulados.

### Problemas encontrados durante el trabajo

- **CSS vacío de Vite.** Vite sirvió módulos CSS vacíos (clases sin estilo) porque leyó los archivos mientras se escribían. Se resolvió volviendo a guardarlos; no afecta a la compilación.
- **`matchMedia` contaminaba otras pruebas.** El simulacro de `matchMedia` de una prueba de móvil se filtraba a las siguientes. `src/test/configuracion.ts` ahora reinstala el simulacro de escritorio y limpia `localStorage` antes y después de cada prueba.
- **Error de orden de hooks en desarrollo.** Tras editar `LayoutPrincipal` con recarga en caliente, la consola de desarrollo mostró un error de orden de hooks. No se repitió en una carga limpia ni en la compilación de producción, cuya consola quedó sin errores.
- **Captura transparente del modal.** La primera captura del modal lo mostró semitransparente porque se tomó durante la animación de entrada de 180 ms. Una segunda captura confirmó que se ve opaco.

### Resultados (salidas reales)

- **Frontend:** `Test Files 14 passed (14)` · `Tests 114 passed (114)`.
  - Las pruebas nuevas cubren el menú plegable (7), `usePreferenciaMenu`, `BotonIcono` (3), `Tarjeta` (3) y `EstadoServicios` compacto.
  - `tsc -b` y `npm run lint` sin errores.
  - `npm run build`: JS de 284,98 kB (91,11 kB con gzip) y CSS de 18,69 kB (4,42 kB con gzip).
- **Comprobación por mutación:**
  - Ignorar la preferencia guardada (iniciar siempre con el estado inicial) hace fallar 4 pruebas.
  - Dejar el menú oculto sin `inert` hace fallar 1.
  - Ambas mutaciones se revirtieron.
- **Navegador, desarrollo (`localhost:5173`):**
  - Contraer deja el menú en 64 px, conserva el foco en el botón y guarda la preferencia. Los enlaces mantienen su nombre accesible y el tooltip aparece con el puntero y con el foco; Esc lo oculta.
  - Ocultar deja el menú en 0 px e inerte, la hoja ocupa todo el ancho y el foco queda en "Mostrar menú".
  - La preferencia sobrevive a la recarga completa.
  - En móvil, el panel se abre expandido, con `role="dialog"`, el foco en "Cerrar menú" y cierre con Esc.
  - Los 7 módulos y la 404 se revisaron en los cuatro tamaños: `h1` de 28 px, tarjeta presente, un solo enlace activo y sin desbordamiento horizontal.
  - En el catálogo se revisaron botones, insignias, campana, alertas, avisos, modal, filtros, tabla, paginación, formulario y estado vacío.
- **Docker / producción (`127.0.0.1:8080`):**
  - `docker compose up -d --build --wait` deja los 4 servicios `healthy`.
  - `/`, `/dashboard`, `/productos`, `/auditoria`, una ruta inexistente y `/api/v1/salud` responden `200`.
  - El catálogo no está en `/usr/share/nginx/html/assets`.
  - En el navegador, contraer, recargar (sigue contraído, 64 px) y ocultar (0 px, inerte, foco en "Mostrar menú") funcionan.
  - La consola no muestra errores.

### Revisión humana

Pendiente: la directora revisa el diseño y el PR. Los commits y el PR los realiza la responsable del proyecto; la IA no hizo commits.

---

## 2026-12-07 — Issue 02: paleta "tinta azul calco" (skill `frontend-design`, tercera pasada)

**Petición de la dirección:** "lo quiero más colorido y más premium".

**Proceso:** Claude Code (Claude Sonnet 5.5), en la sesión principal y sin subagentes, siguió la skill `frontend-design`:

1. **Tres direcciones con bocetos.** Se presentaron a la directora:
   - tinta azul calco (recomendada);
   - señalización por módulo, con un color por módulo;
   - petróleo y latón.

   **Decisión de la dirección: tinta azul calco.**
2. **Revisión frente a los valores por defecto.** Se descartaron el menú azul marino SaaS con fila activa azul brillante, los degradados, un acento de color distinto por tarjeta y el anillo de foco azul sobre fondo oscuro. Esto revisa una decisión de la primera pasada (menú cemento), a pedido de la dirección. El detalle está en `specs/interfaz.md`, en "Tercera pasada".
3. **Contraste calculado** (fórmula WCAG) antes de construir, para todos los pares nuevos. El menor es el texto suave del menú en hover, con 6,2:1.
4. **Construcción y autocrítica con capturas:**
   - Productos, Entradas y Facturas a 1280 × 800.
   - Catálogo de componentes: botones, insignias, mensajes, filtros, tabla, paginación, formulario y estado vacío.
   - Menú contraído con foco de teclado y tooltip.
   - Panel móvil a 375 × 812.

**Cambios:**

- Tokens:
  - `--tinta` `#14234A` y sus variantes de texto, hover y línea.
  - Azul de acción `#2952C4`.
  - Neutros enfriados (`--cemento` `#E6E9EF`, `--grafito` `#1B2230`).
  - `--tooltip-fondo` y `--tooltip-texto`.
  - Sombra flotante teñida de tinta.
- Menú lateral: fondo de tinta, con los tokens neutros redefinidos dentro del menú (así `BotonIcono` y `EstadoServicios` se adaptan sin estilos propios), cinta amarilla en la marca y anillo de foco amarillo.
- Componentes y páginas:
  - Cabecera de `Tabla` en azul calco tenue y el icono de `EstadoVacio` en azul.
  - Velos de modal y menú móvil teñidos de tinta.
  - `EncabezadoPagina` con prop `icono`, el sello del módulo, decorativo y con `aria-hidden`.
  - `PaginaModulo` lo usa y muestra un icono de obra en curso en su estado vacío.

Sin cambios de funcionalidad, rutas ni datos, y sin dependencias nuevas.

**Resultados (salidas reales):**

- `Test Files 15 passed (15)` · `Tests 117 passed (117)`, con 3 pruebas nuevas de `EncabezadoPagina`.
- `tsc -b` y `npm run lint` sin errores.
- `npm run build`: JS de 285,61 kB (91,29 kB con gzip) y CSS de 19,74 kB (4,66 kB con gzip).
- Consola del navegador sin errores en desarrollo.
- `docker compose up -d --build --wait frontend` reconstruye el contenedor, que queda `healthy`.

**Revisión humana:** pendiente. Los commits los hace la responsable del proyecto.

## 2026-12-07 — Issue 03: Autenticación y seguridad

**Rama:** `issue-03-autenticacion-seguridad`, creada desde el commit `c3a2cde` (issue 02). La responsable del proyecto hace los commits; no se hizo ningún commit, push ni PR, y la issue sigue abierta.

**Skills usadas** (instaladas en `.claude/skills/`, no versionadas):

- **`architecture-patterns`:** diseño de la autenticación sobre las capas existentes (`core`, `models`, `repositories`, `services`, `api/v1`):
  - reglas de tiempo como funciones puras (`normalizar_identificador`, `segundos_de_bloqueo`, `sesion_vigente`) con pruebas unitarias sin base de datos;
  - el reloj como dependencia sustituible;
  - protección por defecto con un router privado.
  - Lo que no se adoptó está en `specs/architecture.md`: puerto abstracto de sesiones, middleware global y JWT.
- **`frontend-design`:** pantalla "Iniciar sesión", coherente con el diseño aprobado "albarán de almacén, tinta azul calco". El elemento distintivo es la columna de tinta con la pestaña de papel "Iniciar sesión" unida a la hoja, como la pestaña activa del menú. Se revisó con capturas en escritorio y a 375 px. Detalle en `specs/interfaz.md`.

**Decisiones de la dirección (2026-12-07), tomadas antes de implementar:**

| Decisión | Resultado |
|---|---|
| Mecanismo de sesión (AGENTS §13.3) | Cookie con sesión en PostgreSQL y token CSRF |
| Registro de intentos | Tabla en PostgreSQL (5 fallos en 15 min por identificador e IP → `429`) |
| Expiración | 30 min de inactividad; 8 h como máximo |
| Dependencia de hash | `argon2-cffi` (Argon2id) |

| # | Agente / herramienta | Rol (AGENTS §11) | Tarea | Resultado | Revisión humana |
|---|---|---|---|---|---|
| 1 | Claude Code (Claude Sonnet 5.5), sesión principal | Análisis y arquitectura | Lectura de `PRD_SIRA.md`, de la issue #3 y de las issues 01 y 02. Diseño con `architecture-patterns` | Cuatro decisiones escaladas a la directora (tabla de arriba). `specs/architecture.md`, `specs/api.md`, `specs/data-model.md` | La directora eligió las cuatro opciones recomendadas |
| 2 | Claude Code, sesión principal | Desarrollo (backend) | Configuración, primitivas criptográficas, modelos, migración, repositorios, servicios, sembrado de la cuenta, endpoints, dependencia de sesión, errores en español, Docker y nginx | Código en `backend/` y 32 pruebas (reglas, API y cuenta administrativa) contra PostgreSQL | Pendiente: revisión del PR |
| 3 | Subagente de Claude Code (general-purpose), "Frontend session layer for SIRA" | Desarrollo (frontend) | Cliente HTTP con CSRF en memoria, `ProveedorSesion`, `RutaProtegida`, primera versión del formulario, cierre de sesión en la barra superior y pruebas. Solo tocó `frontend/` | `npm test`: 21 archivos y 187 pruebas aprobadas (antes 117); typecheck, lint y build sin errores. En el navegador, sin sesión `/productos` lleva a `/iniciar-sesion` | La sesión principal revisó el código |
| 4 | Claude Code, sesión principal | Diseño (frontend) | Rediseño de `PaginaInicioSesion` con `frontend-design` y botón para mostrar u ocultar la contraseña | 187 pruebas aprobadas, tras ajustar 3 consultas `getByRole('status')` que fallaban porque el estado de servicios añade un segundo `status` | — |
| 5 | Subagente de Claude Code (general-purpose), solo lectura | Revisión de seguridad, 1.ª pasada | Revisión del backend: sesión, CSRF, Argon2, límite de intentos, errores, nginx | 0 bloqueantes, 2 importantes (I-1, I-2) y 9 menores (M-1 a M-9), más huecos de cobertura | — |
| 6 | Claude Code, sesión principal | Desarrollo | Corrección de I-2, M-1, M-2, M-3, M-7, M-8 y M-9 (tabla de abajo) y comprobación por mutación | 90 pruebas de backend aprobadas. La mutación "router privado abierto" sobrevivía y se añadió una prueba que la detecta | — |
| 7 | Subagente de Claude Code (general-purpose) | Pruebas / QA | Pruebas para los huecos de cobertura, sin tocar código de producción | 40 pruebas nuevas: 17 de backend en `test_autenticacion_seguridad.py` y 23 de frontend en `CriteriosAutenticacion.test.tsx`. Backend: 107 aprobadas. Frontend: 209 aprobadas y 1 `it.fails` que documentaba un defecto real (F-1). Observó que las respuestas de error de `/sesion` no llevan `no-store` | — |
| 8 | Mismo subagente de seguridad, 2.ª pasada | Revisión de seguridad | Verificación de las correcciones y revisión del frontend | 6 de 7 correcciones verificadas. Residuales: R-1 (importante), R-2 a R-4 y F-1 a F-3 (menores). Sin bloqueantes | — |
| 9 | Claude Code, sesión principal | Desarrollo y QA | Corrección de R-1, F-1 y F-2, más un defecto intermitente encontrado al repetir la suite, con pruebas y mutación. Documentación de R-2, R-4 y la observación de QA | Backend: 108 aprobadas. Frontend: 211 aprobadas, 8 de 8 ejecuciones completas seguidas en verde | Pendiente: revisión del PR |

### Hallazgos de seguridad y su resolución

| # | Hallazgo | Resolución |
|---|---|---|
| I-1 | Tras nginx todas las peticiones comparten la IP del proxy: el límite actúa por identificador y alguien puede bloquear la cuenta | **No aplicado; pendiente de decisión de la dirección.** Los puertos solo se publican en `127.0.0.1`, así que solo puede hacerlo alguien con acceso a la máquina. Una solución requeriría una IP fija para nginx y `--forwarded-allow-ips` |
| I-2 | Argon2 (64 MiB) se calculaba con la conexión y el bloqueo retenidos: una ráfaga agotaba la memoria o el pool | Inicio de sesión en tres fases y semáforo de 4 cálculos. Pruebas de concurrencia (8 hilos → exactamente 5 fallos) y de bloqueo libre durante Argon2 |
| R-1 | El semáforo bloqueaba en lugar de rechazar: se podían agotar los 40 hilos de la API | Espera de 1 s como máximo y luego `503` con `Retry-After: 2`; el intento se borra porque no se comprobó la contraseña. Prueba `test_sin_turno_para_argon2_responde_503_y_el_intento_no_cuenta`, que falla si no se borra el intento (mutación) |
| M-1 | Los parámetros SQL podían aparecer en los errores | `hide_parameters=True`; el sembrado solo registra el tipo de error |
| M-2 / R-2 | El identificador se guardaba en claro (puede ser una contraseña escrita en el campo equivocado) | Se guarda su SHA-256. **Residual R-2:** sin sal, un identificador de diccionario se recupera. Para resolverlo haría falta un HMAC con una clave nueva del servidor (otra variable de entorno). **Pendiente de decisión**; hoy se acepta por la retención de 1 día |
| M-3 | nginx no enviaba cabeceras de seguridad y revelaba su versión | CSP estricta, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: same-origin` y `server_tokens off`. **R-4:** la CSP bloquea Swagger UI por el puerto 8080; la documentación se usa por el 8000 (documentado en `README.md` y `specs/api.md`) |
| M-4 | OpenAPI público y revisión de migración en `/salud` | **No aplicado; pendiente de decisión.** Aceptable con los puertos en `127.0.0.1` |
| M-5 | `SESION_COOKIE_SEGURA` es `false` por defecto en Compose | **No aplicado; pendiente de decisión.** Hace falta para el acceso por `http://127.0.0.1`; debe ser `true` detrás de HTTPS |
| M-6 | La contraseña de la cuenta queda en el entorno del proceso de la API | **No aplicado; pendiente de decisión.** Su impacto requiere acceso local |
| M-7 | Iniciar sesión de nuevo dejaba viva la sesión anterior del navegador | Se revoca, solo si el nuevo inicio tiene éxito. Prueba de QA |
| M-8 | Las respuestas con el token CSRF podían guardarse en caché | `Cache-Control: no-store` en las respuestas correctas de `/sesion`. Los errores no lo llevan (observación de QA), pero no contienen el token |
| M-9 | Un JSON mal formado devolvía un campo vacío | `campo: "solicitud"` |
| R-3 | La migración `b1f1d149bb63` se editó después de aplicarla en local | Se deshizo y se volvió a aplicar en `sira` y `sira_test`. Ninguna otra base la tiene: **no hay que aplicar la versión antigua en otro sitio** |
| F-1 | `consultarSesion` guardaba el token CSRF aunque la respuesta fuera obsoleta. Lo detectaron QA y la revisión por separado | El token solo se guarda en `ProveedorSesion` si la respuesta es de la generación actual. La prueba `it.fails` de QA pasó a `it` y está en verde |
| F-2 | Un `401` de una petición lanzada antes de iniciar sesión borraba el token nuevo y mostraba "sesión expirada" | El cliente solo trata un `401` como sesión no válida si el token no cambió desde que salió la petición. Prueba nueva en `cliente.test.ts`, que falla al revertir la corrección (mutación) |
| F-3 | Al cerrar sesión, las demás pestañas lo notan al recuperar el foco o al hacer otra petición (el servidor ya responde `401`) | No aplicado: es opcional y añadiría `BroadcastChannel` sin requisito que lo pida |

### Problemas encontrados durante el trabajo

- **FastAPI 0.165** expone los routers incluidos como `_IncludedRouter`, así que la prueba que recorría `app.routes` no encontraba rutas. Ahora recorre `app.openapi()["paths"]`.
- **Migración editada tras aplicarla:** el `downgrade` de `sira_test` falló. Se borraron las dos tablas y se restauró `alembic_version` a `c22c215cf9d6` en `sira` y `sira_test`; después se volvió a aplicar.
- **Defecto intermitente** (2 fallos en unas 15 ejecuciones completas de la suite): `ProveedorSesion` sincronizaba la fase en un `useEffect` pasivo. Con carga, un `focus` justo después de mostrar la sesión veía la fase anterior y no revalidaba. Ahora se sincroniza en `useLayoutEffect`. Además, la ayuda de QA repite el foco hasta que el `GET` retenido está en curso. Resultado: 8 de 8 ejecuciones completas en verde.

### Resultados (salidas reales)

- **Backend** (`pytest -q` contra `sira_test`): `108 passed, 1 warning in 16.68s`.
- **Frontend:**
  - `npm test`: `Test Files 22 passed (22)` · `Tests 211 passed (211)`;
  - `tsc -b` y `oxlint` sin errores;
  - `npm run build`: JS de 299,61 kB (95,21 kB con gzip) y CSS de 26,85 kB (5,79 kB con gzip).
- **Docker Compose** (`up -d --build`): backend `healthy`. curl a través de nginx (8080): sin sesión `401`, credenciales incorrectas `401`, inicio de sesión `200`, consulta `200`, cierre `204` y después `401`.
- **PostgreSQL:**
  - `cuenta_acceso.hash_contrasena` es `$argon2id$v=19$m=65536,t=3,p=4$…` (97 caracteres);
  - `sesion`: `hash_token` de 64 caracteres, duración `08:00:00` y `revocada_en` informado tras cerrar sesión;
  - `intento_inicio_sesion`: solo la huella y la IP de nginx.
- **Navegador** (desarrollo y producción):
  - redirección al inicio de sesión y vuelta a la ruta pedida;
  - validación de campos vacíos y mensaje de `401`;
  - cookie invisible para JavaScript;
  - "Cerraste sesión." y ruta privada bloqueada después;
  - sin violaciones de CSP; a 375 px, sin desbordamiento.

### Revisión humana

Pendiente. La responsable del proyecto revisa los cambios y hace los commits. Quedan para la dirección I-1, M-4, M-5, M-6 y R-2.

## 2026-12-07 — Issue 03: pantalla de inicio de sesión independiente (skill `frontend-design`, segunda pasada)

**Pedido de la dirección:**

- convertir el inicio de sesión en una pantalla independiente a ventana completa, con un layout propio y sin menú lateral, encabezado, campana ni navegación;
- mostrar el layout principal solo tras iniciar sesión;
- que la pantalla sea premium, minimalista y responsive, sin diseño genérico de IA;
- no tocar la lógica de autenticación salvo para separar los layouts.

**Skill usada:** `frontend-design`. La ejecutó Claude Code (Claude Sonnet 5.5) en la sesión principal, sin subagentes, siguiendo su proceso:

1. **Tema.** El mostrador de recepción de un negocio de materiales de construcción. Iniciar sesión es el "recibí conforme": identificarse antes de registrar lo recibido.
2. **Plan de tokens.** Paleta existente: tinta `#14234A`, papel `#FCFCFB`, cemento `#E6E9EF`, azul calco `#2952C4`, amarillo señal `#F2C200` y rojo sello solo para errores. Bahnschrift para la marca, el título, las etiquetas y el botón; Segoe UI para el texto. Boceto ASCII en `specs/interfaz.md`.
3. **Revisión del plan frente a los valores por defecto.**
   - Una tarjeta centrada sobre gris es la pantalla de inicio de sesión genérica. Lo que la hace propia de SIRA es el troquel del talonario de albaranes: perforación y dos muescas entre el talón y la hoja. Es el único elemento llamativo.
   - Se retiraron la pestaña con candado, que imitaba el menú lateral, los degradados y la sombra gris difusa.
   - El estado de servicios se mantiene porque es un diagnóstico, no navegación.
4. **Construcción y autocrítica con capturas** del navegador integrado a 1280 × 800, 768 × 1024, 731 px y 375 × 812. Correcciones que salieron de las capturas:
   - a 731 px el albarán apilado se estiraba a todo el ancho: ahora se centra con 30 rem como máximo y solo en teléfonos va a todo el ancho;
   - a 768 px el talón de 20 rem estrechaba la hoja: ahora mide de 16 a 20 rem según el ancho;
   - el lema se partía mal: ahora usa `text-wrap: balance`.

**Cambios:**

- **`LayoutAutenticacion`** (`components/layout/`), con su CSS: mostrador, talón, troquel y hoja con `Outlet`.
- **`RutasApp`:** `/iniciar-sesion` va dentro de `LayoutAutenticacion`. `LayoutPrincipal` sigue solo dentro de `RutaProtegida`.
- **`PaginaInicioSesion`:**
  - solo el contenido de la hoja, sin `main`, columna ni pestaña;
  - campos y botón de 44 px;
  - campos de solo lectura mientras se envía;
  - aviso de Bloq Mayús (icono ámbar y descripción accesible).
  - El botón conserva su texto durante la carga (`aria-busy`). Se descartó `aria-pressed` en "Mostrar contraseña" porque su nombre ya cambia.
- **Sin cambios en la lógica de autenticación:** ni en `ProveedorSesion`, `RutaProtegida`, `cliente.ts` y `sesion.ts`, ni en el backend.
- **Pruebas:**
  - 4 nuevas: sin menú, barra, campana ni enlace de salto; el layout principal aparece al iniciar sesión; solo lectura al enviar; Bloq Mayús.
  - 3 adaptadas: el estado de servicios ahora está en `.talon`, y hay dos `status` mientras se verifica la sesión.
- **Documentación:** `specs/interfaz.md`, `specs/acceptance-criteria.md` y `CHANGELOG.md`.

**Resultados (salidas reales):**

- **Mutación:** con el inicio de sesión dentro de `LayoutPrincipal`, `Tests 2 failed | 19 passed (21)`; se restauró.
- **Frontend:**
  - `npm test`: `Tests 215 passed (215)` en 3 ejecuciones completas seguidas;
  - `tsc -b` y `oxlint` sin errores;
  - `npm run build`: JS de 299,86 kB (95,35 kB con gzip) y CSS de 27,93 kB (6,14 kB con gzip).
- **Docker:** `docker compose up -d --build --wait frontend`, todos `healthy`.
- **Navegador en producción** (`127.0.0.1:8080`, 1280 × 800):
  - sin sesión, `/productos` lleva a `/iniciar-sesion` con `nav` y `header` ausentes y un solo `main`;
  - con usuario ficticio y contraseña incorrecta: alerta "Usuario o contraseña incorrectos." (la prueba se hizo en desarrollo, en 5173);
  - con la cuenta local: entra a `/productos` con el menú lateral, la barra y la campana;
  - "Cerrar sesión" lleva a la pantalla independiente con "Cerraste sesión.", y `/auditoria` vuelve a pedir el inicio de sesión;
  - consola: solo los `401` esperados de `GET /sesion` sin sesión.
- **PostgreSQL:** la última fila de `sesion` (`id` 3) tiene `revocada_en` informado y un `hash_token` de 64 caracteres.

**Revisión humana:** pendiente. Los commits los hace la responsable del proyecto.

## 2026-12-07 — Issue 03: inicio de sesión "portada institucional" (skill `frontend-design`, tercera pasada)

**Revisión de la dirección sobre la pasada anterior:** "se ve raro el diseño y a la vez simple de fondo. Quiero algo más formal".

**Proceso con la skill `frontend-design`** (Claude Code, Claude Sonnet 5.5, sesión principal, sin subagentes):

1. **Tres direcciones formales**, presentadas a la dirección con bocetos ASCII:
   - portada institucional;
   - documento con membrete sobre fondo de tinta;
   - formulario sobre blanco con una franja de tinta.

   Las tres eliminaban el troquel y las muescas, que probablemente eran lo "raro", y daban presencia al fondo. **La dirección eligió "Portada institucional"**, la recomendada.
2. **Plan:**
   - Paleta existente: tinta `#14234A`, papel `#FCFCFB`, amarillo señal `#F2C200` y azul calco `#2952C4` para la acción.
   - Bahnschrift para la marca, el titular, el título, las etiquetas y el botón; Segoe UI para el texto.
   - Proporción 11 : 9.
   - Revisión frente a los valores por defecto: se descartaron la foto o la ilustración, el degradado como decoración, la tarjeta con sombra sobre el panel de papel, la etiqueta en mayúsculas sobre el titular y el eslogan de marketing. La retícula técnica (papel de planos, el "calco" de la marca) es la única textura y se desvanece hacia los bordes. El titular es el nombre real del sistema.
3. **Construcción y autocrítica con capturas** a 1440 × 900, 1280 × 800, 1024 × 768, 768 × 1024 y 375 × 812. En 1024 y 768 las capturas parecían cortar el formulario; medido en el DOM, el ancho de la página es igual al de la ventana y el formulario termina dentro (972/1024 y 730/768 px). Era el recorte de la captura escalada, no un defecto.

**Cambios:**

- **`LayoutAutenticacion`:** panel de marca (tinta con retícula, marca, nombre del sistema, frase, estado de servicios y "© año SIRA") y panel de acceso (`main` con `Outlet`). El año se calcula al cargar el módulo; `oxlint` avisó de `new Date()` en el renderizado y se corrigió.
- **`PaginaInicioSesion`:**
  - título de 32 px;
  - la descripción pasa a ser "Ingresa con la cuenta administrativa de SIRA.";
  - nota "Acceso restringido. Si no tienes las credenciales, solicítalas a la persona responsable del sistema.".
- **Sin cambios en la lógica de autenticación** ni en el backend.
- **Pruebas:**
  - el ayudante de QA ahora busca `.panelMarca`;
  - la prueba del layout comprueba además que el formulario está en el único `main`, que la marca queda fuera y que aparece la nota de acceso restringido.
- **Documentación:** `specs/interfaz.md`, `specs/acceptance-criteria.md` y `CHANGELOG.md`.

**Resultados (salidas reales):**

- **Mutación:** con el inicio de sesión dentro de `LayoutPrincipal`, `Tests 2 failed | 19 passed (21)`; se restauró.
- **Frontend:**
  - `npm test`: `Tests 215 passed (215)` en 3 ejecuciones completas y una cuarta tras la corrección de lint;
  - `tsc -b` y `oxlint` sin errores ni avisos;
  - `npm run build`: JS de 300,16 kB (95,47 kB con gzip) y CSS de 27,59 kB (6,09 kB con gzip).
- **Docker:** `docker compose up -d --build --wait frontend`, todos `healthy`.
- **Navegador en producción** (`127.0.0.1:8080`, 1280 × 800):
  - sin sesión, `/reportes` lleva a `/iniciar-sesion`, sin `nav` ni `header` y con un solo `main`;
  - con un usuario ficticio aparece "Usuario o contraseña incorrectos." y el foco visible en la contraseña;
  - con la cuenta local, entra a `/reportes` con el menú, la barra y la campana;
  - "Cerrar sesión" muestra "Cerraste sesión." en la portada, y `/dashboard` vuelve a pedir el inicio de sesión;
  - la consola solo muestra `401` esperados.
- **PostgreSQL:** la sesión `id` 4 tiene `revocada_en` informado.

**Revisión humana:** la dirección eligió la dirección visual. La revisión del resultado y los commits quedan a cargo de la responsable del proyecto.

## 2026-12-07 — Issue 03: longitud mínima de la contraseña administrativa

**Pedido de la dirección:** usar una contraseña propia de 9 caracteres para la cuenta `admin`, guardada en la base de datos, y bajar la longitud mínima a 8 caracteres. El PRD no fija una longitud; el mínimo de 12 lo había propuesto Claude Code en la issue 03.

**Lo que hizo Claude Code (Claude Sonnet 5.5, sesión principal):**

1. Guardó la contraseña en PostgreSQL como hash Argon2id con `hashear_contrasena` del backend y revocó las sesiones abiertas. Avisó de que, sin cambiar el `.env`, el sembrado la revertiría al reiniciar el backend.
2. **A pedido de la dirección:**
   - Bajó `LONGITUD_MINIMA_CONTRASENA` de 12 a 8 en `services/cuenta_administrativa.py`.
   - Añadió la prueba de límite `test_la_contrasena_minima_es_de_8_caracteres`: 7 caracteres se rechazan y 8 se aceptan.
   - Puso la contraseña en el `.env` local, que no se versiona.
   - Actualizó `.env.example`, `README.md`, `CHANGELOG.md` y `specs/data-model.md`.

**Resultados (salidas reales):**

- **Backend:** `pytest -q` → `109 passed, 1 warning`.
- **Docker:** `docker compose up -d --build --wait backend` → `healthy`; el sembrado registra "Cuenta administrativa sin cambios.", porque el hash de la base ya coincide con el `.env`.
- **Base de datos:** `cuenta_acceso` contiene `admin` con un hash `$argon2id$v=19$m=65536,t=3,p=4$…` de 97 caracteres.
- **Inicio de sesión:** `POST /api/v1/sesion` a través de nginx con las nuevas credenciales → `200`.

**Riesgo aceptado por la dirección:** una contraseña de 8 o 9 caracteres es más fácil de adivinar. La mitigan el límite de 5 intentos en 15 minutos y que los puertos solo se publican en `127.0.0.1`. Conviene usar una más larga si el sistema se despliega fuera de la máquina local.

## 2026-12-07 — Issue 03: un solo botón para el menú lateral, con los iconos visibles

**Pedidos de la dirección:**

1. "solo quiero un botón de ocultar sidebar".
2. Tras ver el resultado: "pero mantén que se vean los iconos".

**Primera interpretación (Claude Code, Claude Sonnet 5.5, sesión principal), descartada:** se dejó solo "Ocultar/Mostrar menú" y se retiró el modo de solo iconos. La dirección la corrigió con el segundo pedido; esos cambios no se conservaron.

**Versión final:** un único botón en la barra superior que alterna entre el menú completo y solo iconos. Se partió del modo contraído del commit `d6e8335` (restaurado con `git restore --source=HEAD` en los 12 archivos del menú) y se adaptó:

- **`LayoutPrincipal`:** el botón de la barra pasa a ser "Contraer menú" / "Expandir menú" (`aria-expanded`, `aria-controls`). `data-menu` vale `expandido`, `contraido` o `movil`. Contraído, la marca SIRA aparece en la barra.
- **`MenuLateral`:** se retiró el botón "Contraer/Expandir" de su cabecera y la propiedad `oculto`. Solo queda inerte en móvil, con el panel cerrado. En móvil se mantiene "Cerrar menú".
- **`usePreferenciaMenu`:** la preferencia es `{ contraido }`. Una preferencia anterior `{ contraido, oculto }` se acepta y se ignora `oculto`.
- **Estilos:** se eliminaron las reglas del estado oculto (`.menu[data-oculto]`, `.marco[data-menu='oculto']`) y la del botón de la cabecera contraída. El modo contraído (tooltips, `EstadoServicios compacto`, `--ancho-menu-contraido: 4rem`) sigue como estaba en `d6e8335`.
- **Pruebas:**
  - se reescribió el bloque del menú lateral de `LayoutPrincipal.test.tsx`: un solo control y en la barra; contraer deja iconos visibles, sin `inert`, con tooltip y la marca en la barra; Esc en el tooltip; recarga; preferencia antigua con `oculto`; móvil;
  - se actualizó `usePreferenciaMenu.test.ts` (incluye la lectura de la preferencia antigua).
- **Documentación:** `specs/interfaz.md` y `CHANGELOG.md`.

**Resultados (salidas reales):**

- **Frontend:**
  - `npx vitest run`: `Test Files 22 passed (22)` · `Tests 215 passed (215)`;
  - `tsc -b` y `oxlint` sin errores;
  - `npm run build`: JS de 299,35 kB (95,24 kB con gzip) y CSS de 27,27 kB (6,05 kB con gzip).
- **Docker:** `docker compose up -d --build --wait frontend`, todos `healthy`.
- **Navegador en producción** (`localhost:8080`, 1280 × 800, con sesión iniciada como `admin`):
  - el único botón de menú es el de la barra;
  - "Contraer menú" deja el menú en 64 px, con los 7 iconos visibles (20 px), sin `inert`, y con la marca SIRA en la barra;
  - el tooltip "Reportes" aparece al pasar el puntero;
  - al recargar en `/facturas` sigue contraído, con "Facturas" como enlace activo;
  - "Expandir menú" lo devuelve a 240 px (preferencia `{"contraido":false}`);
  - "Cerrar sesión" lleva a `/iniciar-sesion` con "Cerraste sesión.".

**Revisión humana:** pendiente. Los commits los hace la responsable del proyecto.

## 2026-12-08 — Issue 04: Gestión de productos y proveedores

**Rama:** `issue-04-productos-proveedores` (en el commit `1ec8f15` de `main`). **Sin commits:** la responsable del proyecto los hace después de revisar.

**Skills usadas:**

- `architecture-patterns`: capas, servicio único de inventario, función única de reorden, unicidad con dos defensas y qué patrones no se adoptan (`specs/architecture.md`);
- `frontend-design`: cuarta pasada del plan visual, con la "ficha de kárdex" como único elemento con voz propia y una tabla de revisión frente a los valores por defecto (`specs/interfaz.md`).

| # | Agente / herramienta | Rol (AGENTS §11) | Tarea | Resultado | Revisión humana |
|---|---|---|---|---|---|
| 1 | Claude Code (Claude Sonnet 5.5), sesión iniciada desde la sesión principal del proyecto | Análisis y arquitectura | Lectura de `AGENTS.md`, `PRD_SIRA.md`, la issue #4 y lo hecho en las issues 01 a 03. La rama ya contenía trabajo parcial del backend sin commit (modelos, esquemas, servicios de inventario, reorden y auditoría), de origen no registrado en este log; se revisó antes de continuar | Decisiones documentadas en `specs/` (ver "Decisiones para validar") | Pendiente |
| 2 | Claude Code, la misma sesión | Desarrollo | Backend: routers, servicios, repositorios, esquemas estrictos, `services/integridad.py` y migración `4a33f3ae224e`. Se corrigieron defectos del trabajo parcial (abajo). Frontend: módulos Productos y Proveedores, `lib/`, `useConsulta` y `Modal` amplio | Código y pruebas iniciales (109 del backend; 215 del frontend tras ajustar la navegación) | Pendiente |
| 3 | Subagente de Claude Code (general-purpose), "QA: pruebas backend issue 04" | Pruebas / QA | Pruebas de reorden, inventario (concurrencia y reconciliación), API de productos, proveedores y catálogos, y seguridad de las rutas nuevas, contra `sira_test`. 6 grupos de mutaciones | 324 pruebas en verde. 2 mutaciones sobrevivieron al principio (condición SQL en la API y `flush` de códigos) y se añadieron las pruebas que las detectan. No encontró defectos en `app/`. Observó que en la auditoría los decimales se guardan como texto con escala variable | Pendiente |
| 4 | Subagente de Claude Code (general-purpose), "QA: pruebas frontend issue 04" | Pruebas / QA | Pruebas de cantidades, filtros, validaciones, páginas y diálogos. 10 mutaciones | 316 pruebas en verde y todas las mutaciones detectadas. Encontró y corrigió un defecto: el foco no iba al primer campo inválido del formulario de producto (`flushSync`). Añadió `consultaDe` y `llamadasA` a `simularApi` | Pendiente |
| 5 | Claude Code, la misma sesión | Pruebas / QA | Verificación en el navegador integrado (`127.0.0.1:8080`, contenedores reconstruidos) y en PostgreSQL con `psql` | 4 defectos encontrados y corregidos con prueba (abajo) | Pendiente |
| 6 | Subagente de Claude Code (general-purpose), "Revisión de código issue 04", en modo solo lectura | Revisión de código | Revisión frente a AGENTS, el PRD (RN-02 a RN-08, RN-25), seguridad y alcance, con pruebas temporales fuera del repositorio | 0 críticos, 2 importantes y 7 menores (abajo). Confirmó un único servicio de inventario, el `FOR UPDATE`, la regla de reorden única y la ausencia de `float` | Pendiente |
| 7 | Claude Code, la misma sesión | Desarrollo | Corrección de los hallazgos, nuevas pruebas y mutaciones de las correcciones. Suites completas, reconstrucción de contenedores y nueva verificación en el navegador | Ver "Resultados" | Pendiente |

### Defectos del trabajo parcial corregidos antes de las pruebas

- `_codigos_auditables` usaba `codigo.codigo`, un atributo que no existe, en lugar de `codigo_proveedor`.
- Al reemplazar los códigos de proveedor se insertaba antes de borrar, lo que chocaba con la unicidad. Ahora se compara la lista nueva con la actual y se hace `flush` entre borrar y añadir.
- Editar un producto cuya categoría o proveedor se había desactivado fallaba. Ahora solo se validan los valores nuevos.
- Proveedores, categorías y unidades nuevos quedaban con `activo` sin valor en memoria.
- Un `null` en un campo obligatorio de un `PATCH` llegaba a la base como `500`. Ahora se rechaza con `422`, y también los campos desconocidos.
- El nombre de unidad admitía 100 caracteres, pero la columna tiene 50.
- Los decimales salían con escala variable (`"21"` frente a `"21.0000"`). Ahora tienen escala fija.

### Defectos encontrados en la verificación manual

| Defecto | Resolución |
|---|---|
| El `422` de una salida mezclaba los errores del ajuste: `Body(...)` hacía perder el discriminador `tipo` | `Annotated[MovimientoEntrada, Body()]`, y `errores` nombra el campo sin la etiqueta de la unión. Prueba y mutación |
| La fecha aparecía como "12/08/2026" (`dateStyle: 'medium'` en `es-PA`), que se lee como 12 de agosto | Mes en letras ("8 dic 2026, 4:18 p. m."). Prueba `fechas.test.ts` |
| Reorden y existencias iniciales empezaban con "0", y al escribir "10" quedaba "100" | Empiezan vacíos y son obligatorios |
| Al desactivar el único proveedor, el listado decía "Todavía no hay proveedores" | Ahora dice "No hay proveedores activos" (y "No hay productos activos") y explica cómo ver los desactivados |

### Hallazgos de la revisión de código y su resolución

| Hallazgo | Severidad | Resolución |
|---|---|---|
| La coma se aceptaba como decimal al escribir y se mostraba como separador de miles: "1,250" se registraba como 1.25 | Importante | Corregido: solo el punto es decimal y la coma se rechaza con un mensaje. Pruebas en `cantidades` y en el diálogo |
| Si fallaba un catálogo, el formulario de producto se quedaba cargando sin mensaje | Importante | Corregido: el error se muestra con "Reintentar" en el formulario y sobre los filtros. Prueba |
| Un cambio de unidad sin bloqueo podía cruzarse con un movimiento simultáneo (RN-05) | Menor | Corregido: `actualizar` toma el `FOR UPDATE`. Prueba determinista con hilos y mutación |
| El `409` del código interno y los `422` de cada fila de códigos de proveedor no aparecían junto al campo | Menor | Corregido: `error_en_campo` en el backend y `erroresDelServidor` en el frontend. Pruebas |
| Con una página fuera de rango, el listado decía "No hay productos activos" | Menor | Corregido: ofrece "Ir a la primera página". Prueba |
| El borrador de filtros no seguía a la URL al usar Atrás o el menú | Menor | Corregido. Prueba y mutación |
| Los diálogos se podían cerrar con Esc mientras se guardaba | Menor | Corregido: `bloqueado` mientras se guarda (salida, ajuste, producto y proveedor). Prueba |
| Faltaba la entrada en este log, y `specs/interfaz.md` hablaba de "saldo anterior y posterior" | Menor | Corregido: esta entrada y la descripción de la tabla |
| "Activos" combinado con existencias "Inactivo" daba siempre una lista vacía | Menor | Corregido: elegir "Inactivo" pasa el estado a "Activos e inactivos". Prueba |

Durante la ejecución, una prueba antigua del detalle (título del documento) falló una vez por tiempo, sin ser un defecto de la aplicación. Ahora espera con `waitFor`.

### Resultados (salidas reales)

- **Backend:**
  - `pytest -q` (vía el script del scratchpad que carga `.env` sin imprimirlo): 327 pruebas, código de salida 0;
  - `docker compose exec backend alembic check`: "No new upgrade operations detected.".
- **Frontend:**
  - `npx vitest run`: `Test Files 31 passed (31)` · `Tests 327 passed (327)`;
  - `tsc -b` y `oxlint` sin errores;
  - `npm run build`: JS de 356,46 kB (110,05 kB con gzip) y CSS de 39,22 kB (8,02 kB con gzip).
- **Navegador y PostgreSQL:** ver `specs/acceptance-criteria.md` (issue 04). La sesión de verificación se abrió con un token obtenido por `curl` (la contraseña no se imprimió) y se cerró al terminar; en `sesion`, la fila 10 quedó revocada.

### Decisiones para validar por la dirección

1. Sin biblioteca de consultas HTTP: se usa el hook propio `useConsulta` (AGENTS §13.4).
2. Nombres de categoría y de unidad, y abreviaturas, únicos sin distinguir mayúsculas (migración `4a33f3ae224e`). El PRD no lo exige.
3. Código interno y códigos de proveedor guardados en mayúsculas.
4. `GET /productos/{id}/costos` (RF-15, parte de costos) queda para la issue 07.
5. El filtro por proveedor usa las asociaciones de `producto_proveedor`. Desde la issue 06 también contarán las entradas confirmadas.
6. El selector de proveedores carga hasta 100.
7. Los costos se muestran con la moneda fija "USD".
8. Solo el punto es separador decimal al escribir cantidades.
9. Escala de los decimales guardados en `auditoria` (observación del agente de QA), para la issue 09.
10. La descripción del módulo Proveedores en el menú pasa a "Datos comerciales, de contacto e identificación fiscal.".

**Revisión humana:** pendiente. Los commits y el PR los hace la responsable del proyecto.

## 2026-12-08 — Issue 04: usabilidad de Productos y Proveedores (skill `frontend-design`, quinta pasada)

**Rama:** `issue-04-productos-proveedores`, sobre el trabajo de la issue 04 aún sin commit. **Sin commits, push, PR ni merge:** los cambios quedan pendientes para la revisión de la responsable del proyecto.

**Skill usada:** `frontend-design`. Se usó para el análisis de los flujos, el plan de la pasada y su revisión frente a los valores por defecto (pestañas de archivador en lugar de chips con contador, acciones visibles en lugar de menú kebab o acciones al pasar el puntero, rango de registros en lugar de círculos numerados, orden de dos estados). Todo está documentado en `specs/interfaz.md`, "Quinta pasada". Se conservó la identidad visual existente ("albarán de almacén", tinta azul calco, DIN). **No se usaron subagentes** en esta pasada.

| # | Agente / herramienta | Rol (AGENTS §11) | Tarea | Resultado | Revisión humana |
|---|---|---|---|---|---|
| 1 | Claude Code (Claude Sonnet 5.5), sesión iniciada desde la sesión principal del proyecto | Análisis | Recorrido de los flujos de Productos y Proveedores en el navegador y en el código: filtros con botón, dos selectores con combinaciones imposibles, sin orden ni total, salidas solo desde la ficha, desbordamiento horizontal, "Desactivar" en rojo y formularios sin agrupar | Problemas listados en `specs/interfaz.md` | Pendiente |
| 2 | Claude Code, la misma sesión | Desarrollo | Backend: parámetro `orden` (`StrEnum` cerrado) en `GET /productos` y `GET /proveedores`, y `reorden.orden_de_atencion`. Frontend: `CampoBusqueda`, `PestanasFiltro`, `FiltrosAplicados`, `EnlaceIcono`, `lib/ordenListado.ts`; `Tabla` y `Paginacion` ampliadas; páginas de listado, ficha y formularios reorganizados | Código y pruebas (ver "Resultados") | Pendiente |
| 3 | Claude Code, la misma sesión | Pruebas / QA | Verificación en el navegador integrado (`localhost:8080`, contenedor del frontend reconstruido) a 1366, 1280, 1024, 768 y 375 px, y mutaciones | 4 defectos encontrados y corregidos (abajo) | Pendiente |

### Defectos encontrados en la verificación en el navegador

| Defecto | Resolución |
|---|---|
| El tooltip de la última fila, abierto hacia abajo, creaba una barra de desplazamiento vertical dentro del contenedor de la tabla y ocultaba el encabezado al cerrar el diálogo | Los tooltips de las acciones de fila se abren a la izquierda. Comprobado: `scrollHeight` igual a `clientHeight` |
| A 375 px la tabla de productos necesitaba desplazamiento horizontal (551 px de contenido en 326 px) | Vista en tarjetas por debajo de 600 px. Comprobado en Productos, Proveedores y movimientos: `scrollWidth` igual a `clientWidth` (326) |
| En la vista en tarjetas, el título de la tabla de movimientos se partía en una columna estrecha | `caption` en bloque |
| A 768 px, y a 1024 px con el menú lateral abierto, la tabla de productos se desbordaba 25 px y cortaba "Acciones" | Las columnas secundarias se ocultan con una consulta de contenedor (≤ 46 rem) en lugar de con el ancho de la ventana. Comprobado: sin desborde a 768, 1024 y 1280 px; a 1280 px se ven todas las columnas |

### Mutaciones (salidas reales; cada original se restauró y su prueba volvió a pasar)

| Mutación | Resultado |
|---|---|
| Intercambiar AGOTADO y REABASTECER en `ORDEN_DE_ATENCION` | Detectada: 3 pruebas fallan |
| Quitar `nulls_last()` del orden por RUC | Detectada: 1 prueba falla |
| `CampoBusqueda` sin espera (`espera = 0`) | Detectada: 2 pruebas fallan |
| Vista "Inactivos" sin `activo=false` en la consulta | Detectada: 2 pruebas fallan |

### Resultados (salidas reales)

- **Backend:** `pytest -q` (script del scratchpad que carga `.env` sin imprimirlo): `346 passed, 1 warning`. `docker compose exec backend alembic check`: "No new upgrade operations detected." (sin cambios de esquema).
- **Frontend:** `npx vitest run`: `Test Files 34 passed (34)`, `Tests 375 passed (375)`. `tsc -b` sin errores. `oxlint`: código de salida 0. `npm run build`: JS de 367,66 kB (113,20 kB con gzip) y CSS de 46,58 kB (9,20 kB con gzip).
- **Datos de la verificación:** en la base de desarrollo se sembraron datos ficticios con un script del scratchpad (unidades, categorías, 3 proveedores y 22 productos de prueba). Desde la interfaz se registró una salida de 6 unidades de HER-004 "Llave ajustable 10 pulgadas" (9 → 3, motivo "Venta de mostrador (prueba UX)"). FON-005 quedó desactivado. Nada de esto está en el repositorio.
- **Sesión:** abierta con un script que lee `.env` sin imprimir la contraseña. Se cerró con "Cerrar sesión" al terminar; la cookie antigua responde `401` y el archivo de la cookie se borró.

### Decisiones para validar por la dirección

1. Una sola dimensión "vista" (pestañas) sustituye a los filtros de estado del producto y de existencias.
2. Búsqueda automática a los 300 ms, sin botón "Aplicar filtros".
3. "Desactivar" deja de ser un botón rojo, porque no borra y se revierte.
4. El orden se calcula en el servidor (parámetro `orden`), no solo sobre la página visible.
5. En teléfono, cada fila es una tarjeta, y las columnas secundarias se ocultan cuando la tabla es estrecha.
6. Tamaños de página 20, 50 y 100.

**Revisión humana:** pendiente.

---

## 2026-12-09 — Issue 05: Procesamiento inteligente de facturas

**Agente:** Claude Opus 5 (Claude Code), con las skills `architecture-patterns` y `frontend-design` (sexta pasada).
**Tarea:** cargar facturas, leerlas con OpenAI a través del MCP, identificar proveedor y productos contra el catálogo y presentar los resultados para revisión, sin tocar inventario ni costos (RF-19 a RF-26, más RF-27 en lo que toca a presentar el documento).

### Decisiones técnicas

1. **Puertos y adaptadores para la IA.** `services/extraccion.py` define el puerto (`ExtractorFacturas`), `services/extractor_mcp.py` el adaptador real y las pruebas inyectan un doble por una dependencia de FastAPI. La suite completa no llama nunca a OpenAI, ni con red disponible.
2. **Capa anticorrupción** (`schemas/extraccion.py`): todo lo que devuelve la IA se revalida antes de tocar el dominio. Rechaza cifras ambiguas (una coma puede ser decimal o separador de miles), limita el número de líneas y de observaciones, recorta textos y convierte a `Decimal` con la escala de cada columna. `null` sigue siendo «desconocido», nunca 0.
3. **Esquema JSON estricto escrito a mano**, no derivado de Pydantic: el modo estricto de OpenAI exige que *todas* las propiedades estén en `required` y `additionalProperties: false`, y lo opcional se expresa con tipos nulos.
4. **`httpx` contra `/v1/responses`**, sin añadir el SDK de OpenAI: `httpx` ya estaba en el árbol y así el control de tiempos y reintentos es explícito (AGENTS §12: no se agregan dependencias sin un requisito que las exija).
5. **No se asigna nada, ni con coincidencia exacta.** `factura.proveedor_id` y `entrada_detalle.producto_id` quedan nulos tras procesar. Las coincidencias se recalculan en cada consulta contra el catálogo del momento: así, registrar el producto que faltaba y recargar basta, sin pagar otra lectura (RN-01 + RNF-13).
6. **La llamada a la IA ocurre fuera de la transacción.** Se marca `PROCESANDO` con la fila bloqueada, se suelta la transacción, se llama al MCP y se escribe después: PostgreSQL no espera a OpenAI.
7. **Reintentos acotados.** Solo se reintenta lo pasajero (`408`, `409`, `429`, `5xx`), una vez. Un `401` de credenciales o un `400` de documento no se reintentan: cuesta y no cambia nada.
8. **El documento es dato no confiable.** El prompt le dice al modelo que no obedezca instrucciones encontradas dentro del archivo y que las anote en `advertencias`.

### Decisión pendiente resuelta (AGENTS §13.1)

`gpt-5.4-mini` está disponible y **acepta PDF directamente**, sin conversión a imagen. Verificado con lecturas reales: PNG 3.5 s, PDF 3.9 s, PDF ilegible 2.1 s (todos los campos `null` y tres advertencias, que es el comportamiento de RF-24 y CP-03).

### Interfaz (skill `frontend-design`, sexta pasada)

- **Bandeja de recepción** en lugar del rectángulo de línea discontinua con una nube: una bandeja de papel con el filo de tinta del menú, que al arrastrar un archivo encima se vuelve cinta de señalización amarilla.
- **«No legible», nunca un cero**, como regla de toda la pantalla de revisión: `null` significa que no se pudo leer, y escribirlo como `0.00` sería inventar un dato.
- Documento original y datos leídos lado a lado; en pantallas estrechas, el documento primero.

### Verificación real

- **Pila completa en Docker** (`db`, `backend`, `mcp`, `frontend`) con llamadas reales a OpenAI.
- **Lectura real:** `POST /api/v1/entradas/1/procesar` → `200` en 3.7 s. Extrajo `A-00123`, 2026-11-28, USD, subtotal 835.00, ITBMS 58.45, total 893.45 y las 5 líneas, con `promocion_sugerida: true` en la línea de promoción. Una errata de OCR ("BIQ-15" por "BLQ-15") quedó tal cual, que es lo correcto: no se corrige lo que dice el documento.
- **PostgreSQL tras la lectura:** `factura.proveedor_id` nulo, los 5 `producto_id` nulos, `tipo_costo` nulo, **0 movimientos nuevos** (22 antes y después), 0 productos y 0 proveedores creados. Auditoría con `ENTRADA_CREADA`, `LECTURA_FALLIDA` y `FACTURA_PROCESADA`.
- **Navegador:** sesión iniciada con la cuenta local; arrastrar y soltar un PDF creó la entrada y abrió su revisión; "Leer con IA" la procesó contra OpenAI de verdad. Un PDF casi vacío devolvió todo en `null` y la pantalla lo mostró como «No legible», sin ceros inventados.
- **Fallo de credenciales reproducido de verdad:** con una clave inválida, `503` "El servicio de lectura rechazó las credenciales configuradas.", **sin reintentar** (un solo `POST` a OpenAI) y anotado en auditoría.

### Resultados (salidas reales)

- **Backend:** `pytest -q` → `489 passed` (47 de la API de entradas, 56 del contrato de extracción, 26 de archivos, 14 del adaptador MCP).
- **MCP:** `pytest -q` → `21 passed`.
- **Frontend:** `vitest run` → `Test Files 37 passed`, `Tests 410 passed`. `tsc -b --force` sin errores. `oxlint` con código de salida 0.

### Defectos encontrados por la verificación y corregidos

Siete, todos con su prueba: el aviso de datos incompletos dejaba un hueco con un solo dato faltante; la API no exponía el proveedor leído si no estaba en el catálogo; la "diferencia" se calculaba contra el total (con impuestos) en vez del subtotal; el campo del proveedor quedaba en blanco con solo la insignia; la anotación de la lectura se presentaba como error; el motivo de la coincidencia se mostraba crudo ("nombre"); y dos proveedores parecidos no se detectaban como ambiguos.

**Defecto preexistente (issue 03) corregido:** `test_iniciar_sesion_de_nuevo_revoca_la_sesion_anterior` fallaba por cómo la prueba reponía la cookie revocada (dejaba dos en el tarro y el servidor atendía la válida). Se comprobó que la aplicación es correcta —la cookie revocada sola devuelve `401`— y se corrigió la prueba, no el código.

### Nota de operación encontrada en la verificación

Docker Compose da prioridad a las variables del entorno del sistema sobre las de `.env`. Una clave `OPENAI_API_KEY` definida en Windows ganaba sobre la del archivo y producía un `401` difícil de explicar. Queda documentado en el `README.md`, con el comando para comprobar qué clave recibió el contenedor.

### Preparación de las dos facturas reales y dos defectos más (2026-12-09)

A pedido de la dirección se dejaron las entradas n.º 6 y n.º 7 listas para confirmar: proveedor elegido, cada línea asociada a su producto del catálogo, factor de conversión y clasificación de costo. **No se confirmaron**: AGENTS §12 prohíbe que la IA mueva inventario o costos sin confirmación humana, y sin RF-35 la confirmación no se puede revertir desde la aplicación.

- **El factor es 1 en las 17 líneas y no es una suposición:** el catálogo se sembró con un producto por presentación, y en cada línea la unidad de la factura es la unidad base del producto (CB→cja, GLN→gal, QT→qt, und→und). Una línea en otra unidad se habría quedado sin factor en lugar de inventarlo (RN-05).
- Las dos líneas «cambio por cambio de producto» de Luquisa, a 0.00, quedaron **excluidas**: son reposición sin cargo, no compra, y clasificadas como normales habrían metido un costo habitual de cero en el histórico de esos productos (RN-11, RN-14).
- **Defecto encontrado:** elegir el proveedor a mano no volvía a emparejar las líneas, porque el emparejamiento leía `factura.proveedor_id` —vacío mientras la entrada es un borrador— en vez de `entrada.proveedor_id`. Era precisamente lo que había que hacer con el RUC de Lanco mal leído. Corregido en `services/entradas.py` con su prueba de regresión; al rehacerlo, **las 12 líneas de Lanco pasaron a `EXACTA` por código del proveedor**. Suite completa del backend: **564 pruebas en verde** (232 s).
- **Defecto de interfaz encontrado al usarla:** para asociar una línea había que **escribir** en el buscador del diálogo. Arrancaba con el código de la factura y, si ese código no estaba en el catálogo, la lista salía vacía; al resto del catálogo solo se llegaba tecleando, que es justo lo que no se sabe cuando la factura nombra el producto de otra manera. Ahora el diálogo deja **elegir sin escribir**: selector de categoría, «Ver todo el catálogo» que quita el filtro, recuento de cuántos se ven de cuántos hay y «Ver más productos». Verificado en el navegador sobre la entrada n.º 6 («Mostrando 12 de 41 productos»), con una prueba nueva. Frontend: **460 pruebas en verde**, `tsc` y `oxlint` limpios.

### Confirmación de las dos facturas reales (2026-12-09)

**La dirección del proyecto autorizó expresamente la confirmación** («Sí, confírmalas»). Es la confirmación humana que exige AGENTS §12; sin ella la IA no mueve inventario ni costos.

`POST /entradas/6/confirmar` y `POST /entradas/7/confirmar`, las dos con `200`:

- **17 movimientos de entrada**: 12 de Lanco (108 unidades base) y 5 de Luquisa (6 unidades base). Las dos líneas excluidas de Luquisa **no generaron movimiento**, comprobado en la base.
- **17 costos habituales** escritos, todos `NORMAL` y todos con variación `SIN_REFERENCIA`: era la primera compra de cada producto, así que la variación es `N/D` y no cero (RN-13).
- **Ningún producto ni proveedor creado** (`productos_creados: 0`, `proveedor_creado_id: null`): todo estaba ya en el catálogo.
- Las dos facturas quedaron `CONFIRMADA` (0000194083 de Lanco, 0000051668 de Luquisa) y las dos entradas `CONFIRMADA`.

**Reconciliación en PostgreSQL:** para los 37 productos con existencias, `producto.existencias` es exactamente la suma de sus movimientos. Auditoría: `ENTRADA_CONFIRMADA`, 18 `ENTRADA_REGISTRADA` y 18 `COSTO_REGISTRADO` (17 de estas dos facturas más la entrada de verificación n.º 3).

**Dos defectos más, encontrados al mirar la pantalla ya confirmada:**

1. La factura de Lanco se seguía pintando en rojo («Subtotal menos líneas: 171.76»). La conciliación estaba escrita **cuatro veces**: una en el backend, ya corregida, y tres en el navegador que seguían comparando solo contra el subtotal. Es exactamente lo que AGENTS §5 prohíbe. Se unificó en `frontend/src/lib/conciliacion.ts`, con la misma tolerancia de cinco centavos, y lo usan la revisión, los datos editables y la ficha de factura.
2. Una entrada confirmada seguía ofreciendo «Volver a leer con IA» y «Sustituir documento», que el backend rechaza con `409` (RN-09). Los botones ahora solo salen mientras la entrada se puede editar.

**Verificación:** `tsc` y `oxlint` limpios; **466 pruebas de frontend en verde**, con 5 nuevas de la conciliación y una del modo lectura. En el navegador: la entrada n.º 6 dice «La entrada se registró y actualizó las existencias», sin botones de lectura, con la diferencia ya no marcada como descuadre; el producto `LAN-TL1424-2` muestra 5 cja, costo habitual 38.294 USD y su movimiento de entrada.

### Corrección: el MCP rechazaba facturas de más de ~3 MB (2026-12-10)

**Síntoma reportado por la dirección:** al cargar una factura, la pantalla mostraba «No se pudo contactar con el servicio de lectura de facturas». Los cuatro contenedores estaban arriba y sanos.

**Diagnóstico con evidencia real:** `docker compose logs mcp` mostraba `POST /mcp 200` (initialize) seguido de `POST /mcp 413 Request Entity Too Large` (tools/call); `docker compose logs backend`, un `MCPError: Server returned an error response` que el adaptador traduce a `NO_DISPONIBLE`. El 413 lo emite el middleware del propio SDK (`mcp/server/transport_security.py`), cuyo `DEFAULT_MAX_REQUEST_BODY_SIZE` es 4 MiB. El archivo viaja en base64 dentro del JSON-RPC, así que ocupa ~4/3: en la base de desarrollo, `Luquisa1.pdf` (3 479 979 B = 3,32 MiB) llegaba como ~4,43 MiB y se rechazaba antes de ejecutar la herramienta. Las facturas de 1,48 y 1,58 MiB sí se habían procesado, lo que explica que el fallo pareciera intermitente.

**Corrección:** `crear_app()` declara `max_request_body_size=CUERPO_MAXIMO_BYTES`, derivado del tope defensivo que ya tenía el MCP (`TAMANO_MAXIMO_BYTES` = 25 MiB → 4/3 + 1 MiB de margen ≈ 34,3 MiB). Cubre con holgura los 20 MB de `ARCHIVO_MAXIMO_MB` del backend, que sigue siendo quien aplica el límite del negocio.

**Verificación:** `docker compose up -d --build mcp`; llamada real a `procesar_factura` desde el contenedor `backend` con 8 MiB de contenido (~10,7 MiB de base64) → `is_error: False`, `{'ok': False, 'error': {'codigo': 'ARCHIVO_NO_ADMITIDO'}}`, es decir el cuerpo se acepta y la herramienta sí se ejecuta (se usó `text/plain` a propósito para no gastar una llamada a OpenAI). Suite del MCP en contenedor temporal con el repositorio montado: **21 pruebas, todas pasan**. No se añadieron pruebas: el tope es configuración del transporte y no hay doble de prueba del middleware HTTP en esta suite; queda señalado.

**Reproceso de la entrada n.º 8 (autorizado por la dirección, 2026-12-10):** `POST /api/v1/entradas/8/procesar?forzar=true` → `503` en 5,1 s con «El servicio de lectura rechazó las credenciales configuradas.». El 413 **ya no aparece**: el log del MCP muestra `POST /mcp 200` y, detrás, `POST https://api.openai.com/v1/responses "HTTP/1.1 401 Unauthorized"`. Es decir, la factura de 3,32 MiB sí llega completa a la herramienta y esta sí llama a OpenAI; lo que falla ahora es otra cosa, aguas abajo del arreglo.

**Causa real del 401 — una variable de entorno de Windows tapaba el `.env`:** existe `OPENAI_API_KEY` a nivel de usuario en Windows (`[Environment]::GetEnvironmentVariable('OPENAI_API_KEY','User')`), con una clave antigua. En la interpolación de Docker Compose, el entorno del shell **tiene precedencia sobre `.env`**, así que `${OPENAI_API_KEY:-}` resolvía a la clave vieja y la del archivo nunca llegaba al contenedor. Se detectó comparando el SHA-256 de los primeros 12 dígitos del valor en `.env` contra el del contenedor (`a42b479ecbfe` ≠ `9b72d77ed47b`): nunca se imprimió ni se registró la clave. El valor del sistema no se modificó: es de la dirección (AGENTS §7).

**Verificación de punta a punta (2026-12-10):** tras recrear el servicio ignorando la variable del shell (`env -u OPENAI_API_KEY docker compose up -d --force-recreate mcp`), `POST /api/v1/entradas/8/procesar?forzar=true` → **`200` en 10,3 s**, modelo `gpt-5.4-mini`, `extraccion_error = null`, entrada en `PENDIENTE_REVISION`. Factura n.º `0000047256` del 2025-09-20, USD, subtotal 40,80, impuesto 2,86, total 43,66, **6 líneas** leídas (una con costo y cinco de «cambio por cambio» a costo 0, con sus observaciones). Queda así confirmado el arreglo del 413: una factura de 3,32 MiB (~4,43 MiB en base64) se lee completa.

**Solución durable (autorizada por la dirección, 2026-12-10):** se eliminó `OPENAI_API_KEY` del entorno de usuario de Windows, de modo que `.env` vuelve a ser la única fuente de la clave (AGENTS §7). Detalle a recordar: `[Environment]::SetEnvironmentVariable('OPENAI_API_KEY', $null, 'User')` **no borró la variable**, le dejó un valor de longitud 0, que para Compose es igual de malo (`${VAR:-}` trata el vacío como ausente y resuelve a vacío, sin consultar `.env`). Hizo falta `Remove-ItemProperty -Path 'HKCU:\Environment' -Name 'OPENAI_API_KEY'`; comprobado con `Registry.CurrentUser.OpenSubKey('Environment').GetValueNames()`, donde el nombre ya no aparece.

**Verificación final:** `docker compose up -d` corriente (sin trucos de entorno) deja en el contenedor la clave de `.env` (SHA-256 `a42b479ecbfe`, la misma del archivo) y una llamada real a `procesar_factura` con `tests/facturas/factura-ficticia.png` devuelve `ok: True`, modelo `gpt-5.4-mini`, 2 730 ms, 5 líneas. El flujo completo queda funcionando sin intervención manual.

### Menos pasos para registrar una entrada (2026-12-10)

**Pedido de la dirección:** «quiero que sea más fácil registrar la entrada de productos, tiene demasiadas advertencias; además la clasificación, si no hay descuento, entonces es el costo habitual y allí se compara con el precio que se registró en el sistema».

Toca RN-05 y RN-16, así que **no se decidió por iniciativa propia**: se leyeron las dos reglas, se plantearon las opciones y la dirección eligió (AGENTS §1). Lo decidido: clasificación normal automática **solo sin descuento**; factor 1 automático **solo cuando la unidad de la factura coincide con la unidad base** del producto.

**Lo que había.** Cada línea exigía tres cosas antes de dejar confirmar: producto, factor y clasificación. En la factura de Luquisa, de seis líneas: **19 requisitos**. Dos de los tres no había que decidirlos casi nunca.

**Lo que dicen las reglas, leídas con cuidado:**

- RN-05 exige confirmar el factor **«si la factura usa otra presentación»**. Cuando la unidad de la factura *es* la unidad base del producto no hay presentación que convertir; el factor 1 no es una suposición, es la misma unidad. Una caja sigue preguntándose.
- RN-16 dice dos cosas: la persona confirma la clasificación, y **un descuento no es automáticamente una promoción**. Una línea sin descuento es un costo normal y confirmar la entrada es la confirmación; una línea con descuento sí se pregunta, porque ahí se decide si se mueve el costo habitual (RN-14).

**Lo implementado.** Una regla, un sitio (AGENTS §5): `costos.clasificacion_efectiva(tipo_costo, descuento)` y `entradas.factor_efectivo(bd, detalle)`. Las consumen los requisitos, la previsualización y la confirmación; la API las expone como `factor_efectivo` y `tipo_costo_efectivo`, separadas de lo que la persona eligió, y el frontend las **muestra** sin reimplementarlas. Al confirmar, el valor efectivo se escribe en la línea: en el historial queda el dato, no una regla por volver a aplicar. De paso, una línea sin producto ya no acumula además el aviso del factor: sin unidad base con la que comparar, el único requisito es el que desbloquea la línea.

**Resultado medido en la entrada n.º 8, con la factura real:** de 19 requisitos a **7** (el proveedor y un «asóciala a un producto» por línea). El selector abre en «Costo normal (por omisión)» en las seis líneas. Con el factor implícito, la variación frente al costo registrado aparece en el renglón sin escribir nada, que es la otra mitad del pedido.

**Defecto encontrado y corregido en el camino:** el visor nunca mostraba el PDF. Lo bloqueaban **dos** cabeceras de nginx, no una: `object-src 'none'` y, sobre la respuesta del propio archivo, `frame-ancestors 'none'` + `X-Frame-Options: DENY` (el visor de PDF del navegador dibuja el documento en un marco interno). El texto de respaldo «Abrirlo en otra pestaña» tapaba el fallo. Se abrió lo justo: `object-src 'self'` en todo el sitio y marco del mismo origen **solo** en `/api/v1/{entradas|facturas}/{id}/archivo`, con `map` de nginx. El resto conserva `'none'` y `DENY`, y el archivo se sigue sirviendo solo con sesión válida (RNF-04, CP-18). Verificado leyendo las cabeceras servidas: la SPA responde `frame-ancestors 'none'` / `DENY` y el documento `'self'` / `SAMEORIGIN`.

**Verificación:** backend **581 pruebas** (17 nuevas en `tests/test_lineas_por_omision.py`: reglas puras, requisitos, previsualización, lo que queda escrito al confirmar y que elegir «promoción» sigue mandando); frontend `tsc -b` y `oxlint` limpios y **469 pruebas** (3 nuevas sobre los valores por omisión en la tabla). En el navegador, sobre la factura real de la entrada n.º 8: el PDF se ve incrustado, los requisitos bajan a 7 y las seis líneas abren en «Costo normal (por omisión)».

**Sin verificar:** no se confirmó una entrada con esta factura, porque ninguno de sus seis productos está en el catálogo y confirmarla daría de alta seis productos reales en la base de la dirección. El camino completo —factor implícito, clasificación por omisión, existencias y costo habitual— sí queda cubierto por las pruebas de integración contra PostgreSQL.

### Límites de lo entregado

- No se implementó nada de la issue 06: no hay corrección de líneas, asignación de productos o proveedor, cancelación ni confirmación de entradas. Ninguna pantalla de esta issue guarda cambios.
- `GET /api/v1/entradas/conteos` está implementado y probado, pero todavía no lo consume ninguna pantalla: es para el dashboard (RF-07, issue 08).
- El visor incrusta los PDF con el visor del navegador. En navegadores que lo tienen desactivado se ve el enlace de respaldo, no el documento.
- La base de desarrollo quedó con dos entradas de prueba (la factura ficticia y un PDF mínimo de prueba de arrastre). No se pueden descartar desde la interfaz porque cancelar un borrador es la issue 06.

**Revisión humana:** pendiente.

---

## 2026-12-09 — Issue 06: Entradas de inventario y gestión de facturas

**Agente:** Claude Opus 5 (Claude Code), con las skills `architecture-patterns` y `frontend-design` (séptima pasada).
**Tarea:** revisar y corregir lo leído, registrar productos y proveedores nuevos, confirmar y cancelar entradas actualizando existencias y movimientos de forma transaccional, y almacenar, consultar, visualizar, descargar y filtrar facturas (RF-27 a RF-39), con las dependencias de costos de la issue 07.

### Decisiones técnicas

1. **Una sola escritura de inventario en toda la aplicación.** `services/confirmacion.py` es el único punto que mueve existencias desde una entrada, y lo hace llamando a `services/inventario.py` (issue 04) y a `services/costos.py`: ninguno de los dos se reimplementa (AGENTS §5).
2. **El servicio de costos se adelanta a la issue 07.** La confirmación no puede cerrarse sin él (PRD §13), así que `services/costos.py` nace aquí completo —unidades base, costo neto, comparación y registro— y la issue 07 le añadirá pantallas e informes, no cálculo.
3. **Los requisitos para confirmar son una sola función.** `confirmacion.requisitos(...)` la consumen la pantalla (que bloquea el botón) y la propia confirmación (que vuelve a comprobarlo antes de escribir). No hay una validación del navegador y otra del servidor que puedan discrepar.
4. **Las altas propuestas no existen hasta confirmar.** Un producto o un proveedor nuevos viven como JSONB en la entrada y se crean **dentro** de la transacción. Si algo falla después, no queda ni el alta ni el movimiento (RF-29, CP-07).
5. **Idempotencia por bloqueo de fila.** `SELECT … FOR UPDATE`, comprobación de estado y, si ya estaba confirmada, `rollback` y resultado vacío. Reintentar es inocuo (RN-07).
6. **Unicidad de factura con índice parcial.** Solo cuentan los estados `CONFIRMADA` y `REVERTIDA`: dos borradores pueden coincidir mientras se revisan, cancelar libera el número, y registrar dos veces la misma factura es imposible en el motor, no solo en el código (RN-06).
7. **Excluir en vez de borrar.** Una línea leída del documento sigue estando en la factura: se marca `incluido: false` y queda visible. Solo se borran las escritas a mano (RF-30). El contrato lo expone con un campo `leida` en lugar de hacer que la interfaz lo deduzca.
8. **Corrección parcial, no formulario completo.** `PATCH` con los campos que cambian; ausente es «no tocar», `null` es «borrar». Así un dato ilegible no se convierte en cero al guardar (PRD §8.1).
9. **La pantalla no calcula nada.** Cada corrección devuelve la entrada recalculada y la interfaz se redibuja con ella: lo que se previsualiza es exactamente lo que registrará la confirmación (RN-12).

### Verificación (salidas reales)

- **Backend:** `pytest -q` sobre PostgreSQL real → `558 passed in 226.51s`, con 65 pruebas nuevas de esta issue (19 de costos —22 casos con las parametrizadas—, 34 de confirmación y 12 de facturas) y una más de restricciones.
- **Frontend:** `vitest run` → `Test Files 41 passed`, `Tests 453 passed`; 43 nuevas (20 de corrección y confirmación, 23 de facturas). `tsc -b` y `oxlint` sin errores.
- **Navegador, con la pila en Docker:** entrada manual n.º 3 → corregida en pantalla → confirmada. **PostgreSQL:** existencias 0 → 24, un movimiento `ENTRADA` de 24.0000 que reconcilia con el valor derivado, `historial_costo` `NORMAL` 2.0000 con costo anterior nulo, `costo_habitual` 2.0000, factura `CONFIRMADA`, y la auditoría completa de la operación.
- **Por API, con sesión real:** reconfirmar → `ya_estaba_confirmada: true` sin sumar nada; «ver 0001» contra «VER-0001» del mismo proveedor → `409`; cancelar → `CANCELADA` sin movimientos; documento servido `inline` y `attachment` con `private, no-store`.
- **Sin llamadas a OpenAI**: la verificación usó una entrada escrita a mano y la lectura que ya existía de la issue 05.

### Defectos encontrados por la verificación y corregidos

Seis, descritos en `specs/acceptance-criteria.md`: `None` guardado como JSON `null` en JSONB rompía un `CHECK` (23 pruebas en rojo); un duplicado respondía `422` donde debía responder `409`; una entrada manual decía «Proveedor según la factura: No legible»; tras confirmar se seguía mostrando el proveedor leído y no el de la entrada; las existencias decían «Al asociar el producto» con el producto ya asociado; y el panel anunciaba «Faltan 16 datos» sobre una lista de puntos repetidos.

### Prueba con facturas reales (2026-12-09)

A petición de la dirección del proyecto se sembró el catálogo real (`python -m app.sembrar_catalogo`: 2 proveedores, 17 productos con su código de proveedor, 4 unidades, 2 categorías) y se leyeron con IA dos facturas reales, cargadas como entradas n.º 6 y n.º 7. Esta es la **integración real controlada** que el PRD §14 pide aparte de la suite; la suite sigue sin llamar a OpenAI.

- **Entrada n.º 7 (Luquisa, 0000051668, 26/08/2025).** Proveedor identificado `EXACTA` por RUC pese a que el nombre se leyó mal («LUBRICANTES Y COMICOS S A» por «Químicos»); con el proveedor identificado, **5 de 7 líneas coincidieron `EXACTA` por código del proveedor**. Las otras dos son «cambio por cambio de producto» a 0.00: sin código en el catálogo se proponen como `NUEVO`, que es lo correcto. Totales leídos: subtotal 191.70, ITBMS 13.42, total 205.12; la suma de las líneas cuadra.
- **Entrada n.º 6 (Lanco, 0000194083, 30/08/2025).** La IA leyó el RUC como `225121-1-399165`; el real es `226121-1-399165` (confirmado en el documento y en su CUFE). **Un dígito bastó para que el proveedor saliera `NUEVO` y, sin proveedor identificado, las 12 líneas cayeran a `AMBIGUA` con una sola candidata cada una** («código de otro proveedor»). El sistema se comportó como debe: no dio por buena una coincidencia que no podía confirmar (RN-01) y la pantalla de revisión pide elegir el proveedor.
- **Credenciales:** la primera tentativa devolvió `503` con «El servicio de lectura rechazó las credenciales configuradas.» (OpenAI respondió `401`). La causa no estaba en la aplicación: una variable de entorno de Windows a nivel de usuario `OPENAI_API_KEY` con la clave anterior tiene prioridad sobre `.env` en la sustitución de variables de Docker Compose. El manejo de error de RF-26 funcionó: `503`, mensaje en español, sin trazas ni secretos, y la entrada intacta en `BORRADOR`.
- **Defecto encontrado:** la factura de Lanco trae descuento y se marcaba como descuadrada sin estarlo (ver `specs/acceptance-criteria.md`). Corregido con su prueba de regresión.

Las facturas reales **no se versionan**: contienen datos del comprador. En el repositorio quedó solo el catálogo (`backend/app/datos/catalogo_inicial.json`), sin existencias, sin costos y sin movimientos.

### Rediseño de la revisión de entradas (2026-12-09)

A pedido de la dirección, segunda pasada con la skill `frontend-design` sobre la pantalla de revisión: la información estaba dispersa, sin jerarquía y con demasiado espacio por línea.

**Medido antes de tocar nada, en la pantalla real con la factura de Lanco de doce líneas:** 265 px por ficha, 3 317 px de lista, 4 944 px de página. **Después:** 51 px por renglón, 803 px de tabla, 2 319 px de página. La factura entera pasa de cinco pantallas a una.

Decisiones y por qué:

1. **Tabla, no fichas.** Una factura de almacén se recorre, no se lee. La ficha por línea era correcta cuando lo que importaba era explicar cada campo; con el catálogo real cargado, lo que importa es comparar renglones.
2. **Tres tintas.** Lo leído en grafito sin marco, lo editable con su filete al tocarlo, lo calculado en una franja aparte abierta por un filete vertical. Es la respuesta a «no se distingue lo extraído de lo editable de lo calculado», y no cuesta altura.
3. **El filete del margen** lleva el estado de la línea. Es el único gesto llamativo y es el que permite revisar cuarenta renglones sin leerlos.
4. **Los contadores filtran.** `estadoLinea.ts` deriva el estado **de los requisitos que devuelve el backend**: «pendiente» es exactamente lo que impide confirmar. La regla no se reimplementa en el navegador (AGENTS §5).
5. **El factor se queda a la vista** aunque la dirección lo pidió entre los plegables: es obligatorio para confirmar (RN-05) y esconderlo tras un desplegable convierte la pantalla en una caza del campo que falta. Se dijo explícitamente al entregar.
6. **`CampoRevision` gana una variante compacta** en lugar de un campo de celda nuevo: la lógica de guardar al salir, validar y revertir se escribe una sola vez.

**Defectos propios encontrados al verificar en el navegador y corregidos:** `display: flex` sobre un `<td>` le quitaba su comportamiento de celda y descuadraba el pie; los tooltips de la última columna salían por la derecha y obligaban a desplazar la tabla (ahora se abren hacia dentro, desbordamiento 0); «1 productos parecidos» no concordaba. Al pasar a tabla se perdió la frase que explica qué significa excluir una línea: se recuperó en el despliegue, con su insignia en el renglón.

**Verificación:** `tsc -b` y `oxlint` sin errores; `vitest run` → 41 archivos, **459 pruebas**, con 5 nuevas de los contadores, el filtro, el despliegue y el pie. En el navegador, sobre las dos facturas reales: contadores correctos, filtrar por pendientes oculta la línea excluida, excluir e incluir de vuelta deja la entrada como estaba (12 de 12 líneas).

### Límites de lo entregado

- **RF-35 (reversión de una entrada confirmada) no está implementado.** Es complementario en el PRD §4 y no se pidió en esta issue. La columna `movimiento_inventario.movimiento_revertido_id` ya está prevista.
- **RN-20:** `costo_habitual` solo lo mueve una línea normal en la moneda operativa (USD/PAB). Otra moneda se registra en `historial_costo` tal cual y no se convierte: el PRD no define tipo de cambio.
- La base de desarrollo quedó con los datos de la verificación (producto `CP11-TOR`, proveedor `Proveedor CP-11`, entradas n.º 3 confirmada y n.º 4 cancelada) y con las dos facturas reales ya confirmadas (entradas n.º 6 y n.º 7). **Sin RF-35 esas dos confirmaciones no se pueden revertir desde la aplicación.**
- No se hicieron commits, push ni Pull Requests: quedan para la dirección del proyecto.

**Revisión humana:** pendiente.

## 2026-12-12 — Issue 06: solo dólares

- **Herramienta:** Claude Code.
- **Tarea:** quitar la moneda de la aplicación porque todo es en dólares (pedido de la dirección).
- **Resultado:** se retira el campo, el aviso y la excepción de costos por moneda; los importes se muestran con `$`. Sin cambios de esquema ni del contrato de extracción.
- **Evidencia:** pytest backend 578 pruebas superadas; MCP 21; Vitest 469; `tsc -b` y `oxlint` sin errores. Sin comprobación visual en el navegador (requiere iniciar sesión).
- **PRD:** con aprobación de la dirección se actualizaron RF-21, RN-20 y la propuesta equivalente de `PRD_SIRA.md`.
- **Revisión humana:** pendiente.

## 2026-12-12 — Issue 06: visor del PDF y ficha del proveedor

- **Herramienta:** Claude Code.
- **Tarea:** que se vea el PDF en sí y ordenar «Datos de la factura», con el alta de proveedor desde un botón (pedido de la dirección).
- **Resultado:** visor sin barra ni miniaturas; `DialogoProveedor` nuevo y ficha de proveedor; importes reorganizados.
- **Evidencia:** Vitest 42 archivos, 469 pruebas; `tsc -b` y `oxlint` sin errores. Revisión visual en el navegador con datos ficticios simulados dentro de la página, sin tocar la base. El visor de PDF no se comprobó visualmente.
- **Revisión humana:** pendiente.

## 2026-12-12 — Issue 06: error interno al confirmar

- **Herramienta:** Claude Code.
- **Tarea:** la confirmación de la entrada n.º 9 respondía 500 (reportado por la dirección).
- **Causa:** `AssertionError` en `services/confirmacion.py`: producto nuevo sin factor escrito.
- **Resultado:** orden corregido y prueba de regresión en `tests/test_lineas_por_omision.py`.
- **Evidencia:** la prueba falló antes del cambio y pasa después; pytest backend 579 pruebas superadas; ensayo de la confirmación sobre una copia temporal de la base (4 productos creados), ya eliminada. La entrada real no se confirmó.
- **Revisión humana:** pendiente.

## 2026-12-12 — Issue 06: aspecto de las líneas leídas

- **Herramienta:** Claude Code.
- **Tarea:** hacer más vistosa la tabla de líneas de una entrada (pedido de la dirección).
- **Resultado:** `TablaLineasLeidas` y sus estilos rediseñados, sin cambios de datos ni de backend.
- **Evidencia:** Vitest 469 pruebas superadas; `tsc -b` y `oxlint` sin errores. Revisión visual en escritorio y móvil con datos simulados dentro de la página, sin tocar la base.
- **Revisión humana:** pendiente.

## 2026-12-12 — Issue 06: código interno asignado por el sistema

- **Herramienta:** Claude Code.
- **Tarea:** que el código interno sea distinto del código del proveedor y único (pedido de la dirección).
- **Resultado:** `services/productos` genera `PREFIJO-NNN` con bloqueo por prefijo y rechaza el código del proveedor; formularios de alta sin el campo. Sin migración ni cambios en datos existentes.
- **Evidencia:** pytest backend 581 pruebas superadas; Vitest 471; `tsc -b` y `oxlint` sin errores.
- **Revisión humana:** pendiente.

## 2026-12-12 — Issue 06: renombrado de códigos existentes

- **Herramienta:** Claude Code.
- **Tarea:** quitar el código del proveedor del código interno de 9 productos (aprobado por la dirección).
- **Resultado:** renombrados con `services/productos.actualizar`, así que quedan en auditoría; catálogo inicial actualizado.
- **Evidencia:** consulta en PostgreSQL: 32 productos, 32 códigos distintos, ninguno igual a un código de su proveedor; existencias sin cambios.
- **Revisión humana:** pendiente.

## 2026-12-12 — Issue 06: archivo repetido e historial limpio

- **Herramienta:** Claude Code.
- **Tarea:** preguntar antes de cargar un archivo repetido y evitar que las cargas erróneas llenen el historial (pedido de la dirección).
- **Resultado:** `409` con confirmación y `permitir_repetido`; cancelar disponible en facturas sin leer y en el listado; pestaña «Historial» solo con confirmadas; Facturas oculta las canceladas por omisión. Sin migración ni borrado de datos.
- **Evidencia:** pytest backend 584 superadas; Vitest 475; `tsc -b` y `oxlint` sin errores; listado y aviso vistos en el navegador con datos ficticios.
- **Revisión humana:** pendiente.

## 2026-12-12 — Issue 06: tabla de líneas en revisión

- **Herramienta:** Claude Code.
- **Tarea:** centrar la tabla, quitar columnas repetidas, agregar el importe y poner factor 1 en líneas por unidad (pedido de la dirección).
- **Resultado:** `TablaRevision` reorganizada; `factor_efectivo` devuelve 1 para unidades sueltas; el importe de líneas manuales sigue a sus cifras.
- **Evidencia:** pytest backend 599 superadas; Vitest 485; `tsc -b` y `oxlint` sin errores; tabla vista en el navegador con datos ficticios.
- **Revisión humana:** pendiente.

## 2026-12-12 — Issue 06: quitar anotaciones de la lectura

- **Herramienta:** Claude Code.
- **Tarea:** poder quitar con una «x» las anotaciones de la lectura (pedido de la dirección).
- **Resultado:** `POST /entradas/{id}/anotaciones/descartar`, que las oculta sin borrarlas; `Alerta` admite cierre. Sin migración.
- **Evidencia:** pytest backend 605 superadas; Vitest 489; `tsc -b` y `oxlint` sin errores; vista y probada en el navegador con datos ficticios.
- **Revisión humana:** pendiente.

## 2026-12-12 — Issue 06: totales calculados

- **Herramienta:** Claude Code.
- **Tarea:** recalcular subtotal, impuesto y total al excluir o cambiar líneas y no permitir escribirlos (pedido de la dirección).
- **Resultado:** `recalcular_totales` en cada cambio y al confirmar; descuento global como único importe editable; lo leído queda en el rastro de la extracción (RN-18). Sin migración.
- **Evidencia:** pytest backend 616 superadas; Vitest 490; `tsc -b` y `oxlint` sin errores; pantalla vista en el navegador con datos ficticios.
- **Revisión humana:** pendiente. Regla del impuesto en facturas parcialmente exentas por validar.

## 2026-12-12 — Issue 06: código previsto y número de factura en la entrada manual

- **Herramienta:** Claude Code.
- **Tarea:** mostrar el código interno que recibirá un producto propuesto y permitir número y fecha de factura opcionales en la entrada manual (pedido de la dirección).
- **Resultado:** el backend calcula el código previsto con la misma regla que la confirmación; con número la entrada manual lleva factura (fecha opcional) y sin número queda sin factura, con motivo (RN-10). Sin migración.
- **Evidencia:** pytest backend 619 superadas; Vitest 490 superadas; `tsc -b` y `oxlint` sin errores; probado en el navegador sobre una copia aislada con datos ficticios (se previó CEM-005 y la confirmación asignó CEM-005).
- **Revisión humana:** pendiente. Validar que la fecha sea opcional en una factura escrita a mano.

## 2026-12-12 — Issue 07: Control e historial de costos

**Rama:** `issue-07-costos` · **Dirección del proyecto:** responsable humana del repositorio. · **Requisitos:** RF-40 a RF-44, RN-11 a RN-19.

**Punto de partida.** El servicio de costos y la escritura en `historial_costo` ya existían: la issue 06 no podía confirmar una entrada sin ellos. La issue 07 añade el **lado de consulta** —`GET /productos/{id}/costos` y la sección Variaciones de costo en la ficha del producto— y revisa que las reglas que la 06 dejó escritas se cumplan de verdad. Sin migración: la tabla no cambió.

| # | Agente / herramienta | Rol (AGENTS §11) | Tarea | Resultado | Revisión humana |
|---|---|---|---|---|---|
| 1 | Claude Code (Claude Opus 5), sesión principal | Análisis | Lectura del PRD §6 y §7.4, de la issue #7 en GitHub y de lo implementado en las issues 04 a 06. Inventario de qué faltaba realmente | Casi todas las reglas de negocio de la issue ya estaban aplicadas en `services/costos.py`; faltaban la consulta del historial, sus filtros y su pantalla | Pendiente: revisión del PR |
| 2 | Claude Code, sesión principal, con la skill `architecture-patterns` | Arquitectura | Decidir dónde viven la consulta y sus contratos sin crear un módulo de costos | Lado de lectura en `services/costos.py` (donde ya estaba `historial`), contratos en `schemas/costos.py` como hoja del grafo de dependencias, y la traducción `Variacion → VariacionSalida` en `api/presentacion.py` | Pendiente |
| 3 | Claude Code, sesión principal | Desarrollo | Backend: `FiltrosHistorial`, `historial(...)` con carga anticipada de proveedor, entrada y factura, `proveedores_del_historial(...)`, `FacturaBreve`, `CostoHistoricoSalida`, `HistorialCostosSalida` y el endpoint | Código y 24 pruebas nuevas en `test_historial_costos_api.py` | Pendiente |
| 4 | Claude Code, sesión principal, con la skill `frontend-design` | Desarrollo | Frontend: sección Variaciones de costo en la ficha del producto, con pestañas por tipo, filtros de proveedor y fechas, y la variación presentada con palabra e icono | `HistorialCostos.tsx` y 11 pruebas; reutiliza `InsigniaVariacion`, `InsigniaPromocion` y `presentacionCosto` de la revisión de entradas, sin duplicar presentación | Pendiente |
| 5 | Claude Code, sesión principal | Pruebas / QA | Suite completa de backend y frontend; verificación manual en el navegador y en PostgreSQL con los datos reales de la verificación de la issue 06, ampliados con dos compras escritas a mano | Ver «Evidencia». Se detectó y corrigió que la columna Origen (el enlace a la factura) se ocultaba al estrecharse la tabla | — |
| 6 | Subagente de Claude Code (general-purpose, Claude Opus 5), en modo solo lectura | Revisión de código | Revisión independiente del diff frente al PRD, AGENTS, seguridad y alcance | 0 bloqueantes, 1 importante y 4 menores (detalle abajo) | — |
| 7 | Claude Code, sesión principal | Desarrollo | Corrección de los cinco hallazgos y nuevas pruebas para cada uno | Ver la tabla de hallazgos | Pendiente |
| 8 | Claude Code, sesión principal | Desarrollo | Resolución de la decisión escalada: el historial pasa a listar **solo los cambios de precio**, sin dejar de registrar ninguna compra | Condición `CAMBIO_DE_COSTO` en la consulta del servicio y en las opciones de su filtro; la sección se llama ahora «Variaciones de costo» y dice que las compras al mismo costo quedan en el historial de entradas. 2 pruebas de API nuevas, 1 reescrita | Pendiente |

### Uso de las skills

- **`architecture-patterns`.** Se aplicó al decidir dónde poner los contratos y la traducción del cálculo. El primer intento puso un constructor `VariacionSalida.de(...)` en `schemas/entradas.py`, que importaba `app.services.costos` bajo `TYPE_CHECKING`; `tests/test_arquitectura.py` lo rechazó, porque analiza el código con `ast` y no le importa que el import sea solo de tipos. **La regla de dependencias de la skill encontró el error antes que ninguna persona.** La traducción se movió a `api/presentacion.py`: la capa de API es la única que ve a los contratos y a los servicios a la vez. También se consideró mover las consultas del historial a `repositories/costos.py` y **se decidió no hacerlo**: `historial` ya vivía en el servicio desde la issue 06 y varios servicios del proyecto consultan directamente cuando la consulta es parte de la regla; moverlo habría sido churn sin requisito detrás.
- **`frontend-design`.** SIRA ya tiene una identidad decidida y documentada en `specs/interfaz.md` («albarán de almacén», tinta azul calco, DIN para las cifras). La skill dice que las indicaciones del encargo mandan, así que no se inventó un lenguaje visual nuevo: se aplicó el que hay. La única decisión de énfasis fue dar al costo pagado la cifra en DIN —es el dato que se viene a buscar— y dejar todo lo demás sobrio, con la variación en una insignia con palabra e icono, nunca solo color (PRD §11).

### Hallazgos de la revisión de código y su resolución

| Hallazgo | Severidad | Resolución |
|---|---|---|
| `desde`/`hasta` aceptaban un instante **sin zona horaria**, que PostgreSQL interpretaba con la zona de la sesión: la ventana podía salir desplazada 5 horas sin error visible | Importante | Corregido: los dos parámetros son `AwareDatetime`; sin zona, `422`. Prueba `test_un_instante_sin_zona_horaria_se_rechaza` |
| El rango era cerrado con `23:59:59.999` y la columna tiene microsegundos: una fila en los últimos 999 µs del día quedaba fuera | Menor | Corregido: rango **semiabierto** (`desde <= fecha < hasta`) y `finDelDiaLocal` devuelve la medianoche del día siguiente. Pruebas en `fechas.test.ts` y en las dos suites |
| `textoDiferencia` volvía a decidir «no hubo cambio» comparando el importe con cero, en vez de usar el `sentido` que ya calcula el backend | Menor | Corregido: usa `sentido === 'IGUAL'`. Una sola definición de la regla (AGENTS §5) |
| Cuando se implemente la reversión (RF-35), esta consulta devolverá los costos `REVERTIDO` como si siguieran vigentes, y el aviso solo estaba en el spec | Menor | Corregido: el aviso está ahora en el docstring de `historial()`, que es donde lo leerá quien toque el servicio |
| El backend no rechazaba `desde > hasta`; la interfaz sí lo impedía | Menor | Corregido: `422` en el campo `hasta`. La misma regla en las dos capas, con el backend como autoridad (AGENTS §6) |

### Evidencia (salidas reales)

- Backend: `643 passed in 304.72s` (`pytest -q` contra PostgreSQL real; 24 de ellas nuevas, en `test_historial_costos_api.py`).
- Frontend: `504 passed` en 44 archivos (Vitest), `tsc -b`, `oxlint` y `vite build` sin errores.
- **PostgreSQL**, producto n.º 45 tras dos compras escritas a mano: la promocional (2 cajas de 10 a 30.00 → **3.0000** por unidad base) quedó en `historial_costo` como `PROMOCIONAL` y **`producto.costo_habitual` siguió en 4.1000**; la normal al mismo costo quedó con `sentido IGUAL`. Existencias finales 52.0000, reconciliadas con el libro mayor.
- **API real**, `GET /productos/45/costos`: `tipo=NORMAL` → 3, `tipo=PROMOCIONAL` → 1, `proveedor_id=2` → 1, `proveedor_id=10` → 3, rangos y combinaciones correctos, `pagina=2&por_pagina=2` → las dos más antiguas. `404` para un producto inexistente, `422` para un tipo inválido, `401` sin sesión.
- **Navegador** (`http://127.0.0.1:8080/productos/45`, pila completa en Docker): la tabla muestra las compras con su origen; el enlace «T-00981 · 12 de diciembre de 2026» abre `/facturas/11`; la pestaña «Promociones» deja una fila; un producto sin compras muestra su estado vacío sin filtros.

#### Tras la decisión de la dirección (solo cambios de precio)

- **PostgreSQL / API, producto n.º 45:** `historial_costo` conserva **4** filas (la n.º 25 es la compra a 4.1000 con el habitual ya en 4.1000) y `GET /productos/45/costos` devuelve **3**. La compra sigue entera: entrada n.º 17 `CONFIRMADA`, línea n.º 50, 5 und a 4.1000.
- **Filtros, vueltos a comprobar:** `tipo=NORMAL` → 2, `tipo=PROMOCIONAL` → 1, `proveedor_id=10` → 2, `proveedor_id=2` → 1, `desde=2026-12-13T00:00:00Z` → 2, `pagina=2&por_pagina=2` → la más antigua.
- **Navegador:** la sección dice «Variaciones de costo» y «3 variaciones», mientras el libro mayor que tiene debajo sigue mostrando las **4** entradas en la misma pantalla; con «Desde 14/12/2026», «0 variaciones» y «Ninguna variación coincide»; un producto sin compras muestra «Sin variaciones de costo».

### Observaciones

- **Decisión de la dirección (2026-12-12), resuelta.** Sobre «si el costo no cambia, evitar generar registros de variación innecesarios», la dirección resolvió: **se mantiene el registro de todas las compras**, porque forman parte del historial de entradas, **y el historial de variaciones muestra únicamente los cambios de precio**, con costo anterior, nuevo, diferencia, fecha y proveedor. Implementado como una condición de **consulta**, no de escritura (`costo_anterior IS NULL OR costo_anterior <> costo_nuevo`): filtrar al escribir perdería para siempre el dato de qué se pagó. No se añadió tabla ni campo; la lista se arma con los registros de compra que ya existían, como pidió la dirección. La primera compra se mantiene en la lista porque es la que explica de dónde salió el costo habitual (RN-15); la insignia «Sin cambio» sigue viva en la revisión de una entrada, donde sí hace falta avisar de que el costo no se movería.
- La segunda frase de RN-19 (recuperar el último costo normal al revertir una entrada) no se implementó: depende de RF-35, que es complementario y no se pidió aquí.
- Los commits y el PR los realiza la responsable del proyecto. La IA no hizo commits.

## 2026-12-13 — Issue 07: lo reconocido no se vuelve a preguntar, y la variación en la tabla de revisión

**Rama:** `issue-07-costos` · **Pedido de la dirección del proyecto**, en dos mensajes: (1) «si en la entrada ya sabe cuál es el proveedor, que elija ese o lo pueda cambiar; no hace falta confirmar de nuevo»; (2) asociación automática del producto cuando la coincidencia es confiable, indicador compacto de variación de costo junto al costo, detalles desplegables por fila y tabla compacta, reutilizando componentes y sin salirse del alcance.

| # | Agente / herramienta | Rol (AGENTS §11) | Tarea | Resultado | Revisión humana |
|---|---|---|---|---|---|
| 1 | Claude Code (Claude Opus 5), sesión principal | Arquitectura | Decidir **dónde** se escribe lo que el catálogo reconoce, sin romper RN-01 ni la regla de que las coincidencias se calculan al consultar | Se escribe al **leer el documento** y al **elegir el proveedor a mano**, nunca al consultar la revisión: si se escribiera en la consulta, quitar una asociación sería imposible porque la siguiente consulta la repondría | Pendiente: revisión del PR |
| 2 | Claude Code, sesión principal | Desarrollo | Backend: `_preseleccionar_proveedor` y `asociar_productos_reconocidos` en `services/entradas.py`, y la llamada desde `_aplicar_proveedor` en `services/borradores.py` | Ambas quedan en la auditoría de la lectura (`proveedor_preseleccionado`, `productos_asociados`). 11 pruebas de API nuevas | Pendiente |
| 3 | Claude Code, sesión principal, con la skill `frontend-design` | Desarrollo | Frontend: marca compacta de variación bajo el costo unitario y detalle desplegable con las cuatro cifras y el enlace al historial | `MarcaVariacion` y `DetalleCosto` en `TablaRevision.tsx`, sobre los componentes que ya existían (`Insignia`, `InsigniaVariacion`, `presentacionCosto`). Ninguna columna nueva. 3 pruebas nuevas, 2 actualizadas | Pendiente |
| 4 | Claude Code, sesión principal | Pruebas / QA | Suites completas y verificación en el navegador sobre la entrada n.º 15 (factura real de TUBOTEC ya cargada, 5 líneas) | Ver «Evidencia» | — |

### Uso de las skills

- **`frontend-design`.** La identidad de SIRA ya está decidida (`specs/interfaz.md`); la skill dice que el encargo manda, así que no se inventó nada nuevo. Las dos decisiones de criterio: **no añadir columna** —el encargo lo pedía expresamente y una columna de variación habría estrechado las ocho que ya hay—, y **no dibujar nada cuando el costo no se movió**, que es lo que hace que las marcas visibles sean exactamente las filas que hay que mirar. El color solo acompaña: la flecha y el signo dicen lo mismo (PRD §11). La marca es además el botón que despliega la fila, para no añadir un segundo gesto donde ya había uno.

### Decisiones de criterio

- **«Nuevo» en la fila, «Primer costo» en el detalle.** La dirección pidió «Nuevo» para el producto sin costo anterior. En la columna del costo se escribe así, que es donde se lee; al desplegar, la insignia conserva el término que usa el resto de SIRA («Primer costo», el mismo del historial del producto), para que las dos pantallas se nombren igual.
- **Un producto desactivado no se asocia solo:** no puede recibir existencias, y asociarlo dejaría la línea con un requisito imposible de cumplir sin reactivarlo.
- **Lo ya decidido manda:** un proveedor o un producto elegido a mano, o una propuesta de alta, sobreviven a una nueva lectura del documento.

### Evidencia (salidas reales)

- Backend: `655 passed in 312.89s` (`pytest -q` contra PostgreSQL real; 11 nuevas en `test_entradas_api.py`, que pasa de 59 a 70).
- Frontend: `507 passed` en 44 archivos (Vitest), `tsc -b` y `oxlint` sin errores.
- **Navegador** (`http://127.0.0.1:8080/entradas/15`, pila completa en Docker, 1440×900), con la factura real de TUBOTEC de 5 líneas que la dirección mostró en su captura:
  - Antes: «Elige el proveedor de la factura…» y las 4 primeras líneas pidiendo «Elegir», con «Sugerido: GEN-006 · …» y «Sugerido: ELE-005 · …» al lado.
  - Al elegir TUBOTEC, S.A. del catálogo: las líneas 3, 4 y 5 quedan asociadas con su producto enlazado y el botón «Cambiar»; los contadores pasan de «4 pendientes · 1 lista» a **«2 pendientes · 3 listas»**, y los requisitos se reducen a «Completa los datos de 2 líneas: 1 y 2», que son las que no están en el catálogo.
  - Marcas de variación en la columna del costo: `↗ +4,57 %` y `↗ +4,92 %` en rojo, `↘ −5,37 %` en verde; las líneas 1 y 2, sin producto, no llevan marca.
  - Al pulsar la marca de la línea 5: `COSTO ANTERIOR $4.10 · COSTO NUEVO $3.88 · DIFERENCIA -$0.22 · VARIACIÓN «Baja −5.37 %» · HISTORIAL «Ver el historial de costos»`, junto a existencias `52 → 62 und`. El enlace abre `/productos/45#titulo-variaciones-costo` con la sección Variaciones de costo a la vista.
- La verificación dejó la entrada n.º 15 con su proveedor elegido y tres líneas asociadas: es el resultado de usar la pantalla, no un dato inventado, y se deshace desde la misma pantalla.

### Observaciones

- Las entradas **ya leídas** antes de este cambio no se rellenan solas: la preselección ocurre al leer el documento. En una entrada ya leída basta con elegir el proveedor, que es lo que además asocia sus líneas.
- Sin migración y sin campos nuevos: solo se escriben antes `entrada.proveedor_id` y `entrada_detalle.producto_id`, que ya existían.
- Los commits y el PR los realiza la responsable del proyecto. La IA no hizo commits.

## 2026-12-13 — Issue 07: contador en cantidad y factor, factor entero y cajón de detalles

| Agente / herramienta | Tarea | Resultado | Revisión humana |
|---|---|---|---|
| Claude Opus 5 (Claude Code) | Contador «− cifra +» en cantidad y factor, dentro de `CampoRevision` | Prop `contador` sobre el campo existente; sin componente nuevo ni lógica de guardado duplicada | Pendiente |
| Claude Opus 5 (Claude Code) | Factor entero en la interfaz | `errorFactor(texto, { entera })` y `sumarEntero` en `lib/cantidades.ts`, con pruebas unitarias | Pendiente |
| Claude Opus 5 (Claude Code), skill `frontend-design` | Cajón de detalles de la línea | Una sola tira de casillas; notas de la línea arriba, alineadas a la izquierda | Pendiente |

**Skill utilizada:** `frontend-design`, dentro de la identidad ya fijada en `specs/interfaz.md` (albarán de almacén, tinta azul calco, DIN para las cifras). No se propuso paleta ni tipografía nuevas: el encargo era reparar una parte de un sistema vivo, no darle otra voz.

### Decisiones de criterio

- **El contador vive en `CampoRevision`, no en un componente nuevo.** El guardado al salir, la validación local, el error en español y la sincronización con el valor del servidor ya estaban resueltos ahí (AGENTS §12: no duplicar).
- **Un paso guarda al instante.** Pulsar «+» ya es la decisión; pedir además que se salga del campo sería pedirla dos veces. Lo tecleado a mano sigue guardándose al salir.
- **El factor entero es de pantalla, no de esquema.** La columna sigue siendo `NUMERIC(14,6)` y el backend sigue admitiendo decimales. No hubo migración ni cambio de regla de negocio.
- **La cantidad no se volvió entera.** Hay productos que se reciben en metros y en kilos —la propia suite cubre una entrada manual de `100.5 m`—, así que el contador suma y resta de uno en uno conservando los decimales que ya tuviera. Queda dicho a la dirección por si quería lo contrario.
- **Tres «faltan datos» no son información.** Con la línea sin producto, el cajón dice una sola vez qué falta hacer, en el sitio donde irán las cifras.

### Evidencia (salidas reales)

- Frontend: `511 passed` en 44 archivos (Vitest); `RevisionCorreccion.test.tsx` pasa de 45 a 49 y `lib/cantidades.test.ts` de 31 a 39. `tsc -b` y `oxlint` (`exit=0`) sin errores. `vite build`: `dist/assets/index-CVp4n9Kt.js 477.65 kB`.
- Una ejecución anterior de `npm test` falló en una prueba del listado de productos («2 productos») y pasó al repetirla sin tocar nada: inestabilidad de esa prueba, ajena a este cambio.
- **Navegador** (`http://127.0.0.1:8080/entradas/15`, pila completa en Docker, 1440×900), misma factura real de TUBOTEC:
  - Cada renglón muestra `− 20 +` en cantidad y `− 1 +` en factor, en gris de filete.
  - Pulsar «Sumar 1: Cantidad de la línea 3»: la cantidad pasa de 10 a 11, el importe de `$38.90` a `$42.79`, las existencias previstas de `10 → 20` a `10 → 21` y el total de la tabla de `$128.90` a `$132.79`. Pulsar «Restar 1» lo devuelve todo a su sitio, que es como quedó la entrada.
  - Los diez botones «Restar 1: Factor de conversión…» de las cinco líneas están deshabilitados con el factor en 1; los de cantidad, no.
  - Línea 1 (sin producto): el cajón es una sola tira con `FALTA EL PRODUCTO · «Elígelo para ver el costo habitual y las existencias de esta línea»` y `DESCUENTO · No legible`, con la nota de línea excluida y la observación de la IA encima, alineadas a la izquierda.
  - Línea 3 (con producto): `COSTO ANTERIOR $3.72 · COSTO NUEVO $3.89 · DIFERENCIA +$0.17 · VARIACIÓN «Sube +4.57 %» · HISTORIAL · EXISTENCIAS 10 → 20 und · DESCUENTO No legible · FACTOR DE ESTE PROVEEDOR 1`.

### Observaciones

- Sin migración, sin dependencias nuevas y sin tocar el backend.
- Los commits y el PR los realiza la responsable del proyecto. La IA no hizo commits.

### Añadido el mismo día: la cantidad también es entera

La dirección respondió que sí a la pregunta abierta arriba: la cantidad se cuenta en piezas igual que el factor.

- `errorCantidad(texto, { positiva, entera })`, aplicado en la tabla de revisión y en el alta manual de una línea, con el mismo aviso que el factor. Sin migración: la columna sigue siendo `NUMERIC(14,4)` y el backend sigue admitiendo decimales, así que lo leído de la factura se presenta tal cual y solo se rechaza lo que se escribe a mano.
- **Consecuencia conocida y aceptada:** un producto que se recibe en metros o en kilos ya no admite `100.5` en estas pantallas. La prueba que cubría ese caso (`permite elegir proveedor y añadir metros…`) ahora comprueba que `100.5` se rechaza y que `100` se acepta.
- Al ensanchar la ventana, los dos pasos del contador se iban a los extremos de la columna: la casilla ya no se estira a todo el ancho (`flex: 0 1 4.25rem`), así que «− 200 +» se queda junto y centrado.

**Evidencia:** `522 passed` en 44 archivos (Vitest), `tsc -b` y `oxlint` (`exit=0`) sin errores. En el navegador, escribir `10.5` en la cantidad de la línea 3 de la entrada n.º 15 deja el aviso «Escribe un número entero, por ejemplo 12» bajo la casilla, el importe sin recalcular (`$38.90`) y el subtotal intacto (`$128.90`): no se envió nada.

### Añadido el mismo día: el cajón reparte el renglón en dos mitades

La dirección observó que el despliegue de una línea quedaba «muy largo» y pidió distribuir mejor el espacio.

- `.detalles` pasa de rejilla apilada a fila: las notas a la izquierda (`flex: 1 1 26ch`, hasta 62ch), la tira de cifras a su derecha. Sin notas la tira se queda centrada; cuando no caben en una fila se apilan, como en pantallas estrechas.
- La tira respira un punto menos (`padding` de `--e-3` a `--e-2` arriba y abajo, y `--e-3` a `--e-2` en cada casilla), con lo que las ocho casillas de una línea con producto caben en un solo renglón.

**Evidencia:** medido en el navegador con el DOM, a 1440 px de ancho y con la entrada n.º 15 abierta, el despliegue de la línea 1 baja de 140 px a 94 px de alto y el de la línea 3 (ocho casillas) de 158 px a 107 px. A 900 px la tabla sigue desplazándose en horizontal y las dos mitades se apilan sin solaparse. `oxlint` sin errores, `50 passed` en `RevisionCorreccion.test.tsx` y `vite build` correcto (`index-8oOnKSwu.js 477.75 kB`).

## 2026-12-13 — Barra superior fija

| Agente | Tarea | Resultado |
|---|---|---|
| Claude Opus 5 (Claude Code) | Fijar la barra superior al desplazar, a pedido de la dirección | `position: sticky; top: 0` en `.barra` de `LayoutPrincipal.module.css`, con fondo propio (`--cemento`), filete inferior y `z-index: 10` |

**Decisión:** `z-index: 10` deja la barra por debajo del velo (20) y del panel del menú móvil (30), que deben cubrirla, y por encima de la hoja. El fondo explícito es necesario porque la hoja de papel pasa por debajo al desplazar.

**Evidencia real:** en el navegador, con la entrada n.º 15 abierta a 1440×800, tras `window.scrollTo(0, 1200)` la barra devuelve `getBoundingClientRect().top = 0` con `scrollY = 908` (fin del documento), y se ve en la captura. A 420×760, con `scrollY = 900`, la barra sigue en `top = 0`; al abrir el menú, el panel y el velo la cubren. El panel de alertas de la campana sigue abriéndose por encima del contenido. `oxlint` sin errores, `23 passed` en `LayoutPrincipal.test.tsx`, `vite build` correcto (`index-BfU05fQ5.js 477.96 kB`).

**Revisión humana:** pendiente. Sin commits.

## 2026-12-13 — Issue 05: la factura escaneada de Mafesa se leía mal

| Agente | Tarea | Resultado |
|---|---|---|
| Claude Opus 5 (Claude Code) | Diagnosticar la lectura de `Mafesa2.pdf` (entrada n.º 18) y mejorar el prompt | Instrucciones y descripciones del esquema reescritas en `mcp-server/app/contrato.py`; `OPENAI_ESFUERZO_RAZONAMIENTO` nuevo; 3 pruebas añadidas |

**Diagnóstico, cotejando el PDF con lo extraído.** La factura es un escaneo en el que el bloque de cifras está impreso medio renglón más alto que las descripciones. Tres fallos sistemáticos: (1) el `importe` de las trece líneas era el precio de **una** unidad (columna «Pr c/Desc»), no el de la línea (línea 1: `1.95` en vez de `46.80`); (2) el `costo_unitario` era el precio de lista, con el descuento perdido; (3) las cifras se emparejaban con la descripción de otra fila a partir de la cuarta línea. Además, la moneda quedaba en `null` por estar impresa como `B/.`.

**Qué se cambió.** Reglas nuevas sobre las columnas de precio, sobre no contar el descuento dos veces, sobre emparejar por orden y no por altura, una comprobación por fila con un ejemplo resuelto y otra del documento entero; la moneda a partir del símbolo; los códigos carácter por carácter. Parámetro `reasoning.effort` configurable.

**Resultados reales, con cinco lecturas de la misma factura (entrada n.º 18, `gpt-5.4-mini`):**

- Corregido y estable: moneda `PAB`; el costo unitario pasa a ser el ya descontado; el importe deja de ser el precio de una unidad (línea 1: `24 × 1.95 = 46.80`); el descuento ya no se duplica (va `null` con el porcentaje en `observaciones`).
- **No corregido:** el emparejamiento de filas. En la última lectura, 4 de 13 líneas coinciden con el documento y la suma de los importes da `231.00` frente al neto impreso `245.06`. Entre lecturas, los resultados varían.
- Con `effort=high` la llamada superó los 150 s y se cortó por tiempo; con topes de salida de 8000 y 20000 tokens la respuesta volvió «incompleta» (el razonamiento consume el mismo tope). Valores de trabajo: `medium`, 48000 tokens, 150 s.
- `pytest` del servidor MCP: `24 passed`.

**Conclusión para la dirección:** el prompt no compensa la resolución con la que el modelo ve un escaneo. El siguiente paso propuesto es convertir las páginas del PDF a imagen de alta resolución antes de enviarlas, lo que revisaría la decisión AGENTS §13.1. **Pendiente de aprobación.**

**Estado de los datos de prueba:** la entrada n.º 18 queda en `PENDIENTE_REVISION` con la última lectura, que todavía tiene líneas mal emparejadas; hay que corregirlas a mano antes de confirmarla.

**Revisión humana:** pendiente. Sin commits.

## 2026-12-13 — Issue 05: el descuento de la línea vuelve a recogerse

| Agente | Tarea | Resultado |
|---|---|---|
| Claude Opus 5 (Claude Code) | A pedido de la dirección: recoger el descuento de cada línea, venga en porcentaje o en dinero | Reglas 1, 6, 7, 8 y 9 y las descripciones del esquema reescritas en `mcp-server/app/contrato.py`; 1 prueba añadida (`25 passed`) |

**Por qué.** La corrección anterior dejaba `descuento` en `null` siempre que el precio transcrito ya estuviera descontado, que es como viene impreso en esta factura. Era correcto para no restar dos veces, pero perdía el dato: el descuento de la fila no quedaba registrado en ninguna parte salvo como texto en `observaciones`.

**Qué se cambió.** El `costo_unitario` pasa a ser el precio de una unidad **antes** del descuento de la fila; el `descuento` es siempre un importe en dinero de la línea entera, y el `importe` es `cantidad × costo_unitario − descuento`, que es exactamente lo que calcula `importe_neto` en `services/costos.py`. Cuando la factura imprime el descuento en porcentaje, el modelo lo convierte sobre las cifras de esa misma fila y anota el porcentaje en `observaciones`; cuando imprime dos precios, es `cantidad × (lista − descontado)`. La regla 1 deja constancia de que esas son las dos únicas cuentas que se le piden al modelo.

**Resultado real (entrada n.º 18, `Mafesa2.pdf`, una lectura con `gpt-5.4-mini`, cotejada con el PDF renderizado a 200 dpi):**

- **El descuento funciona.** De las cinco filas que la factura descuenta, las tres que el modelo emparejó bien salieron correctas y coherentes: línea 1 (24 × 2.15 − 4.80 = 46.80, con `promocion_sugerida: true` porque la fila dice «OFERTA»), PIQUETA (2 × 13.55 − 2.71 = 24.39, observación «Descuento impreso: 10.00%») y PISTOLA (6 × 0.69 − 0.42 = 3.72, «9.90%»). Las otras dos filas con descuento (GUANTE 10.02 %, PINZA 10.00 %) se perdieron porque esas líneas siguen mal emparejadas.
- **El emparejamiento sigue sin arreglarse**, como ya se reportó: 5 de 13 líneas coinciden con el documento (1, 2, 3, 12 y 13; el bloque 4–11 va corrido una fila) y la suma de los importes da `223.99` frente al neto impreso `245.06`.
- **El «Total Descuento: 10.16» del documento** es el resumen de los descuentos ya aplicados en las filas, no un descuento adicional. `_descuento_global` lo neutraliza cuando las líneas cuadran: comprobado en el contenedor del backend con las cifras reales del papel (suma `245.08`, descuento global aplicado `0.00`). En la lectura actual, al no cuadrar las líneas, sí se resta y el total calculado queda en `228.80`; desaparecerá al corregir a mano las filas cruzadas.
- `pytest` del servidor MCP: `25 passed`.

**Decidido por la dirección (2026-12-13): un descuento es una oferta; son lo mismo, por eso se da el descuento.** `clasificacion_efectiva` (`services/costos.py`, RN-16) se queda como está: toda línea con descuento positivo llega propuesta como **promocional**, y la persona puede cambiarla línea por línea antes de confirmar. No se tocó código; se corrigieron `specs/api.md` y `specs/interfaz.md`, que seguían describiendo el comportamiento anterior (clasificación `null` y requisito bloqueante en las líneas con descuento).

**Consecuencia que queda registrada.** Una promoción no sustituye el costo habitual (RN-14): un producto comprado siempre con descuento conserva el costo habitual de su última compra sin descuento, y si nunca tuvo una, se queda sin costo habitual y su variación sigue mostrando «Primer costo» (RN-13, RN-15). El historial de costos sí registra cada compra con su costo real.

**Estado de los datos de prueba:** la entrada n.º 18 queda en `PENDIENTE_REVISION` con esta última lectura. Sigue necesitando corrección manual de las filas cruzadas antes de confirmarla.

**Revisión humana:** pendiente. Sin commits.

## 2026-12-13 — Issue 05: leer la tabla por columnas, la unidad de cada fila y el descuento 0

| Agente | Tarea | Resultado |
|---|---|---|
| Claude Opus 5 (Claude Code) | Mirar el PDF original y afinar el prompt: descuentos que se escapan, unidades uniformadas y «sin dato» donde debería ir 0 | Reglas 2, 3, 5 y 7 y las descripciones del esquema reescritas en `mcp-server/app/contrato.py`; 1 prueba añadida y 2 ampliadas (`26 passed`) |

**Lo que se ve en el PDF.** Renderizado a 260 dpi con PyMuPDF (fuera del repositorio, en la carpeta temporal de la sesión), el escaneo está **ligeramente girado**: la columna de cantidad y la de unidad quedan a la altura de la descripción, pero Precio, Desc %, Pr c/Desc, ITBMS y Total van subiendo hasta aparecer un renglón entero por encima de la fila a la que pertenecen. La primera fila de cifras está impresa a la altura de la cabecera. Esa es la causa de las filas cruzadas, no la falta de reglas. También se ve que la columna Desc % imprime `0.00` —no se deja en blanco— cuando la fila no lleva descuento, y que la fila del GUANTE es la única con unidad `Paquete`.

**Qué se cambió.** Leer **columna por columna y emparejar por posición**: contar las descripciones (N), recorrer cada columna entera comprobando que da N valores y asignar el valor k a la descripción k. La unidad se copia de su columna fila por fila. Una fila tiene descuento siempre que el precio de lista y el precio con descuento no coincidan, aunque el porcentaje no se lea; y si la factura muestra que no lo lleva, `descuento` es `"0"`, no `null` —única excepción a «`null` nunca es cero», anotada también en la regla 2 y en el docstring del módulo—.

**Resultado real (entrada n.º 18, una lectura con `gpt-5.4-mini`, cotejada con el PDF):**

- **Unidades: corregido.** La línea del GUANTE sale como `Paquete` y las otras doce como `und`, igual que el papel. En la lectura anterior las trece decían `und`.
- **Descuento 0: corregido.** Siete líneas llegan con `0.00` y en la pantalla de revisión la casilla muestra `0` en lugar del marcador «Sin dato» (comprobado en el navegador leyendo el valor de los campos).
- **Descuentos: se detectan, pero no siempre en su fila.** Salen seis líneas con descuento y su porcentaje anotado en `observaciones`, cuando el documento tiene cinco; las de la PEGAMENTO (9.30 %) y la PISTOLA (9.90 %) caen en la fila correcta, y las otras aterrizan en vecinas por el mismo cruce de filas.
- **El cruce de filas sigue ahí.** Coinciden con el papel las líneas 1, 2, 3 y 13, y la 10 acierta la unidad pero no las cifras; el bloque 4–12 sigue corrido. La suma de los importes queda en `244.97` frente al neto impreso `245.06`: se acerca mucho, pero por esos 9 centavos supera la `TOLERANCIA_CONCILIACION` de 0.05 y el «Total Descuento: 10.16» del documento se vuelve a restar, con lo que el total calculado sale `251.25` en vez de `262.21`.
- `pytest` del servidor MCP: `26 passed`.

**Conclusión, por segunda vez y con el documento a la vista:** el prompt ya no es el límite. El modelo falla al asociar columnas desplazadas por el giro del escaneo, y eso es una cuestión de cómo ve la página. El paso que queda es convertir las páginas del PDF a imagen de alta resolución (y, en su caso, enderezarlas) antes de enviarlas, lo que revisaría la decisión AGENTS §13.1. **Sigue pendiente de aprobación de la dirección.**

**Estado de los datos de prueba:** la entrada n.º 18 queda en `PENDIENTE_REVISION` con esta lectura, que todavía necesita corrección manual de las filas cruzadas.

**Revisión humana:** pendiente. Sin commits.

## 2026-12-13 — Issue 08: Dashboard, puntos de reorden, alertas y reportes

**Rama:** `issue-08-dashboard-alertas-reportes` · **Dirección del proyecto:** responsable humana del repositorio. · **Sin commit:** el trabajo queda en el árbol de trabajo para su revisión y commit manual.

| # | Agente / herramienta | Rol (AGENTS §11) | Tarea | Resultado | Revisión humana |
|---|---|---|---|---|---|
| 1 | Claude Code (Claude Opus 5), sesión lateral iniciada desde la sesión principal | Análisis | Lectura de `PRD_SIRA.md` (RF-03 a RF-08, RF-45 a RF-48, §6.3, §9, §10, §14), `AGENTS.md`, los documentos de `specs/` y la issue #8 de GitHub; revisión de lo implementado en las issues 03 a 07 para reutilizar en lugar de duplicar | Se confirmó que `services/reorden.py` ya existía (RN-25) y que `services/costos.py` ya tenía el historial: la issue se construyó encima de los dos | — |
| 2 | Claude Code, misma sesión | Arquitectura | Decidir qué piezas nuevas hacían falta y cuáles no: sin migración, sin servicio de reportes, sin tabla de alertas, sin biblioteca de gráficos | `services/alertas.py`, `services/dashboard.py`, `repositories/indicadores.py` y tres routers; las traducciones compartidas se centralizaron en `api/presentacion.py` | Pendiente: revisión del PR |
| 3 | Claude Code, misma sesión | Desarrollo | Backend (5 rutas nuevas, `estado_anterior` en movimientos y confirmación), frontend (dashboard, campana con alertas reales, pantalla de reportes con tres pestañas, aviso de cambio de estado) | Sin dependencias nuevas y sin migración | Pendiente: revisión del PR |
| 4 | Claude Code, misma sesión | Pruebas / QA | 50 pruebas de backend nuevas, pruebas de frontend de la campana, el dashboard, los reportes, la escala del gráfico y el aviso de cambio de estado; suite completa, `tsc`, `oxlint` y `vite build`; verificación manual en el navegador contra PostgreSQL | `1 failed, 740 passed` en backend (el fallo es pre-existente, ver abajo) y `578 passed` en frontend | — |

### Uso de las skills

- **`architecture-patterns`** (obligatoria en el encargo): se aplicó la regla de dependencias que el proyecto ya tiene verificada por `tests/test_arquitectura.py`. Dos consecuencias concretas: `repositories/indicadores.py` **recibe** las condiciones de reorden como argumento en lugar de importar `app.services`, y las traducciones servicio→contrato viven en `api/presentacion.py`, la única capa que ve servicios y esquemas a la vez. El servicio de dashboard compone y no calcula: no hay una segunda versión de ninguna cifra.
- **`frontend-design`** (obligatoria en el encargo): la pasada de revisión está en `specs/interfaz.md` («Novena pasada»). Lo que se descartó por genérico: la fila de cuatro tarjetas de indicadores (rasgo 4 del kit SaaS, ya rechazada dos veces en este sistema), el anillo de distribución, un gráfico y una lista separados con los mismos productos, y la biblioteca de gráficos. Lo que quedó: hoja de recuento, cinta medidora y carril con la marca del punto de reorden siempre en el mismo sitio.

### Decisiones de criterio

1. **Tres rutas de reportes** (`/reportes/inventario`, `/reportes/facturas`, `/reportes/variaciones-costo`) en lugar del `/reportes/{tipo}` que propone el PRD §10: así cada reporte declara sus filtros con su tipo y FastAPI los valida y los documenta. Una prueba compara el conjunto de rutas del OpenAPI para que no aparezca un cuarto reporte.
2. **Sin servicio de reportes.** Un reporte es la consulta de su módulo con los filtros del PRD §5.9. Escribirla otra vez daría dos versiones de la misma cifra.
3. **RF-06 y RF-07 en un solo bloque.** El gráfico comparativo y el listado de reabastecimiento son los mismos productos con los mismos números; separarlos solo daría ocasión de que un día no coincidan.
4. **Sin biblioteca de gráficos.** Elegir una sigue siendo una decisión pendiente de la dirección (AGENTS §13.4) y los dos gráficos se resuelven con CSS y aritmética en `BigInt`, con la misma precisión que el resto de las cantidades (RN-18).
5. **La campana se consulta dentro de la sesión.** `ProveedorAlertas` se montó dentro de la ruta protegida: `GET /alertas` es privado y consultarlo antes del inicio de sesión daría un 401 en cada carga.

### Evidencia (salidas reales)

- Backend, suite completa: `1 failed, 740 passed in 360.38s`. Antes de empezar la issue, sobre la misma rama recién creada: `1 failed, 690 passed` — el mismo fallo.
- Frontend: `Test Files 50 passed (50)`, `Tests 578 passed (578)`; `npx tsc -b`, `oxlint` y `vite build` sin errores.
- Dashboard frente a PostgreSQL (CP-19): 32 activos / 18 disponibles / 10 por reabastecer / 4 agotados / 3 proveedores activos / 4 facturas confirmadas en los dos lados.
- Ciclo de alerta en el navegador sobre HER-001 (punto de reorden 5): salida de 10 und → aviso «está en su punto de reorden o por debajo» y campana 14 → 15; ajuste a 14 und → aviso «superó su punto de reorden» y campana 15 → 14. `movimiento_inventario` registró `SALIDA −10.0000` (14 → 4) y `AJUSTE +10.0000` (4 → 14).
- Reporte de variaciones: 15 filas en pantalla; `historial_costo` tiene 16 filas y 15 cumplen la condición de variación.

### Observaciones

- **Defecto pre-existente reportado, no corregido:** `tests/test_facturas_api.py::test_el_documento_se_visualiza_y_se_descarga_con_sesion` falla con `422` desde el ayudante `confirmar_ok`, por la validación monetaria del commit `f994e57` (issue 06/07). Ya fallaba antes de los cambios de esta issue y se escala a la dirección del proyecto.
- Corrección hecha durante la verificación en el navegador: en pantalla estrecha, la insignia de estado del gráfico de reorden se estiraba a todo el ancho del renglón; se colocó junto al nombre del producto.
- No se hicieron commits, push, Pull Request ni merge, y la issue no se cerró, conforme al encargo.

## 2026-12-13 — Issue 08: más gráficos en el dashboard (skill `frontend-design`, décima pasada)

**Rama:** `issue-08-dashboard-alertas-reportes` · **Pedido de la dirección del proyecto:** «en el dashboard quiero ver más gráficos importantes; utiliza la skill de frontend design para mejorar ese aspecto».

| # | Agente / herramienta | Rol (AGENTS §11) | Tarea | Resultado | Revisión humana |
|---|---|---|---|---|---|
| 1 | Claude Code (Claude Opus 5), sesión de la issue 08 | Análisis | Revisión del alcance: qué gráficos caben en RF-03 a RF-08 sin pedir datos nuevos al backend | Los dos bloques de registros recientes (RF-04) eran listas de texto; los demás ya tenían gráfico | — |
| 2 | Claude Code, misma sesión | Diseño (skill `frontend-design`, décima pasada) | Plan de dos gráficos dentro de las tarjetas existentes, revisado contra los valores por defecto del skill | Tabla de la décima pasada en `specs/interfaz.md` | Pendiente |
| 3 | Claude Code, misma sesión | Desarrollo | `FacturasRecientes`, `EjeVariaciones` y `escalaGraficos.ts` (aritmética en `BigInt`), con sus estilos; limpieza de los estilos de lista que dejaron de usarse | Sin cambios en el backend ni en la API | Pendiente |
| 4 | Claude Code, misma sesión | Pruebas / QA | 6 pruebas de la escala y 2 del dashboard; suite completa del frontend, `tsc`, `oxlint` y `vite build`; verificación en el navegador contra PostgreSQL | `51 archivos, 587 pruebas` en verde; anchos verificados contra la base | — |

### Decisiones de criterio

- **No se añadieron gráficos fuera del PRD.** Compras por mes y valor del inventario son indicadores que el PRD no pide y exigirían consultas nuevas: ampliar el alcance es decisión de la dirección (AGENTS §1, §12). Se deja planteado, no implementado.
- **Ninguna tarjeta nueva.** Los dos gráficos se dibujan dentro de «Facturas recientes» y «Variaciones de costo recientes», que ya existían: un tablero con más superficies deja de señalar lo urgente.
- **Ningún dato nuevo.** Las dos series salen de `GET /dashboard` tal como ya venía; no hay endpoint, consulta ni cálculo de negocio nuevo, y los porcentajes siguen siendo los del backend (RN-13).
- **La insignia que repetía la barra se quitó.** En las variaciones medibles, «Sube +20 %» decía lo mismo que «+20 %» junto a la barra; la insignia se reserva para «Primer costo», «Sin cambio» y «Promoción».

### Evidencia real

- `npx tsc -b`, `npm run lint` (oxlint) y `npm run build` sin errores (`✓ built in 1.39s`).
- `npm test`: `Test Files 51 passed (51)`, `Tests 587 passed (587)`.
- **Navegador (`http://127.0.0.1:8080/dashboard`) contra PostgreSQL:** las reglas de las facturas miden 5.684 %, 87.71 %, 35.736 % y 100 %, que son los totales 21.94, 338.51, 137.92 y 385.94 sobre 385.94; en `factura` esos son los cuatro `CONFIRMADA` y el borrador 0000039644 no aparece. El eje de variaciones dibuja −5.37 % a la izquierda al 50 % (la mayor de la serie), +4.92 % y +4.57 % a la derecha al 45.81 % y 42.551 %, y las dos filas de `historial_costo` sin costo anterior no dibujan barra y dicen «N/D».
- Comprobado a 375 px: el eje pasa bajo el producto a todo el ancho y no hay desbordamiento horizontal (`scrollWidth` = `clientWidth` = 375).

### Observaciones

- Sigue pendiente de la dirección la elección de biblioteca de gráficos (AGENTS §13.4). Los cuatro gráficos del tablero son CSS y `BigInt`; no se añadió ninguna dependencia.
- No se hicieron commits, push, Pull Request ni merge, y la issue no se cerró.


## 2026-12-13 — Issue 08: rediseño visual del dashboard solicitado por dirección

**Agente/herramientas:** Codex (sesión principal), skill `.agents/skills/frontend-design/SKILL.md`, PowerShell, React/TypeScript, SVG, Vitest, Docker Compose, PostgreSQL y navegador integrado. Sin subagentes.

**Tarea y resultado:** distribución de KPI, dona enlazada, reorden con prioridad y expansión de cuatro a ocho alertas recibidas, barras de entradas y evolución de costos con búsqueda real de productos y filtro de tipo. Reutilización de endpoints y escalas exactas existentes; no se modificaron servicios de negocio ni esquema. Datos de producción local exclusivamente desde PostgreSQL; dobles solo en pruebas automatizadas. Sin nuevas dependencias.

**Validación ejecutada:** `npm --prefix frontend test -- --maxWorkers=2`: 52 archivos y 594 pruebas aprobadas (44.99 s). `npm --prefix frontend run typecheck` y `npm --prefix frontend run lint`: salida correcta. `docker compose up -d --build --no-deps frontend`: compilación y recreación local correctas. Vite avisa de un bundle principal de 523.78 kB; no impide compilar. La primera ejecución amplia tuvo dos fallos: descripción del encabezado (corregida conservando el texto del módulo) y espera de Productos (pasó en la ejecución dirigida y en la suite final, sin modificar Productos).

**Evidencia real:** consulta `psql` en el servicio db: 45 productos activos, 31 disponibles, 10 por reabastecer, 4 agotados, 4 proveedores activos y 5 facturas confirmadas; entradas: 7 confirmadas, 2 canceladas y 1 pendiente de revisión. Las cifras se observaron también en el dashboard. En navegador se buscó TUBO SDR51 DREN AJE 2X20 C/D y se seleccionó su curva normal: tres registros de $4.12, $4.10 y $3.88, último porcentaje −5.37 %. Se verificó filtro REABASTECER y captura de composición. Vista móvil solicitada al navegador con ancho 390: clientWidth=375, scrollWidth=375 (sin desbordamiento horizontal); luego se restauró el tamaño original. Sesión real existente, sin escribir inventario desde las pruebas manuales.

**Revisión humana:** pendiente de la directora. El dashboard queda abierto en `http://127.0.0.1:8080/dashboard`. No se ejecutaron commits, push, PR ni merge en esta tarea, conforme a la instrucción recibida.

## 2026-12-13 — Issue 08: exportación de los reportes (RF-48) y segundo ajuste del dashboard

**Rama:** `issue-08-dashboard-alertas-reportes` · **Pedidos de la dirección del proyecto:** (1) «Incorpora la exportación de los reportes de SIRA en formatos PDF y Excel… utiliza la skill `frontend-design` para mantener la consistencia visual»; (2) «En dashboard la sección de Reabastecimiento debería mostrar los por reabastecer ya que los agotados su gráfica es igual ya que están en 0 / quita lo de evolución de costos en el dashboard / coloca una gráfica de lo que se invirtió por proveedores / quiero que el dashboard sea más visual con poco texto».

| # | Agente / herramienta | Rol (AGENTS §11) | Tarea | Resultado | Revisión humana |
|---|---|---|---|---|---|
| 1 | Claude Code (Claude Opus 5), sesión principal | Desarrollo | Exportación a PDF y Excel: `services/exportaciones`, `api/exportaciones`, `schemas/exportaciones`, segundas rutas `/exportar` sobre las mismas funciones de `api/v1/reportes.py`, y el botón único del frontend (`BotonExportar`) | Tres reportes exportables en los dos formatos, sin duplicar filtros ni consultas | Pendiente |
| 2 | Claude Code, misma sesión | Pruebas / QA | `tests/test_exportaciones_api.py` (13 pruebas: paginación, filtros, nulos, documento vacío, validaciones y sesión) y `BotonExportar.test.tsx` (7) | En verde; `pypdf` y `openpyxl` leen los documentos generados, no se da por buena una descarga sin abrirla | — |
| 3 | Claude Code, misma sesión | Desarrollo | Dashboard: alertas separadas por nivel (`alertas.vigentes(estado=…)`), `inversion_por_proveedor` en `repositories/indicadores`, retirada de «Evolución de costos» y limpieza de texto | Contrato de `GET /dashboard` actualizado; `services/dashboard` sigue sin calcular nada | Pendiente |
| 4 | Claude Code, misma sesión | Pruebas / QA | Suite completa del backend y del frontend, `tsc`, `oxlint`, `vite build`, reconstrucción de contenedores y verificación en el navegador contra PostgreSQL | Cifras del dashboard y de los documentos exportados comprobadas contra la base | — |

### Uso de las skills

- **`frontend-design`** para el botón de exportación y el ajuste del dashboard. Se mantuvo la identidad existente («albarán de almacén», `tokens.css`) en lugar de proponer una nueva: el pedido era consistencia visual. Las decisiones se razonaron en `specs/interfaz.md` (segunda revisión del dashboard y el bloque de exportación).

### Decisiones de criterio

- **Un botón, no dos.** PDF y Excel son variantes de la misma acción; dos botones en la cabecera habrían competido entre sí. Sin diálogo de confirmación: descargar no destruye nada.
- **Las rutas de exportación no son funciones nuevas.** Un segundo `@router.get(".../exportar")` sobre la misma función del reporte evita tener dos veces los filtros de cada reporte (AGENTS §5). La única diferencia es `por_pagina=None`.
- **`api/exportaciones.py` está en la capa de API, no en servicios**, porque decide columnas y celdas a partir de los esquemas de salida; cómo se ve el documento lo decide `services/exportaciones`, una sola vez para los tres.
- **Dos dependencias nuevas, justificadas por RF-48:** `reportlab` (tablas multipágina con encabezado repetido) y `openpyxl` (formatos numéricos de hoja de cálculo); `pypdf` solo para las pruebas. No se añadió biblioteca de gráficos: sigue siendo una decisión pendiente de la dirección (AGENTS §13.4).
- **Las alertas se separan por nivel en el backend, no en la pantalla.** Filtrar en el frontend una lista ya recortada a 8 habría dejado el gráfico vacío en un catálogo con muchos agotados. `alertas.vigentes` acepta ahora un `estado`: misma consulta, mismo orden, un filtro más.
- **La inversión por proveedor suma las facturas que ya se contaban.** Es `sum(factura.total)` sobre las confirmadas agrupadas por proveedor, no un cálculo nuevo: la cifra no puede discrepar del módulo de Facturas.
- **«Evolución de costos» se retiró, no se escondió.** Era una pantalla de análisis dentro del panel, con tres controles antes de ver nada. El historial completo sigue en la ficha del producto (RF-43) y en el reporte de variaciones (RF-47).

### Evidencia (salidas reales)

- Backend, suite completa: **`1 failed, 757 passed in 351.55s`**, exit 0. El único fallo es el defecto pre-existente de la validación monetaria (`test_facturas_api.py::test_el_documento_se_visualiza_y_se_descarga_con_sesion`, commit `f994e57`, issue 06/07), ya declarado en `specs/acceptance-criteria.md` y **no corregido aquí**.
- `tests/test_exportaciones_api.py` + `tests/test_arquitectura.py`: **`20 passed`**. `tests/test_dashboard_api.py`: **`18 passed`**.
- Frontend: `npm test` → **`Test Files 53 passed (53)`, `Tests 598 passed (598)`**; `npm run typecheck`, `npm run lint` y `npm run build` sin errores.
- **Navegador (`http://127.0.0.1:8080`, contenedores reconstruidos) contra PostgreSQL:**
  - Dashboard: cuatro barras de reabastecimiento, todas con `data-estado="REABASTECER"` (1 de 9 und, 2 de 10 und, 4 de 10 sco, 35 de 50 und) y ninguna en cero; las cuatro fichas de agotados (Bombillo LED 9 W, Cinta métrica 5 m, Mortero seco 40 kg, Sellador acrílico); «Inversión por proveedor» con TUBOTEC, S.A. $884.31 al 100 % y Mayoreo Ferretero, S.A. $262.21 al 29.651 %. En la base: `sum(total)` de las facturas `CONFIRMADA` por proveedor da exactamente 884.31 y 262.21, y hay 4 agotados y 10 por reabastecer.
  - Exportación: con la pestaña «Por reabastecer», la opción PDF pidió `GET /api/v1/reportes/inventario/exportar?estado_existencias=REABASTECER&formato=pdf&zona_horaria=America%2FPanama` → `200`, `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="SIRA-inventario-20261213-213748.pdf"`, `Cache-Control: no-store`. El PDF extraído trae el encabezado de SIRA, «Generado: 13/12/2026 21:37:48 (America/Panama)», «Filtros aplicados: Estado: Por reabastecer», «10 registros exportados» y sus 10 filas; el Excel, las cinco líneas de cabecera, `freeze_panes = A8`, autofiltro `A7:I17`, existencias numéricas con formato `#,##0.0000` y `N/D` donde no hay costo habitual.
  - Paginación: el reporte de inventario muestra **20 de 46** en pantalla y el Excel descargado con los mismos parámetros trae **46 filas**.

### Observaciones

- La verificación se hizo con la sesión administrativa local y **no escribió nada**: las tres rutas de exportación y `GET /dashboard` son de solo lectura.
- Los archivos descargados para comprobar el contenido quedaron en el directorio temporal de la sesión, fuera del repositorio.
- No se hicieron commits, push, Pull Request ni merge, y la issue no se cerró.

## 2026-12-13 — Issue 08: datos de demostración (fichas completas y variaciones de costo)

**Rama:** `issue-08-dashboard-alertas-reportes` · **Pedido de la dirección del proyecto:** «Quiero que me ayudes a llenar los datos como categorías, si no entran crea una nueva y arreglas si no entra en esa clasificación; todos los productos que hasta ahora tengo registrados deben tener sus datos completos, aunque sean ficticios. También inventa algunas variaciones de costos para tener más datos, pero que sean realistas, para que en el dashboard aparezcan más datos en Variaciones de costo recientes y en reportes también en la columna de variación».

| # | Agente / herramienta | Rol (AGENTS §11) | Tarea | Resultado | Revisión humana |
|---|---|---|---|---|---|
| 1 | Claude Code (Claude Opus 5), sesión principal | Análisis | Revisar qué faltaba en las 46 fichas y por dónde nace una variación de costo (`services/costos.registrar`) | 46 productos sin descripción, 20 sin categoría, 28 sin costo habitual; las variaciones solo nacen al confirmar una entrada | — |
| 2 | Claude Code, misma sesión | Desarrollo | `app/sembrar_demostracion.py` y `app/datos/demostracion.json`: fichas, 4 categorías nuevas, 12 compras y las existencias declaradas | Sembrado que escribe con los servicios de la aplicación, no en la base | Pendiente |
| 3 | Claude Code, misma sesión | Pruebas / QA | `tests/test_sembrar_demostracion.py` (57 pruebas, incluidas las 46 fichas del archivo real) y suites de catálogo, arquitectura, dashboard y reportes | En verde | — |
| 4 | Claude Code, misma sesión | Pruebas / QA | Verificación en el navegador y en PostgreSQL de lo sembrado | Cifras de pantalla iguales a las de la base | — |

### Decisiones de criterio

- **Las compras se confirman; no se escribe el costo ni las existencias.** Habría sido más corto un `INSERT` en `historial_costo`, pero entonces las cifras de pantalla no demostrarían nada: lo que se ve sale de `confirmacion.confirmar`, igual que en producción (RN-02, RN-12). Una prueba lee el archivo del sembrador y falla si aparece `HistorialCosto(`, `costo_habitual =` o `producto.existencias =`.
- **Las existencias vuelven a su cifra con una salida de almacén.** Las compras solo suman, y sumarlas habría borrado el cuadro de reabastecimiento del dashboard. La salida (RF-13) es cómo se descarga el inventario de verdad; el archivo declara el conteo que debe quedar.
- **Cuatro categorías nuevas y tres reclasificaciones.** «Adhesivos y selladores», «Fijaciones», «Jardinería y riego» y «Seguridad»; el sellador acrílico y el pegamento de PVC salieron de «Pinturas» y «Herramientas», y los clavos, de «Herramientas». La categoría del archivo manda sobre la que el producto tenía: parte del pedido era arreglar lo mal clasificado.
- **FON-005 (clavos) está desactivado y no se le compró nada.** Reactivar un producto es decisión de quien lleva el catálogo (RN-08), así que el sembrado lo enumera en su resumen en lugar de reactivarlo por su cuenta. Su ficha sí quedó completa.
- **Tres compras por producto, repartidas de septiembre a diciembre.** La primera fija el costo habitual y las dos siguientes producen la variación; siete llegan en promoción, que queda en el historial sin sustituir el costo habitual (RN-14).
- **La fecha de cada variación es la de su registro, no la de la factura.** `historial_costo.fecha` la pone el servidor al confirmar (`services/costos`), y el sembrado no la reescribe: en la base, las 135 compras sembradas se registraron el 13 de diciembre, aunque sus facturas van de septiembre a diciembre. Pendiente de la dirección si para la demostración interesa repartir también esas fechas.

### Evidencia (salidas reales)

- Sembrado: el primer intento se detuvo en la primera compra con `DatoNoValido: Ese producto no existe o está desactivado` (FON-005). Tras omitir los desactivados: **«12 compras confirmadas con 135 líneas (0 ya estaban registradas) y 45 salidas de almacén. Desactivados, así que no se les compró nada: FON-005»** (las 4 categorías y las 46 fichas las había escrito ya el intento anterior).
- Idempotencia, ejecutado dentro del contenedor tras reconstruirlo: **«0 categorías creadas, 0 fichas completadas, 0 compras confirmadas con 0 líneas (12 ya estaban registradas) y 0 salidas de almacén»**.
- PostgreSQL (`docker compose exec db psql`): `historial_costo` pasó de 29 a **164 filas**, de las cuales **162 son variaciones visibles** y **13 promociones**; **45 de 46 productos** con costo habitual (falta el desactivado); inversión por proveedor: TUBOTEC, S.A. 4139.77, Mayoreo Ferretero, S.A. 3441.85, Pinturas del Istmo (ficticio) 3128.11, Distribuidora Ficticia Andina 2446.98.
- Navegador (`http://127.0.0.1:8080`, backend reconstruido): dashboard con 45 productos activos, 26 disponibles, 15 por reabastecer, 4 agotados, 4 proveedores y 17 facturas; «Inversión por proveedor» con los cuatro proveedores y las mismas cifras de la base; «Variaciones de costo recientes» con porcentajes y una promoción. Reporte de variaciones: **162 variaciones**, con su filtro de producto y de proveedor poblado. Reporte de inventario: los 46 productos con categoría y costo habitual, y el filtro de categoría con las nueve categorías.
- Exportación con el volumen nuevo (RF-48, con la sesión administrativa por `curl`): `GET /reportes/variaciones-costo/exportar` devolvió `200` en los dos formatos; el Excel trae **162 filas de datos** y «Registros exportados: 162», y el PDF **8 páginas** con el encabezado repetido. Es la primera vez que la exportación se prueba con un reporte de varias páginas.
- Pruebas: `tests/test_sembrar_demostracion.py` → **`57 passed in 9.84s`**; `test_sembrar_catalogo.py` + `test_arquitectura.py` + `test_dashboard_api.py` + `test_reportes_api.py` → **`47 passed in 45.90s`**.
- Suite completa del backend: la primera corrida dio **`2 failed, 813 passed in 367.28s`**, con un fallo nuevo en `tests/test_inventario.py::test_reconciliacion_tras_una_secuencia_mixta` (línea 381, la aserción de que los movimientos se listan del más reciente al más antiguo). **No se reproduce**: ese test pasa solo (**`1 passed in 5.09s`**), con todo su archivo (**`40 passed in 28.12s`**) y dentro de la suite completa corrida sobre una base propia, `sira_side_test` (**`3 failed, 812 passed in 411.14s`**). No se tocó ni la prueba ni el servicio de inventario.
- Dos corridas de pytest a la vez sobre la misma base **se pisan**: repetir la suite sobre `sira_test` mientras otra sesión la usaba dio **`7 failed, 760 passed, 48 errors in 391.79s`**, con `DeadlockDetected` y `duplicate key … uq_cuenta_acceso_identificador`. El `TRUNCATE … RESTART IDENTITY` de una corrida reinicia la secuencia de `movimiento_inventario` de la otra, que es justamente lo que dejaría los identificadores fuera de orden en esa aserción. Queda como la explicación más probable del fallo de la primera corrida, no comprobada sobre aquella ejecución.
- De los 3 fallos de la corrida aislada, uno es el **defecto preexistente ya declarado** (`test_facturas_api.py::test_el_documento_se_visualiza_y_se_descarga_con_sesion`, validación monetaria del commit `f994e57`) y los otros dos (`test_entradas_api.py::test_quitar_el_producto_asociado_no_lo_vuelve_a_poner` y `test_reportes_api.py::test_el_reporte_de_facturas_no_lista_las_canceladas_salvo_que_se_pidan`) vienen de un cambio **en curso** sobre facturas canceladas y entradas que se estaba editando en el árbol de trabajo mientras corría la suite: la traza muestra el cuerpo nuevo de la prueba bajo el nombre antiguo. Ninguno procede del sembrado de demostración.

### Observaciones

- Los datos sembrados son **ficticios** y así lo dice el propio `app/datos/demostracion.json`. No provienen de facturas reales ni de un inventario real, y el README advierte de no ejecutar el sembrado sobre una instalación en uso.
- El sembrado **sí escribe** en la base de datos de desarrollo: 12 facturas confirmadas, 135 movimientos de entrada, 45 salidas y sus registros de auditoría, firmados por la cuenta administrativa.
- No se hicieron commits, push, Pull Request ni merge, y la issue no se cerró.

## 2026-12-13 — Issue 08: facturas canceladas, descuento en 0 y la asociación de productos reconocidos

**Rama:** `issue-08-dashboard-alertas-reportes` · **Pedido de la dirección del proyecto:** «En las entradas de inventario, cuando se detecta el producto que coincide con uno ya registrado, entonces no pongas "elegir": ya el sistema lo reconoce, no lo tiene que volver a confirmar el usuario; él lo podrá cambiar. Deben aparecer las facturas canceladas. Si no hay dato de descuento, colócalo en 0».

| # | Agente / herramienta | Rol (AGENTS §11) | Tarea | Resultado | Revisión humana |
|---|---|---|---|---|---|
| 1 | Claude Code (Claude Opus 5), sesión principal | Análisis | Reproducir en la aplicación en qué caso una línea reconocida sigue pidiendo «Elegir» | Entrada n.º 19, línea 7: coincidencia `EXACTA` por código del proveedor sin asociar, porque el proveedor está solo sugerido | — |
| 2 | Claude Code, misma sesión | Desarrollo | Unificar el proveedor con el que se buscan los códigos; listar las canceladas; mostrar 0 cuando no hay descuento | `entradas.proveedor_efectivo`, filtro de estado sin exclusión por omisión y tres pantallas con el descuento en 0 | Pendiente |
| 3 | Claude Code, misma sesión | Pruebas / QA | Suites de entradas, facturas, confirmación, reportes y dashboard; pruebas del frontend de entradas y facturas | En verde salvo el fallo preexistente de `test_facturas_api.py` | — |

### Decisiones de criterio

- **Asociar al consultar la revisión se probó y se descartó.** Es lo que haría falta para que una entrada ya leída deje de pedir «Elegir», pero rompe seis pruebas que fijan lo contrario: quitar el producto de una línea (`producto_id: null`) y quitar el proveedor preseleccionado son decisiones que se respetan, y una escritura en cada consulta las deshacía. Así que la asociación se queda donde estaba —al leer el documento y al elegir el proveedor— y lo que se corrigió es el criterio con el que busca: ahora mira el mismo proveedor que la pantalla de revisión, incluido el sugerido por coincidencia exacta. Para que una entrada **ya leída** aplique lo que el catálogo reconoce hoy hace falta elegir su proveedor o volver a leer el documento; distinguir «nunca se tocó» de «lo quitaron a propósito» exigiría una columna nueva y una migración, y eso no se hizo por iniciativa propia.
- **El descuento en 0 es de presentación, no del contrato de extracción.** Para la IA, un dato ausente sigue siendo `null` y nunca cero (PRD §8.1, AGENTS §5): lo que cambia es que la pantalla deja de decir «Sin dato» donde el cálculo del costo neto ya trataba la ausencia como 0 (RN-12).
- **Las canceladas se listan en el módulo y en el reporte a la vez.** CP-19 exige que el reporte de facturas y el módulo den el mismo resultado, así que el cambio es uno solo, en `repositories/facturas`. Los importes del dashboard no cambian: `repositories/indicadores` suma únicamente facturas confirmadas.

### Evidencia (salidas reales)

- Reproducción del caso, con la sesión administrativa (`GET /api/v1/entradas/19`): línea 7 «PIQUETA TRUPER…» con `tipo: EXACTA`, `sugerido: GEN-019`, `motivo: código del proveedor` y `producto: None`; en la pantalla, el botón «Elegir el producto de la línea 7».
- Intento de asociar al consultar la revisión: **`13 failed, 108 passed, 23 errors in 148.44s`**, incluidas `test_quitar_el_producto_asociado_no_lo_vuelve_a_poner` y `test_quitar_el_proveedor_preseleccionado_no_lo_vuelve_a_poner`. Se revirtió.
- Tras revertirlo: `tests/test_entradas_api.py` + `tests/test_facturas_api.py` → **`1 failed, 82 passed in 76.75s`**, y el único fallo es el preexistente `test_el_documento_se_visualiza_y_se_descarga_con_sesion` (validación monetaria, commit `f994e57`, ya declarado en `specs/acceptance-criteria.md`).
- `tests/test_reportes_api.py` + `tests/test_dashboard_api.py` → **`36 passed in 44.24s`**.
- Frontend: `npx tsc --noEmit` sin salida y `npx vitest run src/features/facturas src/features/entradas` → **`Test Files 9 passed (9)`, `Tests 122 passed (122)`**.

### Observaciones

- No se hicieron commits, push, Pull Request ni merge, y la issue no se cerró.
