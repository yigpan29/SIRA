"""Inicio, consulta y cierre de sesión (issue 03, RF-01). Solo traduce HTTP ↔ servicio."""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.api.dependencias import NOMBRE_COOKIE, RUTA_COOKIE, obtener_ahora, requerir_sesion
from app.core.config import Configuracion, obtener_configuracion
from app.core.seguridad import ServicioOcupado
from app.db.session import obtener_sesion
from app.schemas.errores import ErrorRespuesta
from app.schemas.sesion import CredencialesEntrada, SesionSalida
from app.services.autenticacion import (
    CredencialesInvalidas,
    DemasiadosIntentos,
    ParametrosSesion,
    SesionActiva,
    cerrar_sesion,
    iniciar_sesion,
)

MENSAJE_CREDENCIALES = "Usuario o contraseña incorrectos."
MENSAJE_OCUPADO = "El servicio está ocupado. Inténtalo de nuevo en unos segundos."
SEGUNDOS_REINTENTO_OCUPADO = 2

# POST es público (aún no hay sesión); GET y DELETE se incluyen en el router privado.
def _sin_cache(respuesta: Response) -> None:
    """Las respuestas de /sesion llevan el token CSRF: ningún caché debe guardarlas."""
    respuesta.headers["Cache-Control"] = "no-store"


router_publico = APIRouter(prefix="/sesion", tags=["sesión"], dependencies=[Depends(_sin_cache)])
router_privado = APIRouter(prefix="/sesion", tags=["sesión"], dependencies=[Depends(_sin_cache)])


def _mensaje_bloqueo(segundos: int) -> str:
    minutos = max(1, -(-segundos // 60))
    unidad = "minuto" if minutos == 1 else "minutos"
    return f"Demasiados intentos fallidos. Espera {minutos} {unidad} e inténtalo de nuevo."


@router_publico.post(
    "",
    response_model=SesionSalida,
    responses={
        401: {"model": ErrorRespuesta},
        422: {"model": ErrorRespuesta},
        429: {"model": ErrorRespuesta},
        503: {"model": ErrorRespuesta},
    },
)
def iniciar(
    credenciales: CredencialesEntrada,
    request: Request,
    respuesta: Response,
    bd: Session = Depends(obtener_sesion),
    configuracion: Configuracion = Depends(obtener_configuracion),
    ahora: datetime = Depends(obtener_ahora),
) -> SesionSalida:
    parametros = ParametrosSesion.desde_configuracion(configuracion)
    # IP del par directo: no se confía en cabeceras que el cliente puede falsificar.
    ip = request.client.host if request.client else "desconocida"
    try:
        iniciada = iniciar_sesion(
            bd,
            credenciales.identificador,
            credenciales.contrasena,
            ip,
            ahora,
            parametros,
            token_anterior=request.cookies.get(NOMBRE_COOKIE),
        )
    except CredencialesInvalidas:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, MENSAJE_CREDENCIALES) from None
    except DemasiadosIntentos as bloqueo:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            _mensaje_bloqueo(bloqueo.segundos_restantes),
            headers={"Retry-After": str(bloqueo.segundos_restantes)},
        ) from None
    except ServicioOcupado:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            MENSAJE_OCUPADO,
            headers={"Retry-After": str(SEGUNDOS_REINTENTO_OCUPADO)},
        ) from None
    respuesta.set_cookie(
        NOMBRE_COOKIE,
        iniciada.token,
        max_age=int(parametros.duracion_maxima.total_seconds()),
        path=RUTA_COOKIE,
        secure=configuracion.sesion_cookie_segura,
        httponly=True,
        samesite="strict",
    )
    return SesionSalida(
        identificador=iniciada.identificador, expira_en=iniciada.expira_en, token_csrf=iniciada.token_csrf
    )


@router_privado.get("", response_model=SesionSalida, responses={401: {"model": ErrorRespuesta}})
def consultar(activa: SesionActiva = Depends(requerir_sesion)) -> SesionSalida:
    return SesionSalida(identificador=activa.identificador, expira_en=activa.expira_en, token_csrf=activa.token_csrf)


@router_privado.delete(
    "",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={401: {"model": ErrorRespuesta}, 403: {"model": ErrorRespuesta}},
)
def cerrar(
    respuesta: Response,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
    configuracion: Configuracion = Depends(obtener_configuracion),
    ahora: datetime = Depends(obtener_ahora),
) -> None:
    cerrar_sesion(bd, activa.id, ahora)
    respuesta.delete_cookie(
        NOMBRE_COOKIE,
        path=RUTA_COOKIE,
        secure=configuracion.sesion_cookie_segura,
        httponly=True,
        samesite="strict",
    )
