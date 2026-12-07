from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, IdPk

if TYPE_CHECKING:
    from app.models.factura import Factura


class ArchivoFactura(Base):
    """Metadatos del documento original. El contenido vive en el volumen privado
    del backend, nunca en la base de datos ni en rutas públicas (RNF-04)."""

    __tablename__ = "archivo_factura"
    __table_args__ = (
        CheckConstraint(
            "factura_id IS NOT NULL OR entrada_id IS NOT NULL", name="asociado_a_factura_o_entrada"
        ),
        CheckConstraint("tamano_bytes > 0", name="tamano_positivo"),
    )

    id: Mapped[IdPk]
    factura_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("factura.id"), index=True
    )
    # Borrador asociado mientras aún no existe la factura.
    entrada_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("entrada.id"), index=True
    )
    nombre_original: Mapped[str] = mapped_column(String(255), nullable=False)
    ruta_interna: Mapped[str] = mapped_column(String(500), unique=True, nullable=False)
    tipo_mime: Mapped[str] = mapped_column(String(100), nullable=False)
    tamano_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    # SHA-256 en hexadecimal; permite advertir archivos repetidos (RF-25).
    hash_sha256: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    factura: Mapped["Factura | None"] = relationship(back_populates="archivos")
