"""Sembrado del catálogo inicial (`python -m app.sembrar_catalogo`).

Lo que importa de un sembrador es que se pueda volver a ejecutar sin pensarlo —en una
instalación a medio sembrar, o tras añadir productos al archivo— sin duplicar nada ni
tocar existencias."""

import json

from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.sembrar_catalogo import ARCHIVO, sembrar
from tests.utilidades_api import bd, escalar, filas, vaciar_tablas  # noqa: F401

DATOS = json.loads(ARCHIVO.read_text(encoding="utf-8"))


def test_siembra_el_catalogo_completo(bd: Session, motor: Engine) -> None:
    resumen = sembrar(bd, DATOS)

    assert resumen.productos == len(DATOS["productos"])
    assert resumen.proveedores == len(DATOS["proveedores"])
    assert escalar(motor, "SELECT count(*) FROM producto") == len(DATOS["productos"])
    assert escalar(motor, "SELECT count(*) FROM proveedor") == len(DATOS["proveedores"])


def test_repetirlo_no_duplica_nada(bd: Session, motor: Engine) -> None:
    sembrar(bd, DATOS)
    resumen = sembrar(bd, DATOS)

    assert resumen.productos == 0
    assert resumen.proveedores == 0
    assert escalar(motor, "SELECT count(*) FROM producto") == len(DATOS["productos"])


def test_el_catalogo_sembrado_no_mueve_inventario(bd: Session, motor: Engine) -> None:
    """RN-02: solo la confirmación de una entrada mueve existencias."""
    sembrar(bd, DATOS)

    assert escalar(motor, "SELECT count(*) FROM movimiento_inventario") == 0
    assert escalar(motor, "SELECT count(*) FROM historial_costo") == 0
    assert escalar(motor, "SELECT count(*) FROM producto WHERE existencias <> 0") == 0
    assert escalar(motor, "SELECT count(*) FROM producto WHERE costo_habitual IS NOT NULL") == 0


def test_cada_producto_queda_con_el_codigo_de_su_proveedor(bd: Session, motor: Engine) -> None:
    """Es el motivo de sembrarlo: que la lectura con IA lo reconozca (RF-23)."""
    sembrar(bd, DATOS)

    codigos = {
        (f["codigo_interno"], f["codigo_proveedor"])
        for f in filas(
            motor,
            "SELECT p.codigo_interno, pp.codigo_proveedor FROM producto p "
            "JOIN producto_proveedor pp ON pp.producto_id = p.id",
        )
    }
    esperados = {(d["codigo_interno"], d["codigo_proveedor"]) for d in DATOS["productos"]}
    assert codigos == esperados
