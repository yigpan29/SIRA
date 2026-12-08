"""Consultas de intentos de inicio de sesión (tabla intento_inicio_sesion).

La clave es la huella (SHA-256) del identificador normalizado y la IP del par directo."""

from datetime import datetime

from sqlalchemy import delete, func, select, text, update
from sqlalchemy.orm import Session

from app.models.intento_inicio_sesion import IntentoInicioSesion as Intento


def bloquear_clave(bd: Session, huella: str, ip: str) -> None:
    """Serializa los intentos simultáneos de la misma clave hasta el fin de la transacción,
    para que dos peticiones a la vez no superen el límite."""
    bd.execute(
        text("SELECT pg_advisory_xact_lock(hashtextextended(:clave, 0))"),
        {"clave": f"inicio_sesion:{huella}:{ip}"},
    )


def fallos_recientes(bd: Session, huella: str, ip: str, desde: datetime, limite: int) -> list[datetime]:
    """Fechas de los fallos desde `desde` y posteriores al último acierto, de la más reciente a la más antigua."""
    ultimo_acierto = (
        select(func.max(Intento.fecha))
        .where(Intento.identificador_hash == huella, Intento.ip == ip, Intento.exitoso.is_(True))
        .scalar_subquery()
    )
    consulta = (
        select(Intento.fecha)
        .where(
            Intento.identificador_hash == huella,
            Intento.ip == ip,
            Intento.exitoso.is_(False),
            Intento.fecha > desde,
            Intento.fecha > func.coalesce(ultimo_acierto, desde),
        )
        .order_by(Intento.fecha.desc())
        .limit(limite)
    )
    return list(bd.scalars(consulta))


def registrar(bd: Session, huella: str, ip: str, exitoso: bool, ahora: datetime) -> int:
    intento = Intento(identificador_hash=huella, ip=ip, exitoso=exitoso, fecha=ahora)
    bd.add(intento)
    bd.flush()
    return intento.id


def marcar_exitoso(bd: Session, intento_id: int) -> None:
    bd.execute(update(Intento).where(Intento.id == intento_id).values(exitoso=True))


def purgar_anteriores_a(bd: Session, limite: datetime) -> None:
    bd.execute(delete(Intento).where(Intento.fecha < limite))


def eliminar(bd: Session, intento_id: int) -> None:
    bd.execute(delete(Intento).where(Intento.id == intento_id))
