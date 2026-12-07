from datetime import datetime

from sqlalchemy import Boolean, DateTime, String, func, true
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdPk


class CuentaAcceso(Base):
    """Cuenta preconfigurada del MVP. Sin CRUD de usuarios (PRD §3, §9)."""

    __tablename__ = "cuenta_acceso"

    id: Mapped[IdPk]
    identificador: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    hash_contrasena: Mapped[str] = mapped_column(String(255), nullable=False)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=true())
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
