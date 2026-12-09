"""Traducción de la respuesta del servidor MCP al puerto de extracción (RF-20, RF-26).

Pruebas unitarias de `interpretar_resultado`: sin red, sin MCP y sin OpenAI. Comprueban
que el backend no confía en lo que recibe y que cada fallo del servicio llega al dominio
con un motivo propio, que luego decide el estado HTTP."""

from decimal import Decimal
from typing import Any

import pytest

from app.services.extraccion import FalloExtraccion
from app.services.extractor_mcp import interpretar_resultado

EXTRACCION: dict[str, Any] = {
    "proveedor": {"nombre": "Materiales del Istmo, S.A.", "ruc": "8-NT-2-2024"},
    "factura": {"numero": "A-00123", "fecha": "2026-11-28", "total": "893.45"},
    "lineas": [{"descripcion": "Cemento gris", "cantidad": "40", "costo_unitario": "9.00"}],
    "advertencias": ["La última línea está borrosa."],
}


def test_una_lectura_correcta_llega_validada_al_dominio() -> None:
    resultado = interpretar_resultado(
        {"ok": True, "extraccion": EXTRACCION, "modelo": "modelo-x", "duracion_ms": 1200}
    )

    assert resultado.correcto
    assert resultado.modelo == "modelo-x"
    assert resultado.duracion_ms == 1200
    assert resultado.extraccion is not None
    assert resultado.extraccion.factura.total == Decimal("893.45")
    assert resultado.extraccion.lineas[0].cantidad == Decimal("40.0000")
    assert resultado.extraccion.advertencias == ["La última línea está borrosa."]


@pytest.mark.parametrize(
    ("codigo", "fallo"),
    [
        ("SIN_CONFIGURACION", FalloExtraccion.SIN_CONFIGURACION),
        ("TIEMPO_AGOTADO", FalloExtraccion.TIEMPO_AGOTADO),
        ("SERVICIO_NO_DISPONIBLE", FalloExtraccion.NO_DISPONIBLE),
        ("RESPUESTA_NO_VALIDA", FalloExtraccion.RESPUESTA_NO_VALIDA),
        ("ARCHIVO_NO_ADMITIDO", FalloExtraccion.DOCUMENTO_NO_ADMITIDO),
        ("DOCUMENTO_RECHAZADO", FalloExtraccion.DOCUMENTO_NO_ADMITIDO),
    ],
)
def test_cada_codigo_del_servidor_mcp_tiene_su_motivo(codigo: str, fallo: FalloExtraccion) -> None:
    resultado = interpretar_resultado(
        {"ok": False, "error": {"codigo": codigo, "mensaje": "Algo pasó."}}
    )

    assert not resultado.correcto
    assert resultado.fallo is fallo
    assert resultado.mensaje == "Algo pasó."


def test_un_codigo_desconocido_se_trata_como_servicio_no_disponible() -> None:
    resultado = interpretar_resultado({"ok": False, "error": {"codigo": "ALGO_NUEVO"}})

    assert resultado.fallo is FalloExtraccion.NO_DISPONIBLE
    assert resultado.mensaje


@pytest.mark.parametrize("bruto", [{"ok": False}, {"ok": False, "error": "texto"}, {}])
def test_un_fallo_sin_detalle_no_deja_al_usuario_sin_mensaje(bruto: dict[str, Any]) -> None:
    resultado = interpretar_resultado(bruto)

    assert not resultado.correcto
    assert resultado.mensaje


def test_una_extraccion_que_no_cumple_el_contrato_es_un_fallo_no_un_dato() -> None:
    """El servidor MCP ya valida, pero el backend no se fía: vuelve a comprobarlo."""
    resultado = interpretar_resultado({"ok": True, "extraccion": "no soy un objeto"})

    assert not resultado.correcto
    assert resultado.fallo is FalloExtraccion.RESPUESTA_NO_VALIDA


def test_una_extraccion_ausente_produce_una_lectura_vacia_no_un_error() -> None:
    """`ok` sin datos es un documento del que no se leyó nada: la persona lo verá vacío
    y podrá capturarlo a mano, en vez de recibir un error técnico."""
    resultado = interpretar_resultado({"ok": True})

    assert resultado.correcto
    assert resultado.extraccion is not None
    assert resultado.extraccion.lineas == []


def test_los_metadatos_con_el_tipo_equivocado_se_descartan() -> None:
    resultado = interpretar_resultado(
        {"ok": True, "extraccion": EXTRACCION, "modelo": 7, "duracion_ms": "rápido"}
    )

    assert resultado.correcto
    assert resultado.modelo is None
    assert resultado.duracion_ms is None
