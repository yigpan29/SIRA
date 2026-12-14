"""Contratos de la consulta de auditoría (RF-49 a RF-51).

Los valores anteriores y posteriores salen tal como se guardaron en `JSONB`: los
decimales como texto, para no perder precisión al leerlos (RN-18). El contrato no
interpreta el contenido; cada acción guarda los campos que tienen sentido en ella."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel


class CambioSalida(BaseModel):
    """Un campo del evento con su valor anterior y posterior (RF-50)."""

    campo: str
    anterior: Any | None
    posterior: Any | None
    # `false`: el campo acompaña al evento pero no cambió de valor.
    cambio: bool


class EventoResumen(BaseModel):
    """Fila del registro (RF-49, RF-51)."""

    id: int
    fecha: datetime
    # Identificador de la cuenta que ejecutó la operación; nunca su contraseña ni su hash.
    actor: str
    accion: str
    entidad: str
    entidad_id: int
    # Nombre actual de la entidad afectada; `null` si ya no existe o no se nombra.
    etiqueta_entidad: str | None
    campos_cambiados: int


class EventoDetalle(EventoResumen):
    """El mismo evento con el desglose completo de sus valores (RF-50)."""

    cambios: list[CambioSalida]
