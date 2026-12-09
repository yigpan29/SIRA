"""Cliente autenticado para las pruebas de los módulos de la issue 04 (contra PostgreSQL real)."""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.orm import Session

from app.core.config import obtener_configuracion
from app.db.session import abrir_sesion
from app.main import app
from app.services.cuenta_administrativa import asegurar_cuenta_administrativa

IDENTIFICADOR = "admin"
CONTRASENA = "clave-de-prueba-segura"

# Tablas que se vacían antes de cada prueba de los módulos de catálogo e inventario.
TABLAS = (
    "auditoria, movimiento_inventario, archivo_factura, entrada_detalle, factura, entrada, "
    "producto_proveedor, producto, proveedor, categoria, unidad_medida, sesion, "
    "intento_inicio_sesion, cuenta_acceso"
)


def vaciar_tablas(motor: Engine) -> None:
    """Deja las tablas de la issue 04 vacías y siembra la cuenta administrativa. Los
    fixtures lo llaman al empezar y al terminar, para no dejar datos a otros módulos."""
    with motor.begin() as con:
        con.execute(text(f"TRUNCATE {TABLAS} RESTART IDENTITY CASCADE"))
    with abrir_sesion() as bd:
        asegurar_cuenta_administrativa(bd, IDENTIFICADOR, CONTRASENA)


@pytest.fixture
def bd(motor: Engine) -> Iterator[Session]:
    """Sesión de SQLAlchemy sobre la base vacía, para probar los servicios sin HTTP."""
    vaciar_tablas(motor)
    sesion = abrir_sesion()
    try:
        yield sesion
    finally:
        sesion.rollback()
        sesion.close()
        # Sin datos confirmados para las pruebas siguientes (p. ej. test_restricciones).
        vaciar_tablas(motor)


def id_actor(motor: Engine) -> int:
    """Id de la cuenta administrativa sembrada (actor de la auditoría)."""
    with motor.connect() as con:
        return con.execute(text("SELECT id FROM cuenta_acceso")).scalar_one()


def filas(motor: Engine, sql: str, **parametros: Any) -> list[Any]:
    """Consulta directa a PostgreSQL, fuera de la sesión de la aplicación."""
    with motor.connect() as con:
        return list(con.execute(text(sql), parametros).mappings().all())


def escalar(motor: Engine, sql: str, **parametros: Any) -> Any:
    with motor.connect() as con:
        return con.execute(text(sql), parametros).scalar()


@pytest.fixture
def api(motor: Engine) -> Iterator[TestClient]:
    """TestClient con sesión iniciada y la cabecera `X-CSRF-Token` en todas las peticiones."""
    vaciar_tablas(motor)
    configuracion = obtener_configuracion().model_copy(update={"sesion_cookie_segura": False})
    app.dependency_overrides[obtener_configuracion] = lambda: configuracion
    cliente = TestClient(app)
    respuesta = cliente.post(
        "/api/v1/sesion", json={"identificador": IDENTIFICADOR, "contrasena": CONTRASENA}
    )
    assert respuesta.status_code == 200
    cliente.headers["X-CSRF-Token"] = respuesta.json()["token_csrf"]
    yield cliente
    app.dependency_overrides.clear()
    vaciar_tablas(motor)


def crear_unidad(api: TestClient, nombre: str = "Unidad", abreviatura: str = "und") -> int:
    respuesta = api.post("/api/v1/unidades", json={"nombre": nombre, "abreviatura": abreviatura})
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


def crear_categoria(api: TestClient, nombre: str = "Cementos") -> int:
    respuesta = api.post("/api/v1/categorias", json={"nombre": nombre})
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


def crear_proveedor(api: TestClient, nombre: str = "Proveedor Ficticio S.A.", **otros: object) -> int:
    respuesta = api.post("/api/v1/proveedores", json={"nombre_comercial": nombre, **otros})
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


def crear_producto(api: TestClient, unidad_id: int, codigo: str = "P-001", **otros: object) -> dict:
    cuerpo = {"codigo_interno": codigo, "nombre": otros.pop("nombre", f"Producto {codigo}"), "unidad_base_id": unidad_id}
    cuerpo.update(otros)
    respuesta = api.post("/api/v1/productos", json=cuerpo)
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()


def mover(api: TestClient, producto_id: int, **cuerpo: object):
    """POST /productos/{id}/movimientos (salida o ajuste) sin afirmar el resultado."""
    return api.post(f"/api/v1/productos/{producto_id}/movimientos", json=cuerpo)


def salida(api: TestClient, producto_id: int, cantidad: str, motivo: str = "Consumo en obra"):
    return mover(api, producto_id, tipo="SALIDA", cantidad=cantidad, motivo=motivo)


def ajuste(api: TestClient, producto_id: int, conteo: str, motivo: str = "Conteo físico mensual"):
    return mover(api, producto_id, tipo="AJUSTE", conteo_fisico=conteo, motivo=motivo)


def reconciliar(motor: Engine, producto_id: int) -> None:
    """Libro mayor y valor derivado coinciden (AGENTS §5): `producto.existencias` es la suma
    de los movimientos, y cada movimiento encadena anterior + cantidad = posterior partiendo
    del posterior del movimiento previo."""
    existencias = escalar(motor, "SELECT existencias FROM producto WHERE id = :id", id=producto_id)
    movimientos = filas(
        motor,
        "SELECT cantidad, existencias_anterior, existencias_posterior FROM movimiento_inventario "
        "WHERE producto_id = :id ORDER BY id",
        id=producto_id,
    )
    suma = sum((m["cantidad"] for m in movimientos), start=existencias * 0)
    assert existencias == suma, f"existencias {existencias} != suma de movimientos {suma}"
    saldo = existencias * 0
    for movimiento in movimientos:
        assert movimiento["existencias_anterior"] == saldo, "movimiento no encadenado con el anterior"
        assert movimiento["existencias_anterior"] + movimiento["cantidad"] == movimiento["existencias_posterior"]
        saldo = movimiento["existencias_posterior"]
    assert saldo == existencias
    assert existencias >= 0
