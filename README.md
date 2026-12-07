# SIRA — Sistema de Inventario y Registro Automatizado

Aplicación web para automatizar las entradas de inventario a partir de facturas de proveedores, con revisión humana obligatoria antes de modificar existencias o costos.

- Requisitos: [`PRD_SIRA.md`](PRD_SIRA.md) (fuente única)
- Reglas de desarrollo: [`AGENTS.md`](AGENTS.md)
- Especificaciones: [`specs/`](specs/)
- Cambios: [`CHANGELOG.md`](CHANGELOG.md) · Registro de desarrollo asistido por IA: [`AI_DEVELOPMENT_LOG.md`](AI_DEVELOPMENT_LOG.md)

> **Estado:** issue 01 (configuración inicial y base de datos). Ya están el esqueleto de los cuatro servicios, el modelo de datos completo y las migraciones. Los módulos funcionales llegan en las issues 02 a 10.

## Servicios

| Servicio | Tecnología | Puerto en el host | Función |
|---|---|---|---|
| `frontend` | React + TypeScript + Vite, servido por nginx | `127.0.0.1:8080` | Interfaz web; nginx reenvía `/api` al backend |
| `backend` | Python 3.12 + FastAPI + SQLAlchemy + Alembic | `127.0.0.1:8000` | API REST; aplica las migraciones al arrancar |
| `db` | PostgreSQL 17 | `127.0.0.1:5433` | Fuente de verdad |
| `mcp` | Servidor MCP (Python, HTTP streamable) | sin publicar | Solo lo usa el backend por la red interna; no accede a la base de datos |

Volúmenes persistentes: `pgdata` (datos de PostgreSQL) y `archivos` (documentos originales de factura, privado del backend).

## Requisitos previos

- Docker Desktop (o Docker Engine) con Docker Compose v2.
- Solo para desarrollo y pruebas fuera de contenedores: Python 3.12 y Node.js 22.

## Instalación y ejecución

1. Cree el archivo de variables a partir del ejemplo y defina una contraseña de PostgreSQL propia:

   ```powershell
   Copy-Item .env.example .env
   ```

   Edite `.env` y complete `POSTGRES_PASSWORD`. `.env` no se versiona.

2. Construya y levante los servicios:

   ```powershell
   docker compose up -d --build --wait
   ```

   El backend ejecuta `alembic upgrade head` antes de arrancar, así que el esquema queda creado o actualizado.

3. Abra <http://127.0.0.1:8080>. La pantalla **Estado de los servicios** muestra la conexión real con el backend, PostgreSQL y el almacenamiento de archivos, y la versión del esquema aplicada.

Otros accesos:

- Documentación OpenAPI: <http://127.0.0.1:8000/api/docs>
- Verificación de salud: <http://127.0.0.1:8000/api/v1/salud>

### Variables de entorno

| Variable | Uso |
|---|---|
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Base de datos. La contraseña es obligatoria y admite cualquier carácter, porque el backend construye la URL de conexión a partir de las partes |
| `POSTGRES_PUERTO_HOST` | Puerto local para `psql` y pruebas (por defecto 5433) |
| `BACKEND_PUERTO_HOST`, `FRONTEND_PUERTO_HOST` | Puertos locales del backend (8000) y del frontend (8080) |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Solo para el servicio `mcp`; se usan a partir de la issue 05 |

Todos los puertos se publican únicamente en `127.0.0.1`. Los servicios se reparten en tres redes internas: `datos` (db y backend), `ia` (backend y mcp) y `web` (frontend y backend). Así, el MCP y el frontend no pueden alcanzar PostgreSQL.

## Operación habitual

```powershell
docker compose ps
```

```powershell
docker compose logs -f backend
```

```powershell
docker compose down
```

`docker compose down` conserva los volúmenes. **`docker compose down -v` elimina los datos y los archivos de forma permanente.**

Consultar PostgreSQL:

```powershell
docker compose exec db psql -U sira -d sira
```

## Migraciones

Toda la estructura nace de migraciones Alembic versionadas en `backend/app/migrations/versions/`. Procedimiento para crear una: [`skills/crear-migracion.md`](skills/crear-migracion.md).

## Pruebas

Las pruebas del backend se ejecutan contra PostgreSQL real, en una base separada `sira_test` que se crea sola y se reinicia en cada ejecución. Por seguridad, las pruebas se niegan a ejecutarse si el nombre de la base no termina en `_test`.

```powershell
cd backend; python -m venv .venv; .\.venv\Scripts\pip install -r requirements-dev.txt
```

```powershell
$env:TEST_DATABASE_URL = "postgresql+psycopg://sira:<contraseña>@127.0.0.1:5433/sira_test"; .\.venv\Scripts\python -m pytest
```

En `TEST_DATABASE_URL`, los caracteres especiales de la contraseña (`@ : / # % ?`) deben ir codificados para URL (por ejemplo, `@` → `%40`).

Servidor MCP (sin base de datos):

```powershell
cd mcp-server; python -m venv .venv; .\.venv\Scripts\pip install -r requirements-dev.txt; .\.venv\Scripts\python -m pytest
```

Frontend (pruebas de componentes y navegación con Vitest, tipado estricto, lint y compilación):

```powershell
cd frontend; npm ci; npm test; npm run typecheck; npm run lint; npm run build
```

Desarrollo del frontend con recarga en caliente (usa el backend publicado en el puerto 8000):

```powershell
cd frontend; npm run dev
```

Solo en desarrollo, `http://localhost:5173/desarrollo/componentes` muestra el catálogo de componentes reutilizables con datos de demostración. Esa ruta no existe en la compilación de producción. El diseño de la interfaz está documentado en [`specs/interfaz.md`](specs/interfaz.md).

## Respaldo y restauración

Los datos de PostgreSQL y los archivos de factura se respaldan **juntos** para que no queden documentos huérfanos (RNF-11). El procedimiento completo se documenta en la issue 10; mientras tanto:

```powershell
docker compose exec -T db pg_dump -U sira -d sira -Fc -f /tmp/respaldo_sira.dump; docker compose cp db:/tmp/respaldo_sira.dump .
```

```powershell
docker run --rm -v sira_archivos:/datos -v ${PWD}:/respaldo alpine tar czf /respaldo/respaldo_archivos.tgz -C /datos .
```

## Estructura del repositorio

```text
├── backend/        FastAPI, modelos SQLAlchemy, migraciones Alembic, pruebas
├── frontend/       React + TypeScript (Vite), nginx
├── mcp-server/     Servidor MCP (herramienta procesar_factura a partir de la issue 05)
├── specs/          Especificaciones del sistema tal como está implementado
├── skills/         Procedimientos reutilizables de desarrollo
└── docker-compose.yml
```
