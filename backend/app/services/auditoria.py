"""Registro de eventos de auditoría (RF-49 a RF-51, AGENTS §5).

Se escribe **dentro de la misma transacción** de la operación auditada: si la operación
se revierte, su evento tampoco queda. La consulta, sus filtros y el desglose de valores
anteriores y posteriores son la segunda mitad de este módulo (issue 09, RF-51).

El registro **no se edita ni se borra**: no hay función que lo haga y PostgreSQL rechaza
cualquier `UPDATE` o `DELETE` sobre la tabla (migración `auditoria_solo_lectura`).

Nunca se registran contraseñas, claves de API, cookies ni el contenido de archivos: el
llamador pasa diccionarios explícitos con los campos del negocio."""

from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from enum import Enum, StrEnum
from typing import Any

from sqlalchemy.orm import Session

from app.models.auditoria import Auditoria
from app.repositories import auditoria as repositorio

# Entidades auditadas en esta issue.
ENTIDAD_PRODUCTO = "producto"
ENTIDAD_PROVEEDOR = "proveedor"
ENTIDAD_CATEGORIA = "categoria"
ENTIDAD_UNIDAD = "unidad_medida"
ENTIDAD_ENTRADA = "entrada"

# Acciones (verbo en pasado sobre la entidad, como se leerán en la issue 09).
PRODUCTO_CREADO = "PRODUCTO_CREADO"
PRODUCTO_ACTUALIZADO = "PRODUCTO_ACTUALIZADO"
PRODUCTO_DESACTIVADO = "PRODUCTO_DESACTIVADO"
PRODUCTO_REACTIVADO = "PRODUCTO_REACTIVADO"
EXISTENCIAS_INICIALES = "EXISTENCIAS_INICIALES"
SALIDA_REGISTRADA = "SALIDA_REGISTRADA"
AJUSTE_REGISTRADO = "AJUSTE_REGISTRADO"
PROVEEDOR_CREADO = "PROVEEDOR_CREADO"
PROVEEDOR_ACTUALIZADO = "PROVEEDOR_ACTUALIZADO"
PROVEEDOR_DESACTIVADO = "PROVEEDOR_DESACTIVADO"
PROVEEDOR_REACTIVADO = "PROVEEDOR_REACTIVADO"
CATEGORIA_CREADA = "CATEGORIA_CREADA"
CATEGORIA_ACTUALIZADA = "CATEGORIA_ACTUALIZADA"
UNIDAD_CREADA = "UNIDAD_CREADA"
UNIDAD_ACTUALIZADA = "UNIDAD_ACTUALIZADA"
# Entradas leídas con IA (issue 05). Se registra el metadato del documento y el
# resultado de la lectura; nunca el contenido del archivo (RNF-05).
ENTRADA_CREADA = "ENTRADA_CREADA"
ARCHIVO_SUSTITUIDO = "ARCHIVO_SUSTITUIDO"
FACTURA_PROCESADA = "FACTURA_PROCESADA"
LECTURA_FALLIDA = "LECTURA_FALLIDA"
# Revisión y confirmación de entradas (issue 06). `ENTRADA_REGISTRADA` y
# `COSTO_REGISTRADO` son eventos del **producto**: lo que la confirmación le hizo a cada
# uno. `ENTRADA_CONFIRMADA` es el evento de la entrada completa (RF-49, RF-50).
ENTRADA_CORREGIDA = "ENTRADA_CORREGIDA"
ENTRADA_CONFIRMADA = "ENTRADA_CONFIRMADA"
ENTRADA_CANCELADA = "ENTRADA_CANCELADA"
ENTRADA_REGISTRADA = "ENTRADA_REGISTRADA"
COSTO_REGISTRADO = "COSTO_REGISTRADO"


def valor_auditable(valor: Any) -> Any:
    """Convierte a algo que JSONB admite sin perder precisión: los decimales viajan
    como texto (`"12.5000"`), nunca como coma flotante (RN-18)."""
    if isinstance(valor, Decimal):
        return format(valor, "f")
    if isinstance(valor, Enum):
        return valor.value
    if isinstance(valor, datetime | date):
        return valor.isoformat()
    if isinstance(valor, dict):
        return {clave: valor_auditable(v) for clave, v in valor.items()}
    if isinstance(valor, list | tuple):
        return [valor_auditable(v) for v in valor]
    return valor


def registrar(
    bd: Session,
    *,
    actor_id: int,
    accion: str,
    entidad: str,
    entidad_id: int,
    anteriores: dict[str, Any] | None = None,
    posteriores: dict[str, Any] | None = None,
) -> Auditoria:
    evento = Auditoria(
        actor_id=actor_id,
        accion=accion,
        entidad=entidad,
        entidad_id=entidad_id,
        valores_anteriores=valor_auditable(anteriores) if anteriores is not None else None,
        valores_posteriores=valor_auditable(posteriores) if posteriores is not None else None,
    )
    bd.add(evento)
    bd.flush()
    return evento


# --- Catálogo de lo auditado (RF-51) -------------------------------------------------

# Qué acciones puede tener cada entidad. Es la **única** fuente de verdad de los valores
# que aceptan los filtros de la consulta y de los que ofrece la pantalla de auditoría.
ACCIONES_POR_ENTIDAD: dict[str, tuple[str, ...]] = {
    ENTIDAD_PRODUCTO: (
        PRODUCTO_CREADO,
        PRODUCTO_ACTUALIZADO,
        PRODUCTO_DESACTIVADO,
        PRODUCTO_REACTIVADO,
        EXISTENCIAS_INICIALES,
        ENTRADA_REGISTRADA,
        SALIDA_REGISTRADA,
        AJUSTE_REGISTRADO,
        COSTO_REGISTRADO,
    ),
    ENTIDAD_PROVEEDOR: (
        PROVEEDOR_CREADO,
        PROVEEDOR_ACTUALIZADO,
        PROVEEDOR_DESACTIVADO,
        PROVEEDOR_REACTIVADO,
    ),
    ENTIDAD_ENTRADA: (
        ENTRADA_CREADA,
        ARCHIVO_SUSTITUIDO,
        FACTURA_PROCESADA,
        LECTURA_FALLIDA,
        ENTRADA_CORREGIDA,
        ENTRADA_CONFIRMADA,
        ENTRADA_CANCELADA,
    ),
    ENTIDAD_CATEGORIA: (CATEGORIA_CREADA, CATEGORIA_ACTUALIZADA),
    ENTIDAD_UNIDAD: (UNIDAD_CREADA, UNIDAD_ACTUALIZADA),
}

ENTIDADES: tuple[str, ...] = tuple(ACCIONES_POR_ENTIDAD)
ACCIONES: tuple[str, ...] = tuple(
    dict.fromkeys(accion for acciones in ACCIONES_POR_ENTIDAD.values() for accion in acciones)
)


# --- Consulta (RF-51) ----------------------------------------------------------------


class NoEncontrado(Exception):
    """El evento de auditoría no existe (404)."""


class OrdenAuditoria(StrEnum):
    """Orden del listado; con «-» delante, descendente. Siempre por fecha: un registro
    cronológico se lee en el tiempo."""

    FECHA = "fecha"
    FECHA_DESC = "-fecha"


def criterios_de_orden(orden: "OrdenAuditoria | None") -> list[Any]:
    """Sin orden elegido, lo más reciente primero. `id` desempata los eventos que una
    misma transacción escribió en el mismo instante, para que el orden sea estable."""
    if orden is OrdenAuditoria.FECHA:
        return [Auditoria.fecha.asc(), Auditoria.id.asc()]
    return [Auditoria.fecha.desc(), Auditoria.id.desc()]


@dataclass(frozen=True)
class Cambio:
    """Un campo del evento, con lo que valía antes y lo que vale después (RF-50).

    `cambio` es cierto solo cuando el campo **ya existía** antes de la operación y su
    valor es otro. Un campo que solo aparece en el estado posterior —el motivo de una
    salida, el modelo que leyó la factura, los datos de un alta— es información de la
    operación, no algo que se haya modificado: marcarlo como cambio dejaría el registro
    lleno de marcas y escondería lo único que de verdad se movió."""

    campo: str
    anterior: Any | None
    posterior: Any | None
    cambio: bool


@dataclass(frozen=True)
class EventoConsultado:
    """Un evento tal como se consulta: con el actor, el nombre actual de la entidad
    afectada si todavía existe, y el desglose de sus valores."""

    evento: Auditoria
    actor: str
    etiqueta_entidad: str | None
    cambios: list[Cambio]


def comparar(
    anteriores: dict[str, Any] | None, posteriores: dict[str, Any] | None
) -> list[Cambio]:
    """Desglose campo a campo de un evento, en el orden en que se registraron: primero
    los campos que ya existían, después los que solo trae el estado posterior."""
    antes = anteriores or {}
    despues = posteriores or {}
    campos = list(dict.fromkeys([*antes, *despues]))
    return [
        Cambio(
            campo=campo,
            anterior=antes.get(campo),
            posterior=despues.get(campo),
            # `campo in antes` distingue "no tenía valor" de "no existía": un campo que
            # pasó de vacío a tener valor en una modificación sí cambió.
            cambio=campo in antes and antes[campo] != despues.get(campo),
        )
        for campo in campos
    ]


def _consultado(
    evento: Auditoria, actor: str, etiquetas: dict[tuple[str, int], str]
) -> EventoConsultado:
    return EventoConsultado(
        evento=evento,
        actor=actor,
        etiqueta_entidad=etiquetas.get((evento.entidad, evento.entidad_id)),
        cambios=comparar(evento.valores_anteriores, evento.valores_posteriores),
    )


def listar(
    bd: Session,
    *,
    filtros: repositorio.FiltrosAuditoria,
    orden: OrdenAuditoria | None = None,
    pagina: int,
    por_pagina: int | None,
) -> tuple[list[EventoConsultado], int]:
    """Página del registro con sus filtros combinados (RF-51)."""
    filas, total = repositorio.listar(
        bd, filtros, orden=criterios_de_orden(orden), pagina=pagina, por_pagina=por_pagina
    )
    etiquetas = repositorio.etiquetas(
        bd, [(evento.entidad, evento.entidad_id) for evento, _ in filas]
    )
    return [_consultado(evento, actor, etiquetas) for evento, actor in filas], total


def detallar(bd: Session, evento_id: int) -> EventoConsultado:
    """Un evento con el desglose completo de valores anteriores y posteriores (RF-50)."""
    fila = repositorio.por_id(bd, evento_id)
    if fila is None:
        raise NoEncontrado(evento_id)
    evento, actor = fila
    etiquetas = repositorio.etiquetas(bd, [(evento.entidad, evento.entidad_id)])
    return _consultado(evento, actor, etiquetas)
