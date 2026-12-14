"""Sembrado de datos de demostración (`python -m app.sembrar_demostracion`).

Lo que importa de este sembrador es que no haga trampa: las existencias y los costos que
deja en pantalla tienen que venir de compras confirmadas de verdad (RN-02, RN-12), no de
una escritura directa, y volver a ejecutarlo no puede comprar dos veces lo mismo (RN-06).
"""

import json
from decimal import Decimal

import pytest
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.sembrar_demostracion import ARCHIVO, sembrar
from app.services import catalogos, inventario, productos, proveedores
from tests.utilidades_api import bd, escalar, filas, id_actor, vaciar_tablas  # noqa: F401

DATOS_REALES = json.loads(ARCHIVO.read_text(encoding="utf-8"))

PROVEEDOR = "Ferretería Ficticia, S.A."


def _catalogo(bd: Session, motor: Engine) -> dict[str, int]:
    """Lo que el sembrado da por hecho: unidad, proveedor y productos ya registrados."""
    actor_id = id_actor(motor)
    unidad = catalogos.crear_unidad(bd, "Unidad", "und", actor_id)
    proveedores.crear(bd, actor_id, nombre_comercial=PROVEEDOR)
    for codigo, nombre in (("DEM-001", "Codo PVC de prueba"), ("DEM-002", "Llave de prueba")):
        productos.crear(
            bd,
            actor_id,
            codigo_interno=codigo,
            nombre=nombre,
            unidad_base_id=unidad.id,
            existencias_iniciales=Decimal("5"),
        )
    bd.commit()
    return {"actor_id": actor_id}


def _datos(*entradas: dict, existencias: str = "6") -> dict:
    return {
        "categorias": ["Adhesivos de prueba"],
        "productos": [
            {
                "codigo_interno": "DEM-001",
                "categoria": "Adhesivos de prueba",
                "descripcion": "Codo de prueba para el sembrado de demostración.",
                "punto_reorden": "8",
                "existencias": existencias,
            },
            {
                "codigo_interno": "DEM-002",
                "categoria": "Adhesivos de prueba",
                "descripcion": "Llave de prueba para el sembrado de demostración.",
                "existencias": existencias,
            },
        ],
        "entradas": list(entradas),
    }


def _compra(numero: str, *lineas: dict, fecha: str = "2026-10-05") -> dict:
    return {"proveedor": PROVEEDOR, "numero": numero, "fecha": fecha, "lineas": list(lineas)}


def _linea(codigo: str, costo: str, **otros: object) -> dict:
    return {
        "codigo_interno": codigo,
        "cantidad": "10",
        "unidad": "und",
        "costo_unitario": costo,
        "tipo_costo": "NORMAL",
        **otros,
    }


def test_completa_la_ficha_de_cada_producto(bd: Session, motor: Engine) -> None:
    """Descripción, categoría y punto de reorden: los datos que la ficha tenía vacíos."""
    _catalogo(bd, motor)

    resumen = sembrar(bd, _datos())

    assert resumen.categorias == 1
    assert resumen.fichas == 2
    ficha = filas(
        motor,
        "SELECT p.descripcion, p.punto_reorden, c.nombre AS categoria FROM producto p "
        "JOIN categoria c ON c.id = p.categoria_id WHERE p.codigo_interno = 'DEM-001'",
    )[0]
    assert ficha["descripcion"].startswith("Codo de prueba")
    assert ficha["punto_reorden"] == Decimal("8.0000")
    assert ficha["categoria"] == "Adhesivos de prueba"


def test_la_compra_confirmada_es_la_que_deja_el_costo_y_la_variacion(
    bd: Session, motor: Engine
) -> None:
    """RN-12: el costo habitual y su variación salen de confirmar una entrada."""
    _catalogo(bd, motor)
    datos = _datos(
        _compra("F-001", _linea("DEM-001", "2.00"), fecha="2026-09-01"),
        _compra("F-002", _linea("DEM-001", "2.50"), fecha="2026-10-01"),
    )

    resumen = sembrar(bd, datos)

    assert (resumen.compras, resumen.lineas) == (2, 2)
    assert escalar(motor, "SELECT costo_habitual FROM producto WHERE codigo_interno='DEM-001'") == (
        Decimal("2.5000")
    )
    variaciones = filas(
        motor,
        "SELECT costo_anterior, costo_nuevo FROM historial_costo ORDER BY id",
    )
    # La primera compra no tiene referencia anterior: su variación es N/D (RN-13).
    assert [(v["costo_anterior"], v["costo_nuevo"]) for v in variaciones] == [
        (None, Decimal("2.0000")),
        (Decimal("2.0000"), Decimal("2.5000")),
    ]
    assert escalar(motor, "SELECT count(*) FROM factura WHERE estado = 'CONFIRMADA'") == 2


def test_las_existencias_quedan_en_la_cifra_declarada(bd: Session, motor: Engine) -> None:
    """La compra suma y la salida de almacén deja el conteo que el archivo describe."""
    _catalogo(bd, motor)
    datos = _datos(_compra("F-003", _linea("DEM-001", "2.00")), existencias="6")

    resumen = sembrar(bd, datos)

    # 5 iniciales + 10 compradas − 9 despachadas = 6.
    assert resumen.salidas == 1
    assert escalar(motor, "SELECT existencias FROM producto WHERE codigo_interno='DEM-001'") == (
        Decimal("6.0000")
    )
    movimiento = filas(
        motor,
        "SELECT tipo, cantidad FROM movimiento_inventario WHERE tipo = 'SALIDA'",
    )[0]
    assert movimiento["cantidad"] == Decimal("-9.0000")


def test_repetirlo_no_compra_dos_veces_lo_mismo(bd: Session, motor: Engine) -> None:
    """RN-06: la factura ya registrada para ese proveedor se omite."""
    _catalogo(bd, motor)
    datos = _datos(_compra("F-004", _linea("DEM-001", "2.00")))
    sembrar(bd, datos)
    existencias = escalar(motor, "SELECT existencias FROM producto WHERE codigo_interno='DEM-001'")

    resumen = sembrar(bd, datos)

    assert (resumen.compras, resumen.compras_existentes, resumen.fichas) == (0, 1, 0)
    assert escalar(motor, "SELECT count(*) FROM historial_costo") == 1
    assert escalar(
        motor, "SELECT existencias FROM producto WHERE codigo_interno='DEM-001'"
    ) == existencias


def test_una_promocion_no_sustituye_el_costo_habitual(bd: Session, motor: Engine) -> None:
    """RN-14: la compra promocional queda en el historial, no en el costo habitual."""
    _catalogo(bd, motor)
    datos = _datos(
        _compra("F-005", _linea("DEM-001", "2.00"), fecha="2026-09-01"),
        _compra(
            "F-006",
            _linea("DEM-001", "2.00", tipo_costo="PROMOCIONAL", descuento="4.00"),
            fecha="2026-10-01",
        ),
    )

    sembrar(bd, datos)

    assert escalar(motor, "SELECT costo_habitual FROM producto WHERE codigo_interno='DEM-001'") == (
        Decimal("2.0000")
    )
    assert escalar(motor, "SELECT count(*) FROM historial_costo WHERE tipo = 'PROMOCIONAL'") == 1


def test_a_un_producto_desactivado_no_se_le_compra_nada(bd: Session, motor: Engine) -> None:
    """RN-08: reactivar un producto es decisión de quien lleva el catálogo, no del sembrado."""
    datos_catalogo = _catalogo(bd, motor)
    producto_id = escalar(motor, "SELECT id FROM producto WHERE codigo_interno='DEM-002'")
    productos.actualizar(bd, producto_id, {"activo": False}, datos_catalogo["actor_id"])
    bd.commit()

    resumen = sembrar(bd, _datos(_compra("F-007", _linea("DEM-002", "2.00"))))

    assert resumen.inactivos == ["DEM-002"]
    assert resumen.compras == 0
    assert escalar(motor, "SELECT count(*) FROM historial_costo") == 0
    assert not escalar(motor, "SELECT activo FROM producto WHERE codigo_interno='DEM-002'")


def test_una_salida_nunca_deja_existencias_negativas(bd: Session, motor: Engine) -> None:
    """La cifra declarada por encima de lo que hay no se fuerza: no se despacha nada."""
    _catalogo(bd, motor)

    resumen = sembrar(bd, _datos(existencias="40"))

    assert resumen.salidas == 0
    assert escalar(motor, "SELECT existencias FROM producto WHERE codigo_interno='DEM-001'") == (
        Decimal("5.0000")
    )


@pytest.mark.parametrize("ficha", DATOS_REALES["productos"], ids=lambda f: f["codigo_interno"])
def test_el_archivo_describe_cada_producto_por_completo(ficha: dict) -> None:
    """El motivo del sembrado: ninguna ficha se queda sin descripción ni categoría."""
    assert ficha["descripcion"].strip()
    assert ficha["categoria"].strip()
    assert Decimal(ficha["existencias"]) >= 0


def test_las_facturas_del_archivo_no_se_repiten_por_proveedor() -> None:
    """RN-06: dos compras del mismo proveedor con el mismo número no se podrían registrar."""
    claves = [(e["proveedor"], e["numero"]) for e in DATOS_REALES["entradas"]]
    assert len(claves) == len(set(claves))


def test_el_archivo_no_compra_nada_a_precio_cero() -> None:
    """Un costo en cero haría que la variación siguiente fuera N/D por división (RN-13)."""
    for entrada in DATOS_REALES["entradas"]:
        for linea in entrada["lineas"]:
            assert Decimal(linea["costo_unitario"]) > 0
            assert Decimal(linea["cantidad"]) > 0


def test_el_sembrado_real_no_toca_productos_que_no_existen(bd: Session, motor: Engine) -> None:
    """Sobre una base sin catálogo no inventa productos: los enumera y no compra nada."""
    resumen = sembrar(bd, {**DATOS_REALES, "entradas": []})

    assert sorted(resumen.faltantes) == sorted(
        f["codigo_interno"] for f in DATOS_REALES["productos"]
    )
    assert escalar(motor, "SELECT count(*) FROM producto") == 0


def test_inventario_y_costos_siguen_siendo_los_unicos_que_escriben() -> None:
    """AGENTS §5: el sembrado llama a los servicios; no escribe existencias ni costos."""
    fuente = (ARCHIVO.parent.parent / "sembrar_demostracion.py").read_text(encoding="utf-8")
    assert "producto.existencias =" not in fuente
    assert "costo_habitual =" not in fuente
    assert "HistorialCosto(" not in fuente
    assert inventario.registrar_salida.__name__ in fuente
