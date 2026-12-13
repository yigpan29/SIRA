"""Llamada a OpenAI para leer una factura (RF-20, RF-26).

Un único punto de salida a internet. Devuelve siempre un `ResultadoProcesamiento`: los
fallos se informan con un código, no con excepciones, para que el backend decida el
estado HTTP y el mensaje en español.

Lo que nunca sale de aquí: la clave de API y el contenido del documento. Los registros
anotan el tipo, el tamaño y el resultado, jamás el archivo ni fragmentos de su texto
(RNF-05, RNF-12)."""

import json
import logging
import time
from typing import Any

import httpx
from pydantic import ValidationError

from app.configuracion import (
    MIME_ADMITIDOS,
    MIME_PDF,
    TAMANO_MAXIMO_BYTES,
    Configuracion,
    obtener_configuracion,
)
from app.contrato import (
    ARCHIVO_NO_ADMITIDO,
    DOCUMENTO_RECHAZADO,
    FORMATO_RESPUESTA,
    INSTRUCCIONES,
    PETICION,
    RESPUESTA_NO_VALIDA,
    SERVICIO_NO_DISPONIBLE,
    SIN_CONFIGURACION,
    TIEMPO_AGOTADO,
    Extraccion,
    ResultadoProcesamiento,
    error,
)

logger = logging.getLogger(__name__)

# Códigos HTTP de OpenAI que merecen un reintento: sobrecarga y fallos de pasarela.
ESTADOS_REINTENTABLES = frozenset({408, 409, 429, 500, 502, 503, 504})


def _parte_documento(nombre_archivo: str, tipo_mime: str, base64_datos: str) -> dict[str, Any]:
    """Parte de contenido de la API de respuestas: `input_file` para PDF e `input_image`
    para imágenes, ambos con los bytes incrustados en un URL de datos."""
    url_datos = f"data:{tipo_mime};base64,{base64_datos}"
    if tipo_mime == MIME_PDF:
        return {"type": "input_file", "filename": nombre_archivo, "file_data": url_datos, "detail": "high"}
    return {"type": "input_image", "image_url": url_datos, "detail": "high"}


def _cuerpo(
    configuracion: Configuracion, nombre_archivo: str, tipo_mime: str, base64_datos: str, lineas_objetivo: list[int] | None = None
) -> dict[str, Any]:
    cuerpo: dict[str, Any] = {
        "model": configuracion.modelo,
        "max_output_tokens": configuracion.maximo_tokens_salida,
        # Sin almacenamiento del lado de OpenAI: el documento no se conserva fuera del
        # volumen privado de SIRA (RNF-05).
        "store": False,
        "input": [
            {"role": "developer", "content": [{"type": "input_text", "text": INSTRUCCIONES}]},
            {
                "role": "user",
                "content": [
                    {"type": "input_text", "text": PETICION + (" Segunda lectura: devuelve únicamente las filas de producto " + ", ".join(map(str, lineas_objetivo)) + ". Conserva orden_documento original; no completes datos generales." if lineas_objetivo else "")},
                    _parte_documento(nombre_archivo, tipo_mime, base64_datos),
                ],
            },
        ],
        "text": FORMATO_RESPUESTA,
    }
    if configuracion.esfuerzo_razonamiento:
        cuerpo["reasoning"] = {"effort": configuracion.esfuerzo_razonamiento}
    return cuerpo


def _texto_de_salida(cuerpo: dict[str, Any]) -> str | None:
    """Primer `output_text` de la respuesta. Devuelve None si el modelo se negó a
    responder o si la respuesta no trae texto."""
    for elemento in cuerpo.get("output") or []:
        if not isinstance(elemento, dict):
            continue
        for parte in elemento.get("content") or []:
            if not isinstance(parte, dict):
                continue
            if parte.get("type") == "refusal":
                return None
            if parte.get("type") == "output_text" and isinstance(parte.get("text"), str):
                return parte["text"]
    return None


def _validar(cuerpo: dict[str, Any]) -> Extraccion | None:
    texto = _texto_de_salida(cuerpo)
    if not texto:
        return None
    try:
        datos = json.loads(texto)
    except ValueError:
        return None
    if not isinstance(datos, dict):
        return None
    try:
        return Extraccion.model_validate(datos)
    except ValidationError:
        return None


def _llamar(
    configuracion: Configuracion, cuerpo: dict[str, Any]
) -> tuple[dict[str, Any] | None, ResultadoProcesamiento | None]:
    """Hace la petición con reintentos controlados. Devuelve (respuesta, None) o
    (None, error)."""
    intentos = configuracion.reintentos + 1
    ultimo: ResultadoProcesamiento = error(
        SERVICIO_NO_DISPONIBLE, "El servicio de lectura de facturas no respondió."
    )
    cabeceras = {
        "Authorization": f"Bearer {configuracion.clave_api}",
        "Content-Type": "application/json",
    }
    for intento in range(1, intentos + 1):
        try:
            with httpx.Client(timeout=configuracion.timeout_segundos) as cliente:
                respuesta = cliente.post(
                    f"{configuracion.url_base}/responses", json=cuerpo, headers=cabeceras
                )
        except httpx.TimeoutException:
            logger.warning("Tiempo agotado al leer la factura (intento %s de %s)", intento, intentos)
            ultimo = error(
                TIEMPO_AGOTADO,
                "La lectura de la factura tardó más de lo permitido y se interrumpió.",
            )
            continue
        except httpx.HTTPError:
            logger.warning("Sin conexión con OpenAI (intento %s de %s)", intento, intentos)
            ultimo = error(
                SERVICIO_NO_DISPONIBLE, "No se pudo conectar con el servicio de lectura."
            )
            continue

        if respuesta.status_code < 400:
            try:
                return respuesta.json(), None
            except ValueError:
                return None, error(
                    RESPUESTA_NO_VALIDA, "El servicio de lectura devolvió una respuesta ilegible."
                )

        # El cuerpo de error puede contener la clave o el documento: no se registra.
        logger.warning(
            "OpenAI respondió %s al leer la factura (intento %s de %s)",
            respuesta.status_code,
            intento,
            intentos,
        )
        if respuesta.status_code in {401, 403}:
            return None, error(
                SIN_CONFIGURACION,
                "El servicio de lectura rechazó las credenciales configuradas.",
            )
        if respuesta.status_code == 404:
            return None, error(
                SIN_CONFIGURACION,
                "El modelo configurado para leer facturas no está disponible.",
            )
        if respuesta.status_code in {413, 422, 400}:
            return None, error(
                ARCHIVO_NO_ADMITIDO,
                "El servicio de lectura no admitió este documento.",
            )
        ultimo = error(
            SERVICIO_NO_DISPONIBLE, "El servicio de lectura no está disponible en este momento."
        )
        if respuesta.status_code not in ESTADOS_REINTENTABLES:
            return None, ultimo
    return None, ultimo


def leer_factura(
    nombre_archivo: str, tipo_mime: str, base64_datos: str, lineas_objetivo: list[int] | None = None
) -> ResultadoProcesamiento:
    """Extrae los datos de una factura. Nunca lanza excepciones por fallos externos."""
    configuracion = obtener_configuracion()
    if not configuracion.completa:
        return error(
            SIN_CONFIGURACION,
            "La lectura automática de facturas no está configurada en el servidor.",
        )
    if tipo_mime not in MIME_ADMITIDOS:
        return error(ARCHIVO_NO_ADMITIDO, "El tipo de archivo no se puede leer.")
    # len(base64) ≈ 4/3 del tamaño real; basta para el tope defensivo.
    if len(base64_datos) * 3 // 4 > TAMANO_MAXIMO_BYTES:
        return error(ARCHIVO_NO_ADMITIDO, "El documento supera el tamaño que se puede leer.")

    inicio = time.monotonic()
    cuerpo, fallo = _llamar(
        configuracion, _cuerpo(configuracion, nombre_archivo, tipo_mime, base64_datos, lineas_objetivo)
    )
    duracion_ms = int((time.monotonic() - inicio) * 1000)
    if fallo is not None:
        return fallo
    assert cuerpo is not None

    if cuerpo.get("status") == "incomplete":
        # Solo cifras: sirven para ajustar OPENAI_MAXIMO_TOKENS_SALIDA sin exponer nada
        # del documento (RNF-05, RNF-12).
        uso = cuerpo.get("usage") or {}
        logger.warning(
            "Lectura incompleta: tokens_salida=%s tope=%s motivo=%s",
            uso.get("output_tokens"),
            configuracion.maximo_tokens_salida,
            (cuerpo.get("incomplete_details") or {}).get("reason"),
        )
        return error(
            RESPUESTA_NO_VALIDA,
            "La lectura quedó incompleta. Vuelve a intentarlo o captura la factura a mano.",
        )
    extraccion = _validar(cuerpo)
    if extraccion is None:
        if _texto_de_salida(cuerpo) is None:
            return error(
                DOCUMENTO_RECHAZADO,
                "El servicio de lectura no pudo interpretar este documento.",
            )
        return error(
            RESPUESTA_NO_VALIDA, "Los datos leídos no tienen la estructura esperada."
        )
    logger.info(
        "Factura leída: tipo=%s bytes≈%s lineas=%s advertencias=%s duracion_ms=%s",
        tipo_mime,
        len(base64_datos) * 3 // 4,
        len(extraccion.lineas),
        len(extraccion.advertencias),
        duracion_ms,
    )
    return ResultadoProcesamiento(
        ok=True,
        extraccion=extraccion,
        modelo=configuracion.modelo,
        duracion_ms=duracion_ms,
    )
