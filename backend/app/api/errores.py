"""Respuestas de error en español, sin trazas ni detalles internos (PRD §10, AGENTS §6)."""

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)

MENSAJE_VALIDACION = "Revisa los datos enviados."

# Mensajes por defecto de Starlette que pueden llegar al cliente.
_MENSAJES_ESTADO = {
    status.HTTP_404_NOT_FOUND: "El recurso solicitado no existe.",
    status.HTTP_405_METHOD_NOT_ALLOWED: "Método no permitido para este recurso.",
}


def _mensaje_campo(error: dict) -> str:
    tipo = error.get("type", "")
    contexto = error.get("ctx") or {}
    if tipo in {"missing", "string_too_short"}:
        return "Este dato es obligatorio."
    if tipo == "string_too_long":
        return f"Admite como máximo {contexto.get('max_length')} caracteres."
    if tipo == "string_type":
        return "Debe ser texto."
    if tipo in {"json_invalid", "model_attributes_type", "dict_type"}:
        return "El cuerpo de la solicitud no tiene el formato esperado."
    return "Valor no válido."


def _campo(error: dict) -> str:
    # En un JSON mal formado, `loc` trae la posición del error en el texto, no un campo.
    if error.get("type") == "json_invalid":
        return "solicitud"
    partes = [str(p) for p in error.get("loc", ()) if p not in {"body", "query", "path", "header", "cookie"}]
    return ".".join(partes) or "solicitud"


async def _validacion(_: Request, error: RequestValidationError) -> JSONResponse:
    errores = [{"campo": _campo(e), "mensaje": _mensaje_campo(e)} for e in error.errors()]
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"detail": MENSAJE_VALIDACION, "errores": errores},
    )


async def _http(_: Request, error: StarletteHTTPException) -> JSONResponse:
    detalle = error.detail if isinstance(error.detail, str) else None
    if detalle is None or detalle in {"Not Found", "Method Not Allowed"}:
        detalle = _MENSAJES_ESTADO.get(error.status_code, "No se pudo completar la solicitud.")
    return JSONResponse(status_code=error.status_code, content={"detail": detalle}, headers=error.headers)


async def _no_controlado(_: Request, error: Exception) -> JSONResponse:
    logger.exception("Error no controlado")
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Ocurrió un error interno. Inténtalo de nuevo más tarde."},
    )


def registrar_manejadores(app: FastAPI) -> None:
    app.add_exception_handler(RequestValidationError, _validacion)
    app.add_exception_handler(StarletteHTTPException, _http)
    app.add_exception_handler(Exception, _no_controlado)
