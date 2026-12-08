"""Proveedores: alta, edición, consulta y desactivación (RF-17, RF-18).

Un proveedor nunca se borra: se desactiva y sus facturas, códigos y movimientos
históricos siguen apuntando a él (RN-08). No se listan sus productos ni sus facturas
desde aquí; esas consultas se hacen con el filtro de proveedor de cada módulo (PRD §5.4)."""

from collections.abc import Mapping
from typing import Any

from sqlalchemy.orm import Session

from app.models.proveedor import Proveedor
from app.repositories import proveedores
from app.repositories.proveedores import FiltrosProveedor
from app.services import auditoria

CAMPOS_EDITABLES = frozenset(
    {"nombre_comercial", "ruc", "telefono", "correo", "direccion", "activo"}
)
# Datos que se guardan en auditoría; no se registran más campos que estos.
CAMPOS_AUDITADOS = ("nombre_comercial", "ruc", "telefono", "correo", "direccion", "activo")


class NoEncontrado(Exception):
    """El proveedor no existe (404)."""


def _retrato(proveedor: Proveedor) -> dict[str, Any]:
    return {campo: getattr(proveedor, campo) for campo in CAMPOS_AUDITADOS}


def listar(
    bd: Session,
    *,
    busqueda: str | None = None,
    activo: bool | None = None,
    pagina: int,
    por_pagina: int,
) -> tuple[list[Proveedor], int]:
    """Búsqueda por nombre comercial o RUC y filtro por estado activo (RF-18)."""
    filtros = FiltrosProveedor(busqueda=(busqueda or "").strip() or None, activo=activo)
    return proveedores.listar(bd, filtros, pagina=pagina, por_pagina=por_pagina)


def obtener(bd: Session, proveedor_id: int) -> Proveedor:
    proveedor = proveedores.por_id(bd, proveedor_id)
    if proveedor is None:
        raise NoEncontrado(proveedor_id)
    return proveedor


def crear(
    bd: Session,
    actor_id: int,
    *,
    nombre_comercial: str,
    ruc: str | None = None,
    telefono: str | None = None,
    correo: str | None = None,
    direccion: str | None = None,
) -> Proveedor:
    proveedor = Proveedor(
        nombre_comercial=nombre_comercial,
        ruc=ruc,
        telefono=telefono,
        correo=correo,
        direccion=direccion,
        activo=True,
    )
    bd.add(proveedor)
    bd.flush()
    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=auditoria.PROVEEDOR_CREADO,
        entidad=auditoria.ENTIDAD_PROVEEDOR,
        entidad_id=proveedor.id,
        posteriores=_retrato(proveedor),
    )
    bd.commit()
    return proveedor


def actualizar(
    bd: Session, proveedor_id: int, cambios: Mapping[str, Any], actor_id: int
) -> Proveedor:
    """Aplica solo los campos presentes en `cambios` (claves de `CAMPOS_EDITABLES`).
    `activo=False` desactiva el proveedor y conserva su historial."""
    proveedor = obtener(bd, proveedor_id)
    anteriores = _retrato(proveedor)
    for campo, valor in cambios.items():
        if campo in CAMPOS_EDITABLES:
            setattr(proveedor, campo, valor)
    posteriores = _retrato(proveedor)
    if posteriores == anteriores:
        return proveedor

    if posteriores["activo"] != anteriores["activo"]:
        accion = (
            auditoria.PROVEEDOR_REACTIVADO if posteriores["activo"] else auditoria.PROVEEDOR_DESACTIVADO
        )
    else:
        accion = auditoria.PROVEEDOR_ACTUALIZADO
    bd.flush()
    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=accion,
        entidad=auditoria.ENTIDAD_PROVEEDOR,
        entidad_id=proveedor.id,
        anteriores=anteriores,
        posteriores=posteriores,
    )
    bd.commit()
    return proveedor
