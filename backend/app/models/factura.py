from datetime import date
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, CheckConstraint, Date, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, IdPk, Importe, MarcasTiempo, columna_enum
from app.models.enums import EstadoFactura

if TYPE_CHECKING:
    from app.models.archivo_factura import ArchivoFactura
    from app.models.entrada import Entrada
    from app.models.proveedor import Proveedor

# Estados en los que una factura cuenta como registrada (RN-06).
ESTADOS_REGISTRADOS_SQL = "estado IN ('CONFIRMADA', 'REVERTIDA')"


class Factura(MarcasTiempo, Base):
    """Documento de proveedor asociado a una única entrada.

    Mientras está en BORRADOR, proveedor y número pueden faltar (proveedor nuevo o
    número ilegible). Una factura registrada exige ambos, y la combinación
    proveedor + número normalizado es única entre facturas registradas (RN-06)."""

    __tablename__ = "factura"
    __table_args__ = (
        CheckConstraint(
            f"NOT ({ESTADOS_REGISTRADOS_SQL}) OR "
            "(proveedor_id IS NOT NULL AND numero_original IS NOT NULL "
            "AND numero_normalizado IS NOT NULL AND numero_normalizado <> '')",
            name="registrada_con_proveedor_y_numero",
        ),
        CheckConstraint("subtotal >= 0", name="subtotal_no_negativo"),
        CheckConstraint("descuento >= 0", name="descuento_no_negativo"),
        CheckConstraint("impuesto >= 0", name="impuesto_no_negativo"),
        CheckConstraint("total >= 0", name="total_no_negativo"),
        Index(
            "uq_factura_proveedor_numero_registrada",
            "proveedor_id",
            "numero_normalizado",
            unique=True,
            postgresql_where=text(ESTADOS_REGISTRADOS_SQL),
        ),
    )

    id: Mapped[IdPk]
    entrada_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("entrada.id"), unique=True, nullable=False
    )
    proveedor_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("proveedor.id"), index=True
    )
    numero_original: Mapped[str | None] = mapped_column(String(100))
    numero_normalizado: Mapped[str | None] = mapped_column(String(100))
    fecha: Mapped[date | None] = mapped_column(Date, index=True)
    # Sin uso: todo está en dólares. Se conserva para no borrar datos ya registrados.
    moneda: Mapped[str | None] = mapped_column(String(3))
    subtotal: Mapped[Decimal | None] = mapped_column(Importe)
    descuento: Mapped[Decimal | None] = mapped_column(Importe)
    impuesto: Mapped[Decimal | None] = mapped_column(Importe)
    total: Mapped[Decimal | None] = mapped_column(Importe)
    estado: Mapped[EstadoFactura] = mapped_column(
        columna_enum(EstadoFactura, "estado_factura"),
        nullable=False,
        server_default=EstadoFactura.BORRADOR.value,
        index=True,
    )

    entrada: Mapped["Entrada"] = relationship(back_populates="factura")
    proveedor: Mapped["Proveedor | None"] = relationship()
    archivos: Mapped[list["ArchivoFactura"]] = relationship(back_populates="factura")
