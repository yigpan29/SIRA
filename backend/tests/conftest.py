"""Infraestructura de pruebas contra PostgreSQL real (AGENTS §10).

Requiere TEST_DATABASE_URL apuntando a una base cuyo nombre termine en `_test`;
la base se crea si no existe y las migraciones se aplican desde cero."""

import os
import tempfile
from collections.abc import Iterator

import pytest
from sqlalchemy import Connection, Engine, create_engine, text
from sqlalchemy.engine import make_url

URL_PRUEBAS = os.environ.get("TEST_DATABASE_URL")
if not URL_PRUEBAS:
    pytest.exit("Defina TEST_DATABASE_URL (ver README, sección Pruebas).", returncode=2)
if not make_url(URL_PRUEBAS).database or not make_url(URL_PRUEBAS).database.endswith("_test"):
    pytest.exit("TEST_DATABASE_URL debe apuntar a una base cuyo nombre termine en _test.", returncode=2)

# Configuración de la app para las pruebas; se lee de forma diferida (lru_cache) al primer uso.
os.environ["DATABASE_URL"] = URL_PRUEBAS
os.environ["ARCHIVOS_DIR"] = tempfile.mkdtemp(prefix="sira-archivos-")

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402


def _crear_base_si_no_existe() -> None:
    url = make_url(URL_PRUEBAS)
    administracion = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with administracion.connect() as conexion:
        existe = conexion.execute(
            text("SELECT 1 FROM pg_database WHERE datname = :nombre"), {"nombre": url.database}
        ).scalar()
        if not existe:
            conexion.execute(text(f'CREATE DATABASE "{url.database}"'))
    administracion.dispose()


def configuracion_alembic() -> Config:
    configuracion = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    configuracion.set_main_option("sqlalchemy.url", URL_PRUEBAS.replace("%", "%%"))
    configuracion.attributes["configurar_logs"] = False
    return configuracion


@pytest.fixture(scope="session")
def motor() -> Iterator[Engine]:
    _crear_base_si_no_existe()
    configuracion = configuracion_alembic()
    command.downgrade(configuracion, "base")
    command.upgrade(configuracion, "head")
    engine = create_engine(URL_PRUEBAS)
    yield engine
    engine.dispose()


@pytest.fixture
def conexion(motor: Engine) -> Iterator[Connection]:
    """Conexión dentro de una transacción que se revierte al terminar cada prueba."""
    with motor.connect() as con:
        transaccion = con.begin()
        yield con
        transaccion.rollback()
