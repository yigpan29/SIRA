"""Base declarativa, convención de nombres de restricciones y tipos comunes."""

from datetime import datetime
from typing import Annotated

from sqlalchemy import BigInteger, DateTime, Identity, MetaData, Numeric, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

# Nombres deterministas para que Alembic genere migraciones estables.
CONVENCION_NOMBRES = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

# Precisión decimal aprobada por la dirección del proyecto (AGENTS §13.5, 2026-12-07).
# Nunca float para cantidades ni importes (RN-18).
Cantidad = Numeric(14, 4, asdecimal=True)
CostoUnitario = Numeric(14, 4, asdecimal=True)
Importe = Numeric(14, 2, asdecimal=True)
FactorConversion = Numeric(14, 6, asdecimal=True)

IdPk = Annotated[int, mapped_column(BigInteger, Identity(always=True), primary_key=True)]


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=CONVENCION_NOMBRES)


class MarcasTiempo:
    """Fechas de creación y última modificación, almacenadas en UTC (timestamptz)."""

    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    actualizado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
