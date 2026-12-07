"""Verificación de salud: comunicación backend ↔ PostgreSQL y volumen de archivos.

Endpoint público y sin datos de negocio; lo usan Docker Compose y el frontend
para comprobar la comunicación entre servicios (issue 01)."""

import logging
import os

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import obtener_configuracion
from app.db.session import obtener_sesion
from app.schemas.salud import EstadoSalud

logger = logging.getLogger(__name__)
router = APIRouter(tags=["salud"])


@router.get("/salud", response_model=EstadoSalud)
def consultar_salud(respuesta: Response, sesion: Session = Depends(obtener_sesion)) -> EstadoSalud:
    revision: str | None = None
    try:
        revision = sesion.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
        base_datos = "ok"
    except SQLAlchemyError:
        # Sin trazas ni detalles de conexión en la respuesta (AGENTS §6).
        logger.exception("Fallo al consultar PostgreSQL en la verificación de salud")
        base_datos = "error"

    directorio = obtener_configuracion().archivos_dir
    archivos = "ok" if directorio.is_dir() and os.access(directorio, os.W_OK) else "error"

    estado = "ok" if base_datos == "ok" and archivos == "ok" else "error"
    if estado == "error":
        respuesta.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return EstadoSalud(
        estado=estado, base_datos=base_datos, revision_migracion=revision, archivos=archivos
    )
