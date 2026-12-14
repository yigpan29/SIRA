"""Módulo de facturas, contra PostgreSQL real (RF-36 a RF-39; CP-17, CP-18).

Las facturas de estas pruebas se crean confirmando entradas, que es la única forma de que
exista una (RF-36): así se comprueba de paso que la confirmación deja el documento
asociado a su proveedor, a sus líneas y a sus movimientos."""

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.main import app
from tests.test_confirmacion_api import (  # noqa: F401  (ayudantes y fixtures reutilizados)
    LINEA_BASICA,
    agregar_linea_ok,
    confirmar_ok,
    corregir_ok,
    manual_ok,
)
from tests.test_entradas_api import cargar_ok, extractor, procesar_ok  # noqa: F401
from tests.utilidades_api import (  # noqa: F401  (fixtures reutilizados)
    api,
    crear_producto,
    crear_proveedor,
    crear_unidad,
    vaciar_tablas,
)

URL = "/api/v1/facturas"


# --- Ayudantes -----------------------------------------------------------------------


def registrar_factura(
    api: TestClient,
    *,
    proveedor_id: int,
    producto_id: int,
    numero: str,
    fecha: str,
    cantidad: str = "40",
    **otros: Any,
) -> dict[str, Any]:
    """Confirma una entrada manual con factura y devuelve el documento registrado."""
    entrada = manual_ok(api, proveedor_id=proveedor_id, motivo="Compra con factura")
    entrada = agregar_linea_ok(
        api, entrada["id"], producto_id=producto_id, **{**LINEA_BASICA, "cantidad": cantidad}
    )
    entrada = corregir_ok(api, entrada["id"], numero=numero, fecha=fecha, **otros)
    resultado = confirmar_ok(api, entrada["id"])
    return resultado["entrada"]["factura"]


def listar(api: TestClient, **filtros: Any) -> dict[str, Any]:
    respuesta = api.get(URL, params=filtros)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def numeros(pagina: dict[str, Any]) -> list[str]:
    return [f["numero_original"] for f in pagina["elementos"]]


# --- Listado y filtros (RF-37, RF-39) ------------------------------------------------


def test_el_listado_muestra_lo_que_pide_el_requisito(api: TestClient) -> None:
    """RF-37: número, fecha, proveedor, importes, productos y estado."""
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")
    registrar_factura(
        api,
        proveedor_id=proveedor,
        producto_id=producto["id"],
        numero="A-00123",
        fecha="2026-12-02",
    )

    fila = listar(api)["elementos"][0]

    assert fila["numero_original"] == "A-00123"
    assert fila["fecha"] == "2026-12-02"
    assert fila["proveedor"]["nombre_comercial"] == "Materiales del Istmo"
    assert fila["subtotal"] == "360.00"
    assert fila["impuesto"] == "25.20"
    assert fila["total"] == "385.20"
    assert fila["estado"] == "CONFIRMADA"
    assert (fila["total_lineas"], fila["lineas_incluidas"]) == (1, 1)
    assert fila["tiene_archivo"] is False


def test_un_borrador_no_aparece_entre_las_facturas(api: TestClient) -> None:
    """Un documento sin confirmar vive en Entradas de inventario, donde se corrige."""
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    entrada = manual_ok(api, proveedor_id=proveedor, motivo="Compra con factura")
    corregir_ok(api, entrada["id"], numero="BORRADOR-1", fecha="2026-12-02")

    assert listar(api)["total"] == 0


def test_manuales_sin_factura_solo_aparecen_en_entradas(api: TestClient) -> None:
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")
    entrada = manual_ok(api, motivo="Reposición sin factura")
    agregar_linea_ok(api, entrada["id"], producto_id=producto["id"], **LINEA_BASICA)
    confirmada = confirmar_ok(api, entrada["id"])["entrada"]
    cancelada = manual_ok(api, motivo="Carga por error")
    respuesta = api.post(f"/api/v1/entradas/{cancelada['id']}/cancelar", json={"motivo": "Duplicada"})
    assert respuesta.status_code == 200

    assert confirmada["factura"] is None
    assert listar(api)["total"] == 0
    assert listar(api, estado="CANCELADA")["total"] == 0
    for estado, identificador in (("CONFIRMADA", entrada["id"]), ("CANCELADA", cancelada["id"])):
        respuesta = api.get("/api/v1/entradas", params={"estado": estado})
        assert respuesta.status_code == 200
        assert identificador in [fila["id"] for fila in respuesta.json()["elementos"]]


def test_se_filtra_por_numero_y_por_proveedor(api: TestClient) -> None:
    """CP-17: solo los registros asociados, sin consultar dos veces."""
    istmo = crear_proveedor(api, "Materiales del Istmo")
    central = crear_proveedor(api, "Ferretería Central")
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")
    registrar_factura(
        api, proveedor_id=istmo, producto_id=producto["id"], numero="A-00123", fecha="2026-12-02"
    )
    registrar_factura(
        api, proveedor_id=central, producto_id=producto["id"], numero="B-77", fecha="2026-12-03"
    )

    assert numeros(listar(api, proveedor_id=istmo)) == ["A-00123"]
    assert numeros(listar(api, busqueda="B-7")) == ["B-77"]
    # La búsqueda también encuentra por el nombre del proveedor.
    assert numeros(listar(api, busqueda="Central")) == ["B-77"]
    assert numeros(listar(api, busqueda="no existe")) == []


def test_se_filtra_por_rango_de_fechas(api: TestClient) -> None:
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")
    for numero, fecha in (("A-1", "2026-10-15"), ("A-2", "2026-11-20"), ("A-3", "2026-12-05")):
        registrar_factura(
            api, proveedor_id=proveedor, producto_id=producto["id"], numero=numero, fecha=fecha
        )

    assert numeros(listar(api, desde="2026-11-01")) == ["A-3", "A-2"]
    assert numeros(listar(api, hasta="2026-11-30")) == ["A-2", "A-1"]
    # Los filtros se combinan (RF-39); los extremos entran.
    assert numeros(listar(api, desde="2026-11-20", hasta="2026-11-20")) == ["A-2"]


def test_se_filtra_por_producto_y_la_factura_sale_una_sola_vez(api: TestClient) -> None:
    """RF-39: una factura se muestra una vez aunque varias líneas coincidan."""
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    unidad = crear_unidad(api, "Saco", "sco")
    cemento = crear_producto(api, unidad, "CEM-42")
    arena = crear_producto(api, unidad, "ARE-M3")

    entrada = manual_ok(api, proveedor_id=proveedor, motivo="Compra con factura")
    # Dos líneas del mismo producto en la misma factura: dos entregas del mismo saco.
    for _ in range(2):
        entrada = agregar_linea_ok(api, entrada["id"], producto_id=cemento["id"], **LINEA_BASICA)
    entrada = corregir_ok(api, entrada["id"], numero="A-00123", fecha="2026-12-02")
    confirmar_ok(api, entrada["id"])

    assert numeros(listar(api, producto_id=cemento["id"])) == ["A-00123"]
    assert listar(api, producto_id=cemento["id"])["total"] == 1
    assert listar(api, producto_id=arena["id"])["total"] == 0


def test_el_listado_se_ordena_y_se_pagina(api: TestClient) -> None:
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")
    for numero, fecha in (("A-1", "2026-10-15"), ("A-2", "2026-11-20"), ("A-3", "2026-12-05")):
        registrar_factura(
            api, proveedor_id=proveedor, producto_id=producto["id"], numero=numero, fecha=fecha
        )

    # Sin orden elegido, la más reciente primero.
    assert numeros(listar(api)) == ["A-3", "A-2", "A-1"]
    assert numeros(listar(api, orden="fecha")) == ["A-1", "A-2", "A-3"]
    assert numeros(listar(api, orden="-numero")) == ["A-3", "A-2", "A-1"]

    pagina = listar(api, por_pagina=2, pagina=2)
    assert numeros(pagina) == ["A-1"]
    assert (pagina["total"], pagina["total_paginas"]) == (3, 2)


def test_una_factura_cancelada_se_lista_y_se_puede_filtrar(api: TestClient) -> None:
    """Un documento cancelado se conserva y se lista como tal (RF-34).

    Decisión de la dirección del proyecto (2026-12-13): el listado muestra también las
    canceladas. Antes se escondían salvo al filtrar por ese estado, y una cancelación
    quedaba invisible en el módulo donde se la busca."""
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")
    entrada = manual_ok(api, proveedor_id=proveedor, motivo="Compra con factura")
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto["id"], **LINEA_BASICA)
    entrada = corregir_ok(api, entrada["id"], numero="A-00123", fecha="2026-12-02")
    api.post(f"/api/v1/entradas/{entrada['id']}/cancelar", json={"motivo": "No llegó"})

    assert numeros(listar(api)) == ["A-00123"]
    assert numeros(listar(api, estado="CONFIRMADA")) == []
    pagina = listar(api, estado="CANCELADA")
    assert [(f["numero_original"], f["estado"]) for f in pagina["elementos"]] == [
        ("A-00123", "CANCELADA")
    ]


# --- Detalle (RF-37) -----------------------------------------------------------------


def test_el_detalle_distingue_las_lineas_excluidas(api: TestClient) -> None:
    """RF-37: se muestran los productos distinguiendo las líneas excluidas (RF-30)."""
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    unidad = crear_unidad(api, "Saco", "sco")
    cemento = crear_producto(api, unidad, "CEM-42", nombre="Cemento gris")
    arena = crear_producto(api, unidad, "ARE-M3", nombre="Arena de río")

    entrada = manual_ok(api, proveedor_id=proveedor, motivo="Compra con factura")
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=cemento["id"], **LINEA_BASICA)
    entrada = agregar_linea_ok(
        api,
        entrada["id"],
        producto_id=arena["id"],
        cantidad="5",
        unidad="m3",
        factor_conversion="1",
        costo_unitario="30.00",
        tipo_costo="NORMAL",
    )
    api.patch(
        f"/api/v1/entradas/{entrada['id']}/lineas/{entrada['lineas'][1]['id']}",
        json={"incluido": False},
    )
    entrada = corregir_ok(api, entrada["id"], numero="A-00123", fecha="2026-12-02")
    factura = confirmar_ok(api, entrada["id"])["entrada"]["factura"]

    detalle = api.get(f"{URL}/{factura['id']}").json()

    incluida, excluida = detalle["lineas"]
    assert incluida["incluido"] is True
    assert incluida["producto"]["nombre"] == "Cemento gris"
    assert incluida["cantidad_base"] == "40.0000"
    assert incluida["costo_neto"] == "9.0000"
    assert incluida["tipo_costo"] == "NORMAL"
    # La excluida sigue en el documento, pero no movió nada.
    assert excluida["incluido"] is False
    assert excluida["producto"]["nombre"] == "Arena de río"
    assert excluida["cantidad_base"] is None
    assert excluida["costo_neto"] is None
    # La suma solo cuenta las líneas incluidas.
    assert detalle["suma_lineas"] == "360.00"
    assert detalle["estado_entrada"] == "CONFIRMADA"
    assert detalle["origen_entrada"] == "MANUAL"
    assert detalle["fecha_confirmacion"] is not None


def test_una_factura_que_no_existe_responde_404(api: TestClient) -> None:
    respuesta = api.get(f"{URL}/9999")

    assert respuesta.status_code == 404
    assert respuesta.json() == {"detail": "La factura no existe."}


def test_el_borrador_de_una_factura_no_se_consulta_como_factura(api: TestClient) -> None:
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    entrada = manual_ok(api, proveedor_id=proveedor, motivo="Compra con factura")
    entrada = corregir_ok(api, entrada["id"], numero="BORRADOR-1", fecha="2026-12-02")

    assert api.get(f"{URL}/{entrada['factura']['id']}").status_code == 404


# --- Documento original (RF-38, CP-18) -----------------------------------------------


def test_el_documento_se_visualiza_y_se_descarga_con_sesion(
    api: TestClient, extractor: Any  # noqa: F811
) -> None:
    """CP-18: el documento y los datos son los correctos, y sin sesión se rechaza."""
    crear_proveedor(api, "Materiales del Istmo, S.A.", ruc="8-NT-2-2024")
    unidad = crear_unidad(api, "Saco", "sco")
    cemento = crear_producto(api, unidad, "CEM-42", nombre="Cemento gris 42.5 kg")
    arena = crear_producto(api, unidad, "ARE-M3", nombre="Arena de río")

    entrada = procesar_ok(api, cargar_ok(api)["id"])
    proveedor = api.get("/api/v1/proveedores").json()["elementos"][0]["id"]
    corregir_ok(api, entrada["id"], proveedor_id=proveedor)
    # Las cantidades son las del documento (40 sacos a 9.00 = 360.00; 4 m3 a 30.00 =
    # 120.00): una cantidad que no cuadra con el importe impreso detiene la confirmación
    # por inconsistencia monetaria, que es otra prueba.
    for linea, producto, cantidad in zip(
        entrada["lineas"], (cemento, arena), ("40", "4"), strict=True
    ):
        respuesta = api.patch(
            f"/api/v1/entradas/{entrada['id']}/lineas/{linea['id']}",
            json={
                "producto_id": producto["id"],
                "cantidad": cantidad,
                "factor_conversion": "1",
                "tipo_costo": "NORMAL",
            },
        )
        assert respuesta.status_code == 200, respuesta.text
    factura = confirmar_ok(api, entrada["id"])["entrada"]["factura"]

    detalle = api.get(f"{URL}/{factura['id']}").json()
    assert detalle["archivo"]["nombre_original"] == "factura-ficticia.pdf"
    assert listar(api)["elementos"][0]["tiene_archivo"] is True

    visto = api.get(f"{URL}/{factura['id']}/archivo")
    assert visto.status_code == 200
    assert visto.headers["content-type"] == "application/pdf"
    assert visto.headers["content-disposition"].startswith("inline")
    assert visto.headers["cache-control"] == "private, no-store"
    assert visto.headers["x-content-type-options"] == "nosniff"
    assert visto.content.startswith(b"%PDF")

    descargado = api.get(f"{URL}/{factura['id']}/archivo", params={"descargar": "1"})
    assert descargado.headers["content-disposition"].startswith("attachment")
    assert descargado.content == visto.content

    # Sin sesión no se entrega el documento (RNF-04).
    sin_sesion = TestClient(app).get(f"{URL}/{factura['id']}/archivo")
    assert sin_sesion.status_code == 401


def test_una_factura_sin_adjunto_lo_dice_claramente(api: TestClient) -> None:
    """RF-38: si no hay adjunto, se indica; no es lo mismo que una factura inexistente."""
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")
    factura = registrar_factura(
        api, proveedor_id=proveedor, producto_id=producto["id"], numero="A-1", fecha="2026-12-02"
    )

    respuesta = api.get(f"{URL}/{factura['id']}/archivo")

    assert respuesta.status_code == 404
    assert respuesta.json() == {"detail": "Esta factura no tiene ningún documento adjunto."}
