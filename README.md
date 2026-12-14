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

   Edite `.env` y complete `POSTGRES_PASSWORD` y `SIRA_ADMIN_CONTRASENA` (contraseña de la cuenta administrativa, mínimo 8 caracteres). `.env` no se versiona.

2. Construya y levante los servicios:

   ```powershell
   docker compose up -d --build --wait
   ```

   Antes de arrancar, el backend ejecuta `alembic upgrade head`, que crea o actualiza el esquema. Después ejecuta `python -m app.sembrar_cuenta`, que crea la cuenta administrativa o la actualiza si cambiaron sus variables. La contraseña se guarda solo como hash Argon2id. Si cambia la contraseña en `.env` y vuelve a levantar el backend, las sesiones abiertas se cierran.

3. Abra <http://127.0.0.1:8080> e inicie sesión con `SIRA_ADMIN_IDENTIFICADOR` (por defecto `admin`) y `SIRA_ADMIN_CONTRASENA`. Todas las pantallas exigen sesión. La sesión expira tras 30 minutos sin actividad o a las 8 horas, y "Cerrar sesión" la invalida en el servidor. Tras 5 intentos fallidos en 15 minutos, el inicio de sesión queda bloqueado durante 15 minutos.

   No hay registro público ni gestión de usuarios: el sistema tiene una única cuenta preconfigurada (PRD §3).

4. **Opcional — catálogo inicial.** Siembra las unidades, categorías, proveedores y productos del archivo `backend/app/datos/catalogo_inicial.json`, tomados de facturas reales de los proveedores:

   ```powershell
   docker compose exec backend python -m app.sembrar_catalogo
   ```

   Se puede repetir sin miedo: lo que ya existe se deja como está. No crea existencias ni costos —eso solo ocurre al confirmar una entrada— y sirve para que la lectura con IA reconozca el producto por el código del proveedor (RF-23) en lugar de proponerlo todo como nuevo. Para otro negocio, edite ese archivo y vuelva a ejecutarlo.

5. **Opcional — datos de demostración.** Completa la ficha de cada producto ya registrado (descripción, categoría y punto de reorden) y registra un historial de compras ficticias, para que el dashboard y los reportes tengan datos que mostrar:

   ```powershell
   docker compose exec backend python -m app.sembrar_demostracion
   ```

   Los datos están en `backend/app/datos/demostracion.json` y son inventados: no provienen de facturas ni de un inventario reales. Las compras se registran como entradas manuales y se confirman, así que las existencias, los costos habituales y las variaciones las calculan los mismos servicios que usa la aplicación. Se puede repetir: una factura ya registrada para ese proveedor se omite. **No lo ejecute sobre una instalación en uso**: escribiría compras y salidas ficticias en el inventario real.

Otros accesos:

- Documentación OpenAPI: <http://127.0.0.1:8000/api/docs> (solo por el puerto 8000: la política de seguridad de contenido de nginx, en el 8080, bloquea los recursos externos de Swagger UI)
- Verificación de salud: <http://127.0.0.1:8000/api/v1/salud>

### Variables de entorno

| Variable | Uso |
|---|---|
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Base de datos. La contraseña es obligatoria y admite cualquier carácter, porque el backend construye la URL de conexión a partir de las partes |
| `POSTGRES_PUERTO_HOST` | Puerto local para `psql` y pruebas (por defecto 5433) |
| `BACKEND_PUERTO_HOST`, `FRONTEND_PUERTO_HOST` | Puertos locales del backend (8000) y del frontend (8080) |
| `SIRA_ADMIN_IDENTIFICADOR`, `SIRA_ADMIN_CONTRASENA` | Cuenta administrativa preconfigurada. La contraseña es obligatoria, con un mínimo de 8 caracteres |
| `SESION_INACTIVIDAD_MINUTOS`, `SESION_DURACION_MAXIMA_HORAS` | Expiración de la sesión (30 min y 8 h por defecto) |
| `SESION_COOKIE_SEGURA` | `true` detrás de HTTPS; `false` para `http://127.0.0.1` |
| `INTENTOS_MAXIMOS`, `INTENTOS_VENTANA_MINUTOS` | Límite de intentos fallidos de inicio de sesión (5 en 15 min por defecto) |
| `ARCHIVO_MAXIMO_MB` | Tamaño máximo de una factura cargada (20 MB por defecto; el MCP no acepta más de 25) |
| `MCP_URL`, `MCP_TIMEOUT_SEGUNDOS` | Dirección del servidor MCP y tiempo máximo de una lectura, desde el backend |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | **Solo** para el servicio `mcp`. Sin cualquiera de las dos no se intenta ninguna llamada: el backend responde `503` con un mensaje claro y no se genera costo |
| `OPENAI_BASE_URL`, `OPENAI_TIMEOUT_SEGUNDOS`, `OPENAI_MAXIMO_TOKENS_SALIDA`, `OPENAI_REINTENTOS` | Ajustes de la llamada a OpenAI. Cada intento se paga: el reintento automático es 1 y solo ante fallos pasajeros. El tope de tokens incluye los del razonamiento, no solo el JSON |
| `OPENAI_ESFUERZO_RAZONAMIENTO` | Cuánto se detiene el modelo a comprobar la tabla: `minimal`, `low`, `medium` (por omisión) o `high`. Vacío o con otro valor, el parámetro no se envía, para modelos que no lo admiten |

> **Cuidado con las variables del sistema.** Docker Compose da prioridad a las variables del entorno sobre las de `.env`. Si tienes un `OPENAI_API_KEY` definido en Windows, ese es el que usará el contenedor, aunque `.env` tenga otro. Para comprobar cuál llegó:
>
> ```powershell
> docker compose exec mcp python -c "import os; k=os.environ['OPENAI_API_KEY']; print(len(k), k[-4:])"
> ```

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

### Facturas de prueba

`tests/facturas/` tiene facturas **ficticias** (PDF, PNG, JPG y un PDF deliberadamente ilegible) que usan las pruebas y sirven para probar la carga a mano. Se generan con `tests/facturas/generar.py`, que no es una dependencia del proyecto.

Ninguna prueba automática llama a OpenAI: el extractor se sustituye por un doble. La lectura real se comprueba aparte, cargando una de esas facturas desde el navegador y pulsando **Leer con IA**.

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
