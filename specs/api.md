# API REST — SIRA

Prefijo `/api/v1`. Documentación OpenAPI generada por FastAPI en `/api/docs` (JSON en `/api/openapi.json`). Este documento recoge los contratos **implementados**; la lista completa de rutas previstas está en PRD §10.

## Implementado

### `GET /api/v1/salud` — issue 01

Verifica la comunicación del backend con PostgreSQL y con el volumen de archivos. Es pública (no expone datos de negocio). La usan el healthcheck de Docker Compose y la pantalla de estado del frontend.

Respuesta (`EstadoSalud`, `backend/app/schemas/salud.py`):

```json
{
  "estado": "ok",
  "base_datos": "ok",
  "revision_migracion": "c22c215cf9d6",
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
