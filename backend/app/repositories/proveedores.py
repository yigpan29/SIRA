"""Consultas de proveedores (RF-17, RF-18)."""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from sqlalchemy import ColumnElement, Select, func, or_, select
from sqlalchemy.orm import Session

from app.models.proveedor import Proveedor
from app.repositories.busqueda import ESCAPE, patron_contiene


@dataclass(frozen=True)
class FiltrosProveedor:
    """Filtros de `GET /proveedores` (RF-18). `activo=None` incluye activos e inactivos."""

    busqueda: str | None = None
    activo: bool | None = None


def _aplicar(consulta: Select, filtros: FiltrosProveedor) -> Select:
    if filtros.busqueda:
        patron = patron_contiene(filtros.busqueda)
        consulta = consulta.where(
            or_(
                Proveedor.nombre_comercial.ilike(patron, escape=ESCAPE),
                Proveedor.ruc.ilike(patron, escape=ESCAPE),
            )
        )
    if filtros.activo is not None:
        consulta = consulta.where(Proveedor.activo.is_(filtros.activo))
    return consulta


def listar(
    bd: Session,
    filtros: FiltrosProveedor,
    *,
    orden: Sequence[ColumnElement[Any]],
    pagina: int,
    por_pagina: int,
) -> tuple[list[Proveedor], int]:
    """Página de proveedores y total de coincidencias, en el orden que decide el servicio."""
    total = bd.scalar(_aplicar(select(func.count()).select_from(Proveedor), filtros)) or 0
    consulta = (
        _aplicar(select(Proveedor), filtros)
        .order_by(*orden)
        .offset((pagina - 1) * por_pagina)
        .limit(por_pagina)
    )
    return list(bd.scalars(consulta)), total


def por_id(bd: Session, proveedor_id: int) -> Proveedor | None:
    return bd.get(Proveedor, proveedor_id)


def existen_activos(bd: Session, ids: list[int]) -> set[int]:
    """Ids que corresponden a proveedores activos (para validar códigos de proveedor)."""
    if not ids:
        return set()
    filas = bd.scalars(
        select(Proveedor.id).where(Proveedor.id.in_(ids), Proveedor.activo.is_(True))
    )
    return set(filas)
