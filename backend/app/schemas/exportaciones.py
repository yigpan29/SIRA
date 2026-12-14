"""Contrato de la exportación de los reportes (RF-48).

Solo dos parámetros, porque los demás son los filtros del propio reporte: el `formato` del
archivo y la `zona_horaria` con la que se escriben las fechas, que es la de quien exporta y
no la del servidor (AGENTS §9). Una zona que no existe es un `422`, no una fecha en UTC
presentada como si fuera local."""

from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

FormatoExportacion = Literal["pdf", "xlsx"]


def zona_valida(valor: str) -> str:
    try:
        ZoneInfo(valor)
    except (ZoneInfoNotFoundError, ValueError):
        raise ValueError("La zona horaria no es válida.") from None
    return valor

