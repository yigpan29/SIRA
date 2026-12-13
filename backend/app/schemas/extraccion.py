"""Capa anticorrupción del contrato de extracción (PRD §8.1, specs/architecture.md).

Ningún dato producido por la IA entra al dominio sin pasar por aquí. El servidor MCP ya
valida su propia respuesta, pero el backend **no confía** en esa validación: vuelve a
comprobar tipos, rangos y formatos antes de escribir nada.

Tres criterios gobiernan la conversión:

- **`null` es desconocido, nunca cero** (PRD §8.1). Un valor que no se puede interpretar
  se convierte en `None` y deja una observación; jamás en 0 ni en un valor inventado.
- **Decimales, nunca coma flotante** (RN-18). Las cifras llegan como texto y se
  convierten con `Decimal`; un número JSON también se acepta, pero pasando por su
  representación textual.
- **Ningún texto de la factura se ejecuta ni se interpreta como instrucción** (PRD §8.1):
  aquí solo se recorta, se limita su longitud y se guarda como dato.
"""

import re
import unicodedata
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, field_validator, model_validator

# Longitudes máximas: coinciden con las columnas que reciben estos valores.
LARGO_CODIGO = 100
LARGO_TEXTO = 200
LARGO_DESCRIPCION = 2000
LARGO_UNIDAD = 50
LARGO_OBSERVACION = 500
# Tope defensivo: un documento no genera más líneas ni advertencias que estas.
MAXIMO_LINEAS = 300
MAXIMO_OBSERVACIONES = 20

# Escalas de las columnas NUMERIC correspondientes (app.db.base).
DECIMALES_CANTIDAD = 4
DECIMALES_COSTO = 4
DECIMALES_IMPORTE = 2
# Más allá de estos dígitos enteros, la cifra no cabe en su columna.
ENTEROS_CANTIDAD = 10
ENTEROS_IMPORTE = 12


def _texto(valor: Any, largo: int) -> str | None:
    """Texto recortado y acotado. Las cadenas vacías son desconocido, no texto vacío."""
    if not isinstance(valor, str):
        return None
    # Los caracteres de control sobran en un dato impreso y ensucian los registros.
    limpio = "".join(c for c in valor if unicodedata.category(c)[0] != "C" or c == " ").strip()
    return limpio[:largo] or None


# Cifra en el formato que se pide al modelo ("1250.75"), admitiendo también el símbolo
# de moneda y la coma como separador de miles ("$1,250.75"). Una coma usada como
# separador decimal ("1250,75") queda fuera a propósito: es ambigua frente a "1,250",
# y una cifra ambigua se informa como ilegible en vez de interpretarse mal (RF-24).
_CIFRA = re.compile(r"^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$")


def _cifra_legible(valor: str) -> str | None:
    texto = valor.strip().replace(" ", "").replace(" ", "")
    for simbolo in ("$", "B/.", "USD", "PAB"):
        if texto.upper().startswith(simbolo):
            texto = texto[len(simbolo) :]
    if not _CIFRA.match(texto):
        return None
    return texto.replace(",", "")


def _decimal(valor: Any, *, decimales: int, enteros: int, minimo: Decimal | None = None) -> Decimal | None:
    """Cifra decimal, o `None` si no se puede interpretar con seguridad.

    Se rechazan (como desconocido) los valores no finitos, los que no caben en la
    columna y los que quedan por debajo del mínimo exigido por el negocio."""
    if isinstance(valor, bool) or valor is None:
        return None
    if isinstance(valor, Decimal | int):
        texto = str(valor)
    elif isinstance(valor, float):
        # Un número JSON llega como float: se pasa por su texto para no arrastrar el
        # error de la coma flotante más allá de este punto (RN-18).
        texto = repr(valor)
    elif isinstance(valor, str):
        texto = _cifra_legible(valor)
        if texto is None:
            return None
    else:
        return None
    try:
        numero = Decimal(texto)
    except (InvalidOperation, ValueError):
        return None
    if not numero.is_finite():
        return None
    numero = numero.quantize(Decimal(1).scaleb(-decimales))
    if abs(numero) >= Decimal(10) ** enteros:
        return None
    if minimo is not None and numero < minimo:
        return None
    return numero


def _lista_textos(valor: Any) -> list[str]:
    if not isinstance(valor, list):
        return []
    textos = [_texto(elemento, LARGO_OBSERVACION) for elemento in valor[:MAXIMO_OBSERVACIONES]]
    return [t for t in textos if t]


class _Leido(BaseModel):
    """Los campos desconocidos de una respuesta futura se ignoran; los conocidos se
    validan. Así una versión nueva del contrato no rompe la lectura."""

    model_config = ConfigDict(extra="ignore")


class ProveedorExtraido(_Leido):
    nombre: str | None = None
    ruc: str | None = None

    @field_validator("nombre", "ruc", mode="before")
    @classmethod
    def _limpiar(cls, valor: Any) -> str | None:
        return _texto(valor, LARGO_TEXTO)


class FacturaExtraida(_Leido):
    descuento_porcentaje: Decimal | None = None
    naturaleza_descuento: Literal["GENERAL_ADICIONAL", "RESUMEN_LINEAS", "INCLUIDO"] | None = None
    evidencia_descuento: str | None = None
    numero: str | None = None
    fecha: date | None = None
    moneda: str | None = None
    subtotal: Decimal | None = None
    impuesto: Decimal | None = None
    descuento: Decimal | None = None
    total: Decimal | None = None

    @field_validator("numero", mode="before")
    @classmethod
    def _numero(cls, valor: Any) -> str | None:
        return _texto(valor, LARGO_CODIGO)

    @field_validator("moneda", mode="before")
    @classmethod
    def _moneda(cls, valor: Any) -> str | None:
        # Solo un código ISO de tres letras; cualquier otra cosa es desconocido (RN-20).
        # Se comprueba el texto completo, no un recorte: «dólares» no es «DÓL».
        texto = _texto(valor, LARGO_TEXTO)
        if texto is None or not re.fullmatch(r"[A-Za-z]{3}", texto):
            return None
        return texto.upper()

    @field_validator("fecha", mode="before")
    @classmethod
    def _fecha(cls, valor: Any) -> date | None:
        if isinstance(valor, date):
            return valor
        texto = _texto(valor, 10)
        if not texto:
            return None
        try:
            return date.fromisoformat(texto)
        except ValueError:
            # Una fecha en otro formato se considera ilegible: la corrige la persona.
            return None

    @field_validator("subtotal", "impuesto", "descuento", "total", "descuento_porcentaje", mode="before")
    @classmethod
    def _importe(cls, valor: Any) -> Decimal | None:
        # Los importes del documento no son negativos (CHECK de `factura`).
        return _decimal(
            valor, decimales=DECIMALES_IMPORTE, enteros=ENTEROS_IMPORTE, minimo=Decimal(0)
        )


class DatosMonetarios(_Leido):
    precio_bruto_unitario: str | None = None
    precio_neto_unitario: str | None = None
    descuento_porcentaje: str | None = None
    descuento_unitario: str | None = None
    impuesto_linea: str | None = None
    importe_bruto: str | None = None
    importe_neto: str | None = None
    importe_con_impuesto: str | None = None
    descuento_incluido: bool | None = None
    evidencia_descuento: str | None = None
    texto_original: str | None = None
    pagina: int | None = None
    ubicacion: str | None = None


class LineaExtraida(_Leido):
    orden_documento: int | None = None
    monetario: DatosMonetarios | None = None
    codigo: str | None = None
    descripcion: str | None = None
    cantidad: Decimal | None = None
    unidad: str | None = None
    costo_unitario: Decimal | None = None
    descuento: Decimal | None = None
    importe: Decimal | None = None
    promocion_sugerida: bool | None = None
    observaciones: list[str] = []

    @field_validator("codigo", mode="before")
    @classmethod
    def _codigo(cls, valor: Any) -> str | None:
        return _texto(valor, LARGO_CODIGO)

    @field_validator("descripcion", mode="before")
    @classmethod
    def _descripcion(cls, valor: Any) -> str | None:
        return _texto(valor, LARGO_DESCRIPCION)

    @field_validator("unidad", mode="before")
    @classmethod
    def _unidad(cls, valor: Any) -> str | None:
        return _texto(valor, LARGO_UNIDAD)

    @field_validator("cantidad", mode="before")
    @classmethod
    def _cantidad(cls, valor: Any) -> Decimal | None:
        # `entrada_detalle` exige cantidad > 0: un 0 extraído es un dato dudoso, no una
        # cantidad (RF-24). Se guarda como desconocido y la persona lo corrige.
        numero = _decimal(valor, decimales=DECIMALES_CANTIDAD, enteros=ENTEROS_CANTIDAD)
        return numero if numero is not None and numero > 0 else None

    @field_validator("costo_unitario", mode="before")
    @classmethod
    def _costo(cls, valor: Any) -> Decimal | None:
        # Un costo de 0 sí es posible: una bonificación (RN-14).
        return _decimal(
            valor, decimales=DECIMALES_COSTO, enteros=ENTEROS_IMPORTE, minimo=Decimal(0)
        )

    @field_validator("descuento", "importe", mode="before")
    @classmethod
    def _importe_linea(cls, valor: Any) -> Decimal | None:
        return _decimal(
            valor, decimales=DECIMALES_IMPORTE, enteros=ENTEROS_IMPORTE, minimo=Decimal(0)
        )

    @field_validator("promocion_sugerida", mode="before")
    @classmethod
    def _promocion(cls, valor: Any) -> bool | None:
        return valor if isinstance(valor, bool) else None

    @field_validator("observaciones", mode="before")
    @classmethod
    def _observaciones(cls, valor: Any) -> list[str]:
        return _lista_textos(valor)

    @property
    def vacia(self) -> bool:
        """Una línea sin descripción, sin código y sin cifras no aporta nada."""
        return not any(
            (self.codigo, self.descripcion, self.cantidad, self.costo_unitario, self.importe)
        )


class ExtraccionFactura(_Leido):
    """Lo que la IA leyó, ya validado. Es una **sugerencia**: no modifica inventario ni
    costos, y nada se registra sin confirmación humana (RN-01)."""

    proveedor: ProveedorExtraido = ProveedorExtraido()
    factura: FacturaExtraida = FacturaExtraida()
    lineas: list[LineaExtraida] = []
    advertencias: list[str] = []

    @field_validator("proveedor", mode="before")
    @classmethod
    def _proveedor_por_defecto(cls, valor: Any) -> Any:
        return valor if isinstance(valor, dict) else {}

    @field_validator("factura", mode="before")
    @classmethod
    def _factura_por_defecto(cls, valor: Any) -> Any:
        return valor if isinstance(valor, dict) else {}

    @field_validator("lineas", mode="before")
    @classmethod
    def _lineas(cls, valor: Any) -> list[Any]:
        if not isinstance(valor, list):
            return []
        return [linea for linea in valor[:MAXIMO_LINEAS] if isinstance(linea, dict)]

    @field_validator("advertencias", mode="before")
    @classmethod
    def _advertencias(cls, valor: Any) -> list[str]:
        return _lista_textos(valor)

    @model_validator(mode="after")
    def _descartar_lineas_vacias(self) -> "ExtraccionFactura":
        self.lineas = [linea for linea in self.lineas if not linea.vacia]
        return self
