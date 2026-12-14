"""Consultas de productos, sus códigos de proveedor y sus movimientos (RF-09 a RF-16).

La condición del estado de existencias no se escribe aquí: la construye
`app.services.reorden`, única fuente de esa regla (AGENTS §5), y llega en
`FiltrosProducto.condicion_estado`."""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from sqlalchemy import ColumnElement, Select, exists, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.movimiento_inventario import MovimientoInventario
from app.models.producto import Producto
from app.models.producto_proveedor import ProductoProveedor
from app.repositories.busqueda import ESCAPE, patron_contiene


@dataclass(frozen=True)
class FiltrosProducto:
    """Filtros de `GET /productos` (RF-16). Se combinan entre sí (AND)."""

    busqueda: str | None = None
    categoria_id: int | None = None
    proveedor_id: int | None = None
    activo: bool | None = None
    condicion_estado: ColumnElement[bool] | None = None


def _codigo_de_proveedor_coincide(patron: str) -> ColumnElement[bool]:
    return exists().where(
        ProductoProveedor.producto_id == Producto.id,
        ProductoProveedor.codigo_proveedor.ilike(patron, escape=ESCAPE),
    )


def _aplicar(consulta: Select, filtros: FiltrosProducto) -> Select:
    if filtros.busqueda:
        patron = patron_contiene(filtros.busqueda)
        consulta = consulta.where(
            or_(
                Producto.nombre.ilike(patron, escape=ESCAPE),
                Producto.codigo_interno.ilike(patron, escape=ESCAPE),
                _codigo_de_proveedor_coincide(patron),
            )
        )
    if filtros.categoria_id is not None:
        consulta = consulta.where(Producto.categoria_id == filtros.categoria_id)
    if filtros.proveedor_id is not None:
        consulta = consulta.where(
            exists().where(
                ProductoProveedor.producto_id == Producto.id,
                ProductoProveedor.proveedor_id == filtros.proveedor_id,
            )
        )
    if filtros.activo is not None:
        consulta = consulta.where(Producto.activo.is_(filtros.activo))
    if filtros.condicion_estado is not None:
        consulta = consulta.where(filtros.condicion_estado)
    return consulta


def listar(
    bd: Session,
    filtros: FiltrosProducto,
    *,
    orden: Sequence[ColumnElement[Any]],
    pagina: int,
    por_pagina: int | None,
) -> tuple[list[Producto], int]:
    """Página de productos y total de coincidencias, en el orden que decide el servicio.
    Carga categoría y unidad en la misma consulta para no repetir consultas por fila."""
    total = bd.scalar(_aplicar(select(func.count()).select_from(Producto), filtros)) or 0
    consulta = (
        _aplicar(select(Producto), filtros)
        .options(selectinload(Producto.categoria), selectinload(Producto.unidad_base))
        .order_by(*orden)
        .offset((pagina - 1) * por_pagina if por_pagina is not None else 0)
        .limit(por_pagina)
    )
    return list(bd.scalars(consulta)), total


def por_id(bd: Session, producto_id: int) -> Producto | None:
    """Producto con su categoría, unidad y códigos de proveedor (para el detalle)."""
    return bd.scalar(
        select(Producto)
        .where(Producto.id == producto_id)
        .options(
            selectinload(Producto.categoria),
            selectinload(Producto.unidad_base),
            selectinload(Producto.codigos_proveedor).selectinload(ProductoProveedor.proveedor),
        )
    )


def por_codigo_interno(bd: Session, codigo: str, *, excepto_id: int | None = None) -> Producto | None:
    """Comprueba el código interno antes de escribir, para responder 409 con un mensaje
    claro. La unicidad real la garantiza PostgreSQL (AGENTS §6)."""
    consulta = select(Producto).where(Producto.codigo_interno == codigo)
    if excepto_id is not None:
        consulta = consulta.where(Producto.id != excepto_id)
    return bd.scalar(consulta)


def producto_con_codigo_de_proveedor(
    bd: Session, proveedor_id: int, codigo: str, *, excepto_producto_id: int | None = None
) -> Producto | None:
    """Producto que ya usa esa combinación proveedor + código (RF-11)."""
    consulta = (
        select(Producto)
        .join(ProductoProveedor, ProductoProveedor.producto_id == Producto.id)
        .where(
            ProductoProveedor.proveedor_id == proveedor_id,
            ProductoProveedor.codigo_proveedor == codigo,
        )
    )
    if excepto_producto_id is not None:
        consulta = consulta.where(Producto.id != excepto_producto_id)
    return bd.scalar(consulta)


def movimientos(
    bd: Session, producto_id: int, *, pagina: int, por_pagina: int
) -> tuple[list[MovimientoInventario], int]:
    """Movimientos del producto, del más reciente al más antiguo (RF-15)."""
    total = (
        bd.scalar(
            select(func.count())
            .select_from(MovimientoInventario)
            .where(MovimientoInventario.producto_id == producto_id)
        )
        or 0
    )
    consulta = (
        select(MovimientoInventario)
        .where(MovimientoInventario.producto_id == producto_id)
        .order_by(MovimientoInventario.fecha.desc(), MovimientoInventario.id.desc())
        .offset((pagina - 1) * por_pagina)
        .limit(por_pagina)
    )
    return list(bd.scalars(consulta)), total
