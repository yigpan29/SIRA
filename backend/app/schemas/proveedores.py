"""Contratos de proveedores (RF-17, RF-18)."""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator

from app.schemas.comunes import EntradaEstricta, Texto, no_nulo

# Identificación fiscal; en Panamá, RUC. Se guarda tal como lo escribe la persona.
Ruc = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]
Telefono = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]
# Comprobación de forma, no de existencia: sin dependencias añadidas para validar correos.
Correo = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=3, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$"),
]
Direccion = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class ProveedorEntrada(EntradaEstricta):
    """Alta de proveedor: solo el nombre comercial es obligatorio (RF-17)."""

    nombre_comercial: Texto
    ruc: Ruc | None = None
    telefono: Telefono | None = None
    correo: Correo | None = None
    direccion: Direccion | None = None


class ProveedorActualizar(EntradaEstricta):
    """PATCH parcial: se aplican solo los campos presentes. `activo: false` desactiva el
    proveedor y conserva su historial (RN-08)."""

    nombre_comercial: Texto | None = None
    ruc: Ruc | None = None
    telefono: Telefono | None = None
    correo: Correo | None = None
    direccion: Direccion | None = None
    activo: bool | None = None

    # Los datos opcionales se vacían enviando `null`; el nombre y el estado, no.
    _sin_nulos = field_validator("nombre_comercial", "activo", mode="before")(no_nulo)


class ProveedorSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre_comercial: str
    ruc: str | None
    telefono: str | None
    correo: str | None
    direccion: str | None
    activo: bool


class ProveedorBreve(BaseModel):
    """Proveedor tal como se muestra dentro de un producto."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre_comercial: str
    activo: bool
