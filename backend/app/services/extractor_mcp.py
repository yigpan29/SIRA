"""Adaptador MCP del puerto `ExtractorFacturas` (RF-20).

Es el único punto del backend que habla con el servidor MCP. Traduce el documento a los
argumentos de la herramienta `procesar_factura`, valida la respuesta con la capa
anticorrupción (`schemas/extraccion`) y convierte cualquier fallo en un
`ResultadoExtraccion`: ninguna excepción de red o de protocolo sale de aquí.

Los registros anotan el resultado y el tiempo, nunca el documento ni su contenido
(RNF-05, RNF-12)."""

import asyncio
import base64
import logging
from typing import Any

from pydantic import ValidationError

from app.core.config import Configuracion
from app.schemas.extraccion import ExtraccionFactura
from app.services.extraccion import (
    Documento,
    FalloExtraccion,
    ResultadoExtraccion,
)

logger = logging.getLogger(__name__)

HERRAMIENTA = "procesar_factura"

# Códigos del servidor MCP (`mcp-server/app/contrato.py`) → motivos del puerto.
FALLOS: dict[str, FalloExtraccion] = {
    "SIN_CONFIGURACION": FalloExtraccion.SIN_CONFIGURACION,
    "ARCHIVO_NO_ADMITIDO": FalloExtraccion.DOCUMENTO_NO_ADMITIDO,
    "DOCUMENTO_RECHAZADO": FalloExtraccion.DOCUMENTO_NO_ADMITIDO,
    "TIEMPO_AGOTADO": FalloExtraccion.TIEMPO_AGOTADO,
    "SERVICIO_NO_DISPONIBLE": FalloExtraccion.NO_DISPONIBLE,
    "RESPUESTA_NO_VALIDA": FalloExtraccion.RESPUESTA_NO_VALIDA,
}

MENSAJE_NO_DISPONIBLE = "No se pudo contactar con el servicio de lectura de facturas."
MENSAJE_RESPUESTA = "El servicio de lectura devolvió datos que no se pudieron interpretar."


class ExtractorMCP:
    """Cliente del servidor MCP. Se crea por petición: una conexión por lectura."""

    def __init__(self, configuracion: Configuracion) -> None:
        self._url = configuracion.mcp_url
        self._timeout = configuracion.mcp_timeout_segundos

    def extraer(self, documento: Documento) -> ResultadoExtraccion:
        argumentos: dict[str, Any] = {
            "nombre_archivo": documento.nombre,
            "tipo_mime": documento.tipo_mime,
            "contenido_base64": base64.b64encode(documento.contenido).decode("ascii"),
        }
        if documento.lineas_objetivo:
            argumentos["lineas_objetivo"] = list(documento.lineas_objetivo)
        try:
            # El SDK de MCP es asíncrono y el endpoint es síncrono (corre en el grupo de
            # hilos de FastAPI): aquí se abre un bucle propio para esta llamada.
            bruto = asyncio.run(self._llamar(argumentos))
        except Exception:  # noqa: BLE001 - cualquier fallo del transporte es "no disponible"
            logger.exception("Fallo al invocar la herramienta %s del servidor MCP", HERRAMIENTA)
            return ResultadoExtraccion(
                fallo=FalloExtraccion.NO_DISPONIBLE, mensaje=MENSAJE_NO_DISPONIBLE
            )
        return self._interpretar(bruto)

    async def _llamar(self, argumentos: dict[str, Any]) -> Any:
        # Importación diferida: el SDK solo hace falta cuando se procesa una factura.
        from mcp.client import Client

        async with Client(self._url, read_timeout_seconds=self._timeout) as cliente:
            resultado = await cliente.call_tool(HERRAMIENTA, argumentos)
        if resultado.is_error:
            return None
        return resultado.structured_content

    def _interpretar(self, bruto: Any) -> ResultadoExtraccion:
        if not isinstance(bruto, dict):
            logger.warning("El servidor MCP no devolvió contenido estructurado")
            return ResultadoExtraccion(
                fallo=FalloExtraccion.RESPUESTA_NO_VALIDA, mensaje=MENSAJE_RESPUESTA
            )
        return interpretar_resultado(bruto)


def interpretar_resultado(bruto: dict[str, Any]) -> ResultadoExtraccion:
    """Traduce el resultado de la herramienta al contrato del puerto.

    Vive fuera de la clase porque es pura: las pruebas la ejercitan sin red."""
    if not bruto.get("ok"):
        error = bruto.get("error") if isinstance(bruto.get("error"), dict) else {}
        codigo = str(error.get("codigo") or "")
        mensaje = error.get("mensaje")
        return ResultadoExtraccion(
            fallo=FALLOS.get(codigo, FalloExtraccion.NO_DISPONIBLE),
            mensaje=mensaje if isinstance(mensaje, str) and mensaje else MENSAJE_NO_DISPONIBLE,
        )

    try:
        extraccion = ExtraccionFactura.model_validate(bruto.get("extraccion") or {})
    except ValidationError:
        logger.warning("La extracción recibida no cumple el contrato del PRD §8.1")
        return ResultadoExtraccion(
            fallo=FalloExtraccion.RESPUESTA_NO_VALIDA, mensaje=MENSAJE_RESPUESTA
        )

    modelo = bruto.get("modelo")
    duracion = bruto.get("duracion_ms")
    return ResultadoExtraccion(
        extraccion=extraccion,
        modelo=modelo if isinstance(modelo, str) else None,
        duracion_ms=duracion if isinstance(duracion, int) else None,
    )
