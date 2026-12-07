"""Crea o actualiza la cuenta administrativa desde el entorno (se ejecuta al arrancar el contenedor).

    python -m app.sembrar_cuenta

Nunca imprime la contraseña ni su hash."""

import logging
import sys

from sqlalchemy.exc import SQLAlchemyError

from app.core.config import obtener_configuracion
from app.db.session import abrir_sesion
from app.services.cuenta_administrativa import (
    ConfiguracionCuentaInvalida,
    asegurar_cuenta_administrativa,
)

MENSAJES = {
    "creada": "Cuenta administrativa creada.",
    "actualizada": "Cuenta administrativa actualizada desde el entorno.",
    "sin_cambios": "Cuenta administrativa sin cambios.",
}


def main() -> int:
    configuracion = obtener_configuracion()
    if not configuracion.admin_identificador or configuracion.admin_contrasena is None:
        print("Defina SIRA_ADMIN_IDENTIFICADOR y SIRA_ADMIN_CONTRASENA (ver .env.example).", file=sys.stderr)
        return 1
    try:
        with abrir_sesion() as bd:
            resultado = asegurar_cuenta_administrativa(
                bd, configuracion.admin_identificador, configuracion.admin_contrasena.get_secret_value()
            )
    except ConfiguracionCuentaInvalida as error:
        print(f"Cuenta administrativa no válida: {error}", file=sys.stderr)
        return 1
    except SQLAlchemyError as error:
        # Solo el tipo de error: la traza podría incluir datos de la sentencia.
        logging.getLogger(__name__).error("No se pudo sembrar la cuenta administrativa: %s", type(error).__name__)
        print("No se pudo crear o actualizar la cuenta administrativa (error de base de datos).", file=sys.stderr)
        return 1
    print(MENSAJES[resultado])
    return 0


if __name__ == "__main__":
    sys.exit(main())
