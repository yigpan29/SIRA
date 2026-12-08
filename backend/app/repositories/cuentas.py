"""Consultas de la cuenta preconfigurada (cuenta_acceso)."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.cuenta_acceso import CuentaAcceso


def por_identificador(bd: Session, identificador_normalizado: str) -> CuentaAcceso | None:
    return bd.scalar(
        select(CuentaAcceso).where(func.lower(CuentaAcceso.identificador) == identificador_normalizado)
    )


def por_id(bd: Session, cuenta_id: int) -> CuentaAcceso | None:
    return bd.get(CuentaAcceso, cuenta_id)


def todas(bd: Session) -> list[CuentaAcceso]:
    return list(bd.scalars(select(CuentaAcceso).order_by(CuentaAcceso.id)))
