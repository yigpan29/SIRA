"""Traducción de las restricciones de unicidad de PostgreSQL a errores de negocio.

Los servicios comprueban los duplicados antes de escribir, para responder con un mensaje
claro. Pero dos peticiones simultáneas pueden pasar esa comprobación a la vez; entonces
es PostgreSQL quien rechaza la segunda (AGENTS §6), y aquí ese rechazo se convierte en el
mismo error de negocio (409) en lugar de un 500."""

from collections.abc import Callable, Iterator, Mapping
from contextlib import contextmanager

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session


def restriccion_violada(error: IntegrityError) -> str | None:
    """Nombre de la restricción que PostgreSQL rechazó (psycopg 3 lo expone en `diag`)."""
    diagnostico = getattr(error.orig, "diag", None)
    return getattr(diagnostico, "constraint_name", None)


@contextmanager
def traducir_unicidad(
    bd: Session, traducciones: Mapping[str, Callable[[], Exception]]
) -> Iterator[None]:
    """Si el bloque viola una de las restricciones indicadas, deshace la transacción y
    lanza el error de negocio correspondiente. Cualquier otra violación se propaga."""
    try:
        yield
    except IntegrityError as error:
        bd.rollback()
        fabrica = traducciones.get(restriccion_violada(error) or "")
        if fabrica is None:
            raise
        raise fabrica() from None
