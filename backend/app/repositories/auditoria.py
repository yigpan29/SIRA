"""Consultas del registro de auditoría (RF-51).

Es una tabla de **solo lectura** para la aplicación: aquí no hay `insert`, `update` ni
`delete`. Los eventos los escribe `services/auditoria.registrar` dentro de la transacción
de la operación auditada, y PostgreSQL rechaza modificarlos o borrarlos
(migración `auditoria_solo_lectura`).

Los filtros se combinan entre sí y se apoyan en los índices del modelo inicial: `fecha`,
`accion`, `actor_id` y (`entidad`, `entidad_id`)."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import ColumnElement, Select, func, or_, select
from sqlalchemy.orm import Session

from app.models.auditoria import Auditoria
from app.models.categoria import Categoria
from app.models.cuenta_acceso import CuentaAcceso
from app.models.entrada import Entrada
from app.models.factura import Factura
from app.models.producto import Producto
from app.models.proveedor import Proveedor
from app.models.unidad_medida import UnidadMedida
from app.repositories.busqueda import ESCAPE, patron_contiene


@dataclass(frozen=True)
class FiltrosAuditoria:
    """Filtros de `GET /auditoria` (RF-51). Sin valor, no filtran.

    `desde` y `hasta` son instantes con zona horaria y el rango es semiabierto
    (`desde <= fecha < hasta`), porque `auditoria.fecha` es `timestamptz` y el día que ve
    la persona depende de su zona (AGENTS §9)."""

    desde: datetime | None = None
    hasta: datetime | None = None
    entidad: str | None = None
    entidad_id: int | None = None
    accion: str | None = None
    actor_id: int | None = None
    # Texto libre: acción o entidad por nombre, o el identificador de la entidad afectada.
    busqueda: str | None = None


def _aplicar(consulta: Select, filtros: FiltrosAuditoria) -> Select:
    if filtros.desde is not None:
        consulta = consulta.where(Auditoria.fecha >= filtros.desde)
    if filtros.hasta is not None:
        consulta = consulta.where(Auditoria.fecha < filtros.hasta)
    if filtros.entidad is not None:
        consulta = consulta.where(Auditoria.entidad == filtros.entidad)
    if filtros.entidad_id is not None:
        consulta = consulta.where(Auditoria.entidad_id == filtros.entidad_id)
    if filtros.accion is not None:
        consulta = consulta.where(Auditoria.accion == filtros.accion)
    if filtros.actor_id is not None:
        consulta = consulta.where(Auditoria.actor_id == filtros.actor_id)
    if filtros.busqueda:
        patron = patron_contiene(filtros.busqueda)
        coincidencias: list[ColumnElement[bool]] = [
            Auditoria.accion.ilike(patron, escape=ESCAPE),
            Auditoria.entidad.ilike(patron, escape=ESCAPE),
        ]
        # Un número busca también la entidad afectada: así se sigue el rastro de un
        # producto o de una entrada concretos sin construir la URL a mano (RF-51).
        if filtros.busqueda.strip().isdecimal():
            coincidencias.append(Auditoria.entidad_id == int(filtros.busqueda.strip()))
        consulta = consulta.where(or_(*coincidencias))
    return consulta


def listar(
    bd: Session,
    filtros: FiltrosAuditoria,
    *,
    orden: Sequence[ColumnElement[Any]],
    pagina: int,
    por_pagina: int | None,
) -> tuple[list[tuple[Auditoria, str]], int]:
    """Página de eventos con el identificador de su actor, y el total sin paginar."""
    total = bd.scalar(_aplicar(select(func.count()).select_from(Auditoria), filtros)) or 0
    consulta = (
        _aplicar(select(Auditoria, CuentaAcceso.identificador), filtros)
        .join(CuentaAcceso, CuentaAcceso.id == Auditoria.actor_id)
        .order_by(*orden)
        .offset((pagina - 1) * por_pagina if por_pagina is not None else 0)
        .limit(por_pagina)
    )
    return [(evento, actor) for evento, actor in bd.execute(consulta).all()], total


def por_id(bd: Session, evento_id: int) -> tuple[Auditoria, str] | None:
    fila = bd.execute(
        select(Auditoria, CuentaAcceso.identificador)
        .join(CuentaAcceso, CuentaAcceso.id == Auditoria.actor_id)
        .where(Auditoria.id == evento_id)
    ).first()
    return (fila[0], fila[1]) if fila is not None else None


# --- Nombre actual de la entidad afectada --------------------------------------------

# Cómo se nombra hoy cada entidad auditada. Es un dato **de apoyo**: el evento conserva
# los valores con los que ocurrió la operación, y este nombre solo sirve para reconocer
# la fila y llegar a la ficha (trazabilidad, RF-51).
_NOMBRES = {
    "producto": (Producto.id, Producto.nombre),
    "proveedor": (Proveedor.id, Proveedor.nombre_comercial),
    "categoria": (Categoria.id, Categoria.nombre),
    "unidad_medida": (UnidadMedida.id, UnidadMedida.nombre),
}


def etiquetas(bd: Session, pares: Sequence[tuple[str, int]]) -> dict[tuple[str, int], str]:
    """Nombre actual de cada (entidad, id), una consulta por tipo de entidad.

    Una entidad que ya no existe simplemente no aparece: el evento sigue siendo válido."""
    resultado: dict[tuple[str, int], str] = {}
    for entidad in {nombre for nombre, _ in pares}:
        ids = [identificador for nombre, identificador in pares if nombre == entidad]
        if entidad in _NOMBRES:
            columna_id, columna_nombre = _NOMBRES[entidad]
            filas = bd.execute(
                select(columna_id, columna_nombre).where(columna_id.in_(ids))
            ).all()
            resultado.update({(entidad, fila[0]): fila[1] for fila in filas})
        elif entidad == "entrada":
            # Una entrada se reconoce por su factura; una entrada manual, por su número.
            filas = bd.execute(
                select(Entrada.id, Factura.numero_original)
                .outerjoin(Factura, Factura.entrada_id == Entrada.id)
                .where(Entrada.id.in_(ids))
            ).all()
            resultado.update(
                {
                    (entidad, fila[0]): (
                        f"Factura {fila[1]}" if fila[1] else f"Entrada n.º {fila[0]}"
                    )
                    for fila in filas
                }
            )
    return resultado
