from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, CostoUnitario, IdPk, columna_enum
from app.models.enums import EstadoCosto, TipoCosto

if TYPE_CHECKING:
    from app.models.entrada_detalle import EntradaDetalle
    from app.models.producto import Producto
    from app.models.proveedor import Proveedor


class HistorialCosto(Base):
    """Costos reales de compra, normales y promocionales (RF-43, RN-14, RN-17)."""

    __tablename__ = "historial_costo"
    __table_args__ = (
        CheckConstraint("costo_anterior >= 0", name="costo_anterior_no_negativo"),
        CheckConstraint("costo_nuevo >= 0", name="costo_nuevo_no_negativo"),
    )

    id: Mapped[IdPk]
    producto_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("producto.id"), nullable=False, index=True
    )
    proveedor_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("proveedor.id"), index=True
    )
    entrada_detalle_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("entrada_detalle.id"), index=True
    )
    # Nulo si no existía costo habitual previo: la variación es N/D (RN-13).
    costo_anterior: Mapped[Decimal | None] = mapped_column(CostoUnitario)
    costo_nuevo: Mapped[Decimal] = mapped_column(CostoUnitario, nullable=False)
    moneda: Mapped[str] = mapped_column(String(3), nullable=False)
    tipo: Mapped[TipoCosto] = mapped_column(columna_enum(TipoCosto, "tipo_costo"), nullable=False)
    fecha: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
    estado: Mapped[EstadoCosto] = mapped_column(
        columna_enum(EstadoCosto, "estado_costo"),
        nullable=False,
        server_default=EstadoCosto.VIGENTE.value,
    )

    producto: Mapped["Producto"] = relationship()
    proveedor: Mapped["Proveedor | None"] = relationship()
    entrada_detalle: Mapped["EntradaDetalle | None"] = relationship()
