"""Endpoint de salud: comunicación real con PostgreSQL y volumen de archivos."""

from pathlib import Path
from types import SimpleNamespace

import pytest
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.api.v1 import salud
from app.main import app
from tests.conftest import configuracion_alembic


@pytest.fixture
def cliente(motor: Engine) -> TestClient:
    return TestClient(app)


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


def test_salud_503_si_el_volumen_de_archivos_no_existe(
    cliente: TestClient, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    falsa = SimpleNamespace(archivos_dir=tmp_path / "no-existe")
    monkeypatch.setattr(salud, "obtener_configuracion", lambda: falsa)
    respuesta = cliente.get("/api/v1/salud")
    assert respuesta.status_code == 503
    assert respuesta.json()["archivos"] == "error"
    assert respuesta.json()["base_datos"] == "ok"
