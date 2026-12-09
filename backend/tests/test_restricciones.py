"""Las restricciones del PRD §9 viven en PostgreSQL, no solo en el código (AGENTS §6)."""

from decimal import Decimal
from typing import Any

import pytest
from sqlalchemy import Connection, insert, select, text
from sqlalchemy.exc import IntegrityError

import app.models  # noqa: F401
from app.db.base import Base

TABLAS = Base.metadata.tables


def insertar(con: Connection, tabla: str, **valores: Any) -> int:
    return con.execute(insert(TABLAS[tabla]).values(**valores).returning(TABLAS[tabla].c.id)).scalar_one()


def rechaza(con: Connection, tabla: str, **valores: Any) -> None:
    """Afirma que PostgreSQL rechaza la inserción, sin abortar la transacción de la prueba."""
    with pytest.raises(IntegrityError):
        with con.begin_nested():
            insertar(con, tabla, **valores)


@pytest.fixture
def base(conexion: Connection) -> dict[str, int]:
    unidad = insertar(conexion, "unidad_medida", nombre="Unidad", abreviatura="und")
    proveedor = insertar(conexion, "proveedor", nombre_comercial="Proveedor Ficticio S.A.")
    producto = insertar(conexion, "producto", codigo_interno="P-001", nombre="Cemento", unidad_base_id=unidad)
    return {"unidad": unidad, "proveedor": proveedor, "producto": producto}


# ---------- producto ----------

def test_codigo_interno_unico(conexion: Connection, base: dict[str, int]) -> None:
    rechaza(conexion, "producto", codigo_interno="P-001", nombre="Otro", unidad_base_id=base["unidad"])


def test_producto_rechaza_existencias_negativas(conexion: Connection, base: dict[str, int]) -> None:
    rechaza(
        conexion, "producto", codigo_interno="P-002", nombre="X",
        unidad_base_id=base["unidad"], existencias=Decimal("-1"),
    )


def test_producto_rechaza_punto_reorden_negativo(conexion: Connection, base: dict[str, int]) -> None:
    rechaza(
        conexion, "producto", codigo_interno="P-003", nombre="X",
        unidad_base_id=base["unidad"], punto_reorden=Decimal("-0.0001"),
    )


def test_producto_valores_por_defecto(conexion: Connection, base: dict[str, int]) -> None:
    fila = conexion.execute(select(TABLAS["producto"]).where(TABLAS["producto"].c.id == base["producto"])).one()
    assert fila.existencias == Decimal("0")
    assert fila.punto_reorden == Decimal("0")  # RN-21
    assert fila.costo_habitual is None  # RN-15: pendiente hasta un costo normal
    assert fila.activo is True


def test_producto_requiere_unidad_base_existente(conexion: Connection) -> None:
    rechaza(conexion, "producto", codigo_interno="P-004", nombre="X", unidad_base_id=999999)


def test_decimales_exactos_sin_coma_flotante(conexion: Connection, base: dict[str, int]) -> None:
    conexion.execute(
        TABLAS["producto"].update()
        .where(TABLAS["producto"].c.id == base["producto"])
        .values(existencias=Decimal("0.1") + Decimal("0.2"), costo_habitual=Decimal("12.3456"))
    )
    fila = conexion.execute(select(TABLAS["producto"]).where(TABLAS["producto"].c.id == base["producto"])).one()
    assert isinstance(fila.existencias, Decimal)
    assert fila.existencias == Decimal("0.3")
    assert fila.costo_habitual == Decimal("12.3456")


# ---------- producto_proveedor ----------

def test_proveedor_codigo_no_apunta_a_dos_productos(conexion: Connection, base: dict[str, int]) -> None:
    otro = insertar(conexion, "producto", codigo_interno="P-010", nombre="Arena", unidad_base_id=base["unidad"])
    insertar(conexion, "producto_proveedor", producto_id=base["producto"], proveedor_id=base["proveedor"], codigo_proveedor="EXT-1")
    rechaza(conexion, "producto_proveedor", producto_id=otro, proveedor_id=base["proveedor"], codigo_proveedor="EXT-1")


def test_mismo_producto_admite_codigos_de_distintos_proveedores(conexion: Connection, base: dict[str, int]) -> None:
    otro_proveedor = insertar(conexion, "proveedor", nombre_comercial="Segundo Proveedor")
    insertar(conexion, "producto_proveedor", producto_id=base["producto"], proveedor_id=base["proveedor"], codigo_proveedor="EXT-1")
    insertar(conexion, "producto_proveedor", producto_id=base["producto"], proveedor_id=otro_proveedor, codigo_proveedor="EXT-1")


def test_factor_conversion_positivo(conexion: Connection, base: dict[str, int]) -> None:
    rechaza(
        conexion, "producto_proveedor", producto_id=base["producto"], proveedor_id=base["proveedor"],
        codigo_proveedor="EXT-2", factor_conversion=Decimal("0"),
    )


# ---------- entrada y factura ----------

def test_estado_de_entrada_fuera_de_dominio(conexion: Connection) -> None:
    with pytest.raises(IntegrityError):
        with conexion.begin_nested():
            conexion.execute(text("INSERT INTO entrada (origen, estado) VALUES ('IA', 'INVENTADO')"))


def test_factura_registrada_duplicada_rechazada(conexion: Connection, base: dict[str, int]) -> None:
    e1 = insertar(conexion, "entrada", origen="IA")
    e2 = insertar(conexion, "entrada", origen="IA")
    datos = dict(proveedor_id=base["proveedor"], numero_original="F-001", numero_normalizado="F001", estado="CONFIRMADA")
    insertar(conexion, "factura", entrada_id=e1, **datos)
    rechaza(conexion, "factura", entrada_id=e2, **datos)  # RN-06


def test_borradores_con_mismo_numero_se_permiten(conexion: Connection, base: dict[str, int]) -> None:
    # El duplicado se advierte en revisión y se impide al confirmar (RF-25).
    e1 = insertar(conexion, "entrada", origen="IA")
    e2 = insertar(conexion, "entrada", origen="IA")
    datos = dict(proveedor_id=base["proveedor"], numero_original="F-001", numero_normalizado="F001")
    insertar(conexion, "factura", entrada_id=e1, **datos)
    insertar(conexion, "factura", entrada_id=e2, **datos)


def test_factura_registrada_exige_proveedor_y_numero(conexion: Connection) -> None:
    entrada = insertar(conexion, "entrada", origen="IA")
    rechaza(conexion, "factura", entrada_id=entrada, estado="CONFIRMADA")


def test_factura_registrada_rechaza_numero_vacio(conexion: Connection, base: dict[str, int]) -> None:
    entrada = insertar(conexion, "entrada", origen="IA")
    rechaza(
        conexion, "factura", entrada_id=entrada, proveedor_id=base["proveedor"],
        numero_original="", numero_normalizado="", estado="CONFIRMADA",
    )


@pytest.mark.parametrize("campo", ["subtotal", "descuento", "impuesto", "total"])
def test_importes_de_factura_no_negativos(conexion: Connection, campo: str) -> None:
    entrada = insertar(conexion, "entrada", origen="IA")
    rechaza(conexion, "factura", entrada_id=entrada, **{campo: Decimal("-0.01")})


def test_una_factura_por_entrada(conexion: Connection) -> None:
    entrada = insertar(conexion, "entrada", origen="MANUAL")
    insertar(conexion, "factura", entrada_id=entrada)
    rechaza(conexion, "factura", entrada_id=entrada)


def test_archivo_debe_asociarse_a_factura_o_entrada(conexion: Connection) -> None:
    rechaza(
        conexion, "archivo_factura", nombre_original="f.pdf", ruta_interna="a/b.pdf",
        tipo_mime="application/pdf", tamano_bytes=10, hash_sha256="0" * 64,
    )


def test_archivo_rechaza_tamano_no_positivo(conexion: Connection) -> None:
    entrada = insertar(conexion, "entrada", origen="IA")
    rechaza(
        conexion, "archivo_factura", entrada_id=entrada, nombre_original="f.pdf", ruta_interna="a/c.pdf",
        tipo_mime="application/pdf", tamano_bytes=0, hash_sha256="0" * 64,
    )


def test_detalle_rechaza_cantidad_no_positiva(conexion: Connection) -> None:
    entrada = insertar(conexion, "entrada", origen="MANUAL")
    rechaza(conexion, "entrada_detalle", entrada_id=entrada, orden=1, cantidad=Decimal("0"))


def test_una_linea_no_apunta_a_un_producto_y_propone_otro(
    conexion: Connection, base: dict[str, int]
) -> None:
    """RF-28 y RF-29 son excluyentes: la línea se asocia a un producto del catálogo o
    propone uno nuevo, nunca las dos cosas."""
    entrada = insertar(conexion, "entrada", origen="MANUAL")
    propuesta = {"codigo_interno": "P-900", "nombre": "Nuevo", "unidad_base_id": base["unidad"]}
    insertar(conexion, "entrada_detalle", entrada_id=entrada, orden=1, producto_id=base["producto"])
    insertar(conexion, "entrada_detalle", entrada_id=entrada, orden=2, producto_nuevo=propuesta)
    rechaza(
        conexion,
        "entrada_detalle",
        entrada_id=entrada,
        orden=3,
        producto_id=base["producto"],
        producto_nuevo=propuesta,
    )


# ---------- movimiento_inventario ----------

def movimiento(base: dict[str, int], tipo: str, cantidad: str, anterior: str, posterior: str, motivo: str | None = "Prueba") -> dict[str, Any]:
    return dict(
        producto_id=base["producto"], tipo=tipo, cantidad=Decimal(cantidad),
        existencias_anterior=Decimal(anterior), existencias_posterior=Decimal(posterior), motivo=motivo,
    )


def test_movimiento_saldo_consistente(conexion: Connection, base: dict[str, int]) -> None:
    insertar(conexion, "movimiento_inventario", **movimiento(base, "ENTRADA", "50", "15", "65"))
    rechaza(conexion, "movimiento_inventario", **movimiento(base, "ENTRADA", "50", "15", "60"))


def test_movimiento_no_deja_existencias_negativas(conexion: Connection, base: dict[str, int]) -> None:
    rechaza(conexion, "movimiento_inventario", **movimiento(base, "SALIDA", "-5", "3", "-2"))


@pytest.mark.parametrize(
    ("tipo", "cantidad", "anterior", "posterior"),
    [("ENTRADA", "-1", "5", "4"), ("SALIDA", "1", "5", "6"), ("REVERSION", "1", "5", "6"), ("INICIAL", "-1", "5", "4")],
)
def test_movimiento_signo_segun_tipo(conexion: Connection, base: dict[str, int], tipo: str, cantidad: str, anterior: str, posterior: str) -> None:
    original = insertar(conexion, "movimiento_inventario", **movimiento(base, "ENTRADA", "5", "0", "5"))
    extra = {"movimiento_revertido_id": original} if tipo == "REVERSION" else {}
    rechaza(conexion, "movimiento_inventario", **extra, **movimiento(base, tipo, cantidad, anterior, posterior))


def test_ajuste_admite_ambos_signos(conexion: Connection, base: dict[str, int]) -> None:
    insertar(conexion, "movimiento_inventario", **movimiento(base, "AJUSTE", "-2", "10", "8"))
    insertar(conexion, "movimiento_inventario", **movimiento(base, "AJUSTE", "3", "8", "11"))


def test_movimiento_no_se_revierte_dos_veces(conexion: Connection, base: dict[str, int]) -> None:
    original = insertar(conexion, "movimiento_inventario", **movimiento(base, "ENTRADA", "10", "0", "10"))
    insertar(conexion, "movimiento_inventario", movimiento_revertido_id=original, **movimiento(base, "REVERSION", "-10", "10", "0"))
    rechaza(conexion, "movimiento_inventario", movimiento_revertido_id=original, **movimiento(base, "REVERSION", "-10", "10", "0"))


@pytest.mark.parametrize("tipo, cantidad, anterior, posterior", [("SALIDA", "-1", "5", "4"), ("AJUSTE", "1", "5", "6")])
@pytest.mark.parametrize("motivo", [None, "", "   "])
def test_salidas_y_ajustes_exigen_motivo(conexion: Connection, base: dict[str, int], tipo: str, cantidad: str, anterior: str, posterior: str, motivo: str | None) -> None:
    rechaza(conexion, "movimiento_inventario", **movimiento(base, tipo, cantidad, anterior, posterior, motivo=motivo))


def test_reversion_exige_movimiento_de_referencia(conexion: Connection, base: dict[str, int]) -> None:
    rechaza(conexion, "movimiento_inventario", **movimiento(base, "REVERSION", "-10", "10", "0"))


def test_solo_una_reversion_puede_referenciar_movimientos(conexion: Connection, base: dict[str, int]) -> None:
    original = insertar(conexion, "movimiento_inventario", **movimiento(base, "ENTRADA", "10", "0", "10"))
    rechaza(conexion, "movimiento_inventario", movimiento_revertido_id=original, **movimiento(base, "SALIDA", "-1", "10", "9"))


# ---------- historial_costo y auditoría ----------

def test_historial_costo_tipo_y_no_negatividad(conexion: Connection, base: dict[str, int]) -> None:
    insertar(conexion, "historial_costo", producto_id=base["producto"], costo_nuevo=Decimal("0"), moneda="USD", tipo="PROMOCIONAL")
    rechaza(conexion, "historial_costo", producto_id=base["producto"], costo_nuevo=Decimal("-1"), moneda="USD", tipo="NORMAL")


def test_auditoria_requiere_actor_existente(conexion: Connection) -> None:
    rechaza(conexion, "auditoria", actor_id=999999, accion="AJUSTE", entidad="producto", entidad_id=1)
