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
