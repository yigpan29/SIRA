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

Las pruebas automatizadas del frontend (componentes) se definen en la issue 02, según AGENTS §10.
