"""Endpoint público de salud (issue 01): lo usan Docker Compose y el frontend
para comprobar la comunicación entre servicios. Solo traduce HTTP ↔ servicio."""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.config import Configuracion, obtener_configuracion
from app.db.session import obtener_sesion
from app.schemas.salud import EstadoSalud
from app.services.salud import verificar_salud

router = APIRouter(tags=["salud"])


@router.get("/salud", response_model=EstadoSalud)
def consultar_salud(
    respuesta: Response,
    sesion: Session = Depends(obtener_sesion),
    configuracion: Configuracion = Depends(obtener_configuracion),
) -> EstadoSalud:
    estado = verificar_salud(sesion, configuracion.archivos_dir)
    if estado.estado == "error":
        respuesta.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return estado
