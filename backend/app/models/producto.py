from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, Boolean, CheckConstraint, ForeignKey, String, Text, text, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, Cantidad, CostoUnitario, IdPk, MarcasTiempo

if TYPE_CHECKING:
    from app.models.categoria import Categoria
    from app.models.producto_proveedor import ProductoProveedor
    from app.models.unidad_medida import UnidadMedida


class Producto(MarcasTiempo, Base):
    """`existencias` es un valor derivado del libro mayor `movimiento_inventario`;
    solo el servicio de inventario lo modifica (AGENTS §5)."""

    __tablename__ = "producto"
    __table_args__ = (
        CheckConstraint("existencias >= 0", name="existencias_no_negativas"),
        CheckConstraint("punto_reorden >= 0", name="punto_reorden_no_negativo"),
        CheckConstraint("costo_habitual >= 0", name="costo_habitual_no_negativo"),
    )

    id: Mapped[IdPk]
    codigo_interno: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    nombre: Mapped[str] = mapped_column(String(200), nullable=False)
    descripcion: Mapped[str | None] = mapped_column(Text)
    categoria_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("categoria.id"), index=True
    )
    unidad_base_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("unidad_medida.id"), nullable=False, index=True
    )
    existencias: Mapped[Decimal] = mapped_column(Cantidad, nullable=False, server_default=text("0"))
    punto_reorden: Mapped[Decimal] = mapped_column(
        Cantidad, nullable=False, server_default=text("0")
    )
    # Nulo mientras no exista un costo normal confirmado (RN-15).
    costo_habitual: Mapped[Decimal | None] = mapped_column(CostoUnitario)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=true())

    categoria: Mapped["Categoria | None"] = relationship()
    unidad_base: Mapped["UnidadMedida"] = relationship()
    # Los códigos de proveedor se reemplazan al editar el producto (RF-11).
    codigos_proveedor: Mapped[list["ProductoProveedor"]] = relationship(
        back_populates="producto", cascade="all, delete-orphan", passive_deletes=False
    )
