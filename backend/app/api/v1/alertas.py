"""Alertas internas de existencias (RF-08). Solo traduce HTTP ↔ servicio.

Es de solo lectura y no hay rutas para crear, resolver ni descartar una alerta: una alerta
no se administra, se resuelve reabasteciendo el producto o desactivándolo (RN-24). Por eso
tampoco hay aquí un `POST` ni un `DELETE`."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api import presentacion
from app.db.session import obtener_sesion
from app.schemas.alertas import AlertasSalida
from app.services import alertas

router = APIRouter(prefix="/alertas", tags=["alertas"])

# Tope del panel de la campana: la lista es para echar un vistazo y actuar, no para
# recorrer el catálogo. El contador no depende de este límite.
LIMITE_POR_DEFECTO = 20


@router.get("", response_model=AlertasSalida)
def listar(
    limite: int = Query(
        LIMITE_POR_DEFECTO,
        ge=1,
        le=100,
        description="Cuántas alertas devolver, de la más urgente a la menos. No afecta al contador.",
    ),
    bd: Session = Depends(obtener_sesion),
) -> AlertasSalida:
    """Alertas vigentes y su contador (RF-08).

    Se calculan en el momento de la consulta a partir del estado de cada producto
    (`services/reorden`): no hay tabla de alertas ni tarea que las genere (PRD §9). De ahí
    salen, sin más código, las tres cosas que pide el criterio de aceptación: como mucho
    una alerta por producto (RN-23), los productos desactivados fuera (CP-16) y la alerta
    resuelta en cuanto las existencias superan el punto de reorden (RN-24, CP-14).

    `criticas` son los productos agotados y `advertencias` los que están en su punto de
    reorden o por debajo (PRD §6.3)."""
    return presentacion.alertas_salida(
        alertas.contar(bd), alertas.vigentes(bd, limite=limite)
    )
