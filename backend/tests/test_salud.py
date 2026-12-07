"""Endpoint de salud: comunicación real con PostgreSQL y volumen de archivos."""

from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.exc import OperationalError

from app.core.config import obtener_configuracion
from app.db.session import obtener_sesion
from app.main import app
from app.services.salud import verificar_salud
from tests.conftest import configuracion_alembic


@pytest.fixture
def cliente(motor: Engine) -> Iterator[TestClient]:
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_salud_ok_con_base_de_datos_migrada(cliente: TestClient) -> None:
    respuesta = cliente.get("/api/v1/salud")
    assert respuesta.status_code == 200
    cabeza = ScriptDirectory.from_config(configuracion_alembic()).get_current_head()
    assert respuesta.json() == {
        "estado": "ok",
        "base_datos": "ok",
        "revision_migracion": cabeza,
        "archivos": "ok",
    }


def test_salud_503_si_el_volumen_de_archivos_no_existe(cliente: TestClient, tmp_path: Path) -> None:
    configuracion = obtener_configuracion().model_copy(update={"archivos_dir": tmp_path / "no-existe"})
    app.dependency_overrides[obtener_configuracion] = lambda: configuracion
    respuesta = cliente.get("/api/v1/salud")
    assert respuesta.status_code == 503
    assert respuesta.json()["archivos"] == "error"
    assert respuesta.json()["base_datos"] == "ok"


class _SesionSinBaseDeDatos:
    """Doble de prueba: simula PostgreSQL caído sin necesitar Docker."""

    def execute(self, *_args: object, **_kwargs: object) -> None:
        raise OperationalError("SELECT 1", {}, Exception("conexión rechazada"))


def test_servicio_informa_base_de_datos_caida_sin_exponer_detalles(tmp_path: Path) -> None:
    estado = verificar_salud(_SesionSinBaseDeDatos(), tmp_path)  # type: ignore[arg-type]
    assert estado.model_dump() == {
        "estado": "error",
        "base_datos": "error",
        "revision_migracion": None,
        "archivos": "ok",
    }


def test_endpoint_devuelve_503_si_la_base_de_datos_falla(cliente: TestClient) -> None:
    app.dependency_overrides[obtener_sesion] = lambda: _SesionSinBaseDeDatos()
    respuesta = cliente.get("/api/v1/salud")
    assert respuesta.status_code == 503
    assert respuesta.json()["base_datos"] == "error"
    assert "conexión rechazada" not in respuesta.text
