"""Consultas del módulo de facturas (RF-37, RF-39).

Los filtros se combinan y **una factura aparece una sola vez** aunque varias de sus
líneas coincidan con el producto buscado: el filtro por producto es un `EXISTS`, no un
`JOIN`, así que no multiplica filas ni necesita `DISTINCT` (RF-39)."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any

from sqlalchemy import ColumnElement, Select, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.archivo_factura import ArchivoFactura
from app.models.entrada import Entrada
from app.models.entrada_detalle import EntradaDetalle
from app.models.enums import EstadoFactura
from app.models.factura import Factura
from app.models.producto import Producto
from app.models.proveedor import Proveedor
from app.repositories.busqueda import ESCAPE, patron_contiene

# El módulo de facturas muestra documentos que dejaron de ser borrador. Un borrador vive
# en Entradas de inventario, donde todavía se puede corregir (PRD §5.6, §5.7).
ESTADOS_VISIBLES = (EstadoFactura.CONFIRMADA, EstadoFactura.REVERTIDA, EstadoFactura.CANCELADA)


@dataclass(frozen=True)
class FiltrosFactura:
    """Filtros de `GET /facturas` (RF-39). Sin valor, no filtran."""

    # Número de la factura o nombre comercial del proveedor.
    solo_registradas: bool = False
    busqueda: str | None = None
    proveedor_id: int | None = None
    # Facturas que contienen alguna línea de este producto, incluida o excluida.
    producto_id: int | None = None
    desde: date | None = None
    hasta: date | None = None
    estado: EstadoFactura | None = None


def _aplicar(consulta: Select, filtros: FiltrosFactura) -> Select:
    consulta = consulta.where(Factura.estado.in_(ESTADOS_VISIBLES))
    if filtros.solo_registradas:
        consulta = consulta.where(Factura.estado.in_((EstadoFactura.CONFIRMADA, EstadoFactura.REVERTIDA)))
    consulta = consulta.where(or_(
        Factura.numero_normalizado.is_not(None),
        ~select(Entrada.id).where(Entrada.id == Factura.entrada_id, Entrada.origen == "MANUAL").exists(),
    ))
    if filtros.estado is not None:
        consulta = consulta.where(Factura.estado == filtros.estado)
    if filtros.proveedor_id is not None:
        consulta = consulta.where(Factura.proveedor_id == filtros.proveedor_id)
    if filtros.desde is not None:
        consulta = consulta.where(Factura.fecha >= filtros.desde)
    if filtros.hasta is not None:
        consulta = consulta.where(Factura.fecha <= filtros.hasta)
    if filtros.producto_id is not None:
        consulta = consulta.where(
            select(EntradaDetalle.id)
            .where(
                EntradaDetalle.entrada_id == Factura.entrada_id,
                EntradaDetalle.producto_id == filtros.producto_id,
            )
            .exists()
        )
    if filtros.busqueda:
        patron = patron_contiene(filtros.busqueda)
        consulta = consulta.where(
            or_(
                Factura.numero_original.ilike(patron, escape=ESCAPE),
                Factura.proveedor_id.in_(
                    select(Proveedor.id).where(
                        Proveedor.nombre_comercial.ilike(patron, escape=ESCAPE)
                    )
                ),
            )
        )
    return consulta


def _con_relaciones(consulta: Select) -> Select:
    return consulta.options(
        selectinload(Factura.proveedor),
        selectinload(Factura.entrada),
    )


def listar(
    bd: Session,
    filtros: FiltrosFactura,
    *,
    orden: Sequence[ColumnElement[Any]],
    pagina: int,
    por_pagina: int | None,
) -> tuple[list[Factura], int]:
    total = bd.scalar(_aplicar(select(func.count()).select_from(Factura), filtros)) or 0
    consulta = (
        _con_relaciones(_aplicar(select(Factura), filtros))
        .order_by(*orden)
        .offset((pagina - 1) * por_pagina if por_pagina is not None else 0)
        .limit(por_pagina)
    )
    return list(bd.scalars(consulta)), total


def por_id(bd: Session, factura_id: int) -> Factura | None:
    """Factura con su proveedor, su entrada y las líneas de esa entrada, con el producto
    de cada una, para el detalle (RF-37)."""
    return bd.scalar(
        select(Factura)
        .where(Factura.id == factura_id)
        .options(
            selectinload(Factura.proveedor),
            selectinload(Factura.entrada)
            .selectinload(Entrada.detalles)
            .selectinload(EntradaDetalle.producto)
            .selectinload(Producto.unidad_base),
        )
    )


def archivo_de_factura(bd: Session, factura: Factura) -> ArchivoFactura | None:
    """Documento vigente de la factura: el último cargado en su entrada (RF-38)."""
    return bd.scalar(
        select(ArchivoFactura)
        .where(ArchivoFactura.entrada_id == factura.entrada_id)
        .order_by(ArchivoFactura.id.desc())
        .limit(1)
    )


def contar_lineas(bd: Session, entrada_id: int) -> tuple[int, int]:
    """Cuántas líneas tiene la factura y cuántas entraron al inventario (RF-37)."""
    fila = bd.execute(
        select(
            func.count(),
            func.count().filter(EntradaDetalle.incluido.is_(True)),
        ).where(EntradaDetalle.entrada_id == entrada_id)
    ).one()
    return int(fila[0]), int(fila[1])
