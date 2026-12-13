"""Servidor MCP de SIRA (transporte HTTP streamable, servicio `mcp` de Docker Compose).

Expone la herramienta `procesar_factura` (contrato PRD §8.1), que lee una factura con
OpenAI y devuelve los datos extraídos. Este servidor **no tiene acceso a la base de
datos** ni ejecuta operaciones de inventario (PRD §8): solo transforma un archivo en una
sugerencia estructurada que el backend valida y una persona confirma (RN-01)."""

import anyio
from mcp.server.mcpserver import MCPServer
from mcp.server.transport_security import TransportSecuritySettings
from mcp.types import ToolAnnotations
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.configuracion import CUERPO_MAXIMO_BYTES
from app.contrato import ResultadoProcesamiento
from app.lector_openai import leer_factura

servidor = MCPServer(
    name="sira-mcp",
    instructions="Extracción estructurada de facturas para SIRA. Solo sugiere datos; no registra nada.",
)


@servidor.tool(
    name="procesar_factura",
    title="Procesar factura",
    description=(
        "Lee una factura de proveedor (PDF, JPEG o PNG) y devuelve sus datos generales y "
        "sus líneas de producto. Los datos que no se leen con claridad viajan como null, "
        "nunca como cero, y los problemas se informan en «advertencias» y «observaciones». "
        "No registra nada: la herramienta solo sugiere."
    ),
    annotations=ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=True),
)
async def procesar_factura(
    nombre_archivo: str, tipo_mime: str, contenido_base64: str, lineas_objetivo: list[int] | None = None
) -> ResultadoProcesamiento:
    """Extrae los datos de una factura.

    Args:
        nombre_archivo: nombre original del documento; solo acompaña al archivo.
        tipo_mime: `application/pdf`, `image/jpeg` o `image/png`.
        contenido_base64: contenido del documento en base64, sin prefijo `data:`.
    """
    # La llamada HTTP a OpenAI es síncrona y puede tardar minutos: va a un hilo aparte
    # para no bloquear el bucle de eventos del servidor.
    return await anyio.to_thread.run_sync(
        leer_factura, nombre_archivo, tipo_mime, contenido_base64, lineas_objetivo
    )


@servidor.custom_route("/salud", methods=["GET"], include_in_schema=False)
async def salud(_: Request) -> JSONResponse:
    return JSONResponse({"estado": "ok"})


# Solo se aceptan peticiones dirigidas al nombre interno del servicio o a localhost
# (protección contra DNS rebinding). El backend lo invoca como http://mcp:8001/mcp.
seguridad = TransportSecuritySettings(
    allowed_hosts=["mcp:8001", "localhost:8001", "127.0.0.1:8001"],
    allowed_origins=[],
)



def crear_app() -> Starlette:
    """Crea la aplicación ASGI; cada instancia tiene su propio gestor de sesiones."""
    return servidor.streamable_http_app(
        transport_security=seguridad, max_request_body_size=CUERPO_MAXIMO_BYTES
    )


app = crear_app()
