"""Puerto de la frontera con la IA (specs/architecture.md).

El servicio de entradas no sabe que existen MCP ni OpenAI: solo conoce este contrato.
En producción se le inyecta `extractor_mcp.ExtractorMCP`; en las pruebas, un doble que
devuelve respuestas fijas, así la suite completa no llama a OpenAI (AGENTS §10)."""

from dataclasses import dataclass
from enum import StrEnum
from typing import Protocol

from app.schemas.extraccion import ExtraccionFactura


class FalloExtraccion(StrEnum):
    """Motivos por los que una lectura no produjo datos. Determinan el estado HTTP y el
    mensaje que ve la persona usuaria (RF-26)."""

    SIN_CONFIGURACION = "SIN_CONFIGURACION"
    """La lectura automática no está configurada en el servidor (sin clave ni modelo)."""
    NO_DISPONIBLE = "NO_DISPONIBLE"
    """El servicio de lectura no respondió o falló de forma transitoria."""
    TIEMPO_AGOTADO = "TIEMPO_AGOTADO"
    RESPUESTA_NO_VALIDA = "RESPUESTA_NO_VALIDA"
    """Respondió, pero lo devuelto no cumple el contrato del PRD §8.1."""
    DOCUMENTO_NO_ADMITIDO = "DOCUMENTO_NO_ADMITIDO"
    """El documento no se pudo interpretar o no se admite su formato."""


@dataclass(frozen=True)
class Documento:
    """Lo que se envía a leer. El backend ya validó formato, tamaño y contenido."""

    nombre: str
    tipo_mime: str
    contenido: bytes
    lineas_objetivo: tuple[int, ...] = ()


@dataclass(frozen=True)
class ResultadoExtraccion:
    """Con `extraccion` presente, la lectura salió bien; si no, `fallo` dice por qué."""

    extraccion: ExtraccionFactura | None = None
    fallo: FalloExtraccion | None = None
    mensaje: str | None = None
    modelo: str | None = None
    duracion_ms: int | None = None

    @property
    def correcto(self) -> bool:
        return self.extraccion is not None


class ExtractorFacturas(Protocol):
    """Lee una factura y devuelve datos estructurados. Nunca escribe en la base de
    datos ni modifica inventario o costos: solo sugiere (RN-01)."""

    def extraer(self, documento: Documento) -> ResultadoExtraccion: ...
