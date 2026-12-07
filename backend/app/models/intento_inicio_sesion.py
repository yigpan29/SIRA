from datetime import datetime

from sqlalchemy import Boolean, DateTime, Index, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdPk


class IntentoInicioSesion(Base):
    """Intento de inicio de sesión, para limitar los fallidos (issue 03, RNF-02).

    Nunca guarda la contraseña ni el texto escrito como usuario: `identificador_hash` es el
    SHA-256 del identificador normalizado, exista o no la cuenta."""

    __tablename__ = "intento_inicio_sesion"
    __table_args__ = (
        Index("ix_intento_inicio_sesion_identificador_hash_ip_fecha", "identificador_hash", "ip", "fecha"),
    )

    id: Mapped[IdPk]
    identificador_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    ip: Mapped[str] = mapped_column(String(45), nullable=False)
    exitoso: Mapped[bool] = mapped_column(Boolean, nullable=False)
    fecha: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
