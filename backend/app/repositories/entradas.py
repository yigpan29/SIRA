"""Consultas de entradas de inventario, sus líneas y sus documentos (RF-19 a RF-26)."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import ColumnElement, Select, delete, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.archivo_factura import ArchivoFactura
from app.models.entrada import Entrada
from app.models.entrada_detalle import EntradaDetalle
from app.models.enums import EstadoEntrada, EstadoFactura, OrigenEntrada
from app.models.factura import Factura
from app.models.producto import Producto
from app.repositories.busqueda import ESCAPE, patron_contiene

# Estados en los que una factura ya cuenta como registrada (RN-06).
ESTADOS_REGISTRADOS = (EstadoFactura.CONFIRMADA, EstadoFactura.REVERTIDA)


@dataclass(frozen=True)
class FiltrosEntrada:
    """Filtros de `GET /entradas`. Sin valor, no filtran."""

    estado: EstadoEntrada | None = None
    origen: OrigenEntrada | None = None
    proveedor_id: int | None = None
    # Número de la factura o nombre del archivo original.
    busqueda: str | None = None
    producto_id: int | None = None
    desde: datetime | None = None
    hasta: datetime | None = None


def _aplicar(consulta: Select, filtros: FiltrosEntrada) -> Select:
    if filtros.producto_id is not None:
        consulta = consulta.where(select(EntradaDetalle.id).where(
            EntradaDetalle.entrada_id == Entrada.id,
            EntradaDetalle.producto_id == filtros.producto_id,
        ).exists())
    if filtros.desde is not None:
        consulta = consulta.where(Entrada.fecha >= filtros.desde)
    if filtros.hasta is not None:
        consulta = consulta.where(Entrada.fecha < filtros.hasta)
    if filtros.estado is not None:
        consulta = consulta.where(Entrada.estado == filtros.estado)
    if filtros.origen is not None:
        consulta = consulta.where(Entrada.origen == filtros.origen)
    if filtros.proveedor_id is not None:
        consulta = consulta.where(Entrada.proveedor_id == filtros.proveedor_id)
    if filtros.busqueda:
        patron = patron_contiene(filtros.busqueda)
        consulta = consulta.where(
            or_(
                Entrada.id.in_(
                    select(Factura.entrada_id).where(
                        Factura.numero_original.ilike(patron, escape=ESCAPE)
                    )
                ),
                Entrada.id.in_(
                    select(ArchivoFactura.entrada_id).where(
                        ArchivoFactura.entrada_id.is_not(None),
                        ArchivoFactura.nombre_original.ilike(patron, escape=ESCAPE),
                    )
                ),
            )
        )
    return consulta


def listar(
    bd: Session,
    filtros: FiltrosEntrada,
    *,
    orden: Sequence[ColumnElement[Any]],
    pagina: int,
    por_pagina: int | None,
) -> tuple[list[Entrada], int]:
    total = bd.scalar(_aplicar(select(func.count()).select_from(Entrada), filtros)) or 0
    consulta = (
        _aplicar(select(Entrada), filtros)
        .options(
            selectinload(Entrada.proveedor),
            selectinload(Entrada.factura).selectinload(Factura.proveedor),
        )
        .order_by(*orden)
        .offset((pagina - 1) * por_pagina if por_pagina is not None else 0)
        .limit(por_pagina)
    )
    return list(bd.scalars(consulta)), total


def por_id(bd: Session, entrada_id: int) -> Entrada | None:
    """Entrada con su factura, su proveedor y sus líneas, para el detalle."""
    return bd.scalar(
        select(Entrada)
        .where(Entrada.id == entrada_id)
        .options(
            selectinload(Entrada.proveedor),
            selectinload(Entrada.factura).selectinload(Factura.proveedor),
            selectinload(Entrada.detalles)
            .selectinload(EntradaDetalle.producto)
            .selectinload(Producto.unidad_base),
            selectinload(Entrada.detalles)
            .selectinload(EntradaDetalle.producto)
            .selectinload(Producto.categoria),
        )
    )


def bloquear(bd: Session, entrada_id: int) -> Entrada | None:
    """Bloquea la fila hasta el final de la transacción (`SELECT … FOR UPDATE`).

    Dos peticiones simultáneas de procesamiento se ordenan: la segunda ve el estado que
    dejó la primera y no vuelve a llamar al servicio de IA (RN-07, RNF-13).

    `populate_existing` es imprescindible: la sesión se abre con `expire_on_commit=False`,
    así que una entrada ya cargada conservaría en memoria el estado anterior y la
    comprobación se haría sobre un valor viejo en lugar de sobre la fila bloqueada."""
    return bd.scalar(
        select(Entrada)
        .where(Entrada.id == entrada_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )


def contar_por_estado(bd: Session) -> dict[EstadoEntrada, int]:
    """Cuántas entradas hay en cada estado, para las pestañas del listado."""
    filas = bd.execute(select(Entrada.estado, func.count()).group_by(Entrada.estado)).all()
    return {estado: cantidad for estado, cantidad in filas}


# --- Documentos ----------------------------------------------------------------------


def archivo_de_entrada(bd: Session, entrada_id: int) -> ArchivoFactura | None:
    """Documento vigente del borrador: el último cargado."""
    return bd.scalar(
        select(ArchivoFactura)
        .where(ArchivoFactura.entrada_id == entrada_id)
        .order_by(ArchivoFactura.id.desc())
        .limit(1)
    )


def entradas_con_el_mismo_archivo(
    bd: Session, hash_sha256: str, *, excepto_entrada_id: int | None = None
) -> list[Entrada]:
    """Otras entradas cuyo documento tiene exactamente el mismo contenido (RF-25).

    Compara el SHA-256, así que detecta el mismo archivo cargado dos veces aunque se
    haya renombrado. Un archivo distinto de la misma factura no se detecta aquí: para
    eso está la comprobación por proveedor y número."""
    return list(
        bd.scalars(
            select(Entrada)
            .join(ArchivoFactura, ArchivoFactura.entrada_id == Entrada.id)
            .where(
                ArchivoFactura.hash_sha256 == hash_sha256,
                Entrada.id != (excepto_entrada_id or 0),
                Entrada.estado != EstadoEntrada.CANCELADA,
            )
            .options(selectinload(Entrada.factura))
            .distinct()
            .order_by(Entrada.id.desc())
            .limit(5)
        )
    )


# --- Facturas ------------------------------------------------------------------------


def factura_registrada(
    bd: Session, proveedor_id: int, numero_normalizado: str, *, excepto_entrada_id: int
) -> Factura | None:
    """Factura ya registrada con ese proveedor y número (RN-06, RF-25).

    Solo mira documentos CONFIRMADA o REVERTIDA: dos borradores del mismo documento son
    un aviso, no un conflicto, y es la confirmación (issue 06) la que lo impide."""
    return bd.scalar(
        select(Factura)
        .where(
            Factura.proveedor_id == proveedor_id,
            Factura.numero_normalizado == numero_normalizado,
            Factura.estado.in_(ESTADOS_REGISTRADOS),
            Factura.entrada_id != excepto_entrada_id,
        )
        .options(selectinload(Factura.proveedor))
        .limit(1)
    )


def borradores_con_el_mismo_numero(
    bd: Session, numero_normalizado: str, *, excepto_entrada_id: int
) -> list[Factura]:
    """Otros borradores con el mismo número, aún sin proveedor asignado (RF-25)."""
    return list(
        bd.scalars(
            select(Factura)
            .join(Entrada, Entrada.id == Factura.entrada_id)
            .where(
                Factura.numero_normalizado == numero_normalizado,
                Factura.estado == EstadoFactura.BORRADOR,
                Factura.entrada_id != excepto_entrada_id,
                Entrada.estado != EstadoEntrada.CANCELADA,
            )
            .options(selectinload(Factura.proveedor))
            .order_by(Factura.id.desc())
            .limit(5)
        )
    )


# --- Líneas --------------------------------------------------------------------------


def borrar_detalles(bd: Session, entrada_id: int) -> None:
    """Deja la entrada sin líneas antes de volver a escribir una extracción.

    Solo se usa sobre borradores: una entrada confirmada no se edita de forma
    destructiva (RN-09)."""
    bd.execute(delete(EntradaDetalle).where(EntradaDetalle.entrada_id == entrada_id))
