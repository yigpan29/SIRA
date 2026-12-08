from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, FactorConversion, IdPk, MarcasTiempo

if TYPE_CHECKING:
    from app.models.producto import Producto
    from app.models.proveedor import Proveedor


class ProductoProveedor(MarcasTiempo, Base):
    """Código externo de un proveedor para un producto (RF-11).
    Una combinación proveedor-código no apunta a dos productos."""

    __tablename__ = "producto_proveedor"
    __table_args__ = (
        UniqueConstraint("proveedor_id", "codigo_proveedor"),
        CheckConstraint("factor_conversion > 0", name="factor_conversion_positivo"),
    )

    id: Mapped[IdPk]
    producto_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("producto.id"), nullable=False, index=True
    )
    proveedor_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("proveedor.id"), nullable=False
    )
    codigo_proveedor: Mapped[str] = mapped_column(String(100), nullable=False)
    # Unidades base por unidad del proveedor; nulo si no aplica (RN-05).
    factor_conversion: Mapped[Decimal | None] = mapped_column(FactorConversion)

    producto: Mapped["Producto"] = relationship(back_populates="codigos_proveedor")
    proveedor: Mapped["Proveedor"] = relationship()
