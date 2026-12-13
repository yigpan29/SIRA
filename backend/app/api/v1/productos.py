"""Productos, existencias y movimientos (RF-09 a RF-16). Solo traduce HTTP ↔ servicio.

El estado de existencias de cada producto lo calcula `services/reorden` (RN-25); aquí
solo se copia en la respuesta."""

from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.dependencias import requerir_sesion
from app.api.errores import error_en_campo
from app.db.session import obtener_sesion
from app.models.enums import EstadoExistencias, TipoMovimiento
from app.models.producto import Producto
from app.schemas.comunes import CantidadNoNegativa, Pagina
from app.schemas.entradas import VariacionSalida
from app.schemas.errores import ErrorRespuesta
from app.schemas.productos import (
    CodigoProveedorEntrada,
    CodigoProveedorSalida,
    MovimientoEntrada,
    MovimientoSalida,
    ProductoActualizar,
    ProductoDetalle,
    ProductoEntrada,
    ProductoResumen,
    ResultadoMovimientoSalida,
)
from app.schemas.proveedores import ProveedorBreve
from app.services import costos, inventario, productos, reorden
from app.services.autenticacion import SesionActiva
from app.services.productos import CodigoDeProveedor

router = APIRouter(prefix="/productos", tags=["productos"])

MENSAJE_NO_EXISTE = "El producto no existe."
ERRORES = {
    404: {"model": ErrorRespuesta},
    409: {"model": ErrorRespuesta},
    422: {"model": ErrorRespuesta},
}


# ---------- traducción de errores de negocio ----------


def _cantidad(valor: Decimal) -> str:
    """Cantidad legible en un mensaje: sin ceros sobrantes ("12.5", no "12.5000")."""
    return format(valor.normalize(), "f")


def _error_http(error: Exception) -> HTTPException:
    """Error de negocio → respuesta HTTP en español (PRD §10)."""
    if isinstance(error, productos.NoEncontrado | inventario.ProductoNoEncontrado):
        return HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE)
    if isinstance(error, productos.CodigoInternoDuplicado):
        return error_en_campo(
            status.HTTP_409_CONFLICT,
            "codigo_interno",
            f"Ya existe un producto con el código interno «{error.codigo}».",
        )
    if isinstance(error, productos.CodigoInternoDeProveedor):
        return error_en_campo(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "codigo_interno",
            f"El código interno «{error.codigo}» no puede ser igual al código del proveedor.",
        )
    if isinstance(error, productos.CodigoProveedorEnUso):
        if error.codigo and error.producto:
            mensaje = (
                f"El código de proveedor «{error.codigo}» ya está asignado al producto "
                f"«{error.producto}»."
            )
        else:
            mensaje = "Uno de los códigos de proveedor ya está asignado a otro producto."
        return HTTPException(status.HTTP_409_CONFLICT, mensaje)
    if isinstance(error, productos.CodigoProveedorRepetido):
        return HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"El código de proveedor «{error.codigo}» está repetido para el mismo proveedor.",
        )
    if isinstance(error, productos.CategoriaNoValida):
        return error_en_campo(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "categoria_id", "La categoría no existe o está desactivada."
        )
    if isinstance(error, productos.UnidadNoValida):
        return error_en_campo(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "unidad_base_id",
            "La unidad de medida no existe o está desactivada.",
        )
    if isinstance(error, productos.ProveedorNoValido):
        return HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Uno de los proveedores no existe o está desactivado. Reactívalo antes de asociarle códigos.",
        )
    if isinstance(error, productos.UnidadNoModificable):
        return error_en_campo(
            status.HTTP_409_CONFLICT,
            "unidad_base_id",
            "La unidad base no se puede cambiar porque el producto ya tiene movimientos en esa unidad.",
        )
    if isinstance(error, inventario.ProductoInactivo):
        return HTTPException(
            status.HTTP_409_CONFLICT,
            "El producto está desactivado. Reactívalo para registrar movimientos.",
        )
    if isinstance(error, inventario.ExistenciasInsuficientes):
        return HTTPException(
            status.HTTP_409_CONFLICT,
            "La salida supera las existencias registradas "
            f"({_cantidad(error.disponibles)}). No se aplicó ningún cambio.",
        )
    if isinstance(error, inventario.CantidadNoPositiva):
        return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "La cantidad debe ser positiva.")
    raise error


ERRORES_NEGOCIO = (
    productos.NoEncontrado,
    productos.CodigoInternoDuplicado,
    productos.CodigoInternoDeProveedor,
    productos.CodigoProveedorEnUso,
    productos.CodigoProveedorRepetido,
    productos.CategoriaNoValida,
    productos.UnidadNoValida,
    productos.ProveedorNoValido,
    productos.UnidadNoModificable,
    inventario.ProductoNoEncontrado,
    inventario.ProductoInactivo,
    inventario.ExistenciasInsuficientes,
    inventario.CantidadNoPositiva,
)


# ---------- presentación ----------


def _resumen(producto: Producto) -> ProductoResumen:
    return ProductoResumen(
        id=producto.id,
        codigo_interno=producto.codigo_interno,
        nombre=producto.nombre,
        categoria=producto.categoria,
        unidad_base=producto.unidad_base,
        existencias=producto.existencias,
        punto_reorden=producto.punto_reorden,
        costo_habitual=producto.costo_habitual,
        activo=producto.activo,
        estado_existencias=reorden.estado_de_producto(producto),
    )


def _detalle(producto: Producto) -> ProductoDetalle:
    codigos = sorted(
        producto.codigos_proveedor, key=lambda c: (c.proveedor.nombre_comercial, c.codigo_proveedor)
    )
    return ProductoDetalle(
        **_resumen(producto).model_dump(),
        descripcion=producto.descripcion,
        codigos_proveedor=[
            CodigoProveedorSalida(
                proveedor=ProveedorBreve.model_validate(c.proveedor),
                codigo=c.codigo_proveedor,
                factor_conversion=c.factor_conversion,
            )
            for c in codigos
        ],
        creado_en=producto.creado_en,
        actualizado_en=producto.actualizado_en,
    )


def _codigos(lista: list[CodigoProveedorEntrada]) -> list[CodigoDeProveedor]:
    return [
        CodigoDeProveedor(
            proveedor_id=c.proveedor_id, codigo=c.codigo, factor_conversion=c.factor_conversion
        )
        for c in lista
    ]


# ---------- rutas ----------


@router.get("", response_model=Pagina[ProductoResumen])
def listar(
    busqueda: str | None = Query(
        None, max_length=200, description="Nombre, código interno o código de proveedor"
    ),
    categoria_id: int | None = None,
    proveedor_id: int | None = Query(None, description="Productos con códigos de ese proveedor"),
    activo: bool | None = Query(None, description="Sin valor: activos e inactivos"),
    estado_existencias: EstadoExistencias | None = None,
    orden: productos.OrdenProductos | None = Query(
        None,
        description="Columna de orden; con «-» delante, descendente. "
        "«estado» va de agotado a inactivo. Sin valor: activos primero, por nombre.",
    ),
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(20, ge=1, le=100),
    bd: Session = Depends(obtener_sesion),
) -> Pagina[ProductoResumen]:
    """Filtros combinables (RF-16): todos se aplican a la vez."""
    elementos, total = productos.listar(
        bd,
        busqueda=busqueda,
        categoria_id=categoria_id,
        proveedor_id=proveedor_id,
        activo=activo,
        estado_existencias=estado_existencias,
        orden=orden,
        pagina=pagina,
        por_pagina=por_pagina,
    )
    return Pagina.de([_resumen(p) for p in elementos], total, pagina, por_pagina)


@router.post("", response_model=ProductoDetalle, status_code=status.HTTP_201_CREATED, responses=ERRORES)
def crear(
    datos: ProductoEntrada,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
) -> ProductoDetalle:
    try:
        producto = productos.crear(
            bd,
            activa.cuenta_id,
            codigo_interno=datos.codigo_interno,
            nombre=datos.nombre,
            unidad_base_id=datos.unidad_base_id,
            descripcion=datos.descripcion,
            categoria_id=datos.categoria_id,
            punto_reorden=datos.punto_reorden,
            existencias_iniciales=datos.existencias_iniciales,
            codigos=_codigos(datos.codigos_proveedor),
        )
    except ERRORES_NEGOCIO as error:
        raise _error_http(error) from None
    return _detalle(productos.obtener(bd, producto.id))


@router.get("/{producto_id}", response_model=ProductoDetalle, responses=ERRORES)
def consultar(producto_id: int, bd: Session = Depends(obtener_sesion)) -> ProductoDetalle:
    try:
        return _detalle(productos.obtener(bd, producto_id))
    except ERRORES_NEGOCIO as error:
        raise _error_http(error) from None


@router.get("/{producto_id}/variacion-costo", response_model=VariacionSalida, responses=ERRORES)
def comparar_costo(
    producto_id: int,
    costo_nuevo: CantidadNoNegativa,
    bd: Session = Depends(obtener_sesion),
) -> VariacionSalida:
    try:
        producto = productos.obtener(bd, producto_id)
    except ERRORES_NEGOCIO as error:
        raise _error_http(error) from None
    variacion = costos.comparar(producto.costo_habitual, costo_nuevo)
    return VariacionSalida(
        costo_anterior=variacion.costo_anterior,
        costo_nuevo=variacion.costo_nuevo,
        diferencia=variacion.diferencia,
        porcentaje=variacion.porcentaje,
        sentido=variacion.sentido,
    )


@router.patch("/{producto_id}", response_model=ProductoDetalle, responses=ERRORES)
def actualizar(
    producto_id: int,
    datos: ProductoActualizar,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
) -> ProductoDetalle:
    """Edición parcial, desactivación (`activo: false`) y reactivación. Las existencias no
    se editan aquí: se mueven con `POST /productos/{id}/movimientos` (RN-02)."""
    cambios = datos.model_dump(exclude_unset=True, exclude={"codigos_proveedor"})
    if "codigos_proveedor" in datos.model_fields_set and datos.codigos_proveedor is not None:
        cambios["codigos_proveedor"] = _codigos(datos.codigos_proveedor)
    try:
        productos.actualizar(bd, producto_id, cambios, activa.cuenta_id)
        return _detalle(productos.obtener(bd, producto_id))
    except ERRORES_NEGOCIO as error:
        raise _error_http(error) from None


@router.get(
    "/{producto_id}/movimientos", response_model=Pagina[MovimientoSalida], responses=ERRORES
)
def listar_movimientos(
    producto_id: int,
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(20, ge=1, le=100),
    bd: Session = Depends(obtener_sesion),
) -> Pagina[MovimientoSalida]:
    """Movimientos del libro mayor, del más reciente al más antiguo (RF-15)."""
    try:
        elementos, total = productos.movimientos(
            bd, producto_id, pagina=pagina, por_pagina=por_pagina
        )
    except ERRORES_NEGOCIO as error:
        raise _error_http(error) from None
    return Pagina.de(
        [MovimientoSalida.model_validate(m) for m in elementos], total, pagina, por_pagina
    )


@router.post(
    "/{producto_id}/movimientos",
    response_model=ResultadoMovimientoSalida,
    status_code=status.HTTP_201_CREATED,
    responses=ERRORES,
)
def registrar_movimiento(
    producto_id: int,
    # Annotated conserva el discriminador `tipo`: con `= Body(...)` FastAPI lo pierde y un 422
    # mezclaría los errores de la salida con los del ajuste.
    datos: Annotated[MovimientoEntrada, Body()],
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
) -> ResultadoMovimientoSalida:
    """Salida manual o ajuste por conteo físico (RF-13, PRD §7.2). Rechaza dejar
    existencias negativas sin aplicar cambios (RN-04, CP-15)."""
    try:
        if datos.tipo is TipoMovimiento.SALIDA:
            resultado = inventario.registrar_salida(
                bd, producto_id, datos.cantidad, datos.motivo, activa.cuenta_id
            )
        else:
            resultado = inventario.registrar_ajuste(
                bd, producto_id, datos.conteo_fisico, datos.motivo, activa.cuenta_id
            )
    except ERRORES_NEGOCIO as error:
        raise _error_http(error) from None
    return ResultadoMovimientoSalida.model_validate(resultado)
