"""API de proveedores contra PostgreSQL real (RF-17, RF-18; CP-17)."""

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from tests.utilidades_api import (  # noqa: F401  (fixtures reutilizados)
    api,
    crear_producto,
    crear_proveedor,
    crear_unidad,
    escalar,
    filas,
    id_actor,
)

URL = "/api/v1/proveedores"


def _url(proveedor_id: int) -> str:
    return f"{URL}/{proveedor_id}"


def _nombres(api: TestClient, **filtros: Any) -> list[str]:  # noqa: F811
    respuesta = api.get(URL, params=filtros)
    assert respuesta.status_code == 200, respuesta.text
    return [p["nombre_comercial"] for p in respuesta.json()["elementos"]]


def _eventos(motor: Engine, accion: str) -> list[dict[str, Any]]:
    return filas(motor, "SELECT * FROM auditoria WHERE accion = :a ORDER BY id", a=accion)


# ---------- CRUD (RF-17) ----------


def test_crear_consultar_y_editar(api: TestClient, motor: Engine) -> None:  # noqa: F811
    respuesta = api.post(
        URL,
        json={
            "nombre_comercial": "  Ferretería Ficticia S.A.  ",
            "ruc": "155-1234-56789",
            "telefono": "+507 600-0000",
            "correo": "compras@ficticia.test",
            "direccion": "Calle 50, Ciudad de Panamá",
        },
    )
    assert respuesta.status_code == 201, respuesta.text
    creado = respuesta.json()
    assert creado == {
        "id": creado["id"],
        "nombre_comercial": "Ferretería Ficticia S.A.",
        "ruc": "155-1234-56789",
        "telefono": "+507 600-0000",
        "correo": "compras@ficticia.test",
        "direccion": "Calle 50, Ciudad de Panamá",
        "activo": True,
    }
    assert api.get(_url(creado["id"])).json() == creado

    editado = api.patch(_url(creado["id"]), json={"telefono": "+507 611-1111", "ruc": None})
    assert editado.status_code == 200
    assert editado.json()["telefono"] == "+507 611-1111"
    assert editado.json()["ruc"] is None
    assert editado.json()["nombre_comercial"] == "Ferretería Ficticia S.A."


def test_solo_el_nombre_es_obligatorio(api: TestClient) -> None:  # noqa: F811
    respuesta = api.post(URL, json={"nombre_comercial": "Mínimo"})
    assert respuesta.status_code == 201
    assert {k: v for k, v in respuesta.json().items() if v is None} == dict.fromkeys(
        ("ruc", "telefono", "correo", "direccion")
    )


@pytest.mark.parametrize(
    "cuerpo",
    [
        {},
        {"nombre_comercial": "   "},
        {"nombre_comercial": "X", "correo": "sin-arroba"},
        {"nombre_comercial": "X", "correo": "a@b"},
        {"nombre_comercial": "X", "correo": "a b@c.com"},
        {"nombre_comercial": "X", "correo": "a@@c.com"},
        {"nombre_comercial": "X", "activo": False},
        {"nombre_comercial": "X", "ruc": "1" * 31},
    ],
    ids=["vacio", "nombre_en_blanco", "correo_sin_arroba", "correo_sin_dominio", "correo_con_espacio",
         "correo_doble_arroba", "campo_ajeno", "ruc_largo"],
)
def test_alta_invalida_responde_422(api: TestClient, motor: Engine, cuerpo: dict) -> None:  # noqa: F811
    respuesta = api.post(URL, json=cuerpo)
    assert respuesta.status_code == 422, respuesta.text
    assert escalar(motor, "SELECT count(*) FROM proveedor") == 0


def test_correo_invalido_responde_422_con_mensaje_en_espanol(api: TestClient) -> None:  # noqa: F811
    respuesta = api.post(URL, json={"nombre_comercial": "X", "correo": "no-es-correo"})
    assert respuesta.json()["errores"] == [{"campo": "correo", "mensaje": "El formato no es válido."}]
    proveedor = crear_proveedor(api)
    assert api.patch(_url(proveedor), json={"correo": "tampoco"}).status_code == 422


@pytest.mark.parametrize("cuerpo", [{"nombre_comercial": None}, {"activo": None}, {"productos": []}])
def test_patch_invalido_responde_422(api: TestClient, cuerpo: dict) -> None:  # noqa: F811
    proveedor = crear_proveedor(api)
    assert api.patch(_url(proveedor), json=cuerpo).status_code == 422


def test_proveedor_inexistente_responde_404(api: TestClient) -> None:  # noqa: F811
    assert api.get(_url(999)).status_code == 404
    assert api.get(_url(999)).json() == {"detail": "El proveedor no existe."}
    assert api.patch(_url(999), json={"telefono": "1"}).status_code == 404


def test_no_hay_ruta_para_borrar_proveedores(api: TestClient) -> None:  # noqa: F811
    assert api.delete(_url(crear_proveedor(api))).status_code == 405


# ---------- búsqueda y filtros (RF-18) ----------


@pytest.fixture
def proveedores(api: TestClient) -> dict[str, int]:  # noqa: F811
    ids = {
        "alfa": crear_proveedor(api, "Alfa Materiales", ruc="8-123-456"),
        "beta": crear_proveedor(api, "Beta Ferretería", ruc="155-999"),
        "gamma": crear_proveedor(api, "Gamma 100% Hierro"),
    }
    assert api.patch(_url(ids["beta"]), json={"activo": False}).status_code == 200
    return ids


def test_busqueda_por_nombre_o_ruc(api: TestClient, proveedores: dict[str, int]) -> None:  # noqa: F811
    assert _nombres(api, busqueda="alfa") == ["Alfa Materiales"]
    assert _nombres(api, busqueda="FERRET") == ["Beta Ferretería"]
    assert _nombres(api, busqueda="123-4") == ["Alfa Materiales"]
    assert _nombres(api, busqueda="155") == ["Beta Ferretería"]
    assert _nombres(api, busqueda="%") == ["Gamma 100% Hierro"]
    assert _nombres(api, busqueda="no-existe") == []


def test_filtro_activo_y_combinado(api: TestClient, proveedores: dict[str, int]) -> None:  # noqa: F811
    assert _nombres(api) == ["Alfa Materiales", "Gamma 100% Hierro", "Beta Ferretería"]  # activos primero
    assert _nombres(api, activo=True) == ["Alfa Materiales", "Gamma 100% Hierro"]
    assert _nombres(api, activo=False) == ["Beta Ferretería"]
    assert _nombres(api, busqueda="155", activo=True) == []
    assert _nombres(api, busqueda="a", activo=False) == ["Beta Ferretería"]


@pytest.mark.parametrize(
    ("orden", "esperado"),
    [
        ("nombre", ["Alfa Materiales", "Beta Ferretería", "Gamma 100% Hierro"]),
        ("-nombre", ["Gamma 100% Hierro", "Beta Ferretería", "Alfa Materiales"]),
        # Sin RUC, al final en los dos sentidos.
        ("ruc", ["Beta Ferretería", "Alfa Materiales", "Gamma 100% Hierro"]),
        ("-ruc", ["Alfa Materiales", "Beta Ferretería", "Gamma 100% Hierro"]),
    ],
)
def test_ordenar_proveedores(
    api: TestClient, proveedores: dict[str, int], orden: str, esperado: list[str]  # noqa: F811
) -> None:
    assert _nombres(api, orden=orden) == esperado
    assert _nombres(api, orden=orden, activo=True) == [n for n in esperado if n != "Beta Ferretería"]


def test_orden_de_proveedores_invalido_responde_422(api: TestClient) -> None:  # noqa: F811
    assert api.get(URL, params={"orden": "telefono"}).status_code == 422


def test_paginacion_de_proveedores(api: TestClient, proveedores: dict[str, int]) -> None:  # noqa: F811
    pagina = api.get(URL, params={"por_pagina": 2, "pagina": 2}).json()
    assert (pagina["total"], pagina["total_paginas"], len(pagina["elementos"])) == (3, 2, 1)
    assert api.get(URL, params={"por_pagina": 101}).status_code == 422


# ---------- desactivación (RN-08) ----------


def test_desactivar_conserva_el_registro_y_sus_codigos(api: TestClient, motor: Engine) -> None:  # noqa: F811
    proveedor = crear_proveedor(api, "Alfa", ruc="1-2-3")
    producto = crear_producto(api, crear_unidad(api), codigos_proveedor=[{"proveedor_id": proveedor, "codigo": "A-1"}])
    respuesta = api.patch(_url(proveedor), json={"activo": False})
    assert respuesta.status_code == 200
    assert respuesta.json()["activo"] is False

    assert api.get(_url(proveedor)).json()["ruc"] == "1-2-3"
    assert _nombres(api, activo=False) == ["Alfa"]
    assert escalar(motor, "SELECT count(*) FROM proveedor") == 1
    codigos = api.get(f"/api/v1/productos/{producto['id']}").json()["codigos_proveedor"]
    assert [(c["proveedor"]["id"], c["proveedor"]["activo"], c["codigo"]) for c in codigos] == [(proveedor, False, "A-1")]

    assert api.patch(_url(proveedor), json={"activo": True}).json()["activo"] is True


# ---------- auditoría ----------


def test_auditoria_de_proveedores(api: TestClient, motor: Engine) -> None:  # noqa: F811
    actor = id_actor(motor)
    proveedor = crear_proveedor(api, "Alfa", correo="a@alfa.test")
    [alta] = _eventos(motor, "PROVEEDOR_CREADO")
    assert (alta["actor_id"], alta["entidad"], alta["entidad_id"]) == (actor, "proveedor", proveedor)
    assert alta["valores_anteriores"] is None
    assert alta["valores_posteriores"] == {
        "nombre_comercial": "Alfa", "ruc": None, "telefono": None, "correo": "a@alfa.test", "direccion": None, "activo": True,
    }

    api.patch(_url(proveedor), json={"nombre_comercial": "Alfa S.A."})
    [edicion] = _eventos(motor, "PROVEEDOR_ACTUALIZADO")
    assert edicion["valores_anteriores"]["nombre_comercial"] == "Alfa"
    assert edicion["valores_posteriores"]["nombre_comercial"] == "Alfa S.A."

    api.patch(_url(proveedor), json={"activo": False})
    api.patch(_url(proveedor), json={"activo": True})
    assert len(_eventos(motor, "PROVEEDOR_DESACTIVADO")) == 1
    assert len(_eventos(motor, "PROVEEDOR_REACTIVADO")) == 1

    antes = escalar(motor, "SELECT count(*) FROM auditoria")
    assert api.patch(_url(proveedor), json={"nombre_comercial": "Alfa S.A."}).status_code == 200
    assert escalar(motor, "SELECT count(*) FROM auditoria") == antes  # sin cambios, sin evento


# ---------- CP-17 ----------


def test_cp17_productos_filtrados_por_proveedor(api: TestClient) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    a, b = crear_proveedor(api, "Alfa"), crear_proveedor(api, "Beta")
    crear_producto(api, unidad, "P-1", codigos_proveedor=[{"proveedor_id": a, "codigo": "A-1"}])
    crear_producto(api, unidad, "P-2", codigos_proveedor=[{"proveedor_id": a, "codigo": "A-2"}, {"proveedor_id": b, "codigo": "B-2"}])
    crear_producto(api, unidad, "P-3", codigos_proveedor=[{"proveedor_id": b, "codigo": "B-3"}])
    crear_producto(api, unidad, "P-4")

    def codigos(proveedor_id: int) -> list[str]:
        return sorted(p["codigo_interno"] for p in api.get("/api/v1/productos", params={"proveedor_id": proveedor_id}).json()["elementos"])

    assert codigos(a) == ["P-1", "P-2"]
    assert codigos(b) == ["P-2", "P-3"]
    assert codigos(999) == []
    # PRD §5.4: Proveedores no lista productos; la consulta se hace con el filtro.
    assert "productos" not in api.get(_url(a)).json()
    assert api.get(f"{_url(a)}/productos").status_code == 404
