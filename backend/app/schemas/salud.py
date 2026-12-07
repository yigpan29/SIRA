from typing import Literal

from pydantic import BaseModel

EstadoComponente = Literal["ok", "error"]


class EstadoSalud(BaseModel):
    """Estado de conectividad del backend con sus dependencias locales."""

    estado: EstadoComponente
    base_datos: EstadoComponente
    # Revisión de Alembic aplicada; nula si no se pudo consultar.
    revision_migracion: str | None
    archivos: EstadoComponente
