"""Servidor MCP de SIRA (transporte HTTP streamable, servicio `mcp` de Docker Compose).

Estructura preparada en la issue 01. La herramienta `procesar_factura`
(contrato PRD §8.1) se registra en la issue 05. Este servidor no tiene acceso a
la base de datos ni ejecuta operaciones de inventario (PRD §8)."""

from mcp.server.mcpserver import MCPServer
from mcp.server.transport_security import TransportSecuritySettings
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse

servidor = MCPServer(
    name="sira-mcp",
    instructions="Extracción estructurada de facturas para SIRA. Solo sugiere datos; no registra nada.",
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
    return servidor.streamable_http_app(transport_security=seguridad)


app = crear_app()
