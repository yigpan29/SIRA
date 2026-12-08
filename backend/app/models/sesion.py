from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdPk


class Sesion(Base):
    """Sesión iniciada con la cuenta preconfigurada (issue 03, RF-01).

    Solo se guarda el hash SHA-256 del token que viaja en la cookie. Cerrar sesión
    no borra la fila: marca `revocada_en`, de modo que el token deja de servir."""

    __tablename__ = "sesion"
    __table_args__ = (
        CheckConstraint("expira_en > creada_en", name="expira_despues_de_creada"),
        CheckConstraint("ultima_actividad_en >= creada_en", name="actividad_desde_creacion"),
    )

    id: Mapped[IdPk]
    cuenta_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("cuenta_acceso.id"), nullable=False, index=True
    )
    hash_token: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    token_csrf: Mapped[str] = mapped_column(String(64), nullable=False)
    creada_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    ultima_actividad_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    expira_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revocada_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
