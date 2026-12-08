"""Contratos de categorías y unidades de medida (RF-10)."""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator

from app.schemas.comunes import EntradaEstricta, no_nulo

# Longitudes iguales a las columnas de PostgreSQL (`categoria.nombre`, `unidad_medida.*`).
NombreCategoria = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
NombreUnidad = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
Abreviatura = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20)]


class CategoriaEntrada(EntradaEstricta):
    nombre: NombreCategoria


class CategoriaActualizar(EntradaEstricta):
    """PATCH parcial: solo se aplican los campos presentes. `activo: false` la desactiva."""

    nombre: NombreCategoria | None = None
    activo: bool | None = None

    _sin_nulos = field_validator("nombre", "activo", mode="before")(no_nulo)


class CategoriaSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    activo: bool


class UnidadEntrada(EntradaEstricta):
    nombre: NombreUnidad
    abreviatura: Abreviatura


class UnidadActualizar(EntradaEstricta):
    nombre: NombreUnidad | None = None
    abreviatura: Abreviatura | None = None
    activo: bool | None = None

    _sin_nulos = field_validator("nombre", "abreviatura", "activo", mode="before")(no_nulo)


class UnidadSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    abreviatura: str
    activo: bool


class CategoriaBreve(BaseModel):
    """Categoría tal como se muestra dentro de un producto."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    activo: bool


class UnidadBreve(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    abreviatura: str
    activo: bool
