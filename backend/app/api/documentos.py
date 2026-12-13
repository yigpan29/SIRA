"""Entrega del documento original de una factura, con sesión válida (RNF-04, CP-18).

Los archivos viven en un volumen privado, fuera de toda ruta pública: llegan solo por
estas respuestas. Las usan el detalle de una entrada (RF-27) y el de una factura (RF-38),
con las mismas cabeceras, para que no haya dos criterios de privacidad."""

from pathlib import Path

from fastapi import Depends, Request
from fastapi.responses import FileResponse

from app.core.config import Configuracion, obtener_configuracion
from app.models.archivo_factura import ArchivoFactura

MENSAJE_SIN_ARCHIVO = "Esta factura no tiene ningún documento adjunto."


def directorio_archivos(configuracion: Configuracion = Depends(obtener_configuracion)) -> Path:
    return configuracion.archivos_dir


def respuesta_de_documento(
    archivo: ArchivoFactura, ruta: Path, *, request: Request
) -> FileResponse:
    """El archivo con su nombre original, nunca con el interno.

    `?descargar=1` fuerza la descarga; sin ese parámetro el navegador lo muestra
    incrustado, que es lo que necesita la pantalla de revisión."""
    disposicion = "attachment" if request.query_params.get("descargar") else "inline"
    return FileResponse(
        ruta,
        media_type=archivo.tipo_mime,
        filename=archivo.nombre_original,
        content_disposition_type=disposicion,
        headers={
            # El documento es privado: ni el navegador ni un intermediario lo almacenan.
            "Cache-Control": "private, no-store",
            # El navegador no adivina el tipo: lo trata como lo declara el servidor.
            "X-Content-Type-Options": "nosniff",
        },
    )
