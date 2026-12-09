"""Casos de seguridad de la autenticación detectados en la revisión (issue 03: RF-01, RF-02, RNF-02).

Contra PostgreSQL real. Reutiliza el cliente, el reloj sustituible y la cuenta sembrada de
`test_autenticacion_api`."""

import hashlib
import threading
from collections.abc import Iterator
from datetime import timedelta

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from sqlalchemy.orm import Session

from app.api.dependencias import NOMBRE_COOKIE, obtener_ahora, requerir_sesion
from app.api.errores import registrar_manejadores
from app.core.config import obtener_configuracion
from app.db.session import abrir_sesion
from app.main import app
from app.services import autenticacion
from app.services.autenticacion import (
    CredencialesInvalidas,
    DemasiadosIntentos,
    ParametrosSesion,
    SesionActiva,
    iniciar_sesion,
)
from tests.test_autenticacion_api import (  # noqa: F401  (fixtures reutilizados)
    CONTRASENA,
    IDENTIFICADOR,
    INICIO,
    Reloj,
    cliente,
    iniciar,
    reloj,
)

PARAMETROS = ParametrosSesion(
    inactividad=timedelta(minutes=30),
    duracion_maxima=timedelta(hours=8),
    intentos_maximos=5,
    ventana_intentos=timedelta(minutes=15),
)
IP = "10.0.0.1"
MENSAJE_CREDENCIALES = {"detail": "Usuario o contraseña incorrectos."}


def _atributos_cookie(cabecera: str) -> set[str]:
    """Atributos de un Set-Cookie (sin el par nombre=valor), en minúsculas y sin valor."""
    return {parte.strip().split("=", 1)[0].lower() for parte in cabecera.split(";")[1:]}


def _contar_intentos(motor: Engine) -> tuple[int, int]:
    with motor.connect() as con:
        fallidos, exitosos = con.execute(
            text("SELECT count(*) FILTER (WHERE NOT exitoso), count(*) FILTER (WHERE exitoso) FROM intento_inicio_sesion")
        ).one()
    return fallidos, exitosos


# ---------- 1. Atributo Secure de la cookie ----------


@pytest.mark.parametrize("segura", [True, False])
def test_la_cookie_lleva_secure_solo_si_se_configura(cliente: TestClient, segura: bool) -> None:
    configuracion = obtener_configuracion().model_copy(update={"sesion_cookie_segura": segura})
    app.dependency_overrides[obtener_configuracion] = lambda: configuracion
    respuesta = iniciar(cliente)
    assert respuesta.status_code == 200
    atributos = _atributos_cookie(respuesta.headers["set-cookie"])
    assert ("secure" in atributos) is segura
    assert {"httponly", "samesite", "path", "max-age"} <= atributos


# ---------- 2 y 3. Límite de intentos a nivel de servicio ----------


def test_intentos_simultaneos_no_superan_el_limite(cliente: TestClient, motor: Engine) -> None:
    hilos = 8
    barrera = threading.Barrier(hilos)
    resultados: list[str] = []
    candado = threading.Lock()

    def intentar() -> None:
        with abrir_sesion() as bd:
            barrera.wait()
            try:
                iniciar_sesion(bd, IDENTIFICADOR, "incorrecta", IP, INICIO, PARAMETROS)
                resultado = "exito"
            except CredencialesInvalidas:
                resultado = "credenciales"
            except DemasiadosIntentos:
                resultado = "bloqueado"
            except Exception as error:  # pragma: no cover - se reporta en la aserción
                resultado = f"error:{type(error).__name__}"
        with candado:
            resultados.append(resultado)

    trabajadores = [threading.Thread(target=intentar) for _ in range(hilos)]
    for trabajador in trabajadores:
        trabajador.start()
    for trabajador in trabajadores:
        trabajador.join(timeout=60)

    assert sorted(resultados) == ["bloqueado"] * 3 + ["credenciales"] * 5
    assert _contar_intentos(motor) == (5, 0)


def _fallar(bd: Session, identificador: str, ip: str) -> None:
    with pytest.raises(CredencialesInvalidas):
        iniciar_sesion(bd, identificador, "incorrecta", ip, INICIO, PARAMETROS)


def test_el_bloqueo_de_una_ip_no_afecta_a_otra(cliente: TestClient) -> None:
    with abrir_sesion() as bd:
        for _ in range(5):
            _fallar(bd, IDENTIFICADOR, IP)
        with pytest.raises(DemasiadosIntentos):
            iniciar_sesion(bd, IDENTIFICADOR, CONTRASENA, IP, INICIO, PARAMETROS)
        iniciada = iniciar_sesion(bd, IDENTIFICADOR, CONTRASENA, "10.0.0.2", INICIO, PARAMETROS)
        assert iniciada.identificador == IDENTIFICADOR
        # La otra IP sigue bloqueada.
        with pytest.raises(DemasiadosIntentos):
            iniciar_sesion(bd, IDENTIFICADOR, CONTRASENA, IP, INICIO, PARAMETROS)


def test_las_variantes_del_identificador_comparten_contador(cliente: TestClient) -> None:
    with abrir_sesion() as bd:
        for variante in ("admin", "ADMIN", "  Admin", "aDmIn  ", "\tadmin\n"):
            _fallar(bd, variante, IP)
        with pytest.raises(DemasiadosIntentos):
            iniciar_sesion(bd, " AdMiN ", CONTRASENA, IP, INICIO, PARAMETROS)


def test_identificadores_distintos_no_comparten_contador(cliente: TestClient) -> None:
    with abrir_sesion() as bd:
        for _ in range(5):
            _fallar(bd, "otra-persona", IP)
        assert iniciar_sesion(bd, IDENTIFICADOR, CONTRASENA, IP, INICIO, PARAMETROS).identificador == IDENTIFICADOR


# ---------- 4. Cuenta inactiva ----------


def _desactivar_cuenta(motor: Engine) -> None:
    with motor.begin() as con:
        con.execute(text("UPDATE cuenta_acceso SET activo = false"))


def test_cuenta_inactiva_responde_el_mismo_401_generico(cliente: TestClient, motor: Engine) -> None:
    _desactivar_cuenta(motor)
    respuesta = iniciar(cliente)
    assert respuesta.status_code == 401
    assert respuesta.json() == MENSAJE_CREDENCIALES
    assert "set-cookie" not in respuesta.headers
    with motor.connect() as con:
        assert con.execute(text("SELECT count(*) FROM sesion")).scalar_one() == 0


def test_desactivar_la_cuenta_invalida_la_sesion_abierta(cliente: TestClient, motor: Engine) -> None:
    assert iniciar(cliente).status_code == 200
    assert cliente.get("/api/v1/sesion").status_code == 200
    _desactivar_cuenta(motor)
    respuesta = cliente.get("/api/v1/sesion")
    assert respuesta.status_code == 401
    assert respuesta.json() == {"detail": "Tu sesión no es válida o expiró. Inicia sesión de nuevo."}


# ---------- 5 y 6. App de prueba con las dependencias y manejadores reales ----------


@pytest.fixture
def app_prueba(cliente: TestClient, reloj: Reloj) -> Iterator[FastAPI]:
    """App mínima con `registrar_manejadores`, una ruta privada con efectos y una que falla."""
    prueba = FastAPI()
    registrar_manejadores(prueba)

    @prueba.post("/api/v1/privado")
    def privado_post(activa: SesionActiva = Depends(requerir_sesion)) -> dict[str, str]:
        return {"identificador": activa.identificador}

    @prueba.get("/api/v1/privado")
    def privado_get(activa: SesionActiva = Depends(requerir_sesion)) -> dict[str, str]:
        return {"identificador": activa.identificador}

    @prueba.get("/api/v1/falla")
    def falla() -> None:
        raise RuntimeError("detalle-interno SELECT * FROM cuenta_acceso")

    configuracion = obtener_configuracion().model_copy(update={"sesion_cookie_segura": False})
    prueba.dependency_overrides[obtener_configuracion] = lambda: configuracion
    prueba.dependency_overrides[obtener_ahora] = lambda: reloj.ahora
    yield prueba
    prueba.dependency_overrides.clear()


def _cliente_con_sesion(prueba: FastAPI) -> tuple[TestClient, str]:
    with abrir_sesion() as bd:
        iniciada = iniciar_sesion(bd, IDENTIFICADOR, CONTRASENA, IP, INICIO, PARAMETROS)
    cliente_prueba = TestClient(prueba)
    cliente_prueba.cookies.set(NOMBRE_COOKIE, iniciada.token, path="/api")
    return cliente_prueba, iniciada.token_csrf


def test_post_privado_exige_token_csrf(app_prueba: FastAPI) -> None:
    cliente_prueba, csrf = _cliente_con_sesion(app_prueba)

    sin_token = cliente_prueba.post("/api/v1/privado")
    assert sin_token.status_code == 403
    assert sin_token.json() == {
        "detail": "La solicitud no se pudo verificar. Recarga la página e inténtalo de nuevo."
    }
    assert cliente_prueba.post("/api/v1/privado", headers={"X-CSRF-Token": "otro"}).status_code == 403

    con_token = cliente_prueba.post("/api/v1/privado", headers={"X-CSRF-Token": csrf})
    assert con_token.status_code == 200
    assert con_token.json() == {"identificador": IDENTIFICADOR}

    assert cliente_prueba.get("/api/v1/privado").status_code == 200


def test_post_privado_sin_sesion_responde_401_aunque_traiga_token(app_prueba: FastAPI) -> None:
    respuesta = TestClient(app_prueba).post("/api/v1/privado", headers={"X-CSRF-Token": "cualquiera"})
    assert respuesta.status_code == 401


def test_error_no_controlado_responde_500_en_espanol_sin_traza(app_prueba: FastAPI) -> None:
    respuesta = TestClient(app_prueba, raise_server_exceptions=False).get("/api/v1/falla")
    assert respuesta.status_code == 500
    assert respuesta.json() == {"detail": "Ocurrió un error interno. Inténtalo de nuevo más tarde."}
    for fuga in ("detalle-interno", "SELECT", "RuntimeError", "Traceback"):
        assert fuga not in respuesta.text


# ---------- 7. Nuevo inicio de sesión con la cookie anterior ----------


def test_iniciar_sesion_de_nuevo_revoca_la_sesion_anterior(cliente: TestClient, motor: Engine) -> None:
    assert iniciar(cliente).status_code == 200
    anterior = cliente.cookies.get(NOMBRE_COOKIE)
    assert iniciar(cliente).status_code == 200  # el cliente envía la cookie anterior
    nueva = cliente.cookies.get(NOMBRE_COOKIE)
    assert anterior and nueva and anterior != nueva

    with motor.connect() as con:
        filas = con.execute(text("SELECT hash_token, revocada_en IS NOT NULL FROM sesion ORDER BY id")).all()
    assert [revocada for _, revocada in filas] == [True, False]
    assert filas[0][0] == hashlib.sha256(anterior.encode()).hexdigest()

    assert cliente.get("/api/v1/sesion").status_code == 200
    # La cookie revocada se envía sola: `cookies.set` dejaría las dos en el tarro (la del
    # servidor lleva dominio y esta no), el cliente mandaría ambas y el servidor se
    # quedaría con la última, que es la válida. Así se comprueba lo que importa.
    respuesta = cliente.get("/api/v1/sesion", headers={"Cookie": f"{NOMBRE_COOKIE}={anterior}"})
    assert respuesta.status_code == 401


# ---------- 8. Cache-Control ----------


def test_las_respuestas_de_sesion_no_se_cachean(cliente: TestClient) -> None:
    inicio = iniciar(cliente)
    consulta = cliente.get("/api/v1/sesion")
    cierre = cliente.delete("/api/v1/sesion", headers={"X-CSRF-Token": inicio.json()["token_csrf"]})
    for respuesta, esperado in ((inicio, 200), (consulta, 200), (cierre, 204)):
        assert respuesta.status_code == esperado
        assert respuesta.headers.get("cache-control") == "no-store", respuesta.request.method


# ---------- 9. JSON mal formado ----------


def test_json_mal_formado_responde_422_con_campo_solicitud(cliente: TestClient) -> None:
    respuesta = cliente.post(
        "/api/v1/sesion", content=b'{"identificador": "admin", ', headers={"Content-Type": "application/json"}
    )
    assert respuesta.status_code == 422
    cuerpo = respuesta.json()
    assert cuerpo["detail"] == "Revisa los datos enviados."
    assert cuerpo["errores"] == [
        {"campo": "solicitud", "mensaje": "El cuerpo de la solicitud no tiene el formato esperado."}
    ]


# ---------- 10. El registro de intentos no guarda texto ----------


def test_los_intentos_guardan_solo_la_huella_del_identificador(cliente: TestClient, motor: Engine) -> None:
    # La persona escribe su contraseña en el campo de usuario por error.
    assert iniciar(cliente, contrasena="algo", identificador=CONTRASENA).status_code == 401
    assert iniciar(cliente, "incorrecta").status_code == 401
    with motor.connect() as con:
        filas = con.execute(text("SELECT * FROM intento_inicio_sesion")).mappings().all()
    assert len(filas) == 2
    volcado = " ".join(str(valor) for fila in filas for valor in fila.values())
    assert CONTRASENA not in volcado
    assert CONTRASENA.casefold() not in volcado
    assert IDENTIFICADOR not in volcado
    huellas = {fila["identificador_hash"] for fila in filas}
    assert huellas == {
        hashlib.sha256(CONTRASENA.casefold().encode()).hexdigest(),
        hashlib.sha256(IDENTIFICADOR.encode()).hexdigest(),
    }
    assert all(len(h) == 64 and all(c in "0123456789abcdef" for c in h) for h in huellas)


# ---------- 11. Fase 2 sin conexión ni bloqueo ----------


def test_argon2_se_verifica_sin_retener_la_conexion_ni_el_bloqueo(
    cliente: TestClient, motor: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    clave = f"inicio_sesion:{hashlib.sha256(IDENTIFICADOR.encode()).hexdigest()}:{IP}"
    observado: dict[str, bool] = {}
    original = autenticacion.verificar_contrasena

    with abrir_sesion() as bd:

        def verificar_vigilado(hash_guardado: str, contrasena: str) -> bool:
            observado["transaccion_abierta"] = bd.in_transaction()
            with motor.connect() as otra:
                observado["bloqueo_libre"] = otra.execute(
                    text("SELECT pg_try_advisory_lock(hashtextextended(:clave, 0))"), {"clave": clave}
                ).scalar_one()
                if observado["bloqueo_libre"]:
                    otra.execute(text("SELECT pg_advisory_unlock(hashtextextended(:clave, 0))"), {"clave": clave})
                observado["transacciones_inactivas"] = otra.execute(
                    text(
                        "SELECT count(*) FROM pg_stat_activity "
                        "WHERE datname = current_database() AND pid <> pg_backend_pid() "
                        "AND state LIKE 'idle in transaction%'"
                    )
                ).scalar_one() == 0
            return original(hash_guardado, contrasena)

        monkeypatch.setattr(autenticacion, "verificar_contrasena", verificar_vigilado)
        iniciada = iniciar_sesion(bd, IDENTIFICADOR, CONTRASENA, IP, INICIO, PARAMETROS)

    assert iniciada.identificador == IDENTIFICADOR
    assert observado == {"transaccion_abierta": False, "bloqueo_libre": True, "transacciones_inactivas": True}


def test_el_bloqueo_por_clave_si_se_retiene_durante_la_fase_1(cliente: TestClient, motor: Engine) -> None:
    """Control del caso anterior: demuestra que `pg_try_advisory_lock` detecta el bloqueo
    cuando la transacción de la fase 1 sigue abierta."""
    from app.repositories import intentos

    huella = hashlib.sha256(IDENTIFICADOR.encode()).hexdigest()
    clave = f"inicio_sesion:{huella}:{IP}"
    with abrir_sesion() as bd:
        intentos.bloquear_clave(bd, huella, IP)
        with motor.connect() as otra:
            libre = otra.execute(
                text("SELECT pg_try_advisory_lock(hashtextextended(:clave, 0))"), {"clave": clave}
            ).scalar_one()
        bd.rollback()
    assert libre is False


# ---------- 12. Sin turno para Argon2id: 503 en lugar de hilos bloqueados (revisión R-1) ----------


def test_sin_turno_para_argon2_responde_503_y_el_intento_no_cuenta(
    cliente: TestClient, motor: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.core import seguridad

    monkeypatch.setattr(seguridad, "ESPERA_TURNO_SEGUNDOS", 0.05)
    ocupados = 0
    try:
        # Todas las verificaciones simultáneas en curso: no queda turno.
        while seguridad._TURNO_ARGON2.acquire(blocking=False):
            ocupados += 1
        assert ocupados == seguridad.VERIFICACIONES_SIMULTANEAS
        for _ in range(PARAMETROS.intentos_maximos + 1):
            respuesta = iniciar(cliente)
            assert respuesta.status_code == 503
            assert respuesta.json() == {"detail": "El servicio está ocupado. Inténtalo de nuevo en unos segundos."}
            assert respuesta.headers["retry-after"] == "2"
            assert NOMBRE_COOKIE not in respuesta.cookies
    finally:
        for _ in range(ocupados):
            seguridad._TURNO_ARGON2.release()
    # Sin contraseña comprobada, ningún intento cuenta: el límite no bloquea a la persona.
    assert _contar_intentos(motor) == (0, 0)
    assert iniciar(cliente).status_code == 200
