# Arquitectura final — SIRA

Corte de la issue 10: 13 de diciembre de 2026, código `9c95e8a`.
Fuentes: Docker Compose, código, migraciones y prueba de dependencias.
Revisión aplicada con la skill `architecture-patterns`; no se modifica código en esta issue.

## Componentes y despliegue local

```mermaid
flowchart LR
 U[Usuario / navegador] <-->|HTTP local| F
 subgraph LOCAL[Docker Compose — equipo local]
  F[Frontend web<br/>React + TypeScript / nginx]
  B[Backend<br/>FastAPI / Python]
  D[(PostgreSQL 17)]
  M[Servidor MCP<br/>procesar_factura]
  A[(Volumen privado archivos)]
  P[(Volumen pgdata)]
  F <-->|API REST / JSON<br/>proxy nginx| B
  B <-->|SQLAlchemy / psycopg| D
  B <-->|HTTP Streamable /mcp| M
  B <-->|Documentos originales| A
  D --- P
 end
 M <-->|PDF o imagen / datos extraídos| O[OpenAI API — externa]
 G[GitHub — control de versiones] -.->|Código y revisión| LOCAL
```

El diagrama inicial que conectaba backend y OpenAI directamente queda sustituido por
este flujo con MCP. GitHub participa en el desarrollo; no interviene al registrar
mercancía. La aplicación y sus volúmenes permanecen locales; la lectura con IA envía
el documento a OpenAI y requiere internet. El resto del sistema funciona sin OpenAI.

| Servicio | Ejecución | Exposición local por omisión | Redes |
|---|---|---|---|
| frontend | Build Node 22, React/TypeScript/Vite; nginx 1.29 | 127.0.0.1:8080 | web |
| backend | Python 3.12, FastAPI, SQLAlchemy, Alembic | 127.0.0.1:8000 | web, datos, ia |
| db | PostgreSQL 17 | 127.0.0.1:5433 | datos |
| mcp | Python 3.12, SDK MCP, HTTP Streamable en :8001/mcp | Sin puerto publicado | ia |

Las redes separan al frontend y al MCP de PostgreSQL. Solo el backend monta `archivos`;
solo PostgreSQL monta `pgdata`. MCP recibe el documento por la herramienta, sin ruta
al volumen ni credenciales de base de datos. En Compose la clave de OpenAI se inyecta
únicamente en `mcp`. Backend y MCP se ejecutan con usuario `sira` sin privilegios.

nginx sirve la SPA, resuelve las rutas del frontend y reenvía `/api/` al backend con
DNS interno de Docker. El límite del proxy es 25 MB y su espera de lectura 200 s;
el backend valida el documento (20 MB por omisión) y limita la espera MCP a 180 s.
El tiempo de espera OpenAI predeterminado es 150 s por intento, con un reintento
transitorio como máximo. Estos tiempos no garantizan que dos intentos completos
quepan en la espera del backend. Los errores externos se traducen a mensajes manejados.

## Capas y dependencias

```mermaid
flowchart LR
 API[api/v1 — HTTP] --> S[services — reglas y transacciones]
 S --> R[repositories — consultas reutilizables]
 S --> ORM[models — SQLAlchemy]
 R --> ORM
 ORM --> DB[db — sesión y base declarativa]
 API --> C[schemas — contratos Pydantic]
 S --> C
 S --> PORT[ExtractorFacturas — Protocol]
 AD[ExtractorMCP — adaptador] --> PORT
 AD --> MCP[Cliente MCP]
```

Se aplica arquitectura **en capas**, con puerto y adaptador en la frontera de IA.
No se declara Clean Architecture estricta: los servicios usan Session y modelos
SQLAlchemy, y algunas consultas viven directamente en servicios. No existe un
dominio puro separado del ORM ni repositorios abstractos para toda la persistencia.
Esto preserva las restricciones y transacciones PostgreSQL requeridas por el PRD.

| Capa | Responsabilidad y regla comprobada |
|---|---|
| api/v1 | Validación HTTP, sesión, traducción de errores y presentación |
| services | Reglas y orquestación; sin importar FastAPI, Starlette ni routers |
| repositories | Consultas; sin importar servicios, schemas ni capa HTTP |
| schemas | Contratos Pydantic; sin ORM ni persistencia |
| models | Tablas, relaciones y restricciones; sin servicios ni API |
| db / core | Conexiones, configuración y seguridad; sin capas superiores |

`models/enums.py` contiene enumerados Python compartidos. `test_arquitectura.py`
verifica las prohibiciones por AST y esa excepción. Las reglas de cálculo tienen
pruebas puras; las operaciones transaccionales se prueban contra PostgreSQL real.
No se sustituyen bloqueos e índices por dobles en memoria para esas pruebas.

## Operaciones y fronteras de consistencia

- **Inventario:** `inventario.asentar` bloquea producto, escribe movimiento, saldo y
  auditoría. La transacción la confirma el servicio que orquesta la operación.
- **Costos:** `costos.py` centraliza conversión, neto, diferencias y registro del costo
  normal/promocional. Una promoción no reemplaza el costo habitual.
- **Entrada:** la confirmación bloquea su fila; crea las altas propuestas y registra
  factura, movimientos, costos y auditoría de forma atómica e idempotente.
- **Reorden:** `reorden.py` produce la función Python y condiciones SQL contrastadas
  en pruebas. Dashboard, campana y reportes consultan esa misma regla; sin alertas
  persistidas ni trabajos programados.
- **Auditoría:** escritura en la transacción de negocio; consulta paginada y detalle.
  Un disparador rechaza UPDATE/DELETE, pero no acciones administrativas de estructura.
- **Archivos:** nombres internos seguros, validación de contenido/extensión/tamaño,
  acceso autenticado y compensación de archivos ante fallos. Requieren respaldo
  coordinado con PostgreSQL; no son parte de una transacción SQL por sí mismos.

La extracción atraviesa `ExtractorFacturas` → `ExtractorMCP` → herramienta MCP →
OpenAI Responses. La respuesta se valida con Pydantic. PDF se envía como `input_file`
e imagen como `input_image`, sin conversión local del PDF. Los dobles de prueba
permiten verificar fallos y contratos sin consumo real de API.

La transcripción incluye evidencia monetaria. `services/validacion_monetaria.py`
calcula y contrasta precios, descuentos e importes con `Decimal`; las inconsistencias
bloquean la confirmación hasta corregirse o registrar la revisión manual admitida.
El rastro conserva lecturas anteriores y las cifras revisadas.

El código actual puede hacer una segunda llamada selectiva dentro de la acción de
procesar si detecta líneas inconsistentes. Esto debe contrastarse con RNF-13 y
AGENTS §5, que prohíben reprocesos automáticos: es una discrepancia pendiente de
decisión de dirección, no una excepción aprobada por este documento.

## Sesión y frontend

Cuenta administrativa única sembrada desde entorno; contraseña Argon2id. La cookie
contiene un token cuya huella se guarda en `sesion`. Hay CSRF en escrituras, revocación
al salir y caducidad por inactividad/duración máxima. Los routers privados comparten
`requerir_sesion`; salud e inicio de sesión son públicos.

React Router protege navegación; el cliente HTTP nativo se centraliza en `api/`.
Los tipos reflejan contratos backend y los componentes se agrupan por módulo en
`features/`. Gráficos hechos con CSS/SVG y utilidades propias; no se agregó una
biblioteca de gráficos. `reportlab` y `openpyxl` producen PDF/Excel en el backend;
las exportaciones reutilizan las consultas y filtros de los cuatro reportes.

## Decisiones y límites

- HTTP Streamable MCP y precisión decimal: decisiones de dirección registradas el
  7 de diciembre de 2026 en el historial. Ver [modelo](data-model.md).
- Sesión con estado, Argon2id y límites: decisiones registradas en la issue 03.
- Sin dominio ORM duplicado, outbox, contenedor DI adicional ni microservicios por
  módulo. FastAPI Depends resuelve el cableado; auditoría es transaccional.
- Alembic aplica migraciones antes de iniciar la API; seis revisiones hasta
  `3e0d7a16c4b2`. No se crea esquema fuera de migraciones.
- La existencia de estados REVERTIDA/REVERTIDO no significa que RF-35 esté implementado.
- Sin despliegue en internet ni servicios de nube contratados. Las versiones de las
  imágenes se fijan por etiqueta, no por digest: una instalación futura puede resolver
  revisiones diferentes de esas etiquetas.

Resultado de la revisión: la arquitectura documentada coincide con las dependencias
observadas y el despliegue local. Validación y pendientes en
[aceptación](acceptance-criteria.md) y [entrega](entrega.md).
