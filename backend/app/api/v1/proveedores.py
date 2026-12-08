"""Proveedores (RF-17, RF-18). Solo traduce HTTP ↔ servicio.

No hay rutas de "productos del proveedor" ni "facturas del proveedor": esas consultas se
hacen con el filtro `proveedor_id` de cada módulo (PRD §5.4, CP-17)."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.dependencias import requerir_sesion
from app.db.session import obtener_sesion
from app.schemas.comunes import Pagina
from app.schemas.errores import ErrorRespuesta
from app.schemas.proveedores import ProveedorActualizar, ProveedorEntrada, ProveedorSalida
from app.services import proveedores
from app.services.autenticacion import SesionActiva

router = APIRouter(prefix="/proveedores", tags=["proveedores"])

MENSAJE_NO_EXISTE = "El proveedor no existe."
ERRORES = {404: {"model": ErrorRespuesta}, 422: {"model": ErrorRespuesta}}


@router.get("", response_model=Pagina[ProveedorSalida])
def listar(
    busqueda: str | None = Query(None, max_length=200, description="Nombre comercial o RUC"),
    activo: bool | None = Query(None, description="Sin valor: activos e inactivos"),
    orden: proveedores.OrdenProveedores | None = Query(
        None,
        description="Columna de orden; con «-» delante, descendente. Sin valor: activos "
        "primero, por nombre. Los proveedores sin RUC van al final.",
    ),
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(20, ge=1, le=100),
    bd: Session = Depends(obtener_sesion),
) -> Pagina[ProveedorSalida]:
    elementos, total = proveedores.listar(
        bd, busqueda=busqueda, activo=activo, orden=orden, pagina=pagina, por_pagina=por_pagina
    )
    return Pagina.de(
        [ProveedorSalida.model_validate(p) for p in elementos], total, pagina, por_pagina
    )


@router.post("", response_model=ProveedorSalida, status_code=status.HTTP_201_CREATED, responses=ERRORES)
def crear(
    datos: ProveedorEntrada,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
):
    return proveedores.crear(bd, activa.cuenta_id, **datos.model_dump())


@router.get("/{proveedor_id}", response_model=ProveedorSalida, responses=ERRORES)
def consultar(proveedor_id: int, bd: Session = Depends(obtener_sesion)):
    try:
        return proveedores.obtener(bd, proveedor_id)
    except proveedores.NoEncontrado:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None


@router.patch("/{proveedor_id}", response_model=ProveedorSalida, responses=ERRORES)
def actualizar(
    proveedor_id: int,
    datos: ProveedorActualizar,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
):
    try:
        return proveedores.actualizar(
            bd, proveedor_id, datos.model_dump(exclude_unset=True), activa.cuenta_id
        )
    except proveedores.NoEncontrado:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None
