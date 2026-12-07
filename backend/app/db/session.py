"""Motor y fábrica de sesiones de SQLAlchemy."""

from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import obtener_configuracion

engine = create_engine(
    obtener_configuracion().url_base_datos,
    pool_pre_ping=True,
    # Evita que /salud quede colgado si PostgreSQL no responde.
    connect_args={"connect_timeout": 3},
)
SesionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def obtener_sesion() -> Iterator[Session]:
    """Dependencia de FastAPI: una sesión por petición."""
    with SesionLocal() as sesion:
        yield sesion
