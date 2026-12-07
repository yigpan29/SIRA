"""Sembrado de la cuenta preconfigurada desde el entorno (PRD §3)."""

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import Engine, text
from sqlalchemy.orm import Session

from app.core.seguridad import verificar_contrasena
from app.db.session import abrir_sesion
from app.models.cuenta_acceso import CuentaAcceso
from app.repositories import sesiones
from app.services.cuenta_administrativa import (
    ConfiguracionCuentaInvalida,
    asegurar_cuenta_administrativa,
)


@pytest.fixture
def bd(motor: Engine) -> Iterator[Session]:
    with motor.begin() as con:
        con.execute(text("TRUNCATE sesion, intento_inicio_sesion, auditoria, cuenta_acceso RESTART IDENTITY CASCADE"))
    with abrir_sesion() as sesion:
        yield sesion


def test_crea_la_cuenta_una_sola_vez(bd: Session) -> None:
    assert asegurar_cuenta_administrativa(bd, " Admin ", "contraseña-inicial") == "creada"
    assert asegurar_cuenta_administrativa(bd, "admin", "contraseña-inicial") == "sin_cambios"
    cuentas = bd.query(CuentaAcceso).all()
    assert len(cuentas) == 1 and cuentas[0].identificador == "admin"
    assert verificar_contrasena(cuentas[0].hash_contrasena, "contraseña-inicial")


def test_cambiar_la_contrasena_actualiza_el_hash_y_revoca_sesiones(bd: Session) -> None:
    asegurar_cuenta_administrativa(bd, "admin", "contraseña-inicial")
    cuenta = bd.query(CuentaAcceso).one()
    ahora = datetime.now(UTC)
    sesiones.crear(bd, cuenta.id, "a" * 64, "csrf", ahora, ahora + timedelta(hours=8))
    bd.commit()

    assert asegurar_cuenta_administrativa(bd, "admin", "contraseña-nueva-123") == "actualizada"
    bd.expire_all()
    assert verificar_contrasena(bd.query(CuentaAcceso).one().hash_contrasena, "contraseña-nueva-123")
    assert bd.execute(text("SELECT revocada_en IS NOT NULL FROM sesion")).scalar_one()


def test_cambiar_el_identificador_renombra_la_unica_cuenta(bd: Session) -> None:
    asegurar_cuenta_administrativa(bd, "admin", "contraseña-inicial")
    assert asegurar_cuenta_administrativa(bd, "encargada", "contraseña-inicial") == "actualizada"
    assert [c.identificador for c in bd.query(CuentaAcceso).all()] == ["encargada"]


@pytest.mark.parametrize(("identificador", "contrasena"), [("admin", "corta"), ("   ", "contraseña-larga-ok")])
def test_rechaza_configuracion_invalida(bd: Session, identificador: str, contrasena: str) -> None:
    with pytest.raises(ConfiguracionCuentaInvalida):
        asegurar_cuenta_administrativa(bd, identificador, contrasena)
    assert bd.query(CuentaAcceso).count() == 0


def test_la_contrasena_minima_es_de_8_caracteres(bd: Session) -> None:
    with pytest.raises(ConfiguracionCuentaInvalida, match="al menos 8 caracteres"):
        asegurar_cuenta_administrativa(bd, "admin", "x" * 7)
    assert bd.query(CuentaAcceso).count() == 0
    assert asegurar_cuenta_administrativa(bd, "admin", "x" * 8) == "creada"
