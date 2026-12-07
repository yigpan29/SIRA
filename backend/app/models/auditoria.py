from datetime import datetime
from typing import Any

from sqlalchemy import BigInteger, DateTime, ForeignKey, Index, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdPk


class Auditoria(Base):
    """Evento de auditoría (RF-49, RF-50). Nunca contiene contraseñas, claves,
    cookies ni contenido de archivos (AGENTS §5)."""

    __tablename__ = "auditoria"
    __table_args__ = (Index("ix_auditoria_entidad_entidad_id", "entidad", "entidad_id"),)

    id: Mapped[IdPk]
    actor_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("cuenta_acceso.id"), nullable=False, index=True
    )
    accion: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    entidad: Mapped[str] = mapped_column(String(50), nullable=False)
    entidad_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    valores_anteriores: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    valores_posteriores: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    fecha: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
