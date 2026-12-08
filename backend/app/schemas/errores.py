from pydantic import BaseModel


class ErrorCampo(BaseModel):
    campo: str
    mensaje: str


class ErrorRespuesta(BaseModel):
    """Cuerpo de error de la API: mensaje en español, sin trazas ni secretos (PRD §10)."""

    detail: str
    errores: list[ErrorCampo] | None = None
