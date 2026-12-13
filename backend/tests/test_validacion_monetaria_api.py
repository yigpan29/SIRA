from decimal import Decimal as D
import pytest
from sqlalchemy import text

from tests.test_entradas_api import (api, extractor, lectura, cargar_ok, procesar_ok, crear_producto, crear_unidad, crear_proveedor, escalar)

URL = "/api/v1/entradas"


def datos(importe="90", porcentaje="10"):
    return {"proveedor": {"nombre": "Proveedor Ficticio", "ruc": "1234"},
        "factura": {"numero": "M-1", "fecha": "2026-12-01", "subtotal": "90", "impuesto": "6.30", "total": "96.30"},
        "lineas": [{"orden_documento": 1, "codigo": "TOR-1", "descripcion": "Tornillo", "cantidad": "10", "unidad": "und", "costo_unitario": "10", "importe": importe,
            "monetario": {"precio_bruto_unitario": "10", "descuento_porcentaje": porcentaje, "evidencia_descuento": "DESC 10%", "texto_original": "10 Tornillo 10.00 DESC 10% 90.00", "pagina": 1, "ubicacion": "columna DESC"}}]}


def preparar(api):
    unidad = crear_unidad(api, "Unidad", "und")
    producto = crear_producto(api, unidad, "TOR-1")
    crear_proveedor(api, ruc="1234")
    return producto


def test_calculo_backend_y_original_sin_modificar(api, extractor, motor):
    producto = preparar(api)
    extractor.programar(lectura(datos()))
    entrada = cargar_ok(api)
    leida = procesar_ok(api, entrada["id"])
    linea = leida["lineas"][0]
    assert linea["descuento"] == "10.00"
    assert linea["importe"] == "90.00"
    assert not linea["inconsistencias_monetarias"]
    assert leida["puede_confirmarse"] is True
    original = escalar(motor, "SELECT extraccion FROM entrada WHERE id = :id", id=entrada["id"])
    assert original["original"]["lineas"][0]["descuento"] is None
    assert original["original"]["lineas"][0]["monetario"]["descuento_porcentaje"] == "10"
    assert len(extractor.llamadas) == 1
    confirmada = api.post(f"{URL}/{entrada['id']}/confirmar")
    assert confirmada.status_code == 200, confirmada.text
    assert escalar(motor, "SELECT costo_habitual FROM producto WHERE id=:id", id=producto["id"]) is None


def test_segunda_lectura_solo_filas_afectadas_y_preserva_primera(api, extractor, motor):
    preparar(api)
    primera = datos(importe="90", porcentaje="50")
    primera["lineas"].append({"orden_documento": 2, "codigo": "OTRO", "descripcion": "Otra línea", "cantidad": "1", "unidad": "und", "costo_unitario": "5", "importe": "5"})
    primera["factura"].update(subtotal="95", impuesto="6.65", total="101.65")
    extractor.programar(lectura(primera), lectura(datos()))
    entrada = cargar_ok(api)
    leida = procesar_ok(api, entrada["id"])
    assert len(extractor.llamadas) == 2
    assert extractor.llamadas[1].lineas_objetivo == (1,)
    assert leida["lineas"][0]["descuento"] == "10.00"
    assert leida["lineas"][1]["codigo"] == "OTRO"
    assert leida["lineas"][1]["importe"] == "5.00"
    rastro = escalar(motor, "SELECT extraccion FROM entrada WHERE id=:id", id=entrada["id"])
    assert rastro["original"]["lineas"][0]["monetario"]["descuento_porcentaje"] == "50"
    assert rastro["segunda_lectura"]["datos"]["lineas"][0]["monetario"]["descuento_porcentaje"] == "10"


def test_inconsistencia_bloquea_y_revision_es_explicita_e_invalidable(api, extractor, motor):
    preparar(api)
    extractor.programar(lectura(datos(porcentaje="50")), lectura(datos(porcentaje="50")))
    entrada = cargar_ok(api)
    leida = procesar_ok(api, entrada["id"])
    assert leida["lineas"][0]["inconsistencias_monetarias"]
    assert leida["puede_confirmarse"] is False
    respuesta = api.post(f"{URL}/{entrada['id']}/confirmar")
    assert respuesta.status_code == 422
    linea_id = leida["lineas"][0]["id"]
    corregida = api.patch(f"{URL}/{entrada['id']}/lineas/{linea_id}", json={"descuento": "10", "revision_monetaria": "Porcentaje mal leído; verificado 10 % en el original."})
    assert corregida.status_code == 200, corregida.text
    assert corregida.json()["lineas"][0]["inconsistencias_monetarias"] == []
    assert corregida.json()["puede_confirmarse"] is True
    alterada = api.patch(f"{URL}/{entrada['id']}/lineas/{linea_id}", json={"costo_unitario": "11"})
    assert alterada.json()["puede_confirmarse"] is False
    assert alterada.json()["lineas"][0]["inconsistencias_monetarias"]
    assert escalar(motor, "SELECT existencias FROM producto LIMIT 1") == D(0)


@pytest.mark.parametrize("corregir_a_normal", [False, True])
def test_descuento_neto_incluido_no_se_resta_de_nuevo_en_postgresql(api, extractor, motor, corregir_a_normal):
    producto = preparar(api)
    with motor.begin() as conexion:
        conexion.execute(text("UPDATE producto SET costo_habitual = 12 WHERE id = :id"), {"id": producto["id"]})
    lectura_neta = datos()
    lectura_neta["lineas"][0].update(costo_unitario="9", descuento="10", monetario={"precio_neto_unitario": "9", "descuento_incluido": True, "evidencia_descuento": "Precio neto 9.00; descuento incluido 10.00", "texto_original": "10 Tornillo 9.00 Neto 90.00"})
    extractor.programar(lectura(lectura_neta))
    entrada = cargar_ok(api)
    leida = procesar_ok(api, entrada["id"])
    assert leida["lineas"][0]["importe"] == "90.00"
    assert leida["lineas"][0]["descuento"] is None
    assert leida["factura"]["total"] == "96.30"
    assert leida["puede_confirmarse"] is True
    linea = leida["lineas"][0]
    assert linea["tipo_costo_efectivo"] == "PROMOCIONAL"
    assert linea["variacion"]["sentido"] == "PROMOCIONAL"
    assert linea["variacion"]["diferencia"] is None
    if corregir_a_normal:
        corregida = api.patch(f"{URL}/{entrada['id']}/lineas/{linea['id']}", json={"tipo_costo": "NORMAL"})
        assert corregida.status_code == 200, corregida.text
        assert corregida.json()["lineas"][0]["tipo_costo_efectivo"] == "NORMAL"
    confirmada = api.post(f"{URL}/{entrada['id']}/confirmar")
    assert confirmada.status_code == 200, confirmada.text
    tipo = "NORMAL" if corregir_a_normal else "PROMOCIONAL"
    assert confirmada.json()["lineas"][0]["tipo_costo"] == tipo
    assert escalar(motor, "SELECT costo_nuevo FROM historial_costo WHERE producto_id=:id", id=producto["id"]) == D("9")
    assert escalar(motor, "SELECT tipo FROM historial_costo WHERE producto_id=:id", id=producto["id"]) == tipo
    assert escalar(motor, "SELECT costo_habitual FROM producto WHERE id=:id", id=producto["id"]) == D("9" if corregir_a_normal else "12")


def test_impuesto_desconocido_no_se_convierte_en_cero_ni_en_siete_por_ciento(api, extractor):
    preparar(api)
    sin_impuesto = datos()
    sin_impuesto["factura"]["impuesto"] = None
    extractor.programar(lectura(sin_impuesto))
    entrada = cargar_ok(api)
    leida = procesar_ok(api, entrada["id"])
    assert leida["factura"]["impuesto"] is None
    assert leida["factura"]["total"] is None
    assert leida["inconsistencias_monetarias"]
    assert leida["puede_confirmarse"] is False
