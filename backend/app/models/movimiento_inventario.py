from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, Cantidad, IdPk, columna_enum
from app.models.enums import TipoMovimiento

if TYPE_CHECKING:
    from app.models.entrada_detalle import EntradaDetalle
    from app.models.producto import Producto


class MovimientoInventario(Base):
    """Libro mayor de inventario (RN-02). `cantidad` lleva signo y está en la unidad
    base del producto. Las filas no se editan ni se eliminan."""

    __tablename__ = "movimiento_inventario"
    __table_args__ = (
        CheckConstraint("existencias_anterior >= 0", name="existencias_anterior_no_negativas"),
        CheckConstraint("existencias_posterior >= 0", name="existencias_posterior_no_negativas"),
        CheckConstraint(
            "existencias_posterior = existencias_anterior + cantidad", name="saldo_consistente"
        ),
        # RN-03: entradas positivas, salidas negativas; los ajustes son la diferencia del conteo.
        CheckConstraint(
            "(tipo = 'INICIAL' AND cantidad >= 0) OR "
            "(tipo = 'ENTRADA' AND cantidad > 0) OR "
            "(tipo = 'SALIDA' AND cantidad < 0) OR "
            "(tipo = 'REVERSION' AND cantidad < 0) OR "
            "tipo = 'AJUSTE'",
            name="signo_segun_tipo",
        ),
        # RF-13, RF-35: salidas, ajustes y reversiones registran su motivo.
        CheckConstraint(
            "tipo NOT IN ('SALIDA', 'AJUSTE', 'REVERSION') OR btrim(coalesce(motivo, '')) <> ''",
            name="motivo_obligatorio",
        ),
        # Una reversión siempre indica el movimiento que compensa; solo una reversión lo hace.
        CheckConstraint(
            "(tipo = 'REVERSION') = (movimiento_revertido_id IS NOT NULL)",
            name="reversion_con_referencia",
        ),
    )

    id: Mapped[IdPk]
    producto_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("producto.id"), nullable=False, index=True
    )
    entrada_detalle_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("entrada_detalle.id"), index=True
    )
    tipo: Mapped[TipoMovimiento] = mapped_column(
        columna_enum(TipoMovimiento, "tipo_movimiento"), nullable=False
    )
    cantidad: Mapped[Decimal] = mapped_column(Cantidad, nullable=False)
    existencias_anterior: Mapped[Decimal] = mapped_column(Cantidad, nullable=False)
    existencias_posterior: Mapped[Decimal] = mapped_column(Cantidad, nullable=False)
    motivo: Mapped[str | None] = mapped_column(Text)
    fecha: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
    # Movimiento compensado por esta reversión; único para impedir doble reversión (RF-35).
    movimiento_revertido_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("movimiento_inventario.id"), unique=True
    )

    producto: Mapped["Producto"] = relationship()
    entrada_detalle: Mapped["EntradaDetalle | None"] = relationship()
