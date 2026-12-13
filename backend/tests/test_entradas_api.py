"""API de entradas leídas con IA, contra PostgreSQL real (RF-19 a RF-26; CP-02, CP-03).

Ninguna prueba llama a OpenAI ni al servidor MCP: el puerto `ExtractorFacturas` se
sustituye por un doble que devuelve lo que cada caso necesita (AGENTS §10).

Lo que se comprueba, además del camino feliz: que un archivo inválido no se procesa, que
un fallo del servicio de IA es recuperable, que no se repiten llamadas innecesarias, que
las coincidencias se recalculan contra el catálogo y, sobre todo, que **nada de esto
mueve existencias ni costos**."""

from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.api.v1.entradas import obtener_extractor
from app.main import app
from app.schemas.extraccion import ExtraccionFactura
from app.services.extraccion import Documento, FalloExtraccion, ResultadoExtraccion
from tests.utilidades_api import (  # noqa: F401  (fixtures reutilizados)
    api,
    crear_producto,
    crear_proveedor,
    crear_unidad,
    escalar,
    filas,
    reconciliar,
    salida,
)

URL = "/api/v1/entradas"
FACTURAS = Path(__file__).resolve().parents[2] / "tests" / "facturas"

LECTURA_COMPLETA: dict[str, Any] = {
    "proveedor": {"nombre": "Materiales del Istmo, S.A.", "ruc": "8-NT-2-2024"},
    "factura": {
        "numero": "A-00123",
        "fecha": "2026-11-28",
        "moneda": "USD",
        "subtotal": "480.00",
        "impuesto": "33.60",
        "descuento": None,
        "total": "513.60",
    },
    "lineas": [
        {
            "codigo": "CEM-42",
            "descripcion": "Cemento gris 42.5 kg",
            "cantidad": "40",
            "unidad": "saco",
            "costo_unitario": "9.00",
            "importe": "360.00",
            "promocion_sugerida": None,
            "observaciones": [],
        },
        {
            "codigo": "ARE-M3",
            "descripcion": "Arena de río",
            "cantidad": None,
            "unidad": "m3",
            "costo_unitario": "30.00",
            "importe": "120.00",
            "promocion_sugerida": None,
            "observaciones": ["La cantidad está borrosa."],
        },
    ],
    "advertencias": [],
}


# --- Doble del puerto de extracción --------------------------------------------------


class ExtractorDoble:
    """Doble de prueba del puerto: registra lo que se le pide y devuelve lo programado."""

    def __init__(self) -> None:
        self.respuestas: list[ResultadoExtraccion] = []
        self.llamadas: list[Documento] = []

    def programar(self, *resultados: ResultadoExtraccion) -> None:
        self.respuestas.extend(resultados)

    def extraer(self, documento: Documento) -> ResultadoExtraccion:
        self.llamadas.append(documento)
        if self.respuestas:
            return self.respuestas.pop(0)
        return lectura(LECTURA_COMPLETA)


def lectura(datos: dict[str, Any], modelo: str = "modelo-de-prueba") -> ResultadoExtraccion:
    return ResultadoExtraccion(
        extraccion=ExtraccionFactura.model_validate(datos), modelo=modelo, duracion_ms=1200
    )


def fallo(motivo: FalloExtraccion, mensaje: str = "El servicio no respondió.") -> ResultadoExtraccion:
    return ResultadoExtraccion(fallo=motivo, mensaje=mensaje)


@pytest.fixture
def extractor() -> Iterator[ExtractorDoble]:
    doble = ExtractorDoble()
    app.dependency_overrides[obtener_extractor] = lambda: doble
    yield doble
    app.dependency_overrides.pop(obtener_extractor, None)


# --- Ayudantes -----------------------------------------------------------------------


def archivo(nombre: str = "factura-ficticia.pdf") -> tuple[str, bytes, str]:
    tipos = {".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg"}
    ruta = FACTURAS / nombre
    return nombre, ruta.read_bytes(), tipos[ruta.suffix]


def cargar(
    api: TestClient,
    nombre: str = "factura-ficticia.pdf",
    contenido: bytes | None = None,
    **parametros: Any,
):
    nombre_archivo, datos, tipo = archivo(nombre)
    return api.post(
        URL,
        files={"archivo": (nombre_archivo, contenido if contenido is not None else datos, tipo)},
        params=parametros,
    )


def cargar_ok(api: TestClient, nombre: str = "factura-ficticia.pdf") -> dict[str, Any]:
    # Varias pruebas cargan dos veces la misma factura ficticia: se pide expresamente.
    respuesta = cargar(api, nombre, permitir_repetido=True)
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()


def procesar(api: TestClient, entrada_id: int, **parametros: Any):
    return api.post(f"{URL}/{entrada_id}/procesar", params=parametros)


def procesar_ok(api: TestClient, entrada_id: int, **parametros: Any) -> dict[str, Any]:
    respuesta = procesar(api, entrada_id, **parametros)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def avisos_de(entrada: dict[str, Any], tipo: str) -> list[dict[str, Any]]:
    return [aviso for aviso in entrada["avisos"] if aviso["tipo"] == tipo]


# --- Carga del documento (RF-19) -----------------------------------------------------


def test_factura_de_respaldo_manual_no_admite_lectura_ia(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    creada = api.post(f"{URL}/manual", json={"motivo": "Compra manual"})
    assert creada.status_code == 201, creada.text
    entrada_id = creada.json()["id"]
    nombre, datos, tipo = archivo()
    adjunta = api.post(
        f"{URL}/{entrada_id}/archivo", files={"archivo": (nombre, datos, tipo)}
    )
    assert adjunta.status_code == 200, adjunta.text
    assert adjunta.json()["origen"] == "MANUAL"
    assert adjunta.json()["archivo"]["nombre_original"] == nombre
    assert avisos_de(adjunta.json(), "DATOS_INCOMPLETOS") == []
    descarga = api.get(f"{URL}/{entrada_id}/archivo")
    assert descarga.status_code == 200
    assert descarga.content == datos
    for forzar in (False, True):
        respuesta = procesar(api, entrada_id, forzar=forzar)
        assert respuesta.status_code == 409
        assert respuesta.json()["detail"] == "Las entradas manuales no admiten lectura con IA."
    assert extractor.llamadas == []
    consultada = api.get(f"{URL}/{entrada_id}").json()
    assert consultada["extraccion_intentos"] == 0
    assert consultada["origen"] == "MANUAL"


def test_cargar_una_factura_abre_un_borrador_sin_procesarla(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """La lectura con IA cuesta dinero: solo ocurre cuando la persona la pide (RNF-13)."""
    entrada = cargar_ok(api)

    assert entrada["estado"] == "BORRADOR"
    assert entrada["origen"] == "IA"
    assert entrada["archivo"]["nombre_original"] == "factura-ficticia.pdf"
    assert entrada["archivo"]["tipo_mime"] == "application/pdf"
    assert entrada["lineas"] == []
    assert entrada["extraccion_intentos"] == 0
    assert extractor.llamadas == []
    assert avisos_de(entrada, "DATOS_INCOMPLETOS") == []
    consultada = api.get(f"{URL}/{entrada['id']}")
    assert consultada.status_code == 200
    assert avisos_de(consultada.json(), "DATOS_INCOMPLETOS") == []


@pytest.mark.parametrize(
    "nombre", ["factura-ficticia.pdf", "factura-ficticia.png", "factura-ficticia.jpg"]
)
def test_se_admiten_pdf_jpeg_y_png(api: TestClient, nombre: str) -> None:
    assert cargar(api, nombre).status_code == 201


def test_un_archivo_invalido_no_abre_ningun_borrador(api: TestClient, motor: Engine) -> None:
    """RF-19: un archivo inválido no se procesa. RNF-11: tampoco deja restos."""
    respuesta = api.post(
        URL, files={"archivo": ("hoja.xlsx", b"PK\x03\x04 no soy una factura", "application/zip")}
    )

    assert respuesta.status_code == 422
    assert "formato admitido" in respuesta.json()["detail"]
    assert escalar(motor, "SELECT count(*) FROM entrada") == 0
    assert escalar(motor, "SELECT count(*) FROM archivo_factura") == 0


def test_un_archivo_que_miente_sobre_su_contenido_se_rechaza(api: TestClient) -> None:
    respuesta = cargar(api, "factura-ficticia.pdf", contenido=b"MZ\x90\x00 ejecutable")

    assert respuesta.status_code == 422
    assert "no es PDF, JPEG o PNG" in respuesta.json()["detail"]


def test_el_documento_se_guarda_fuera_de_la_base_de_datos_con_nombre_interno(
    api: TestClient, motor: Engine
) -> None:
    entrada = cargar_ok(api)

    fila = filas(motor, "SELECT * FROM archivo_factura WHERE entrada_id = :e", e=entrada["id"])[0]
    assert fila["nombre_original"] == "factura-ficticia.pdf"
    assert "factura-ficticia" not in fila["ruta_interna"]
    assert len(fila["hash_sha256"]) == 64
    assert fila["factura_id"] is None


def test_sustituir_el_documento_del_borrador(api: TestClient, motor: Engine) -> None:
    entrada = cargar_ok(api, "factura-ficticia.pdf")
    nombre, datos, tipo = archivo("factura-ficticia.png")

    respuesta = api.post(
        f"{URL}/{entrada['id']}/archivo", files={"archivo": (nombre, datos, tipo)}
    )

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["archivo"]["nombre_original"] == "factura-ficticia.png"
    # El anterior ya no cuenta como documento de la entrada.
    assert escalar(motor, "SELECT count(*) FROM archivo_factura WHERE entrada_id = :e", e=entrada["id"]) == 1


# --- Descarga del documento (RF-27, CP-18) -------------------------------------------


def test_el_documento_se_sirve_con_sesion_y_con_su_nombre_original(api: TestClient) -> None:
    entrada = cargar_ok(api)

    respuesta = api.get(f"{URL}/{entrada['id']}/archivo")

    assert respuesta.status_code == 200
    assert respuesta.headers["content-type"] == "application/pdf"
    assert "factura-ficticia.pdf" in respuesta.headers["content-disposition"]
    assert respuesta.headers["content-disposition"].startswith("inline")
    assert respuesta.headers["cache-control"] == "private, no-store"
    assert respuesta.headers["x-content-type-options"] == "nosniff"
    assert respuesta.content == archivo()[1]


def test_se_puede_pedir_la_descarga_en_vez_de_la_vista(api: TestClient) -> None:
    entrada = cargar_ok(api)

    respuesta = api.get(f"{URL}/{entrada['id']}/archivo", params={"descargar": 1})

    assert respuesta.headers["content-disposition"].startswith("attachment")


def test_sin_sesion_no_se_accede_al_documento(api: TestClient) -> None:
    """CP-18: el acceso no autenticado se rechaza."""
    entrada = cargar_ok(api)
    anonimo = TestClient(app)

    respuesta = anonimo.get(f"{URL}/{entrada['id']}/archivo")

    assert respuesta.status_code == 401


def test_una_entrada_sin_documento_lo_dice_con_claridad(api: TestClient) -> None:
    assert api.get(f"{URL}/999999/archivo").status_code == 404


# --- Procesamiento (RF-20 a RF-22; CP-02) --------------------------------------------


def test_procesar_una_factura_legible_deja_un_borrador_con_sus_datos(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """CP-02: datos estructurados y borrador, sin cambios de stock."""
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    assert resultado["estado"] == "PENDIENTE_REVISION"
    assert resultado["extraccion_modelo"] == "modelo-de-prueba"
    assert resultado["extraccion_intentos"] == 1
    assert resultado["extraccion_error"] is None
    factura = resultado["factura"]
    assert factura["numero_original"] == "A-00123"
    assert factura["numero_normalizado"] == "A00123"
    assert factura["fecha"] == "2026-11-28"
    assert factura["total"] == "513.60"
    assert factura["estado"] == "BORRADOR"
    # El proveedor no se asigna solo: lo confirma la persona (RN-01).
    assert factura["proveedor"] is None


def test_las_lineas_conservan_lo_leido_y_lo_que_no_se_pudo_leer(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """RF-22 y RF-24: cada línea trae sus cifras, y lo ilegible queda en null con su
    observación, nunca en cero."""
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    primera, segunda = resultado["lineas"]
    assert primera["codigo"] == "CEM-42"
    assert primera["cantidad"] == "40.0000"
    assert primera["costo_unitario"] == "9.0000"
    assert primera["incluido"] is True
    assert primera["producto_id"] is None
    assert segunda["cantidad"] is None
    assert segunda["observaciones"] == ["La cantidad está borrosa."]


def test_procesar_no_toca_existencias_ni_costos(
    api: TestClient, extractor: ExtractorDoble, motor: Engine
) -> None:
    """La regla que no se negocia: ningún estado anterior a CONFIRMADA mueve inventario
    ni costos (PRD §7.4, RN-01)."""
    unidad = crear_unidad(api)
    producto = crear_producto(api, unidad, "CEM-42", nombre="Cemento gris 42.5 kg", existencias_iniciales="5")
    entrada = cargar_ok(api)

    procesar_ok(api, entrada["id"])

    assert escalar(motor, "SELECT existencias FROM producto WHERE id = :i", i=producto["id"]) == 5
    assert escalar(motor, "SELECT costo_habitual FROM producto WHERE id = :i", i=producto["id"]) is None
    assert escalar(motor, "SELECT count(*) FROM historial_costo") == 0
    # Solo el movimiento INICIAL del alta del producto.
    assert escalar(motor, "SELECT count(*) FROM movimiento_inventario WHERE tipo <> 'INICIAL'") == 0
    reconciliar(motor, producto["id"])


def test_procesar_no_registra_proveedores_ni_productos_nuevos(
    api: TestClient, extractor: ExtractorDoble, motor: Engine
) -> None:
    entrada = cargar_ok(api)

    procesar_ok(api, entrada["id"])

    assert escalar(motor, "SELECT count(*) FROM proveedor") == 0
    assert escalar(motor, "SELECT count(*) FROM producto") == 0


def test_la_lectura_queda_registrada_en_auditoria_sin_el_contenido_del_archivo(
    api: TestClient, extractor: ExtractorDoble, motor: Engine
) -> None:
    entrada = cargar_ok(api)
    procesar_ok(api, entrada["id"])

    eventos = filas(motor, "SELECT * FROM auditoria ORDER BY id")
    acciones = [evento["accion"] for evento in eventos]
    assert acciones == ["ENTRADA_CREADA", "FACTURA_PROCESADA"]
    creacion = eventos[0]["valores_posteriores"]
    assert creacion["nombre_original"] == "factura-ficticia.pdf"
    assert "contenido" not in creacion and "ruta_interna" not in creacion
    assert eventos[1]["valores_posteriores"]["lineas"] == 2


# --- Identificación de proveedor y productos (RF-23) ---------------------------------


def test_un_proveedor_registrado_con_el_mismo_ruc_se_sugiere(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    proveedor_id = crear_proveedor(api, "Materiales del Istmo", ruc="8NT22024")
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    sugerido = resultado["proveedor_sugerido"]
    assert sugerido["tipo"] == "EXACTA"
    assert sugerido["motivo"] == "RUC"
    assert sugerido["proveedor"]["id"] == proveedor_id


def test_el_proveedor_reconocido_queda_elegido_sin_pedirlo_otra_vez(
    api: TestClient, extractor: ExtractorDoble, motor: Engine
) -> None:
    """Decisión de la dirección del proyecto (2026-12-12): si la entrada ya sabe de quién
    es la factura, ese proveedor queda elegido y no se pide confirmarlo de nuevo.

    La coincidencia exacta la da el catálogo, no la IA, y nada se registra todavía: la
    factura sigue sin proveedor hasta que se confirme la entrada (RN-01)."""
    proveedor_id = crear_proveedor(api, "Materiales del Istmo", ruc="8NT22024")
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    assert resultado["proveedor"]["id"] == proveedor_id
    assert resultado["proveedor_nuevo"] is None
    assert not any("Elige el proveedor" in r["mensaje"] for r in resultado["requisitos"])
    assert escalar(
        motor, "SELECT proveedor_id FROM entrada WHERE id = :i", i=entrada["id"]
    ) == proveedor_id
    # La factura recibe su proveedor al confirmar, no al leer.
    assert resultado["factura"]["proveedor"] is None
    assert escalar(motor, "SELECT count(*) FROM movimiento_inventario") == 0


def test_la_preseleccion_del_proveedor_queda_en_la_auditoria_de_la_lectura(
    api: TestClient, extractor: ExtractorDoble, motor: Engine
) -> None:
    proveedor_id = crear_proveedor(api, "Materiales del Istmo", ruc="8NT22024")
    entrada = cargar_ok(api)

    procesar_ok(api, entrada["id"])

    eventos = filas(motor, "SELECT * FROM auditoria ORDER BY id")
    assert eventos[-1]["accion"] == "FACTURA_PROCESADA"
    assert eventos[-1]["valores_posteriores"]["proveedor_preseleccionado"] == proveedor_id


def test_una_coincidencia_ambigua_no_elige_proveedor_por_nadie(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """Con varias candidatas no hay nada que la entrada «ya sepa»: decide la persona."""
    crear_proveedor(api, "Materiales del Istmo Norte")
    crear_proveedor(api, "Materiales del Istmo Sur")
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    assert resultado["proveedor"] is None
    assert any("Elige el proveedor" in r["mensaje"] for r in resultado["requisitos"])


def test_sin_proveedor_en_el_catalogo_no_se_elige_ninguno(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    assert resultado["proveedor_sugerido"]["tipo"] == "NUEVO"
    assert resultado["proveedor"] is None
    assert any("Elige el proveedor" in r["mensaje"] for r in resultado["requisitos"])


def test_quitar_el_proveedor_preseleccionado_no_lo_vuelve_a_poner(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """La preselección es un punto de partida, no una imposición: se puede quitar y la
    siguiente consulta de la revisión no la rellena de nuevo."""
    crear_proveedor(api, "Materiales del Istmo", ruc="8NT22024")
    entrada = cargar_ok(api)
    procesar_ok(api, entrada["id"])

    quitada = api.patch(f"{URL}/{entrada['id']}", json={"proveedor_id": None})
    assert quitada.status_code == 200, quitada.text

    assert quitada.json()["proveedor"] is None
    assert api.get(f"{URL}/{entrada['id']}").json()["proveedor"] is None


def test_cambiar_el_proveedor_preseleccionado_manda_sobre_la_coincidencia(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    crear_proveedor(api, "Materiales del Istmo", ruc="8NT22024")
    otro = crear_proveedor(api, "Ferretería Central")
    entrada = cargar_ok(api)
    procesar_ok(api, entrada["id"])

    respuesta = api.patch(f"{URL}/{entrada['id']}", json={"proveedor_id": otro})
    assert respuesta.status_code == 200, respuesta.text

    assert respuesta.json()["proveedor"]["id"] == otro


def test_volver_a_leer_no_deshace_el_proveedor_que_eligio_la_persona(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """Una propuesta de proveedor nuevo es una decisión; la lectura no la pisa."""
    crear_proveedor(api, "Materiales del Istmo", ruc="8NT22024")
    entrada = cargar_ok(api)
    procesar_ok(api, entrada["id"])
    propuesta = api.patch(
        f"{URL}/{entrada['id']}",
        json={"proveedor_nuevo": {"nombre_comercial": "Ferretería del Istmo"}},
    )
    assert propuesta.status_code == 200, propuesta.text

    resultado = procesar_ok(api, entrada["id"], forzar=1)

    assert resultado["proveedor"] is None
    assert resultado["proveedor_nuevo"]["nombre_comercial"] == "Ferretería del Istmo"


def test_sin_proveedor_registrado_la_coincidencia_es_nueva(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    assert resultado["proveedor_sugerido"]["tipo"] == "NUEVO"
    assert resultado["proveedor_sugerido"]["proveedor"] is None
    # Aunque no esté en el catálogo, la pantalla puede decir a nombre de quién viene.
    assert resultado["proveedor_sugerido"]["nombre_leido"] == "Materiales del Istmo, S.A."
    assert resultado["proveedor_sugerido"]["ruc_leido"] == "8-NT-2-2024"


def test_varios_proveedores_parecidos_son_una_coincidencia_ambigua(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    crear_proveedor(api, "Materiales del Istmo Norte")
    crear_proveedor(api, "Materiales del Istmo Sur")
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    sugerido = resultado["proveedor_sugerido"]
    assert sugerido["tipo"] == "AMBIGUA"
    assert len(sugerido["candidatos"]) == 2
    assert sugerido["proveedor"] is None


def test_un_producto_con_el_codigo_del_proveedor_se_sugiere(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    proveedor_id = crear_proveedor(api, "Materiales del Istmo", ruc="8-NT-2-2024")
    unidad = crear_unidad(api, "Saco", "sc")
    producto = crear_producto(
        api,
        unidad,
        "INT-1",
        nombre="Cemento",
        codigos_proveedor=[
            {"proveedor_id": proveedor_id, "codigo": "CEM-42", "factor_conversion": "42.5"}
        ],
    )
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    coincidencia = resultado["lineas"][0]["coincidencia"]
    assert coincidencia["tipo"] == "EXACTA"
    assert coincidencia["motivo"] == "código del proveedor"
    assert coincidencia["producto"]["id"] == producto["id"]
    # El factor conocido se ofrece como referencia; lo confirma la persona (RN-05).
    assert coincidencia["factor_conversion_conocido"] == "42.500000"


def test_elegir_el_proveedor_a_mano_vuelve_a_emparejar_las_lineas(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """Cuando la IA lee mal el RUC, el proveedor se elige a mano y los códigos del
    documento tienen que emparejar con los de ese proveedor (RF-28).

    Caso real: una factura de Lanco cuyo RUC se leyó con un dígito de menos. El
    proveedor salía «nuevo» y las doce líneas quedaban ambiguas; elegirlo a mano no
    cambiaba nada porque el emparejamiento miraba el proveedor de la factura, que
    mientras la entrada es un borrador todavía está vacío.
    """
    proveedor_id = crear_proveedor(api, "Pinturas Lanco", ruc="226121-1-399165")
    unidad = crear_unidad(api, "Galón", "gal")
    producto = crear_producto(
        api,
        unidad,
        "LAN-1",
        nombre="Total Látex Blanco",
        codigos_proveedor=[{"proveedor_id": proveedor_id, "codigo": "CEM-42"}],
    )
    # La lectura no identifica al proveedor: el nombre y el RUC del documento no son los
    # suyos, así que la línea no puede emparejar por el código de ese proveedor.
    otro_nombre = {
        **LECTURA_COMPLETA,
        "proveedor": {"nombre": "Pinturas Lanko", "ruc": "225121-1-399165"},
    }
    extractor.programar(lectura(otro_nombre))
    entrada = cargar_ok(api)
    resultado = procesar_ok(api, entrada["id"])
    assert resultado["lineas"][0]["coincidencia"]["tipo"] != "EXACTA"

    respuesta = api.patch(f"{URL}/{entrada['id']}", json={"proveedor_id": proveedor_id})
    assert respuesta.status_code == 200

    coincidencia = respuesta.json()["lineas"][0]["coincidencia"]
    assert coincidencia["tipo"] == "EXACTA"
    assert coincidencia["motivo"] == "código del proveedor"
    assert coincidencia["producto"]["id"] == producto["id"]


def test_un_producto_reconocido_sin_ambiguedad_queda_asociado(
    api: TestClient, extractor: ExtractorDoble, motor: Engine
) -> None:
    """Decisión de la dirección del proyecto (2026-12-12): lo que el catálogo reconoce
    sin ambigüedad queda asociado al leer, sin pedir confirmación línea por línea.

    La línea del cemento coincide por el código de ese proveedor; la de la arena no está
    en el catálogo y se queda como está, que ahí sí hay algo que decidir (RF-23)."""
    proveedor_id = crear_proveedor(api, "Materiales del Istmo", ruc="8-NT-2-2024")
    unidad = crear_unidad(api, "Saco", "sc")
    producto = crear_producto(
        api,
        unidad,
        "INT-1",
        nombre="Cemento",
        codigos_proveedor=[{"proveedor_id": proveedor_id, "codigo": "CEM-42"}],
    )
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    cemento, arena = resultado["lineas"]
    assert cemento["producto"]["id"] == producto["id"]
    assert not any(r["linea_id"] == cemento["id"] and "asóciala" in r["mensaje"]
                   for r in resultado["requisitos"])
    assert arena["producto"] is None
    assert escalar(
        motor, "SELECT count(*) FROM entrada_detalle WHERE producto_id IS NOT NULL"
    ) == 1
    # Asociar no es registrar: el inventario sigue intacto hasta confirmar (PRD §7.4).
    assert escalar(motor, "SELECT existencias FROM producto WHERE id = :i", i=producto["id"]) == 0


def test_una_coincidencia_ambigua_deja_la_linea_sin_asociar(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    unidad = crear_unidad(api, "Saco", "sc")
    for nombre in ("Cemento gris 42.5 kg premium", "Cemento gris 42.5 kg obra"):
        crear_producto(api, unidad, f"INT-{nombre[-3:]}", nombre=nombre)
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    primera = resultado["lineas"][0]
    assert primera["coincidencia"]["tipo"] == "AMBIGUA"
    assert primera["producto"] is None


def test_un_producto_desactivado_no_se_asocia_solo(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """Un producto desactivado no puede recibir existencias: asociarlo sería dejar la
    línea con un requisito imposible de cumplir sin reactivarlo."""
    unidad = crear_unidad(api)
    producto = crear_producto(api, unidad, "CEM-42", nombre="Cemento gris")
    assert api.patch(f"/api/v1/productos/{producto['id']}", json={"activo": False}).status_code == 200
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    assert resultado["lineas"][0]["producto"] is None


def test_elegir_el_proveedor_asocia_las_lineas_que_ese_proveedor_identifica(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """Misma decisión, en el otro momento en que la entrada pasa a saberlo: al elegir el
    proveedor a mano, sus códigos reconocen las líneas y estas quedan asociadas."""
    proveedor_id = crear_proveedor(api, "Pinturas Lanco", ruc="226121-1-399165")
    unidad = crear_unidad(api, "Galón", "gal")
    producto = crear_producto(
        api,
        unidad,
        "LAN-1",
        nombre="Total Látex Blanco",
        codigos_proveedor=[{"proveedor_id": proveedor_id, "codigo": "CEM-42"}],
    )
    extractor.programar(
        lectura({**LECTURA_COMPLETA, "proveedor": {"nombre": "Pinturas Lanko", "ruc": "225121-1-399165"}})
    )
    entrada = cargar_ok(api)
    resultado = procesar_ok(api, entrada["id"])
    assert resultado["lineas"][0]["producto"] is None

    respuesta = api.patch(f"{URL}/{entrada['id']}", json={"proveedor_id": proveedor_id})
    assert respuesta.status_code == 200, respuesta.text

    assert respuesta.json()["lineas"][0]["producto"]["id"] == producto["id"]


def test_quitar_el_producto_asociado_no_lo_vuelve_a_poner(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    unidad = crear_unidad(api)
    crear_producto(api, unidad, "CEM-42", nombre="Cemento gris")
    entrada = cargar_ok(api)
    resultado = procesar_ok(api, entrada["id"])
    linea = resultado["lineas"][0]
    assert linea["producto"] is not None

    quitada = api.patch(f"{URL}/{entrada['id']}/lineas/{linea['id']}", json={"producto_id": None})
    assert quitada.status_code == 200, quitada.text

    assert quitada.json()["lineas"][0]["producto"] is None
    assert api.get(f"{URL}/{entrada['id']}").json()["lineas"][0]["producto"] is None


def test_un_producto_con_el_mismo_codigo_interno_se_sugiere(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    unidad = crear_unidad(api)
    producto = crear_producto(api, unidad, "CEM-42", nombre="Cemento gris")
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    coincidencia = resultado["lineas"][0]["coincidencia"]
    assert coincidencia["tipo"] == "EXACTA"
    assert coincidencia["motivo"] == "código interno"
    assert coincidencia["producto"]["id"] == producto["id"]


def test_una_descripcion_parecida_no_basta_para_sugerir(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """RF-23: las coincidencias ambiguas requieren decisión del usuario."""
    unidad = crear_unidad(api)
    crear_producto(api, unidad, "P-1", nombre="Cemento gris 42.5 kg reforzado")
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    coincidencia = resultado["lineas"][0]["coincidencia"]
    assert coincidencia["tipo"] == "AMBIGUA"
    assert coincidencia["producto"] is None
    assert len(coincidencia["candidatos"]) == 1


def test_una_linea_sin_producto_en_el_catalogo_es_nueva(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    assert resultado["lineas"][1]["coincidencia"]["tipo"] == "NUEVO"


def test_las_coincidencias_se_recalculan_sin_volver_a_procesar(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """RNF-13: registrar el producto que faltaba no obliga a pagar otra lectura."""
    entrada = cargar_ok(api)
    procesar_ok(api, entrada["id"])
    assert api.get(f"{URL}/{entrada['id']}").json()["lineas"][0]["coincidencia"]["tipo"] == "NUEVO"

    unidad = crear_unidad(api)
    producto = crear_producto(api, unidad, "CEM-42", nombre="Cemento gris")

    resultado = api.get(f"{URL}/{entrada['id']}").json()
    assert resultado["lineas"][0]["coincidencia"]["producto"]["id"] == producto["id"]
    assert len(extractor.llamadas) == 1


# --- Duplicados (RF-25) --------------------------------------------------------------


def test_el_mismo_archivo_cargado_dos_veces_se_advierte(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    primera = cargar_ok(api)
    segunda = cargar_ok(api)

    resultado = api.get(f"{URL}/{segunda['id']}").json()

    avisos = avisos_de(resultado, "ARCHIVO_REPETIDO")
    assert len(avisos) == 1
    assert avisos[0]["entrada_id"] == primera["id"]


def test_cargar_un_archivo_repetido_pide_confirmacion_y_no_guarda_nada(
    api: TestClient, motor: Engine
) -> None:
    primera = cargar_ok(api)

    respuesta = cargar(api)

    assert respuesta.status_code == 409, respuesta.text
    assert respuesta.json()["errores"][0]["campo"] == "archivo"
    assert f"entrada n.º {primera['id']}" in respuesta.json()["detail"]
    assert escalar(motor, "SELECT count(*) FROM entrada") == 1
    assert escalar(motor, "SELECT count(*) FROM archivo_factura") == 1


def test_un_archivo_cuya_entrada_se_cancelo_se_carga_sin_preguntar(api: TestClient) -> None:
    primera = cargar_ok(api)
    api.post(f"{URL}/{primera['id']}/cancelar")

    assert cargar(api).status_code == 201


def test_sustituir_por_un_archivo_de_otra_entrada_pide_confirmacion(api: TestClient) -> None:
    cargar_ok(api, "factura-ficticia.png")
    entrada = cargar_ok(api, "factura-ficticia.pdf")
    nombre, datos, tipo = archivo("factura-ficticia.png")
    url = f"{URL}/{entrada['id']}/archivo"

    rechazado = api.post(url, files={"archivo": (nombre, datos, tipo)})
    confirmado = api.post(
        url, files={"archivo": (nombre, datos, tipo)}, params={"permitir_repetido": True}
    )

    assert rechazado.status_code == 409, rechazado.text
    assert confirmado.status_code == 200, confirmado.text


def test_dos_borradores_con_el_mismo_numero_se_advierten(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    primera = cargar_ok(api, "factura-ficticia.pdf")
    procesar_ok(api, primera["id"])
    segunda = cargar_ok(api, "factura-ficticia.png")
    procesar_ok(api, segunda["id"])

    resultado = api.get(f"{URL}/{segunda['id']}").json()

    avisos = avisos_de(resultado, "DUPLICADO_BORRADOR")
    assert len(avisos) == 1
    assert avisos[0]["entrada_id"] == primera["id"]
    assert "A-00123" in avisos[0]["mensaje"]


def test_el_numero_se_normaliza_para_comparar(api: TestClient, extractor: ExtractorDoble) -> None:
    """«A-00123» y «a 00123» son el mismo documento (RN-06)."""
    primera = cargar_ok(api, "factura-ficticia.pdf")
    procesar_ok(api, primera["id"])
    otra_lectura = {**LECTURA_COMPLETA, "factura": {**LECTURA_COMPLETA["factura"], "numero": "a 00123"}}
    extractor.programar(lectura(otra_lectura))
    segunda = cargar_ok(api, "factura-ficticia.png")
    procesar_ok(api, segunda["id"])

    resultado = api.get(f"{URL}/{segunda['id']}").json()

    assert resultado["factura"]["numero_normalizado"] == "A00123"
    assert avisos_de(resultado, "DUPLICADO_BORRADOR")


# --- Datos incompletos y conciliación (RF-24, RN-18, RN-20) --------------------------


def test_se_avisa_de_los_datos_generales_que_no_se_pudieron_leer(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """CP-03: un documento ilegible produce una advertencia recuperable, no un error."""
    extractor.programar(lectura({"advertencias": ["El documento está borroso."]}))
    entrada = cargar_ok(api, "factura-ilegible.pdf")

    resultado = procesar_ok(api, entrada["id"])

    assert resultado["estado"] == "PENDIENTE_REVISION"
    assert resultado["lineas"] == []
    assert [aviso["mensaje"] for aviso in avisos_de(resultado, "LECTURA")] == [
        "El documento está borroso."
    ]
    incompletos = avisos_de(resultado, "DATOS_INCOMPLETOS")[0]["mensaje"]
    assert "el número" in incompletos and "la fecha" in incompletos and "el proveedor" in incompletos
    assert incompletos == (
        "No se pudo leer el número, la fecha y el proveedor. "
        "Complétalos antes de confirmar la entrada."
    )


def test_una_anotacion_de_la_lectura_se_puede_quitar_y_no_vuelve(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    borrosa, sello = "El documento está borroso.", "El sello tapa la fecha."
    extractor.programar(lectura({**LECTURA_COMPLETA, "advertencias": [borrosa, sello]}))
    entrada = cargar_ok(api)
    procesar_ok(api, entrada["id"])
    url = f"{URL}/{entrada['id']}/anotaciones/descartar"

    respuesta = api.post(url, json={"mensaje": borrosa})

    assert respuesta.status_code == 200, respuesta.text
    assert [a["mensaje"] for a in avisos_de(respuesta.json(), "LECTURA")] == [sello]
    # Repetir no falla, y al volver a consultar sigue quitada.
    assert api.post(url, json={"mensaje": borrosa}).status_code == 200
    consultada = api.get(f"{URL}/{entrada['id']}").json()
    assert [a["mensaje"] for a in avisos_de(consultada, "LECTURA")] == [sello]


def test_quitar_una_anotacion_de_una_entrada_que_no_existe(api: TestClient) -> None:
    respuesta = api.post(f"{URL}/999999/anotaciones/descartar", json={"mensaje": "Algo"})

    assert respuesta.status_code == 404


def test_el_aviso_nombra_el_unico_dato_que_falta(api: TestClient, extractor: ExtractorDoble) -> None:
    """Con un solo dato ilegible el mensaje lo nombra, no queda un hueco."""
    crear_proveedor(api, "Materiales del Istmo", ruc="8NT22024")
    sin_fecha = {**LECTURA_COMPLETA, "factura": {**LECTURA_COMPLETA["factura"], "fecha": None}}
    extractor.programar(lectura(sin_fecha))
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    assert [aviso["mensaje"] for aviso in avisos_de(resultado, "DATOS_INCOMPLETOS")] == [
        "No se pudo leer la fecha. Complétalo antes de confirmar la entrada."
    ]


def test_se_avisa_cuando_las_lineas_no_cuadran_con_el_subtotal(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    # 360 + 120 = 480, igual al subtotal leído: no hay aviso.
    assert resultado["suma_lineas"] == "480.00"
    assert avisos_de(resultado, "TOTALES_NO_CUADRAN") == []

    descuadrada = {
        **LECTURA_COMPLETA,
        "factura": {**LECTURA_COMPLETA["factura"], "subtotal": "900.00"},
    }
    extractor.programar(lectura(descuadrada))
    resultado = procesar_ok(api, entrada["id"], forzar=True)

    assert avisos_de(resultado, "TOTALES_NO_CUADRAN")


def _importes(entrada: dict[str, Any]) -> tuple[str, str, str]:
    factura = entrada["factura"]
    return factura["subtotal"], factura["impuesto"], factura["total"]


def test_excluir_una_linea_o_cambiar_la_cantidad_recalcula_los_totales(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    entrada = cargar_ok(api)
    leida = procesar_ok(api, entrada["id"])
    primera, segunda = (linea["id"] for linea in leida["lineas"])
    assert _importes(leida) == ("480.00", "33.60", "513.60")

    def corregir(linea_id: int, **cambios: Any) -> dict[str, Any]:
        respuesta = api.patch(f"{URL}/{entrada['id']}/lineas/{linea_id}", json=cambios)
        assert respuesta.status_code == 200, respuesta.text
        return respuesta.json()

    sin_arena = corregir(segunda, incluido=False)
    assert _importes(sin_arena) == ("360.00", "25.20", "385.20")
    # Excluir es una decisión, no un descuadre de la lectura.
    assert avisos_de(sin_arena, "TOTALES_NO_CUADRAN") == []

    menos = corregir(primera, cantidad="10")
    assert menos["lineas"][0]["importe"] == "90.00"
    assert _importes(menos) == ("90.00", "6.30", "96.30")
    # Aquí sí: las líneas ya no suman lo que imprime la factura.
    assert avisos_de(menos, "TOTALES_NO_CUADRAN")

    assert _importes(corregir(segunda, incluido=True)) == ("210.00", "14.70", "224.70")


@pytest.mark.parametrize("campo", ["subtotal", "impuesto", "total"])
def test_los_totales_no_se_escriben_a_mano(
    api: TestClient, extractor: ExtractorDoble, campo: str
) -> None:
    entrada = cargar_ok(api)
    procesar_ok(api, entrada["id"])

    respuesta = api.patch(f"{URL}/{entrada['id']}", json={campo: "1.00"})

    assert respuesta.status_code == 422, respuesta.text


def test_un_descuento_al_final_de_la_factura_se_resta_antes_del_impuesto(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    con_descuento = {
        **LECTURA_COMPLETA,
        "factura": {
            **LECTURA_COMPLETA["factura"],
            "descuento": "80.00",
            "naturaleza_descuento": "GENERAL_ADICIONAL",
            "evidencia_descuento": "Descuento general adicional 80.00",
            "impuesto": "28.00",
            "total": "428.00",
        },
    }
    extractor.programar(lectura(con_descuento))
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    assert resultado["factura"]["descuento"] == "80.00"
    assert _importes(resultado) == ("480.00", "28.00", "428.00")
    assert avisos_de(resultado, "TOTALES_NO_CUADRAN") == []


def test_un_descuento_aplicado_por_linea_no_descuadra_la_factura(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    """Hay facturas que listan el subtotal antes de descontar y ya traen el descuento
    aplicado en cada línea: la suma cuadra con subtotal menos descuento y no debe
    avisar. Caso real: una factura de Lanco de 2025-08-30 avisaba por el importe
    exacto del descuento."""
    con_descuento = {
        **LECTURA_COMPLETA,
        "factura": {
            **LECTURA_COMPLETA["factura"],
            "subtotal": "528.00",
            "descuento": "48.00",
            "naturaleza_descuento": "RESUMEN_LINEAS",
            "evidencia_descuento": "Resumen de descuentos de líneas 48.00",
        },
    }
    extractor.programar(lectura(con_descuento))
    entrada = cargar_ok(api)

    resultado = procesar_ok(api, entrada["id"])

    # 360 + 120 = 480 = 528 - 48: la factura cuadra, solo descuenta antes del subtotal.
    assert resultado["suma_lineas"] == "480.00"
    assert avisos_de(resultado, "TOTALES_NO_CUADRAN") == []


# --- Errores del servicio de IA (RF-26; CP-03) ---------------------------------------


@pytest.mark.parametrize(
    ("motivo", "estado"),
    [
        (FalloExtraccion.SIN_CONFIGURACION, 503),
        (FalloExtraccion.NO_DISPONIBLE, 503),
        (FalloExtraccion.TIEMPO_AGOTADO, 504),
        (FalloExtraccion.RESPUESTA_NO_VALIDA, 502),
        (FalloExtraccion.DOCUMENTO_NO_ADMITIDO, 422),
    ],
)
def test_cada_fallo_del_servicio_tiene_su_estado_http(
    api: TestClient, extractor: ExtractorDoble, motivo: FalloExtraccion, estado: int
) -> None:
    extractor.programar(fallo(motivo, "No se pudo leer la factura."))
    entrada = cargar_ok(api)

    respuesta = procesar(api, entrada["id"])

    assert respuesta.status_code == estado
    assert respuesta.json()["detail"] == "No se pudo leer la factura."


def test_un_fallo_deja_el_borrador_listo_para_reintentar(
    api: TestClient, extractor: ExtractorDoble, motor: Engine
) -> None:
    extractor.programar(fallo(FalloExtraccion.NO_DISPONIBLE, "El servicio no respondió."))
    entrada = cargar_ok(api)

    assert procesar(api, entrada["id"]).status_code == 503

    tras_el_fallo = api.get(f"{URL}/{entrada['id']}").json()
    assert tras_el_fallo["estado"] == "BORRADOR"
    assert tras_el_fallo["extraccion_error"] == "El servicio no respondió."
    assert tras_el_fallo["archivo"] is not None
    assert avisos_de(tras_el_fallo, "DATOS_INCOMPLETOS") == []
    assert escalar(motor, "SELECT count(*) FROM factura") == 0

    # El reintento funciona y limpia el error.
    resultado = procesar_ok(api, entrada["id"])
    assert resultado["estado"] == "PENDIENTE_REVISION"
    assert resultado["extraccion_error"] is None
    assert resultado["extraccion_intentos"] == 2


def test_un_fallo_no_deja_rastro_en_inventario(
    api: TestClient, extractor: ExtractorDoble, motor: Engine
) -> None:
    extractor.programar(fallo(FalloExtraccion.TIEMPO_AGOTADO))
    entrada = cargar_ok(api)

    procesar(api, entrada["id"])

    assert escalar(motor, "SELECT count(*) FROM movimiento_inventario") == 0
    assert escalar(motor, "SELECT count(*) FROM entrada_detalle") == 0
    eventos = filas(motor, "SELECT accion FROM auditoria ORDER BY id")
    assert [e["accion"] for e in eventos] == ["ENTRADA_CREADA", "LECTURA_FALLIDA"]


def test_procesar_una_entrada_sin_documento_es_un_conflicto(api: TestClient) -> None:
    assert procesar(api, 999999).status_code == 404


# --- Llamadas innecesarias (RNF-13) --------------------------------------------------


def test_una_factura_ya_procesada_no_se_vuelve_a_enviar_sin_pedirlo(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    entrada = cargar_ok(api)
    procesar_ok(api, entrada["id"])

    respuesta = procesar(api, entrada["id"])

    assert respuesta.status_code == 409
    assert "ya se procesó" in respuesta.json()["detail"]
    assert len(extractor.llamadas) == 1


def test_se_puede_volver_a_procesar_a_peticion_expresa(
    api: TestClient, extractor: ExtractorDoble, motor: Engine
) -> None:
    entrada = cargar_ok(api)
    procesar_ok(api, entrada["id"])
    una_linea = {**LECTURA_COMPLETA, "lineas": LECTURA_COMPLETA["lineas"][:1]}
    extractor.programar(lectura(una_linea))

    resultado = procesar_ok(api, entrada["id"], forzar=True)

    assert len(extractor.llamadas) == 2
    assert resultado["extraccion_intentos"] == 2
    # La lectura anterior se reemplaza entera, sin duplicar líneas.
    assert len(resultado["lineas"]) == 1
    assert escalar(motor, "SELECT count(*) FROM entrada_detalle WHERE entrada_id = :e", e=entrada["id"]) == 1
    assert escalar(motor, "SELECT count(*) FROM factura WHERE entrada_id = :e", e=entrada["id"]) == 1


# --- Listado -------------------------------------------------------------------------


def test_listar_entradas_con_su_estado_y_su_documento(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    primera = cargar_ok(api)
    procesar_ok(api, primera["id"])
    cargar_ok(api, "factura-ficticia.png")

    pagina = api.get(URL).json()

    assert pagina["total"] == 2
    # La más reciente primero.
    assert pagina["elementos"][0]["estado"] == "BORRADOR"
    assert pagina["elementos"][1]["estado"] == "PENDIENTE_REVISION"
    assert pagina["elementos"][1]["numero_factura"] == "A-00123"
    assert pagina["elementos"][1]["total"] == "513.60"
    assert pagina["elementos"][1]["total_lineas"] == 2
    assert pagina["elementos"][0]["nombre_archivo"] == "factura-ficticia.png"


def test_filtrar_por_estado(api: TestClient, extractor: ExtractorDoble) -> None:
    primera = cargar_ok(api)
    procesar_ok(api, primera["id"])
    cargar_ok(api, "factura-ficticia.png")

    pagina = api.get(URL, params={"estado": "PENDIENTE_REVISION"}).json()

    assert [e["id"] for e in pagina["elementos"]] == [primera["id"]]


def test_buscar_por_numero_o_por_nombre_de_archivo(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    entrada = cargar_ok(api)
    procesar_ok(api, entrada["id"])

    assert api.get(URL, params={"busqueda": "A-00123"}).json()["total"] == 1
    assert api.get(URL, params={"busqueda": "ficticia"}).json()["total"] == 1
    assert api.get(URL, params={"busqueda": "no-existe"}).json()["total"] == 0


def test_los_conteos_por_estado_alimentan_las_pestanas(
    api: TestClient, extractor: ExtractorDoble
) -> None:
    primera = cargar_ok(api)
    procesar_ok(api, primera["id"])
    cargar_ok(api, "factura-ficticia.png")

    conteos = {c["estado"]: c["total"] for c in api.get(f"{URL}/conteos").json()}

    assert conteos["BORRADOR"] == 1
    assert conteos["PENDIENTE_REVISION"] == 1
    assert conteos["CONFIRMADA"] == 0


def test_una_entrada_inexistente_devuelve_404(api: TestClient) -> None:
    assert api.get(f"{URL}/999999").status_code == 404
