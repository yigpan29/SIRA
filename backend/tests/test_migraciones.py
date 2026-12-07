"""Las migraciones crean el modelo del PRD §9 y coinciden con los modelos SQLAlchemy."""

from alembic import command
from alembic.script import ScriptDirectory
from sqlalchemy import Engine, inspect, text

from tests.conftest import configuracion_alembic

TABLAS_PRD = {
    "cuenta_acceso",
    "categoria",
    "unidad_medida",
    "producto",
    "proveedor",
    "producto_proveedor",
    "entrada",
    "factura",
    "archivo_factura",
    "entrada_detalle",
    "movimiento_inventario",
    "historial_costo",
    "auditoria",
}
# Tablas de soporte de la autenticación (issue 03, decisión de la dirección 2026-12-07):
# sesión con estado en el servidor (RF-01) y límite de intentos (RNF-02). El PRD §9 no las enumera.
TABLAS_AUTENTICACION = {"sesion", "intento_inicio_sesion"}


def test_upgrade_crea_todas_las_tablas_del_prd(motor: Engine) -> None:
    tablas = set(inspect(motor).get_table_names())
    assert tablas == TABLAS_PRD | TABLAS_AUTENTICACION | {"alembic_version"}


def test_base_queda_en_la_ultima_revision(motor: Engine) -> None:
    cabeza = ScriptDirectory.from_config(configuracion_alembic()).get_current_head()
    with motor.connect() as con:
        assert con.execute(text("SELECT version_num FROM alembic_version")).scalar_one() == cabeza


def test_modelos_y_migraciones_no_tienen_diferencias(motor: Engine) -> None:
    # Falla si un modelo cambió sin su migración correspondiente.
    command.check(configuracion_alembic())


def test_downgrade_y_upgrade_completos(motor: Engine) -> None:
    configuracion = configuracion_alembic()
    command.downgrade(configuracion, "base")
    assert set(inspect(motor).get_table_names()) == {"alembic_version"}
    command.upgrade(configuracion, "head")
    assert TABLAS_PRD | TABLAS_AUTENTICACION <= set(inspect(motor).get_table_names())
