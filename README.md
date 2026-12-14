# SIRA — Sistema de Inventario y Registro Automatizado

Aplicación web para automatizar las entradas de inventario a partir de facturas de proveedores, con revisión humana obligatoria antes de modificar existencias o costos.

- Requisitos: [`PRD_SIRA.md`](PRD_SIRA.md) (fuente única)
- Reglas de desarrollo: [`AGENTS.md`](AGENTS.md)
- Especificaciones: [`specs/`](specs/)
- Cambios: [`CHANGELOG.md`](CHANGELOG.md) · Registro de desarrollo asistido por IA: [`AI_DEVELOPMENT_LOG.md`](AI_DEVELOPMENT_LOG.md)
- Interacciones y decisiones históricas de IA: [`ai-log.md`](ai-log.md)

> **Estado:** módulos de las issues 01–09 implementados; documentación inicial de la issue 10 registrada en `c8676ed`, con ajustes posteriores pendientes de revisión y commit manual. RF-35 (reversión de entradas) no está implementado. Arquitectura y diagrama final: [specs/architecture.md](specs/architecture.md). Resultados, trazabilidad, discrepancias normativas y demostración: [specs/entrega.md](specs/entrega.md).

## Consultar reportes

En Reportes hay cuatro pestañas independientes: **Inventario**, **Entradas de inventario**, **Facturas** y **Variaciones de costos**. Entradas incluye todos los estados y ambos orígenes, manual y por factura; permite filtrar por proveedor, producto, estado, origen y fecha de registro. Facturas muestra solo documentos confirmados o revertidos, con filtros de proveedor, producto y fecha del documento. Tener número de factura basta para conservar una captura manual en Facturas, aunque no tenga adjunto; las entradas sin factura solo se consultan como entradas.

Cada pestaña conserva el diseño de tablas, filtros y paginación. **Exportar** permite descargar PDF o Excel con todas las filas que cumplen los filtros, sin limitarse a la página visible.

## Servicios

| Servicio | Tecnología | Puerto en el host | Función |
|---|---|---|---|
| `frontend` | React + TypeScript + Vite, servido por nginx | `127.0.0.1:8080` | Interfaz web; nginx reenvía `/api` al backend |
| `backend` | Python 3.12 + FastAPI + SQLAlchemy + Alembic | `127.0.0.1:8000` | API REST; aplica las migraciones al arrancar |
| `db` | PostgreSQL 17 | `127.0.0.1:5433` | Fuente de verdad |
| `mcp` | Servidor MCP (Python, HTTP streamable) | sin publicar | Solo lo usa el backend por la red interna; no accede a la base de datos |

Volúmenes persistentes: `pgdata` (datos de PostgreSQL) y `archivos` (documentos originales de factura, privado del backend).

## Requisitos previos

- Git y Docker Desktop en ejecución (o Docker Engine con Docker Compose v2).
- Solo para desarrollo y pruebas fuera de contenedores: Python 3.12 y Node.js 22.

## Instalación y ejecución

Desde PowerShell, obtener el repositorio y entrar en su raíz:

```powershell
git clone https://github.com/yigpan29/SIRA.git
Set-Location SIRA
```

1. Cree el archivo de variables a partir del ejemplo y defina una contraseña de PostgreSQL propia:

   ```powershell
   Copy-Item .env.example .env
   ```

   Edite `.env` y complete `POSTGRES_PASSWORD` y `SIRA_ADMIN_CONTRASENA` (contraseña de la cuenta administrativa, mínimo 8 caracteres). `.env` no se versiona. Si un valor contiene `$`, use comillas simples en `.env` para evitar interpolación de Compose. Puede validar sin mostrar secretos con `docker compose config --quiet`.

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
| `OPENAI_ESFUERZO_RAZONAMIENTO` | `minimal`, `low`, `medium` o `high`. `.env.example` propone `medium`; si se omite, Compose y el código usan `low`. Vacío o con otro valor, el parámetro no se envía |

Docker Compose da prioridad al entorno del equipo sobre `.env`. No comparta claves ni
salidas completas de `docker compose config`. El modelo del ejemplo corresponde a la
integración histórica: verificar disponibilidad y presupuesto antes de una lectura
real. La extracción requiere internet y acción explícita; no se consume API al arrancar.
Sin OpenAI, los módulos locales y el registro manual siguen funcionando.

Una acción «Leer con IA» puede provocar una segunda lectura selectiva si el backend
detecta inconsistencias monetarias, además de los reintentos transitorios del MCP.
Esto puede añadir consumo; su conformidad con RNF-13 está pendiente de decisión de
dirección. Las discrepancias y la clasificación propuesta por descuento se describen
en [reglas de negocio](specs/business-rules.md).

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

Para aplicar variables nuevas, recree el servicio con `docker compose up -d`;
`restart` no actualiza su entorno. Si falla el arranque, revise variables obligatorias,
puertos ocupados y logs de migración. Si falla IA, revise MCP y continúe manualmente.

Consultar PostgreSQL:

```powershell
docker compose exec db psql -U sira -d sira
```

## Migraciones

Toda la estructura nace de migraciones Alembic versionadas en `backend/app/migrations/versions/`. Procedimiento para crear una: [`skills/crear-migracion.md`](skills/crear-migracion.md).

## Pruebas

Las pruebas del backend se ejecutan contra PostgreSQL real, en una base separada `sira_test` que se crea sola y se reinicia en cada ejecución. Por seguridad, las pruebas se niegan a ejecutarse si el nombre de la base no termina en `_test`. No use la base de la aplicación ni ejecute dos suites contra la misma base de pruebas.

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
cd frontend; npm ci; npm test -- --maxWorkers=1; npm run typecheck; npm run lint; npm run build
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

Los datos de PostgreSQL y los archivos de factura se respaldan **juntos** para que no
queden documentos huérfanos (RNF-11). Ejemplo con base y usuario `sira`; sustituirlos
si se configuraron otros nombres. Detener escritores durante el corte y evitar otras
escrituras administrativas. Los respaldos y el entorno contienen datos privados:
guardarlos fuera del repositorio, con acceso restringido.

```powershell
$siraRespaldo = Join-Path $env:USERPROFILE ('SIRA-respaldo-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $siraRespaldo | Out-Null
docker compose stop frontend backend
try {
    docker compose exec -T db pg_dump -U sira -d sira -Fc -f /tmp/sira.dump
    if ($LASTEXITCODE -ne 0) { throw 'Falló pg_dump' }
    docker compose cp db:/tmp/sira.dump "$siraRespaldo/sira.dump"
    if ($LASTEXITCODE -ne 0) { throw 'Falló la copia' }
    docker compose run --rm --no-deps --user 0 --volume "${siraRespaldo}:/respaldo" --entrypoint tar backend -czf /respaldo/archivos.tgz -C /var/lib/sira/archivos .
    if ($LASTEXITCODE -ne 0) { throw 'Falló el respaldo de archivos' }
} finally {
    docker compose start backend frontend
}
```

Conservar versión de código, revisión Alembic y `.env` de forma privada. Para restaurar
sin sobrescribir la instalación actual, usar un **proyecto Docker nuevo**, con base vacía:

```powershell
Copy-Item .env .env.restauracion
```

En `.env.restauracion`, cambiar puertos a 5434 / 8002 / 8082 y conservar las credenciales
del respaldo. No versionar ese archivo. Con `$siraRespaldo` apuntando al corte elegido:

```powershell
docker compose -p sira_restaurada --env-file .env.restauracion up -d --wait db
docker compose -p sira_restaurada --env-file .env.restauracion cp "$siraRespaldo/sira.dump" db:/tmp/sira.dump
docker compose -p sira_restaurada --env-file .env.restauracion exec -T db pg_restore -U sira -d sira --no-owner --exit-on-error /tmp/sira.dump
docker compose -p sira_restaurada --env-file .env.restauracion run --rm --no-deps --user 0 --volume "${siraRespaldo}:/respaldo:ro" --entrypoint tar backend -xzf /respaldo/archivos.tgz -C /var/lib/sira/archivos .
docker compose -p sira_restaurada --env-file .env.restauracion up -d --build --wait
```

Detenerse ante cualquier error, antes de iniciar backend. Usar el código del corte y
verificar salud, revisión Alembic, conteos, conciliación de inventario y apertura de
documentos con sesión en el puerto 8082. La restauración de SQL y archivos en destinos
aislados tiene evidencia en [entrega](specs/entrega.md); no se declara validado el
arranque completo de una segunda instalación sin haberlo ejecutado.

## Estructura del repositorio

```text
├── backend/        FastAPI, modelos SQLAlchemy, migraciones Alembic, pruebas
├── frontend/       React + TypeScript (Vite), nginx
├── mcp-server/     Servidor MCP y herramienta procesar_factura
├── specs/          Especificaciones del sistema tal como está implementado
├── skills/         Procedimientos reutilizables de desarrollo
└── docker-compose.yml
```
