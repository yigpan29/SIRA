"""Configuración del servidor MCP, leída solo de variables de entorno (AGENTS §7).

La clave de OpenAI vive aquí y en el backend; nunca en el frontend (RNF-03). El modelo
no tiene valor por defecto: el PRD §8.1 exige configurarlo por variable de entorno tras
verificar su disponibilidad, así que sin `OPENAI_MODEL` el servidor no llama a nadie."""

import os
from dataclasses import dataclass

# Tipos admitidos por la herramienta (RF-19). La validación real del contenido la hace
# el backend antes de guardar el archivo; aquí solo se decide cómo se envía a OpenAI.
MIME_PDF = "application/pdf"
MIME_IMAGENES = frozenset({"image/jpeg", "image/png"})
MIME_ADMITIDOS = frozenset({MIME_PDF}) | MIME_IMAGENES

# Tope defensivo del tamaño que se acepta por llamada; el límite del negocio lo aplica
# el backend (RNF-04). Evita enviar a OpenAI un documento desproporcionado por error.
TAMANO_MAXIMO_BYTES = 25 * 1024 * 1024

# Tope del cuerpo HTTP que acepta el transporte streamable del servidor MCP. El archivo
# viaja en base64 dentro de la petición JSON-RPC, así que ocupa ~4/3 de su tamaño; se
# suma 1 MiB de margen para el resto de la trama. Debe declararse explícitamente: el
# valor por defecto del SDK (4 MiB) responde 413 a cualquier factura de más de ~3 MB.
CUERPO_MAXIMO_BYTES = TAMANO_MAXIMO_BYTES * 4 // 3 + 1024 * 1024


# Esfuerzo de razonamiento de los modelos de la serie o/gpt-5, explícito para que no
# dependa del valor por omisión de la API. Con "high" y gpt-5.4-mini una factura
# escaneada de una página tardó más de 150 s y la lectura se cortó por tiempo, así que el
# valor de trabajo es "medium"; se cambia por variable de entorno, y un valor desconocido
# o vacío deja de enviar el parámetro para modelos que no lo admiten.
ESFUERZOS = frozenset({"minimal", "low", "medium", "high"})


def _entero(nombre: str, por_defecto: int, *, minimo: int = 1) -> int:
    valor = (os.environ.get(nombre) or "").strip()
    if not valor:
        return por_defecto
    try:
        numero = int(valor)
    except ValueError:
        return por_defecto
    return numero if numero >= minimo else por_defecto


@dataclass(frozen=True)
class Configuracion:
    clave_api: str
    modelo: str
    url_base: str
    timeout_segundos: int
    maximo_tokens_salida: int
    reintentos: int
    esfuerzo_razonamiento: str | None

    @property
    def completa(self) -> bool:
        """Sin clave o sin modelo no se intenta ninguna llamada (RNF-13: nada de costos
        por configuración incompleta)."""
        return bool(self.clave_api) and bool(self.modelo)


def obtener_configuracion() -> Configuracion:
    """Se lee en cada llamada: el contenedor se reinicia con variables nuevas sin
    necesidad de reconstruir la imagen, y las pruebas pueden sustituirlas."""
    return Configuracion(
        clave_api=(os.environ.get("OPENAI_API_KEY") or "").strip(),
        modelo=(os.environ.get("OPENAI_MODEL") or "").strip(),
        url_base=(os.environ.get("OPENAI_BASE_URL") or "https://api.openai.com/v1").rstrip("/"),
        # Por debajo del tope del backend (MCP_TIMEOUT_SEGUNDOS, 180): así el fallo
        # llega como un error con mensaje y no como un corte del lado del backend.
        timeout_segundos=_entero("OPENAI_TIMEOUT_SEGUNDOS", 150),
        # Los tokens de razonamiento se descuentan de este tope y son la mayor parte con
        # esfuerzo alto: con 8000, y también con 20000, la lectura volvía "incompleta".
        maximo_tokens_salida=_entero("OPENAI_MAXIMO_TOKENS_SALIDA", 48000, minimo=256),
        # Un reintento como máximo, y solo ante fallos transitorios (RNF-13).
        reintentos=_entero("OPENAI_REINTENTOS", 1, minimo=0),
        esfuerzo_razonamiento=_esfuerzo(),
    )


def _esfuerzo() -> str | None:
    """Valor de `OPENAI_ESFUERZO_RAZONAMIENTO`, "medium" por omisión. Un valor desconocido
    o "ninguno" deja de enviar el parámetro, para modelos que no lo admiten."""
    valor = (os.environ.get("OPENAI_ESFUERZO_RAZONAMIENTO") or "medium").strip().lower()
    return valor if valor in ESFUERZOS else None
