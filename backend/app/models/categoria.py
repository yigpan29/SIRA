from sqlalchemy import Boolean, String, true
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdPk, MarcasTiempo


class Categoria(MarcasTiempo, Base):
    __tablename__ = "categoria"

    id: Mapped[IdPk]
    nombre: Mapped[str] = mapped_column(String(100), nullable=False)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=true())
