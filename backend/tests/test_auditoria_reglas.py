"""Desglose de valores anteriores y posteriores de un evento (RF-50).

Es lógica pura sobre el contenido de `JSONB`: no necesita base de datos."""

from app.services.auditoria import comparar


def test_creacion_sin_valores_anteriores() -> None:
    cambios = comparar(None, {"nombre": "Cemento", "existencias": "0.0000"})
    assert [(c.campo, c.anterior, c.posterior, c.cambio) for c in cambios] == [
        ("nombre", None, "Cemento", True),
        ("existencias", None, "0.0000", True),
    ]


def test_modificacion_distingue_lo_que_cambio() -> None:
    cambios = comparar(
        {"nombre": "Cemento gris", "punto_reorden": "10.0000"},
        {"nombre": "Cemento gris", "punto_reorden": "25.0000"},
    )
    assert {c.campo: c.cambio for c in cambios} == {"nombre": False, "punto_reorden": True}


def test_campos_solo_posteriores_van_al_final() -> None:
    """Un movimiento guarda las existencias antes y después, y añade el motivo y el tipo:
    los campos nuevos no se intercalan entre los que ya existían."""
    cambios = comparar(
        {"existencias": "25.5000"},
        {"existencias": "20.0000", "tipo": "SALIDA", "motivo": "Consumo en obra"},
    )
    assert [c.campo for c in cambios] == ["existencias", "tipo", "motivo"]
    assert cambios[2].anterior is None


def test_evento_sin_valores_no_tiene_cambios() -> None:
    assert comparar(None, None) == []


def test_un_decimal_igual_escrito_igual_no_es_un_cambio() -> None:
    """Los decimales viajan como texto con la escala de su columna (RN-18): comparar
    textos es exacto, sin el redondeo de una coma flotante."""
    cambios = comparar({"costo": "12.5000"}, {"costo": "12.5000"})
    assert [c.cambio for c in cambios] == [False]
