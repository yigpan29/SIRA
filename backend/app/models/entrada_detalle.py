from decimal import Decimal
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    true,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import (
    Base,
    Cantidad,
    CostoUnitario,
    FactorConversion,
    IdPk,
    Importe,
    MarcasTiempo,
    columna_enum,
)
from app.models.enums import TipoCosto

if TYPE_CHECKING:
    from app.models.entrada import Entrada
    from app.models.producto import Producto


class EntradaDetalle(MarcasTiempo, Base):
    """Línea de una entrada. `datos_originales` conserva la línea tal como se extrajo
    (contrato PRD §8.1); el resto de columnas son los valores revisados por la persona."""

    __tablename__ = "entrada_detalle"
    __table_args__ = (
        UniqueConstraint("entrada_id", "orden"),
        CheckConstraint("cantidad > 0", name="cantidad_positiva"),
        CheckConstraint("factor_conversion > 0", name="factor_conversion_positivo"),
        CheckConstraint("costo_unitario >= 0", name="costo_unitario_no_negativo"),
        CheckConstraint("descuento >= 0", name="descuento_no_negativo"),
        # Una línea no apunta a un producto y propone otro a la vez (RF-28, RF-29).
        CheckConstraint(
            "producto_id IS NULL OR producto_nuevo IS NULL", name="producto_o_propuesta"
        ),
    )

    id: Mapped[IdPk]
    entrada_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("entrada.id"), nullable=False, index=True
    )
    orden: Mapped[int] = mapped_column(Integer, nullable=False)
    # Nulo mientras la línea no está asociada a un producto existente o nuevo.
    producto_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("producto.id"), index=True
    )
    # Producto que la persona quiere dar de alta para esta línea, aún sin crear (RF-29):
    # `{codigo_interno, nombre, descripcion, categoria_id, unidad_base_id,
    # punto_reorden, codigo_proveedor}` ya validado. Se materializa al confirmar, dentro
    # de la misma transacción que su movimiento de inventario. Excluyente con
    # `producto_id`: una línea apunta a un producto del catálogo o propone uno nuevo.
    producto_nuevo: Mapped[dict[str, Any] | None] = mapped_column(
        # `none_as_null`: sin esto, SQLAlchemy guardaría `None` como el valor JSON
        # `null` en lugar de NULL, y la propuesta parecería existir estando vacía.
        JSONB(none_as_null=True)
    )
    datos_originales: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    codigo: Mapped[str | None] = mapped_column(String(100))
    descripcion: Mapped[str | None] = mapped_column(Text)
    # Cantidad en la unidad de la factura; cantidad × factor = unidades base (RN-05).
    cantidad: Mapped[Decimal | None] = mapped_column(Cantidad)
    unidad: Mapped[str | None] = mapped_column(String(50))
    factor_conversion: Mapped[Decimal | None] = mapped_column(FactorConversion)
    costo_unitario: Mapped[Decimal | None] = mapped_column(CostoUnitario)
    descuento: Mapped[Decimal | None] = mapped_column(Importe)
    importe: Mapped[Decimal | None] = mapped_column(Importe)
    # Nulo hasta que la persona usuaria confirme la clasificación (RN-16).
    tipo_costo: Mapped[TipoCosto | None] = mapped_column(columna_enum(TipoCosto, "tipo_costo"))
    incluido: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=true())

    entrada: Mapped["Entrada"] = relationship(back_populates="detalles")
    producto: Mapped["Producto | None"] = relationship()
