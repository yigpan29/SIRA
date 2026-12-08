"""Respuestas de error en español, sin trazas ni detalles internos (PRD §10, AGENTS §6)."""

import logging

from fastapi import FastAPI, HTTPException, Request, status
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
    if tipo == "string_too_short" and (contexto.get("min_length") or 1) > 1:
        return f"Escribe al menos {contexto.get('min_length')} caracteres."
    if tipo in {"missing", "string_too_short", "no_nulo"}:
        return "Este dato es obligatorio."
    if tipo == "string_too_long":
        return f"Admite como máximo {contexto.get('max_length')} caracteres."
    if tipo == "string_type":
        return "Debe ser texto."
    if tipo == "string_pattern_mismatch":
        return "El formato no es válido."
    # Cantidades y decimales (issue 04): mismas reglas que las columnas NUMERIC (RN-18).
    if tipo == "greater_than_equal":
        return f"Debe ser mayor o igual que {contexto.get('ge')}."
    if tipo == "greater_than":
        return f"Debe ser mayor que {contexto.get('gt')}."
    if tipo == "decimal_max_places":
        return f"Admite como máximo {contexto.get('decimal_places')} decimales."
    if tipo in {"decimal_max_digits", "decimal_whole_digits"}:
        return "La cifra es demasiado grande."
    if tipo in {"decimal_parsing", "decimal_type", "finite_number", "float_parsing", "int_parsing", "int_type"}:
        return "Debe ser un número."
    if tipo == "extra_forbidden":
        return "Este dato no se puede enviar aquí."
    if tipo in {"json_invalid", "model_attributes_type", "dict_type"}:
        return "El cuerpo de la solicitud no tiene el formato esperado."
    return "Valor no válido."


def _campo(error: dict) -> str:
    # En un JSON mal formado, `loc` trae la posición del error en el texto, no un campo.
    if error.get("type") == "json_invalid":
        return "solicitud"
    # Se omiten el origen ("body", "query"…) y la etiqueta de una unión discriminada: en
    # `POST /productos/{id}/movimientos`, Pydantic sitúa el error en ("body", "SALIDA",
    # "cantidad"), y el formulario espera "cantidad". Los campos van en snake_case y las
    # etiquetas son valores de enum en mayúsculas, así que no se confunden.
    partes = [
        str(p)
        for p in error.get("loc", ())
        if p not in {"body", "query", "path", "header", "cookie"} and not (isinstance(p, str) and p.isupper())
    ]
    return ".".join(partes) or "solicitud"


async def _validacion(_: Request, error: RequestValidationError) -> JSONResponse:
    errores = [{"campo": _campo(e), "mensaje": _mensaje_campo(e)} for e in error.errors()]
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"detail": MENSAJE_VALIDACION, "errores": errores},
    )


def error_en_campo(estado: int, campo: str, mensaje: str) -> HTTPException:
    """Error de negocio ligado a un campo (p. ej. `409` por código interno repetido): además
    del mensaje general, viaja en `errores` para que el formulario lo muestre junto al campo."""
    return HTTPException(estado, {"detail": mensaje, "errores": [{"campo": campo, "mensaje": mensaje}]})


async def _http(_: Request, error: StarletteHTTPException) -> JSONResponse:
    if isinstance(error.detail, dict) and isinstance(error.detail.get("detail"), str):
        return JSONResponse(status_code=error.status_code, content=error.detail, headers=error.headers)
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
