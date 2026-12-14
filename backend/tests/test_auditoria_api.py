"""Consulta del registro de auditoría contra PostgreSQL real (issue 09, RF-49 a RF-51).

Lo que se comprueba: que las operaciones relevantes dejan su evento con fecha, actor,
entidad y acción; que se puede seguir el rastro de una entidad concreta; que los filtros
de RF-51 se combinan; y que el registro **no se puede editar ni borrar**, ni por la API
ni con una consulta directa a PostgreSQL."""

from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.exc import DBAPIError

from tests.utilidades_api import (  # noqa: F401  (fixtures reutilizados)
    ajuste,
    api,
    crear_categoria,
    crear_producto,
    crear_proveedor,
    crear_unidad,
    escalar,
    salida,
)

URL = "/api/v1/auditoria"


# --- Ayudantes -----------------------------------------------------------------------


def listar(api: TestClient, **filtros: Any) -> dict[str, Any]:
    respuesta = api.get(URL, params=filtros or None)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def acciones(pagina: dict[str, Any]) -> list[str]:
    return [evento["accion"] for evento in pagina["elementos"]]


@pytest.fixture
def historia(api: TestClient) -> dict[str, int]:
    """Las operaciones de inventario de un producto: alta, existencias iniciales, salida,
    ajuste y una modificación. Cada una debe haber dejado su evento (RF-49)."""
    unidad = crear_unidad(api)
    categoria = crear_categoria(api)
    proveedor = crear_proveedor(api)
    producto = crear_producto(
        api, unidad, categoria_id=categoria, existencias_iniciales="25.5", punto_reorden="10"
    )
    assert salida(api, producto["id"], "5.5").status_code == 201
    assert ajuste(api, producto["id"], "12").status_code == 201
    respuesta = api.patch(f"/api/v1/productos/{producto['id']}", json={"punto_reorden": "30"})
    assert respuesta.status_code == 200, respuesta.text
    return {
        "unidad": unidad,
        "categoria": categoria,
        "proveedor": proveedor,
        "producto": producto["id"],
    }


# --- Qué queda registrado (RF-49, RF-50) ---------------------------------------------


def test_las_operaciones_relevantes_dejan_su_evento(api: TestClient, historia: dict[str, int]) -> None:
    pagina = listar(api, por_pagina=100)
    assert set(acciones(pagina)) == {
        "UNIDAD_CREADA",
        "CATEGORIA_CREADA",
        "PROVEEDOR_CREADO",
        "PRODUCTO_CREADO",
        "EXISTENCIAS_INICIALES",
        "SALIDA_REGISTRADA",
        "AJUSTE_REGISTRADO",
        "PRODUCTO_ACTUALIZADO",
    }
    for evento in pagina["elementos"]:
        assert evento["actor"] == "admin"
        assert evento["fecha"] is not None
        assert evento["entidad"] and evento["entidad_id"] >= 1


def test_lo_mas_reciente_encabeza_el_registro(api: TestClient, historia: dict[str, int]) -> None:
    pagina = listar(api, por_pagina=100)
    fechas = [evento["fecha"] for evento in pagina["elementos"]]
    assert fechas == sorted(fechas, reverse=True)
    assert acciones(pagina)[0] == "PRODUCTO_ACTUALIZADO"
    assert acciones(listar(api, por_pagina=100, orden="fecha"))[0] == "UNIDAD_CREADA"


def test_el_evento_nombra_la_entidad_afectada(api: TestClient, historia: dict[str, int]) -> None:
    """La trazabilidad no termina en el id: la fila dice de qué producto se habla."""
    pagina = listar(api, entidad="producto", entidad_id=historia["producto"])
    assert {evento["etiqueta_entidad"] for evento in pagina["elementos"]} == {"Producto P-001"}


def test_detalle_con_valores_anteriores_y_posteriores(api: TestClient, historia: dict[str, int]) -> None:
    salida_registrada = listar(api, accion="SALIDA_REGISTRADA")["elementos"][0]
    detalle = api.get(f"{URL}/{salida_registrada['id']}").json()
    cambios = {cambio["campo"]: cambio for cambio in detalle["cambios"]}
    assert cambios["existencias"]["anterior"] == "25.5000"
    assert cambios["existencias"]["posterior"] == "20.0000"
    assert cambios["existencias"]["cambio"] is True
    assert cambios["motivo"]["posterior"] == "Consumo en obra"
    # El motivo y la cantidad describen la salida; no son valores que hayan cambiado.
    assert cambios["motivo"]["cambio"] is False
    assert cambios["cantidad"]["posterior"] == "-5.5000"
    assert cambios["cantidad"]["cambio"] is False
    assert detalle["campos_cambiados"] == salida_registrada["campos_cambiados"] == 1


def test_el_alta_conserva_sus_datos_sin_marcarlos_como_modificaciones(
    api: TestClient, historia: dict[str, int]
) -> None:
    evento = listar(api, accion="PRODUCTO_CREADO")["elementos"][0]
    detalle = api.get(f"{URL}/{evento['id']}").json()
    assert evento["campos_cambiados"] == detalle["campos_cambiados"] == 0
    assert detalle["cambios"]
    assert all(not campo["cambio"] for campo in detalle["cambios"])
    nombre = next(c for c in detalle["cambios"] if c["campo"] == "nombre")
    assert nombre["anterior"] is None
    assert nombre["posterior"] == "Producto P-001"


def test_una_modificacion_distingue_el_campo_que_cambio(api: TestClient, historia: dict[str, int]) -> None:
    evento = listar(api, accion="PRODUCTO_ACTUALIZADO")["elementos"][0]
    detalle = api.get(f"{URL}/{evento['id']}").json()
    cambiados = [cambio["campo"] for cambio in detalle["cambios"] if cambio["cambio"]]
    assert cambiados == ["punto_reorden"]
    assert evento["campos_cambiados"] == 1
    punto = next(c for c in detalle["cambios"] if c["campo"] == "punto_reorden")
    assert (punto["anterior"], punto["posterior"]) == ("10.0000", "30.0000")


def test_el_registro_no_guarda_secretos(api: TestClient, historia: dict[str, int]) -> None:
    """Ni la contraseña de la cuenta ni su hash aparecen en ningún evento (RNF-05)."""
    cuerpo = api.get(URL, params={"por_pagina": 100}).text
    assert "contrasena" not in cuerpo and "hash" not in cuerpo
    assert "clave-de-prueba-segura" not in cuerpo


# --- Filtros y búsqueda (RF-51) ------------------------------------------------------


def test_filtra_por_entidad(api: TestClient, historia: dict[str, int]) -> None:
    assert set(acciones(listar(api, entidad="proveedor"))) == {"PROVEEDOR_CREADO"}
    assert set(acciones(listar(api, entidad="categoria"))) == {"CATEGORIA_CREADA"}


def test_filtra_por_accion(api: TestClient, historia: dict[str, int]) -> None:
    pagina = listar(api, accion="AJUSTE_REGISTRADO")
    assert pagina["total"] == 1
    assert pagina["elementos"][0]["entidad_id"] == historia["producto"]


def test_rastro_completo_de_una_entidad(api: TestClient, historia: dict[str, int]) -> None:
    """RF-51 combinado: todo lo que le pasó a un producto, en orden."""
    pagina = listar(api, entidad="producto", entidad_id=historia["producto"], orden="fecha")
    assert acciones(pagina) == [
        "PRODUCTO_CREADO",
        "EXISTENCIAS_INICIALES",
        "SALIDA_REGISTRADA",
        "AJUSTE_REGISTRADO",
        "PRODUCTO_ACTUALIZADO",
    ]


def test_filtra_por_rango_de_fechas(api: TestClient, historia: dict[str, int]) -> None:
    ahora = datetime.now(UTC)
    dentro = listar(
        api,
        desde=(ahora - timedelta(hours=1)).isoformat(),
        hasta=(ahora + timedelta(hours=1)).isoformat(),
        por_pagina=100,
    )
    assert dentro["total"] == 8
    futuro = listar(api, desde=(ahora + timedelta(hours=1)).isoformat())
    assert futuro["total"] == 0 and futuro["elementos"] == []


def test_rango_de_fechas_invertido_es_422(api: TestClient) -> None:
    ahora = datetime.now(UTC)
    respuesta = api.get(
        URL,
        params={"desde": ahora.isoformat(), "hasta": (ahora - timedelta(days=1)).isoformat()},
    )
    assert respuesta.status_code == 422
    assert respuesta.json()["errores"][0]["campo"] == "hasta"


def test_busqueda_por_texto_y_por_identificador(api: TestClient, historia: dict[str, int]) -> None:
    assert set(acciones(listar(api, busqueda="salida"))) == {"SALIDA_REGISTRADA"}
    assert set(acciones(listar(api, busqueda="proveedor"))) == {"PROVEEDOR_CREADO"}
    por_id = listar(api, busqueda=str(historia["producto"]), entidad="producto", por_pagina=100)
    assert por_id["total"] == 5


def test_busqueda_con_digitos_no_decimales_no_provoca_un_error(api: TestClient) -> None:
    # El superíndice es texto válido de búsqueda, pero int("²") no es un id válido.
    pagina = listar(api, busqueda="²")
    assert pagina["total"] == 0
    assert pagina["elementos"] == []


def test_entidad_o_accion_desconocidas_son_422(api: TestClient) -> None:
    """Un valor que el sistema no registra no puede devolver una lista vacía: parecería
    que no ocurrió nada."""
    for campo, valor in (("entidad", "contrasena"), ("accion", "PRODUCTO_BORRADO")):
        respuesta = api.get(URL, params={campo: valor})
        assert respuesta.status_code == 422, respuesta.text
        assert respuesta.json()["errores"][0]["campo"] == campo


def test_paginacion(api: TestClient, historia: dict[str, int]) -> None:
    primera = listar(api, por_pagina=3, orden="fecha")
    assert (primera["total"], primera["total_paginas"], primera["pagina"]) == (8, 3, 1)
    assert len(primera["elementos"]) == 3
    tercera = listar(api, por_pagina=3, pagina=3, orden="fecha")
    assert len(tercera["elementos"]) == 2
    assert not set(acciones(primera)) & set(acciones(tercera))


def test_evento_inexistente_es_404(api: TestClient) -> None:
    respuesta = api.get(f"{URL}/999999")
    assert respuesta.status_code == 404
    assert respuesta.json()["detail"] == "El evento de auditoría no existe."


# --- El registro está protegido (RF-51, AGENTS §12) ----------------------------------


def test_sin_sesion_no_se_consulta(motor: Engine) -> None:
    """La auditoría es un módulo privado como el resto (RF-02)."""
    from fastapi.testclient import TestClient as Cliente

    from app.main import app

    with Cliente(app) as anonimo:
        assert anonimo.get(URL).status_code == 401
        assert anonimo.get(f"{URL}/1").status_code == 401


@pytest.mark.parametrize(
    ("metodo", "ruta"),
    [("post", URL), ("patch", f"{URL}/1"), ("put", f"{URL}/1"), ("delete", f"{URL}/1")],
)
def test_la_api_no_ofrece_forma_de_escribir(api: TestClient, metodo: str, ruta: str) -> None:
    respuesta = getattr(api, metodo)(ruta)
    assert respuesta.status_code == 405, respuesta.text


def test_postgresql_rechaza_modificar_o_borrar_un_evento(api: TestClient, motor: Engine, historia: dict[str, int]) -> None:
    """La garantía no depende de que la aplicación se porte bien: el motor lo impide
    (migración `auditoria_solo_lectura`)."""
    evento_id = listar(api, accion="SALIDA_REGISTRADA")["elementos"][0]["id"]
    for sentencia in (
        "UPDATE auditoria SET accion = 'OTRA' WHERE id = :id",
        "DELETE FROM auditoria WHERE id = :id",
    ):
        with pytest.raises(DBAPIError):
            with motor.begin() as con:
                con.execute(text(sentencia), {"id": evento_id})
    assert escalar(motor, "SELECT accion FROM auditoria WHERE id = :id", id=evento_id) == (
        "SALIDA_REGISTRADA"
    )


def test_consultar_no_escribe_en_el_registro(api: TestClient, motor: Engine, historia: dict[str, int]) -> None:
    antes = escalar(motor, "SELECT count(*) FROM auditoria")
    listar(api, por_pagina=100)
    api.get(f"{URL}/{listar(api)['elementos'][0]['id']}")
    assert escalar(motor, "SELECT count(*) FROM auditoria") == antes
