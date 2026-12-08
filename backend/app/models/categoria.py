from sqlalchemy import Boolean, Index, String, text, true
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdPk, MarcasTiempo


class Categoria(MarcasTiempo, Base):
    """Catálogo de apoyo de productos (RF-10). Se desactiva, nunca se borra (RN-08)."""

    __tablename__ = "categoria"
    # El nombre no se repite sin distinguir mayúsculas (issue 04).
    __table_args__ = (Index("uq_categoria_nombre_normalizado", text("lower(nombre)"), unique=True),)

    id: Mapped[IdPk]
    nombre: Mapped[str] = mapped_column(String(100), nullable=False)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=true())
