"""Dominios cerrados del modelo. Se almacenan como VARCHAR + CHECK (no ENUM nativo)
para que su evolución sea una migración simple."""

import enum

from sqlalchemy import Enum


class OrigenEntrada(str, enum.Enum):
    IA = "IA"
    MANUAL = "MANUAL"


class EstadoEntrada(str, enum.Enum):
    """Estados de una entrada (PRD §7.4)."""

    BORRADOR = "BORRADOR"
    PROCESANDO = "PROCESANDO"
    PENDIENTE_REVISION = "PENDIENTE_REVISION"
    CONFIRMADA = "CONFIRMADA"
    CANCELADA = "CANCELADA"
    REVERTIDA = "REVERTIDA"


class EstadoFactura(str, enum.Enum):
    """Estado del documento. Solo CONFIRMADA y REVERTIDA cuentan como registradas (RN-06)."""

    BORRADOR = "BORRADOR"
    CONFIRMADA = "CONFIRMADA"
    CANCELADA = "CANCELADA"
    REVERTIDA = "REVERTIDA"


class TipoMovimiento(str, enum.Enum):
    """Tipos de movimiento del libro mayor de inventario (RN-02)."""

    INICIAL = "INICIAL"
    ENTRADA = "ENTRADA"
    SALIDA = "SALIDA"
    AJUSTE = "AJUSTE"
    REVERSION = "REVERSION"


class TipoCosto(str, enum.Enum):
    """Clasificación confirmada por la persona usuaria (RN-14, RN-16)."""

    NORMAL = "NORMAL"
    PROMOCIONAL = "PROMOCIONAL"


class EstadoCosto(str, enum.Enum):
    VIGENTE = "VIGENTE"
    REVERTIDO = "REVERTIDO"


def columna_enum(tipo: type[enum.Enum], nombre: str) -> Enum:
    """VARCHAR con restricción CHECK sobre los valores del enumerado."""
    return Enum(
        tipo,
        name=nombre,
        native_enum=False,
        create_constraint=True,
        length=max(len(m.value) for m in tipo),
        values_callable=lambda t: [m.value for m in t],
        validate_strings=True,
    )
