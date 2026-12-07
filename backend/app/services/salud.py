"""Verificación del estado de las dependencias locales del backend.

Servicio sin dependencias de FastAPI: recibe la sesión y el directorio de
archivos como parámetros, así el router solo traduce la petición y la respuesta."""

import logging
import os
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.schemas.salud import EstadoComponente, EstadoSalud

logger = logging.getLogger(__name__)


def _revision_migracion(sesion: Session) -> str | None:
    """Revisión de Alembic aplicada, o None si PostgreSQL no respondió."""
    try:
        return sesion.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
    except SQLAlchemyError:
        # El detalle va al log del servidor, nunca a la respuesta (AGENTS §6).
        logger.exception("Fallo al consultar PostgreSQL en la verificación de salud")
        return None


def _estado_archivos(directorio: Path) -> EstadoComponente:
    return "ok" if directorio.is_dir() and os.access(directorio, os.W_OK) else "error"


def verificar_salud(sesion: Session, archivos_dir: Path) -> EstadoSalud:
    revision = _revision_migracion(sesion)
    base_datos: EstadoComponente = "ok" if revision is not None else "error"
    archivos = _estado_archivos(archivos_dir)
    return EstadoSalud(
        estado="ok" if base_datos == "ok" and archivos == "ok" else "error",
        base_datos=base_datos,
        revision_migracion=revision,
        archivos=archivos,
    )
