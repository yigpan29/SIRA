"""Valores por omisión de una línea: factor implícito y clasificación normal.

Decisión de la dirección del proyecto (2026-12-10) para que registrar una entrada cueste
menos pasos, dentro de lo que ya permiten las reglas del PRD:

- **RN-05** exige confirmar el factor de conversión *«si la factura usa otra
  presentación»*. Cuando la unidad de la factura **es** la unidad base del producto no hay
  presentación que convertir: el factor es 1 y no se pide.
- **RN-16** dice que la persona confirma la clasificación y que *«un descuento no se
  considera automáticamente una promoción»*. Una línea **sin** descuento se registra como
  costo normal; una línea **con** descuento sigue pidiendo que la persona elija, porque
  ahí la diferencia entre rebaja y promoción decide si se mueve el costo habitual (RN-14).

Las dos reglas viven en un solo sitio (`costos.clasificacion_efectiva` y
`entradas.factor_efectivo`) y las consumen requisitos, previsualización y confirmación
(AGENTS §5). Aquí se comprueban las dos capas: la función pura y el efecto real sobre
PostgreSQL al confirmar."""

from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from app.models.enums import TipoCosto
from app.services import costos
from app.services.entradas import normalizar_unidad
from tests.test_confirmacion_api import (  # noqa: F401  (fixtures y ayudantes reutilizados)
    agregar_linea_ok,
    confirmar_ok,
    corregir_linea_ok,
    manual_ok,
    requisitos,
)
from tests.utilidades_api import (  # noqa: F401  (fixtures reutilizados)
    api,
    crear_producto,
    crear_proveedor,
    crear_unidad,
    escalar,
)

D = Decimal
URL = "/api/v1/entradas"


# --- Reglas puras --------------------------------------------------------------------


@pytest.mark.parametrize(
    ("escrito", "esperado"),
    [("und", "und"), ("UND.", "und"), ("unds", "und"), ("Cajas", "caja"), ("", None), (None, None)],
)
def test_la_unidad_se_compara_sin_puntuacion_ni_plural(escrito: str | None, esperado: str | None) -> None:
    assert normalizar_unidad(escrito) == esperado


def test_una_unidad_de_dos_letras_no_pierde_la_s() -> None:
    """«ms» o «ds» son abreviaturas, no plurales: recortarlas inventaría otra unidad."""
    assert normalizar_unidad("ms") == "ms"


def test_sin_descuento_la_clasificacion_es_normal() -> None:
    assert costos.clasificacion_efectiva(None, None) is TipoCosto.NORMAL
    assert costos.clasificacion_efectiva(None, D("0")) is TipoCosto.NORMAL


def test_con_descuento_la_clasificacion_es_promocional_por_omision() -> None:
    assert costos.clasificacion_efectiva(None, D("2.50")) is TipoCosto.PROMOCIONAL


def test_lo_que_la_persona_eligio_manda_siempre() -> None:
    assert costos.clasificacion_efectiva(TipoCosto.PROMOCIONAL, None) is TipoCosto.PROMOCIONAL
    assert costos.clasificacion_efectiva(TipoCosto.NORMAL, D("2.50")) is TipoCosto.NORMAL


@pytest.mark.parametrize("descuento", [None, D("0"), D("2.50")])
def test_promocion_detectada_se_selecciona_por_omision(descuento: Decimal | None) -> None:
    assert costos.clasificacion_efectiva(None, descuento, True) is TipoCosto.PROMOCIONAL
    assert costos.clasificacion_efectiva(TipoCosto.NORMAL, descuento, True) is TipoCosto.NORMAL


# --- Efecto en la revisión y en la confirmación --------------------------------------


def _entrada_con_linea(api: TestClient, *, unidad_factura: str, **linea: Any) -> tuple[dict[str, Any], int]:
    """Entrada manual con un producto cuya unidad base es «Unidad / und» y una línea sin
    factor ni clasificación escritos."""
    unidad = crear_unidad(api, "Unidad", "und")
    producto = crear_producto(api, unidad, "TOR-01", nombre="Tornillo de 2 pulgadas")
    entrada = manual_ok(api, motivo="Compra de contado sin factura")
    entrada = agregar_linea_ok(
        api,
        entrada["id"],
        producto_id=producto["id"],
        descripcion="Tornillo de 2 pulgadas",
        cantidad="10",
        unidad=unidad_factura,
        costo_unitario="1.50",
        **linea,
    )
    return entrada, producto["id"]


def test_una_linea_en_la_unidad_base_no_pide_factor_ni_clasificacion(api: TestClient) -> None:
    """El caso corriente: la factura viene en «und», el producto se mide en «und» y la
    línea no tiene descuento. No queda ningún requisito que atender."""
    entrada, _ = _entrada_con_linea(api, unidad_factura="und")

    assert requisitos(entrada) == []
    assert entrada["puede_confirmarse"] is True
    linea = entrada["lineas"][0]
    assert linea["factor_conversion"] is None, "no se escribe en la línea antes de confirmar"
    assert D(linea["factor_efectivo"]) == D(1)
    assert linea["tipo_costo"] is None
    assert linea["tipo_costo_efectivo"] == "NORMAL"


def test_promocion_detectada_se_previsualiza_y_confirma_sin_fijar_costo_habitual(
    api: TestClient, motor: Engine
) -> None:
    entrada, producto_id = _entrada_con_linea(api, unidad_factura="und")
    linea_id = entrada["lineas"][0]["id"]
    with motor.begin() as conexion:
        conexion.execute(text(
            "UPDATE entrada_detalle SET datos_originales = CAST(:datos AS jsonb) WHERE id = :id"
        ), {"datos": '{"promocion_sugerida": true, "monetario": {"texto_original": "OFERTA"}}', "id": linea_id})
    revisada = api.get(f"{URL}/{entrada['id']}").json()
    assert revisada["lineas"][0]["promocion_sugerida"] is True
    assert revisada["lineas"][0]["tipo_costo"] is None
    assert revisada["lineas"][0]["tipo_costo_efectivo"] == "PROMOCIONAL"
    assert revisada["puede_confirmarse"] is True
    confirmado = confirmar_ok(api, entrada["id"])
    assert confirmado["lineas"][0]["tipo_costo"] == "PROMOCIONAL"
    assert escalar(motor, "SELECT costo_habitual FROM producto WHERE id = :id", id=producto_id) is None
    assert escalar(motor, "SELECT tipo FROM historial_costo WHERE producto_id = :id", id=producto_id) == "PROMOCIONAL"


def test_la_previsualizacion_compara_con_el_costo_registrado_sin_escribir_nada(
    api: TestClient,
) -> None:
    """RF-32 y RN-13: con el factor implícito, lo que entraría y la variación frente al
    costo habitual se ven sin que la persona toque la línea."""
    entrada, _ = _entrada_con_linea(api, unidad_factura="und")
    linea = entrada["lineas"][0]

    assert D(linea["cantidad_base"]) == D(10)
    assert D(linea["costo_neto"]) == D("1.50")
    assert linea["variacion"] is not None
    assert linea["variacion"]["sentido"] == "SIN_REFERENCIA", "el producto no tenía costo"
    assert linea["variacion"]["porcentaje"] is None, "sin costo anterior es N/D, nunca 0 (RN-13)"


@pytest.mark.parametrize("unidad", ["und", "Unidad", "UNIDADES", "pza"])
def test_por_unidad_el_factor_es_uno_aunque_el_producto_se_mida_en_otra_cosa(
    api: TestClient, unidad: str
) -> None:
    saco = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, saco, "CEM-01", nombre="Cemento")
    entrada = manual_ok(api, motivo="Compra de contado sin factura")

    entrada = agregar_linea_ok(
        api, entrada["id"], producto_id=producto["id"], cantidad="3", unidad=unidad,
        costo_unitario="2.00",
    )

    assert D(entrada["lineas"][0]["factor_efectivo"]) == D(1)


def test_una_linea_por_unidad_sin_producto_ya_trae_factor_uno(api: TestClient) -> None:
    entrada = manual_ok(api, motivo="Compra de contado sin factura")

    entrada = agregar_linea_ok(api, entrada["id"], cantidad="7", unidad="und")

    assert D(entrada["lineas"][0]["factor_efectivo"]) == D(1)
    assert D(entrada["lineas"][0]["cantidad_base"]) == D(7)


def test_el_importe_de_una_linea_a_mano_sigue_a_sus_cifras(api: TestClient) -> None:
    entrada = manual_ok(api, motivo="Compra de contado sin factura")
    entrada = agregar_linea_ok(api, entrada["id"], cantidad="2", costo_unitario="5.00")
    linea = entrada["lineas"][0]
    assert D(linea["importe"]) == D("10.00")

    respuesta = api.patch(
        f"/api/v1/entradas/{entrada['id']}/lineas/{linea['id']}", json={"cantidad": "4"}
    )

    assert respuesta.status_code == 200, respuesta.text
    assert D(respuesta.json()["lineas"][0]["importe"]) == D("20.00")


def test_otra_presentacion_si_pide_el_factor(api: TestClient) -> None:
    """RN-05: una caja no se presupone igual a una unidad."""
    entrada, _ = _entrada_con_linea(api, unidad_factura="caja")

    assert any("unidades por medida: cuánto contiene cada caja" in m for m in requisitos(entrada))
    assert entrada["puede_confirmarse"] is False
    assert entrada["lineas"][0]["factor_efectivo"] is None


def test_una_linea_con_descuento_propone_promocion(api: TestClient) -> None:
    entrada, _ = _entrada_con_linea(api, unidad_factura="und", descuento="3.00")

    assert requisitos(entrada) == []
    assert entrada["puede_confirmarse"] is True
    assert entrada["lineas"][0]["tipo_costo_efectivo"] == "PROMOCIONAL"


def test_una_linea_sin_producto_no_acumula_el_aviso_del_factor(api: TestClient) -> None:
    """Menos ruido: sin producto no hay unidad base con la que comparar, así que el único
    requisito es el que de verdad desbloquea la línea."""
    entrada = manual_ok(api, motivo="Compra de contado sin factura")
    entrada = agregar_linea_ok(
        api,
        entrada["id"],
        descripcion="Algo sin catalogar",
        cantidad="2",
        unidad="und",
        costo_unitario="4.00",
    )
    mensajes = requisitos(entrada)

    assert any("asóciala a un producto" in m for m in mensajes)
    assert not any("unidades por medida" in m for m in mensajes)


def test_al_confirmar_el_factor_y_la_clasificacion_quedan_escritos(api: TestClient, motor: Engine) -> None:
    """Lo implícito deja de serlo en cuanto se registra: la línea y el historial guardan
    el factor 1 y el costo normal, no una regla que haya que volver a aplicar."""
    entrada, producto_id = _entrada_con_linea(api, unidad_factura="UND.")
    confirmado = confirmar_ok(api, entrada["id"])

    assert confirmado["entrada"]["estado"] == "CONFIRMADA"
    assert confirmado["lineas"][0]["tipo_costo"] == "NORMAL"
    assert escalar(motor, "SELECT existencias FROM producto WHERE id = :id", id=producto_id) == D(10)
    assert escalar(
        motor,
        "SELECT factor_conversion FROM entrada_detalle WHERE entrada_id = :id",
        id=entrada["id"],
    ) == D(1)
    assert escalar(
        motor,
        "SELECT tipo_costo FROM entrada_detalle WHERE entrada_id = :id",
        id=entrada["id"],
    ) == "NORMAL"
    assert escalar(
        motor, "SELECT tipo FROM historial_costo WHERE producto_id = :id", id=producto_id
    ) == "NORMAL"
    assert escalar(
        motor, "SELECT costo_habitual FROM producto WHERE id = :id", id=producto_id
    ) == D("1.5000"), "el primer costo normal establece el habitual (RN-15)"


def test_elegir_promocional_sigue_mandando_sobre_el_valor_por_omision(api: TestClient, motor: Engine) -> None:
    """RN-14: una promoción no sustituye el costo habitual, aunque la línea no tuviera
    descuento y el valor por omisión fuera normal."""
    entrada, producto_id = _entrada_con_linea(api, unidad_factura="und")
    linea = entrada["lineas"][0]
    corregir_linea_ok(api, entrada["id"], linea["id"], tipo_costo="PROMOCIONAL")
    confirmar_ok(api, entrada["id"])

    assert escalar(
        motor, "SELECT tipo FROM historial_costo WHERE producto_id = :id", id=producto_id
    ) == "PROMOCIONAL"
    assert escalar(
        motor, "SELECT costo_habitual FROM producto WHERE id = :id", id=producto_id
    ) is None, "solo un costo normal establece el habitual (RN-15)"


def test_un_producto_nuevo_en_la_unidad_base_se_confirma_con_factor_uno(
    api: TestClient, motor: Engine
) -> None:
    """RN-05 y RF-29: el factor implícito también vale para un producto que todavía no
    existe. Se deduce de la unidad de la propuesta, antes de crear el producto, y queda
    escrito en la línea y en el código del proveedor."""
    unidad = crear_unidad(api, "Unidad", "und")
    proveedor = crear_proveedor(api, "Tubos de Prueba")
    entrada = manual_ok(api, proveedor_id=proveedor, motivo="Compra de contado")
    entrada = agregar_linea_ok(
        api,
        entrada["id"],
        codigo="010020",
        descripcion="Tubo de prueba",
        cantidad="75",
        unidad="und",
        costo_unitario="1.04",
        producto_nuevo={
            "nombre": "Tubo de prueba",
            "unidad_base_id": unidad,
            "codigo_proveedor": "010020",
        },
    )
    assert entrada["puede_confirmarse"] is True

    producto_id = confirmar_ok(api, entrada["id"])["lineas"][0]["producto_id"]

    assert escalar(motor, "SELECT existencias FROM producto WHERE id = :id", id=producto_id) == D(75)
    assert escalar(
        motor,
        "SELECT factor_conversion FROM entrada_detalle WHERE entrada_id = :id",
        id=entrada["id"],
    ) == D(1)
    assert escalar(
        motor,
        "SELECT factor_conversion FROM producto_proveedor WHERE producto_id = :id",
        id=producto_id,
    ) == D(1)
