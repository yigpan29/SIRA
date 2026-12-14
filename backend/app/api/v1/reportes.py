"""Consultas y exportaciones de los cuatro reportes, con servicios compartidos."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response, status
from pydantic import AwareDatetime
from sqlalchemy.orm import Session

from app.api import exportaciones, presentacion
from app.api.errores import error_en_campo
from app.db.session import obtener_sesion
from app.models.enums import EstadoEntrada, OrigenEntrada, EstadoExistencias, EstadoFactura, TipoCosto
from app.schemas.comunes import Pagina
from app.schemas.costos import HistorialCostosSalida
from app.schemas.errores import ErrorRespuesta
from app.schemas.exportaciones import FormatoExportacion, zona_valida
from app.schemas.entradas import EntradaResumen
from app.schemas.facturas import FacturaResumen
from app.schemas.productos import ProductoResumen
from app.schemas.proveedores import ProveedorBreve
from app.services import costos, entradas, facturas, productos

router = APIRouter(prefix="/reportes", tags=["reportes"])

ERRORES = {422: {"model": ErrorRespuesta}}


def zona_exportacion(zona_horaria: str = Query("America/Panama", max_length=100)) -> str:
    try:
        return zona_valida(zona_horaria)
    except ValueError:
        raise error_en_campo(status.HTTP_422_UNPROCESSABLE_CONTENT, "zona_horaria", "La zona horaria no es válida.") from None


@router.get("/inventario/exportar", response_model=None)
@router.get("/inventario", response_model=Pagina[ProductoResumen])
def inventario(
    request: Request,
    formato: FormatoExportacion = Query("pdf"),
    zona_horaria: str = Depends(zona_exportacion),
    categoria_id: int | None = Query(None, ge=1),
    proveedor_id: int | None = Query(None, ge=1),
    estado_existencias: EstadoExistencias | None = Query(
        None, description="AGOTADO, REABASTECER, DISPONIBLE o INACTIVO"
    ),
    activo: bool | None = Query(None),
    busqueda: str | None = Query(None, max_length=200),
    orden: productos.OrdenProductos | None = Query(None),
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(20, ge=1, le=100),
    bd: Session = Depends(obtener_sesion),
) -> Pagina[ProductoResumen] | Response:
    """Inventario y puntos de reorden (RF-45): existencias, punto de reorden y estado.

    Es la consulta de Productos con los filtros que pide el reporte —categoría, proveedor y
    estado—, de modo que el estado de cada fila lo calcula la misma regla que usan el
    listado, la campana y el dashboard (RN-25). Por eso un recuento aquí nunca puede
    discrepar del indicador del dashboard (CP-19)."""
    elementos, total = productos.listar(
        bd,
        busqueda=busqueda,
        categoria_id=categoria_id,
        proveedor_id=proveedor_id,
        activo=activo,
        estado_existencias=estado_existencias,
        orden=orden,
        pagina=1 if request.url.path.endswith("/exportar") else pagina,
        por_pagina=None if request.url.path.endswith("/exportar") else por_pagina,
    )
    if request.url.path.endswith("/exportar"):
        return exportaciones.respuesta(bd, request, "inventario",
            exportaciones.inventario([presentacion.producto_resumen(p) for p in elementos]), formato, zona_horaria)
    return Pagina.de(
        [presentacion.producto_resumen(producto) for producto in elementos],
        total,
        pagina,
        por_pagina,
    )


@router.get("/entradas/exportar", response_model=None)
@router.get("/entradas", response_model=Pagina[EntradaResumen])
def entradas_de_inventario(
    request: Request,
    formato: FormatoExportacion = Query("pdf"),
    zona_horaria: str = Depends(zona_exportacion),
    proveedor_id: int | None = Query(None, ge=1),
    producto_id: int | None = Query(None, ge=1),
    estado: EstadoEntrada | None = Query(None),
    origen: OrigenEntrada | None = Query(None),
    desde: AwareDatetime | None = Query(None),
    hasta: AwareDatetime | None = Query(None),
    orden: entradas.OrdenEntradas | None = Query(None),
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(20, ge=1, le=100),
    bd: Session = Depends(obtener_sesion),
) -> Pagina[EntradaResumen] | Response:
    if desde is not None and hasta is not None and desde >= hasta:
        raise error_en_campo(422, "hasta", "La fecha final debe ser posterior a la inicial.")
    exportar = request.url.path.endswith("/exportar")
    elementos, total = entradas.listar(
        bd, proveedor_id=proveedor_id, producto_id=producto_id, estado=estado, origen=origen,
        desde=desde, hasta=hasta, orden=orden, pagina=1 if exportar else pagina,
        por_pagina=None if exportar else por_pagina,
    )
    filas = [presentacion.entrada_resumen(bd, e) for e in elementos]
    if exportar:
        return exportaciones.respuesta(bd, request, "entradas", exportaciones.entradas(filas), formato, zona_horaria)
    return Pagina.de(filas, total, pagina, por_pagina)


@router.get("/facturas/exportar", response_model=None)
@router.get("/facturas", response_model=Pagina[FacturaResumen])
def facturas_registradas(
    request: Request,
    formato: FormatoExportacion = Query("pdf"),
    zona_horaria: str = Depends(zona_exportacion),
    proveedor_id: int | None = Query(None, ge=1),
    producto_id: int | None = Query(
        None, ge=1, description="Facturas que contienen alguna línea de este producto"
    ),
    desde: date | None = Query(None, description="Fecha impresa en la factura, inclusive"),
    hasta: date | None = Query(None, description="Fecha impresa en la factura, inclusive"),
    estado: EstadoFactura | None = Query(None),
    busqueda: str | None = Query(None, max_length=200),
    orden: facturas.OrdenFacturas | None = Query(None),
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(20, ge=1, le=100),
    bd: Session = Depends(obtener_sesion),
) -> Pagina[FacturaResumen] | Response:
    """Facturas registradas (RF-46), con los filtros por proveedor, producto y período.

    Es la consulta del módulo de Facturas: una factura aparece una sola vez aunque varias
    de sus líneas coincidan con el producto buscado. Solo incluye documentos confirmados
    o revertidos. `desde` y `hasta` son fechas, no
    instantes, porque filtran la fecha **impresa** en el documento."""
    if desde is not None and hasta is not None and desde > hasta:
        raise error_en_campo(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "hasta",
            "La fecha final no puede ser anterior a la inicial.",
        )
    elementos, total = facturas.listar(
        bd,
        solo_registradas=True,
        busqueda=busqueda,
        proveedor_id=proveedor_id,
        producto_id=producto_id,
        desde=desde,
        hasta=hasta,
        estado=estado,
        orden=orden,
        pagina=1 if request.url.path.endswith("/exportar") else pagina,
        por_pagina=None if request.url.path.endswith("/exportar") else por_pagina,
    )
    if request.url.path.endswith("/exportar"):
        return exportaciones.respuesta(bd, request, "facturas",
            exportaciones.facturas([presentacion.factura_resumen(f) for f in elementos]), formato, zona_horaria)
    return Pagina.de(
        [presentacion.factura_resumen(resumen) for resumen in elementos],
        total,
        pagina,
        por_pagina,
    )


@router.get("/variaciones-costo/exportar", response_model=None)
@router.get("/variaciones-costo", response_model=HistorialCostosSalida, responses=ERRORES)
def variaciones_de_costo(
    request: Request,
    formato: FormatoExportacion = Query("pdf"),
    zona_horaria: str = Depends(zona_exportacion),
    producto_id: int | None = Query(None, ge=1),
    proveedor_id: int | None = Query(None, ge=1),
    tipo: TipoCosto | None = Query(None, description="NORMAL o PROMOCIONAL"),
    desde: Annotated[
        AwareDatetime | None,
        Query(description="Instante que abre el rango, incluido. Con zona horaria."),
    ] = None,
    hasta: Annotated[
        AwareDatetime | None,
        Query(description="Instante que cierra el rango, NO incluido. Con zona horaria."),
    ] = None,
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(20, ge=1, le=100),
    bd: Session = Depends(obtener_sesion),
) -> HistorialCostosSalida | Response:
    """Variaciones de costos (RF-47): aumentos, disminuciones y promociones registradas.

    Es el historial de costos de la issue 07 sin acotar a un producto
    (`services/costos.variaciones`), con el producto en cada fila. Las compras al mismo
    costo no son una variación y no se listan, igual que en la ficha del producto; la
    primera compra sí, con `costo_anterior` nulo y sentido `SIN_REFERENCIA`, nunca con un
    0 % inventado (RN-13, RN-15).

    Los aumentos y las disminuciones se distinguen por el `sentido` de la variación y las
    promociones por su `tipo`: una promoción nunca sustituyó el costo habitual (RN-14).

    `desde` y `hasta` son **instantes con zona horaria** y el rango es semiabierto
    (`desde <= fecha < hasta`), porque `historial_costo.fecha` es `timestamptz` y el día
    que ve la persona depende de su zona (AGENTS §9).

    `proveedores` son los que aparecen en las variaciones de todo el catálogo —no los de
    la página ni los del filtro aplicado—, que son las únicas opciones de filtro que
    devolverían filas."""
    if desde is not None and hasta is not None and desde >= hasta:
        raise error_en_campo(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "hasta",
            "La fecha final debe ser posterior a la inicial.",
        )
    filtros = costos.FiltrosHistorial(
        producto_id=producto_id,
        proveedor_id=proveedor_id,
        tipo=tipo,
        desde=desde,
        hasta=hasta,
    )
    filas, total = costos.variaciones(
        bd, filtros=filtros, pagina=1 if request.url.path.endswith("/exportar") else pagina,
        por_pagina=None if request.url.path.endswith("/exportar") else por_pagina
    )
    if request.url.path.endswith("/exportar"):
        return exportaciones.respuesta(bd, request, "variaciones-costo",
            exportaciones.variaciones([presentacion.costo_historico(f) for f in filas]), formato, zona_horaria)
    pagina_salida = Pagina.de(
        [presentacion.costo_historico(fila) for fila in filas], total, pagina, por_pagina
    )
    return HistorialCostosSalida(
        **pagina_salida.model_dump(),
        proveedores=[
            ProveedorBreve.model_validate(proveedor)
            for proveedor in costos.proveedores_del_historial(bd)
        ],
    )
