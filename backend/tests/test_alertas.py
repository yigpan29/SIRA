"""Alertas internas de existencias contra PostgreSQL real (RF-08, RN-21 a RN-26).

Se prueba el ciclo completo que pide el criterio de aceptación de la issue 08, moviendo
inventario por la API y mirando `GET /alertas` después de cada movimiento:

- la alerta aparece cuando las existencias bajan al punto de reorden (CP-12);
- pasa a crítica al agotarse, **sin duplicarse** (CP-13, RN-23);
- se resuelve sola cuando una entrada repone las existencias (CP-14, RN-24);
- un producto desactivado desaparece de las alertas (CP-16);
- el contador cuenta productos, no filas de una página.

No hay nada que «generar»: la alerta es el estado del producto leído al consultar, así que
estas pruebas son también la prueba de que no hace falta tabla ni tarea programada (PRD §9).
"""

from typing import Any

from fastapi.testclient import TestClient

from tests.test_confirmacion_api import (  # noqa: F401  (ayudantes reutilizados)
    LINEA_BASICA,
    agregar_linea_ok,
    confirmar_ok,
    manual_ok,
)
from tests.utilidades_api import (  # noqa: F401  (fixtures reutilizados)
    ajuste,
    api,
    crear_producto,
    crear_unidad,
    salida,
)

URL = "/api/v1/alertas"


def alertas(api: TestClient, **parametros: Any) -> dict[str, Any]:
    respuesta = api.get(URL, params=parametros or None)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def por_producto(cuerpo: dict[str, Any], producto_id: int) -> dict[str, Any] | None:
    coincidencias = [a for a in cuerpo["alertas"] if a["producto_id"] == producto_id]
    assert len(coincidencias) <= 1, f"alerta duplicada para el producto {producto_id}"
    return coincidencias[0] if coincidencias else None


def producto(api: TestClient, codigo: str, existencias: str, punto: str, **otros: Any) -> int:
    unidad = otros.pop("unidad", None) or crear_unidad(api, f"Unidad {codigo}", codigo.lower()[:8])
    return crear_producto(
        api,
        unidad,
        codigo,
        existencias_iniciales=existencias,
        punto_reorden=punto,
        **otros,
    )["id"]


def reponer(api: TestClient, producto_id: int, cantidad: str) -> None:
    """Una entrada manual confirmada que suma `cantidad` unidades (RF-31, RF-33)."""
    entrada = manual_ok(api, motivo="Reposición de prueba")
    entrada = agregar_linea_ok(
        api, entrada["id"], producto_id=producto_id, **{**LINEA_BASICA, "cantidad": cantidad}
    )
    confirmar_ok(api, entrada["id"])


# --- Sin alertas ---------------------------------------------------------------------


def test_un_catalogo_disponible_no_tiene_alertas(api: TestClient) -> None:
    producto(api, "DIS-01", existencias="50", punto="20")

    cuerpo = alertas(api)

    assert cuerpo == {"total": 0, "criticas": 0, "advertencias": 0, "alertas": []}


def test_un_producto_justo_por_encima_del_punto_no_alerta(api: TestClient) -> None:
    """21 con umbral 20 está disponible: la alerta empieza en el umbral, no antes."""
    producto(api, "LIM-01", existencias="21", punto="20")

    assert alertas(api)["total"] == 0


# --- Generación y niveles (CP-12, CP-13, RN-23) --------------------------------------


def test_una_salida_que_llega_al_punto_de_reorden_genera_una_advertencia(
    api: TestClient,
) -> None:
    """CP-12: existencias 21, umbral 20, salida de 1 → REABASTECER con una sola alerta."""
    producto_id = producto(api, "CEM-42", existencias="21", punto="20", nombre="Cemento gris")

    assert salida(api, producto_id, "1").status_code == 201

    cuerpo = alertas(api)
    assert (cuerpo["total"], cuerpo["advertencias"], cuerpo["criticas"]) == (1, 1, 0)
    alerta = por_producto(cuerpo, producto_id)
    assert alerta is not None
    assert alerta["estado"] == "REABASTECER"
    assert alerta["nivel"] == "ADVERTENCIA"
    assert alerta["nombre"] == "Cemento gris"
    assert alerta["existencias"] == "20.0000"
    assert alerta["punto_reorden"] == "20.0000"
    # Al punto justo no le falta nada para alcanzarlo.
    assert alerta["faltante"] == "0.0000"


def test_agotarse_sube_el_nivel_de_la_misma_alerta_sin_duplicarla(api: TestClient) -> None:
    """CP-13: de advertencia a crítica se actualiza la misma condición (RN-23)."""
    producto_id = producto(api, "ARE-01", existencias="20", punto="20")
    assert alertas(api)["advertencias"] == 1

    assert salida(api, producto_id, "20").status_code == 201

    cuerpo = alertas(api)
    assert (cuerpo["total"], cuerpo["criticas"], cuerpo["advertencias"]) == (1, 1, 0)
    alerta = por_producto(cuerpo, producto_id)
    assert alerta is not None
    assert (alerta["estado"], alerta["nivel"]) == ("AGOTADO", "CRITICA")
    assert alerta["existencias"] == "0.0000"
    assert alerta["faltante"] == "20.0000"


def test_un_ajuste_a_la_baja_genera_la_alerta_y_uno_al_alza_la_resuelve(
    api: TestClient,
) -> None:
    """RN-22: el ajuste por conteo físico recalcula el estado en los dos sentidos."""
    producto_id = producto(api, "AJU-01", existencias="50", punto="20")

    assert ajuste(api, producto_id, "5").status_code == 201
    assert por_producto(alertas(api), producto_id) is not None

    assert ajuste(api, producto_id, "40").status_code == 201
    assert por_producto(alertas(api), producto_id) is None


# --- Resolución automática (CP-14, RN-24) --------------------------------------------


def test_una_entrada_confirmada_resuelve_la_alerta(api: TestClient) -> None:
    """CP-14: agotado con umbral 20, entra 50 → DISPONIBLE y la alerta desaparece."""
    producto_id = producto(api, "REP-01", existencias="0", punto="20")
    assert alertas(api)["criticas"] == 1

    reponer(api, producto_id, "50")

    assert alertas(api) == {"total": 0, "criticas": 0, "advertencias": 0, "alertas": []}


def test_el_ejemplo_del_prd_recorre_el_ciclo_completo(api: TestClient) -> None:
    """PRD §6.3: 15/20 advierte, +50 resuelve, −45 vuelve a advertir y agotarse es crítica."""
    producto_id = producto(api, "PRD-01", existencias="15", punto="20")
    assert por_producto(alertas(api), producto_id)["nivel"] == "ADVERTENCIA"

    reponer(api, producto_id, "50")  # 65
    assert por_producto(alertas(api), producto_id) is None

    assert salida(api, producto_id, "45").status_code == 201  # 20
    assert por_producto(alertas(api), producto_id)["nivel"] == "ADVERTENCIA"

    assert salida(api, producto_id, "20").status_code == 201  # 0
    assert por_producto(alertas(api), producto_id)["nivel"] == "CRITICA"


def test_desactivar_un_producto_lo_saca_de_las_alertas(api: TestClient) -> None:
    """CP-16, RN-24: un producto desactivado no pide atención."""
    producto_id = producto(api, "DES-01", existencias="0", punto="20")
    assert alertas(api)["total"] == 1

    respuesta = api.patch(f"/api/v1/productos/{producto_id}", json={"activo": False})
    assert respuesta.status_code == 200, respuesta.text

    assert alertas(api)["total"] == 0


def test_subir_el_punto_de_reorden_genera_la_alerta_y_bajarlo_la_resuelve(
    api: TestClient,
) -> None:
    """RN-22: modificar el umbral recalcula el estado, sin tocar existencias."""
    producto_id = producto(api, "UMB-01", existencias="10", punto="5")
    assert alertas(api)["total"] == 0

    assert api.patch(f"/api/v1/productos/{producto_id}", json={"punto_reorden": "20"}).status_code == 200
    assert por_producto(alertas(api), producto_id)["nivel"] == "ADVERTENCIA"

    assert api.patch(f"/api/v1/productos/{producto_id}", json={"punto_reorden": "5"}).status_code == 200
    assert por_producto(alertas(api), producto_id) is None


# --- Orden, contador y límite --------------------------------------------------------


def test_las_criticas_van_primero_y_despues_el_mayor_deficit_relativo(
    api: TestClient,
) -> None:
    """RF-06: primero lo agotado, luego lo que está proporcionalmente más lejos del umbral."""
    unidad = crear_unidad(api, "Unidad", "und")
    disponible = producto(api, "ORD-OK", existencias="99", punto="10", unidad=unidad)
    agotado = producto(api, "ORD-AGO", existencias="0", punto="10", unidad=unidad)
    # Le falta la mitad del umbral.
    medio = producto(api, "ORD-MED", existencias="5", punto="10", unidad=unidad)
    # Le falta una décima parte: menos urgente que el anterior.
    casi = producto(api, "ORD-CAS", existencias="9", punto="10", unidad=unidad)

    cuerpo = alertas(api)

    assert [a["producto_id"] for a in cuerpo["alertas"]] == [agotado, medio, casi]
    assert disponible not in [a["producto_id"] for a in cuerpo["alertas"]]
    assert (cuerpo["total"], cuerpo["criticas"], cuerpo["advertencias"]) == (3, 1, 2)


def test_el_contador_no_depende_del_limite_de_la_lista(api: TestClient) -> None:
    """RF-08: el contador dice cuántos productos piden atención, no cuántos se muestran."""
    unidad = crear_unidad(api, "Unidad", "und")
    for i in range(5):
        producto(api, f"LIM-{i}", existencias="0", punto="10", unidad=unidad)

    cuerpo = alertas(api, limite=2)

    assert len(cuerpo["alertas"]) == 2
    assert cuerpo["total"] == 5
    assert cuerpo["criticas"] == 5


def test_el_limite_se_valida(api: TestClient) -> None:
    assert api.get(URL, params={"limite": 0}).status_code == 422
    assert api.get(URL, params={"limite": 101}).status_code == 422


def test_sin_sesion_no_se_consultan_las_alertas(api: TestClient) -> None:
    """RF-02: una ruta privada no responde sin sesión."""
    api.cookies.clear()
    assert api.get(URL).status_code == 401


# --- Aviso del cambio de estado (RN-22) ----------------------------------------------


def test_el_movimiento_informa_del_estado_anterior_y_del_nuevo(api: TestClient) -> None:
    """La pantalla anuncia que el movimiento acaba de generar la alerta, sin comparar
    existencias con el umbral por su cuenta (RN-25)."""
    producto_id = producto(api, "AVI-01", existencias="21", punto="20")

    cuerpo = salida(api, producto_id, "1").json()

    assert cuerpo["estado_anterior"] == "DISPONIBLE"
    assert cuerpo["estado_existencias"] == "REABASTECER"


def test_un_movimiento_que_no_cambia_el_estado_lo_dice_igual(api: TestClient) -> None:
    producto_id = producto(api, "AVI-02", existencias="50", punto="20")

    cuerpo = salida(api, producto_id, "1").json()

    assert cuerpo["estado_anterior"] == cuerpo["estado_existencias"] == "DISPONIBLE"


def test_la_confirmacion_informa_del_estado_de_cada_linea(api: TestClient) -> None:
    """CP-14 desde la confirmación: la entrada que repone dice que resolvió la alerta."""
    producto_id = producto(api, "AVI-03", existencias="0", punto="20")
    entrada = manual_ok(api, motivo="Reposición de prueba")
    entrada = agregar_linea_ok(
        api, entrada["id"], producto_id=producto_id, **{**LINEA_BASICA, "cantidad": "50"}
    )

    linea = confirmar_ok(api, entrada["id"])["lineas"][0]

    assert linea["estado_anterior"] == "AGOTADO"
    assert linea["estado_posterior"] == "DISPONIBLE"
