"""Motor y sesiones de SQLAlchemy, creados de forma diferida.

Importar este módulo no abre conexiones ni lee la configuración: el motor se
crea la primera vez que se pide una sesión."""

from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import obtener_configuracion


@lru_cache
def obtener_motor() -> Engine:
    return create_engine(
        obtener_configuracion().url_base_datos,
        pool_pre_ping=True,
        # Las trazas de error no incluyen los valores (hashes, tokens) de las sentencias (RNF-05, RNF-12).
        hide_parameters=True,
        # Evita que /salud quede colgado si PostgreSQL no responde.
        connect_args={"connect_timeout": 3},
    )


@lru_cache
def _fabrica_sesiones() -> sessionmaker[Session]:
    return sessionmaker(bind=obtener_motor(), autoflush=False, expire_on_commit=False)


def abrir_sesion() -> Session:
    """Sesión fuera de una petición HTTP (p. ej. el sembrado de la cuenta al arrancar)."""
    return _fabrica_sesiones()()


def obtener_sesion() -> Iterator[Session]:
    """Dependencia de FastAPI: una sesión por petición."""
    with _fabrica_sesiones()() as sesion:
        yield sesion
