"""Tipos compartidos por los contratos de la API (AGENTS §6).

Los decimales llevan `max_digits` y `decimal_places` iguales a las columnas de
PostgreSQL: así una cantidad con más decimales se rechaza con un 422 en lugar de
redondearse en silencio (RN-18).

Una vez aceptado, el valor se lleva a la **escala de su columna**: `30` entra como
`30.0000`, igual que saldría de PostgreSQL. No cambia el número —la validación ya
garantizó que no hay decimales que perder—, pero evita que el mismo dato quede escrito de
dos formas distintas según venga de la base o de una petición, algo que en el registro de
auditoría se leería como un cambio donde no lo hubo (RF-50)."""

from decimal import Decimal
from typing import Annotated, Any, Generic, TypeVar

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, PlainSerializer, StringConstraints
from pydantic_core import PydanticCustomError

T = TypeVar("T")

# Texto de un nombre, código o campo breve: se recortan los espacios de los extremos.
Texto = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
TextoOpcional = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
Descripcion = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
# Motivo obligatorio de salidas y ajustes (RF-13).
Motivo = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=500)]

def con_escala(decimales: int) -> AfterValidator:
    """Lleva el decimal aceptado a la escala de su columna, sin redondear nada."""
    cuanto = Decimal(1).scaleb(-decimales)
    return AfterValidator(lambda valor: valor.quantize(cuanto))


# NUMERIC(14,4) en PostgreSQL (`app.db.base.Cantidad`).
CantidadNoNegativa = Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=4), con_escala(4)]
CantidadPositiva = Annotated[Decimal, Field(gt=0, max_digits=14, decimal_places=4), con_escala(4)]
# NUMERIC(14,6) (`FactorConversion`): unidades base por unidad del proveedor (RN-05).
FactorConversion = Annotated[Decimal, Field(gt=0, max_digits=14, decimal_places=6), con_escala(6)]


def _decimal_fijo(decimales: int) -> PlainSerializer:
    cuanto = Decimal(1).scaleb(-decimales)
    return PlainSerializer(lambda valor: format(valor.quantize(cuanto), "f"), return_type=str)


# Salidas: siempre como texto con la escala de su columna ("21.0000"), tanto si el valor
# viene de PostgreSQL como si se acaba de calcular en Python. Nunca como número JSON, que
# el cliente leería como coma flotante (RN-18).
CantidadSalida = Annotated[Decimal, _decimal_fijo(4)]
CostoSalida = Annotated[Decimal, _decimal_fijo(4)]
# Importes de una factura: NUMERIC(14,2) (`Importe`).
ImporteSalida = Annotated[Decimal, _decimal_fijo(2)]
FactorSalida = Annotated[Decimal, _decimal_fijo(6)]


class EntradaEstricta(BaseModel):
    """Cuerpo de una petición de escritura. Un campo desconocido es un 422, no se ignora:
    así, por ejemplo, `existencias` no se puede "editar" en un PATCH de producto (RN-02)."""

    model_config = ConfigDict(extra="forbid")


def no_nulo(valor: Any) -> Any:
    """Validador `before` para los campos de un PATCH que la base de datos no admite
    vacíos: se pueden omitir, pero no enviar como `null`."""
    if valor is None:
        raise PydanticCustomError("no_nulo", "Este dato es obligatorio.")
    return valor


class Pagina(BaseModel, Generic[T]):
    """Respuesta paginada de una colección (PRD §10)."""

    elementos: list[T]
    total: int
    pagina: int
    por_pagina: int
    total_paginas: int

    @classmethod
    def de(cls, elementos: list[T], total: int, pagina: int, por_pagina: int) -> "Pagina[T]":
        total_paginas = max(1, -(-total // por_pagina))
        return cls(
            elementos=elementos,
            total=total,
            pagina=pagina,
            por_pagina=por_pagina,
            total_paginas=total_paginas,
        )
