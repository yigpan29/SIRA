"""Facturas registradas (RF-36 a RF-39). Solo traduce HTTP ↔ servicio.

Es un módulo de lectura: la factura se guarda al confirmar la entrada (RF-36). Todas las
rutas exigen sesión, y el documento original se sirve desde aquí, nunca desde una ruta
pública (RNF-04, CP-18).

Un borrador no se consulta aquí: vive en Entradas de inventario, donde todavía se puede
corregir (PRD §5.6, §5.7)."""

from datetime import date
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.documentos import MENSAJE_SIN_ARCHIVO, directorio_archivos, respuesta_de_documento
from app.db.session import obtener_sesion
from app.models.enums import EstadoFactura
from app.schemas.comunes import Pagina
from app.schemas.entradas import ArchivoSalida, ProductoCandidato
from app.schemas.errores import ErrorRespuesta
from app.schemas.facturas import FacturaDetalleSalida, FacturaResumen, LineaFacturaSalida
from app.schemas.proveedores import ProveedorBreve
from app.services import entradas, facturas

router = APIRouter(prefix="/facturas", tags=["facturas"])

MENSAJE_NO_EXISTE = "La factura no existe."
ERRORES = {404: {"model": ErrorRespuesta}}


def _proveedor_breve(proveedor: Any) -> ProveedorBreve | None:
    return ProveedorBreve.model_validate(proveedor) if proveedor is not None else None


def _resumen(resumen: facturas.ResumenFactura) -> FacturaResumen:
    factura = resumen.factura
    return FacturaResumen(
        id=factura.id,
        entrada_id=factura.entrada_id,
        numero_original=factura.numero_original,
        fecha=factura.fecha,
        proveedor=_proveedor_breve(factura.proveedor),
        moneda=factura.moneda,
        subtotal=factura.subtotal,
        descuento=factura.descuento,
        impuesto=factura.impuesto,
        total=factura.total,
        estado=factura.estado.value,
        total_lineas=resumen.total_lineas,
        lineas_incluidas=resumen.lineas_incluidas,
        tiene_archivo=resumen.tiene_archivo,
    )


def _linea(linea: facturas.LineaFactura) -> LineaFacturaSalida:
    detalle = linea.detalle
    return LineaFacturaSalida(
        id=detalle.id,
        orden=detalle.orden,
        codigo=detalle.codigo,
        descripcion=detalle.descripcion,
        producto=(
            ProductoCandidato.model_validate(detalle.producto)
            if detalle.producto is not None
            else None
        ),
        cantidad=detalle.cantidad,
        unidad=detalle.unidad,
        factor_conversion=detalle.factor_conversion,
        cantidad_base=linea.cantidad_base,
        costo_unitario=detalle.costo_unitario,
        descuento=detalle.descuento,
        importe=detalle.importe,
        costo_neto=linea.costo_neto,
        tipo_costo=detalle.tipo_costo.value if detalle.tipo_costo is not None else None,
        incluido=detalle.incluido,
    )


def _detalle(detalle: facturas.DetalleFactura) -> FacturaDetalleSalida:
    factura = detalle.factura
    entrada = factura.entrada
    return FacturaDetalleSalida(
        id=factura.id,
        entrada_id=factura.entrada_id,
        numero_original=factura.numero_original,
        numero_normalizado=factura.numero_normalizado,
        fecha=factura.fecha,
        proveedor=_proveedor_breve(factura.proveedor),
        moneda=factura.moneda,
        subtotal=factura.subtotal,
        descuento=factura.descuento,
        impuesto=factura.impuesto,
        total=factura.total,
        estado=factura.estado.value,
        estado_entrada=entrada.estado.value,
        origen_entrada=entrada.origen.value,
        fecha_confirmacion=entrada.fecha_confirmacion,
        motivo=entrada.motivo,
        lineas=[_linea(linea) for linea in detalle.lineas],
        suma_lineas=detalle.suma_lineas,
        archivo=(
            ArchivoSalida.model_validate(detalle.archivo) if detalle.archivo is not None else None
        ),
    )


@router.get("", response_model=Pagina[FacturaResumen])
def listar(
    busqueda: str | None = Query(None, max_length=200, description="Número o proveedor"),
    proveedor_id: int | None = Query(None, ge=1),
    producto_id: int | None = Query(
        None, ge=1, description="Facturas que contienen alguna línea de este producto"
    ),
    desde: date | None = Query(None, description="Fecha de la factura, inclusive"),
    hasta: date | None = Query(None, description="Fecha de la factura, inclusive"),
    estado: EstadoFactura | None = Query(None),
    orden: facturas.OrdenFacturas | None = Query(
        None, description="`fecha`, `numero` o `total`; con «-» delante, descendente."
    ),
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(20, ge=1, le=100),
    bd: Session = Depends(obtener_sesion),
) -> Pagina[FacturaResumen]:
    """Listado con los filtros de RF-39 combinados.

    Una factura aparece una sola vez aunque varias de sus líneas coincidan con el
    producto buscado."""
    elementos, total = facturas.listar(
        bd,
        busqueda=busqueda,
        proveedor_id=proveedor_id,
        producto_id=producto_id,
        desde=desde,
        hasta=hasta,
        estado=estado,
        orden=orden,
        pagina=pagina,
        por_pagina=por_pagina,
    )
    return Pagina.de([_resumen(e) for e in elementos], total, pagina, por_pagina)


@router.get("/{factura_id}", response_model=FacturaDetalleSalida, responses=ERRORES)
def consultar(factura_id: int, bd: Session = Depends(obtener_sesion)) -> FacturaDetalleSalida:
    """Detalle del documento: datos generales, líneas y adjunto (RF-37).

    Las líneas excluidas vienen marcadas: están en la factura pero no movieron
    existencias ni costos (RF-30)."""
    try:
        return _detalle(facturas.detallar(bd, factura_id))
    except facturas.NoEncontrada:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None


@router.get("/{factura_id}/archivo", responses=ERRORES)
def descargar_archivo(
    factura_id: int,
    request: Request,
    bd: Session = Depends(obtener_sesion),
    directorio: Path = Depends(directorio_archivos),
) -> FileResponse:
    """Devuelve el documento original para verlo o descargarlo (RF-38, CP-18).

    Si la factura no tiene adjunto se dice así, que no es lo mismo que una factura que no
    existe."""
    try:
        archivo, ruta = facturas.documento(bd, factura_id, directorio=directorio)
    except facturas.NoEncontrada:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None
    except entradas.SinArchivo:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_SIN_ARCHIVO) from None
    return respuesta_de_documento(archivo, ruta, request=request)
