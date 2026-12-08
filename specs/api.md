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

## Autenticación y sesión — issue 03 (RF-01, RF-02, RNF-02)

Sesión con estado en el servidor (decisión de la dirección, 2026-12-07, AGENTS §13.3). Tras iniciar sesión, el backend envía una cookie `sira_sesion` con estas características:

- **Contenido:** un token aleatorio de 256 bits. PostgreSQL solo guarda su hash SHA-256 (tabla `sesion`).
- **Atributos:** `HttpOnly`, `SameSite=Strict`, `Path=/api` y `Max-Age` igual a la duración máxima. Lleva `Secure` cuando `SESION_COOKIE_SEGURA=true`, que es lo que corresponde detrás de HTTPS.

**Expiración:**

- Por inactividad: 30 minutos sin peticiones autenticadas (`SESION_INACTIVIDAD_MINUTOS`).
- Por duración máxima: 8 horas desde el inicio (`SESION_DURACION_MAXIMA_HORAS`).

**CSRF (RNF-02):**

- Toda petición autenticada con método `POST`, `PUT`, `PATCH` o `DELETE` debe enviar la cabecera `X-CSRF-Token` con el `token_csrf` de la sesión. Si falta o no coincide, responde `403`.
- `SameSite=Strict` añade una segunda barrera.
- El inicio de sesión no lleva token CSRF, porque todavía no hay sesión.

### Errores

Todos los mensajes van en español y ninguno expone trazas, consultas ni secretos. El cuerpo es `{"detail": "<mensaje>"}`; los `422` añaden `errores`:

```json
{
  "detail": "Revisa los datos enviados.",
  "errores": [{ "campo": "identificador", "mensaje": "Ingresa tu usuario." }]
}
```

| Código | Cuándo | `detail` |
|---|---|---|
| `401` | Credenciales incorrectas (mismo mensaje si el usuario no existe o la cuenta está inactiva) | `Usuario o contraseña incorrectos.` |
| `401` | Petición sin sesión, con sesión revocada o expirada | `Tu sesión no es válida o expiró. Inicia sesión de nuevo.` |
| `403` | Falta el token CSRF o no coincide | `La solicitud no se pudo verificar. Recarga la página e inténtalo de nuevo.` |
| `422` | Datos con formato inválido | `Revisa los datos enviados.` + `errores` |
| `429` | Demasiados intentos fallidos. Incluye la cabecera `Retry-After` (segundos) | `Demasiados intentos fallidos. Espera N minutos e inténtalo de nuevo.` |
| `503` | Inicio de sesión sin turno para verificar la contraseña (demasiados a la vez). Incluye `Retry-After: 2` | `El servicio está ocupado. Inténtalo de nuevo en unos segundos.` |

### `POST /api/v1/sesion` — iniciar sesión (pública)

Cuerpo (`CredencialesEntrada`):

```json
{ "identificador": "admin", "contrasena": "••••••••" }
```

- `identificador`: se recortan los espacios y se compara sin distinguir mayúsculas; de 1 a 100 caracteres.
- `contrasena`: de 1 a 256 caracteres; no se recorta.

`200`: devuelve `SesionSalida` y envía la cookie.

```json
{ "identificador": "admin", "expira_en": "2026-12-07T23:00:00Z", "token_csrf": "…" }
```

- `expira_en`: el límite absoluto de la sesión, a las 8 horas.
- Errores posibles: `401`, `422`, `429` y `503`.
- Si el navegador ya traía una cookie de sesión, esa sesión anterior se revoca al iniciar la nueva (solo si el nuevo inicio tiene éxito).

**Límite de intentos:**

- Con 5 intentos fallidos en 15 minutos para el mismo identificador e IP (`INTENTOS_MAXIMOS`, `INTENTOS_VENTANA_MINUTOS`), los siguientes responden `429` sin verificar la contraseña. Esto dura hasta que el quinto fallo más reciente cumple 15 minutos.
- Un inicio correcto deja de contar los fallos anteriores.
- Los intentos bloqueados no se registran, así que no alargan el bloqueo.
- La IP es la del par directo de la conexión. A través de nginx todas las peticiones comparten la IP del proxy, por lo que en la práctica el límite actúa por identificador.

**Concurrencia (revisión de seguridad):**

- El intento se apunta como fallido en una transacción corta, con un bloqueo consultivo por identificador e IP (`pg_advisory_xact_lock`), antes de verificar la contraseña. Así, peticiones simultáneas no superan el límite.
- Argon2id se calcula sin conexión a la base ni bloqueo retenidos. Como máximo 4 verificaciones a la vez (64 MiB cada una). Una petición espera su turno como mucho 1 segundo; si no lo obtiene, responde `503` y su intento se borra, porque no se comprobó ninguna contraseña.
- Si la contraseña es correcta, una segunda transacción marca el intento como acierto y crea la sesión.

### `GET /api/v1/sesion` — sesión actual (privada)

- `200`: devuelve `SesionSalida`, con el mismo `token_csrf`, y renueva la marca de actividad (como mucho una escritura por minuto).
- `401` si no hay sesión válida.
- El frontend la usa al cargar la aplicación y para recuperar el token CSRF después de recargar la página.

### `DELETE /api/v1/sesion` — cerrar sesión (privada, requiere `X-CSRF-Token`)

- `204`: revoca la sesión en PostgreSQL (`revocada_en`) y borra la cookie. El token deja de servir aunque alguien conserve una copia de la cookie.
- `401` si no hay sesión válida.
- `403` si falta el token CSRF o no coincide.

### Endpoints públicos y privados

Las respuestas correctas de `/sesion` llevan `Cache-Control: no-store`, porque contienen el token CSRF. Las de error (`401`, `422`, `429`, `503`) no la llevan, ya que no contienen el token.

Son públicos solo `GET /api/v1/salud` (healthcheck de Docker y estado de servicios), `POST /api/v1/sesion` y la documentación OpenAPI (`/api/docs`, `/api/openapi.json`). Swagger UI solo funciona por el puerto 8000 del backend: a través de nginx (8080), la política de seguridad de contenido bloquea sus recursos externos. Todo router nuevo se incluye en el router privado de `api/v1/router.py`, que exige sesión con `Depends(requerir_sesion)`. Una prueba recorre todas las rutas de la aplicación y falla si alguna fuera de esa lista responde sin sesión.
