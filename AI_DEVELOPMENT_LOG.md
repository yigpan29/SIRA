# AI Development Log — SIRA

Registro del desarrollo asistido por IA (PRD §15, AGENTS §9 y §11). Cada entrada refleja lo que ocurrió realmente; no hay atribuciones ficticias. La evidencia detallada está en `specs/acceptance-criteria.md`.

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
