"""Servicio de costos: cálculo, comparación e historial (RN-11 a RN-19, RF-40 a RF-43).

Los casos CP-08, CP-09, CP-10 y CP-11 del PRD §14 se comprueban aquí sobre el cálculo, y
en `test_confirmacion_api.py` de extremo a extremo sobre PostgreSQL."""

from decimal import Decimal

import pytest
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.models.enums import EstadoCosto, TipoCosto
from app.models.producto import Producto
from app.services import catalogos, costos, productos
from tests.utilidades_api import bd, id_actor, vaciar_tablas  # noqa: F401  (fixture reutilizado)

D = Decimal


def test_una_promocion_conserva_el_costo_real_sin_variacion_habitual() -> None:
    variacion = costos.comparar(D("12"), D("8"), tipo=TipoCosto.PROMOCIONAL)
    assert variacion.costo_anterior == D("12")
    assert variacion.costo_nuevo == D("8")
    assert variacion.sentido == "PROMOCIONAL"
    assert variacion.diferencia is None
    assert variacion.porcentaje is None


def test_totales_manual_calcula_subtotal_impuesto_y_total_con_decimales():
    resultado = costos.totales_manual([(D('5'), D('10'), None), (D('2'), D('25'), D('10'))])
    assert resultado == costos.Totales(D('90.00'), D('6.30'), D('96.30'))
    assert costos.totales_manual([(D('1'), D('0.50'), None)]).impuesto == D('0.04')
    assert costos.totales_manual([]).total == D('0.00')


@pytest.mark.parametrize(
    ("base", "base_leida", "impuesto_leido", "esperado"),
    [
        ("616.50", "616.50", "43.15", "43.15"),  # sin cambios: el centavo del proveedor
        ("322.50", "616.50", "43.15", "22.58"),  # cambió: 7 %
        ("100.00", "200.00", "0.00", "0.00"),  # exenta
        ("100.00", "200.00", "7.00", "3.50"),  # exenta en parte: misma proporción
        ("100.00", "100.00", "70.00", "70.00"),  # dato explícito: la validación señala inconsistencias, no lo sustituye
        ("100.00", None, None, "7.00"),
    ],
)
def test_el_impuesto_respeta_lo_que_la_factura_justifica(base, base_leida, impuesto_leido, esperado):
    calculado = costos.impuesto_de(
        D(base),
        base_leida=D(base_leida) if base_leida else None,
        impuesto_leido=D(impuesto_leido) if impuesto_leido else None,
    )
    assert calculado == D(esperado)


def test_totales_manual_no_inventa_importes_si_faltan_datos():
    assert costos.totales_manual([(D('1'), None, None)]).total is None
    assert costos.totales_manual([(D('1'), D('5'), D('6'))]).total is None


# --- Conversión de unidades (RN-05, CP-11) -------------------------------------------


def test_dos_cajas_de_doce_son_veinticuatro_unidades() -> None:
    """CP-11: tras validar la conversión, la entrada son 24 unidades base, no 2."""
    assert costos.unidades_base(D("2"), D("12")) == D("24.0000")


def test_el_factor_admite_decimales() -> None:
    """Media caja de 12 son 6 unidades: el factor no tiene que ser entero."""
    assert costos.unidades_base(D("0.5"), D("12")) == D("6.0000")


# --- Costo neto unitario (RN-12) -----------------------------------------------------


def test_el_costo_neto_descuenta_y_reparte_entre_las_unidades_base() -> None:
    """Una caja de 12 a 24.00 con 2.00 de descuento deja 22.00 / 12 por unidad."""
    neto = costos.costo_neto_unitario(
        cantidad=D("1"), costo_unitario=D("24.00"), descuento=D("2.00"), factor_conversion=D("12")
    )
    assert neto == D("1.8333")


def test_sin_descuento_el_costo_neto_es_el_costo_unitario_en_unidad_base() -> None:
    neto = costos.costo_neto_unitario(
        cantidad=D("40"), costo_unitario=D("9.00"), descuento=None, factor_conversion=D("1")
    )
    assert neto == D("9.0000")


def test_una_bonificacion_puede_costar_cero() -> None:
    """RN-14: una unidad bonificada tiene costo cero cuando la persona lo confirma."""
    neto = costos.costo_neto_unitario(
        cantidad=D("5"), costo_unitario=D("0"), descuento=None, factor_conversion=D("1")
    )
    assert neto == D("0.0000")


@pytest.mark.parametrize(
    "cantidad, costo, factor",
    [(None, D("9"), D("1")), (D("1"), None, D("1")), (D("1"), D("9"), None), (D("0"), D("9"), D("1"))],
)
def test_sin_los_tres_datos_no_hay_costo_que_calcular(
    cantidad: Decimal | None, costo: Decimal | None, factor: Decimal | None
) -> None:
    """Un dato ausente no se sustituye por cero: no hay costo (PRD §8.1)."""
    with pytest.raises(costos.DatosInsuficientes):
        costos.costo_neto_unitario(
            cantidad=cantidad, costo_unitario=costo, descuento=None, factor_conversion=factor
        )


def test_un_descuento_mayor_que_el_importe_no_produce_un_costo_negativo() -> None:
    with pytest.raises(costos.CostoNegativo):
        costos.costo_neto_unitario(
            cantidad=D("1"), costo_unitario=D("10.00"), descuento=D("12.00"), factor_conversion=D("1")
        )


# --- Comparación (RN-13, RF-40) ------------------------------------------------------


def test_de_diez_a_doce_son_dos_y_veinte_por_ciento() -> None:
    """CP-08: costo habitual 10, nuevo costo normal 12 → aumento de 2 y 20 %."""
    variacion = costos.comparar(D("10.0000"), D("12.0000"))
    assert variacion.diferencia == D("2.0000")
    assert variacion.porcentaje == D("20.00")
    assert variacion.sentido == "AUMENTO"


def test_una_bajada_se_informa_con_signo_negativo() -> None:
    variacion = costos.comparar(D("12.0000"), D("9.0000"))
    assert variacion.diferencia == D("-3.0000")
    assert variacion.porcentaje == D("-25.00")
    assert variacion.sentido == "DISMINUCION"


def test_el_mismo_costo_no_es_un_cambio() -> None:
    variacion = costos.comparar(D("9.0000"), D("9.0000"))
    assert variacion.diferencia == D("0.0000")
    assert variacion.porcentaje == D("0.00")
    assert variacion.sentido == "IGUAL"


def test_sin_costo_anterior_no_hay_porcentaje_ni_diferencia() -> None:
    """CP-10: un producto sin costo anterior no «aumenta» nada; el porcentaje es N/D."""
    variacion = costos.comparar(None, D("12.0000"))
    assert variacion.diferencia is None
    assert variacion.porcentaje is None
    assert variacion.sentido == "SIN_REFERENCIA"


def test_con_costo_anterior_cero_el_porcentaje_es_no_disponible() -> None:
    """RN-13: dividir por cero no da infinito; da N/D. La diferencia sí se puede mostrar."""
    variacion = costos.comparar(D("0.0000"), D("5.0000"))
    assert variacion.diferencia == D("5.0000")
    assert variacion.porcentaje is None


# --- Registro en el historial (RN-14, RN-15, RF-42, RF-43) ---------------------------


def _producto(bd: Session, motor: Engine) -> Producto:
    """Producto recién creado, sin costo habitual y con sus existencias en cero."""
    unidad = catalogos.crear_unidad(bd, "Saco", "sco", id_actor(motor))
    return productos.crear(
        bd,
        id_actor(motor),
        codigo_interno="P-001",
        nombre="Cemento gris",
        unidad_base_id=unidad.id,
    )


def test_el_primer_costo_normal_establece_el_habitual(bd: Session, motor: Engine) -> None:
    """RN-15: el primer costo normal confirmado es el costo habitual."""
    producto = _producto(bd, motor)
    assert producto.costo_habitual is None

    costos.registrar(
        bd,
        producto,
        costo_nuevo=D("9.0000"),
        tipo=TipoCosto.NORMAL,
        proveedor_id=None,
        entrada_detalle_id=None,
        actor_id=id_actor(motor),
    )
    bd.commit()

    assert producto.costo_habitual == D("9.0000")


def test_una_promocion_entra_en_el_historial_y_no_sustituye_al_habitual(
    bd: Session, motor: Engine
) -> None:
    """CP-09: habitual 12, costo promocional 8 → el historial registra 8 y el habitual
    sigue en 12 (RN-14)."""
    producto = _producto(bd, motor)
    actor = id_actor(motor)
    costos.registrar(
        bd,
        producto,
        costo_nuevo=D("12.0000"),
        tipo=TipoCosto.NORMAL,
        proveedor_id=None,
        entrada_detalle_id=None,
        actor_id=actor,
    )
    registro = costos.registrar(
        bd,
        producto,
        costo_nuevo=D("8.0000"),
        tipo=TipoCosto.PROMOCIONAL,
        proveedor_id=None,
        entrada_detalle_id=None,
        actor_id=actor,
    )
    bd.commit()

    assert producto.costo_habitual == D("12.0000")
    assert registro.costo_nuevo == D("8.0000")
    assert registro.tipo is TipoCosto.PROMOCIONAL
    assert registro.estado is EstadoCosto.VIGENTE

    historial, total = costos.historial(bd, producto.id)
    assert total == 2
    assert [h.costo_nuevo for h in historial] == [D("8.0000"), D("12.0000")]


def test_el_historial_guarda_el_costo_anterior_de_cada_compra(bd: Session, motor: Engine) -> None:
    """RF-43: cada registro conserva de qué costo venía, para explicar la variación."""
    producto = _producto(bd, motor)
    actor = id_actor(motor)
    primero = costos.registrar(
        bd, producto, costo_nuevo=D("10.0000"), tipo=TipoCosto.NORMAL,
        proveedor_id=None, entrada_detalle_id=None, actor_id=actor,
    )
    segundo = costos.registrar(
        bd, producto, costo_nuevo=D("12.0000"), tipo=TipoCosto.NORMAL,
        proveedor_id=None, entrada_detalle_id=None, actor_id=actor,
    )
    bd.commit()

    assert primero.costo_anterior is None
    assert segundo.costo_anterior == D("10.0000")
    assert producto.costo_habitual == D("12.0000")


def test_la_variacion_de_una_linea_usa_el_costo_habitual_del_producto(
    bd: Session, motor: Engine
) -> None:
    """RF-32: lo que se previsualiza antes de confirmar sale del mismo cálculo que se
    registrará."""
    producto = _producto(bd, motor)
    costos.registrar(
        bd, producto, costo_nuevo=D("10.0000"), tipo=TipoCosto.NORMAL,
        proveedor_id=None, entrada_detalle_id=None, actor_id=id_actor(motor),
    )
    bd.commit()

    variacion = costos.variacion_de_linea(
        producto,
        cantidad=D("1"),
        costo_unitario=D("144.00"),
        descuento=None,
        factor_conversion=D("12"),
    )

    assert variacion is not None
    assert variacion.costo_nuevo == D("12.0000")
    assert variacion.porcentaje == D("20.00")


def test_una_linea_incompleta_no_tiene_variacion_que_mostrar(
    bd: Session, motor: Engine
) -> None:
    producto = _producto(bd, motor)
    bd.commit()

    assert (
        costos.variacion_de_linea(
            producto, cantidad=None, costo_unitario=D("9"), descuento=None, factor_conversion=D("1")
        )
        is None
    )
