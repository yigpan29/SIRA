"""Primitivas criptográficas de la autenticación (issue 03, RNF-02).

Sin FastAPI ni base de datos: las usan los servicios y el sembrado de la cuenta."""

import hashlib
import hmac
import secrets
import threading

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

# Argon2id con los parámetros por defecto de argon2-cffi (RFC 9106, perfil de baja memoria).
_HASHER = PasswordHasher()

# Cada cálculo Argon2id usa 64 MiB: se limita cuántos corren a la vez para que una ráfaga de
# inicios de sesión no agote la memoria del contenedor. Una verificación espera su turno como
# máximo ESPERA_TURNO_SEGUNDOS; si no lo obtiene se rechaza (503) en lugar de acumular hilos
# del servidor bloqueados, que dejarían sin atender al resto de la API.
VERIFICACIONES_SIMULTANEAS = 4
ESPERA_TURNO_SEGUNDOS = 1.0
_TURNO_ARGON2 = threading.BoundedSemaphore(VERIFICACIONES_SIMULTANEAS)


class ServicioOcupado(Exception):
    """No hubo turno para verificar una contraseña: demasiados inicios de sesión a la vez."""

# Hash de una contraseña que nadie conoce: permite gastar el mismo tiempo de verificación
# cuando el identificador no existe y no revelar qué cuentas existen.
_HASH_SIMULADO = _HASHER.hash(secrets.token_urlsafe(32))


def hashear_contrasena(contrasena: str) -> str:
    with _TURNO_ARGON2:
        return _HASHER.hash(contrasena)


def verificar_contrasena(hash_guardado: str, contrasena: str) -> bool:
    """True si coincide. Lanza ServicioOcupado si no obtiene turno a tiempo."""
    if not _TURNO_ARGON2.acquire(timeout=ESPERA_TURNO_SEGUNDOS):
        raise ServicioOcupado()
    try:
        return _HASHER.verify(hash_guardado, contrasena)
    except (VerificationError, InvalidHashError):
        return False
    finally:
        _TURNO_ARGON2.release()


def necesita_rehash(hash_guardado: str) -> bool:
    """True si el hash se creó con parámetros distintos de los actuales."""
    try:
        return _HASHER.check_needs_rehash(hash_guardado)
    except InvalidHashError:
        return True


def gastar_tiempo_de_verificacion(contrasena: str) -> None:
    verificar_contrasena(_HASH_SIMULADO, contrasena)


def generar_token() -> str:
    """Token aleatorio de 256 bits, seguro para cookies y cabeceras."""
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    """SHA-256 del token de sesión: la base de datos nunca guarda el token en claro."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def huella_identificador(identificador_normalizado: str) -> str:
    """SHA-256 del identificador escrito: si alguien teclea su contraseña en el campo de
    usuario, el registro de intentos no la guarda en claro."""
    return hashlib.sha256(identificador_normalizado.encode("utf-8")).hexdigest()


def tokens_iguales(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))
