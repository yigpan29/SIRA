"""Las rutas de la issue 04 exigen sesión (RF-02) y, en métodos con efectos, el token CSRF.

`test_autenticacion_api.test_todas_las_rutas_salvo_las_publicas_exigen_sesion` recorre el
esquema OpenAPI; aquí se comprueba que ese recorrido incluye las rutas nuevas y que cada
una responde 401 sin sesión, y 403 sin `X-CSRF-Token` con sesión."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.api.dependencias import CABECERA_CSRF
from app.main import app
from tests.utilidades_api import api, crear_unidad, escalar, vaciar_tablas  # noqa: F401

RUTAS_ISSUE_04 = {
    ("GET", "/api/v1/productos"),
    ("POST", "/api/v1/productos"),
    ("GET", "/api/v1/productos/{producto_id}"),
    ("PATCH", "/api/v1/productos/{producto_id}"),
    ("GET", "/api/v1/productos/{producto_id}/movimientos"),
    ("POST", "/api/v1/productos/{producto_id}/movimientos"),
    ("GET", "/api/v1/proveedores"),
    ("POST", "/api/v1/proveedores"),
    ("GET", "/api/v1/proveedores/{proveedor_id}"),
    ("PATCH", "/api/v1/proveedores/{proveedor_id}"),
    ("GET", "/api/v1/categorias"),
    ("POST", "/api/v1/categorias"),
    ("PATCH", "/api/v1/categorias/{categoria_id}"),
    ("GET", "/api/v1/unidades"),
    ("POST", "/api/v1/unidades"),
    ("PATCH", "/api/v1/unidades/{unidad_id}"),
}


def _operaciones_openapi() -> set[tuple[str, str]]:
    return {
        (metodo.upper(), ruta) for ruta, operaciones in app.openapi()["paths"].items() for metodo in operaciones
    }


def _concreta(ruta: str) -> str:
    return ruta.replace("{producto_id}", "1").replace("{proveedor_id}", "1").replace(
        "{categoria_id}", "1"
    ).replace("{unidad_id}", "1")


def test_la_prueba_global_de_sesion_recorre_las_rutas_nuevas() -> None:
    assert RUTAS_ISSUE_04 <= _operaciones_openapi()


@pytest.mark.parametrize(("metodo", "ruta"), sorted(RUTAS_ISSUE_04))
def test_sin_sesion_responden_401(motor: Engine, metodo: str, ruta: str) -> None:
    vaciar_tablas(motor)
    respuesta = TestClient(app).request(metodo, _concreta(ruta), json={})
    assert respuesta.status_code == 401
    assert respuesta.json() == {"detail": "Tu sesión no es válida o expiró. Inicia sesión de nuevo."}


@pytest.mark.parametrize(
    ("metodo", "ruta"), sorted(r for r in RUTAS_ISSUE_04 if r[0] in {"POST", "PATCH"})
)
@pytest.mark.parametrize("token", [None, "token-falso"])
def test_con_sesion_sin_token_csrf_valido_responden_403(
    api: TestClient, motor: Engine, metodo: str, ruta: str, token: str | None  # noqa: F811
) -> None:
    unidad = crear_unidad(api)
    auditoria_antes = escalar(motor, "SELECT count(*) FROM auditoria")
    cabeceras = {k: v for k, v in api.headers.items() if k.lower() != CABECERA_CSRF.lower()}
    if token:
        cabeceras[CABECERA_CSRF] = token
    api.headers.clear()
    api.headers.update(cabeceras)
    cuerpo = {"codigo_interno": "P-1", "nombre": "X", "unidad_base_id": unidad, "nombre_comercial": "X"}
    respuesta = api.request(metodo, _concreta(ruta).replace("/1", f"/{unidad}"), json=cuerpo)
    assert respuesta.status_code == 403
    assert respuesta.json() == {
        "detail": "La solicitud no se pudo verificar. Recarga la página e inténtalo de nuevo."
    }
    assert escalar(motor, "SELECT count(*) FROM auditoria") == auditoria_antes
    assert escalar(motor, "SELECT count(*) FROM producto") == 0
