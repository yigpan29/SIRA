"""Contratos de las alertas internas de existencias (RF-08).

Una alerta no es un registro guardado: es la condición en que está un producto ahora
mismo (`services/alertas`). Por eso su identidad es la del producto —`producto_id`— y no
hay un `id` de alerta que pudiera repetirse o quedarse obsoleto (RN-23, RN-24).

El nivel y el estado vienen calculados: la campana los muestra con texto e icono y no
compara existencias con el punto de reorden (RN-25, PRD §11)."""

from pydantic import BaseModel

from app.models.enums import EstadoExistencias
from app.schemas.catalogos import UnidadBreve
from app.schemas.comunes import CantidadSalida


class AlertaSalida(BaseModel):
    """Un producto que pide atención, con lo que hace falta para dejar de pedirla."""

    producto_id: int
    codigo_interno: str
    nombre: str
    unidad_base: UnidadBreve
    existencias: CantidadSalida
    punto_reorden: CantidadSalida
    # Cuánto falta para llegar al punto de reorden, en la unidad base. Es `0` cuando el
    # producto está agotado y su punto de reorden es 0: no falta nada que comparar.
    faltante: CantidadSalida
    estado: EstadoExistencias
    nivel: str


class AlertasSalida(BaseModel):
    """Lo que necesita la campana: el contador y la lista (RF-08).

    `total` cuenta **todas** las alertas vigentes, también cuando `alertas` viene recortada
    por `limite`: el contador dice cuántos productos piden atención, no cuántos caben en el
    panel."""

    total: int
    criticas: int
    advertencias: int
    alertas: list[AlertaSalida]
