from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import BigInteger, DateTime, ForeignKey, Integer, String, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, IdPk, MarcasTiempo, columna_enum
from app.models.enums import EstadoEntrada, OrigenEntrada

if TYPE_CHECKING:
    from app.models.entrada_detalle import EntradaDetalle
    from app.models.factura import Factura
    from app.models.proveedor import Proveedor


class Entrada(MarcasTiempo, Base):
    """Entrada de inventario por IA o manual. Ningún estado anterior a CONFIRMADA
    modifica existencias o costos (PRD §7.4)."""

    __tablename__ = "entrada"

    id: Mapped[IdPk]
    origen: Mapped[OrigenEntrada] = mapped_column(
        columna_enum(OrigenEntrada, "origen_entrada"), nullable=False
    )
    estado: Mapped[EstadoEntrada] = mapped_column(
        columna_enum(EstadoEntrada, "estado_entrada"),
        nullable=False,
        server_default=EstadoEntrada.BORRADOR.value,
        index=True,
    )
    fecha: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    proveedor_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("proveedor.id"), index=True
    )
    # Motivo u origen de una entrada manual sin factura (RF-31, RN-10).
    motivo: Mapped[str | None] = mapped_column(Text)
    fecha_confirmacion: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Proveedor que la persona quiere dar de alta con esta entrada, aún sin crear
    # (RF-29): `{nombre_comercial, ruc, telefono, correo, direccion}` ya validado. El
    # alta se materializa al confirmar, no al escribirlo, para no dejar proveedores
    # sueltos si el borrador se cancela.
    proveedor_nuevo: Mapped[dict[str, Any] | None] = mapped_column(
        # `none_as_null`: sin esto, SQLAlchemy guardaría `None` como el valor JSON
        # `null` en lugar de NULL, y la propuesta parecería existir estando vacía.
        JSONB(none_as_null=True)
    )

    # --- Lectura asistida de la factura (issue 05, RF-20 a RF-26) --------------------
    # Rastro de la extracción: las advertencias sobre el documento completo y los datos
    # generales tal como se leyeron, antes de cualquier corrección. Las líneas viven en
    # `entrada_detalle` y aquí no se duplican. Es una sugerencia: no toca inventario ni
    # costos (RN-01).
    extraccion: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    extraccion_modelo: Mapped[str | None] = mapped_column(String(100))
    extraccion_fecha: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Último fallo de la lectura, ya en español (RF-26). Se limpia al leer con éxito.
    extraccion_error: Mapped[str | None] = mapped_column(String(500))
    # Llamadas al servicio de IA para esta entrada: permite no repetir la lectura de un
    # documento ya procesado salvo petición expresa (RNF-13).
    extraccion_intentos: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("0")
    )

    proveedor: Mapped["Proveedor | None"] = relationship()
    factura: Mapped["Factura | None"] = relationship(back_populates="entrada", uselist=False)
    detalles: Mapped[list["EntradaDetalle"]] = relationship(
        back_populates="entrada", order_by="EntradaDetalle.orden"
    )
