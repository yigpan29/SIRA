"""Estructura del servidor MCP: salud, handshake MCP y protección de host."""

from collections.abc import Iterator

import pytest
from starlette.testclient import TestClient

from app.server import crear_app

CABECERAS_MCP = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json"}
INICIALIZAR = {
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
        "protocolVersion": "2025-06-18",
        "capabilities": {},
        "clientInfo": {"name": "pruebas-sira", "version": "0"},
    },
}


@pytest.fixture
def cliente() -> Iterator[TestClient]:
    with TestClient(crear_app(), base_url="http://mcp:8001") as c:
        yield c


def test_salud(cliente: TestClient) -> None:
    respuesta = cliente.get("/salud")
    assert respuesta.status_code == 200
    assert respuesta.json() == {"estado": "ok"}


def test_inicializacion_mcp_responde_con_el_nombre_del_servidor(cliente: TestClient) -> None:
    respuesta = cliente.post("/mcp", json=INICIALIZAR, headers=CABECERAS_MCP)
    assert respuesta.status_code == 200
    assert "sira-mcp" in respuesta.text


def test_host_no_permitido_es_rechazado() -> None:
    with TestClient(crear_app(), base_url="http://atacante.example:8001") as c:
        respuesta = c.post("/mcp", json=INICIALIZAR, headers=CABECERAS_MCP)
    assert respuesta.status_code in (400, 421)


def test_la_herramienta_procesar_factura_esta_registrada(cliente: TestClient) -> None:
    """La herramienta se anuncia en el listado MCP con su contrato de entrada."""
    inicializar = cliente.post("/mcp", json=INICIALIZAR, headers=CABECERAS_MCP)
    sesion = inicializar.headers.get("mcp-session-id")
    cabeceras = {**CABECERAS_MCP, "mcp-session-id": sesion} if sesion else CABECERAS_MCP
    cliente.post(
        "/mcp",
        json={"jsonrpc": "2.0", "method": "notifications/initialized"},
        headers=cabeceras,
    )

    respuesta = cliente.post(
        "/mcp",
        json={"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
        headers=cabeceras,
    )

    assert respuesta.status_code == 200
    assert "procesar_factura" in respuesta.text
    for argumento in ("nombre_archivo", "tipo_mime", "contenido_base64"):
        assert argumento in respuesta.text
