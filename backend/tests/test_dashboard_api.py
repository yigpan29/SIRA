"""Dashboard contra PostgreSQL real (RF-03 a RF-07, CP-19).

Lo que se comprueba es la coherencia: que los indicadores, el gráfico de distribución y el
listado de atención digan lo mismo que la base de datos y lo mismo entre sí. Un dashboard
que suma mal es peor que no tenerlo, porque nadie vuelve a creerle.

Las cifras se construyen registrando productos, proveedores y entradas por la API, nunca
escribiendo directamente en las tablas: así se prueba el camino que recorre la aplicación.
"""

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import Engine

from tests.test_confirmacion_api import (  # noqa: F401  (ayudantes reutilizados)
    LINEA_BASICA,
    agregar_linea_ok,
    cancelar,
    confirmar_ok,
    corregir_ok,
    manual_ok,
)
from tests.utilidades_api import (  # noqa: F401  (fixtures reutilizados)
    api,
    crear_categoria,
    crear_producto,
    crear_proveedor,
    crear_unidad,
    escalar,
    salida,
)

URL = "/api/v1/dashboard"


def dashboard(api: TestClient) -> dict[str, Any]:
    respuesta = api.get(URL)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def porcion(cuerpo: dict[str, Any], estado: str) -> int:
    (fila,) = [p for p in cuerpo["distribucion"] if p["estado"] == estado]
    return fila["cantidad"]


def compra(
    api: TestClient,
    producto_id: int,
    *,
    proveedor_id: int | None = None,
    numero: str | None = None,
    **linea: Any,
) -> dict[str, Any]:
    """Una entrada confirmada del producto; con `numero`, además con factura."""
    entrada = manual_ok(
        api,
        motivo="Compra de prueba",
        **({"proveedor_id": proveedor_id} if proveedor_id is not None else {}),
    )
    entrada = agregar_linea_ok(
        api, entrada["id"], producto_id=producto_id, **{**LINEA_BASICA, **linea}
    )
    if numero is not None:
        entrada = corregir_ok(api, entrada["id"], numero=numero, fecha="2026-12-02")
    return confirmar_ok(api, entrada["id"])


# --- Catálogo vacío ------------------------------------------------------------------


def test_un_sistema_sin_datos_muestra_ceros_y_no_inventa_nada(api: TestClient) -> None:
    """Un dashboard recién instalado dice que no hay nada, no deja huecos ni ejemplos."""
    cuerpo = dashboard(api)

    assert cuerpo["indicadores"] == {
        "productos_activos": 0,
        "productos_disponibles": 0,
        "productos_por_reabastecer": 0,
        "productos_agotados": 0,
        "productos_inactivos": 0,
        "proveedores_activos": 0,
        "facturas_registradas": 0,
    }
    assert [p["cantidad"] for p in cuerpo["distribucion"]] == [0, 0, 0]
    assert cuerpo["por_reabastecer"] == [] and cuerpo["agotados"] == []
    assert cuerpo["inversion_por_proveedor"] == []
    assert cuerpo["facturas_recientes"] == []
    assert cuerpo["variaciones_recientes"] == []
    assert cuerpo["total_alertas"] == 0


# --- Indicadores y distribución (RF-03, RF-05) ---------------------------------------


def test_los_indicadores_cuentan_cada_producto_en_un_solo_estado(api: TestClient) -> None:
    """RF-05: la suma de los tres estados activos es la cantidad de productos activos y
    cada producto pertenece a uno solo."""
    unidad = crear_unidad(api, "Unidad", "und")
    crear_producto(api, unidad, "D-01", existencias_iniciales="50", punto_reorden="10")
    crear_producto(api, unidad, "D-02", existencias_iniciales="90", punto_reorden="10")
    crear_producto(api, unidad, "R-01", existencias_iniciales="5", punto_reorden="10")
    crear_producto(api, unidad, "A-01", existencias_iniciales="0", punto_reorden="10")
    inactivo = crear_producto(api, unidad, "I-01", existencias_iniciales="0", punto_reorden="10")
    assert api.patch(f"/api/v1/productos/{inactivo['id']}", json={"activo": False}).status_code == 200

    cuerpo = dashboard(api)
    cifras = cuerpo["indicadores"]

    assert cifras["productos_disponibles"] == 2
    assert cifras["productos_por_reabastecer"] == 1
    assert cifras["productos_agotados"] == 1
    assert cifras["productos_inactivos"] == 1
    assert cifras["productos_activos"] == 4
    # El gráfico no puede contradecir a los indicadores: sale de la misma consulta.
    assert porcion(cuerpo, "DISPONIBLE") == cifras["productos_disponibles"]
    assert porcion(cuerpo, "REABASTECER") == cifras["productos_por_reabastecer"]
    assert porcion(cuerpo, "AGOTADO") == cifras["productos_agotados"]
    assert sum(p["cantidad"] for p in cuerpo["distribucion"]) == cifras["productos_activos"]


def test_los_indicadores_coinciden_con_lo_que_hay_en_postgresql(
    api: TestClient, motor: Engine
) -> None:
    """CP-19: lo que muestra el dashboard es lo que está en la base, consultado aparte."""
    unidad = crear_unidad(api, "Unidad", "und")
    proveedor_id = crear_proveedor(api, "Materiales del Istmo, S.A.")
    crear_proveedor(api, "Ferretería Central")
    producto_id = crear_producto(api, unidad, "CEM-01", existencias_iniciales="5", punto_reorden="10")["id"]
    compra(api, producto_id, proveedor_id=proveedor_id, numero="F-001")

    cifras = dashboard(api)["indicadores"]

    assert cifras["proveedores_activos"] == escalar(
        motor, "SELECT count(*) FROM proveedor WHERE activo"
    )
    assert cifras["facturas_registradas"] == escalar(
        motor, "SELECT count(*) FROM factura WHERE estado = 'CONFIRMADA'"
    )
    assert cifras["productos_activos"] == escalar(
        motor, "SELECT count(*) FROM producto WHERE activo"
    )
    assert cifras["productos_agotados"] == escalar(
        motor, "SELECT count(*) FROM producto WHERE activo AND existencias <= 0"
    )
    assert cifras["productos_por_reabastecer"] == escalar(
        motor,
        "SELECT count(*) FROM producto WHERE activo AND existencias > 0 "
        "AND existencias <= punto_reorden",
    )


def test_una_entrada_cancelada_no_cuenta_como_factura_registrada(api: TestClient) -> None:
    """RF-03: los borradores y las canceladas no son facturas confirmadas."""
    unidad = crear_unidad(api, "Unidad", "und")
    proveedor_id = crear_proveedor(api, "Proveedor Ficticio S.A.")
    producto_id = crear_producto(api, unidad, "CAN-01", existencias_iniciales="50")["id"]
    entrada = manual_ok(api, proveedor_id=proveedor_id, motivo="Carga por error")
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto_id, **LINEA_BASICA)
    corregir_ok(api, entrada["id"], numero="X-999", fecha="2026-12-02")
    assert cancelar(api, entrada["id"]).status_code == 200

    assert dashboard(api)["indicadores"]["facturas_registradas"] == 0


def test_un_proveedor_desactivado_no_cuenta_como_activo(api: TestClient) -> None:
    proveedor_id = crear_proveedor(api, "Proveedor Retirado")
    assert api.patch(f"/api/v1/proveedores/{proveedor_id}", json={"activo": False}).status_code == 200

    assert dashboard(api)["indicadores"]["proveedores_activos"] == 0


# --- Atención: gráfico comparativo y listado (RF-06, RF-07) --------------------------


def test_la_atencion_trae_existencias_punto_de_reorden_y_unidad_de_cada_producto(
    api: TestClient,
) -> None:
    """RF-06: cada producto muestra ambos valores en su unidad de inventario."""
    unidad = crear_unidad(api, "Saco", "sco")
    producto_id = crear_producto(
        api, unidad, "CEM-42", nombre="Cemento gris 42.5 kg",
        existencias_iniciales="5", punto_reorden="20",
    )["id"]

    (fila,) = dashboard(api)["por_reabastecer"]

    assert fila["producto_id"] == producto_id
    assert fila["nombre"] == "Cemento gris 42.5 kg"
    assert fila["codigo_interno"] == "CEM-42"
    assert fila["unidad_base"]["abreviatura"] == "sco"
    assert fila["existencias"] == "5.0000"
    assert fila["punto_reorden"] == "20.0000"
    assert fila["faltante"] == "15.0000"
    assert (fila["estado"], fila["nivel"]) == ("REABASTECER", "ADVERTENCIA")


def test_la_atencion_separa_los_agotados_y_ordena_por_mayor_deficit(api: TestClient) -> None:
    """RF-06: el gráfico es de los que están por reabastecer, del mayor déficit relativo
    al menor; los agotados van aparte porque su barra siempre mediría cero."""
    unidad = crear_unidad(api, "Unidad", "und")
    crear_producto(api, unidad, "Z-OK", existencias_iniciales="99", punto_reorden="10")
    agotado = crear_producto(api, unidad, "Z-AGO", existencias_iniciales="0", punto_reorden="10")["id"]
    medio = crear_producto(api, unidad, "Z-MED", existencias_iniciales="2", punto_reorden="10")["id"]
    casi = crear_producto(api, unidad, "Z-CAS", existencias_iniciales="9", punto_reorden="10")["id"]

    cuerpo = dashboard(api)

    assert [f["producto_id"] for f in cuerpo["por_reabastecer"]] == [medio, casi]
    assert [f["producto_id"] for f in cuerpo["agotados"]] == [agotado]
    assert all(f["estado"] == "REABASTECER" for f in cuerpo["por_reabastecer"])
    assert cuerpo["total_alertas"] == 3
    assert (cuerpo["criticas"], cuerpo["advertencias"]) == (1, 2)


def test_muchos_agotados_no_desplazan_a_los_que_piden_reabastecerse(api: TestClient) -> None:
    """Decisión de la dirección (2026-12-13): un catálogo lleno de agotados dejaba el
    gráfico con barras en cero y sin los productos que sí tienen algo que mostrar."""
    unidad = crear_unidad(api, "Unidad", "und")
    for i in range(10):
        crear_producto(api, unidad, f"AGO-{i:02d}", existencias_iniciales="0", punto_reorden="10")
    bajo = crear_producto(api, unidad, "BAJO-01", existencias_iniciales="3", punto_reorden="10")["id"]

    cuerpo = dashboard(api)

    assert [f["producto_id"] for f in cuerpo["por_reabastecer"]] == [bajo]
    assert len(cuerpo["agotados"]) == 8
    assert cuerpo["total_alertas"] == 11


def test_la_atencion_no_incluye_productos_desactivados(api: TestClient) -> None:
    """CP-16: un producto desactivado no aparece ni en el gráfico ni en el listado."""
    unidad = crear_unidad(api, "Unidad", "und")
    producto = crear_producto(api, unidad, "INA-01", existencias_iniciales="0", punto_reorden="10")
    assert api.patch(f"/api/v1/productos/{producto['id']}", json={"activo": False}).status_code == 200

    cuerpo = dashboard(api)

    assert cuerpo["por_reabastecer"] == [] and cuerpo["agotados"] == []
    assert cuerpo["total_alertas"] == 0


def test_la_atencion_se_recorta_pero_el_contador_cuenta_todo(api: TestClient) -> None:
    """RF-07: la lista es para echar un vistazo; el contador no miente sobre el resto."""
    unidad = crear_unidad(api, "Unidad", "und")
    total = 12
    for i in range(total):
        crear_producto(api, unidad, f"MUL-{i:02d}", existencias_iniciales="0", punto_reorden="10")

    cuerpo = dashboard(api)

    assert len(cuerpo["agotados"]) == 8
    assert cuerpo["total_alertas"] == total


# --- Lo más reciente (RF-04) ---------------------------------------------------------


def test_las_facturas_recientes_llegan_de_la_mas_nueva_a_la_mas_vieja(
    api: TestClient,
) -> None:
    """RF-04: ordenadas por fecha, con lo necesario para abrir su detalle."""
    unidad = crear_unidad(api, "Unidad", "und")
    proveedor_id = crear_proveedor(api, "Materiales del Istmo, S.A.")
    producto_id = crear_producto(api, unidad, "FAC-01", existencias_iniciales="100")["id"]
    for numero, fecha in (("F-001", "2026-12-01"), ("F-002", "2026-12-05"), ("F-003", "2026-12-03")):
        entrada = manual_ok(api, proveedor_id=proveedor_id, motivo="Compra")
        entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto_id, **LINEA_BASICA)
        corregir_ok(api, entrada["id"], numero=numero, fecha=fecha)
        confirmar_ok(api, entrada["id"])

    recientes = dashboard(api)["facturas_recientes"]

    assert [f["numero_original"] for f in recientes] == ["F-002", "F-003", "F-001"]
    primera = recientes[0]
    assert primera["proveedor"]["nombre_comercial"] == "Materiales del Istmo, S.A."
    assert primera["total"] is not None


def test_la_inversion_suma_las_facturas_confirmadas_de_cada_proveedor(
    api: TestClient,
) -> None:
    """RF-04: cuánto se le compró a cada proveedor, de mayor a menor. Una entrada sin
    factura no suma a nadie, porque no hay documento ni proveedor que cobrar."""
    unidad = crear_unidad(api, "Saco", "sco")
    mucho = crear_proveedor(api, "Materiales del Istmo, S.A.")
    poco = crear_proveedor(api, "Ferretería La Esquina")
    producto_id = crear_producto(api, unidad, "INV-01", existencias_iniciales="500")["id"]
    for numero in ("I-001", "I-002"):
        compra(api, producto_id, proveedor_id=mucho, numero=numero)
    compra(api, producto_id, proveedor_id=poco, numero="I-003")
    compra(api, producto_id)  # entrada manual sin factura

    inversion = dashboard(api)["inversion_por_proveedor"]

    assert [f["nombre_comercial"] for f in inversion] == [
        "Materiales del Istmo, S.A.",
        "Ferretería La Esquina",
    ]
    # 40 sacos x 9.00 = 360.00 por factura, con el impuesto que calcula la entrada.
    assert [f["total"] for f in inversion] == ["770.40", "385.20"]
    assert inversion[0]["proveedor_id"] == mucho


def test_la_inversion_no_cuenta_las_facturas_canceladas(api: TestClient) -> None:
    """RF-39: una entrada cancelada no registró nada, así que no se invirtió nada."""
    unidad = crear_unidad(api, "Saco", "sco")
    proveedor_id = crear_proveedor(api, "Proveedor Ficticio S.A.")
    producto_id = crear_producto(api, unidad, "INV-02", existencias_iniciales="500")["id"]
    entrada = manual_ok(api, proveedor_id=proveedor_id, motivo="Compra")
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto_id, **LINEA_BASICA)
    corregir_ok(api, entrada["id"], numero="C-001", fecha="2026-12-02")
    cancelar(api, entrada["id"])

    assert dashboard(api)["inversion_por_proveedor"] == []


def test_la_inversion_muestra_a_lo_sumo_seis_proveedores(api: TestClient) -> None:
    unidad = crear_unidad(api, "Saco", "sco")
    producto_id = crear_producto(api, unidad, "INV-03", existencias_iniciales="900")["id"]
    for i in range(8):
        proveedor_id = crear_proveedor(api, f"Proveedor {i:02d} S.A.")
        compra(api, producto_id, proveedor_id=proveedor_id, numero=f"S-{i:03d}")

    assert len(dashboard(api)["inversion_por_proveedor"]) == 6


def test_solo_se_muestran_las_cinco_facturas_mas_recientes(api: TestClient) -> None:
    unidad = crear_unidad(api, "Unidad", "und")
    proveedor_id = crear_proveedor(api, "Proveedor Ficticio S.A.")
    producto_id = crear_producto(api, unidad, "FAC-02", existencias_iniciales="500")["id"]
    for i in range(7):
        entrada = manual_ok(api, proveedor_id=proveedor_id, motivo="Compra")
        entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto_id, **LINEA_BASICA)
        corregir_ok(api, entrada["id"], numero=f"G-{i:03d}", fecha=f"2026-12-{i + 1:02d}")
        confirmar_ok(api, entrada["id"])

    assert len(dashboard(api)["facturas_recientes"]) == 5


def test_las_variaciones_recientes_traen_el_producto_y_la_variacion_calculada(
    api: TestClient,
) -> None:
    """RF-04, RN-13: la primera compra no inventa un porcentaje; la segunda sí lo tiene."""
    unidad = crear_unidad(api, "Saco", "sco")
    proveedor_id = crear_proveedor(api, "Materiales del Istmo, S.A.")
    producto_id = crear_producto(api, unidad, "VAR-01", nombre="Cemento gris")["id"]
    compra(api, producto_id, proveedor_id=proveedor_id, numero="V-001", costo_unitario="10.00")
    compra(api, producto_id, proveedor_id=proveedor_id, numero="V-002", costo_unitario="12.00")

    recientes = dashboard(api)["variaciones_recientes"]

    assert len(recientes) == 2
    ultima, primera = recientes
    assert ultima["producto"]["nombre"] == "Cemento gris"
    assert ultima["variacion"]["sentido"] == "AUMENTO"
    assert ultima["variacion"]["porcentaje"] == "20.00"
    assert primera["variacion"]["sentido"] == "SIN_REFERENCIA"
    assert primera["variacion"]["porcentaje"] is None


def test_una_linea_excluida_no_aparece_en_las_variaciones(api: TestClient) -> None:
    """RN-17: lo que no entró al inventario no escribió historial de costos, aunque la
    entrada que lo traía sí se confirmara (RF-30)."""
    unidad = crear_unidad(api, "Unidad", "und")
    incluido = crear_producto(api, unidad, "INC-01", nombre="Entra al inventario")["id"]
    excluido = crear_producto(api, unidad, "EXC-01", nombre="Queda fuera")["id"]
    entrada = manual_ok(api, motivo="Compra con una línea excluida")
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=incluido, **LINEA_BASICA)
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=excluido, **LINEA_BASICA)
    fuera = next(linea for linea in entrada["lineas"] if linea["producto"]["id"] == excluido)
    respuesta = api.patch(
        f"/api/v1/entradas/{entrada['id']}/lineas/{fuera['id']}", json={"incluido": False}
    )
    assert respuesta.status_code == 200, respuesta.text
    confirmar_ok(api, entrada["id"])

    variaciones = dashboard(api)["variaciones_recientes"]

    assert [v["producto"]["id"] for v in variaciones] == [incluido]


# --- Seguridad -----------------------------------------------------------------------


def test_sin_sesion_no_se_consulta_el_dashboard(api: TestClient) -> None:
    """RF-02: una ruta privada no responde sin sesión."""
    api.cookies.clear()
    assert api.get(URL).status_code == 401
