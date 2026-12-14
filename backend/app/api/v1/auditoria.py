"""Consulta del registro de auditoría (RF-49 a RF-51). Solo traduce HTTP ↔ servicio.

Es un módulo de **solo lectura**: no define `POST`, `PATCH`, `PUT` ni `DELETE`, así que
cualquier intento de modificar o borrar un evento desde la API responde `405`. PostgreSQL
lo impide además en el motor (migración `auditoria_solo_lectura`), de modo que ni una
consulta suelta puede alterar el registro (RF-51).

Los eventos los escriben los servicios de negocio dentro de la transacción de cada
operación (`services/auditoria.registrar`)."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import AwareDatetime
from sqlalchemy.orm import Session

from app.api.errores import error_en_campo
from app.db.session import obtener_sesion
from app.repositories.auditoria import FiltrosAuditoria
from app.schemas.auditoria import CambioSalida, EventoDetalle, EventoResumen
from app.schemas.comunes import Pagina
from app.schemas.errores import ErrorRespuesta
from app.services import auditoria

router = APIRouter(prefix="/auditoria", tags=["auditoría"])

MENSAJE_NO_EXISTE = "El evento de auditoría no existe."
ERRORES = {404: {"model": ErrorRespuesta}}


def _resumen(consultado: auditoria.EventoConsultado) -> EventoResumen:
    evento = consultado.evento
    return EventoResumen(
        id=evento.id,
        fecha=evento.fecha,
        actor=consultado.actor,
        accion=evento.accion,
        entidad=evento.entidad,
        entidad_id=evento.entidad_id,
        etiqueta_entidad=consultado.etiqueta_entidad,
        campos_cambiados=sum(1 for cambio in consultado.cambios if cambio.cambio),
    )


def _detalle(consultado: auditoria.EventoConsultado) -> EventoDetalle:
    return EventoDetalle(
        **_resumen(consultado).model_dump(),
        cambios=[
            CambioSalida(
                campo=cambio.campo,
                anterior=cambio.anterior,
                posterior=cambio.posterior,
                cambio=cambio.cambio,
            )
            for cambio in consultado.cambios
        ],
    )


@router.get("", response_model=Pagina[EventoResumen])
def listar(
    desde: AwareDatetime | None = Query(
        None, description="Instante que abre el rango, incluido. Con zona horaria."
    ),
    hasta: AwareDatetime | None = Query(
        None, description="Instante que cierra el rango, NO incluido. Con zona horaria."
    ),
    entidad: str | None = Query(
        None, description=f"Una de: {', '.join(auditoria.ENTIDADES)}"
    ),
    entidad_id: int | None = Query(
        None, ge=1, description="Rastro de una entidad concreta; se combina con `entidad`"
    ),
    accion: str | None = Query(None, description=f"Una de: {', '.join(auditoria.ACCIONES)}"),
    busqueda: str | None = Query(
        None, max_length=200, description="Acción, entidad o identificador de la entidad"
    ),
    orden: auditoria.OrdenAuditoria | None = Query(
        None, description="`fecha` o `-fecha`; por omisión, lo más reciente primero."
    ),
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(20, ge=1, le=100),
    bd: Session = Depends(obtener_sesion),
) -> Pagina[EventoResumen]:
    """Registro de operaciones con los filtros de RF-51 combinados.

    `desde` y `hasta` son **instantes con zona horaria** y el rango es semiabierto
    (`desde <= fecha < hasta`), porque `auditoria.fecha` es `timestamptz` y el día que ve
    la persona depende de su zona (AGENTS §9).

    `entidad` y `accion` solo aceptan los valores que el sistema registra: un valor
    desconocido es un `422`, no una lista vacía que parecería "no pasó nada"."""
    if desde is not None and hasta is not None and desde >= hasta:
        raise error_en_campo(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "hasta",
            "La fecha final debe ser posterior a la inicial.",
        )
    if entidad is not None and entidad not in auditoria.ENTIDADES:
        raise error_en_campo(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "entidad", "Esa entidad no se audita."
        )
    if accion is not None and accion not in auditoria.ACCIONES:
        raise error_en_campo(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "accion", "Esa acción no se registra."
        )
    elementos, total = auditoria.listar(
        bd,
        filtros=FiltrosAuditoria(
            desde=desde,
            hasta=hasta,
            entidad=entidad,
            entidad_id=entidad_id,
            accion=accion,
            busqueda=(busqueda or "").strip() or None,
        ),
        orden=orden,
        pagina=pagina,
        por_pagina=por_pagina,
    )
    return Pagina.de([_resumen(e) for e in elementos], total, pagina, por_pagina)


@router.get("/{evento_id}", response_model=EventoDetalle, responses=ERRORES)
def consultar(evento_id: int, bd: Session = Depends(obtener_sesion)) -> EventoDetalle:
    """Detalle de un evento: qué campos cambió y qué valores tenían antes y después
    (RF-50)."""
    try:
        return _detalle(auditoria.detallar(bd, evento_id))
    except auditoria.NoEncontrado:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None
