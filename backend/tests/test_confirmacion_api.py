"""Revisión, confirmación y cancelación de entradas, contra PostgreSQL real.

Cubre RF-27 a RF-34 y los casos CP-04, CP-05, CP-06, CP-07, CP-11, CP-14 y CP-21 del
PRD §14. Ninguna prueba llama a OpenAI: las que parten de una lectura usan el doble del
puerto de extracción (AGENTS §10).

Lo que se comprueba una y otra vez, porque es el corazón de la issue: **antes de
confirmar nada se mueve**, al confirmar se mueve **todo junto**, y confirmar dos veces
mueve lo mismo que confirmar una (RN-07)."""

from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.services import confirmacion
from tests.test_entradas_api import (  # noqa: F401  (fixtures y dobles reutilizados)
    LECTURA_COMPLETA,
    ExtractorDoble,
    cargar_ok,
    extractor,
    lectura,
    procesar_ok,
)
from tests.utilidades_api import (  # noqa: F401  (fixtures reutilizados)
    api,
    crear_categoria,
    crear_producto,
    crear_proveedor,
    crear_unidad,
    escalar,
    filas,
    reconciliar,
    salida,
)

URL = "/api/v1/entradas"
D = Decimal


# --- Ayudantes -----------------------------------------------------------------------


def manual(api: TestClient, **cuerpo: Any):
    return api.post(f"{URL}/manual", json=cuerpo)


def manual_ok(api: TestClient, **cuerpo: Any) -> dict[str, Any]:
    respuesta = manual(api, **cuerpo)
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()


def corregir(api: TestClient, entrada_id: int, **cuerpo: Any):
    return api.patch(f"{URL}/{entrada_id}", json=cuerpo)


def corregir_ok(api: TestClient, entrada_id: int, **cuerpo: Any) -> dict[str, Any]:
    respuesta = corregir(api, entrada_id, **cuerpo)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def agregar_linea(api: TestClient, entrada_id: int, **cuerpo: Any):
    return api.post(f"{URL}/{entrada_id}/lineas", json=cuerpo)


def agregar_linea_ok(api: TestClient, entrada_id: int, **cuerpo: Any) -> dict[str, Any]:
    respuesta = agregar_linea(api, entrada_id, **cuerpo)
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()


def corregir_linea(api: TestClient, entrada_id: int, linea_id: int, **cuerpo: Any):
    return api.patch(f"{URL}/{entrada_id}/lineas/{linea_id}", json=cuerpo)


def corregir_linea_ok(api: TestClient, entrada_id: int, linea_id: int, **cuerpo: Any) -> dict[str, Any]:
    respuesta = corregir_linea(api, entrada_id, linea_id, **cuerpo)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def confirmar(api: TestClient, entrada_id: int):
    return api.post(f"{URL}/{entrada_id}/confirmar")


def confirmar_ok(api: TestClient, entrada_id: int) -> dict[str, Any]:
    respuesta = confirmar(api, entrada_id)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def cancelar(api: TestClient, entrada_id: int, **cuerpo: Any):
    return api.post(f"{URL}/{entrada_id}/cancelar", json=cuerpo or None)


def requisitos(entrada: dict[str, Any]) -> list[str]:
    return [r["mensaje"] for r in entrada["requisitos"]]


def existencias(motor: Engine, producto_id: int) -> Decimal:
    return escalar(motor, "SELECT existencias FROM producto WHERE id = :id", id=producto_id)


def movimientos_de(motor: Engine, producto_id: int) -> list[Any]:
    return filas(
        motor,
        "SELECT tipo, cantidad FROM movimiento_inventario WHERE producto_id = :id ORDER BY id",
        id=producto_id,
    )


def acciones(motor: Engine, entidad: str, entidad_id: int) -> list[str]:
    return [
        f["accion"]
        for f in filas(
            motor,
            "SELECT accion FROM auditoria WHERE entidad = :e AND entidad_id = :i ORDER BY id",
            e=entidad,
            i=entidad_id,
        )
    ]


LINEA_BASICA: dict[str, Any] = {
    "descripcion": "Cemento gris 42.5 kg",
    "cantidad": "40",
    "unidad": "sco",
    "factor_conversion": "1",
    "costo_unitario": "9.00",
    "tipo_costo": "NORMAL",
}


def entrada_lista(api: TestClient, **otros: Any) -> tuple[dict[str, Any], int]:
    """Entrada manual con un producto del catálogo y una línea completa: lista para
    confirmar. Devuelve la entrada y el id del producto."""
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42", nombre="Cemento gris 42.5 kg", **otros)
    entrada = manual_ok(api, motivo="Compra de contado sin factura")
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto["id"], **LINEA_BASICA)
    return entrada, producto["id"]


# --- Entrada manual (RF-31) ----------------------------------------------------------


def test_totales_de_entrada_manual_se_recalculan_y_no_crean_factura(api: TestClient) -> None:
    unidad = crear_unidad(api)
    producto = crear_producto(api, unidad, 'TOTAL-001')
    entrada = manual_ok(api, motivo='Compra', lineas=[{
        'producto_id': producto['id'], 'cantidad': '10', 'unidad': 'und',
        'factor_conversion': '1', 'costo_unitario': '10', 'tipo_costo': 'NORMAL',
    }])
    assert entrada['totales_manual'] == {'subtotal': '100.00', 'impuesto': '7.00', 'total': '107.00', 'tasa_impuesto': '7.00'}
    assert entrada['factura'] is None
    linea = entrada['lineas'][0]['id']
    entrada = corregir_linea_ok(api, entrada['id'], linea, cantidad='5')
    assert entrada['totales_manual']['total'] == '53.50'
    entrada = corregir_linea_ok(api, entrada['id'], linea, descuento='10')
    assert entrada['totales_manual']['total'] == '42.80'
    resultado = confirmar_ok(api, entrada['id'])
    assert resultado['entrada']['totales_manual']['total'] == '42.80'
    assert resultado['entrada']['factura'] is None
    assert api.get(f'{URL}/{entrada["id"]}').json()['totales_manual']['total'] == '42.80'
    assert api.get(URL).json()['elementos'][0]['total'] == '42.80'


def test_totales_manual_no_suman_lineas_excluidas(api: TestClient) -> None:
    entrada = manual_ok(api, motivo='Compra', lineas=[
        {'cantidad': '2', 'costo_unitario': '50'},
        {'cantidad': '1', 'costo_unitario': '500', 'incluido': False},
    ])
    assert entrada['totales_manual']['total'] == '107.00'


def test_crear_manual_con_primer_producto_es_atomico(api: TestClient, motor: Engine) -> None:
    unidad = crear_unidad(api)
    producto = crear_producto(api, unidad, 'MAN-001')
    entrada = manual_ok(api, motivo='Material recibido', lineas=[{
        'producto_id': producto['id'], 'cantidad': '5', 'unidad': 'und',
        'factor_conversion': '1', 'costo_unitario': '2', 'tipo_costo': 'NORMAL',
    }])
    assert len(entrada['lineas']) == 1
    assert entrada['lineas'][0]['producto_id'] == producto['id']
    assert entrada['puede_confirmarse'] is True
    assert escalar(motor, 'SELECT existencias FROM producto WHERE id=:id', id=producto['id']) == D(0)


def test_primer_producto_invalido_no_deja_entrada_vacia(api: TestClient, motor: Engine) -> None:
    antes = escalar(motor, 'SELECT count(*) FROM entrada')
    respuesta = manual(api, motivo='Material recibido', lineas=[{'producto_id': 999999, 'cantidad': '1'}])
    assert respuesta.status_code == 422
    assert escalar(motor, 'SELECT count(*) FROM entrada') == antes


def test_una_entrada_manual_nace_lista_para_escribirle_lineas(api: TestClient) -> None:
    entrada = manual_ok(api, motivo="Donación de material")

    assert entrada["origen"] == "MANUAL"
    assert entrada["estado"] == "PENDIENTE_REVISION"
    assert entrada["motivo"] == "Donación de material"
    assert entrada["factura"] is None, "sin factura no se crea un documento fiscal (RN-10)"
    assert entrada["lineas"] == []
    assert not any(aviso['tipo'] == 'DATOS_INCOMPLETOS' for aviso in entrada['avisos'])


def test_una_entrada_sin_factura_exige_el_motivo(api: TestClient) -> None:
    """RN-10: una entrada manual sin factura identifica su origen con el motivo."""
    entrada = manual_ok(api)

    assert "Escribe el motivo de esta entrada manual, que no tiene factura." in requisitos(entrada)


def test_escribirle_el_numero_a_una_entrada_manual_le_abre_la_factura(api: TestClient) -> None:
    """RF-31: también se puede capturar una factura a mano."""
    entrada = manual_ok(api, motivo="Compra en mostrador")
    proveedor = crear_proveedor(api, "Materiales del Istmo")

    entrada = corregir_ok(
        api,
        entrada["id"],
        proveedor_id=proveedor,
        numero="F-9001",
        fecha="2026-12-01",
    )

    assert entrada["factura"]["numero_original"] == "F-9001"
    assert entrada["factura"]["numero_normalizado"] == "F9001"
    assert entrada["factura"]["estado"] == "BORRADOR"
    assert entrada["proveedor"]["id"] == proveedor


# --- Corrección y asociación (RF-28) ------------------------------------------------


def test_corregir_un_campo_no_borra_los_demas(api: TestClient) -> None:
    """El PATCH es parcial: se aplica solo lo que viene."""
    entrada = manual_ok(api, motivo="Compra en mostrador")
    corregir_ok(api, entrada["id"], numero="F-1", fecha="2026-12-01")

    entrada = corregir_ok(api, entrada["id"], numero="F-2")

    assert entrada["factura"]["numero_original"] == "F-2"
    assert entrada["factura"]["fecha"] == "2026-12-01"


def test_asociar_un_producto_quita_el_requisito_de_esa_linea(api: TestClient) -> None:
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")
    entrada = manual_ok(api, motivo="Compra de contado")
    entrada = agregar_linea_ok(api, entrada["id"], cantidad="10", unidad="sco")
    linea = entrada["lineas"][0]
    assert any("asóciala a un producto" in mensaje for mensaje in requisitos(entrada))

    entrada = corregir_linea_ok(api, entrada["id"], linea["id"], producto_id=producto["id"])

    assert entrada["lineas"][0]["producto"]["codigo_interno"] == "CEM-42"
    assert not any("asóciala a un producto" in mensaje for mensaje in requisitos(entrada))


def test_un_producto_desactivado_no_se_asocia(api: TestClient) -> None:
    """RN-08: un producto desactivado no se usa en entradas nuevas sin reactivarlo."""
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")
    api.patch(f"/api/v1/productos/{producto['id']}", json={"activo": False})
    entrada = manual_ok(api, motivo="Compra de contado")
    entrada = agregar_linea_ok(api, entrada["id"], cantidad="10")

    respuesta = corregir_linea(
        api, entrada["id"], entrada["lineas"][0]["id"], producto_id=producto["id"]
    )

    assert respuesta.status_code == 422
    assert "desactivado" in respuesta.json()["detail"]


def test_el_factor_de_conversion_se_pide_siempre(api: TestClient) -> None:
    """RN-05: no se presupone que una caja equivalga a una unidad."""
    unidad = crear_unidad(api, "Unidad", "und")
    producto = crear_producto(api, unidad, "TOR-1")
    entrada = manual_ok(api, motivo="Compra de contado")
    entrada = agregar_linea_ok(
        api,
        entrada["id"],
        producto_id=producto["id"],
        cantidad="2",
        unidad="caja",
        costo_unitario="24.00",
        tipo_costo="NORMAL",
    )

    assert any("confirma las unidades por medida: cuánto contiene cada caja" in m for m in requisitos(entrada))
    assert confirmar(api, entrada["id"]).status_code == 422


def test_una_linea_con_descuento_mayor_que_el_importe_no_se_confirma(api: TestClient) -> None:
    entrada, _ = entrada_lista(api)
    linea = entrada["lineas"][0]

    entrada = corregir_linea_ok(api, entrada["id"], linea["id"], descuento="1000.00")

    assert any("descuento supera el importe" in m for m in requisitos(entrada))


def test_la_revision_muestra_lo_que_entraria_y_la_variacion_de_costo(
    api: TestClient, motor: Engine
) -> None:
    """RF-32: valores anteriores y nuevos antes de confirmar, con el mismo cálculo que
    usará la confirmación."""
    unidad = crear_unidad(api, "Unidad", "und")
    producto = crear_producto(api, unidad, "TOR-1", existencias_iniciales="100")
    entrada = manual_ok(api, motivo="Compra de contado")
    entrada = agregar_linea_ok(
        api,
        entrada["id"],
        producto_id=producto["id"],
        cantidad="2",
        unidad="caja",
        factor_conversion="12",
        costo_unitario="24.00",
        tipo_costo="NORMAL",
    )

    linea = entrada["lineas"][0]
    assert linea["cantidad_base"] == "24.0000"
    assert linea["costo_neto"] == "2.0000"
    assert linea["existencias_anterior"] == "100.0000"
    assert linea["existencias_resultantes"] == "124.0000"
    # Producto nuevo: no hay costo anterior, así que no hay porcentaje (CP-10, RN-13).
    assert linea["variacion"]["porcentaje"] is None
    assert linea["variacion"]["sentido"] == "SIN_REFERENCIA"
    # Previsualizar no mueve nada: las existencias siguen donde estaban (PRD §7.4).
    assert existencias(motor, producto["id"]) == D("100.0000")


# --- Exclusión de líneas (RF-30, CP-05) ----------------------------------------------


def test_una_linea_excluida_no_mueve_existencias_y_sigue_visible(
    api: TestClient, motor: Engine
) -> None:
    """CP-05: solo las líneas incluidas afectan stock y costos; el documento se conserva."""
    unidad = crear_unidad(api, "Saco", "sco")
    incluida = crear_producto(api, unidad, "CEM-42")
    excluida = crear_producto(api, unidad, "ARE-M3")
    entrada = manual_ok(api, motivo="Compra de contado")
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=incluida["id"], **LINEA_BASICA)
    entrada = agregar_linea_ok(
        api,
        entrada["id"],
        producto_id=excluida["id"],
        cantidad="5",
        unidad="m3",
        factor_conversion="1",
        costo_unitario="30.00",
        tipo_costo="NORMAL",
    )
    segunda = entrada["lineas"][1]
    entrada = corregir_linea_ok(api, entrada["id"], segunda["id"], incluido=False)

    confirmar_ok(api, entrada["id"])

    assert existencias(motor, incluida["id"]) == D("40.0000")
    assert existencias(motor, excluida["id"]) == D("0.0000")
    assert movimientos_de(motor, excluida["id"]) == []
    # La línea sigue en el documento, marcada como excluida (RF-37).
    detalle = api.get(f"{URL}/{entrada['id']}").json()
    assert [linea["incluido"] for linea in detalle["lineas"]] == [True, False]
    assert escalar(
        motor, "SELECT count(*) FROM historial_costo WHERE producto_id = :id", id=excluida["id"]
    ) == 0


def test_una_entrada_sin_lineas_incluidas_no_se_confirma(api: TestClient) -> None:
    entrada, _ = entrada_lista(api)
    corregir_linea_ok(api, entrada["id"], entrada["lineas"][0]["id"], incluido=False)

    respuesta = confirmar(api, entrada["id"])

    assert respuesta.status_code == 422
    assert "al menos una línea" in respuesta.json()["detail"]


def test_una_linea_leida_de_la_factura_no_se_borra_se_excluye(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """RF-30: las líneas excluidas permanecen visibles en la factura."""
    entrada = cargar_ok(api)
    entrada = procesar_ok(api, entrada["id"])
    linea = entrada["lineas"][0]

    respuesta = api.delete(f"{URL}/{entrada['id']}/lineas/{linea['id']}")

    assert respuesta.status_code == 409
    assert "exclúyela" in respuesta.json()["detail"]


def test_una_linea_escrita_a_mano_si_se_borra(api: TestClient) -> None:
    entrada, _ = entrada_lista(api)
    linea = entrada["lineas"][0]

    respuesta = api.delete(f"{URL}/{entrada['id']}/lineas/{linea['id']}")

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["lineas"] == []


# --- Productos y proveedores nuevos (RF-29, CP-04) ----------------------------------


def test_un_producto_nuevo_se_crea_al_confirmar_no_al_escribirlo(
    api: TestClient, motor: Engine
) -> None:
    """CP-04 y RF-29: la creación vinculada a la entrada se materializa al confirmar."""
    unidad = crear_unidad(api, "Saco", "sco")
    categoria = crear_categoria(api, "Cementos")
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    entrada = manual_ok(api, proveedor_id=proveedor, motivo="Compra de contado")
    entrada = agregar_linea_ok(
        api,
        entrada["id"],
        codigo="CEM-42",
        descripcion="Cemento gris 42.5 kg",
        cantidad="40",
        unidad="sco",
        factor_conversion="1",
        costo_unitario="9.00",
        tipo_costo="NORMAL",
        producto_nuevo={
            "nombre": "Cemento gris 42.5 kg",
            "unidad_base_id": unidad,
            "categoria_id": categoria,
            "punto_reorden": "20",
            "codigo_proveedor": "CEM-42",
        },
    )

    # Mientras es una propuesta, el catálogo no la tiene.
    assert escalar(motor, "SELECT count(*) FROM producto") == 0
    assert entrada["lineas"][0]["producto_nuevo"]["codigo_interno"] is None
    assert entrada["puede_confirmarse"] is True

    resultado = confirmar_ok(api, entrada["id"])

    assert resultado["productos_creados"] == 1
    assert resultado["lineas"][0]["producto_creado"] is True
    producto_id = resultado["lineas"][0]["producto_id"]
    producto = api.get(f"/api/v1/productos/{producto_id}").json()
    assert producto["codigo_interno"] == "CEM-001"  # lo asigna el sistema, no es el del proveedor
    assert producto["existencias"] == "40.0000"
    assert producto["punto_reorden"] == "20.0000"
    assert producto["costo_habitual"] == "9.0000"
    # El código del proveedor queda registrado: la próxima factura ya lo reconoce (RF-11).
    assert [c["codigo"] for c in producto["codigos_proveedor"]] == ["CEM-42"]
    reconciliar(motor, producto_id)


def test_el_codigo_previsto_es_el_que_asigna_la_confirmacion(
    api: TestClient, motor: Engine
) -> None:
    unidad = crear_unidad(api, "Saco", "sco")
    categoria = crear_categoria(api, "Cementos")
    crear_producto(api, unidad, "CEM-004")
    entrada = manual_ok(api, motivo="Compra de contado")
    for nombre in ("Cemento blanco", "Cemento refractario"):
        entrada = agregar_linea_ok(
            api,
            entrada["id"],
            **{**LINEA_BASICA, "descripcion": nombre},
            producto_nuevo={"nombre": nombre, "unidad_base_id": unidad, "categoria_id": categoria},
        )

    assert [linea["codigo_previsto"] for linea in entrada["lineas"]] == ["CEM-005", "CEM-006"]
    # Mientras se escribe la propuesta se puede preguntar con otra categoría.
    ruta = f"{URL}/{entrada['id']}/lineas/{entrada['lineas'][1]['id']}/codigo-previsto"
    assert api.get(ruta).json() == {"codigo": "GEN-001"}
    assert api.get(ruta, params={"categoria_id": categoria}).json() == {"codigo": "CEM-006"}
    assert escalar(motor, "SELECT count(*) FROM producto") == 1

    resultado = confirmar_ok(api, entrada["id"])

    asignados = [
        api.get(f"/api/v1/productos/{linea['producto_id']}").json()["codigo_interno"]
        for linea in resultado["lineas"]
    ]
    assert asignados == ["CEM-005", "CEM-006"]


def test_un_producto_nuevo_con_un_codigo_ya_usado_se_rechaza_al_escribirlo(
    api: TestClient
) -> None:
    unidad = crear_unidad(api, "Saco", "sco")
    crear_producto(api, unidad, "CEM-42", nombre="Cemento gris")
    entrada = manual_ok(api, motivo="Compra de contado")
    entrada = agregar_linea_ok(api, entrada["id"], cantidad="1")

    respuesta = corregir_linea(
        api,
        entrada["id"],
        entrada["lineas"][0]["id"],
        producto_nuevo={
            "codigo_interno": "cem-42",
            "nombre": "Otro cemento",
            "unidad_base_id": unidad,
        },
    )

    assert respuesta.status_code == 422
    assert "CEM-42" in respuesta.json()["detail"]
    assert "Cemento gris" in respuesta.json()["detail"]


def test_una_entrada_manual_con_numero_se_registra_sin_exigir_la_fecha(
    api: TestClient, motor: Engine
) -> None:
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    entrada = manual_ok(api, proveedor_id=proveedor, numero="F-77")
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto["id"], **LINEA_BASICA)

    assert entrada["factura"]["numero_original"] == "F-77"
    assert entrada["totales_manual"]["total"] == "385.20"
    assert requisitos(entrada) == []
    assert entrada["avisos"] == []

    confirmar_ok(api, entrada["id"])

    assert escalar(motor, "SELECT count(*) FROM factura WHERE estado = 'CONFIRMADA'") == 1


def test_sin_numero_la_entrada_manual_no_crea_factura(api: TestClient, motor: Engine) -> None:
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")
    entrada = manual_ok(api, motivo="Compra de contado", numero="F-1", fecha="2026-12-01")
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto["id"], **LINEA_BASICA)
    assert entrada["factura"]["fecha"] == "2026-12-01"

    entrada = corregir_ok(api, entrada["id"], numero=None)

    assert entrada["factura"] is None
    assert entrada["totales_manual"]["total"] == "385.20"
    assert corregir(api, entrada["id"], fecha="2026-12-01").status_code == 422
    confirmar_ok(api, entrada["id"])
    assert escalar(motor, "SELECT count(*) FROM factura") == 0


def test_un_proveedor_nuevo_se_crea_al_confirmar(api: TestClient, motor: Engine) -> None:
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")
    entrada = manual_ok(
        api,
        motivo="Primera compra",
        proveedor_nuevo={"nombre_comercial": "Ferretería del Istmo", "ruc": "8-NT-9-2026"},
    )
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto["id"], **LINEA_BASICA)
    corregir_ok(api, entrada["id"], numero="F-500", fecha="2026-12-02")

    assert escalar(motor, "SELECT count(*) FROM proveedor") == 0

    resultado = confirmar_ok(api, entrada["id"])

    assert resultado["proveedor_creado_id"] is not None
    proveedor = api.get(f"/api/v1/proveedores/{resultado['proveedor_creado_id']}").json()
    assert proveedor["nombre_comercial"] == "Ferretería del Istmo"
    assert proveedor["ruc"] == "8-NT-9-2026"
    detalle = api.get(f"{URL}/{entrada['id']}").json()
    assert detalle["factura"]["proveedor"]["id"] == proveedor["id"]


def test_elegir_un_proveedor_del_catalogo_descarta_la_propuesta(api: TestClient) -> None:
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    entrada = manual_ok(api, proveedor_nuevo={"nombre_comercial": "Otro proveedor"})

    entrada = corregir_ok(api, entrada["id"], proveedor_id=proveedor)

    assert entrada["proveedor_nuevo"] is None
    assert entrada["proveedor"]["id"] == proveedor


# --- Confirmación (RF-33, CP-11, CP-14) ---------------------------------------------


def test_dos_cajas_de_doce_suman_veinticuatro_unidades(api: TestClient, motor: Engine) -> None:
    """CP-11: tras validar la conversión, el stock aumenta 24 unidades."""
    unidad = crear_unidad(api, "Unidad", "und")
    producto = crear_producto(api, unidad, "TOR-1")
    entrada = manual_ok(api, motivo="Compra de contado")
    entrada = agregar_linea_ok(
        api,
        entrada["id"],
        producto_id=producto["id"],
        cantidad="2",
        unidad="caja",
        factor_conversion="12",
        costo_unitario="24.00",
        tipo_costo="NORMAL",
    )

    resultado = confirmar_ok(api, entrada["id"])

    assert resultado["lineas"][0]["cantidad_base"] == "24.0000"
    assert existencias(motor, producto["id"]) == D("24.0000")
    # El costo habitual es el de la unidad base, no el de la caja (RN-11, RN-12).
    assert escalar(
        motor, "SELECT costo_habitual FROM producto WHERE id = :id", id=producto["id"]
    ) == D("2.0000")
    reconciliar(motor, producto["id"])


def test_una_entrada_confirmada_resuelve_la_alerta_de_reorden(api: TestClient) -> None:
    """CP-14: stock 0 con umbral 20 y una entrada de 50 → DISPONIBLE."""
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42", punto_reorden="20")
    assert api.get(f"/api/v1/productos/{producto['id']}").json()["estado_existencias"] == "AGOTADO"

    entrada = manual_ok(api, motivo="Reposición")
    entrada = agregar_linea_ok(
        api,
        entrada["id"],
        producto_id=producto["id"],
        cantidad="50",
        unidad="sco",
        factor_conversion="1",
        costo_unitario="9.00",
        tipo_costo="NORMAL",
    )
    confirmar_ok(api, entrada["id"])

    detalle = api.get(f"/api/v1/productos/{producto['id']}").json()
    assert detalle["existencias"] == "50.0000"
    assert detalle["estado_existencias"] == "DISPONIBLE"


def test_el_costo_habitual_sube_con_una_compra_normal(api: TestClient, motor: Engine) -> None:
    """CP-08 de extremo a extremo: habitual 10, nuevo costo normal 12 → habitual 12."""
    entrada, producto_id = entrada_lista(api)
    corregir_linea_ok(api, entrada["id"], entrada["lineas"][0]["id"], costo_unitario="10.00")
    confirmar_ok(api, entrada["id"])
    assert escalar(motor, "SELECT costo_habitual FROM producto WHERE id = :id", id=producto_id) == D(
        "10.0000"
    )

    segunda = manual_ok(api, motivo="Segunda compra")
    segunda = agregar_linea_ok(
        api,
        segunda["id"],
        producto_id=producto_id,
        cantidad="10",
        unidad="sco",
        factor_conversion="1",
        costo_unitario="12.00",
        tipo_costo="NORMAL",
    )
    resultado = confirmar_ok(api, segunda["id"])

    variacion = resultado["lineas"][0]["variacion"]
    assert variacion["costo_anterior"] == "10.0000"
    assert variacion["diferencia"] == "2.0000"
    assert variacion["porcentaje"] == "20.00"
    assert escalar(motor, "SELECT costo_habitual FROM producto WHERE id = :id", id=producto_id) == D(
        "12.0000"
    )


def test_una_compra_promocional_no_sustituye_el_costo_habitual(
    api: TestClient, motor: Engine
) -> None:
    """CP-09: habitual 12, costo promocional 8 → historial 8 promocional, habitual 12."""
    entrada, producto_id = entrada_lista(api)
    corregir_linea_ok(api, entrada["id"], entrada["lineas"][0]["id"], costo_unitario="12.00")
    confirmar_ok(api, entrada["id"])

    promocion = manual_ok(api, motivo="Promoción de temporada")
    promocion = agregar_linea_ok(
        api,
        promocion["id"],
        producto_id=producto_id,
        cantidad="10",
        unidad="sco",
        factor_conversion="1",
        costo_unitario="8.00",
        tipo_costo="PROMOCIONAL",
    )
    confirmar_ok(api, promocion["id"])

    assert escalar(motor, "SELECT costo_habitual FROM producto WHERE id = :id", id=producto_id) == D(
        "12.0000"
    )
    historial = filas(
        motor,
        "SELECT costo_nuevo, tipo FROM historial_costo WHERE producto_id = :id ORDER BY id",
        id=producto_id,
    )
    assert [(h["costo_nuevo"], h["tipo"]) for h in historial] == [
        (D("12.0000"), "NORMAL"),
        (D("8.0000"), "PROMOCIONAL"),
    ]


def test_confirmar_dos_veces_deja_una_sola_entrada_efectiva(
    api: TestClient, motor: Engine
) -> None:
    """CP-06 y RN-07: reintentar una petición confirmada no vuelve a sumar existencias."""
    entrada, producto_id = entrada_lista(api)

    primera = confirmar_ok(api, entrada["id"])
    segunda = confirmar_ok(api, entrada["id"])

    assert primera["ya_estaba_confirmada"] is False
    assert segunda["ya_estaba_confirmada"] is True
    assert segunda["lineas"] == []
    assert existencias(motor, producto_id) == D("40.0000")
    assert len(movimientos_de(motor, producto_id)) == 1
    assert escalar(
        motor, "SELECT count(*) FROM historial_costo WHERE producto_id = :id", id=producto_id
    ) == 1


def test_un_fallo_a_mitad_de_la_confirmacion_no_deja_cambios_parciales(
    api: TestClient, motor: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    """CP-07: rollback sin cambios parciales en stock, factura ni costos.

    Se fuerza el fallo en el registro del costo de la **segunda** línea, cuando la
    primera ya movió existencias: si la transacción no fuera única, quedaría medio
    registrada."""
    unidad = crear_unidad(api, "Saco", "sco")
    primero = crear_producto(api, unidad, "CEM-42")
    segundo = crear_producto(api, unidad, "ARE-M3")
    entrada = manual_ok(api, motivo="Compra de contado")
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=primero["id"], **LINEA_BASICA)
    entrada = agregar_linea_ok(
        api,
        entrada["id"],
        producto_id=segundo["id"],
        cantidad="5",
        unidad="m3",
        factor_conversion="1",
        costo_unitario="30.00",
        tipo_costo="NORMAL",
    )

    original = confirmacion.costos.registrar
    llamadas = {"n": 0}

    def registrar_con_fallo(*args: Any, **kwargs: Any):
        llamadas["n"] += 1
        if llamadas["n"] == 2:
            raise RuntimeError("fallo simulado al registrar el costo")
        return original(*args, **kwargs)

    monkeypatch.setattr(confirmacion.costos, "registrar", registrar_con_fallo)

    with pytest.raises(RuntimeError):
        confirmar(api, entrada["id"])

    assert existencias(motor, primero["id"]) == D("0.0000")
    assert existencias(motor, segundo["id"]) == D("0.0000")
    assert movimientos_de(motor, primero["id"]) == []
    assert escalar(motor, "SELECT count(*) FROM historial_costo") == 0
    assert escalar(
        motor, "SELECT estado FROM entrada WHERE id = :id", id=entrada["id"]
    ) == "PENDIENTE_REVISION"


def test_la_confirmacion_queda_en_la_auditoria(api: TestClient, motor: Engine) -> None:
    """RF-49, RF-50: la confirmación registra el evento de la entrada y lo que le hizo a
    cada producto."""
    entrada, producto_id = entrada_lista(api)

    confirmar_ok(api, entrada["id"])

    assert "ENTRADA_CONFIRMADA" in acciones(motor, "entrada", entrada["id"])
    del_producto = acciones(motor, "producto", producto_id)
    assert "ENTRADA_REGISTRADA" in del_producto
    assert "COSTO_REGISTRADO" in del_producto


def test_una_entrada_confirmada_ya_no_se_corrige(api: TestClient) -> None:
    """RN-09: los documentos confirmados no se editan de forma destructiva."""
    entrada, _ = entrada_lista(api)
    confirmar_ok(api, entrada["id"])

    assert corregir(api, entrada["id"], numero="F-999").status_code == 409
    assert corregir_linea(
        api, entrada["id"], entrada["lineas"][0]["id"], cantidad="1"
    ).status_code == 409
    assert agregar_linea(api, entrada["id"], cantidad="1").status_code == 409


# --- Duplicados (RN-06, RF-25) ------------------------------------------------------


def test_no_se_registra_dos_veces_la_misma_factura(api: TestClient, motor: Engine) -> None:
    """RN-06: la combinación proveedor + número normalizado no se repite."""
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")

    def borrador(numero: str) -> dict[str, Any]:
        entrada = manual_ok(api, proveedor_id=proveedor, motivo="Compra con factura")
        entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto["id"], **LINEA_BASICA)
        return corregir_ok(api, entrada["id"], numero=numero, fecha="2026-12-02")

    primera = borrador("A-00123")
    confirmar_ok(api, primera["id"])

    # El mismo número escrito de otra forma es el mismo documento (RN-06).
    segunda = borrador("a 00123")
    detalle = api.get(f"{URL}/{segunda['id']}").json()
    assert any("ya está registrada" in m for m in requisitos(detalle))

    respuesta = confirmar(api, segunda["id"])

    # 409: no falta ningún dato, choca con lo ya registrado (AGENTS §6).
    assert respuesta.status_code == 409
    assert "ya está registrada" in respuesta.json()["detail"]
    assert escalar(motor, "SELECT count(*) FROM factura WHERE estado = 'CONFIRMADA'") == 1
    assert existencias(motor, producto["id"]) == D("40.0000")


def test_el_mismo_numero_de_otro_proveedor_si_se_registra(api: TestClient, motor: Engine) -> None:
    """La clave de RN-06 es proveedor + número, no el número solo."""
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")

    for nombre in ("Materiales del Istmo", "Ferretería Central"):
        proveedor = crear_proveedor(api, nombre)
        entrada = manual_ok(api, proveedor_id=proveedor, motivo="Compra con factura")
        entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto["id"], **LINEA_BASICA)
        entrada = corregir_ok(api, entrada["id"], numero="A-00123", fecha="2026-12-02")
        assert confirmar(api, entrada["id"]).status_code == 200

    assert escalar(motor, "SELECT count(*) FROM factura WHERE estado = 'CONFIRMADA'") == 2
    assert existencias(motor, producto["id"]) == D("80.0000")


# --- Cancelación (RF-34, CP-21) -----------------------------------------------------


def test_cancelar_un_borrador_no_toca_inventario_ni_costos(
    api: TestClient, motor: Engine
) -> None:
    """CP-21: cancelar una entrada pendiente no afecta inventario ni costos."""
    entrada, producto_id = entrada_lista(api)
    corregir_ok(api, entrada["id"], numero="A-00123", fecha="2026-12-02")

    respuesta = cancelar(api, entrada["id"], motivo="La mercancía no llegó")

    assert respuesta.status_code == 200, respuesta.text
    cancelada = respuesta.json()
    assert cancelada["estado"] == "CANCELADA"
    assert cancelada["factura"]["estado"] == "CANCELADA"
    assert cancelada["motivo"] == "La mercancía no llegó"
    assert existencias(motor, producto_id) == D("0.0000")
    assert movimientos_de(motor, producto_id) == []
    assert escalar(motor, "SELECT count(*) FROM historial_costo") == 0
    assert "ENTRADA_CANCELADA" in acciones(motor, "entrada", entrada["id"])


def test_cancelar_libera_el_numero_de_la_factura(api: TestClient) -> None:
    """Una factura cancelada deja de contar como registrada (RN-06)."""
    proveedor = crear_proveedor(api, "Materiales del Istmo")
    unidad = crear_unidad(api, "Saco", "sco")
    producto = crear_producto(api, unidad, "CEM-42")

    def borrador() -> dict[str, Any]:
        entrada = manual_ok(api, proveedor_id=proveedor, motivo="Compra con factura")
        entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto["id"], **LINEA_BASICA)
        return corregir_ok(api, entrada["id"], numero="A-00123", fecha="2026-12-02")

    primera = borrador()
    cancelar(api, primera["id"])

    segunda = borrador()
    assert confirmar(api, segunda["id"]).status_code == 200


def test_una_entrada_confirmada_no_se_cancela(api: TestClient) -> None:
    entrada, _ = entrada_lista(api)
    confirmar_ok(api, entrada["id"])

    respuesta = cancelar(api, entrada["id"])

    assert respuesta.status_code == 409
    assert "revertirla" in respuesta.json()["detail"]


def test_cancelar_dos_veces_no_es_un_error(api: TestClient) -> None:
    entrada, _ = entrada_lista(api)
    cancelar(api, entrada["id"])

    respuesta = cancelar(api, entrada["id"])

    assert respuesta.status_code == 200
    assert respuesta.json()["estado"] == "CANCELADA"


# --- Desde una factura leída con IA (RF-27, RF-28) ----------------------------------


def test_una_factura_leida_se_corrige_y_se_confirma(
    api: TestClient, motor: Engine, extractor: ExtractorDoble
) -> None:
    """El camino completo de la issue: cargar, leer, corregir, asociar y confirmar.

    La segunda línea llega sin cantidad legible (así está programada la lectura): se
    escribe a mano, que es exactamente lo que RF-28 pide."""
    proveedor = crear_proveedor(api, "Materiales del Istmo, S.A.", ruc="8-NT-2-2024")
    unidad = crear_unidad(api, "Saco", "sco")
    cemento = crear_producto(api, unidad, "CEM-42", nombre="Cemento gris 42.5 kg")
    arena = crear_producto(api, unidad, "ARE-M3", nombre="Arena de río")

    entrada = procesar_ok(api, cargar_ok(api)["id"])
    assert entrada["estado"] == "PENDIENTE_REVISION"
    assert entrada["puede_confirmarse"] is False

    entrada = corregir_ok(api, entrada["id"], proveedor_id=proveedor)
    primera, segunda = entrada["lineas"]
    entrada = corregir_linea_ok(
        api,
        entrada["id"],
        primera["id"],
        producto_id=cemento["id"],
        factor_conversion="1",
        tipo_costo="NORMAL",
    )
    entrada = corregir_linea_ok(
        api,
        entrada["id"],
        segunda["id"],
        producto_id=arena["id"],
        cantidad="4",
        factor_conversion="1",
        tipo_costo="NORMAL",
    )

    assert entrada["requisitos"] == []
    resultado = confirmar_ok(api, entrada["id"])

    assert resultado["entrada"]["estado"] == "CONFIRMADA"
    assert resultado["entrada"]["factura"]["estado"] == "CONFIRMADA"
    assert resultado["entrada"]["fecha_confirmacion"] is not None
    assert existencias(motor, cemento["id"]) == D("40.0000")
    assert existencias(motor, arena["id"]) == D("4.0000")
    reconciliar(motor, cemento["id"])
    reconciliar(motor, arena["id"])
    # El código de la factura queda asociado al producto para ese proveedor (RF-11).
    assert escalar(
        motor,
        "SELECT codigo_proveedor FROM producto_proveedor WHERE producto_id = :id",
        id=cemento["id"],
    ) == "CEM-42"


def test_no_se_puede_confirmar_una_entrada_que_no_existe(api: TestClient) -> None:
    assert confirmar(api, 9999).status_code == 404
    assert cancelar(api, 9999).status_code == 404
    assert corregir(api, 9999, numero="F-1").status_code == 404


def test_una_linea_de_otra_entrada_no_se_corrige_desde_aqui(api: TestClient) -> None:
    primera, _ = entrada_lista(api)
    otra = manual_ok(api, motivo="Otra entrada")

    respuesta = corregir_linea(api, otra["id"], primera["lineas"][0]["id"], cantidad="1")

    assert respuesta.status_code == 404
