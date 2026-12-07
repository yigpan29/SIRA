from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, StringConstraints

Identificador = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
# La contraseña no se recorta; el máximo evita gastar Argon2id en textos enormes.
Contrasena = Annotated[str, StringConstraints(min_length=1, max_length=256)]


class CredencialesEntrada(BaseModel):
    identificador: Identificador
    contrasena: Contrasena


class SesionSalida(BaseModel):
    identificador: str
    # Límite absoluto de la sesión (UTC); por inactividad puede expirar antes.
    expira_en: datetime
    token_csrf: str
