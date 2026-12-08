"""Categorías y unidades de medida (RF-10) contra PostgreSQL real.

El nombre (y la abreviatura de las unidades) no se repite sin distinguir mayúsculas: lo
comprueba el servicio (409) y lo garantiza PostgreSQL con índices únicos sobre `lower(...)`."""

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.exc import IntegrityError

from tests.utilidades_api import (  # noqa: F401  (fixtures reutilizados)
    api,
    crear_categoria,
    crear_unidad,
    escalar,
    filas,
    id_actor,
)

CATEGORIAS = "/api/v1/categorias"
UNIDADES = "/api/v1/unidades"


def _eventos(motor: Engine, accion: str) -> list[dict[str, Any]]:
    return filas(motor, "SELECT * FROM auditoria WHERE accion = :a ORDER BY id", a=accion)


# ---------- categorías ----------


def test_alta_listado_y_edicion_de_categorias(api: TestClient, motor: Engine) -> None:  # noqa: F811
    respuesta = api.post(CATEGORIAS, json={"nombre": "  Cementos  "})
    assert respuesta.status_code == 201
    assert respuesta.json() == {"id": respuesta.json()["id"], "nombre": "Cementos", "activo": True}
    otra = crear_categoria(api, "Acero")
    assert [c["nombre"] for c in api.get(CATEGORIAS).json()] == ["Acero", "Cementos"]

    renombrada = api.patch(f"{CATEGORIAS}/{otra}", json={"nombre": "Aceros"})
    assert renombrada.status_code == 200
    assert renombrada.json()["nombre"] == "Aceros"
    # Cambiar solo las mayúsculas de su propio nombre no es un duplicado.
    assert api.patch(f"{CATEGORIAS}/{otra}", json={"nombre": "ACEROS"}).status_code == 200

    actor = id_actor(motor)
    assert [e["actor_id"] for e in _eventos(motor, "CATEGORIA_CREADA")] == [actor, actor]
    assert len(_eventos(motor, "CATEGORIA_ACTUALIZADA")) == 2


@pytest.mark.parametrize("repetido", ["Cementos", "cementos", "CEMENTOS", "  cEmEnToS "])
def test_categoria_duplicada_sin_distinguir_mayusculas_responde_409(
    api: TestClient, motor: Engine, repetido: str  # noqa: F811
) -> None:
    crear_categoria(api, "Cementos")
    respuesta = api.post(CATEGORIAS, json={"nombre": repetido})
    assert respuesta.status_code == 409
    assert respuesta.json()["detail"].startswith("Ya existe la categoría")
    assert escalar(motor, "SELECT count(*) FROM categoria") == 1


def test_renombrar_categoria_a_otra_existente_responde_409(api: TestClient) -> None:  # noqa: F811
    crear_categoria(api, "Cementos")
    otra = crear_categoria(api, "Acero")
    assert api.patch(f"{CATEGORIAS}/{otra}", json={"nombre": "cementos"}).status_code == 409
    assert api.get(CATEGORIAS).json()[0]["nombre"] == "Acero"


def test_desactivar_categoria_y_solo_activas(api: TestClient) -> None:  # noqa: F811
    activa = crear_categoria(api, "Acero")
    inactiva = crear_categoria(api, "Cementos")
    respuesta = api.patch(f"{CATEGORIAS}/{inactiva}", json={"activo": False})
    assert respuesta.status_code == 200
    assert respuesta.json()["activo"] is False
    assert [c["id"] for c in api.get(CATEGORIAS).json()] == [activa, inactiva]  # se conserva
    assert [c["id"] for c in api.get(CATEGORIAS, params={"solo_activas": True}).json()] == [activa]
    # El nombre de una categoría desactivada sigue ocupado.
    assert api.post(CATEGORIAS, json={"nombre": "cementos"}).status_code == 409


@pytest.mark.parametrize("cuerpo", [{}, {"nombre": ""}, {"nombre": "x" * 101}, {"nombre": "X", "activo": True}])
def test_categoria_invalida_responde_422(api: TestClient, cuerpo: dict) -> None:  # noqa: F811
    assert api.post(CATEGORIAS, json=cuerpo).status_code == 422


def test_categoria_inexistente_responde_404(api: TestClient) -> None:  # noqa: F811
    respuesta = api.patch(f"{CATEGORIAS}/999", json={"nombre": "X"})
    assert respuesta.status_code == 404
    assert respuesta.json() == {"detail": "La categoría no existe."}


# ---------- unidades de medida ----------


def test_alta_listado_y_edicion_de_unidades(api: TestClient, motor: Engine) -> None:  # noqa: F811
    respuesta = api.post(UNIDADES, json={"nombre": "Saco", "abreviatura": "sco"})
    assert respuesta.status_code == 201
    assert respuesta.json() == {"id": respuesta.json()["id"], "nombre": "Saco", "abreviatura": "sco", "activo": True}
    kilo = crear_unidad(api, "Kilogramo", "kg")
    assert [u["nombre"] for u in api.get(UNIDADES).json()] == ["Kilogramo", "Saco"]
    editada = api.patch(f"{UNIDADES}/{kilo}", json={"abreviatura": "KG"})
    assert editada.status_code == 200
    assert editada.json()["abreviatura"] == "KG"
    assert len(_eventos(motor, "UNIDAD_CREADA")) == 2
    assert len(_eventos(motor, "UNIDAD_ACTUALIZADA")) == 1


@pytest.mark.parametrize(
    "cuerpo",
    [
        {"nombre": "saco", "abreviatura": "s"},  # nombre repetido en otra grafía
        {"nombre": "Bolsa", "abreviatura": "SCO"},  # abreviatura repetida en otra grafía
        {"nombre": "SACO", "abreviatura": "Sco"},
    ],
)
def test_unidad_duplicada_por_nombre_o_abreviatura_responde_409(
    api: TestClient, motor: Engine, cuerpo: dict  # noqa: F811
) -> None:
    crear_unidad(api, "Saco", "sco")
    respuesta = api.post(UNIDADES, json=cuerpo)
    assert respuesta.status_code == 409
    assert respuesta.json() == {"detail": "Ya existe una unidad con ese nombre o esa abreviatura."}
    assert escalar(motor, "SELECT count(*) FROM unidad_medida") == 1


def test_editar_unidad_a_nombre_o_abreviatura_de_otra_responde_409(api: TestClient) -> None:  # noqa: F811
    crear_unidad(api, "Saco", "sco")
    kilo = crear_unidad(api, "Kilogramo", "kg")
    assert api.patch(f"{UNIDADES}/{kilo}", json={"nombre": "SACO"}).status_code == 409
    assert api.patch(f"{UNIDADES}/{kilo}", json={"abreviatura": "Sco"}).status_code == 409
    assert api.patch(f"{UNIDADES}/{kilo}", json={"nombre": "KILOGRAMO"}).status_code == 200


def test_desactivar_unidad_y_solo_activas(api: TestClient) -> None:  # noqa: F811
    activa = crear_unidad(api, "Kilogramo", "kg")
    inactiva = crear_unidad(api, "Saco", "sco")
    assert api.patch(f"{UNIDADES}/{inactiva}", json={"activo": False}).json()["activo"] is False
    assert [u["id"] for u in api.get(UNIDADES).json()] == [activa, inactiva]
    assert [u["id"] for u in api.get(UNIDADES, params={"solo_activas": True}).json()] == [activa]


@pytest.mark.parametrize(
    "cuerpo",
    [{"nombre": "Saco"}, {"abreviatura": "s"}, {"nombre": "Saco", "abreviatura": "x" * 21}, {"nombre": None, "abreviatura": "s"}],
)
def test_unidad_invalida_responde_422(api: TestClient, cuerpo: dict) -> None:  # noqa: F811
    assert api.post(UNIDADES, json=cuerpo).status_code == 422


def test_unidad_inexistente_responde_404(api: TestClient) -> None:  # noqa: F811
    respuesta = api.patch(f"{UNIDADES}/999", json={"nombre": "X"})
    assert respuesta.status_code == 404
    assert respuesta.json() == {"detail": "La unidad de medida no existe."}


# ---------- restricciones en PostgreSQL ----------


@pytest.mark.parametrize(
    ("sql", "indice"),
    [
        ("INSERT INTO categoria (nombre) VALUES ('cementos')", "uq_categoria_nombre_normalizado"),
        ("INSERT INTO unidad_medida (nombre, abreviatura) VALUES ('saco', 'otra')", "uq_unidad_medida_nombre_normalizado"),
        ("INSERT INTO unidad_medida (nombre, abreviatura) VALUES ('Otra', 'SCO')", "uq_unidad_medida_abreviatura_normalizada"),
    ],
)
def test_postgresql_rechaza_duplicados_en_minusculas(
    api: TestClient, motor: Engine, sql: str, indice: str  # noqa: F811
) -> None:
    crear_categoria(api, "Cementos")
    crear_unidad(api, "Saco", "sco")
    with pytest.raises(IntegrityError) as error:
        with motor.begin() as con:
            con.execute(text(sql))
    assert error.value.orig.diag.constraint_name == indice


def test_los_indices_unicos_existen_tras_la_migracion(motor: Engine) -> None:
    with motor.connect() as con:
        indices = dict(
            con.execute(
                text(
                    "SELECT indexname, indexdef FROM pg_indexes "
                    "WHERE tablename IN ('categoria', 'unidad_medida') AND indexdef LIKE 'CREATE UNIQUE%lower%'"
                )
            ).all()
        )
    assert set(indices) == {
        "uq_categoria_nombre_normalizado",
        "uq_unidad_medida_nombre_normalizado",
        "uq_unidad_medida_abreviatura_normalizada",
    }
