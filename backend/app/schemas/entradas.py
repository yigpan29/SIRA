"""Contratos de las entradas de inventario (RF-19 a RF-34).

Como en el resto de la API, las cantidades, los costos y los factores salen como **texto
decimal con escala fija** (`"40.0000"`), nunca como número JSON (RN-18), y un dato que no
se pudo leer sale como `null`, nunca como cero (PRD §8.1)."""

from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.models.enums import EstadoExistencias, TipoCosto
from app.schemas.catalogos import CategoriaSalida, UnidadSalida
from app.schemas.comunes import (
    CantidadNoNegativa,
    CantidadPositiva,
    CantidadSalida,
    CostoSalida,
    Descripcion,
    EntradaEstricta,
    FactorConversion,
    FactorSalida,
    ImporteSalida,
    Motivo,
    Texto,
    con_escala,
    no_nulo,
)
from app.schemas.productos import CodigoInterno, CodigoProveedor
from app.schemas.proveedores import (
    Correo,
    Direccion,
    ProveedorBreve,
    Ruc,
    Telefono,
)

# Importes y costos de entrada: las mismas escalas que sus columnas (RN-18).
ImporteNoNegativo = Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=2), con_escala(2)]
CostoNoNegativo = Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=4), con_escala(4)]
# Número de factura y unidad tal como aparecen en el documento.
NumeroFactura = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
UnidadFactura = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
CodigoLinea = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]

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


class VariacionSalida(BaseModel):
    """Comparación del costo nuevo con el habitual anterior (RF-40, RN-13).

    `porcentaje` nulo es `N/D` en la interfaz: sin costo anterior, o anterior cero. Nunca
    un 0 % inventado."""

    costo_anterior: CostoSalida | None
    costo_nuevo: CostoSalida
    diferencia: CostoSalida | None
    porcentaje: ImporteSalida | None
    sentido: Literal["AUMENTO", "DISMINUCION", "IGUAL", "SIN_REFERENCIA", "PROMOCIONAL"]


class ProductoPropuestoSalida(BaseModel):
    """Producto que se dará de alta al confirmar la entrada (RF-29)."""

    codigo_interno: str | None = None
    nombre: str
    descripcion: str | None = None
    categoria_id: int | None = None
    unidad_base_id: int
    punto_reorden: CantidadSalida | None = None
    codigo_proveedor: str | None = None


class CodigoPrevistoSalida(BaseModel):
    """Código interno que recibiría un producto propuesto. No queda reservado."""

    codigo: str


class ProveedorPropuestoSalida(BaseModel):
    """Proveedor que se dará de alta al confirmar la entrada (RF-29)."""

    nombre_comercial: str
    ruc: str | None = None
    telefono: str | None = None
    correo: str | None = None
    direccion: str | None = None


class LineaSalida(BaseModel):
    """Línea de la factura: lo leído, lo corregido y lo que entraría al confirmar.

    Los campos de previsualización (`cantidad_base`, `costo_neto`, `variacion`,
    `existencias_*`) se calculan al consultar con el mismo servicio de costos que usará
    la confirmación, así que lo que se muestra es lo que se registrará (RF-32)."""

    id: int
    orden: int
    codigo: str | None
    descripcion: str | None
    cantidad: CantidadSalida | None
    unidad: str | None
    factor_conversion: FactorSalida | None
    costo_unitario: CostoSalida | None
    descuento: ImporteSalida | None
    importe: ImporteSalida | None
    # Sugerencia de la IA; la clasificación definitiva la confirma la persona (RN-16).
    promocion_sugerida: bool | None
    inconsistencias_monetarias: list[str] = []
    evidencia_monetaria: list[str] = []
    # Lo que la persona eligió explícitamente, o `null` si no eligió nada.
    tipo_costo: str | None
    # Con lo que se registraría la línea si se confirmara ahora: el factor implícito
    # cuando la factura ya viene en la unidad base del producto (RN-05) y `NORMAL` cuando
    # la línea no tiene descuento (RN-16). `null` significa que falta decidirlo, y
    # entonces hay un requisito que lo dice. La pantalla los muestra como valor por
    # omisión, nunca como una elección de la persona.
    factor_efectivo: FactorSalida | None
    tipo_costo_efectivo: str | None
    observaciones: list[str]
    incluido: bool
    # `true` si la línea vino del documento: esas no se borran, se excluyen (RF-30).
    leida: bool
    producto_id: int | None
    # Producto ya asociado a la línea (RF-28) y producto por crear al confirmar (RF-29).
    producto: ProductoCandidato | None
    producto_nuevo: ProductoPropuestoSalida | None
    # Código que recibiría ese producto si se confirmara ahora. No queda reservado.
    codigo_previsto: str | None
    coincidencia: CoincidenciaProductoSalida
    # Unidades base que entrarían (cantidad × factor, RN-05).
    cantidad_base: CantidadSalida | None
    # Costo neto por unidad base (RN-12) y su variación frente al habitual (RF-40).
    costo_neto: CostoSalida | None
    variacion: VariacionSalida | None
    existencias_anterior: CantidadSalida | None
    existencias_resultantes: CantidadSalida | None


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


class RequisitoSalida(BaseModel):
    """Algo que falta para poder confirmar (RF-33). `linea_id` lo sitúa en una línea."""

    mensaje: str
    linea_id: int | None


class TotalesManualSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    subtotal: ImporteSalida | None
    impuesto: ImporteSalida | None
    total: ImporteSalida | None
    tasa_impuesto: ImporteSalida


class EntradaDetalleSalida(BaseModel):
    inconsistencias_monetarias: list[str] = []
    """Todo lo que la pantalla de revisión necesita, en una sola respuesta."""

    id: int
    origen: str
    estado: str
    fecha: datetime
    fecha_confirmacion: datetime | None
    motivo: str | None
    totales_manual: TotalesManualSalida | None = None
    # Proveedor confirmado por la persona (RF-28) y proveedor por crear (RF-29).
    proveedor: ProveedorBreve | None
    proveedor_nuevo: ProveedorPropuestoSalida | None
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
    # Lo que falta para confirmar, y si ya se puede (RF-33). La interfaz muestra esta
    # lista y deshabilita el botón: es la misma validación que aplica el backend.
    requisitos: list[RequisitoSalida]
    puede_confirmarse: bool


class ConteoEstados(BaseModel):
    """Cuántas entradas hay en cada estado, para las pestañas del listado."""

    estado: str
    total: int


# --- Corrección del borrador (RF-28 a RF-31) -----------------------------------------
#
# Todas las entradas de escritura son estrictas: un campo desconocido es un 422, no se
# ignora en silencio. Y todas son PATCH parciales: se aplica solo lo que viene, de modo
# que la pantalla puede guardar un campo sin reenviar el resto (`exclude_unset`).


class ProveedorNuevoEntrada(EntradaEstricta):
    """Proveedor por dar de alta al confirmar (RF-29). Mismos datos que el alta normal."""

    nombre_comercial: Texto
    ruc: Ruc | None = None
    telefono: Telefono | None = None
    correo: Correo | None = None
    direccion: Direccion | None = None


class ProductoNuevoEntrada(EntradaEstricta):
    """Producto por dar de alta al confirmar (RF-29).

    `codigo_proveedor` se guarda como código externo del proveedor de esta factura, con
    el factor que se confirme en la línea: así la próxima factura lo reconoce (RF-11)."""

    # Sin él, el sistema asigna uno al confirmar (`services/productos`).
    codigo_interno: CodigoInterno | None = None
    nombre: Texto
    descripcion: Descripcion | None = None
    categoria_id: int | None = None
    unidad_base_id: int
    punto_reorden: CantidadNoNegativa = Decimal(0)
    codigo_proveedor: CodigoProveedor | None = None


class EntradaCorregir(EntradaEstricta):
    revision_monetaria: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=500)] | None = None
    """Datos generales de la entrada y de su factura (RF-28).

    `proveedor_id` y `proveedor_nuevo` son excluyentes: fijar uno borra el otro. Los
    importes se admiten vacíos (`null`) porque una factura puede no dejarlos leer: un
    dato ausente nunca se completa con un cero (PRD §8.1)."""

    proveedor_id: int | None = None
    proveedor_nuevo: ProveedorNuevoEntrada | None = None
    motivo: Motivo | None = None
    numero: NumeroFactura | None = None
    fecha: date | None = None
    # Solo el descuento global: subtotal, impuesto y total se calculan de las líneas.
    descuento: ImporteNoNegativo | None = None


class LineaCorregir(EntradaEstricta):
    revision_monetaria: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=500)] | None = None
    """Una línea de la entrada (RF-28, RF-30).

    `incluido: false` la excluye: sigue visible en la factura y no moverá existencias ni
    costos (RF-30). `factor_conversion` son las unidades base que trae cada unidad de la
    factura y lo confirma siempre la persona: no se presupone que una caja sea una
    unidad (RN-05)."""

    producto_id: int | None = None
    producto_nuevo: ProductoNuevoEntrada | None = None
    codigo: CodigoLinea | None = None
    descripcion: Descripcion | None = None
    cantidad: CantidadPositiva | None = None
    unidad: UnidadFactura | None = None
    factor_conversion: FactorConversion | None = None
    costo_unitario: CostoNoNegativo | None = None
    descuento: ImporteNoNegativo | None = None
    importe: ImporteNoNegativo | None = None
    tipo_costo: TipoCosto | None = None
    incluido: bool | None = None

    # Una línea se excluye o se incluye, nunca se deja sin estado.
    _sin_nulos = field_validator("incluido", mode="before")(no_nulo)


class LineaNueva(LineaCorregir):
    """Línea escrita a mano (RF-31). La cantidad es obligatoria; el resto se completa
    mientras se revisa, y la confirmación exige lo que falte."""

    cantidad: CantidadPositiva


class EntradaManualEntrada(EntradaEstricta):
    """Entrada escrita a mano, sin IA (RF-31).

    Sin factura no se crea ningún documento fiscal: se exige el motivo, que es lo que
    identifica el origen de la mercancía (RN-10)."""

    motivo: Motivo | None = None
    proveedor_id: int | None = None
    proveedor_nuevo: ProveedorNuevoEntrada | None = None
    # Opcionales: con número la entrada lleva factura; sin él, no (RN-10).
    numero: NumeroFactura | None = None
    fecha: date | None = None
    lineas: list[LineaNueva] = Field(default_factory=list)


class DescartarAnotacion(EntradaEstricta):
    """Anotación de la lectura que se quiere dejar de ver, identificada por su texto."""

    mensaje: str = Field(min_length=1, max_length=500)


class CancelarEntrada(EntradaEstricta):
    """Cancelación de un borrador (RF-34). El motivo es opcional y queda en auditoría."""

    motivo: Motivo | None = None


# --- Resultado de la confirmación (RF-33) --------------------------------------------


class LineaAplicadaSalida(BaseModel):
    """Qué le hizo la confirmación a una línea: cuánto entró y a qué costo (PRD §11)."""

    linea_id: int
    producto_id: int
    producto_creado: bool
    cantidad_base: CantidadSalida
    existencias_anterior: CantidadSalida
    existencias_posterior: CantidadSalida
    # Estado de existencias antes y después, calculados por el backend. Si difieren, la
    # entrada acaba de resolver o de cambiar la alerta del producto (RF-08, RN-24, CP-14).
    estado_anterior: EstadoExistencias
    estado_posterior: EstadoExistencias
    costo_neto: CostoSalida
    tipo_costo: str
    variacion: VariacionSalida


class ConfirmacionSalida(BaseModel):
    """Resultado de confirmar, con la entrada ya registrada y el resumen de los cambios.

    `ya_estaba_confirmada` indica que la petición no cambió nada: reintentar una
    confirmación no vuelve a sumar existencias (RN-07, CP-06)."""

    entrada: EntradaDetalleSalida
    lineas: list[LineaAplicadaSalida]
    proveedor_creado_id: int | None
    productos_creados: int
    ya_estaba_confirmada: bool
