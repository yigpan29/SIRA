"""Servicio único de inventario (RF-12, RF-13, RN-02 a RN-05; CP-12, CP-13, CP-15, CP-22).

Contra PostgreSQL real. Combina pruebas del servicio (sesiones propias, hilos) y de la API
(`POST /productos/{id}/movimientos`). En todas se comprueba que el libro mayor
`movimiento_inventario` y el valor derivado `producto.existencias` coinciden."""

import threading
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.db.session import abrir_sesion
from app.models.enums import EstadoExistencias, TipoMovimiento
from app.services import auditoria, catalogos, inventario, productos
from tests.utilidades_api import (  # noqa: F401  (fixtures reutilizados)
    ajuste,
    api,
    bd,
    crear_producto,
    crear_unidad,
    escalar,
    filas,
    id_actor,
    reconciliar,
    salida,
)

D = Decimal


# ---------- utilidades ----------


def _producto_servicio(bd: Session, actor: int, existencias: str = "0", punto: str = "0") -> int:
    """Alta por el servicio de productos (con su movimiento inicial, si corresponde)."""
    unidad = catalogos.crear_unidad(bd, "Unidad", "und", actor)
    producto = productos.crear(
        bd,
        actor,
        codigo_interno="P-001",
        nombre="Cemento gris 42,5 kg",
        unidad_base_id=unidad.id,
        punto_reorden=D(punto),
        existencias_iniciales=D(existencias),
    )
    return producto.id


def _estado(motor: Engine, producto_id: int) -> dict[str, Any]:
    """Foto de todo lo que una operación rechazada no debe cambiar."""
    return {
        "producto": filas(motor, "SELECT * FROM producto WHERE id = :id", id=producto_id)[0],
        "movimientos": filas(motor, "SELECT * FROM movimiento_inventario ORDER BY id"),
        "auditoria": filas(motor, "SELECT * FROM auditoria ORDER BY id"),
    }


def _contiene_float(valor: Any) -> bool:
    if isinstance(valor, float):
        return True
    if isinstance(valor, dict):
        return any(_contiene_float(v) for v in valor.values())
    if isinstance(valor, list):
        return any(_contiene_float(v) for v in valor)
    return False


def _auditoria(motor: Engine, accion: str) -> list[dict[str, Any]]:
    return filas(motor, "SELECT * FROM auditoria WHERE accion = :accion ORDER BY id", accion=accion)


def _movimientos(motor: Engine, producto_id: int) -> list[dict[str, Any]]:
    return filas(
        motor, "SELECT * FROM movimiento_inventario WHERE producto_id = :id ORDER BY id", id=producto_id
    )


# ---------- RF-12: existencias iniciales ----------


def test_existencias_iniciales_generan_un_movimiento_inicial(api: TestClient, motor: Engine) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="12.5", punto_reorden="5")
    assert producto["existencias"] == "12.5000"
    assert producto["estado_existencias"] == "DISPONIBLE"

    [movimiento] = _movimientos(motor, producto["id"])
    assert movimiento["tipo"] == TipoMovimiento.INICIAL.value
    assert movimiento["cantidad"] == D("12.5")
    assert (movimiento["existencias_anterior"], movimiento["existencias_posterior"]) == (D(0), D("12.5"))
    assert movimiento["motivo"] is None

    [evento] = _auditoria(motor, auditoria.EXISTENCIAS_INICIALES)
    assert evento["entidad_id"] == producto["id"]
    assert evento["actor_id"] == id_actor(motor)
    assert evento["valores_anteriores"] == {"existencias": "0"}
    assert evento["valores_posteriores"]["existencias"] == "12.5000"
    assert evento["valores_posteriores"]["movimiento_id"] == movimiento["id"]
    reconciliar(motor, producto["id"])


def test_existencias_iniciales_cero_no_generan_movimiento(api: TestClient, motor: Engine) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api))
    assert producto["existencias"] == "0.0000"
    assert producto["estado_existencias"] == "AGOTADO"
    assert _movimientos(motor, producto["id"]) == []
    assert _auditoria(motor, auditoria.EXISTENCIAS_INICIALES) == []
    assert len(_auditoria(motor, auditoria.PRODUCTO_CREADO)) == 1


def test_existencias_iniciales_negativas_se_rechazan_sin_crear_nada(api: TestClient, motor: Engine) -> None:  # noqa: F811
    unidad = crear_unidad(api)
    respuesta = api.post(
        "/api/v1/productos",
        json={"codigo_interno": "P-001", "nombre": "X", "unidad_base_id": unidad, "existencias_iniciales": "-1"},
    )
    assert respuesta.status_code == 422
    assert escalar(motor, "SELECT count(*) FROM producto") == 0
    assert escalar(motor, "SELECT count(*) FROM movimiento_inventario") == 0


# ---------- RF-13: salidas y ajustes ----------


def test_salida_actualiza_existencias_y_registra_motivo_movimiento_y_auditoria(
    api: TestClient, motor: Engine  # noqa: F811
) -> None:
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="21", punto_reorden="20")
    respuesta = salida(api, producto["id"], "1.5", motivo="  Consumo en obra Las Lomas  ")
    assert respuesta.status_code == 201, respuesta.text
    cuerpo = respuesta.json()
    assert cuerpo["tipo"] == "SALIDA"
    assert cuerpo["cantidad"] == "-1.5000"
    assert (cuerpo["existencias_anterior"], cuerpo["existencias_posterior"]) == ("21.0000", "19.5000")
    assert cuerpo["estado_existencias"] == "REABASTECER"

    movimiento = _movimientos(motor, producto["id"])[-1]
    assert movimiento["id"] == cuerpo["movimiento_id"]
    assert movimiento["cantidad"] == D("-1.5")
    assert movimiento["motivo"] == "Consumo en obra Las Lomas"
    assert escalar(motor, "SELECT existencias FROM producto WHERE id = :id", id=producto["id"]) == D("19.5")

    [evento] = _auditoria(motor, auditoria.SALIDA_REGISTRADA)
    assert evento["actor_id"] == id_actor(motor)
    assert evento["entidad"] == "producto" and evento["entidad_id"] == producto["id"]
    assert evento["valores_anteriores"] == {"existencias": "21.0000"}
    assert evento["valores_posteriores"] == {
        "existencias": "19.5000",
        "movimiento_id": movimiento["id"],
        "tipo": "SALIDA",
        "cantidad": "-1.5000",
        "motivo": "Consumo en obra Las Lomas",
    }
    reconciliar(motor, producto["id"])


@pytest.mark.parametrize(
    ("conteo", "diferencia", "posterior"),
    [("14", "-6", "14.0000"), ("25.25", "5.25", "25.2500"), ("20", "0", "20.0000"), ("0", "-20", "0.0000")],
    ids=["hacia_abajo", "hacia_arriba", "conteo_igual", "a_cero"],
)
def test_ajuste_registra_la_diferencia_del_conteo_fisico(
    api: TestClient, motor: Engine, conteo: str, diferencia: str, posterior: str  # noqa: F811
) -> None:
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="20")
    respuesta = ajuste(api, producto["id"], conteo, motivo="Conteo físico de diciembre")
    assert respuesta.status_code == 201, respuesta.text
    cuerpo = respuesta.json()
    assert cuerpo["tipo"] == "AJUSTE"
    assert D(cuerpo["cantidad"]) == D(diferencia)
    assert cuerpo["existencias_posterior"] == posterior

    movimiento = _movimientos(motor, producto["id"])[-1]
    assert movimiento["tipo"] == "AJUSTE"
    assert movimiento["cantidad"] == D(diferencia)
    assert movimiento["motivo"] == "Conteo físico de diciembre"
    assert len(_auditoria(motor, auditoria.AJUSTE_REGISTRADO)) == 1
    reconciliar(motor, producto["id"])


def test_cp22_la_auditoria_del_ajuste_registra_actor_fecha_motivo_y_valores(
    api: TestClient, motor: Engine  # noqa: F811
) -> None:
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="8")
    assert ajuste(api, producto["id"], "10", motivo="Se encontraron 2 sacos").status_code == 201
    [evento] = _auditoria(motor, auditoria.AJUSTE_REGISTRADO)
    assert evento["actor_id"] == id_actor(motor)
    assert evento["fecha"] is not None
    assert evento["valores_anteriores"] == {"existencias": "8.0000"}
    assert evento["valores_posteriores"]["existencias"] == "10.0000"
    assert evento["valores_posteriores"]["cantidad"] == "2.0000"
    assert evento["valores_posteriores"]["motivo"] == "Se encontraron 2 sacos"
    assert not _contiene_float(evento["valores_anteriores"])
    assert not _contiene_float(evento["valores_posteriores"])


# ---------- CP-12, CP-13, CP-15 ----------


def test_cp12_stock_21_umbral_20_salida_1_queda_en_reabastecer(api: TestClient, motor: Engine) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="21", punto_reorden="20")
    assert producto["estado_existencias"] == "DISPONIBLE"
    respuesta = salida(api, producto["id"], "1")
    assert respuesta.status_code == 201
    assert respuesta.json()["estado_existencias"] == "REABASTECER"
    assert api.get(f"/api/v1/productos/{producto['id']}").json()["estado_existencias"] == "REABASTECER"
    reconciliar(motor, producto["id"])


def test_cp13_stock_20_umbral_20_salida_20_queda_agotado(api: TestClient, motor: Engine) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="20", punto_reorden="20")
    assert producto["estado_existencias"] == "REABASTECER"
    respuesta = salida(api, producto["id"], "20")
    assert respuesta.status_code == 201
    assert respuesta.json()["existencias_posterior"] == "0.0000"
    assert respuesta.json()["estado_existencias"] == "AGOTADO"
    reconciliar(motor, producto["id"])


@pytest.mark.parametrize("cantidad", ["10.0001", "11", "1000"])
def test_cp15_salida_mayor_que_las_existencias_se_rechaza_sin_cambios(
    api: TestClient, motor: Engine, cantidad: str  # noqa: F811
) -> None:
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="10")
    antes = _estado(motor, producto["id"])
    respuesta = salida(api, producto["id"], cantidad)
    assert respuesta.status_code == 409
    assert respuesta.json() == {
        "detail": "La salida supera las existencias registradas (10). No se aplicó ningún cambio."
    }
    assert _estado(motor, producto["id"]) == antes
    reconciliar(motor, producto["id"])


def test_cp15_en_el_servicio_la_salida_excesiva_lanza_existencias_insuficientes(
    bd: Session, motor: Engine  # noqa: F811
) -> None:
    actor = id_actor(motor)
    producto_id = _producto_servicio(bd, actor, existencias="3")
    antes = _estado(motor, producto_id)
    with pytest.raises(inventario.ExistenciasInsuficientes) as error:
        inventario.registrar_salida(bd, producto_id, D("3.0001"), "Salida excesiva", actor)
    assert error.value.disponibles == D(3)
    bd.rollback()
    assert _estado(motor, producto_id) == antes


def test_salida_exacta_deja_el_producto_en_cero(api: TestClient, motor: Engine) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="7.25")
    assert salida(api, producto["id"], "7.25").status_code == 201
    assert escalar(motor, "SELECT existencias FROM producto WHERE id = :id", id=producto["id"]) == D(0)
    assert salida(api, producto["id"], "0.0001").status_code == 409
    reconciliar(motor, producto["id"])


# ---------- validaciones del movimiento ----------


@pytest.mark.parametrize(
    "cuerpo",
    [
        {"tipo": "SALIDA", "cantidad": "0", "motivo": "Consumo"},
        {"tipo": "SALIDA", "cantidad": "-1", "motivo": "Consumo"},
        {"tipo": "SALIDA", "cantidad": "1.00001", "motivo": "Consumo"},
        {"tipo": "SALIDA", "cantidad": "1"},
        {"tipo": "SALIDA", "cantidad": "1", "motivo": "  "},
        {"tipo": "SALIDA", "cantidad": "1", "motivo": "ab"},
        {"tipo": "SALIDA", "cantidad": "1", "motivo": "Consumo", "conteo_fisico": "3"},
        {"tipo": "AJUSTE", "conteo_fisico": "-1", "motivo": "Conteo"},
        {"tipo": "AJUSTE", "cantidad": "1", "motivo": "Conteo"},
        {"tipo": "INICIAL", "cantidad": "1", "motivo": "Conteo"},
        {"tipo": "ENTRADA", "cantidad": "1", "motivo": "Conteo"},
        {"cantidad": "1", "motivo": "Consumo"},
    ],
    ids=[
        "salida_cero",
        "salida_negativa",
        "salida_cinco_decimales",
        "sin_motivo",
        "motivo_en_blanco",
        "motivo_corto",
        "campo_ajeno",
        "conteo_negativo",
        "ajuste_sin_conteo",
        "tipo_inicial",
        "tipo_entrada",
        "sin_tipo",
    ],
)
def test_movimientos_invalidos_responden_422_sin_cambios(
    api: TestClient, motor: Engine, cuerpo: dict[str, str]  # noqa: F811
) -> None:
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="10")
    antes = _estado(motor, producto["id"])
    respuesta = api.post(f"/api/v1/productos/{producto['id']}/movimientos", json=cuerpo)
    assert respuesta.status_code == 422, respuesta.text
    assert respuesta.json()["detail"] == "Revisa los datos enviados."
    assert _estado(motor, producto["id"]) == antes


@pytest.mark.parametrize(
    ("cuerpo", "error"),
    [
        (
            {"tipo": "SALIDA", "cantidad": "-1", "motivo": "Consumo"},
            {"campo": "cantidad", "mensaje": "Debe ser mayor que 0."},
        ),
        (
            {"tipo": "AJUSTE", "conteo_fisico": "-1", "motivo": "Conteo"},
            {"campo": "conteo_fisico", "mensaje": "Debe ser mayor o igual que 0."},
        ),
    ],
    ids=["salida", "ajuste"],
)
def test_el_422_de_un_movimiento_solo_habla_del_tipo_enviado(
    api: TestClient, cuerpo: dict[str, str], error: dict[str, str]  # noqa: F811
) -> None:
    """El discriminador `tipo` elige el esquema: el 422 de una salida no mezcla los errores
    del ajuste, y el campo llega sin la etiqueta de la unión, como lo espera el formulario."""
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="10")
    respuesta = api.post(f"/api/v1/productos/{producto['id']}/movimientos", json=cuerpo)
    assert respuesta.status_code == 422, respuesta.text
    assert respuesta.json()["errores"] == [error]


def test_movimiento_de_producto_inexistente_responde_404(api: TestClient) -> None:  # noqa: F811
    assert salida(api, 999, "1").status_code == 404
    assert ajuste(api, 999, "1").json() == {"detail": "El producto no existe."}


def test_producto_inactivo_no_admite_salidas_ni_ajustes(api: TestClient, motor: Engine) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="10")
    assert api.patch(f"/api/v1/productos/{producto['id']}", json={"activo": False}).status_code == 200
    antes = _estado(motor, producto["id"])
    for respuesta in (salida(api, producto["id"], "1"), ajuste(api, producto["id"], "4")):
        assert respuesta.status_code == 409
        assert respuesta.json() == {
            "detail": "El producto está desactivado. Reactívalo para registrar movimientos."
        }
    assert _estado(motor, producto["id"]) == antes

    assert api.patch(f"/api/v1/productos/{producto['id']}", json={"activo": True}).status_code == 200
    assert salida(api, producto["id"], "1").status_code == 201


# ---------- reconciliación (AGENTS §5) ----------


def test_reconciliacion_tras_una_secuencia_mixta(api: TestClient, motor: Engine) -> None:  # noqa: F811
    producto = crear_producto(api, crear_unidad(api), existencias_iniciales="100", punto_reorden="10")
    pid = producto["id"]
    operaciones = [
        (salida, "12.5", 201),
        (ajuste, "90", 201),  # +2.5
        (salida, "0.0001", 201),
        (salida, "200", 409),  # rechazada: no deja rastro
        (ajuste, "89.9999", 201),  # diferencia 0
        (salida, "89.9999", 201),
        (salida, "1", 409),
        (ajuste, "5", 201),
        (salida, "2", 201),
    ]
    for operacion, cantidad, esperado in operaciones:
        respuesta = operacion(api, pid, cantidad)
        assert respuesta.status_code == esperado, (operacion.__name__, cantidad, respuesta.text)
        reconciliar(motor, pid)

    assert escalar(motor, "SELECT existencias FROM producto WHERE id = :id", id=pid) == D(3)
    # 1 inicial + 7 operaciones aceptadas; las rechazadas no generan movimiento ni auditoría.
    assert len(_movimientos(motor, pid)) == 8
    eventos = escalar(
        motor,
        "SELECT count(*) FROM auditoria WHERE accion IN ('EXISTENCIAS_INICIALES', 'SALIDA_REGISTRADA', 'AJUSTE_REGISTRADO')",
    )
    assert eventos == 8
    # Los movimientos se listan del más reciente al más antiguo (RF-15).
    listado = api.get(f"/api/v1/productos/{pid}/movimientos", params={"por_pagina": 100}).json()
    assert [m["id"] for m in listado["elementos"]] == sorted((m["id"] for m in listado["elementos"]), reverse=True)


# ---------- concurrencia: SELECT ... FOR UPDATE ----------


def test_salidas_simultaneas_solo_aplican_las_que_caben(bd: Session, motor: Engine) -> None:  # noqa: F811
    """12 salidas de 1 a la vez sobre 5 existencias: pasan exactamente 5, el resto se
    rechaza, nunca hay existencias negativas y el libro mayor cuadra."""
    actor = id_actor(motor)
    producto_id = _producto_servicio(bd, actor, existencias="5")
    hilos_total = 12
    barrera = threading.Barrier(hilos_total)
    resultados: list[str] = []
    candado = threading.Lock()

    def retirar() -> None:
        barrera.wait()
        with abrir_sesion() as sesion:
            try:
                inventario.registrar_salida(sesion, producto_id, D(1), "Salida simultánea", actor)
                desenlace = "aceptada"
            except inventario.ExistenciasInsuficientes:
                desenlace = "rechazada"
            except Exception as error:  # noqa: BLE001  (se informa en la afirmación)
                desenlace = f"error: {error!r}"
        with candado:
            resultados.append(desenlace)

    hilos = [threading.Thread(target=retirar) for _ in range(hilos_total)]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(timeout=30)
    assert not any(hilo.is_alive() for hilo in hilos)

    assert sorted(resultados) == ["aceptada"] * 5 + ["rechazada"] * 7, resultados
    assert escalar(motor, "SELECT existencias FROM producto WHERE id = :id", id=producto_id) == D(0)
    assert len(_movimientos(motor, producto_id)) == 1 + 5
    assert len(_auditoria(motor, auditoria.SALIDA_REGISTRADA)) == 5
    reconciliar(motor, producto_id)


def test_una_salida_espera_al_bloqueo_de_otra_transaccion(bd: Session, motor: Engine) -> None:  # noqa: F811
    """Determinista: A bloquea la fila; B intenta una salida y debe esperar. Cuando A
    retira 3 y confirma, B parte de las existencias que dejó A (7), no de las que leyó
    antes (10). Sin `FOR UPDATE`, B terminaría sin esperar y se perdería una salida."""
    actor = id_actor(motor)
    producto_id = _producto_servicio(bd, actor, existencias="10")
    resultado: dict[str, Any] = {}

    def salida_b() -> None:
        with abrir_sesion() as sesion_b:
            try:
                resultado["b"] = inventario.registrar_salida(sesion_b, producto_id, D(1), "Salida B", actor)
            except Exception as error:  # noqa: BLE001
                resultado["error"] = error

    sesion_a = abrir_sesion()
    hilo = threading.Thread(target=salida_b)
    try:
        inventario.bloquear_producto(sesion_a, producto_id)
        hilo.start()
        hilo.join(timeout=1.0)
        assert hilo.is_alive(), "La salida B no esperó al bloqueo de la fila del producto"
        inventario.registrar_salida(sesion_a, producto_id, D(3), "Salida A", actor)  # confirma
        hilo.join(timeout=15)
        assert not hilo.is_alive()
    finally:
        sesion_a.rollback()
        sesion_a.close()
        hilo.join(timeout=15)

    assert "error" not in resultado, resultado.get("error")
    assert resultado["b"].existencias_anterior == D(7)
    assert resultado["b"].existencias_posterior == D(6)
    assert escalar(motor, "SELECT existencias FROM producto WHERE id = :id", id=producto_id) == D(6)
    reconciliar(motor, producto_id)


def test_el_cambio_de_unidad_espera_al_bloqueo_y_ve_el_movimiento_nuevo(
    bd: Session, motor: Engine  # noqa: F811
) -> None:
    """Determinista: A bloquea un producto sin movimientos; B intenta cambiarle la unidad y
    debe esperar. A registra un ajuste y confirma: B ya ve ese movimiento y se rechaza
    (RN-05). Sin el bloqueo en la edición, B cambiaría la unidad de un producto con
    existencias contadas en la unidad anterior."""
    actor = id_actor(motor)
    producto_id = _producto_servicio(bd, actor)
    otra_unidad = catalogos.crear_unidad(bd, "Saco", "sco", actor).id
    resultado: dict[str, Any] = {}

    def cambio_b() -> None:
        with abrir_sesion() as sesion_b:
            try:
                productos.actualizar(sesion_b, producto_id, {"unidad_base_id": otra_unidad}, actor)
                resultado["b"] = "cambiada"
            except Exception as error:  # noqa: BLE001
                resultado["error"] = error

    sesion_a = abrir_sesion()
    hilo = threading.Thread(target=cambio_b)
    try:
        inventario.bloquear_producto(sesion_a, producto_id)
        hilo.start()
        hilo.join(timeout=1.0)
        assert hilo.is_alive(), "El cambio de unidad no esperó al bloqueo de la fila del producto"
        inventario.registrar_ajuste(sesion_a, producto_id, D(5), "Conteo A", actor)  # confirma
        hilo.join(timeout=15)
        assert not hilo.is_alive()
    finally:
        sesion_a.rollback()
        sesion_a.close()
        hilo.join(timeout=15)

    assert isinstance(resultado.get("error"), productos.UnidadNoModificable), resultado
    assert escalar(motor, "SELECT unidad_base_id FROM producto WHERE id = :id", id=producto_id) != otra_unidad
    reconciliar(motor, producto_id)


# ---------- auditoría en la misma transacción ----------


def test_si_falla_la_auditoria_no_queda_movimiento_ni_cambio(
    bd: Session, motor: Engine, monkeypatch: pytest.MonkeyPatch  # noqa: F811
) -> None:
    actor = id_actor(motor)
    producto_id = _producto_servicio(bd, actor, existencias="10")
    antes = _estado(motor, producto_id)

    def falla(*_: Any, **__: Any) -> None:
        raise RuntimeError("fallo simulado al auditar")

    monkeypatch.setattr(auditoria, "registrar", falla)
    with pytest.raises(RuntimeError):
        inventario.registrar_salida(bd, producto_id, D(4), "Salida que no debe quedar", actor)
    bd.rollback()
    assert _estado(motor, producto_id) == antes


def test_asentar_no_confirma_si_se_revierte_no_queda_movimiento_ni_evento(
    bd: Session, motor: Engine  # noqa: F811
) -> None:
    actor = id_actor(motor)
    producto_id = _producto_servicio(bd, actor, existencias="10")
    antes = _estado(motor, producto_id)
    producto = inventario.bloquear_producto(bd, producto_id)
    inventario.asentar(
        bd,
        producto,
        tipo=TipoMovimiento.SALIDA,
        cantidad=D(-2),
        motivo="Operación que se revierte",
        actor_id=actor,
        accion=auditoria.SALIDA_REGISTRADA,
    )
    # Dentro de la transacción ya existen movimiento y evento; fuera, todavía no.
    assert _estado(motor, producto_id) == antes
    bd.rollback()
    assert _estado(motor, producto_id) == antes


def test_si_el_alta_falla_tras_auditar_no_queda_producto_ni_evento(bd: Session, motor: Engine) -> None:  # noqa: F811
    """El evento PRODUCTO_CREADO se escribe antes del movimiento inicial; si este falla,
    el evento tampoco queda (RF-12: no hay producto a medias)."""
    actor = id_actor(motor)
    unidad = catalogos.crear_unidad(bd, "Unidad", "und", actor)
    eventos_antes = escalar(motor, "SELECT count(*) FROM auditoria")
    with pytest.raises(inventario.CantidadNoPositiva):
        productos.crear(
            bd,
            actor,
            codigo_interno="P-001",
            nombre="Producto",
            unidad_base_id=unidad.id,
            existencias_iniciales=D(-1),
        )
    bd.rollback()
    assert escalar(motor, "SELECT count(*) FROM producto") == 0
    assert escalar(motor, "SELECT count(*) FROM auditoria") == eventos_antes


def test_el_resultado_trae_el_estado_recalculado(bd: Session, motor: Engine) -> None:  # noqa: F811
    actor = id_actor(motor)
    producto_id = _producto_servicio(bd, actor, existencias="5", punto="2")
    assert inventario.registrar_salida(bd, producto_id, D(3), "Salida", actor).estado_existencias is (
        EstadoExistencias.REABASTECER
    )
    assert inventario.registrar_ajuste(bd, producto_id, D(0), "Conteo", actor).estado_existencias is (
        EstadoExistencias.AGOTADO
    )
    reconciliar(motor, producto_id)
