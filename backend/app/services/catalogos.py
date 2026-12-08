"""Categorías y unidades de medida (RF-10).

Son catálogos de apoyo del módulo de productos: se crean, se renombran y se desactivan,
nunca se borran, porque productos ya registrados las referencian (RN-08). El nombre no
se repite, sin distinguir mayúsculas; la unicidad real la garantiza PostgreSQL con un
índice sobre `lower(nombre)`."""

from sqlalchemy.orm import Session

from app.models.categoria import Categoria
from app.models.unidad_medida import UnidadMedida
from app.repositories import catalogos
from app.services import auditoria
from app.services.integridad import traducir_unicidad

UQ_CATEGORIA = "uq_categoria_nombre_normalizado"
UQ_UNIDAD_NOMBRE = "uq_unidad_medida_nombre_normalizado"
UQ_UNIDAD_ABREVIATURA = "uq_unidad_medida_abreviatura_normalizada"


class NoEncontrado(Exception):
    """La categoría o unidad no existe (404)."""


class NombreDuplicado(Exception):
    """Ya existe otra categoría o unidad con ese nombre o abreviatura (409)."""

    def __init__(self, nombre: str) -> None:
        super().__init__(nombre)
        self.nombre = nombre


def _duplicados(nombre: str) -> dict[str, object]:
    return {
        restriccion: (lambda: NombreDuplicado(nombre))
        for restriccion in (UQ_CATEGORIA, UQ_UNIDAD_NOMBRE, UQ_UNIDAD_ABREVIATURA)
    }


# ---------- categorías ----------


def listar_categorias(bd: Session, *, solo_activas: bool = False) -> list[Categoria]:
    return catalogos.listar_categorias(bd, solo_activas=solo_activas)


def crear_categoria(bd: Session, nombre: str, actor_id: int) -> Categoria:
    if catalogos.categoria_por_nombre(bd, nombre):
        raise NombreDuplicado(nombre)
    with traducir_unicidad(bd, _duplicados(nombre)):
        categoria = Categoria(nombre=nombre, activo=True)
        bd.add(categoria)
        bd.flush()
        auditoria.registrar(
            bd,
            actor_id=actor_id,
            accion=auditoria.CATEGORIA_CREADA,
            entidad=auditoria.ENTIDAD_CATEGORIA,
            entidad_id=categoria.id,
            posteriores={"nombre": categoria.nombre, "activo": categoria.activo},
        )
        bd.commit()
    return categoria


def actualizar_categoria(
    bd: Session,
    categoria_id: int,
    actor_id: int,
    *,
    nombre: str | None = None,
    activo: bool | None = None,
) -> Categoria:
    categoria = catalogos.categoria_por_id(bd, categoria_id)
    if categoria is None:
        raise NoEncontrado(categoria_id)
    anteriores = {"nombre": categoria.nombre, "activo": categoria.activo}
    if nombre is not None and nombre.lower() != categoria.nombre.lower():
        if catalogos.categoria_por_nombre(bd, nombre, excepto_id=categoria_id):
            raise NombreDuplicado(nombre)
    if nombre is not None:
        categoria.nombre = nombre
    if activo is not None:
        categoria.activo = activo
    posteriores = {"nombre": categoria.nombre, "activo": categoria.activo}
    if posteriores != anteriores:
        with traducir_unicidad(bd, _duplicados(categoria.nombre)):
            bd.flush()
            auditoria.registrar(
                bd,
                actor_id=actor_id,
                accion=auditoria.CATEGORIA_ACTUALIZADA,
                entidad=auditoria.ENTIDAD_CATEGORIA,
                entidad_id=categoria.id,
                anteriores=anteriores,
                posteriores=posteriores,
            )
            bd.commit()
    return categoria


# ---------- unidades de medida ----------


def listar_unidades(bd: Session, *, solo_activas: bool = False) -> list[UnidadMedida]:
    return catalogos.listar_unidades(bd, solo_activas=solo_activas)


def crear_unidad(bd: Session, nombre: str, abreviatura: str, actor_id: int) -> UnidadMedida:
    if catalogos.unidad_por_nombre_o_abreviatura(bd, nombre, abreviatura):
        raise NombreDuplicado(nombre)
    with traducir_unicidad(bd, _duplicados(nombre)):
        unidad = UnidadMedida(nombre=nombre, abreviatura=abreviatura, activo=True)
        bd.add(unidad)
        bd.flush()
        auditoria.registrar(
            bd,
            actor_id=actor_id,
            accion=auditoria.UNIDAD_CREADA,
            entidad=auditoria.ENTIDAD_UNIDAD,
            entidad_id=unidad.id,
            posteriores={
                "nombre": unidad.nombre,
                "abreviatura": unidad.abreviatura,
                "activo": unidad.activo,
            },
        )
        bd.commit()
    return unidad


def actualizar_unidad(
    bd: Session,
    unidad_id: int,
    actor_id: int,
    *,
    nombre: str | None = None,
    abreviatura: str | None = None,
    activo: bool | None = None,
) -> UnidadMedida:
    unidad = catalogos.unidad_por_id(bd, unidad_id)
    if unidad is None:
        raise NoEncontrado(unidad_id)
    anteriores = {"nombre": unidad.nombre, "abreviatura": unidad.abreviatura, "activo": unidad.activo}
    nombre_nuevo = nombre if nombre is not None else unidad.nombre
    abreviatura_nueva = abreviatura if abreviatura is not None else unidad.abreviatura
    if (nombre_nuevo.lower(), abreviatura_nueva.lower()) != (
        unidad.nombre.lower(),
        unidad.abreviatura.lower(),
    ) and catalogos.unidad_por_nombre_o_abreviatura(
        bd, nombre_nuevo, abreviatura_nueva, excepto_id=unidad_id
    ):
        raise NombreDuplicado(nombre_nuevo)
    unidad.nombre = nombre_nuevo
    unidad.abreviatura = abreviatura_nueva
    if activo is not None:
        unidad.activo = activo
    posteriores = {"nombre": unidad.nombre, "abreviatura": unidad.abreviatura, "activo": unidad.activo}
    if posteriores != anteriores:
        with traducir_unicidad(bd, _duplicados(nombre_nuevo)):
            bd.flush()
            auditoria.registrar(
                bd,
                actor_id=actor_id,
                accion=auditoria.UNIDAD_ACTUALIZADA,
                entidad=auditoria.ENTIDAD_UNIDAD,
                entidad_id=unidad.id,
                anteriores=anteriores,
                posteriores=posteriores,
            )
            bd.commit()
    return unidad
