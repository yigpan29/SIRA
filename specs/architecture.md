# Arquitectura — SIRA

Estado: implementado hasta la **issue 01** (configuración inicial y base de datos). Este documento describe lo que existe; se actualiza en cada issue.

## Servicios (Docker Compose)

```mermaid
flowchart LR
 U[Navegador] -->|HTTP 127.0.0.1:8080| FE[frontend<br/>nginx + SPA React]
 FE -->|/api/* proxy, red interna| BE[backend<br/>FastAPI :8000]
 BE -->|SQLAlchemy / psycopg| DB[(db<br/>PostgreSQL 17)]
 BE -->|lectura/escritura| VOL[(volumen archivos)]
 DB --- PG[(volumen pgdata)]
 BE -.->|HTTP streamable /mcp<br/>desde la issue 05| MCP[mcp<br/>servidor MCP :8001]
 MCP -.->|desde la issue 05| AI[OpenAI API]
```

| Servicio | Imagen / base | Responsabilidad | Red |
|---|---|---|---|
| `frontend` | `node:22-alpine` (compilación) → `nginx:1.29-alpine` | Sirve la SPA y reenvía `/api/` a `backend:8000` | Publica `127.0.0.1:8080` |
| `backend` | `python:3.12-slim` | API REST, reglas de negocio, migraciones al arrancar | Publica `127.0.0.1:8000` |
| `db` | `postgres:17-alpine` | Persistencia, transacciones y restricciones | Publica `127.0.0.1:5433` (psql y pruebas) |
| `mcp` | `python:3.12-slim` | Herramienta `procesar_factura` (issue 05) | Sin puertos publicados |

### Decisiones aprobadas por la dirección del proyecto (2026-12-07)

- **Transporte MCP** (AGENTS §13.2): servicio propio de Docker Compose con transporte HTTP streamable en `http://mcp:8001/mcp`. El backend es el único cliente. El servidor acepta solo las cabeceras `Host` `mcp:8001`, `localhost:8001` y `127.0.0.1:8001` (protección contra DNS rebinding del SDK).
- **Precisión decimal** (AGENTS §13.5): ver [data-model.md](data-model.md#tipos-y-precisión).

### Decisiones técnicas de la issue 01

- **Frontend en contenedor:** compilación estática servida por nginx en lugar del servidor de desarrollo de Vite, para que el contenedor se parezca al despliegue real. nginx resuelve `backend` con el DNS interno de Docker (`resolver 127.0.0.11`), así que tolera que el backend se recree con otra IP, y corta en 5 s si el backend no responde (502 en lugar de esperar 60 s).
- **Migraciones al arrancar:** el contenedor del backend ejecuta `alembic upgrade head` antes de `uvicorn`. Si la migración falla, la API no arranca.
- **Usuarios sin privilegios:** backend y MCP se ejecutan con el usuario `sira` (uid 1000), y el directorio de archivos le pertenece.
- **Puertos solo en 127.0.0.1:** ningún servicio se expone fuera del equipo local.
- **MCP sin acceso a datos:** el contenedor `mcp` no recibe credenciales de PostgreSQL ni monta el volumen de archivos. Además, está en una red distinta a la de PostgreSQL (PRD §8).
- **Redes aisladas:** `datos` (db y backend), `ia` (backend y mcp), `web` (frontend y backend). Verificado: desde `mcp` y `frontend`, el nombre `db` no es alcanzable.
- **Conexión a PostgreSQL:** el backend recibe `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER` y `POSTGRES_PASSWORD` y arma la URL con `sqlalchemy.URL.create`, de modo que la contraseña admite cualquier carácter. `DATABASE_URL`, si existe, tiene prioridad (la usan las pruebas). El tiempo máximo de conexión es de 3 s, para que `/salud` no quede colgado.

## Backend

```text
backend/
├── alembic.ini                 # sin URL; se toma de DATABASE_URL
├── app/
│   ├── main.py                 # app FastAPI, OpenAPI en /api/docs
│   ├── core/config.py          # configuración por variables de entorno (pydantic-settings)
│   ├── db/base.py              # Base declarativa, convención de nombres, tipos decimales
│   ├── db/session.py           # engine y sesión por petición
│   ├── models/                 # una entidad por archivo (PRD §9)
│   ├── schemas/                # contratos Pydantic
│   ├── api/v1/                 # routers bajo /api/v1
│   ├── repositories/, services/  # vacíos hasta la issue 04
│   └── migrations/             # Alembic
└── tests/                      # pytest contra PostgreSQL real
```

- **Dependencias de ejecución:** FastAPI, Uvicorn, Pydantic, pydantic-settings, SQLAlchemy 2.1, psycopg 3, Alembic.
- **Convención de nombres de restricciones:** `pk_<tabla>`, `fk_<tabla>_<columna>_<tabla_ref>`, `uq_<tabla>_<columnas>`, `ck_<tabla>_<nombre>`, `ix_<tabla>_<columna>`. Así las migraciones son deterministas y los errores de integridad se pueden identificar por nombre.
- **Configuración:** solo por variables de entorno (`POSTGRES_*` o `DATABASE_URL`, `ARCHIVOS_DIR`), sin leer archivos `.env` desde el backend.

## Frontend

```text
frontend/src/
├── api/cliente.ts   # fetch con prefijo /api/v1 y errores en español (ErrorApi)
├── api/salud.ts     # consulta del endpoint de salud
├── types/salud.ts   # refleja el esquema Pydantic EstadoSalud
├── App.tsx          # pantalla temporal "Estado de los servicios" (se reemplaza en la issue 02)
└── index.css
```

Pendiente para la issue 05: nginx limita el cuerpo de las peticiones a 1 MB por defecto. Para admitir facturas de 20 MB (RNF-04) habrá que configurar `client_max_body_size` al implementar la carga de archivos.

TypeScript con `strict: true`, lint con oxlint (plantilla oficial de Vite). Bibliotecas de ruteo, consultas y gráficos: pendientes (AGENTS §13.4, issue 02).

## Servidor MCP

`mcp-server/app/server.py` crea un `MCPServer` (SDK `mcp` 2.x) llamado `sira-mcp`, con un endpoint `/salud` para el healthcheck. **Aún no registra herramientas.** `procesar_factura` y la integración con OpenAI corresponden a la issue 05.
