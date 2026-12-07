"""Dependencias HTTP compartidas: reloj y sesión obligatoria (issue 03, RF-02)."""

from datetime import UTC, datetime

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import Configuracion, obtener_configuracion
from app.core.seguridad import tokens_iguales
from app.db.session import obtener_sesion
from app.services.autenticacion import ParametrosSesion, SesionActiva, validar_sesion

NOMBRE_COOKIE = "sira_sesion"
RUTA_COOKIE = "/api"
CABECERA_CSRF = "X-CSRF-Token"
METODOS_SIN_EFECTOS = frozenset({"GET", "HEAD", "OPTIONS"})

MENSAJE_SIN_SESION = "Tu sesión no es válida o expiró. Inicia sesión de nuevo."
MENSAJE_CSRF = "La solicitud no se pudo verificar. Recarga la página e inténtalo de nuevo."


def obtener_ahora() -> datetime:
    """Reloj de la petición (UTC). Las pruebas lo sustituyen para simular la expiración."""
    return datetime.now(UTC)


def requerir_sesion(
    request: Request,
    bd: Session = Depends(obtener_sesion),
    configuracion: Configuracion = Depends(obtener_configuracion),
    ahora: datetime = Depends(obtener_ahora),
) -> SesionActiva:
    """Exige una sesión válida y, en métodos con efectos, el token CSRF de esa sesión."""
    token = request.cookies.get(NOMBRE_COOKIE)
    activa = (
        validar_sesion(bd, token, ahora, ParametrosSesion.desde_configuracion(configuracion))
        if token
        else None
    )
    if activa is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, MENSAJE_SIN_SESION)
    if request.method not in METODOS_SIN_EFECTOS:
        enviado = request.headers.get(CABECERA_CSRF)
        if not enviado or not tokens_iguales(enviado, activa.token_csrf):
            raise HTTPException(status.HTTP_403_FORBIDDEN, MENSAJE_CSRF)
    return activa
