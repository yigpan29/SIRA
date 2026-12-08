from sqlalchemy import Boolean, Index, String, text, true
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdPk, MarcasTiempo


class UnidadMedida(MarcasTiempo, Base):
    """Unidad base de los productos (RF-10, RN-05). Se desactiva, nunca se borra (RN-08)."""

    __tablename__ = "unidad_medida"
    # Ni el nombre ni la abreviatura se repiten sin distinguir mayúsculas (issue 04).
    __table_args__ = (
        Index("uq_unidad_medida_nombre_normalizado", text("lower(nombre)"), unique=True),
        Index("uq_unidad_medida_abreviatura_normalizada", text("lower(abreviatura)"), unique=True),
    )

    id: Mapped[IdPk]
    nombre: Mapped[str] = mapped_column(String(50), nullable=False)
    abreviatura: Mapped[str] = mapped_column(String(20), nullable=False)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=true())
