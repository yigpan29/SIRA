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
