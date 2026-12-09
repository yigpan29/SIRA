"""Validación y custodia de los documentos originales (RF-19, RNF-04, RNF-11).

Reglas que se aplican a todo archivo que entra:

- **Formato comprobado por contenido, no por nombre.** La extensión y el tipo declarado
  por el navegador se usan solo como primer filtro; lo que decide es la firma real de
  los bytes. Un `.pdf` que en realidad es otra cosa se rechaza.
- **Tamaño acotado mientras se lee.** El archivo se lee por trozos y la lectura se corta
  en cuanto supera el límite: un envío enorme no llega a ocupar memoria ni disco.
- **Nombre interno propio.** El archivo se guarda con un nombre generado (UUID) dentro
  del volumen privado. El nombre original se conserva solo como dato para mostrarlo;
  nunca forma parte de una ruta.
- **Nada público.** El directorio está fuera de cualquier ruta servida; el contenido se
  entrega únicamente por un endpoint con sesión válida (CP-18).
"""

import hashlib
import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import BinaryIO

logger = logging.getLogger(__name__)

MIME_PDF = "application/pdf"
MIME_JPEG = "image/jpeg"
MIME_PNG = "image/png"

# Formatos admitidos (RF-19) con su extensión interna y su firma de contenido.
EXTENSIONES: dict[str, str] = {MIME_PDF: ".pdf", MIME_JPEG: ".jpg", MIME_PNG: ".png"}
EXTENSIONES_ACEPTADAS: dict[str, str] = {
    ".pdf": MIME_PDF,
    ".jpg": MIME_JPEG,
    ".jpeg": MIME_JPEG,
    ".png": MIME_PNG,
}
FIRMAS: dict[str, tuple[bytes, ...]] = {
    MIME_PDF: (b"%PDF-",),
    MIME_JPEG: (b"\xff\xd8\xff",),
    MIME_PNG: (b"\x89PNG\r\n\x1a\n",),
}
TIPOS_LEGIBLES = "PDF, JPEG o PNG"

TROZO = 64 * 1024
LARGO_NOMBRE = 255


class ArchivoNoValido(Exception):
    """El archivo no se puede aceptar. `mensaje` ya está en español, listo para el 422."""

    def __init__(self, mensaje: str) -> None:
        super().__init__(mensaje)
        self.mensaje = mensaje


@dataclass(frozen=True)
class ArchivoGuardado:
    nombre_original: str
    ruta_interna: str
    tipo_mime: str
    tamano_bytes: int
    hash_sha256: str


def _tipo_por_firma(cabecera: bytes) -> str | None:
    for tipo, firmas in FIRMAS.items():
        if any(cabecera.startswith(firma) for firma in firmas):
            return tipo
    return None


def nombre_presentable(nombre: str | None) -> str:
    """Nombre original acotado y sin rutas. Solo se muestra; nunca se usa para abrir
    ni para escribir un archivo."""
    base = Path((nombre or "").replace("\\", "/")).name.strip()
    # Los caracteres de control no tienen sitio en un nombre que se va a mostrar.
    limpio = "".join(c for c in base if c.isprintable())
    return limpio[:LARGO_NOMBRE] or "documento"


def tipo_por_extension(nombre: str) -> str | None:
    return EXTENSIONES_ACEPTADAS.get(Path(nombre).suffix.lower())


def _validar_declarado(nombre: str, tipo_declarado: str | None) -> None:
    """Primer filtro, antes de leer un solo byte del cuerpo."""
    if tipo_por_extension(nombre) is None:
        raise ArchivoNoValido(
            f"«{nombre}» no es un formato admitido. Carga la factura en {TIPOS_LEGIBLES}."
        )
    if tipo_declarado and tipo_declarado.split(";")[0].strip().lower() not in EXTENSIONES:
        raise ArchivoNoValido(f"El tipo de archivo no es admitido. Usa {TIPOS_LEGIBLES}.")


def _leer_acotado(origen: BinaryIO, destino: BinaryIO, maximo_bytes: int) -> tuple[int, str, bytes]:
    """Copia el archivo contando bytes y calculando su hash. Corta en cuanto excede el
    límite, de modo que un archivo enorme no se llega a escribir entero."""
    resumen = hashlib.sha256()
    total = 0
    cabecera = b""
    while trozo := origen.read(TROZO):
        total += len(trozo)
        if total > maximo_bytes:
            raise ArchivoNoValido(
                f"El archivo supera el límite de {maximo_bytes // (1024 * 1024)} MB."
            )
        if len(cabecera) < 16:
            cabecera += trozo[: 16 - len(cabecera)]
        resumen.update(trozo)
        destino.write(trozo)
    return total, resumen.hexdigest(), cabecera


def guardar(
    origen: BinaryIO,
    nombre: str | None,
    tipo_declarado: str | None,
    *,
    directorio: Path,
    maximo_bytes: int,
) -> ArchivoGuardado:
    """Valida y guarda el documento en el volumen privado.

    Si algo falla, no queda ningún archivo a medias en disco (RNF-11)."""
    presentable = nombre_presentable(nombre)
    _validar_declarado(presentable, tipo_declarado)

    carpeta = directorio / datetime.now(UTC).strftime("%Y/%m")
    carpeta.mkdir(parents=True, exist_ok=True)
    # Nombre interno generado: el nombre original nunca llega al sistema de archivos.
    temporal = carpeta / f"{uuid.uuid4().hex}.parcial"
    try:
        with temporal.open("wb") as destino:
            tamano, resumen, cabecera = _leer_acotado(origen, destino, maximo_bytes)
        if tamano == 0:
            raise ArchivoNoValido("El archivo está vacío.")
        tipo_real = _tipo_por_firma(cabecera)
        if tipo_real is None:
            raise ArchivoNoValido(
                f"El contenido del archivo no es {TIPOS_LEGIBLES}, aunque su nombre lo indique."
            )
        if tipo_real != tipo_por_extension(presentable):
            raise ArchivoNoValido(
                "El contenido del archivo no coincide con su extensión. "
                "Vuelve a exportar la factura y cárgala de nuevo."
            )
        definitivo = temporal.with_suffix(EXTENSIONES[tipo_real])
        temporal.replace(definitivo)
    except BaseException:
        temporal.unlink(missing_ok=True)
        raise

    logger.info(
        "Documento guardado: tipo=%s bytes=%s hash=%s", tipo_real, tamano, resumen[:12]
    )
    return ArchivoGuardado(
        nombre_original=presentable,
        ruta_interna=definitivo.relative_to(directorio).as_posix(),
        tipo_mime=tipo_real,
        tamano_bytes=tamano,
        hash_sha256=resumen,
    )


def ruta_absoluta(ruta_interna: str, *, directorio: Path) -> Path:
    """Ruta real de un documento guardado.

    La ruta almacenada se generó aquí, pero se comprueba igualmente que quede dentro del
    directorio privado: un valor manipulado en la base de datos no abre otro archivo."""
    completa = (directorio / ruta_interna).resolve()
    raiz = directorio.resolve()
    if not completa.is_relative_to(raiz):
        raise FileNotFoundError(ruta_interna)
    return completa


def eliminar(ruta_interna: str, *, directorio: Path) -> None:
    """Borra un documento que quedó sin dueño (por ejemplo, al sustituir el archivo de
    un borrador). Un fallo aquí no interrumpe la operación del negocio."""
    try:
        ruta_absoluta(ruta_interna, directorio=directorio).unlink(missing_ok=True)
    except OSError:
        logger.warning("No se pudo borrar un documento sustituido del volumen privado")
