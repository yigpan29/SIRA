"""Contratos del módulo de facturas (RF-36 a RF-39).

Como en el resto de la API, las cifras salen como texto decimal con escala fija y un dato
que no se pudo leer sale como `null`, nunca como cero (RN-18, PRD §8.1)."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.comunes import CantidadSalida, CostoSalida, FactorSalida, ImporteSalida
from app.schemas.entradas import ArchivoSalida, ProductoCandidato
from app.schemas.proveedores import ProveedorBreve


class FacturaBreve(BaseModel):
    """Referencia mínima a una factura: lo justo para nombrarla y enlazarla desde otra
    pantalla, como el historial de costos de un producto (RF-43)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    numero_original: str | None
    fecha: date | None


class FacturaResumen(BaseModel):
    """Fila del listado (RF-37). `lineas_incluidas` son las que movieron inventario: el
    resto está en el documento pero quedó fuera de la entrada (RF-30)."""

    id: int
    entrada_id: int
    numero_original: str | None
    fecha: date | None
    proveedor: ProveedorBreve | None
    subtotal: ImporteSalida | None
    descuento: ImporteSalida | None
    impuesto: ImporteSalida | None
    total: ImporteSalida | None
    estado: str
    total_lineas: int
    lineas_incluidas: int
    tiene_archivo: bool


class LineaFacturaSalida(BaseModel):
    """Línea del documento con lo que entró de verdad al inventario (RF-37).

    `incluido: false` la distingue: permanece en la factura y no modificó existencias ni
    costos (RF-30, RN-17)."""

    id: int
    orden: int
    codigo: str | None
    descripcion: str | None
    producto: ProductoCandidato | None
    cantidad: CantidadSalida | None
    unidad: str | None
    factor_conversion: FactorSalida | None
    # Unidades base que movió la línea; `null` si no entró al inventario.
    cantidad_base: CantidadSalida | None
    costo_unitario: CostoSalida | None
    descuento: ImporteSalida | None
    importe: ImporteSalida | None
    # Costo neto por unidad base con el que se registró el costo (RN-12).
    costo_neto: CostoSalida | None
    tipo_costo: str | None
    incluido: bool


class FacturaDetalleSalida(BaseModel):
    """Documento completo: datos generales, líneas y archivo adjunto (RF-37, RF-38)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    entrada_id: int
    numero_original: str | None
    numero_normalizado: str | None
    fecha: date | None
    proveedor: ProveedorBreve | None
    subtotal: ImporteSalida | None
    descuento: ImporteSalida | None
    impuesto: ImporteSalida | None
    total: ImporteSalida | None
    estado: str
    # Estado y fecha de la entrada que registró el documento.
    estado_entrada: str
    origen_entrada: str
    fecha_confirmacion: datetime | None
    motivo: str | None
    lineas: list[LineaFacturaSalida]
    # Suma de los importes de las líneas incluidas; `null` si alguna no se pudo leer.
    suma_lineas: ImporteSalida | None
    archivo: ArchivoSalida | None
