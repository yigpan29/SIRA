"""Categorías y unidades de medida (RF-10). Solo traduce HTTP ↔ servicio."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.dependencias import requerir_sesion
from app.db.session import obtener_sesion
from app.schemas.catalogos import (
    CategoriaActualizar,
    CategoriaEntrada,
    CategoriaSalida,
    UnidadActualizar,
    UnidadEntrada,
    UnidadSalida,
)
from app.schemas.errores import ErrorRespuesta
from app.services import catalogos
from app.services.autenticacion import SesionActiva

router = APIRouter(tags=["catálogos"])

ERRORES = {404: {"model": ErrorRespuesta}, 409: {"model": ErrorRespuesta}, 422: {"model": ErrorRespuesta}}


def _no_encontrada(que: str) -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, f"La {que} no existe.")


# ---------- categorías ----------


@router.get("/categorias", response_model=list[CategoriaSalida])
def listar_categorias(solo_activas: bool = False, bd: Session = Depends(obtener_sesion)) -> list:
    return catalogos.listar_categorias(bd, solo_activas=solo_activas)


@router.post(
    "/categorias", response_model=CategoriaSalida, status_code=status.HTTP_201_CREATED, responses=ERRORES
)
def crear_categoria(
    datos: CategoriaEntrada,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
):
    try:
        return catalogos.crear_categoria(bd, datos.nombre, activa.cuenta_id)
    except catalogos.NombreDuplicado:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Ya existe la categoría «{datos.nombre}»."
        ) from None


@router.patch("/categorias/{categoria_id}", response_model=CategoriaSalida, responses=ERRORES)
def actualizar_categoria(
    categoria_id: int,
    datos: CategoriaActualizar,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
):
    try:
        return catalogos.actualizar_categoria(
            bd, categoria_id, activa.cuenta_id, **datos.model_dump(exclude_unset=True)
        )
    except catalogos.NoEncontrado:
        raise _no_encontrada("categoría") from None
    except catalogos.NombreDuplicado as error:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Ya existe la categoría «{error.nombre}»."
        ) from None


# ---------- unidades de medida ----------


@router.get("/unidades", response_model=list[UnidadSalida])
def listar_unidades(solo_activas: bool = False, bd: Session = Depends(obtener_sesion)) -> list:
    return catalogos.listar_unidades(bd, solo_activas=solo_activas)


MENSAJE_UNIDAD_DUPLICADA = "Ya existe una unidad con ese nombre o esa abreviatura."


@router.post(
    "/unidades", response_model=UnidadSalida, status_code=status.HTTP_201_CREATED, responses=ERRORES
)
def crear_unidad(
    datos: UnidadEntrada,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
):
    try:
        return catalogos.crear_unidad(bd, datos.nombre, datos.abreviatura, activa.cuenta_id)
    except catalogos.NombreDuplicado:
        raise HTTPException(status.HTTP_409_CONFLICT, MENSAJE_UNIDAD_DUPLICADA) from None


@router.patch("/unidades/{unidad_id}", response_model=UnidadSalida, responses=ERRORES)
def actualizar_unidad(
    unidad_id: int,
    datos: UnidadActualizar,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
):
    try:
        return catalogos.actualizar_unidad(
            bd, unidad_id, activa.cuenta_id, **datos.model_dump(exclude_unset=True)
        )
    except catalogos.NoEncontrado:
        raise _no_encontrada("unidad de medida") from None
    except catalogos.NombreDuplicado:
        raise HTTPException(status.HTTP_409_CONFLICT, MENSAJE_UNIDAD_DUPLICADA) from None
