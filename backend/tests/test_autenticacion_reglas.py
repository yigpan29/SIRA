"""Reglas puras de la autenticación y primitivas criptográficas (sin base de datos)."""

from datetime import UTC, datetime, timedelta

from app.core.seguridad import (
    generar_token,
    hash_token,
    hashear_contrasena,
    necesita_rehash,
    tokens_iguales,
    verificar_contrasena,
)
from app.services.autenticacion import normalizar_identificador, segundos_de_bloqueo, sesion_vigente

AHORA = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
VENTANA = timedelta(minutes=15)


def test_hash_argon2id_no_contiene_la_contrasena_y_verifica() -> None:
    hash_ = hashear_contrasena("contraseña-larga-de-prueba")
    assert hash_.startswith("$argon2id$")
    assert "contraseña-larga-de-prueba" not in hash_
    assert verificar_contrasena(hash_, "contraseña-larga-de-prueba")
    assert not verificar_contrasena(hash_, "otra-contraseña")
    assert not necesita_rehash(hash_)


def test_dos_hashes_de_la_misma_contrasena_son_distintos() -> None:
    assert hashear_contrasena("misma-contraseña") != hashear_contrasena("misma-contraseña")


def test_hash_ilegible_no_verifica_y_pide_rehash() -> None:
    assert not verificar_contrasena("texto-plano", "texto-plano")
    assert necesita_rehash("texto-plano")


def test_token_aleatorio_y_su_hash() -> None:
    token = generar_token()
    assert len(token) >= 43 and token != generar_token()
    assert len(hash_token(token)) == 64 and token not in hash_token(token)
    assert tokens_iguales(token, token) and not tokens_iguales(token, generar_token())


def test_normalizar_identificador() -> None:
    assert normalizar_identificador("  Admin ") == "admin"
    assert len(normalizar_identificador("a" * 300)) == 100


def test_sin_bloqueo_con_menos_fallos_que_el_maximo() -> None:
    fallos = [AHORA - timedelta(minutes=m) for m in range(4)]
    assert segundos_de_bloqueo(fallos, AHORA, 5, VENTANA) == 0


def test_bloqueo_dura_hasta_que_el_quinto_fallo_sale_de_la_ventana() -> None:
    fallos = [AHORA - timedelta(minutes=m) for m in (0, 1, 2, 3, 10)]
    # El quinto más reciente fue hace 10 min: quedan 5 min.
    assert segundos_de_bloqueo(fallos, AHORA, 5, VENTANA) == 300
    assert segundos_de_bloqueo(fallos, AHORA + timedelta(minutes=5), 5, VENTANA) == 0


def test_bloqueo_redondea_hacia_arriba() -> None:
    fallos = [AHORA - timedelta(seconds=1)] * 5
    assert segundos_de_bloqueo(fallos, AHORA, 5, VENTANA) == 15 * 60 - 1


def test_sesion_vigente_por_inactividad_duracion_y_revocacion() -> None:
    inactividad = timedelta(minutes=30)
    expira = AHORA + timedelta(hours=8)
    assert sesion_vigente(AHORA, expira, None, AHORA + timedelta(minutes=29), inactividad)
    assert not sesion_vigente(AHORA, expira, None, AHORA + timedelta(minutes=30), inactividad)
    assert not sesion_vigente(AHORA, expira, AHORA, AHORA, inactividad)
    reciente = expira - timedelta(minutes=1)
    assert not sesion_vigente(reciente, expira, None, expira, inactividad)
