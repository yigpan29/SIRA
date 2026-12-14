"""Los tres reportes contra PostgreSQL real (RF-45 a RF-47, CP-19).

El criterio de aceptación de la issue 08 es la consistencia: un reporte no puede decir algo
distinto de su módulo ni del dashboard, porque los tres leen los mismos registros con la
misma regla. Aquí se comprueba comparando las respuestas entre sí, no copiando cifras a
mano.

También se comprueba que son **tres** y que sus filtros son los del PRD §5.9: no hay un
reporte por proveedor ni por categoría; el proveedor y la categoría son filtros.
"""

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import Engine

from tests.test_entradas_api import cargar_ok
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

URL = "/api/v1/reportes"


def reporte(api: TestClient, nombre: str, **filtros: Any) -> dict[str, Any]:
    """`nombre` es el del reporte; el resto son sus filtros (`tipo` es uno de ellos)."""
    respuesta = api.get(f"{URL}/{nombre}", params=filtros or None)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def compra(
    api: TestClient,
    producto_id: int,
    *,
    proveedor_id: int | None = None,
    numero: str | None = None,
    fecha: str = "2026-12-02",
    **linea: Any,
) -> dict[str, Any]:
    entrada = manual_ok(
        api,
        motivo="Compra de prueba",
        **({"proveedor_id": proveedor_id} if proveedor_id is not None else {}),
    )
    entrada = agregar_linea_ok(
        api, entrada["id"], producto_id=producto_id, **{**LINEA_BASICA, **linea}
    )
    if numero is not None:
        entrada = corregir_ok(api, entrada["id"], numero=numero, fecha=fecha)
    confirmar_ok(api, entrada["id"])
    return entrada


# --- Inventario y puntos de reorden (RF-45) ------------------------------------------


def test_el_reporte_de_inventario_trae_existencias_punto_de_reorden_y_estado(
    api: TestClient,
) -> None:
    """RF-45: producto, categoría, existencias, unidad, costo habitual, punto y estado."""
    unidad = crear_unidad(api, "Saco", "sco")
    categoria = crear_categoria(api, "Cementos")
    crear_producto(
        api, unidad, "CEM-42", nombre="Cemento gris 42.5 kg", categoria_id=categoria,
        existencias_iniciales="5", punto_reorden="20",
    )

    (fila,) = reporte(api, "inventario")["elementos"]

    assert fila["codigo_interno"] == "CEM-42"
    assert fila["nombre"] == "Cemento gris 42.5 kg"
    assert fila["categoria"]["nombre"] == "Cementos"
    assert fila["unidad_base"]["abreviatura"] == "sco"
    assert fila["existencias"] == "5.0000"
    assert fila["punto_reorden"] == "20.0000"
    assert fila["estado_existencias"] == "REABASTECER"
    # Sin compras confirmadas todavía no hay costo habitual (RN-15): nulo, no cero.
    assert fila["costo_habitual"] is None


def test_los_filtros_del_reporte_de_inventario_se_combinan(api: TestClient) -> None:
    """RF-45: categoría, proveedor y estado, los tres a la vez."""
    unidad = crear_unidad(api, "Unidad", "und")
    cementos = crear_categoria(api, "Cementos")
    aceros = crear_categoria(api, "Aceros")
    proveedor_id = crear_proveedor(api, "Materiales del Istmo, S.A.")
    buscado = crear_producto(
        api, unidad, "C-BAJO", categoria_id=cementos, existencias_iniciales="1",
        punto_reorden="10",
        codigos_proveedor=[{"proveedor_id": proveedor_id, "codigo": "X-1"}],
    )["id"]
    # Misma categoría y proveedor, pero disponible.
    crear_producto(
        api, unidad, "C-ALTO", categoria_id=cementos, existencias_iniciales="90",
        punto_reorden="10",
        codigos_proveedor=[{"proveedor_id": proveedor_id, "codigo": "X-2"}],
    )
    # Mismo estado y proveedor, pero otra categoría.
    crear_producto(
        api, unidad, "A-BAJO", categoria_id=aceros, existencias_iniciales="1",
        punto_reorden="10",
        codigos_proveedor=[{"proveedor_id": proveedor_id, "codigo": "X-3"}],
    )

    pagina = reporte(
        api,
        "inventario",
        categoria_id=cementos,
        proveedor_id=proveedor_id,
        estado_existencias="REABASTECER",
    )

    assert [f["id"] for f in pagina["elementos"]] == [buscado]
    assert pagina["total"] == 1


def test_el_reporte_de_inventario_coincide_con_el_dashboard_y_con_productos(
    api: TestClient,
) -> None:
    """CP-19: los tres sitios usan la misma regla de reorden, así que cuentan lo mismo."""
    unidad = crear_unidad(api, "Unidad", "und")
    crear_producto(api, unidad, "K-01", existencias_iniciales="0", punto_reorden="10")
    crear_producto(api, unidad, "K-02", existencias_iniciales="3", punto_reorden="10")
    crear_producto(api, unidad, "K-03", existencias_iniciales="80", punto_reorden="10")

    cifras = api.get("/api/v1/dashboard").json()["indicadores"]
    for estado, esperado in (
        ("AGOTADO", cifras["productos_agotados"]),
        ("REABASTECER", cifras["productos_por_reabastecer"]),
        ("DISPONIBLE", cifras["productos_disponibles"]),
    ):
        del_reporte = reporte(api, "inventario", estado_existencias=estado)["total"]
        del_modulo = api.get("/api/v1/productos", params={"estado_existencias": estado}).json()[
            "total"
        ]
        assert del_reporte == del_modulo == esperado, estado


def test_el_reporte_de_inventario_ordena_por_estado_sin_repetir_el_umbral(
    api: TestClient,
) -> None:
    """El orden por urgencia es el de `services/reorden`, el mismo del listado (RN-25)."""
    unidad = crear_unidad(api, "Unidad", "und")
    disponible = crear_producto(api, unidad, "O-DIS", existencias_iniciales="80", punto_reorden="10")["id"]
    agotado = crear_producto(api, unidad, "O-AGO", existencias_iniciales="0", punto_reorden="10")["id"]
    reabastecer = crear_producto(api, unidad, "O-REA", existencias_iniciales="3", punto_reorden="10")["id"]

    pagina = reporte(api, "inventario", orden="estado")

    assert [f["id"] for f in pagina["elementos"]] == [agotado, reabastecer, disponible]


# --- Facturas registradas (RF-46) ----------------------------------------------------


def test_el_reporte_de_facturas_filtra_por_proveedor_producto_y_periodo(
    api: TestClient,
) -> None:
    """RF-46: las consultas que pide el reporte, combinables."""
    unidad = crear_unidad(api, "Unidad", "und")
    istmo = crear_proveedor(api, "Materiales del Istmo, S.A.")
    central = crear_proveedor(api, "Ferretería Central")
    cemento = crear_producto(api, unidad, "F-CEM", existencias_iniciales="500")["id"]
    arena = crear_producto(api, unidad, "F-ARE", existencias_iniciales="500")["id"]
    compra(api, cemento, proveedor_id=istmo, numero="A-001", fecha="2026-11-10")
    compra(api, cemento, proveedor_id=istmo, numero="A-002", fecha="2026-12-10")
    compra(api, arena, proveedor_id=central, numero="B-001", fecha="2026-12-11")

    assert [f["numero_original"] for f in reporte(api, "facturas", proveedor_id=istmo)["elementos"]] == [
        "A-002",
        "A-001",
    ]
    assert [f["numero_original"] for f in reporte(api, "facturas", producto_id=arena)["elementos"]] == [
        "B-001"
    ]
    periodo = reporte(api, "facturas", desde="2026-12-01", hasta="2026-12-10")
    assert [f["numero_original"] for f in periodo["elementos"]] == ["A-002"]


def test_el_reporte_de_facturas_excluye_las_canceladas(api: TestClient) -> None:
    unidad = crear_unidad(api, "Unidad", "und")
    proveedor_id = crear_proveedor(api, "Proveedor Ficticio S.A.")
    producto_id = crear_producto(api, unidad, "F-CAN", existencias_iniciales="100")["id"]
    entrada = manual_ok(api, proveedor_id=proveedor_id, motivo="Carga por error")
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto_id, **LINEA_BASICA)
    corregir_ok(api, entrada["id"], numero="C-001", fecha="2026-12-02")
    assert cancelar(api, entrada["id"]).status_code == 200

    assert reporte(api, "facturas")["total"] == 0
    assert reporte(api, "facturas", estado="CANCELADA")["total"] == 0
    assert reporte(api, "facturas", estado="CONFIRMADA")["total"] == 0


def test_el_reporte_de_facturas_coincide_con_el_modulo_de_facturas(api: TestClient) -> None:
    """CP-19: es la misma consulta, así que no puede dar otro resultado."""
    unidad = crear_unidad(api, "Unidad", "und")
    proveedor_id = crear_proveedor(api, "Materiales del Istmo, S.A.")
    producto_id = crear_producto(api, unidad, "F-IGU", existencias_iniciales="500")["id"]
    compra(api, producto_id, proveedor_id=proveedor_id, numero="D-001")
    compra(api, producto_id, proveedor_id=proveedor_id, numero="D-002")

    del_reporte = reporte(api, "facturas", proveedor_id=proveedor_id)
    del_modulo = api.get("/api/v1/facturas", params={"proveedor_id": proveedor_id}).json()

    assert del_reporte == del_modulo


def test_un_rango_de_fechas_al_reves_en_facturas_es_un_422(api: TestClient) -> None:
    respuesta = api.get(f"{URL}/facturas", params={"desde": "2026-12-10", "hasta": "2026-12-01"})

    assert respuesta.status_code == 422
    assert respuesta.json()["errores"][0]["campo"] == "hasta"


# --- Variaciones de costos (RF-47) ---------------------------------------------------


def test_el_reporte_de_variaciones_distingue_aumentos_disminuciones_y_promociones(
    api: TestClient,
) -> None:
    """RF-47: los tres casos que el reporte debe mostrar, con el producto en cada fila."""
    unidad = crear_unidad(api, "Saco", "sco")
    proveedor_id = crear_proveedor(api, "Materiales del Istmo, S.A.")
    producto_id = crear_producto(api, unidad, "V-CEM", nombre="Cemento gris")["id"]
    compra(api, producto_id, proveedor_id=proveedor_id, numero="E-001", costo_unitario="10.00")
    compra(api, producto_id, proveedor_id=proveedor_id, numero="E-002", costo_unitario="12.00")
    compra(api, producto_id, proveedor_id=proveedor_id, numero="E-003", costo_unitario="9.00")
    compra(
        api, producto_id, proveedor_id=proveedor_id, numero="E-004",
        costo_unitario="8.00", tipo_costo="PROMOCIONAL",
    )

    filas = reporte(api, "variaciones-costo")["elementos"]

    assert [f["variacion"]["sentido"] for f in filas] == [
        "PROMOCIONAL",
        "DISMINUCION",
        "AUMENTO",
        "SIN_REFERENCIA",
    ]
    assert all(f["producto"]["nombre"] == "Cemento gris" for f in filas)
    assert [f["tipo"] for f in filas] == ["PROMOCIONAL", "NORMAL", "NORMAL", "NORMAL"]


def test_el_reporte_de_variaciones_filtra_por_producto_proveedor_y_tipo(
    api: TestClient,
) -> None:
    """RF-47: los filtros del reporte, combinables."""
    unidad = crear_unidad(api, "Unidad", "und")
    istmo = crear_proveedor(api, "Materiales del Istmo, S.A.")
    central = crear_proveedor(api, "Ferretería Central")
    cemento = crear_producto(api, unidad, "V-A", nombre="Cemento")["id"]
    arena = crear_producto(api, unidad, "V-B", nombre="Arena")["id"]
    compra(api, cemento, proveedor_id=istmo, numero="H-001", costo_unitario="10.00")
    compra(
        api, cemento, proveedor_id=central, numero="H-002",
        costo_unitario="7.00", tipo_costo="PROMOCIONAL",
    )
    compra(api, arena, proveedor_id=istmo, numero="H-003", costo_unitario="4.00")

    assert reporte(api, "variaciones-costo", producto_id=cemento)["total"] == 2
    assert reporte(api, "variaciones-costo", proveedor_id=central)["total"] == 1
    assert reporte(api, "variaciones-costo", tipo="PROMOCIONAL")["total"] == 1
    combinado = reporte(
        api, "variaciones-costo", producto_id=cemento, proveedor_id=istmo, tipo="NORMAL"
    )
    assert combinado["total"] == 1


def test_el_reporte_de_variaciones_ofrece_solo_los_proveedores_que_aparecen_en_el(
    api: TestClient,
) -> None:
    """Las opciones del filtro son las que devolverían filas, no todo el catálogo."""
    unidad = crear_unidad(api, "Unidad", "und")
    vendedor = crear_proveedor(api, "Materiales del Istmo, S.A.")
    crear_proveedor(api, "Proveedor Sin Compras")
    producto_id = crear_producto(api, unidad, "V-PRO")["id"]
    compra(api, producto_id, proveedor_id=vendedor, numero="I-001", costo_unitario="10.00")

    pagina = reporte(api, "variaciones-costo")

    assert [p["nombre_comercial"] for p in pagina["proveedores"]] == [
        "Materiales del Istmo, S.A."
    ]


def test_el_reporte_de_variaciones_coincide_con_el_historial_del_producto(
    api: TestClient,
) -> None:
    """CP-19: acotado a un producto es exactamente su historial de costos (issue 07)."""
    unidad = crear_unidad(api, "Unidad", "und")
    proveedor_id = crear_proveedor(api, "Materiales del Istmo, S.A.")
    producto_id = crear_producto(api, unidad, "V-IGU")["id"]
    compra(api, producto_id, proveedor_id=proveedor_id, numero="J-001", costo_unitario="10.00")
    compra(api, producto_id, proveedor_id=proveedor_id, numero="J-002", costo_unitario="11.00")

    del_reporte = reporte(api, "variaciones-costo", producto_id=producto_id)
    del_producto = api.get(f"/api/v1/productos/{producto_id}/costos").json()

    assert [f["id"] for f in del_reporte["elementos"]] == [
        f["id"] for f in del_producto["elementos"]
    ]
    assert del_reporte["total"] == del_producto["total"]


def test_un_rango_sin_zona_horaria_en_variaciones_es_un_422(api: TestClient) -> None:
    """AGENTS §9: un instante sin zona desplazaría la ventana sin que nadie se entere."""
    assert api.get(f"{URL}/variaciones-costo", params={"desde": "2026-12-01T00:00:00"}).status_code == 422


def test_un_rango_al_reves_en_variaciones_es_un_422_en_el_campo_hasta(api: TestClient) -> None:
    respuesta = api.get(
        f"{URL}/variaciones-costo",
        params={"desde": "2026-12-10T00:00:00Z", "hasta": "2026-12-01T00:00:00Z"},
    )

    assert respuesta.status_code == 422
    assert respuesta.json()["errores"][0]["campo"] == "hasta"


def test_el_rango_de_variaciones_es_semiabierto(api: TestClient) -> None:
    """`desde <= fecha < hasta`: un día completo son dos medianoches consecutivas."""
    unidad = crear_unidad(api, "Unidad", "und")
    producto_id = crear_producto(api, unidad, "V-RAN")["id"]
    compra(api, producto_id, numero=None, costo_unitario="10.00")
    fecha = reporte(api, "variaciones-costo")["elementos"][0]["fecha"]

    assert reporte(api, "variaciones-costo", desde=fecha)["total"] == 1
    assert reporte(api, "variaciones-costo", hasta=fecha)["total"] == 0


# --- Alcance y seguridad -------------------------------------------------------------


def test_existen_los_cuatro_reportes(api: TestClient) -> None:
    """Cuatro reportes independientes; proveedor y categoría se mantienen como filtros."""
    rutas = {
        ruta
        for ruta in api.get("/api/openapi.json").json()["paths"]
        if ruta.startswith("/api/v1/reportes")
    }

    assert rutas == {
        "/api/v1/reportes/inventario",
        "/api/v1/reportes/entradas",
        "/api/v1/reportes/entradas/exportar",
        "/api/v1/reportes/facturas",
        "/api/v1/reportes/variaciones-costo",
        "/api/v1/reportes/inventario/exportar",
        "/api/v1/reportes/facturas/exportar",
        "/api/v1/reportes/variaciones-costo/exportar",
    }


def test_un_reporte_inexistente_es_un_404(api: TestClient) -> None:
    assert api.get(f"{URL}/proveedores").status_code == 404


def test_sin_sesion_no_se_consultan_los_reportes(api: TestClient) -> None:
    """RF-02: las tres rutas son privadas."""
    api.cookies.clear()
    for tipo in ("inventario", "entradas", "facturas", "variaciones-costo"):
        assert api.get(f"{URL}/{tipo}").status_code == 401, tipo


def test_entradas_incluye_manuales_y_facturas_y_filtra_sin_duplicar(api: TestClient) -> None:
    proveedor = crear_proveedor(api, "Proveedor de entradas")
    unidad = crear_unidad(api)
    producto = crear_producto(api, unidad, "ENT-1")
    manual = compra(api, producto["id"], proveedor_id=proveedor)
    con_factura = compra(api, producto["id"], proveedor_id=proveedor, numero="REG-1")
    cancelada = manual_ok(api, motivo="Carga por error")
    assert cancelar(api, cancelada["id"]).status_code == 200
    por_factura = cargar_ok(api)
    assert reporte(api, "entradas", origen="IA")["elementos"][0]["id"] == por_factura["id"]
    assert reporte(api, "entradas")["total"] == 4
    assert reporte(api, "facturas")["total"] == 1
    assert reporte(api, "entradas", estado="CANCELADA")["elementos"][0]["id"] == cancelada["id"]
    pagina = reporte(api, "entradas", proveedor_id=proveedor, producto_id=producto["id"], origen="MANUAL", estado="CONFIRMADA", por_pagina=1)
    assert pagina["total"] == 2
    assert pagina["total_paginas"] == 2
    assert pagina["elementos"][0]["id"] == con_factura["id"]
    assert manual["id"] != con_factura["id"]
    assert reporte(api, "entradas", desde="2000-01-01T00:00:00Z", hasta="2000-01-02T00:00:00Z")["total"] == 0
    assert api.get(f"{URL}/entradas", params={"desde": "2026-12-03T00:00:00Z", "hasta": "2026-12-01T00:00:00Z"}).status_code == 422
    assert api.get(f"{URL}/entradas", params={"desde": "2026-12-01"}).status_code == 422
