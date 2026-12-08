"""Consultas de categorías y unidades de medida (RF-10)."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.categoria import Categoria
from app.models.unidad_medida import UnidadMedida


def listar_categorias(bd: Session, *, solo_activas: bool = False) -> list[Categoria]:
    consulta = select(Categoria).order_by(Categoria.nombre)
    if solo_activas:
        consulta = consulta.where(Categoria.activo.is_(True))
    return list(bd.scalars(consulta))


def categoria_por_id(bd: Session, categoria_id: int) -> Categoria | None:
    return bd.get(Categoria, categoria_id)


def categoria_por_nombre(bd: Session, nombre: str, *, excepto_id: int | None = None) -> Categoria | None:
    consulta = select(Categoria).where(func.lower(Categoria.nombre) == nombre.lower())
    if excepto_id is not None:
        consulta = consulta.where(Categoria.id != excepto_id)
    return bd.scalar(consulta)


def listar_unidades(bd: Session, *, solo_activas: bool = False) -> list[UnidadMedida]:
    consulta = select(UnidadMedida).order_by(UnidadMedida.nombre)
    if solo_activas:
        consulta = consulta.where(UnidadMedida.activo.is_(True))
    return list(bd.scalars(consulta))


def unidad_por_id(bd: Session, unidad_id: int) -> UnidadMedida | None:
    return bd.get(UnidadMedida, unidad_id)


def unidad_por_nombre_o_abreviatura(
    bd: Session, nombre: str, abreviatura: str, *, excepto_id: int | None = None
) -> UnidadMedida | None:
    """Una unidad no repite nombre ni abreviatura de otra (sin distinguir mayúsculas)."""
    consulta = select(UnidadMedida).where(
        (func.lower(UnidadMedida.nombre) == nombre.lower())
        | (func.lower(UnidadMedida.abreviatura) == abreviatura.lower())
    )
    if excepto_id is not None:
        consulta = consulta.where(UnidadMedida.id != excepto_id)
    return bd.scalar(consulta)
