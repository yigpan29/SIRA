"""Historial de costos de un producto contra PostgreSQL real (issue 07).

Cubre RF-40 a RF-44 y RN-11 a RN-19 desde la API que consume la ficha del producto:
qué se registra, qué **no** se registra y qué se puede filtrar.

Lo que se comprueba una y otra vez: el historial guarda el costo que se pagó de verdad
—normal o promocional— con su origen (proveedor, entrada y factura), la variación la
calcula el servicio de costos y nada de esto lo escribe una entrada cancelada, una línea
excluida ni una línea sin costo.
"""

from decimal import Decimal
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import Engine

from tests.test_confirmacion_api import (  # noqa: F401  (fixtures y ayudantes reutilizados)
    LINEA_BASICA,
    agregar_linea_ok,
    cancelar,
    confirmar,
    confirmar_ok,
    corregir_linea_ok,
    corregir_ok,
    manual_ok,
    requisitos,
)
from tests.utilidades_api import (  # noqa: F401  (fixtures reutilizados)
    api,
    crear_producto,
    crear_proveedor,
    crear_unidad,
    escalar,
)

D = Decimal
URL = "/api/v1/productos"


# --- Ayudantes -----------------------------------------------------------------------


def historial(api: TestClient, producto_id: int, **filtros: Any) -> dict[str, Any]:
    respuesta = api.get(f"{URL}/{producto_id}/costos", params=filtros or None)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def comprar(
    api: TestClient,
    producto_id: int,
    *,
    proveedor_id: int | None = None,
    numero: str | None = None,
    fecha: str = "2026-12-02",
    **linea: Any,
) -> dict[str, Any]:
    """Una compra confirmada del producto: entrada manual con una línea completa.

    Con `numero` se registra además la factura, para que el historial tenga a dónde
    enlazar; sin él la compra queda como entrada manual sin documento (RF-31)."""
    entrada = manual_ok(
        api,
        motivo="Compra de prueba",
        **({"proveedor_id": proveedor_id} if proveedor_id is not None else {}),
    )
    entrada = agregar_linea_ok(
        api, entrada["id"], producto_id=producto_id, **{**LINEA_BASICA, **linea}
    )
    if numero is not None:
        entrada = corregir_ok(api, entrada["id"], numero=numero, fecha=fecha)
    confirmar_ok(api, entrada["id"])
    return entrada


def costo_habitual(motor: Engine, producto_id: int) -> Decimal | None:
    return escalar(motor, "SELECT costo_habitual FROM producto WHERE id = :id", id=producto_id)


def producto_de_prueba(api: TestClient, codigo: str = "CEM-42") -> int:
    unidad = crear_unidad(api, "Saco", "sco")
    return crear_producto(api, unidad, codigo, nombre="Cemento gris 42.5 kg")["id"]


# --- Contenido de una fila (RF-43, RN-17) --------------------------------------------


def test_un_producto_sin_compras_tiene_el_historial_vacio(api: TestClient) -> None:
    """Sin compras no hay historial, y tampoco opciones de filtro que ofrecer."""
    producto_id = producto_de_prueba(api)

    pagina = historial(api, producto_id)

    assert pagina["elementos"] == []
    assert pagina["total"] == 0
    assert pagina["proveedores"] == []


def test_la_primera_compra_normal_establece_el_habitual_y_no_inventa_variacion(
    api: TestClient, motor: Engine
) -> None:
    """CP-10 y RN-15: sin costo anterior no hay diferencia ni porcentaje, solo el primero."""
    proveedor_id = crear_proveedor(api, "Materiales del Istmo, S.A.")
    producto_id = producto_de_prueba(api)

    comprar(api, producto_id, proveedor_id=proveedor_id, numero="A-00123")

    fila = historial(api, producto_id)["elementos"][0]
    assert fila["tipo"] == "NORMAL"
    assert fila["estado"] == "VIGENTE"
    assert fila["moneda"] == "USD"
    assert fila["variacion"]["costo_anterior"] is None
    assert fila["variacion"]["costo_nuevo"] == "9.0000"
    assert fila["variacion"]["diferencia"] is None
    assert fila["variacion"]["porcentaje"] is None
    assert fila["variacion"]["sentido"] == "SIN_REFERENCIA"
    assert costo_habitual(motor, producto_id) == D("9.0000")


def test_cada_fila_dice_de_donde_salio_el_costo(api: TestClient) -> None:
    """RF-43 y RN-17: proveedor, entrada y factura de cada costo, para poder abrirla."""
    proveedor_id = crear_proveedor(api, "Materiales del Istmo, S.A.")
    producto_id = producto_de_prueba(api)

    entrada = comprar(api, producto_id, proveedor_id=proveedor_id, numero="A-00123")

    fila = historial(api, producto_id)["elementos"][0]
    assert fila["proveedor"]["id"] == proveedor_id
    assert fila["proveedor"]["nombre_comercial"] == "Materiales del Istmo, S.A."
    assert fila["entrada_id"] == entrada["id"]
    assert fila["factura"]["numero_original"] == "A-00123"
    assert fila["factura"]["fecha"] == "2026-12-02"
    assert fila["factura"]["id"] == entrada["factura"]["id"]


def test_una_compra_sin_documento_deja_la_factura_nula_pero_enlaza_la_entrada(
    api: TestClient,
) -> None:
    """Una entrada manual sin factura no tiene documento que abrir, pero sí un origen."""
    producto_id = producto_de_prueba(api)

    entrada = comprar(api, producto_id)

    fila = historial(api, producto_id)["elementos"][0]
    assert fila["factura"] is None
    assert fila["proveedor"] is None
    assert fila["entrada_id"] == entrada["id"]


# --- Variación (RF-40, RN-13) --------------------------------------------------------


def test_un_aumento_y_una_disminucion_se_calculan_sobre_el_habitual_anterior(
    api: TestClient, motor: Engine
) -> None:
    """CP-08: de 10 a 12 son +2 y +20 %; volver a 10 son −2 y −16.67 %."""
    producto_id = producto_de_prueba(api)

    comprar(api, producto_id, costo_unitario="10.00")
    comprar(api, producto_id, costo_unitario="12.00")
    comprar(api, producto_id, costo_unitario="10.00")

    filas = historial(api, producto_id)["elementos"]
    # Del más reciente al más antiguo (RF-43).
    assert [f["variacion"]["sentido"] for f in filas] == [
        "DISMINUCION",
        "AUMENTO",
        "SIN_REFERENCIA",
    ]
    assert filas[1]["variacion"]["diferencia"] == "2.0000"
    assert filas[1]["variacion"]["porcentaje"] == "20.00"
    assert filas[0]["variacion"]["diferencia"] == "-2.0000"
    assert filas[0]["variacion"]["porcentaje"] == "-16.67"
    assert costo_habitual(motor, producto_id) == D("10.0000")


def test_un_costo_igual_queda_registrado_pero_no_es_una_variacion(
    api: TestClient, motor: Engine
) -> None:
    """Decisión de la dirección del proyecto (2026-12-12): la compra al mismo costo se
    registra igual —forma parte del historial de entradas y de `historial_costo`, donde
    consta lo que se pagó de verdad—, pero el historial de variaciones solo lista los
    cambios de precio.

    Dos compras a 9.00 dejan dos filas en la tabla y una sola variación: la primera, que
    estableció el costo habitual."""
    producto_id = producto_de_prueba(api)

    comprar(api, producto_id, costo_unitario="9.00")
    comprar(api, producto_id, costo_unitario="9.00")

    pagina = historial(api, producto_id)
    assert pagina["total"] == 1
    assert [f["variacion"]["sentido"] for f in pagina["elementos"]] == ["SIN_REFERENCIA"]
    assert (
        escalar(
            motor,
            "SELECT count(*) FROM historial_costo WHERE producto_id = :id",
            id=producto_id,
        )
        == 2
    )
    assert costo_habitual(motor, producto_id) == D("9.0000")


def test_volver_al_mismo_costo_dos_veces_seguidas_solo_cuenta_la_primera_vez(
    api: TestClient, motor: Engine
) -> None:
    """Una racha al mismo precio es un solo cambio: el de la compra que lo subió.

    9.00 → 10.00 → 10.00 → 9.00 son cuatro compras y tres variaciones; la repetición de
    10.00 no aparece, pero la vuelta a 9.00 sí, porque ahí el costo volvió a moverse."""
    producto_id = producto_de_prueba(api)

    for costo in ("9.00", "10.00", "10.00", "9.00"):
        comprar(api, producto_id, costo_unitario=costo)

    pagina = historial(api, producto_id)
    assert [f["variacion"]["costo_nuevo"] for f in pagina["elementos"]] == [
        "9.0000",
        "10.0000",
        "9.0000",
    ]
    assert [f["variacion"]["sentido"] for f in pagina["elementos"]] == [
        "DISMINUCION",
        "AUMENTO",
        "SIN_REFERENCIA",
    ]
    assert (
        escalar(
            motor,
            "SELECT count(*) FROM historial_costo WHERE producto_id = :id",
            id=producto_id,
        )
        == 4
    )
    assert costo_habitual(motor, producto_id) == D("9.0000")


def test_el_costo_se_compara_en_la_unidad_base_aunque_la_factura_venga_en_cajas(
    api: TestClient, motor: Engine
) -> None:
    """CP-11 y RN-05, RN-12: 2 cajas de 12 a 24.00 la caja son 2.0000 por unidad.

    Comparar el 24.00 de la caja con el 1.50 de la unidad suelta diría que el costo se
    desplomó un 94 %; comparar 2.0000 con 1.5000 dice la verdad: bajó el 25 %."""
    unidad = crear_unidad(api, "Unidad", "und")
    producto_id = crear_producto(api, unidad, "TOR-001", nombre="Tornillo")["id"]

    comprar(
        api, producto_id, cantidad="2", unidad="caja", factor_conversion="12", costo_unitario="24.00"
    )
    comprar(
        api, producto_id, cantidad="10", unidad="und", factor_conversion="1", costo_unitario="1.50"
    )

    filas = historial(api, producto_id)["elementos"]
    assert filas[1]["variacion"]["costo_nuevo"] == "2.0000"
    assert filas[0]["variacion"]["costo_nuevo"] == "1.5000"
    assert filas[0]["variacion"]["diferencia"] == "-0.5000"
    assert filas[0]["variacion"]["porcentaje"] == "-25.00"
    assert costo_habitual(motor, producto_id) == D("1.5000")
    assert escalar(
        motor, "SELECT existencias FROM producto WHERE id = :id", id=producto_id
    ) == D("34.0000")


def test_el_descuento_de_la_linea_baja_el_costo_neto_unitario(api: TestClient) -> None:
    """RN-12: una caja de 12 a 24.00 con 2.00 de descuento deja 1.8333 por unidad."""
    unidad = crear_unidad(api, "Unidad", "und")
    producto_id = crear_producto(api, unidad, "TOR-002", nombre="Tornillo")["id"]

    comprar(
        api,
        producto_id,
        cantidad="1",
        unidad="caja",
        factor_conversion="12",
        costo_unitario="24.00",
        descuento="2.00",
        tipo_costo="NORMAL",
    )

    assert historial(api, producto_id)["elementos"][0]["variacion"]["costo_nuevo"] == "1.8333"


# --- Promociones (RF-41, RF-42, RN-14, RN-16) ----------------------------------------


def test_una_promocion_aparece_en_el_historial_y_no_sustituye_el_habitual(
    api: TestClient, motor: Engine
) -> None:
    """CP-09: habitual 12, costo promocional 8 → el historial registra 8 y el habitual 12."""
    producto_id = producto_de_prueba(api)

    comprar(api, producto_id, costo_unitario="12.00")
    comprar(api, producto_id, costo_unitario="8.00", tipo_costo="PROMOCIONAL")

    filas = historial(api, producto_id)["elementos"]
    assert filas[0]["tipo"] == "PROMOCIONAL"
    assert filas[0]["variacion"]["costo_nuevo"] == "8.0000"
    # La promoción se compara con el habitual vigente, que sigue siendo el normal.
    assert filas[0]["variacion"]["costo_anterior"] == "12.0000"
    assert filas[0]["variacion"]["sentido"] == "PROMOCIONAL"
    assert filas[0]["variacion"]["diferencia"] is None
    assert filas[0]["variacion"]["porcentaje"] is None
    assert costo_habitual(motor, producto_id) == D("12.0000")


def test_las_promociones_no_cambian_la_base_de_la_siguiente_variacion_normal(api: TestClient, motor: Engine) -> None:
    producto_id = producto_de_prueba(api)
    comprar(api, producto_id, costo_unitario="10")
    comprar(api, producto_id, costo_unitario="8", tipo_costo="PROMOCIONAL")
    comprar(api, producto_id, costo_unitario="12")
    normales = historial(api, producto_id, tipo="NORMAL")["elementos"]
    assert len(normales) == 2
    assert normales[0]["variacion"]["costo_anterior"] == "10.0000"
    assert normales[0]["variacion"]["porcentaje"] == "20.00"
    assert costo_habitual(motor, producto_id) == D("12")


def test_una_promocion_al_mismo_costo_se_conserva_en_el_historial(api: TestClient) -> None:
    producto_id = producto_de_prueba(api)
    comprar(api, producto_id, costo_unitario="10")
    comprar(api, producto_id, costo_unitario="10", tipo_costo="PROMOCIONAL")
    filas = historial(api, producto_id, tipo="PROMOCIONAL")["elementos"]
    assert len(filas) == 1
    assert filas[0]["variacion"]["costo_nuevo"] == "10.0000"
    assert filas[0]["variacion"]["sentido"] == "PROMOCIONAL"


def test_si_solo_hay_promociones_el_habitual_queda_pendiente(
    api: TestClient, motor: Engine
) -> None:
    """RN-15: un producto cuya única compra fue promocional no tiene costo habitual."""
    producto_id = producto_de_prueba(api)

    comprar(api, producto_id, costo_unitario="8.00", tipo_costo="PROMOCIONAL")

    assert historial(api, producto_id)["total"] == 1
    assert costo_habitual(motor, producto_id) is None
    assert api.get(f"{URL}/{producto_id}").json()["costo_habitual"] is None


# --- Lo que no entra en el historial (RN-17, CP-07, CP-21) ---------------------------


def test_una_entrada_cancelada_no_escribe_historial(api: TestClient, motor: Engine) -> None:
    """CP-21: cancelar no deja rastro de costos; el habitual no se mueve."""
    producto_id = producto_de_prueba(api)
    comprar(api, producto_id, costo_unitario="9.00")

    entrada = manual_ok(api, motivo="Compra que no llegó")
    entrada = agregar_linea_ok(
        api, entrada["id"], producto_id=producto_id, **{**LINEA_BASICA, "costo_unitario": "99.00"}
    )
    assert cancelar(api, entrada["id"], motivo="La mercancía no llegó").status_code == 200

    assert historial(api, producto_id)["total"] == 1
    assert costo_habitual(motor, producto_id) == D("9.0000")


def test_una_linea_excluida_no_escribe_historial(api: TestClient, motor: Engine) -> None:
    """RN-17: lo excluido no actualiza el historial operativo de costos."""
    unidad = crear_unidad(api, "Saco", "sco")
    incluido = crear_producto(api, unidad, "CEM-42", nombre="Cemento")["id"]
    excluido = crear_producto(api, unidad, "ARE-M3", nombre="Arena")["id"]
    entrada = manual_ok(api, motivo="Compra con una línea excluida")
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=incluido, **LINEA_BASICA)
    entrada = agregar_linea_ok(
        api, entrada["id"], producto_id=excluido, **{**LINEA_BASICA, "costo_unitario": "30.00"}
    )
    linea_excluida = entrada["lineas"][1]["id"]
    corregir_linea_ok(api, entrada["id"], linea_excluida, incluido=False)

    confirmar_ok(api, entrada["id"])

    assert historial(api, incluido)["total"] == 1
    assert historial(api, excluido)["total"] == 0
    assert costo_habitual(motor, excluido) is None


def test_una_linea_sin_costo_impide_confirmar_y_no_toca_el_costo_habitual(
    api: TestClient, motor: Engine
) -> None:
    """Una entrada manual sin costo de compra no puede confirmarse, así que tampoco puede
    modificar el costo habitual: el requisito lo frena antes (RF-33)."""
    producto_id = producto_de_prueba(api)
    comprar(api, producto_id, costo_unitario="9.00")

    entrada = manual_ok(api, motivo="Donación sin costo declarado")
    linea = {clave: valor for clave, valor in LINEA_BASICA.items() if clave != "costo_unitario"}
    entrada = agregar_linea_ok(api, entrada["id"], producto_id=producto_id, **linea)

    respuesta = confirmar(api, entrada["id"])

    # 422: falta un dato de la entrada, no choca con nada ya registrado (AGENTS §6).
    assert respuesta.status_code == 422
    detalle = api.get(f"/api/v1/entradas/{entrada['id']}").json()
    assert any("costo unitario" in mensaje for mensaje in requisitos(detalle))
    assert historial(api, producto_id)["total"] == 1
    assert costo_habitual(motor, producto_id) == D("9.0000")


# --- Filtros y paginación (RF-43, RF-44) ---------------------------------------------


def test_filtrar_por_tipo_separa_las_promociones_de_los_costos_normales(
    api: TestClient,
) -> None:
    producto_id = producto_de_prueba(api)
    comprar(api, producto_id, costo_unitario="12.00")
    comprar(api, producto_id, costo_unitario="8.00", tipo_costo="PROMOCIONAL")

    normales = historial(api, producto_id, tipo="NORMAL")
    promocionales = historial(api, producto_id, tipo="PROMOCIONAL")

    assert [f["variacion"]["costo_nuevo"] for f in normales["elementos"]] == ["12.0000"]
    assert [f["variacion"]["costo_nuevo"] for f in promocionales["elementos"]] == ["8.0000"]
    assert api.get(
        f"{URL}/{producto_id}/costos", params={"tipo": "INEXISTENTE"}
    ).status_code == 422


def test_filtrar_por_proveedor_compara_lo_que_cobra_cada_uno(api: TestClient) -> None:
    """RF-44: el mismo producto a dos proveedores, en la misma unidad y moneda."""
    istmo = crear_proveedor(api, "Materiales del Istmo, S.A.")
    central = crear_proveedor(api, "Ferretería Central")
    producto_id = producto_de_prueba(api)
    comprar(api, producto_id, proveedor_id=istmo, numero="A-1", costo_unitario="9.00")
    comprar(api, producto_id, proveedor_id=central, numero="B-1", costo_unitario="10.50")

    del_istmo = historial(api, producto_id, proveedor_id=istmo)

    assert [f["variacion"]["costo_nuevo"] for f in del_istmo["elementos"]] == ["9.0000"]
    assert del_istmo["total"] == 1
    # Las opciones del filtro salen del historial completo: elegir uno no esconde al otro.
    assert [p["nombre_comercial"] for p in del_istmo["proveedores"]] == [
        "Ferretería Central",
        "Materiales del Istmo, S.A.",
    ]


def test_las_opciones_de_proveedor_solo_incluyen_a_quien_vendio_este_producto(
    api: TestClient,
) -> None:
    crear_proveedor(api, "Proveedor que nunca vendió esto")
    istmo = crear_proveedor(api, "Materiales del Istmo, S.A.")
    producto_id = producto_de_prueba(api)
    comprar(api, producto_id, proveedor_id=istmo, numero="A-1")

    pagina = historial(api, producto_id)

    assert [p["id"] for p in pagina["proveedores"]] == [istmo]


def test_las_opciones_de_proveedor_ignoran_a_quien_solo_vendio_al_mismo_costo(
    api: TestClient,
) -> None:
    """Filtrar por un proveedor que nunca movió el costo no devolvería ninguna fila, así
    que tampoco se ofrece como opción."""
    istmo = crear_proveedor(api, "Materiales del Istmo, S.A.")
    central = crear_proveedor(api, "Ferretería Central")
    producto_id = producto_de_prueba(api)
    comprar(api, producto_id, proveedor_id=istmo, numero="A-1", costo_unitario="9.00")
    comprar(api, producto_id, proveedor_id=central, numero="B-1", costo_unitario="9.00")

    pagina = historial(api, producto_id)

    assert [p["id"] for p in pagina["proveedores"]] == [istmo]
    assert historial(api, producto_id, proveedor_id=central)["total"] == 0


def test_filtrar_por_rango_de_fechas_usa_instantes(api: TestClient, motor: Engine) -> None:
    """El rango se da en instantes, no en días: la columna es `timestamptz` y el día que
    ve la persona depende de su zona horaria (AGENTS §9).

    Y es semiabierto, `desde <= fecha < hasta`: un día completo son dos medianoches
    consecutivas, sin un `23:59:59.999` que deje fuera los últimos microsegundos."""
    producto_id = producto_de_prueba(api)
    comprar(api, producto_id, costo_unitario="9.00")
    comprar(api, producto_id, costo_unitario="11.00")
    primera, segunda = (f["fecha"] for f in reversed(historial(api, producto_id)["elementos"]))

    assert historial(api, producto_id, desde=segunda)["total"] == 1
    assert historial(api, producto_id, desde=primera)["total"] == 2
    # `hasta` no incluye su instante: la compra de ese momento queda fuera.
    assert historial(api, producto_id, hasta=segunda)["total"] == 1
    assert historial(api, producto_id, hasta=primera)["total"] == 0
    assert historial(api, producto_id, desde="2027-01-01T00:00:00Z")["total"] == 0


def test_un_instante_sin_zona_horaria_se_rechaza(api: TestClient) -> None:
    """Interpretarlo con la zona del servidor desplazaría la ventana sin avisar a nadie:
    es mejor un 422 que un rango silenciosamente equivocado (AGENTS §6)."""
    producto_id = producto_de_prueba(api)

    for parametro in ("desde", "hasta"):
        respuesta = api.get(
            f"{URL}/{producto_id}/costos", params={parametro: "2026-12-01T00:00:00"}
        )
        assert respuesta.status_code == 422, respuesta.text

    assert api.get(
        f"{URL}/{producto_id}/costos", params={"desde": "2026-12-01T00:00:00-05:00"}
    ).status_code == 200


def test_un_rango_al_reves_se_rechaza(api: TestClient) -> None:
    """La interfaz ya lo impide con `min`/`max`; el backend es la autoridad (AGENTS §6)."""
    producto_id = producto_de_prueba(api)

    respuesta = api.get(
        f"{URL}/{producto_id}/costos",
        params={"desde": "2026-12-10T00:00:00Z", "hasta": "2026-12-01T00:00:00Z"},
    )

    assert respuesta.status_code == 422
    assert respuesta.json()["detail"] == "La fecha final debe ser posterior a la inicial."
    assert respuesta.json()["errores"] == [
        {"campo": "hasta", "mensaje": "La fecha final debe ser posterior a la inicial."}
    ]


def test_el_historial_se_pagina_del_mas_reciente_al_mas_antiguo(api: TestClient) -> None:
    producto_id = producto_de_prueba(api)
    for costo in ("9.00", "10.00", "11.00"):
        comprar(api, producto_id, costo_unitario=costo)

    primera = historial(api, producto_id, pagina=1, por_pagina=2)
    segunda = historial(api, producto_id, pagina=2, por_pagina=2)

    assert primera["total"] == 3
    assert primera["total_paginas"] == 2
    assert [f["variacion"]["costo_nuevo"] for f in primera["elementos"]] == ["11.0000", "10.0000"]
    assert [f["variacion"]["costo_nuevo"] for f in segunda["elementos"]] == ["9.0000"]


def test_el_historial_de_un_producto_inexistente_es_un_404(api: TestClient) -> None:
    respuesta = api.get(f"{URL}/999999/costos")

    assert respuesta.status_code == 404
    assert respuesta.json()["detail"] == "El producto no existe."


def test_consultar_el_historial_no_escribe_nada(api: TestClient, motor: Engine) -> None:
    """Una consulta es una consulta: ni auditoría, ni costos, ni movimientos nuevos."""
    producto_id = producto_de_prueba(api)
    comprar(api, producto_id, costo_unitario="9.00")
    antes = (
        escalar(motor, "SELECT count(*) FROM auditoria"),
        escalar(motor, "SELECT count(*) FROM historial_costo"),
        escalar(motor, "SELECT count(*) FROM movimiento_inventario"),
    )

    historial(api, producto_id)
    historial(api, producto_id, tipo="NORMAL")

    assert (
        escalar(motor, "SELECT count(*) FROM auditoria"),
        escalar(motor, "SELECT count(*) FROM historial_costo"),
        escalar(motor, "SELECT count(*) FROM movimiento_inventario"),
    ) == antes
