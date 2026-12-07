from sqlalchemy import Boolean, String, true
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdPk, MarcasTiempo


class UnidadMedida(MarcasTiempo, Base):
    __tablename__ = "unidad_medida"

    id: Mapped[IdPk]
    nombre: Mapped[str] = mapped_column(String(50), nullable=False)
    abreviatura: Mapped[str] = mapped_column(String(20), nullable=False)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=true())
