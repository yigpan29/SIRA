"""API de productos contra PostgreSQL real (RF-09 a RF-16; CP-17, CP-22).

Cubre el CRUD, la normalización y unicidad del código interno, los códigos de proveedor
(RF-11), los catálogos y proveedores desactivados (RN-08), la unidad base (RN-05), los
filtros combinados (RF-16), los movimientos (RF-15), los decimales (RN-18) y la auditoría."""

import re
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, event, text

from app.db.session import obtener_motor
from tests.utilidades_api import (  # noqa: F401  (fixtures reutilizados)
    api,
    crear_categoria,
    crear_producto,
    crear_proveedor,
    crear_unidad,
    escalar,
    filas,
    id_actor,
    reconciliar,
    salida,
)

URL = "/api/v1/productos"


@pytest.mark.parametrize('anterior,nuevo,sentido,diferencia,porcentaje', [
    ('10', '12', 'AUMENTO', '2.0000', '20.00'),
    ('10', '8', 'DISMINUCION', '-2.0000', '-20.00'),
    ('10', '10', 'IGUAL', '0.0000', '0.00'),
    (None, '8', 'SIN_REFERENCIA', None, None),
    ('0', '8', 'AUMENTO', '8.0000', None),
    ('10', '0', 'DISMINUCION', '-10.0000', '-100.00'),
])
def test_previsualizar_variacion_sin_modificar_datos(api, motor, anterior, nuevo, sentido, diferencia, porcentaje):
    unidad = crear_unidad(api)
    producto = crear_producto(api, unidad, 'COSTO-001')
    with motor.begin() as con:
        con.execute(text('UPDATE producto SET costo_habitual=:costo WHERE id=:id'), {'costo': anterior, 'id': producto['id']})
    auditorias = escalar(motor, 'SELECT count(*) FROM auditoria')
    respuesta = api.get(f"{URL}/{producto['id']}/variacion-costo", params={'costo_nuevo': nuevo})
    assert respuesta.status_code == 200, respuesta.text
    datos = respuesta.json()
    assert (datos['sentido'], datos['diferencia'], datos['porcentaje']) == (sentido, diferencia, porcentaje)
    assert escalar(motor, 'SELECT count(*) FROM auditoria') == auditorias
    assert escalar(motor, 'SELECT count(*) FROM historial_costo') == 0
    assert api.get(f"{URL}/{producto['id']}").json()['costo_habitual'] == (None if anterior is None else f'{anterior}.0000')


def test_previsualizar_costo_valida_datos(api):
    unidad = crear_unidad(api)
    producto = crear_producto(api, unidad, 'COSTO-001')
    ruta = f"{URL}/{producto['id']}/variacion-costo"
    for costo in ['-1', 'abc', '1.00001']:
        assert api.get(ruta, params={'costo_nuevo': costo}).status_code == 422
    assert api.get(f'{URL}/999999/variacion-costo', params={'costo_nuevo': '1'}).status_code == 404


def _url(producto_id: int) -> str:
    return f"{URL}/{producto_id}"


def _codigos_de(producto: dict[str, Any]) -> list[tuple[int, str]]:
    return [(c["proveedor"]["id"], c["codigo"]) for c in producto["codigos_proveedor"]]


def _eventos(motor: Engine, accion: str) -> list[dict[str, Any]]:
    return filas(motor, "SELECT * FROM auditoria WHERE accion = :a ORDER BY id", a=accion)


@pytest.fixture
def sentencias() -> Iterator[list[str]]:
    """Sentencias SQL que la aplicación envía a PostgreSQL mientras dura la prueba."""
    capturadas: list[str] = []

    def capturar(_con: Any, _cursor: Any, sentencia: str, *_: Any) -> None:
        capturadas.append(sentencia)

    motor = obtener_motor()
    event.listen(motor, "before_cursor_execute", capturar)
    yield capturadas
    event.remove(motor, "before_cursor_execute", capturar)


# ---------- CRUD (RF-09, RF-10) ----------


def test_crear_consultar_editar_y_listar(api: TestClient, motor: Engine) -> None:  # noqa: F811
    unidad = crear_unidad(api, "Saco", "sco")
    categoria = crear_categoria(api, "Cementos")
    proveedor = crear_proveedor(api, "Distribuidora Ficticia")
    creado = crear_producto(
        api,
        unidad,
        "cem-001",
        nombre="Cemento gris 42,5 kg",
        descripcion="Uso general",
        categoria_id=categoria,
        punto_reorden="20",
        existencias_iniciales="30",
        codigos_proveedor=[{"proveedor_id": proveedor, "codigo": "df-77", "factor_conversion": "1"}],
    )
    assert creado["codigo_interno"] == "CEM-001"
    assert creado["nombre"] == "Cemento gris 42,5 kg"
    assert creado["descripcion"] == "Uso general"
    assert creado["categoria"] == {"id": categoria, "nombre": "Cementos", "activo": True}
    assert creado["unidad_base"] == {"id": unidad, "nombre": "Saco", "abreviatura": "sco", "activo": True}
    assert creado["existencias"] == "30.0000"
    assert creado["punto_reorden"] == "20.0000"
    assert creado["costo_habitual"] is None  # RN-15: pendiente hasta un costo normal
    assert creado["activo"] is True
    assert creado["estado_existencias"] == "DISPONIBLE"
    assert creado["codigos_proveedor"] == [
        {
            "proveedor": {"id": proveedor, "nombre_comercial": "Distribuidora Ficticia", "activo": True},
            "codigo": "DF-77",
            "factor_conversion": "1.000000",
        }
    ]

    assert api.get(_url(creado["id"])).json() == creado

    editado = api.patch(
        _url(creado["id"]), json={"nombre": "Cemento gris", "descripcion": None, "punto_reorden": "30"}
    )
    assert editado.status_code == 200, editado.text
    cuerpo = editado.json()
    assert (cuerpo["nombre"], cuerpo["descripcion"], cuerpo["punto_reorden"]) == ("Cemento gris", None, "30.0000")
    assert cuerpo["estado_existencias"] == "REABASTECER"  # RF-14: el umbral recalcula el estado
    assert cuerpo["existencias"] == "30.0000"
    assert cuerpo["codigos_proveedor"] == creado["codigos_proveedor"]  # sin la clave: no cambian

    listado = api.get(URL).json()
    assert listado["total"] == 1
    assert listado["elementos"][0]["id"] == creado["id"]
    assert "codigos_proveedor" not in listado["elementos"][0]
    assert escalar(motor, "SELECT count(*) FROM producto") == 1


def test_quitar_la_categoria_con_null(api: TestClient) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api), categoria_id=crear_categoria(api))
    respuesta = api.patch(_url(producto["id"]), json={"categoria_id": None})
    assert respuesta.status_code == 200
    assert respuesta.json()["categoria"] is None


def test_no_hay_ruta_para_borrar_productos(api: TestClient, motor: Engine) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api))
    assert api.delete(_url(producto["id"])).status_code == 405
    assert escalar(motor, "SELECT count(*) FROM producto") == 1


def test_producto_inexistente_responde_404(api: TestClient) -> None:  # noqa: F811
    esperado = {"detail": "El producto no existe."}
    assert api.get(_url(999)).json() == esperado
    assert api.get(_url(999)).status_code == 404
    assert api.patch(_url(999), json={"nombre": "X"}).status_code == 404
    assert api.get(f"{_url(999)}/movimientos").status_code == 404


@pytest.mark.parametrize(
    "cuerpo",
    [
        {"codigo_interno": "P-1", "unidad_base_id": 1},
        {"codigo_interno": "   ", "nombre": "X", "unidad_base_id": 1},
        {"codigo_interno": "P-1", "nombre": "X"},
        {"codigo_interno": "P-1", "nombre": "X", "unidad_base_id": 1, "punto_reorden": "-1"},
        {"codigo_interno": "P-1", "nombre": "X", "unidad_base_id": 1, "existencias": "5"},
        {"codigo_interno": "P" * 51, "nombre": "X", "unidad_base_id": 1},
    ],
    ids=["sin_nombre", "codigo_en_blanco", "sin_unidad", "punto_negativo", "campo_ajeno", "codigo_largo"],
)
def test_alta_con_datos_invalidos_responde_422(api: TestClient, motor: Engine, cuerpo: dict) -> None:  # noqa: F811
    crear_unidad(api)
    respuesta = api.post(URL, json=cuerpo)
    assert respuesta.status_code == 422, respuesta.text
    assert escalar(motor, "SELECT count(*) FROM producto") == 0


# ---------- código interno (RF-09) ----------


def test_codigo_interno_se_normaliza_a_mayusculas_sin_espacios(api: TestClient) -> None:  # noqa: F811
    assert crear_producto(api, crear_unidad(api), "  p-001  ")["codigo_interno"] == "P-001"


@pytest.mark.parametrize("repetido", ["P-001", "p-001", "  P-001 ", "p-001  "])
def test_codigo_interno_duplicado_responde_409(api: TestClient, motor: Engine, repetido: str) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    crear_producto(api, unidad, "P-001")
    respuesta = api.post(URL, json={"codigo_interno": repetido, "nombre": "Otro", "unidad_base_id": unidad})
    assert respuesta.status_code == 409
    assert respuesta.json() == {"detail": "Ya existe un producto con el código interno «P-001».", "errores": [{"campo": "codigo_interno", "mensaje": "Ya existe un producto con el código interno «P-001»."}]}
    assert escalar(motor, "SELECT count(*) FROM producto") == 1


def test_editar_al_codigo_interno_de_otro_producto_responde_409(api: TestClient) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    crear_producto(api, unidad, "P-001")
    segundo = crear_producto(api, unidad, "P-002")
    respuesta = api.patch(_url(segundo["id"]), json={"codigo_interno": "p-001"})
    assert respuesta.status_code == 409
    assert api.get(_url(segundo["id"])).json()["codigo_interno"] == "P-002"
    # Reescribir su propio código, en otra grafía, no es un duplicado.
    propio = api.patch(_url(segundo["id"]), json={"codigo_interno": " p-002 "})
    assert propio.status_code == 200
    assert propio.json()["codigo_interno"] == "P-002"


def test_el_duplicado_se_detecta_antes_de_escribir(api: TestClient, sentencias: list[str]) -> None:  # noqa: F811
    """El servicio comprueba el código antes del INSERT/UPDATE (mensaje claro). La
    restricción de PostgreSQL queda como respaldo para las carreras, no como vía normal."""
    unidad = crear_unidad(api)
    crear_producto(api, unidad, "P-001")
    segundo = crear_producto(api, unidad, "P-002")
    sentencias.clear()
    assert api.post(URL, json={"codigo_interno": "p-001", "nombre": "X", "unidad_base_id": unidad}).status_code == 409
    assert api.patch(_url(segundo["id"]), json={"codigo_interno": "P-001"}).status_code == 409
    escrituras = [s for s in sentencias if re.match(r"\s*(INSERT INTO|UPDATE) producto\b", s)]
    assert escrituras == []


# ---------- códigos de proveedor (RF-11) ----------


def test_un_producto_admite_codigos_de_distintos_proveedores(api: TestClient) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    a = crear_proveedor(api, "Alfa")
    b = crear_proveedor(api, "Beta")
    producto = crear_producto(
        api,
        unidad,
        codigos_proveedor=[
            {"proveedor_id": b, "codigo": "abc-1"},
            {"proveedor_id": a, "codigo": "ABC-1"},
            {"proveedor_id": a, "codigo": "abc-2", "factor_conversion": "12"},
        ],
    )
    # Ordenados por proveedor y código; normalizados a mayúsculas.
    assert _codigos_de(producto) == [(a, "ABC-1"), (a, "ABC-2"), (b, "ABC-1")]
    assert producto["codigos_proveedor"][1]["factor_conversion"] == "12.000000"
    assert producto["codigos_proveedor"][0]["factor_conversion"] is None


@pytest.mark.parametrize("codigo", ["ABC-1", "abc-1", " Abc-1 "])
def test_la_pareja_proveedor_codigo_no_apunta_a_dos_productos(
    api: TestClient, motor: Engine, codigo: str  # noqa: F811
) -> None:
    unidad = crear_unidad(api)
    proveedor = crear_proveedor(api)
    crear_producto(api, unidad, "P-001", nombre="Cemento", codigos_proveedor=[{"proveedor_id": proveedor, "codigo": "ABC-1"}])
    respuesta = api.post(
        URL,
        json={
            "codigo_interno": "P-002",
            "nombre": "Otro",
            "unidad_base_id": unidad,
            "codigos_proveedor": [{"proveedor_id": proveedor, "codigo": codigo}],
        },
    )
    assert respuesta.status_code == 409
    assert respuesta.json() == {"detail": "El código de proveedor «ABC-1» ya está asignado al producto «Cemento»."}
    assert escalar(motor, "SELECT count(*) FROM producto") == 1

    segundo = crear_producto(api, unidad, "P-003")
    editar = api.patch(_url(segundo["id"]), json={"codigos_proveedor": [{"proveedor_id": proveedor, "codigo": codigo}]})
    assert editar.status_code == 409
    assert api.get(_url(segundo["id"])).json()["codigos_proveedor"] == []


def test_el_mismo_codigo_con_otro_proveedor_si_se_admite(api: TestClient) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    a, b = crear_proveedor(api, "Alfa"), crear_proveedor(api, "Beta")
    crear_producto(api, unidad, "P-001", codigos_proveedor=[{"proveedor_id": a, "codigo": "X-1"}])
    crear_producto(api, unidad, "P-002", codigos_proveedor=[{"proveedor_id": b, "codigo": "X-1"}])


def test_pareja_repetida_en_la_misma_solicitud_responde_422(api: TestClient, motor: Engine) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    proveedor = crear_proveedor(api)
    repetidos = [{"proveedor_id": proveedor, "codigo": "x-1"}, {"proveedor_id": proveedor, "codigo": " X-1 "}]
    respuesta = api.post(URL, json={"codigo_interno": "P-1", "nombre": "X", "unidad_base_id": unidad, "codigos_proveedor": repetidos})
    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": "El código de proveedor «X-1» está repetido para el mismo proveedor."}
    assert escalar(motor, "SELECT count(*) FROM producto") == 0

    producto = crear_producto(api, unidad, "P-2")
    assert api.patch(_url(producto["id"]), json={"codigos_proveedor": repetidos}).status_code == 422


def test_reemplazar_la_lista_con_el_mismo_codigo_no_falla(api: TestClient, motor: Engine) -> None:  # noqa: F811
    """Regresión: reescribir la lista con un código que ya tenía (en otra grafía o con otro
    factor) no debe chocar con la unicidad proveedor + código."""
    unidad = crear_unidad(api)
    a, b = crear_proveedor(api, "Alfa"), crear_proveedor(api, "Beta")
    producto = crear_producto(api, unidad, codigos_proveedor=[{"proveedor_id": a, "codigo": "X-1"}, {"proveedor_id": b, "codigo": "Y-1"}])
    id_fila = escalar(motor, "SELECT id FROM producto_proveedor WHERE codigo_proveedor = 'X-1'")

    for _ in range(2):
        respuesta = api.patch(
            _url(producto["id"]),
            json={"codigos_proveedor": [{"proveedor_id": a, "codigo": " x-1 ", "factor_conversion": "24"}, {"proveedor_id": b, "codigo": "Z-9"}]},
        )
        assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    assert _codigos_de(cuerpo) == [(a, "X-1"), (b, "Z-9")]
    assert cuerpo["codigos_proveedor"][0]["factor_conversion"] == "24.000000"
    # La fila del código conservado es la misma (no se borró y recreó); Y-1 se retiró.
    assert escalar(motor, "SELECT id FROM producto_proveedor WHERE codigo_proveedor = 'X-1'") == id_fila
    assert escalar(motor, "SELECT count(*) FROM producto_proveedor") == 2


def test_los_codigos_retirados_se_borran_antes_de_insertar_los_nuevos(
    api: TestClient, sentencias: list[str]  # noqa: F811
) -> None:
    """Contrato de `_reemplazar_codigos`: el DELETE de los códigos retirados llega a
    PostgreSQL antes que el INSERT de los nuevos, para que la unicidad proveedor + código
    nunca vea las dos filas a la vez."""
    unidad = crear_unidad(api)
    proveedor = crear_proveedor(api)
    producto = crear_producto(api, unidad, codigos_proveedor=[{"proveedor_id": proveedor, "codigo": "X-1"}])
    sentencias.clear()
    respuesta = api.patch(_url(producto["id"]), json={"codigos_proveedor": [{"proveedor_id": proveedor, "codigo": "X-2"}]})
    assert respuesta.status_code == 200, respuesta.text
    orden = [
        s.split()[0]
        for s in sentencias
        if re.match(r"\s*(DELETE FROM|INSERT INTO) producto_proveedor\b", s)
    ]
    assert orden == ["DELETE", "INSERT"]


def test_lista_vacia_retira_todos_los_codigos(api: TestClient, motor: Engine) -> None:  # noqa: F811
    proveedor = crear_proveedor(api)
    producto = crear_producto(api, crear_unidad(api), codigos_proveedor=[{"proveedor_id": proveedor, "codigo": "X-1"}])
    respuesta = api.patch(_url(producto["id"]), json={"codigos_proveedor": []})
    assert respuesta.status_code == 200
    assert respuesta.json()["codigos_proveedor"] == []
    assert escalar(motor, "SELECT count(*) FROM producto_proveedor") == 0


def test_mover_un_codigo_de_un_producto_a_otro_tras_quitarlo(api: TestClient) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    proveedor = crear_proveedor(api)
    codigo = [{"proveedor_id": proveedor, "codigo": "X-1"}]
    primero = crear_producto(api, unidad, "P-001", codigos_proveedor=codigo)
    segundo = crear_producto(api, unidad, "P-002")
    assert api.patch(_url(segundo["id"]), json={"codigos_proveedor": codigo}).status_code == 409
    assert api.patch(_url(primero["id"]), json={"codigos_proveedor": []}).status_code == 200
    respuesta = api.patch(_url(segundo["id"]), json={"codigos_proveedor": codigo})
    assert respuesta.status_code == 200, respuesta.text
    assert _codigos_de(respuesta.json()) == [(proveedor, "X-1")]


def test_proveedor_desactivado_no_se_asocia_pero_su_codigo_existente_se_conserva(
    api: TestClient, motor: Engine  # noqa: F811
) -> None:
    unidad = crear_unidad(api)
    proveedor = crear_proveedor(api)
    producto = crear_producto(api, unidad, "P-001", codigos_proveedor=[{"proveedor_id": proveedor, "codigo": "X-1"}])
    assert api.patch(f"/api/v1/proveedores/{proveedor}", json={"activo": False}).status_code == 200

    # Un código nuevo con el proveedor desactivado: 422 (RN-08), en alta y en edición.
    nuevo = {"proveedor_id": proveedor, "codigo": "X-2"}
    alta = api.post(URL, json={"codigo_interno": "P-002", "nombre": "Y", "unidad_base_id": unidad, "codigos_proveedor": [nuevo]})
    assert alta.status_code == 422
    assert "desactivado" in alta.json()["detail"]
    existente = {"proveedor_id": proveedor, "codigo": "X-1"}
    assert api.patch(_url(producto["id"]), json={"codigos_proveedor": [existente, nuevo]}).status_code == 422

    # El código que ya tenía se conserva al editar otros campos o al reenviar la lista.
    assert api.patch(_url(producto["id"]), json={"nombre": "Renombrado"}).status_code == 200
    respuesta = api.patch(_url(producto["id"]), json={"codigos_proveedor": [{**existente, "codigo": "x-1", "factor_conversion": "2"}]})
    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["codigos_proveedor"][0]["proveedor"]["activo"] is False
    assert respuesta.json()["codigos_proveedor"][0]["factor_conversion"] == "2.000000"


def test_proveedor_inexistente_responde_422(api: TestClient) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    respuesta = api.post(URL, json={"codigo_interno": "P-1", "nombre": "X", "unidad_base_id": unidad, "codigos_proveedor": [{"proveedor_id": 999, "codigo": "A"}]})
    assert respuesta.status_code == 422


@pytest.mark.parametrize(("factor", "estado"), [("0", 422), ("-1", 422), ("1.1234567", 422), ("0.000001", 201), ("12.5", 201)])
def test_factor_de_conversion(api: TestClient, factor: str, estado: int) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    proveedor = crear_proveedor(api)
    respuesta = api.post(
        URL,
        json={"codigo_interno": "P-1", "nombre": "X", "unidad_base_id": unidad, "codigos_proveedor": [{"proveedor_id": proveedor, "codigo": "A", "factor_conversion": factor}]},
    )
    assert respuesta.status_code == estado, respuesta.text


# ---------- categoría y unidad desactivadas (RN-08) ----------


def test_categoria_desactivada(api: TestClient) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    categoria = crear_categoria(api, "Cementos")
    otra = crear_categoria(api, "Herramientas")
    producto = crear_producto(api, unidad, "P-001", categoria_id=categoria)
    sin_categoria = crear_producto(api, unidad, "P-002")
    assert api.patch(f"/api/v1/categorias/{categoria}", json={"activo": False}).status_code == 200

    # Asociarla de nuevo: 422 en alta y al cambiar la categoría de otro producto.
    alta = api.post(URL, json={"codigo_interno": "P-003", "nombre": "X", "unidad_base_id": unidad, "categoria_id": categoria})
    assert alta.status_code == 422
    assert alta.json() == {"detail": "La categoría no existe o está desactivada.", "errores": [{"campo": "categoria_id", "mensaje": "La categoría no existe o está desactivada."}]}
    assert api.patch(_url(sin_categoria["id"]), json={"categoria_id": categoria}).status_code == 422

    # Editar otro campo del producto que ya la tenía no falla, ni reenviar la misma categoría.
    assert api.patch(_url(producto["id"]), json={"nombre": "Renombrado"}).status_code == 200
    mismo = api.patch(_url(producto["id"]), json={"categoria_id": categoria, "punto_reorden": "3"})
    assert mismo.status_code == 200
    assert mismo.json()["categoria"] == {"id": categoria, "nombre": "Cementos", "activo": False}
    # Puede pasar a una categoría activa.
    assert api.patch(_url(producto["id"]), json={"categoria_id": otra}).status_code == 200


def test_categoria_inexistente_responde_422(api: TestClient) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    respuesta = api.post(URL, json={"codigo_interno": "P-1", "nombre": "X", "unidad_base_id": unidad, "categoria_id": 999})
    assert respuesta.status_code == 422


def test_unidad_desactivada_o_inexistente_responde_422(api: TestClient) -> None:  # noqa: F811
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "P-001")
    assert api.patch(f"/api/v1/unidades/{unidad}", json={"activo": False}).status_code == 200
    for unidad_id in (unidad, 999):
        respuesta = api.post(URL, json={"codigo_interno": "P-002", "nombre": "X", "unidad_base_id": unidad_id})
        assert respuesta.status_code == 422
        assert respuesta.json() == {"detail": "La medida no existe o está desactivada.", "errores": [{"campo": "unidad_base_id", "mensaje": "La medida no existe o está desactivada."}]}
    # El producto que ya la usa se sigue editando.
    assert api.patch(_url(producto["id"]), json={"nombre": "Renombrado"}).status_code == 200


# ---------- unidad base (RN-05) ----------


def test_la_unidad_base_solo_cambia_sin_movimientos(api: TestClient) -> None:  # noqa: F811
    saco = crear_unidad(api, "Saco", "sco")
    kilo = crear_unidad(api, "Kilogramo", "kg")
    sin_movimientos = crear_producto(api, saco, "P-001")
    cambio = api.patch(_url(sin_movimientos["id"]), json={"unidad_base_id": kilo})
    assert cambio.status_code == 200
    assert cambio.json()["unidad_base"]["id"] == kilo

    con_movimientos = crear_producto(api, saco, "P-002", existencias_iniciales="5")
    respuesta = api.patch(_url(con_movimientos["id"]), json={"unidad_base_id": kilo})
    assert respuesta.status_code == 409
    mensaje = "La medida base no se puede cambiar porque el producto ya tiene movimientos en esa medida."
    assert respuesta.json() == {"detail": mensaje, "errores": [{"campo": "unidad_base_id", "mensaje": mensaje}]}
    assert api.get(_url(con_movimientos["id"])).json()["unidad_base"]["id"] == saco
    # Reenviar la misma unidad no es un cambio.
    assert api.patch(_url(con_movimientos["id"]), json={"unidad_base_id": saco}).status_code == 200


# ---------- PATCH estricto ----------


@pytest.mark.parametrize(
    ("cuerpo", "campo", "mensaje"),
    [
        ({"existencias": "100"}, "existencias", "Este dato no se puede enviar aquí."),
        ({"estado_existencias": "DISPONIBLE"}, "estado_existencias", "Este dato no se puede enviar aquí."),
        ({"nombre": None}, "nombre", "Este dato es obligatorio."),
        ({"codigo_interno": None}, "codigo_interno", "Este dato es obligatorio."),
        ({"unidad_base_id": None}, "unidad_base_id", "Este dato es obligatorio."),
        ({"punto_reorden": None}, "punto_reorden", "Este dato es obligatorio."),
        ({"activo": None}, "activo", "Este dato es obligatorio."),
        ({"codigos_proveedor": None}, "codigos_proveedor", "Este dato es obligatorio."),
        ({"punto_reorden": "-0.0001"}, "punto_reorden", "Debe ser mayor o igual que 0."),
        ({"punto_reorden": "1.23456"}, "punto_reorden", "Admite como máximo 4 decimales."),
    ],
)
def test_patch_rechaza_campos_ajenos_y_nulos_obligatorios(
    api: TestClient, motor: Engine, cuerpo: dict, campo: str, mensaje: str  # noqa: F811
) -> None:
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="10")
    antes = filas(motor, "SELECT * FROM producto")
    respuesta = api.patch(_url(producto["id"]), json=cuerpo)
    assert respuesta.status_code == 422, respuesta.text
    assert {"campo": campo, "mensaje": mensaje} in respuesta.json()["errores"]
    assert filas(motor, "SELECT * FROM producto") == antes


# ---------- desactivar y reactivar (RN-08) ----------


def test_desactivar_y_reactivar_conservan_el_historial(api: TestClient, motor: Engine) -> None:  # noqa: F811
    proveedor = crear_proveedor(api)
    producto = crear_producto(
        api, crear_unidad(api), existencias_iniciales="10", punto_reorden="3",
        codigos_proveedor=[{"proveedor_id": proveedor, "codigo": "X-1"}],
    )
    pid = producto["id"]
    assert salida(api, pid, "2").status_code == 201

    desactivado = api.patch(_url(pid), json={"activo": False})
    assert desactivado.status_code == 200
    cuerpo = desactivado.json()
    assert cuerpo["activo"] is False
    assert cuerpo["estado_existencias"] == "INACTIVO"
    assert cuerpo["existencias"] == "8.0000"
    assert _codigos_de(cuerpo) == [(proveedor, "X-1")]
    assert api.get(f"{_url(pid)}/movimientos").json()["total"] == 2
    assert api.get(URL, params={"activo": False}).json()["total"] == 1
    assert len(_eventos(motor, "PRODUCTO_DESACTIVADO")) == 1

    reactivado = api.patch(_url(pid), json={"activo": True}).json()
    assert reactivado["activo"] is True
    assert reactivado["estado_existencias"] == "DISPONIBLE"
    assert _codigos_de(reactivado) == [(proveedor, "X-1")]
    assert api.get(f"{_url(pid)}/movimientos").json()["total"] == 2
    assert len(_eventos(motor, "PRODUCTO_REACTIVADO")) == 1
    reconciliar(motor, pid)


# ---------- filtros combinados (RF-16, CP-17) ----------


@pytest.fixture
def catalogo(api: TestClient) -> dict[str, int]:  # noqa: F811
    """Cinco productos que cubren todos los filtros y los cuatro estados."""
    unidad = crear_unidad(api)
    cementos = crear_categoria(api, "Cementos")
    herramientas = crear_categoria(api, "Herramientas")
    x = crear_proveedor(api, "Proveedor X")
    y = crear_proveedor(api, "Proveedor Y")
    crear_producto(api, unidad, "CEM-001", nombre="Cemento gris", categoria_id=cementos, punto_reorden="5",
                   codigos_proveedor=[{"proveedor_id": x, "codigo": "X-100"}])  # AGOTADO
    crear_producto(api, unidad, "CEM-002", nombre="Cemento blanco", categoria_id=cementos, punto_reorden="5",
                   existencias_iniciales="3", codigos_proveedor=[{"proveedor_id": y, "codigo": "Y-200"}])  # REABASTECER
    crear_producto(api, unidad, "HER_001", nombre="Martillo 50% descuento", categoria_id=herramientas,
                   punto_reorden="5", existencias_iniciales="10",
                   codigos_proveedor=[{"proveedor_id": x, "codigo": "X-300"}])  # DISPONIBLE
    cinta = crear_producto(api, unidad, "HERX001", nombre="Cinta métrica", categoria_id=herramientas,
                           existencias_iniciales="10")
    rojo = crear_producto(api, unidad, "CEM-003", nombre="Cemento rojo", categoria_id=cementos, punto_reorden="5",
                          existencias_iniciales="10", codigos_proveedor=[{"proveedor_id": x, "codigo": "X-CEM"}])
    for inactivo in (cinta, rojo):  # INACTIVO
        assert api.patch(_url(inactivo["id"]), json={"activo": False}).status_code == 200
    return {"cementos": cementos, "herramientas": herramientas, "x": x, "y": y}


def _codigos(api: TestClient, **filtros: Any) -> list[str]:  # noqa: F811
    respuesta = api.get(URL, params=filtros)
    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    assert cuerpo["total"] == len(cuerpo["elementos"])
    return [p["codigo_interno"] for p in cuerpo["elementos"]]


def test_filtros_individuales(api: TestClient, catalogo: dict[str, int]) -> None:  # noqa: F811
    assert sorted(_codigos(api)) == ["CEM-001", "CEM-002", "CEM-003", "HERX001", "HER_001"]
    # Búsqueda por nombre (sin distinguir mayúsculas), código interno y código de proveedor.
    assert sorted(_codigos(api, busqueda="CEMENTO")) == ["CEM-001", "CEM-002", "CEM-003"]
    assert _codigos(api, busqueda="cem-002") == ["CEM-002"]
    assert _codigos(api, busqueda="y-20") == ["CEM-002"]
    assert _codigos(api, busqueda="x-cem") == ["CEM-003"]
    assert _codigos(api, busqueda="   ") == _codigos(api)  # solo espacios: sin filtro
    assert sorted(_codigos(api, categoria_id=catalogo["cementos"])) == ["CEM-001", "CEM-002", "CEM-003"]
    assert sorted(_codigos(api, proveedor_id=catalogo["x"])) == ["CEM-001", "CEM-003", "HER_001"]
    assert _codigos(api, proveedor_id=catalogo["y"]) == ["CEM-002"]
    assert sorted(_codigos(api, activo=True)) == ["CEM-001", "CEM-002", "HER_001"]
    assert sorted(_codigos(api, activo=False)) == ["CEM-003", "HERX001"]
    assert _codigos(api, estado_existencias="AGOTADO") == ["CEM-001"]
    assert _codigos(api, estado_existencias="REABASTECER") == ["CEM-002"]
    assert _codigos(api, estado_existencias="DISPONIBLE") == ["HER_001"]
    assert sorted(_codigos(api, estado_existencias="INACTIVO")) == ["CEM-003", "HERX001"]


def test_filtros_combinados_respetan_todos_los_criterios(api: TestClient, catalogo: dict[str, int]) -> None:  # noqa: F811
    assert sorted(_codigos(api, busqueda="cemento", proveedor_id=catalogo["x"])) == ["CEM-001", "CEM-003"]
    assert _codigos(api, busqueda="cemento", proveedor_id=catalogo["x"], activo=True) == ["CEM-001"]
    assert _codigos(api, busqueda="cemento", proveedor_id=catalogo["x"], estado_existencias="REABASTECER") == []
    assert _codigos(api, categoria_id=catalogo["cementos"], estado_existencias="REABASTECER") == ["CEM-002"]
    assert _codigos(api, categoria_id=catalogo["herramientas"], proveedor_id=catalogo["x"], activo=True,
                    estado_existencias="DISPONIBLE", busqueda="martillo") == ["HER_001"]
    assert _codigos(api, categoria_id=catalogo["herramientas"], proveedor_id=catalogo["y"]) == []
    assert _codigos(api, activo=True, estado_existencias="INACTIVO") == []
    assert _codigos(api, categoria_id=catalogo["herramientas"], activo=False) == ["HERX001"]


def test_filtro_por_estado_en_los_limites_del_punto_de_reorden(api: TestClient) -> None:  # noqa: F811
    """Existencias = punto de reorden es REABASTECER también en el filtro SQL (RN-25):
    la lista filtrada coincide con el estado que muestra cada fila."""
    unidad = crear_unidad(api)
    crear_producto(api, unidad, "EN-PUNTO", punto_reorden="20", existencias_iniciales="20")
    crear_producto(api, unidad, "SOBRE-PUNTO", punto_reorden="20", existencias_iniciales="20.0001")
    crear_producto(api, unidad, "PUNTO-CERO", punto_reorden="0", existencias_iniciales="0.0001")
    crear_producto(api, unidad, "CERO-CERO", punto_reorden="0")
    assert _codigos(api, estado_existencias="REABASTECER") == ["EN-PUNTO"]
    assert sorted(_codigos(api, estado_existencias="DISPONIBLE")) == ["PUNTO-CERO", "SOBRE-PUNTO"]
    assert _codigos(api, estado_existencias="AGOTADO") == ["CERO-CERO"]
    for estado in ("AGOTADO", "REABASTECER", "DISPONIBLE", "INACTIVO"):
        filas_estado = api.get(URL, params={"estado_existencias": estado}).json()["elementos"]
        assert all(fila["estado_existencias"] == estado for fila in filas_estado)


def test_cp17_filtrar_por_proveedor_devuelve_solo_sus_productos(api: TestClient, catalogo: dict[str, int]) -> None:  # noqa: F811
    otro = crear_proveedor(api, "Proveedor sin productos")
    assert _codigos(api, proveedor_id=otro) == []
    for proveedor in (catalogo["x"], catalogo["y"]):
        for codigo in _codigos(api, proveedor_id=proveedor):
            detalle = api.get(URL, params={"busqueda": codigo}).json()["elementos"][0]
            completo = api.get(_url(detalle["id"])).json()
            assert proveedor in [c["proveedor"]["id"] for c in completo["codigos_proveedor"]]


@pytest.mark.parametrize(
    ("busqueda", "esperado"),
    [("%", ["HER_001"]), ("50%", ["HER_001"]), ("HER_", ["HER_001"]), ("_", ["HER_001"]), ("\\", []), ("%%%", [])],
)
def test_comodines_se_buscan_literalmente(
    api: TestClient, catalogo: dict[str, int], busqueda: str, esperado: list[str]  # noqa: F811
) -> None:
    assert _codigos(api, busqueda=busqueda) == esperado


def test_paginacion(api: TestClient, catalogo: dict[str, int]) -> None:  # noqa: F811
    paginas = [api.get(URL, params={"por_pagina": 2, "pagina": n}).json() for n in (1, 2, 3, 4)]
    assert [p["total"] for p in paginas] == [5, 5, 5, 5]
    assert [p["total_paginas"] for p in paginas] == [3, 3, 3, 3]
    assert [len(p["elementos"]) for p in paginas] == [2, 2, 1, 0]
    nombres = [e["nombre"] for p in paginas for e in p["elementos"]]
    # Activos primero, por nombre; luego los inactivos.
    assert nombres == ["Cemento blanco", "Cemento gris", "Martillo 50% descuento", "Cemento rojo", "Cinta métrica"]
    vacio = api.get(URL, params={"busqueda": "no-existe"}).json()
    assert (vacio["total"], vacio["total_paginas"], vacio["elementos"]) == (0, 1, [])


# El catálogo: CEM-001 gris (0, agotado), CEM-002 blanco (3, por reabastecer), HER_001 martillo
# (10, disponible) y, inactivos, CEM-003 rojo (10) y HERX001 cinta (10, punto 0).
@pytest.mark.parametrize(
    ("orden", "esperado"),
    [
        ("nombre", ["CEM-002", "CEM-001", "CEM-003", "HERX001", "HER_001"]),
        ("-nombre", ["HER_001", "HERX001", "CEM-003", "CEM-001", "CEM-002"]),
        # Estado: de lo más urgente a lo inactivo; empates por nombre.
        ("estado", ["CEM-001", "CEM-002", "HER_001", "CEM-003", "HERX001"]),
        ("-estado", ["CEM-003", "HERX001", "HER_001", "CEM-002", "CEM-001"]),
        ("existencias", ["CEM-001", "CEM-002", "CEM-003", "HERX001", "HER_001"]),
        ("-existencias", ["CEM-003", "HERX001", "HER_001", "CEM-002", "CEM-001"]),
        ("punto_reorden", ["HERX001", "CEM-002", "CEM-001", "CEM-003", "HER_001"]),
        ("-punto_reorden", ["CEM-002", "CEM-001", "CEM-003", "HER_001", "HERX001"]),
    ],
)
def test_ordenar_por_columna(
    api: TestClient, catalogo: dict[str, int], orden: str, esperado: list[str]  # noqa: F811
) -> None:
    assert _codigos(api, orden=orden) == esperado


def test_ordenar_por_codigo_interno(api: TestClient, catalogo: dict[str, int]) -> None:  # noqa: F811
    ascendente = _codigos(api, orden="codigo")
    assert ascendente[:3] == ["CEM-001", "CEM-002", "CEM-003"]
    assert _codigos(api, orden="-codigo") == list(reversed(ascendente))


def test_el_orden_se_combina_con_filtros_y_pagina_sin_repetir_filas(
    api: TestClient, catalogo: dict[str, int]  # noqa: F811
) -> None:
    assert _codigos(api, orden="-existencias", activo=True) == ["HER_001", "CEM-002", "CEM-001"]
    paginas = [
        api.get(URL, params={"orden": "existencias", "por_pagina": 2, "pagina": n}).json()["elementos"]
        for n in (1, 2, 3)
    ]
    codigos = [p["codigo_interno"] for pagina in paginas for p in pagina]
    assert codigos == _codigos(api, orden="existencias")


@pytest.mark.parametrize(
    "parametros",
    [{"pagina": 0}, {"por_pagina": 0}, {"por_pagina": 101}, {"estado_existencias": "CRITICO"}, {"activo": "quizá"},
     {"categoria_id": "abc"}, {"orden": "precio"}, {"orden": "existencias;drop"}, {"orden": "--nombre"}],
)
def test_parametros_de_listado_invalidos_responden_422(api: TestClient, parametros: dict) -> None:  # noqa: F811
    assert api.get(URL, params=parametros).status_code == 422


# ---------- movimientos del producto (RF-15) ----------


def test_movimientos_del_mas_reciente_al_mas_antiguo_y_paginados(api: TestClient) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="10")
    pid = producto["id"]
    for cantidad in ("1", "2", "3"):
        assert salida(api, pid, cantidad).status_code == 201

    primera = api.get(f"{_url(pid)}/movimientos", params={"por_pagina": 2}).json()
    segunda = api.get(f"{_url(pid)}/movimientos", params={"por_pagina": 2, "pagina": 2}).json()
    assert (primera["total"], primera["total_paginas"]) == (4, 2)
    assert [(m["tipo"], m["cantidad"]) for m in primera["elementos"]] == [("SALIDA", "-3.0000"), ("SALIDA", "-2.0000")]
    assert [(m["tipo"], m["cantidad"]) for m in segunda["elementos"]] == [("SALIDA", "-1.0000"), ("INICIAL", "10.0000")]
    reciente = primera["elementos"][0]
    assert (reciente["existencias_anterior"], reciente["existencias_posterior"]) == ("7.0000", "4.0000")
    assert reciente["motivo"] == "Consumo en obra"
    assert reciente["fecha"]
    fechas = [m["fecha"] for m in primera["elementos"] + segunda["elementos"]]
    assert fechas == sorted(fechas, reverse=True)


def test_producto_sin_movimientos_lista_vacia(api: TestClient) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api))
    cuerpo = api.get(f"{_url(producto['id'])}/movimientos").json()
    assert (cuerpo["total"], cuerpo["elementos"], cuerpo["total_paginas"]) == (0, [], 1)


# ---------- decimales (RN-18) ----------


def test_decimales_viajan_como_texto_con_escala_fija(api: TestClient) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales=21, punto_reorden="0.5")
    assert (producto["existencias"], producto["punto_reorden"]) == ("21.0000", "0.5000")
    fila = api.get(URL).json()["elementos"][0]
    assert (fila["existencias"], fila["punto_reorden"]) == ("21.0000", "0.5000")
    assert isinstance(fila["existencias"], str)


@pytest.mark.parametrize("campo", ["existencias_iniciales", "punto_reorden"])
def test_mas_de_cuatro_decimales_responde_422(api: TestClient, motor: Engine, campo: str) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    respuesta = api.post(URL, json={"codigo_interno": "P-1", "nombre": "X", "unidad_base_id": unidad, campo: "1.00001"})
    assert respuesta.status_code == 422
    assert respuesta.json()["errores"] == [{"campo": campo, "mensaje": "Admite como máximo 4 decimales."}]
    assert escalar(motor, "SELECT count(*) FROM producto") == 0


# ---------- auditoría (RF-49, CP-22) ----------


def _sin_float(valor: Any) -> bool:
    if isinstance(valor, float):
        return False
    if isinstance(valor, dict):
        return all(_sin_float(v) for v in valor.values())
    if isinstance(valor, list):
        return all(_sin_float(v) for v in valor)
    return True


def test_auditoria_de_alta_y_edicion(api: TestClient, motor: Engine) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    proveedor = crear_proveedor(api)
    producto = crear_producto(
        api, unidad, "P-001", nombre="Cemento", punto_reorden="20",
        codigos_proveedor=[{"proveedor_id": proveedor, "codigo": "x-1", "factor_conversion": "12"}],
    )
    actor = id_actor(motor)

    [alta] = _eventos(motor, "PRODUCTO_CREADO")
    assert (alta["actor_id"], alta["entidad"], alta["entidad_id"]) == (actor, "producto", producto["id"])
    assert alta["valores_anteriores"] is None
    posteriores = alta["valores_posteriores"]
    assert posteriores["codigo_interno"] == "P-001"
    assert posteriores["nombre"] == "Cemento"
    assert posteriores["activo"] is True
    # Los decimales quedan en la escala de su columna, vengan de la base o de la petición.
    assert posteriores["codigos_proveedor"] == [{"proveedor_id": proveedor, "codigo": "X-1", "factor_conversion": "12.000000"}]
    assert isinstance(posteriores["punto_reorden"], str)
    assert _sin_float(posteriores)

    respuesta = api.patch(_url(producto["id"]), json={"nombre": "Cemento gris", "punto_reorden": "25.5"})
    assert respuesta.status_code == 200
    [edicion] = _eventos(motor, "PRODUCTO_ACTUALIZADO")
    assert edicion["actor_id"] == actor
    assert edicion["fecha"] is not None
    assert edicion["valores_anteriores"]["nombre"] == "Cemento"
    assert edicion["valores_posteriores"]["nombre"] == "Cemento gris"
    assert edicion["valores_anteriores"]["punto_reorden"] == "20.0000"
    assert isinstance(edicion["valores_posteriores"]["punto_reorden"], str)
    assert edicion["valores_posteriores"]["punto_reorden"].startswith("25.5")
    assert _sin_float(edicion["valores_anteriores"]) and _sin_float(edicion["valores_posteriores"])
    # Los códigos se registran aunque no cambien, para que el evento sea autosuficiente.
    assert edicion["valores_anteriores"]["codigos_proveedor"] == edicion["valores_posteriores"]["codigos_proveedor"]


def test_edicion_sin_cambios_no_genera_evento(api: TestClient, motor: Engine) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api), "P-001", nombre="Cemento", punto_reorden="20")
    antes = escalar(motor, "SELECT count(*) FROM auditoria")
    respuesta = api.patch(_url(producto["id"]), json={"nombre": "Cemento", "punto_reorden": "20", "codigo_interno": "p-001"})
    assert respuesta.status_code == 200
    assert escalar(motor, "SELECT count(*) FROM auditoria") == antes


def test_edicion_rechazada_no_deja_evento_ni_cambios(api: TestClient, motor: Engine) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    proveedor = crear_proveedor(api)
    crear_producto(api, unidad, "P-001", codigos_proveedor=[{"proveedor_id": proveedor, "codigo": "X-1"}])
    segundo = crear_producto(api, unidad, "P-002", nombre="Original")
    antes = (filas(motor, "SELECT * FROM producto ORDER BY id"), escalar(motor, "SELECT count(*) FROM auditoria"))
    # El nombre se aplicaría primero, pero el código de proveedor en uso invalida toda la edición.
    respuesta = api.patch(
        _url(segundo["id"]),
        json={"nombre": "Cambiado", "codigos_proveedor": [{"proveedor_id": proveedor, "codigo": "X-1"}]},
    )
    assert respuesta.status_code == 409
    assert (filas(motor, "SELECT * FROM producto ORDER BY id"), escalar(motor, "SELECT count(*) FROM auditoria")) == antes
    assert api.get(_url(segundo["id"])).json()["nombre"] == "Original"


# ---------- código interno asignado por el sistema ----------


def _alta_sin_codigo(api: TestClient, unidad: int, nombre: str, **otros: Any):
    return api.post(URL, json={"nombre": nombre, "unidad_base_id": unidad, **otros})


def test_el_sistema_asigna_el_codigo_con_el_prefijo_de_la_categoria(api: TestClient) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    categoria = crear_categoria(api, "Fontanería")
    crear_producto(api, unidad, "FON-005", categoria_id=categoria)

    siguiente = _alta_sin_codigo(api, unidad, "Tubo", categoria_id=categoria).json()
    otro = _alta_sin_codigo(api, unidad, "Codo", categoria_id=categoria).json()
    suelto = _alta_sin_codigo(api, unidad, "Varios").json()

    assert [siguiente["codigo_interno"], otro["codigo_interno"]] == ["FON-006", "FON-007"]
    assert suelto["codigo_interno"] == "GEN-001"


def test_el_codigo_asignado_nunca_es_el_del_proveedor(api: TestClient) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    proveedor = crear_proveedor(api)

    creado = _alta_sin_codigo(
        api, unidad, "Tubo", codigos_proveedor=[{"proveedor_id": proveedor, "codigo": "gen-001"}]
    ).json()

    assert creado["codigo_interno"] == "GEN-002"


def test_no_se_admite_como_codigo_interno_el_del_proveedor(api: TestClient) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    proveedor = crear_proveedor(api)
    codigos = [{"proveedor_id": proveedor, "codigo": "010020"}]

    alta = _alta_sin_codigo(api, unidad, "Tubo", codigo_interno="010020", codigos_proveedor=codigos)
    producto = _alta_sin_codigo(api, unidad, "Tubo", codigos_proveedor=codigos).json()
    cambio = api.patch(_url(producto["id"]), json={"codigo_interno": "010020"})
    nuevo_codigo = api.patch(
        _url(producto["id"]),
        json={"codigos_proveedor": [*codigos, {"proveedor_id": proveedor, "codigo": producto["codigo_interno"]}]},
    )

    assert [alta.status_code, cambio.status_code, nuevo_codigo.status_code] == [422, 422, 422]
