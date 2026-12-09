"""Contratos de las entradas leídas con IA (RF-19 a RF-26).

Como en el resto de la API, las cantidades, los costos y los factores salen como **texto
decimal con escala fija** (`"40.0000"`), nunca como número JSON (RN-18), y un dato que no
se pudo leer sale como `null`, nunca como cero (PRD §8.1)."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.catalogos import CategoriaSalida, UnidadSalida
from app.schemas.comunes import CantidadSalida, CostoSalida, FactorSalida, ImporteSalida
from app.schemas.proveedores import ProveedorBreve

# --- Documento -----------------------------------------------------------------------


class ArchivoSalida(BaseModel):
    """Metadatos del documento original. El contenido se descarga aparte, con sesión."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre_original: str
    tipo_mime: str
    tamano_bytes: int
    creado_en: datetime


# --- Coincidencias de catálogo (RF-23) -----------------------------------------------


class ProductoCandidato(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    codigo_interno: str
    nombre: str
    categoria: CategoriaSalida | None
    unidad_base: UnidadSalida
    existencias: CantidadSalida
    activo: bool


class CoincidenciaProveedorSalida(BaseModel):
    """`EXACTA` trae `proveedor`; `AMBIGUA`, la lista de candidatos; `NUEVO`, nada.

    Es una sugerencia: hasta que una persona la confirme, la entrada no tiene proveedor
    asignado (RN-01)."""

    tipo: str
    motivo: str | None
    proveedor: ProveedorBreve | None
    candidatos: list[ProveedorBreve]
    # Nombre y RUC tal como vienen en la factura, estén o no en el catálogo (RF-20).
    nombre_leido: str | None
    ruc_leido: str | None


class CoincidenciaProductoSalida(BaseModel):
    tipo: str
    motivo: str | None
    producto: ProductoCandidato | None
    candidatos: list[ProductoCandidato]
    # Factor registrado para ese proveedor y código, como referencia (RN-05). La persona
    # lo confirma por línea antes de registrar nada.
    factor_conversion_conocido: FactorSalida | None


# --- Líneas --------------------------------------------------------------------------


class LineaSalida(BaseModel):
    """Línea leída de la factura. `datos_originales` conserva la lectura tal cual, para
    poder mostrar siempre de dónde viene cada valor."""

    id: int
    orden: int
    codigo: str | None
    descripcion: str | None
    cantidad: CantidadSalida | None
    unidad: str | None
    costo_unitario: CostoSalida | None
    descuento: ImporteSalida | None
    importe: ImporteSalida | None
    # Sugerencia de la IA; la clasificación definitiva la confirma la persona (RN-16).
    promocion_sugerida: bool | None
    observaciones: list[str]
    incluido: bool
    producto_id: int | None
    coincidencia: CoincidenciaProductoSalida


# --- Avisos --------------------------------------------------------------------------


class AvisoSalida(BaseModel):
    tipo: str
    mensaje: str
    entrada_id: int | None
    factura_id: int | None


# --- Factura -------------------------------------------------------------------------


class FacturaExtraidaSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    numero_original: str | None
    numero_normalizado: str | None
    fecha: date | None
    moneda: str | None
    subtotal: ImporteSalida | None
    descuento: ImporteSalida | None
    impuesto: ImporteSalida | None
    total: ImporteSalida | None
    estado: str
    proveedor: ProveedorBreve | None


# --- Entrada -------------------------------------------------------------------------


class EntradaResumen(BaseModel):
    """Fila del listado de entradas."""

    id: int
    origen: str
    estado: str
    fecha: datetime
    proveedor: ProveedorBreve | None
    numero_factura: str | None
    fecha_factura: date | None
    total: ImporteSalida | None
    nombre_archivo: str | None
    total_lineas: int
    # Último fallo de lectura, si lo hubo (RF-26).
    extraccion_error: str | None


class EntradaDetalleSalida(BaseModel):
    """Todo lo que la pantalla de revisión necesita, en una sola respuesta."""

    id: int
    origen: str
    estado: str
    fecha: datetime
    motivo: str | None
    factura: FacturaExtraidaSalida | None
    archivo: ArchivoSalida | None
    proveedor_sugerido: CoincidenciaProveedorSalida
    lineas: list[LineaSalida]
    avisos: list[AvisoSalida]
    # Suma de los importes de las líneas incluidas; `null` si alguna no se pudo leer.
    suma_lineas: ImporteSalida | None
    # Rastro de la lectura (RF-20, RNF-13).
    extraccion_modelo: str | None
    extraccion_fecha: datetime | None
    extraccion_error: str | None
    extraccion_intentos: int


class ConteoEstados(BaseModel):
    """Cuántas entradas hay en cada estado, para las pestañas del listado."""

    estado: str
    total: int
