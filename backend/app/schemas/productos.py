"""Contratos de productos, códigos de proveedor y movimientos de inventario
(RF-09 a RF-16)."""

from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.models.enums import EstadoExistencias, TipoMovimiento
from app.schemas.catalogos import CategoriaBreve, UnidadBreve
from app.schemas.comunes import (
    CantidadNoNegativa,
    CantidadPositiva,
    CantidadSalida,
    CostoSalida,
    Descripcion,
    EntradaEstricta,
    FactorConversion,
    FactorSalida,
    Motivo,
    Texto,
    no_nulo,
)
from app.schemas.proveedores import ProveedorBreve

# Código interno: el que usa el almacén. Se normaliza a mayúsculas (ver servicio).
CodigoInterno = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
# Código con el que el proveedor identifica el producto en sus facturas (RF-11).
CodigoProveedor = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class CodigoProveedorEntrada(EntradaEstricta):
    proveedor_id: int
    codigo: CodigoProveedor
    # Unidades base por unidad del proveedor; nulo si el proveedor usa la unidad base.
    factor_conversion: FactorConversion | None = None


class CodigoProveedorSalida(BaseModel):
    proveedor: ProveedorBreve
    codigo: str
    factor_conversion: FactorSalida | None


class ProductoEntrada(EntradaEstricta):
    """Alta de producto (RF-09, RF-10, RF-11, RF-12, RF-14)."""

    # Sin él, el sistema asigna el siguiente de la categoría.
    codigo_interno: CodigoInterno | None = None
    nombre: Texto
    descripcion: Descripcion | None = None
    categoria_id: int | None = None
    unidad_base_id: int
    punto_reorden: CantidadNoNegativa = Decimal(0)
    # Genera el movimiento INICIAL del producto (RF-12); cero no genera movimiento.
    existencias_iniciales: CantidadNoNegativa = Decimal(0)
    codigos_proveedor: list[CodigoProveedorEntrada] = Field(default_factory=list)


class ProductoActualizar(EntradaEstricta):
    """PATCH parcial: se aplican solo los campos presentes en la solicitud.

    `activo: false` desactiva el producto y conserva su historial (RN-08); las
    existencias no se editan por aquí, se mueven con `POST /productos/{id}/movimientos`
    (RN-02). Si se envía `codigos_proveedor`, la lista reemplaza por completo la anterior."""

    codigo_interno: CodigoInterno | None = None
    nombre: Texto | None = None
    descripcion: Descripcion | None = None
    categoria_id: int | None = None
    unidad_base_id: int | None = None
    punto_reorden: CantidadNoNegativa | None = None
    activo: bool | None = None
    codigos_proveedor: list[CodigoProveedorEntrada] | None = None

    # Descripción y categoría se vacían con `null`; el resto de campos no lo admite.
    _sin_nulos = field_validator(
        "codigo_interno",
        "nombre",
        "unidad_base_id",
        "punto_reorden",
        "activo",
        "codigos_proveedor",
        mode="before",
    )(no_nulo)


class ProductoResumen(BaseModel):
    """Fila del listado de productos. `estado_existencias` lo calcula el backend
    (`services/reorden`): el frontend no repite el umbral (RN-25)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    codigo_interno: str
    nombre: str
    categoria: CategoriaBreve | None
    unidad_base: UnidadBreve
    existencias: CantidadSalida
    punto_reorden: CantidadSalida
    # Nulo mientras no haya un costo normal confirmado (RN-15; issue 07).
    costo_habitual: CostoSalida | None
    activo: bool
    estado_existencias: EstadoExistencias


class ProductoDetalle(ProductoResumen):
    descripcion: str | None
    codigos_proveedor: list[CodigoProveedorSalida]
    creado_en: datetime
    actualizado_en: datetime


class SalidaManual(EntradaEstricta):
    """Salida manual de inventario (RF-13): la cantidad se resta de las existencias."""

    tipo: Literal[TipoMovimiento.SALIDA]
    cantidad: CantidadPositiva
    motivo: Motivo


class AjusteConteo(EntradaEstricta):
    """Ajuste por conteo físico (RF-13, RN-03): se registra la diferencia entre el
    conteo y las existencias registradas."""

    tipo: Literal[TipoMovimiento.AJUSTE]
    conteo_fisico: CantidadNoNegativa
    motivo: Motivo


MovimientoEntrada = Annotated[SalidaManual | AjusteConteo, Field(discriminator="tipo")]


class MovimientoSalida(BaseModel):
    """Movimiento del libro mayor (RF-15). `cantidad` lleva signo: negativa en salidas.

    El origen por factura (proveedor y documento) se añade con las entradas de la
    issue 06; hasta entonces todos los movimientos son iniciales, salidas o ajustes."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    tipo: TipoMovimiento
    cantidad: CantidadSalida
    existencias_anterior: CantidadSalida
    existencias_posterior: CantidadSalida
    motivo: str | None
    fecha: datetime


class ResultadoMovimientoSalida(BaseModel):
    """Respuesta de un movimiento registrado: lo que la pantalla necesita mostrar.

    `estado_anterior` y `estado_existencias` vienen los dos calculados por el backend. Si
    difieren, el movimiento acaba de generar o de resolver una alerta de reabastecimiento y
    la interfaz lo anuncia (RF-08, RN-22, RN-24). Se envían los dos para que el frontend no
    tenga que comparar existencias con el punto de reorden ni fiarse de la fila que tenía
    cargada (RN-25)."""

    model_config = ConfigDict(from_attributes=True)

    movimiento_id: int
    producto_id: int
    tipo: TipoMovimiento
    cantidad: CantidadSalida
    existencias_anterior: CantidadSalida
    existencias_posterior: CantidadSalida
    estado_anterior: EstadoExistencias
    estado_existencias: EstadoExistencias
