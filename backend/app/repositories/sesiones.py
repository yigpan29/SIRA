"""Consultas de sesiones (tabla sesion)."""

from datetime import datetime

from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.models.cuenta_acceso import CuentaAcceso
from app.models.sesion import Sesion


def crear(
    bd: Session, cuenta_id: int, hash_token: str, token_csrf: str, ahora: datetime, expira_en: datetime
) -> Sesion:
    sesion = Sesion(
        cuenta_id=cuenta_id,
        hash_token=hash_token,
        token_csrf=token_csrf,
        creada_en=ahora,
        ultima_actividad_en=ahora,
        expira_en=expira_en,
    )
    bd.add(sesion)
    bd.flush()
    return sesion


def por_hash_token(bd: Session, hash_token: str) -> tuple[Sesion, CuentaAcceso] | None:
    fila = bd.execute(
        select(Sesion, CuentaAcceso)
        .join(CuentaAcceso, CuentaAcceso.id == Sesion.cuenta_id)
        .where(Sesion.hash_token == hash_token)
    ).first()
    return (fila[0], fila[1]) if fila else None


def registrar_actividad(bd: Session, sesion_id: int, ahora: datetime) -> None:
    bd.execute(update(Sesion).where(Sesion.id == sesion_id).values(ultima_actividad_en=ahora))


def revocar(bd: Session, sesion_id: int, ahora: datetime) -> None:
    bd.execute(
        update(Sesion)
        .where(Sesion.id == sesion_id, Sesion.revocada_en.is_(None))
        .values(revocada_en=ahora)
    )


def revocar_por_hash_token(bd: Session, hash_token: str, ahora: datetime) -> None:
    bd.execute(
        update(Sesion)
        .where(Sesion.hash_token == hash_token, Sesion.revocada_en.is_(None))
        .values(revocada_en=ahora)
    )


def revocar_de_cuenta(bd: Session, cuenta_id: int, ahora: datetime) -> None:
    bd.execute(
        update(Sesion)
        .where(Sesion.cuenta_id == cuenta_id, Sesion.revocada_en.is_(None))
        .values(revocada_en=ahora)
    )


def purgar_expiradas_antes_de(bd: Session, limite: datetime) -> None:
    """Sin tareas programadas (PRD §9): la limpieza ocurre al iniciar sesión."""
    bd.execute(delete(Sesion).where(Sesion.expira_en < limite))
