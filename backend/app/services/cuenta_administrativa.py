"""Sembrado de la cuenta administrativa preconfigurada (PRD §3, issue 03).

Las variables de entorno son la fuente de verdad: la cuenta se crea si no existe, y si
cambian el identificador o la contraseña se actualiza (revocando las sesiones abiertas).
No hay gestión de usuarios: el sistema tiene una única cuenta."""

from datetime import UTC, datetime
from typing import Literal

from sqlalchemy.orm import Session

from app.core.seguridad import hashear_contrasena, necesita_rehash, verificar_contrasena
from app.models.cuenta_acceso import CuentaAcceso
from app.repositories import cuentas, sesiones
from app.services.autenticacion import normalizar_identificador

LONGITUD_MINIMA_CONTRASENA = 8  # decisión de la dirección (2026-12-07); el PRD no fija longitud

ResultadoSembrado = Literal["creada", "actualizada", "sin_cambios"]


class ConfiguracionCuentaInvalida(ValueError):
    pass


def asegurar_cuenta_administrativa(
    bd: Session, identificador: str, contrasena: str
) -> ResultadoSembrado:
    clave = normalizar_identificador(identificador)
    if not clave:
        raise ConfiguracionCuentaInvalida("SIRA_ADMIN_IDENTIFICADOR no puede estar vacío.")
    if len(contrasena) < LONGITUD_MINIMA_CONTRASENA:
        raise ConfiguracionCuentaInvalida(
            f"SIRA_ADMIN_CONTRASENA debe tener al menos {LONGITUD_MINIMA_CONTRASENA} caracteres."
        )

    existentes = cuentas.todas(bd)
    if len(existentes) > 1:
        raise ConfiguracionCuentaInvalida(
            "Hay más de una cuenta de acceso; el MVP admite solo la cuenta preconfigurada."
        )
    if not existentes:
        bd.add(CuentaAcceso(identificador=clave, hash_contrasena=hashear_contrasena(contrasena)))
        bd.commit()
        return "creada"

    cuenta = existentes[0]
    resultado: ResultadoSembrado = "sin_cambios"
    if cuenta.identificador != clave:
        cuenta.identificador = clave
        resultado = "actualizada"
    if not cuenta.activo:
        cuenta.activo = True
        resultado = "actualizada"
    if not verificar_contrasena(cuenta.hash_contrasena, contrasena):
        cuenta.hash_contrasena = hashear_contrasena(contrasena)
        # Una contraseña nueva invalida las sesiones abiertas con la anterior.
        sesiones.revocar_de_cuenta(bd, cuenta.id, datetime.now(UTC))
        resultado = "actualizada"
    elif necesita_rehash(cuenta.hash_contrasena):
        cuenta.hash_contrasena = hashear_contrasena(contrasena)
        resultado = "actualizada"
    bd.commit()
    return resultado
