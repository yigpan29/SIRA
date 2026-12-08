"""Autenticación con la cuenta preconfigurada (issue 03: RF-01, RF-02, RNF-02).

Reglas:
- Credenciales incorrectas, cuenta inexistente o inactiva: el mismo error genérico, con el
  mismo coste de verificación Argon2id.
- Límite de fallos por identificador e IP dentro de una ventana; un acierto reinicia la cuenta.
- La sesión expira por inactividad o al alcanzar su duración máxima, y se revoca al cerrarla.

Las reglas de tiempo son funciones puras (pruebas unitarias sin base de datos); la
orquestación transaccional se prueba contra PostgreSQL. Sin dependencias de FastAPI."""

import math
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.core.config import Configuracion
from app.core.seguridad import (
    ServicioOcupado,
    gastar_tiempo_de_verificacion,
    generar_token,
    hash_token,
    hashear_contrasena,
    huella_identificador,
    necesita_rehash,
    verificar_contrasena,
)
from app.repositories import cuentas, intentos, sesiones

LONGITUD_IDENTIFICADOR = 100
# La actividad se anota como máximo una vez por minuto para no escribir en cada petición.
INTERVALO_REGISTRO_ACTIVIDAD = timedelta(minutes=1)
# Retención de registros auxiliares, limpiados sin tareas programadas (PRD §9).
RETENCION = timedelta(days=1)


class CredencialesInvalidas(Exception):
    """Usuario o contraseña incorrectos (no se distingue cuál)."""


class DemasiadosIntentos(Exception):
    def __init__(self, segundos_restantes: int) -> None:
        super().__init__(f"Bloqueado {segundos_restantes} s")
        self.segundos_restantes = segundos_restantes


@dataclass(frozen=True)
class ParametrosSesion:
    inactividad: timedelta
    duracion_maxima: timedelta
    intentos_maximos: int
    ventana_intentos: timedelta

    @classmethod
    def desde_configuracion(cls, configuracion: Configuracion) -> "ParametrosSesion":
        return cls(
            inactividad=timedelta(minutes=configuracion.sesion_inactividad_minutos),
            duracion_maxima=timedelta(hours=configuracion.sesion_duracion_maxima_horas),
            intentos_maximos=configuracion.intentos_maximos,
            ventana_intentos=timedelta(minutes=configuracion.intentos_ventana_minutos),
        )


@dataclass(frozen=True)
class SesionIniciada:
    token: str  # solo viaja en la cookie; nunca se guarda en claro
    identificador: str
    token_csrf: str
    expira_en: datetime


@dataclass(frozen=True)
class SesionActiva:
    id: int
    cuenta_id: int
    identificador: str
    token_csrf: str
    expira_en: datetime


# ---------- Reglas puras ----------


def normalizar_identificador(identificador: str) -> str:
    return identificador.strip().casefold()[:LONGITUD_IDENTIFICADOR]


def segundos_de_bloqueo(
    fallos_recientes: list[datetime], ahora: datetime, maximos: int, ventana: timedelta
) -> int:
    """Segundos que faltan para volver a intentar; 0 si no hay bloqueo.

    `fallos_recientes` va del más reciente al más antiguo. El bloqueo dura hasta que el
    `maximos`-ésimo fallo más reciente sale de la ventana."""
    if len(fallos_recientes) < maximos:
        return 0
    restante = fallos_recientes[maximos - 1] + ventana - ahora
    return max(0, math.ceil(restante.total_seconds()))


def sesion_vigente(
    ultima_actividad_en: datetime,
    expira_en: datetime,
    revocada_en: datetime | None,
    ahora: datetime,
    inactividad: timedelta,
) -> bool:
    return revocada_en is None and ahora < expira_en and ahora - ultima_actividad_en < inactividad


# ---------- Casos de uso ----------


def iniciar_sesion(
    bd: Session,
    identificador: str,
    contrasena: str,
    ip: str,
    ahora: datetime,
    parametros: ParametrosSesion,
    token_anterior: str | None = None,
) -> SesionIniciada:
    """Tres fases para no retener una conexión ni el bloqueo mientras se calcula Argon2id:

    1. Transacción corta con bloqueo por clave: comprobar el límite y apuntar el intento como
       fallido (así cuenta para las peticiones simultáneas).
    2. Verificar la contraseña sin conexión abierta.
    3. Si es correcta: marcar el intento como acierto y crear la sesión.

    Si no hay turno para Argon2id (ServicioOcupado), el intento se borra y se propaga el error."""
    clave = normalizar_identificador(identificador)
    huella = huella_identificador(clave)

    # Fase 1
    intentos.bloquear_clave(bd, huella, ip)
    fallos = intentos.fallos_recientes(
        bd, huella, ip, desde=ahora - parametros.ventana_intentos, limite=parametros.intentos_maximos
    )
    espera = segundos_de_bloqueo(fallos, ahora, parametros.intentos_maximos, parametros.ventana_intentos)
    if espera:
        # Sin verificar la contraseña ni registrar el intento: el bloqueo no se alarga.
        bd.rollback()
        raise DemasiadosIntentos(espera)
    cuenta = cuentas.por_identificador(bd, clave)
    cuenta_id = cuenta.id if cuenta is not None and cuenta.activo else None
    hash_guardado = cuenta.hash_contrasena if cuenta_id is not None and cuenta is not None else None
    intentos.purgar_anteriores_a(bd, ahora - RETENCION)
    intento_id = intentos.registrar(bd, huella, ip, False, ahora)
    bd.commit()

    # Fase 2: mismo coste si la cuenta no existe o está inactiva (no revela cuáles existen).
    try:
        if hash_guardado is None:
            gastar_tiempo_de_verificacion(contrasena)
            raise CredencialesInvalidas()
        correcta = verificar_contrasena(hash_guardado, contrasena)
    except ServicioOcupado:
        # No se comprobó ninguna contraseña: el intento no cuenta para el límite.
        intentos.eliminar(bd, intento_id)
        bd.commit()
        raise
    if not correcta:
        raise CredencialesInvalidas()
    nuevo_hash = hashear_contrasena(contrasena) if necesita_rehash(hash_guardado) else None

    # Fase 3
    cuenta = cuentas.por_id(bd, cuenta_id) if cuenta_id is not None else None
    if cuenta is None or not cuenta.activo:
        # La cuenta cambió durante la verificación (p. ej. el sembrado la desactivó).
        bd.rollback()
        raise CredencialesInvalidas()
    intentos.marcar_exitoso(bd, intento_id)
    if nuevo_hash is not None:
        cuenta.hash_contrasena = nuevo_hash
    if token_anterior:
        # Iniciar sesión de nuevo en el mismo navegador invalida la sesión anterior.
        sesiones.revocar_por_hash_token(bd, hash_token(token_anterior), ahora)
    token = generar_token()
    token_csrf = generar_token()
    expira_en = ahora + parametros.duracion_maxima
    sesiones.purgar_expiradas_antes_de(bd, ahora - RETENCION)
    sesiones.crear(bd, cuenta.id, hash_token(token), token_csrf, ahora, expira_en)
    bd.commit()
    return SesionIniciada(
        token=token, identificador=cuenta.identificador, token_csrf=token_csrf, expira_en=expira_en
    )


def validar_sesion(
    bd: Session, token: str, ahora: datetime, parametros: ParametrosSesion
) -> SesionActiva | None:
    """Sesión activa del token, o None si no existe, se revocó, expiró o la cuenta está inactiva."""
    encontrada = sesiones.por_hash_token(bd, hash_token(token))
    if encontrada is None:
        return None
    sesion, cuenta = encontrada
    if not cuenta.activo or not sesion_vigente(
        sesion.ultima_actividad_en, sesion.expira_en, sesion.revocada_en, ahora, parametros.inactividad
    ):
        return None
    if ahora - sesion.ultima_actividad_en >= INTERVALO_REGISTRO_ACTIVIDAD:
        sesiones.registrar_actividad(bd, sesion.id, ahora)
        bd.commit()
    return SesionActiva(
        id=sesion.id,
        cuenta_id=cuenta.id,
        identificador=cuenta.identificador,
        token_csrf=sesion.token_csrf,
        expira_en=sesion.expira_en,
    )


def cerrar_sesion(bd: Session, sesion_id: int, ahora: datetime) -> None:
    sesiones.revocar(bd, sesion_id, ahora)
    bd.commit()
