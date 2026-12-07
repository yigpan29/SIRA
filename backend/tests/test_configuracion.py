"""La URL de conexión admite contraseñas con caracteres especiales (sin codificar a mano)."""

import pytest
from sqlalchemy import make_url

from app.core.config import Configuracion

CONTRASENA_DIFICIL = "p@ss:w/rd#%?&ñ"


def test_url_desde_partes_con_contrasena_especial(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("POSTGRES_PASSWORD", CONTRASENA_DIFICIL)
    monkeypatch.setenv("POSTGRES_HOST", "db")
    url = Configuracion().url_base_datos
    # Ida y vuelta por texto (como hace Alembic) conserva la contraseña exacta.
    reconstruida = make_url(url.render_as_string(hide_password=False))
    assert reconstruida.password == CONTRASENA_DIFICIL
    assert (reconstruida.host, reconstruida.port, reconstruida.database) == ("db", 5432, "sira")


def test_database_url_tiene_prioridad(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://u:c@otro:5433/x_test")
    assert Configuracion().url_base_datos.host == "otro"


def test_sin_credenciales_falla_con_mensaje_claro(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("POSTGRES_PASSWORD", raising=False)
    with pytest.raises(RuntimeError, match="POSTGRES_PASSWORD"):
        _ = Configuracion().url_base_datos
