"""Módulo de facturas: consulta, detalle y documento original (RF-36 a RF-39).

Es un módulo de **lectura**. La factura se guarda y se asocia al proveedor, a las líneas
y a los movimientos al confirmar la entrada (RF-36, `services/confirmacion.py`); aquí no
se escribe nada.

Las líneas excluidas se muestran marcadas como tales: están en el documento pero no
movieron existencias ni costos, y verlo es parte del criterio de RF-37 (RN-17)."""

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from pathlib import Path
from typing import Any

from sqlalchemy import ColumnElement
from sqlalchemy.orm import Session

from app.models.archivo_factura import ArchivoFactura
from app.models.entrada_detalle import EntradaDetalle
from app.models.enums import EstadoFactura
from app.models.factura import Factura
from app.repositories import facturas as repositorio
from app.repositories.facturas import FiltrosFactura
from app.services import archivos, costos
from app.services.entradas import SinArchivo


class NoEncontrada(Exception):
    """La factura no existe (404)."""


class OrdenFacturas(StrEnum):
    """Columnas por las que se puede ordenar el listado; con «-» delante, descendente."""

    FECHA = "fecha"
    FECHA_DESC = "-fecha"
    NUMERO = "numero"
    NUMERO_DESC = "-numero"
    TOTAL = "total"
    TOTAL_DESC = "-total"


def _expresion_de_orden(campo: str) -> ColumnElement[Any]:
    if campo == "numero":
        return Factura.numero_original
    if campo == "total":
        return Factura.total
    return Factura.fecha


def _criterios_de_orden(orden: OrdenFacturas | None) -> list[ColumnElement[Any]]:
    """Sin orden elegido, la más reciente primero. Una factura sin fecha legible va al
    final en los dos sentidos, para que no encabece el listado por ser nula."""
    if orden is None:
        return [Factura.fecha.desc().nulls_last(), Factura.id.desc()]
    campo = orden.value.removeprefix("-")
    expresion = _expresion_de_orden(campo)
    principal = (
        expresion.desc().nulls_last()
        if orden.value.startswith("-")
        else expresion.asc().nulls_last()
    )
    return [principal, Factura.id.desc()]


@dataclass(frozen=True)
class ResumenFactura:
    """Fila del listado: la factura y lo que hace falta contar de sus líneas (RF-37)."""

    factura: Factura
    total_lineas: int
    lineas_incluidas: int
    tiene_archivo: bool


def listar(
    bd: Session,
    *,
    busqueda: str | None = None,
    solo_registradas: bool = False,
    proveedor_id: int | None = None,
    producto_id: int | None = None,
    desde: Any = None,
    hasta: Any = None,
    estado: EstadoFactura | None = None,
    orden: OrdenFacturas | None = None,
    pagina: int,
    por_pagina: int | None,
) -> tuple[list[ResumenFactura], int]:
    filtros = FiltrosFactura(
        solo_registradas=solo_registradas,
        busqueda=(busqueda or "").strip() or None,
        proveedor_id=proveedor_id,
        producto_id=producto_id,
        desde=desde,
        hasta=hasta,
        estado=estado,
    )
    elementos, total = repositorio.listar(
        bd, filtros, orden=_criterios_de_orden(orden), pagina=pagina, por_pagina=por_pagina
    )
    resumenes = []
    for factura in elementos:
        totales, incluidas = repositorio.contar_lineas(bd, factura.entrada_id)
        resumenes.append(
            ResumenFactura(
                factura=factura,
                total_lineas=totales,
                lineas_incluidas=incluidas,
                tiene_archivo=repositorio.archivo_de_factura(bd, factura) is not None,
            )
        )
    return resumenes, total


# --- Detalle -------------------------------------------------------------------------


@dataclass(frozen=True)
class LineaFactura:
    """Una línea del documento con lo que entró de verdad al inventario."""

    detalle: EntradaDetalle
    # Unidades base que movió la línea; `None` si no entró (excluida o sin factor).
    cantidad_base: Decimal | None
    # Costo neto por unidad base con el que se registró el costo (RN-12); `None` si no aplica.
    costo_neto: Decimal | None


@dataclass(frozen=True)
class DetalleFactura:
    factura: Factura
    archivo: ArchivoFactura | None
    lineas: list[LineaFactura]
    suma_lineas: Decimal | None


def _suma_incluidas(detalles: list[EntradaDetalle]) -> Decimal | None:
    incluidas = [d for d in detalles if d.incluido and d.importe is not None]
    if not incluidas:
        return None
    return sum((d.importe for d in incluidas), Decimal(0))


def _linea(detalle: EntradaDetalle) -> LineaFactura:
    if not detalle.incluido or detalle.cantidad is None or detalle.factor_conversion is None:
        return LineaFactura(detalle=detalle, cantidad_base=None, costo_neto=None)
    base = costos.unidades_base(detalle.cantidad, detalle.factor_conversion)
    try:
        neto = costos.costo_neto_unitario(
            cantidad=detalle.cantidad,
            costo_unitario=detalle.costo_unitario,
            descuento=detalle.descuento,
            factor_conversion=detalle.factor_conversion,
        )
    except (costos.DatosInsuficientes, costos.CostoNegativo):
        neto = None
    return LineaFactura(detalle=detalle, cantidad_base=base, costo_neto=neto)


def obtener(bd: Session, factura_id: int) -> Factura:
    factura = repositorio.por_id(bd, factura_id)
    if factura is None or factura.estado not in repositorio.ESTADOS_VISIBLES:
        # Un borrador no se consulta como factura: vive en Entradas de inventario.
        raise NoEncontrada(factura_id)
    return factura


def detallar(bd: Session, factura_id: int) -> DetalleFactura:
    factura = obtener(bd, factura_id)
    detalles = sorted(factura.entrada.detalles, key=lambda d: d.orden)
    return DetalleFactura(
        factura=factura,
        archivo=repositorio.archivo_de_factura(bd, factura),
        lineas=[_linea(detalle) for detalle in detalles],
        suma_lineas=_suma_incluidas(detalles),
    )


def documento(bd: Session, factura_id: int, *, directorio: Path) -> tuple[ArchivoFactura, Path]:
    """Documento original de la factura y su ruta real (RF-38).

    Si la factura no tiene adjunto —una entrada manual, por ejemplo— se distingue de una
    factura inexistente: lo primero se le dice a la persona, lo segundo es un 404."""
    factura = obtener(bd, factura_id)
    archivo = repositorio.archivo_de_factura(bd, factura)
    if archivo is None:
        raise SinArchivo(factura_id)
    ruta = archivos.ruta_absoluta(archivo.ruta_interna, directorio=directorio)
    if not ruta.is_file():
        raise SinArchivo(factura_id)
    return archivo, ruta
