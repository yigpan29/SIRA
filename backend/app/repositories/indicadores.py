"""Consultas agregadas del dashboard: cuántos hay de cada cosa (RF-03, RF-05).

Aquí no vive ninguna regla. La condición que separa agotados, por reabastecer y
disponibles la construye `app.services.reorden` y llega como argumento, igual que en
`FiltrosProducto.condicion_estado`: el repositorio no puede importar servicios
(`tests/test_arquitectura.py`, AGENTS §3) y la regla del reorden existe una sola vez
(RN-25).

Los conteos por estado salen de **una sola consulta** con `count() FILTER (WHERE …)`: así
los indicadores y el gráfico de distribución ven la misma foto de la base, no una por
estado."""

from collections.abc import Mapping, Sequence
from decimal import Decimal
from typing import TypeVar

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

from app.models.enums import EstadoFactura
from app.models.factura import Factura
from app.models.producto import Producto
from app.models.proveedor import Proveedor

C = TypeVar("C")


def conteos_de_productos(
    bd: Session, condiciones: Mapping[C, ColumnElement[bool]]
) -> dict[C, int]:
    """Cuántos productos cumplen cada condición, en una sola consulta."""
    claves: Sequence[C] = list(condiciones)
    if not claves:
        return {}
    fila = bd.execute(
        select(*(func.count().filter(condiciones[clave]) for clave in claves)).select_from(
            Producto
        )
    ).one()
    return {clave: int(valor or 0) for clave, valor in zip(claves, fila, strict=True)}


def contar_proveedores_activos(bd: Session) -> int:
    return int(
        bd.scalar(select(func.count()).select_from(Proveedor).where(Proveedor.activo.is_(True)))
        or 0
    )


def inversion_por_proveedor(bd: Session, limite: int) -> list[tuple[int, str, Decimal]]:
    """Cuánto suman las facturas confirmadas de cada proveedor, de mayor a menor.

    Es lo que ya se compró y quedó registrado: las mismas facturas que cuenta
    `contar_facturas_registradas`, sumadas por proveedor en lugar de contadas. Las
    canceladas nunca registraron nada y las revertidas se deshicieron, así que ninguna de
    las dos suma (RF-39).

    Devuelve `(proveedor_id, nombre_comercial, total)`. El recorte es solo de la vista: el
    reporte de facturas sigue teniendo todas (RF-46)."""
    filas = bd.execute(
        select(
            Proveedor.id,
            Proveedor.nombre_comercial,
            func.coalesce(func.sum(Factura.total), 0),
        )
        .select_from(Factura)
        .join(Proveedor, Factura.proveedor_id == Proveedor.id)
        .where(Factura.estado == EstadoFactura.CONFIRMADA, Factura.total.is_not(None))
        .group_by(Proveedor.id, Proveedor.nombre_comercial)
        .having(func.coalesce(func.sum(Factura.total), 0) > 0)
        .order_by(func.sum(Factura.total).desc(), Proveedor.nombre_comercial)
        .limit(limite)
    ).all()
    return [(int(id_), nombre, Decimal(total)) for id_, nombre, total in filas]


def contar_facturas_registradas(bd: Session) -> int:
    """Facturas confirmadas (RF-03). Un borrador no cuenta: todavía no registró nada, y
    una cancelada nunca llegó a registrar."""
    return int(
        bd.scalar(
            select(func.count())
            .select_from(Factura)
            .where(Factura.estado == EstadoFactura.CONFIRMADA)
        )
        or 0
    )
