"""Regla única del estado de existencias (PRD §6.3, RN-21 a RN-25).

`reorden.estado_de` (Python) y `reorden.condicion` (SQL, para los filtros de RF-16) deben
expresar exactamente la misma tabla. Aquí se prueban los límites de cada una y se comparan
entre sí contra PostgreSQL real."""

from decimal import Decimal

import pytest
from sqlalchemy import Engine, insert, select
from sqlalchemy.orm import Session

from app.models.enums import EstadoExistencias
from app.models.producto import Producto
from app.models.unidad_medida import UnidadMedida
from app.services import reorden
from tests.utilidades_api import bd  # noqa: F401  (fixture reutilizado)

D = Decimal
AGOTADO = EstadoExistencias.AGOTADO
REABASTECER = EstadoExistencias.REABASTECER
DISPONIBLE = EstadoExistencias.DISPONIBLE
INACTIVO = EstadoExistencias.INACTIVO

# (existencias, punto de reorden, activo, estado esperado): todos los límites de la tabla.
CASOS = [
    (D("0"), D("20"), True, AGOTADO),
    (D("0"), D("0"), True, AGOTADO),  # punto 0: con 0 existencias sigue agotado
    (D("0.0001"), D("20"), True, REABASTECER),  # apenas por encima de cero
    (D("19.9999"), D("20"), True, REABASTECER),
    (D("20"), D("20"), True, REABASTECER),  # = punto de reorden: todavía reabastecer
    (D("20.0001"), D("20"), True, DISPONIBLE),  # apenas por encima del punto
    (D("21"), D("20"), True, DISPONIBLE),
    (D("0.0001"), D("0"), True, DISPONIBLE),  # punto 0: cualquier existencia es suficiente
    (D("5"), D("0"), True, DISPONIBLE),
    (D("0"), D("20"), False, INACTIVO),  # inactivo manda sobre cualquier cantidad
    (D("10"), D("20"), False, INACTIVO),
    (D("20"), D("20"), False, INACTIVO),
    (D("50"), D("20"), False, INACTIVO),
]


@pytest.mark.parametrize(("existencias", "punto", "activo", "esperado"), CASOS)
def test_estado_de_respeta_los_limites_de_la_tabla(
    existencias: Decimal, punto: Decimal, activo: bool, esperado: EstadoExistencias
) -> None:
    assert reorden.estado_de(existencias, punto, activo) is esperado


def test_ejemplo_del_prd_cemento() -> None:
    """PRD §6.3: 15/20 advierte, 65/20 resuelve, 20/20 vuelve a advertir y 0 es crítica."""
    punto = D("20")
    assert reorden.estado_de(D("15"), punto, True) is REABASTECER
    assert reorden.estado_de(D("65"), punto, True) is DISPONIBLE
    assert reorden.estado_de(D("20"), punto, True) is REABASTECER
    assert reorden.estado_de(D("0"), punto, True) is AGOTADO


@pytest.mark.parametrize(
    ("estado", "requiere"),
    [(AGOTADO, True), (REABASTECER, True), (DISPONIBLE, False), (INACTIVO, False)],
)
def test_requiere_atencion_solo_en_agotado_y_reabastecer(estado: EstadoExistencias, requiere: bool) -> None:
    assert reorden.requiere_atencion(estado) is requiere


def test_condicion_sql_coincide_con_estado_de_en_postgresql(bd: Session, motor: Engine) -> None:  # noqa: F811
    """Los filtros por estado (SQL) devuelven exactamente los productos que `estado_de`
    clasifica en ese estado, y cada producto cae en un único estado."""
    with motor.begin() as con:
        unidad = con.execute(
            insert(UnidadMedida).values(nombre="Unidad", abreviatura="und").returning(UnidadMedida.id)
        ).scalar_one()
        for i, (existencias, punto, activo, _) in enumerate(CASOS):
            con.execute(
                insert(Producto).values(
                    codigo_interno=f"R-{i:02d}",
                    nombre=f"Producto {i}",
                    unidad_base_id=unidad,
                    existencias=existencias,
                    punto_reorden=punto,
                    activo=activo,
                )
            )

    productos = list(bd.scalars(select(Producto)))
    assert len(productos) == len(CASOS)
    esperados_por_codigo = {f"R-{i:02d}": caso[3] for i, caso in enumerate(CASOS)}

    vistos: list[int] = []
    for estado in EstadoExistencias:
        por_sql = set(bd.scalars(select(Producto.id).where(reorden.condicion(estado))))
        por_python = {p.id for p in productos if reorden.estado_de_producto(p) is estado}
        assert por_sql == por_python, f"{estado.value}: SQL {sorted(por_sql)} != Python {sorted(por_python)}"
        assert por_python == {p.id for p in productos if esperados_por_codigo[p.codigo_interno] is estado}
        vistos.extend(por_sql)
    # Partición: cada producto aparece en exactamente un estado.
    assert sorted(vistos) == sorted(p.id for p in productos)


def test_condicion_con_alerta_son_los_activos_que_requieren_atencion(
    bd: Session, motor: Engine
) -> None:  # noqa: F811
    """RF-08, RN-23, RN-24: la campana selecciona exactamente los productos cuyo estado
    `requiere_atencion`, y ningún producto desactivado (CP-16)."""
    with motor.begin() as con:
        unidad = con.execute(
            insert(UnidadMedida).values(nombre="Unidad", abreviatura="und").returning(UnidadMedida.id)
        ).scalar_one()
        for i, (existencias, punto, activo, _) in enumerate(CASOS):
            con.execute(
                insert(Producto).values(
                    codigo_interno=f"C-{i:02d}",
                    nombre=f"Producto {i}",
                    unidad_base_id=unidad,
                    existencias=existencias,
                    punto_reorden=punto,
                    activo=activo,
                )
            )

    productos = list(bd.scalars(select(Producto)))
    con_alerta = set(bd.scalars(select(Producto.id).where(reorden.condicion_con_alerta())))
    esperados = {
        p.id for p in productos if reorden.requiere_atencion(reorden.estado_de_producto(p))
    }

    assert con_alerta == esperados
    assert con_alerta, "los casos de prueba incluyen productos con alerta"
    # Ningún inactivo entra, cualesquiera que sean sus existencias (RN-24).
    assert all(p.activo for p in productos if p.id in con_alerta)


def test_deficit_relativo_mide_lo_que_falta_para_el_punto_de_reorden(
    bd: Session, motor: Engine
) -> None:  # noqa: F811
    """RF-06: 1 cuando no hay nada, 0 cuando el umbral está cubierto, y entre medias la
    fracción que falta. Es lo que decide a quién se mira primero."""
    # (existencias, punto de reorden, déficit relativo esperado)
    esperados = [
        (D("0"), D("20"), D(1)),
        (D("5"), D("20"), D("0.75")),
        (D("10"), D("20"), D("0.5")),
        (D("20"), D("20"), D(0)),
        (D("50"), D("20"), D("-1.5")),  # por encima del umbral: sobra, no falta
        (D("0"), D("0"), D(1)),  # agotado sin umbral: le falta todo lo que hay, que es nada
        (D("5"), D("0"), D(0)),  # sin umbral y con existencias: nada que reponer
    ]
    with motor.begin() as con:
        unidad = con.execute(
            insert(UnidadMedida).values(nombre="Unidad", abreviatura="und").returning(UnidadMedida.id)
        ).scalar_one()
        for i, (existencias, punto, _) in enumerate(esperados):
            con.execute(
                insert(Producto).values(
                    codigo_interno=f"F-{i:02d}",
                    nombre=f"Producto {i}",
                    unidad_base_id=unidad,
                    existencias=existencias,
                    punto_reorden=punto,
                )
            )

    filas = bd.execute(
        select(Producto.codigo_interno, reorden.deficit_relativo()).order_by(Producto.codigo_interno)
    ).all()

    calculados = {codigo: valor for codigo, valor in filas}
    for i, (_, _, esperado) in enumerate(esperados):
        assert calculados[f"F-{i:02d}"] == esperado, f"F-{i:02d}"


def test_orden_de_atencion_sql_sigue_el_estado_de_cada_producto(bd: Session, motor: Engine) -> None:  # noqa: F811
    """Ordenar por estado (SQL) da la posición de `estado_de` en `ORDEN_DE_ATENCION`: agotado,
    por reabastecer, disponible e inactivo, también en los límites del punto de reorden."""
    with motor.begin() as con:
        unidad = con.execute(
            insert(UnidadMedida).values(nombre="Unidad", abreviatura="und").returning(UnidadMedida.id)
        ).scalar_one()
        for i, (existencias, punto, activo, _) in enumerate(CASOS):
            con.execute(
                insert(Producto).values(
                    codigo_interno=f"O-{i:02d}",
                    nombre=f"Producto {i}",
                    unidad_base_id=unidad,
                    existencias=existencias,
                    punto_reorden=punto,
                    activo=activo,
                )
            )

    filas = bd.execute(select(Producto, reorden.orden_de_atencion())).all()
    assert len(filas) == len(CASOS)
    for producto, posicion in filas:
        assert posicion == reorden.ORDEN_DE_ATENCION.index(reorden.estado_de_producto(producto))
    assert reorden.ORDEN_DE_ATENCION == (AGOTADO, REABASTECER, DISPONIBLE, INACTIVO)
