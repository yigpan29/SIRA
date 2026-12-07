"""Autenticación de extremo a extremo contra PostgreSQL real (CP-01, RF-01, RF-02, RNF-02)."""

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from app.api.dependencias import NOMBRE_COOKIE, obtener_ahora
from app.core.config import obtener_configuracion
from app.db.session import abrir_sesion
from app.main import app
from app.services.cuenta_administrativa import asegurar_cuenta_administrativa

IDENTIFICADOR = "admin"
CONTRASENA = "clave-de-prueba-segura"
INICIO = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)


class Reloj:
    def __init__(self) -> None:
        self.ahora = INICIO

    def avanzar(self, **delta: float) -> None:
        self.ahora += timedelta(**delta)


@pytest.fixture
def reloj() -> Reloj:
    return Reloj()


@pytest.fixture
def cliente(motor: Engine, reloj: Reloj) -> Iterator[TestClient]:
    with motor.begin() as con:
        con.execute(text("TRUNCATE sesion, intento_inicio_sesion, auditoria, cuenta_acceso RESTART IDENTITY CASCADE"))
    with abrir_sesion() as bd:
        asegurar_cuenta_administrativa(bd, IDENTIFICADOR, CONTRASENA)
    configuracion = obtener_configuracion().model_copy(update={"sesion_cookie_segura": False})
    app.dependency_overrides[obtener_configuracion] = lambda: configuracion
    app.dependency_overrides[obtener_ahora] = lambda: reloj.ahora
    yield TestClient(app)
    app.dependency_overrides.clear()


def iniciar(cliente: TestClient, contrasena: str = CONTRASENA, identificador: str = IDENTIFICADOR):
    return cliente.post("/api/v1/sesion", json={"identificador": identificador, "contrasena": contrasena})


def test_credenciales_validas_inician_sesion_con_cookie_segura(cliente: TestClient) -> None:
    respuesta = iniciar(cliente, identificador="  ADMIN ")
    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert cuerpo["identificador"] == "admin"
    assert cuerpo["token_csrf"]
    assert datetime.fromisoformat(cuerpo["expira_en"]) == INICIO + timedelta(hours=8)
    cookie = respuesta.headers["set-cookie"]
    assert cookie.startswith(f"{NOMBRE_COOKIE}=")
    for atributo in ("HttpOnly", "SameSite=strict", "Path=/api", "Max-Age=28800"):
        assert atributo.lower() in cookie.lower()
    assert cliente.get("/api/v1/sesion").json()["token_csrf"] == cuerpo["token_csrf"]


@pytest.mark.parametrize(
    ("identificador", "contrasena"), [("admin", "incorrecta"), ("no-existe", CONTRASENA), ("admin", CONTRASENA.upper())]
)
def test_credenciales_incorrectas_responden_401_generico(cliente: TestClient, identificador: str, contrasena: str) -> None:
    respuesta = iniciar(cliente, contrasena, identificador)
    assert respuesta.status_code == 401
    assert respuesta.json() == {"detail": "Usuario o contraseña incorrectos."}
    assert "set-cookie" not in respuesta.headers


def test_la_contrasena_no_se_guarda_en_texto_plano(cliente: TestClient, motor: Engine) -> None:
    iniciar(cliente)
    with motor.connect() as con:
        hash_ = con.execute(text("SELECT hash_contrasena FROM cuenta_acceso")).scalar_one()
        tokens = con.execute(text("SELECT hash_token FROM sesion")).scalars().all()
    assert hash_.startswith("$argon2id$") and CONTRASENA not in hash_
    cookie = cliente.cookies.get(NOMBRE_COOKIE)
    assert cookie and cookie not in tokens and len(tokens[0]) == 64


def test_sin_sesion_los_endpoints_privados_responden_401(cliente: TestClient) -> None:
    respuesta = cliente.get("/api/v1/sesion")
    assert respuesta.status_code == 401
    assert respuesta.json() == {"detail": "Tu sesión no es válida o expiró. Inicia sesión de nuevo."}
    cliente.cookies.set(NOMBRE_COOKIE, "token-inventado", path="/api")
    assert cliente.get("/api/v1/sesion").status_code == 401


def test_todas_las_rutas_salvo_las_publicas_exigen_sesion(cliente: TestClient) -> None:
    # Se recorre el esquema OpenAPI: lista todos los endpoints de la API, incluidos los routers anidados.
    publicas = {("GET", "/api/v1/salud"), ("POST", "/api/v1/sesion")}
    revisadas = 0
    for ruta, operaciones in app.openapi()["paths"].items():
        for metodo in (m.upper() for m in operaciones):
            if (metodo, ruta) in publicas:
                continue
            respuesta = cliente.request(metodo, ruta)
            assert respuesta.status_code == 401, f"{metodo} {ruta} respondió {respuesta.status_code} sin sesión"
            revisadas += 1
    assert revisadas >= 2


def test_cerrar_sesion_revoca_el_token_aunque_se_conserve_la_cookie(cliente: TestClient, motor: Engine) -> None:
    csrf = iniciar(cliente).json()["token_csrf"]
    cookie = cliente.cookies.get(NOMBRE_COOKIE)
    respuesta = cliente.delete("/api/v1/sesion", headers={"X-CSRF-Token": csrf})
    assert respuesta.status_code == 204
    assert 'sira_sesion=""' in respuesta.headers["set-cookie"] or "Max-Age=0" in respuesta.headers["set-cookie"]
    with motor.connect() as con:
        assert con.execute(text("SELECT revocada_en IS NOT NULL FROM sesion")).scalar_one()
    cliente.cookies.set(NOMBRE_COOKIE, cookie, path="/api")
    assert cliente.get("/api/v1/sesion").status_code == 401


@pytest.mark.parametrize("cabecera", [None, "token-incorrecto"])
def test_cerrar_sesion_sin_token_csrf_valido_responde_403(cliente: TestClient, cabecera: str | None) -> None:
    iniciar(cliente)
    respuesta = cliente.delete("/api/v1/sesion", headers={"X-CSRF-Token": cabecera} if cabecera else {})
    assert respuesta.status_code == 403
    assert respuesta.json()["detail"].startswith("La solicitud no se pudo verificar")
    assert cliente.get("/api/v1/sesion").status_code == 200


def test_la_sesion_expira_por_inactividad(cliente: TestClient, reloj: Reloj) -> None:
    iniciar(cliente)
    reloj.avanzar(minutes=29)
    assert cliente.get("/api/v1/sesion").status_code == 200
    reloj.avanzar(minutes=29)  # la actividad anterior renovó el plazo
    assert cliente.get("/api/v1/sesion").status_code == 200
    reloj.avanzar(minutes=30)
    assert cliente.get("/api/v1/sesion").status_code == 401


def test_la_sesion_expira_a_las_ocho_horas_aunque_haya_actividad(cliente: TestClient, reloj: Reloj) -> None:
    iniciar(cliente)
    for _ in range(16):
        reloj.avanzar(minutes=29)
        assert cliente.get("/api/v1/sesion").status_code == 200
    reloj.avanzar(minutes=17)  # 8 h + 1 min
    assert cliente.get("/api/v1/sesion").status_code == 401


def test_cinco_fallos_bloquean_con_429_y_retry_after(cliente: TestClient, reloj: Reloj, motor: Engine) -> None:
    for _ in range(5):
        assert iniciar(cliente, "incorrecta").status_code == 401
        reloj.avanzar(seconds=10)
    bloqueado = iniciar(cliente)  # incluso con la contraseña correcta
    assert bloqueado.status_code == 429
    assert bloqueado.json()["detail"] == "Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo."
    assert 0 < int(bloqueado.headers["retry-after"]) <= 15 * 60
    with motor.connect() as con:
        assert con.execute(text("SELECT count(*) FROM intento_inicio_sesion")).scalar_one() == 5
    reloj.avanzar(seconds=int(bloqueado.headers["retry-after"]))
    assert iniciar(cliente).status_code == 200


def test_un_acierto_reinicia_el_conteo_de_fallos(cliente: TestClient, reloj: Reloj) -> None:
    for _ in range(4):
        iniciar(cliente, "incorrecta")
        reloj.avanzar(seconds=1)
    assert iniciar(cliente).status_code == 200
    for _ in range(4):
        reloj.avanzar(seconds=1)
        assert iniciar(cliente, "incorrecta").status_code == 401
    reloj.avanzar(seconds=1)
    assert iniciar(cliente).status_code == 200


def test_los_fallos_fuera_de_la_ventana_no_cuentan(cliente: TestClient, reloj: Reloj) -> None:
    for _ in range(4):
        iniciar(cliente, "incorrecta")
    reloj.avanzar(minutes=16)
    for _ in range(4):
        assert iniciar(cliente, "incorrecta").status_code == 401
    assert iniciar(cliente).status_code == 200


def test_datos_invalidos_responden_422_en_espanol(cliente: TestClient) -> None:
    respuesta = cliente.post("/api/v1/sesion", json={"identificador": "   ", "contrasena": "x" * 300})
    assert respuesta.status_code == 422
    cuerpo = respuesta.json()
    assert cuerpo["detail"] == "Revisa los datos enviados."
    assert {"campo": "identificador", "mensaje": "Este dato es obligatorio."} in cuerpo["errores"]
    assert {"campo": "contrasena", "mensaje": "Admite como máximo 256 caracteres."} in cuerpo["errores"]
    assert cliente.post("/api/v1/sesion", json={}).status_code == 422


def test_ruta_inexistente_responde_en_espanol(cliente: TestClient) -> None:
    respuesta = cliente.get("/api/v1/no-existe")
    assert respuesta.status_code == 404
    assert respuesta.json() == {"detail": "El recurso solicitado no existe."}


def test_el_router_privado_exige_sesion_para_todo_lo_que_incluya() -> None:
    # Los routers de las próximas issues se incluyen en `privado` sin declarar la dependencia
    # en cada endpoint: la protección debe estar en el propio router.
    from app.api.dependencias import requerir_sesion
    from app.api.v1.router import privado

    assert any(dependencia.dependency is requerir_sesion for dependencia in privado.dependencies)
