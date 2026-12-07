"""Dominios cerrados del negocio, en Python puro (sin SQLAlchemy ni FastAPI).

Los pueden usar modelos, servicios y esquemas. Su representación en PostgreSQL
(VARCHAR + CHECK) la define `app.db.base.columna_enum`."""

import enum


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

