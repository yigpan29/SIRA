"""Servicio único de costos (RN-11 a RN-19, RF-40 a RF-43, AGENTS §5).

Ninguna otra capa calcula un costo ni escribe en `historial_costo`. El servicio de
entradas lo invoca al confirmar; la pantalla de revisión usa las mismas funciones para
mostrar la variación **antes** de confirmar (RF-32), así que lo que se previsualiza y lo
que se registra salen del mismo cálculo.

Las cuatro reglas que concentran casi todo:

- **RN-12.** Se compara el *costo neto unitario en la unidad base*: el importe de la línea
  menos su descuento, repartido entre las unidades base que entran. Los impuestos y los
  descuentos globales de la factura **no** se reparten entre las líneas: el PRD lo prohíbe
  expresamente, porque ese reparto sería una invención.
- **RN-13.** Diferencia = costo nuevo − costo habitual anterior. Porcentaje = diferencia /
  anterior × 100, y `None` (`N/D` en la interfaz) si no hay costo anterior o es cero.
  Nunca un 0 % inventado.
- **RN-14, RN-15, RN-16.** Una promoción se guarda en el historial con su costo real pero
  no sustituye el costo habitual. El primer costo **normal** confirmado lo establece. La
  clasificación normal/promocional siempre la confirma la persona usuaria.
- **RN-19.** El costo habitual sigue el orden de confirmación: dentro de una entrada, las
  líneas se registran en orden y la última normal queda como habitual.

`registrar` **no confirma la transacción**: la confirma la operación que la invoca, para
que el movimiento de inventario, el costo y la auditoría queden juntos o no queden (RN-07).
"""

from dataclasses import dataclass
from collections.abc import Iterable
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.enums import EstadoCosto, TipoCosto
from app.models.historial_costo import HistorialCosto
from app.models.producto import Producto
from app.services import auditoria

CERO = Decimal(0)
CIEN = Decimal(100)
TASA_IMPUESTO = Decimal("7.00")
# Margen de redondeo al comparar un impuesto impreso con el 7 %.
TOLERANCIA_IMPUESTO = Decimal("0.05")

# Escala de `CostoUnitario` = NUMERIC(14,4) y de `Importe` = NUMERIC(14,2) (`db/base.py`).
ESCALA_COSTO = Decimal("0.0001")
ESCALA_IMPORTE = Decimal("0.01")
# Un punto porcentual con dos decimales basta para leerlo: "+20.00 %".
ESCALA_PORCENTAJE = Decimal("0.01")

# Todos los importes de SIRA están en dólares; la columna `moneda` del historial
# guarda siempre este código.
MONEDA = "USD"


class DatosInsuficientes(Exception):
    """Faltan cantidad, costo o factor para calcular el costo neto (422)."""


class CostoNegativo(Exception):
    """El descuento de la línea supera su importe: el costo neto saldría negativo (422)."""


def clasificacion_efectiva(
    tipo_costo: TipoCosto | None, descuento: Decimal | None
) -> TipoCosto | None:
    """Clasificación con la que se registraría la línea, o `None` si falta decidirla.

    RN-16 dice dos cosas: la persona confirma la clasificación y **un descuento no se
    considera automáticamente una promoción**. De ahí la regla, decidida por la dirección
    del proyecto el 2026-12-10: una línea sin descuento es un costo normal, y confirmar la
    entrada es la confirmación de la persona. Una línea **con** descuento no se clasifica
    sola: ahí la diferencia entre rebaja y promoción cambia el costo habitual (RN-14), así
    que se sigue pidiendo que la persona elija.

    Es la única definición de esta regla: requisitos, previsualización y confirmación la
    consumen (AGENTS §5)."""
    if tipo_costo is not None:
        return tipo_costo
    if descuento is None or descuento == CERO:
        return TipoCosto.NORMAL
    return None


# --- Cálculo (puro: sin base de datos) -----------------------------------------------


def unidades_base(cantidad: Decimal, factor_conversion: Decimal) -> Decimal:
    """Cantidad de la factura expresada en la unidad base del producto (RN-05).

    Dos cajas con factor 12 son 24 unidades. El factor nunca se presupone: lo confirma la
    persona línea por línea, y aquí llega ya confirmado."""
    return (cantidad * factor_conversion).quantize(ESCALA_COSTO, rounding=ROUND_HALF_UP)


def importe_neto(cantidad: Decimal, costo_unitario: Decimal, descuento: Decimal | None) -> Decimal:
    """Importe de la línea después de su propio descuento (RN-12)."""
    bruto = cantidad * costo_unitario
    return (bruto - (descuento or CERO)).quantize(ESCALA_IMPORTE, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class Totales:
    """Subtotal, impuesto y total de una entrada. Se calculan; nadie los escribe."""

    subtotal: Decimal | None
    impuesto: Decimal | None
    total: Decimal | None
    tasa_impuesto: Decimal = TASA_IMPUESTO


def impuesto_de(
    base: Decimal,
    *,
    base_leida: Decimal | None = None,
    impuesto_leido: Decimal | None = None,
) -> Decimal:
    """Impuesto de una base imponible: el 7 %, salvo lo que la factura leída justifique.

    - Si la base es la misma que la del documento, se respeta el impuesto impreso: el
      proveedor redondea a su manera y puede diferir en un centavo.
    - Si la factura cobraba menos del 7 % (exenta del todo o en parte) y la base cambia,
      el impuesto cambia en la misma proporción.
    - Una cifra leída por encima del 7 % es una mala lectura y no se usa."""
    estandar = (base * TASA_IMPUESTO / CIEN).quantize(ESCALA_IMPORTE, rounding=ROUND_HALF_UP)
    if impuesto_leido is None or base_leida is None or base_leida <= CERO:
        return estandar
    maximo = base_leida * TASA_IMPUESTO / CIEN
    if impuesto_leido > maximo + TOLERANCIA_IMPUESTO:
        return estandar
    if base == base_leida:
        return impuesto_leido
    if impuesto_leido > CERO and impuesto_leido >= maximo - TOLERANCIA_IMPUESTO:
        return estandar
    return (base * impuesto_leido / base_leida).quantize(ESCALA_IMPORTE, rounding=ROUND_HALF_UP)


def totales_de(
    importes: Iterable[Decimal | None],
    *,
    descuento: Decimal | None = None,
    base_leida: Decimal | None = None,
    impuesto_leido: Decimal | None = None,
) -> Totales:
    """Totales a partir de los importes de las líneas incluidas. El descuento es el global,
    el que la factura aplica después del subtotal. Con un importe desconocido no hay total:
    un dato que falta nunca cuenta como cero (PRD §8.1)."""
    subtotal = CERO
    for importe in importes:
        if importe is None:
            return Totales(None, None, None)
        subtotal += importe
    subtotal = subtotal.quantize(ESCALA_IMPORTE)
    base = max(subtotal - (descuento or CERO), CERO).quantize(ESCALA_IMPORTE)
    impuesto = impuesto_de(base, base_leida=base_leida, impuesto_leido=impuesto_leido)
    return Totales(subtotal, impuesto, base + impuesto)


def totales_manual(
    lineas: Iterable[tuple[Decimal | None, Decimal | None, Decimal | None]],
) -> Totales:
    """Totales de una entrada sin factura, desde las cifras de sus líneas."""
    importes: list[Decimal | None] = []
    for cantidad, costo_unitario, descuento in lineas:
        if cantidad is None or costo_unitario is None or cantidad <= CERO or costo_unitario < CERO:
            return Totales(None, None, None)
        neto = importe_neto(cantidad, costo_unitario, descuento)
        if neto < CERO:
            return Totales(None, None, None)
        importes.append(neto)
    return totales_de(importes)


def costo_neto_unitario(
    *,
    cantidad: Decimal | None,
    costo_unitario: Decimal | None,
    descuento: Decimal | None,
    factor_conversion: Decimal | None,
) -> Decimal:
    """Costo neto por unidad base, que es el único costo comparable entre facturas (RN-12).

    Una caja de 12 a 24.00 con 2.00 de descuento deja 22.00 / 12 = 1.8333 por unidad."""
    if cantidad is None or costo_unitario is None or factor_conversion is None:
        raise DatosInsuficientes
    if cantidad <= CERO or factor_conversion <= CERO:
        raise DatosInsuficientes
    neto = importe_neto(cantidad, costo_unitario, descuento)
    if neto < CERO:
        raise CostoNegativo
    base = unidades_base(cantidad, factor_conversion)
    if base <= CERO:
        raise DatosInsuficientes
    return (neto / base).quantize(ESCALA_COSTO, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class Variacion:
    """Comparación entre el costo habitual anterior y el nuevo (RF-40, RN-13)."""

    costo_anterior: Decimal | None
    costo_nuevo: Decimal
    # `None` cuando no hay costo anterior: no hay diferencia que mostrar, tampoco un 0.
    diferencia: Decimal | None
    # `None` es `N/D` en la interfaz: sin costo anterior, o anterior cero (RN-13).
    porcentaje: Decimal | None

    @property
    def sentido(self) -> str:
        """`AUMENTO`, `DISMINUCION`, `IGUAL` o `SIN_REFERENCIA` (RF-40)."""
        if self.diferencia is None:
            return "SIN_REFERENCIA"
        if self.diferencia > CERO:
            return "AUMENTO"
        if self.diferencia < CERO:
            return "DISMINUCION"
        return "IGUAL"


def comparar(costo_anterior: Decimal | None, costo_nuevo: Decimal) -> Variacion:
    """Diferencia monetaria y porcentual (RN-13). Sin costo anterior, ambas son `None`:
    el primer costo de un producto no «aumenta» nada (CP-10)."""
    if costo_anterior is None:
        return Variacion(None, costo_nuevo, None, None)
    diferencia = (costo_nuevo - costo_anterior).quantize(ESCALA_COSTO, rounding=ROUND_HALF_UP)
    if costo_anterior == CERO:
        # Dividir por cero no da infinito, da N/D: el porcentaje no significa nada aquí.
        return Variacion(costo_anterior, costo_nuevo, diferencia, None)
    porcentaje = (diferencia / costo_anterior * CIEN).quantize(
        ESCALA_PORCENTAJE, rounding=ROUND_HALF_UP
    )
    return Variacion(costo_anterior, costo_nuevo, diferencia, porcentaje)


def variacion_de_linea(
    producto: Producto,
    *,
    cantidad: Decimal | None,
    costo_unitario: Decimal | None,
    descuento: Decimal | None,
    factor_conversion: Decimal | None,
) -> Variacion | None:
    """La variación que mostrará la revisión antes de confirmar (RF-32), o `None` si la
    línea aún no tiene los datos para calcularla. No escribe nada."""
    try:
        nuevo = costo_neto_unitario(
            cantidad=cantidad,
            costo_unitario=costo_unitario,
            descuento=descuento,
            factor_conversion=factor_conversion,
        )
    except (DatosInsuficientes, CostoNegativo):
        return None
    return comparar(producto.costo_habitual, nuevo)


# --- Escritura -----------------------------------------------------------------------


def registrar(
    bd: Session,
    producto: Producto,
    *,
    costo_nuevo: Decimal,
    tipo: TipoCosto,
    proveedor_id: int | None,
    entrada_detalle_id: int | None,
    actor_id: int,
) -> HistorialCosto:
    """Guarda el costo real de una compra confirmada y actualiza el habitual si procede.

    **No confirma la transacción.** El producto debe venir bloqueado por el servicio de
    inventario (la confirmación de una entrada ya lo hace para mover existencias).

    El costo habitual se actualiza solo con una compra **normal**: una promoción nunca
    lo sustituye (RN-14)."""
    anterior = producto.costo_habitual
    actualiza_habitual = tipo is TipoCosto.NORMAL

    registro = HistorialCosto(
        producto_id=producto.id,
        proveedor_id=proveedor_id,
        entrada_detalle_id=entrada_detalle_id,
        costo_anterior=anterior,
        costo_nuevo=costo_nuevo,
        moneda=MONEDA,
        tipo=tipo,
        estado=EstadoCosto.VIGENTE,
    )
    bd.add(registro)
    if actualiza_habitual:
        producto.costo_habitual = costo_nuevo
    bd.flush()

    variacion = comparar(anterior, costo_nuevo)
    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=auditoria.COSTO_REGISTRADO,
        entidad=auditoria.ENTIDAD_PRODUCTO,
        entidad_id=producto.id,
        anteriores={"costo_habitual": anterior},
        posteriores={
            "costo_habitual": producto.costo_habitual,
            "historial_costo_id": registro.id,
            "costo_nuevo": costo_nuevo,
            "tipo": tipo,
            "diferencia": variacion.diferencia,
            "porcentaje": variacion.porcentaje,
            "entrada_detalle_id": entrada_detalle_id,
            "actualiza_habitual": actualiza_habitual,
        },
    )
    return registro


# --- Consulta (RF-43; la issue 07 amplía la presentación) ----------------------------


def historial(
    bd: Session, producto_id: int, *, pagina: int = 1, por_pagina: int = 20
) -> tuple[list[HistorialCosto], int]:
    """Costos reales registrados para un producto, del más reciente al más antiguo."""
    total = (
        bd.scalar(
            select(func.count())
            .select_from(HistorialCosto)
            .where(HistorialCosto.producto_id == producto_id)
        )
        or 0
    )
    filas = list(
        bd.scalars(
            select(HistorialCosto)
            .where(HistorialCosto.producto_id == producto_id)
            .options(
                selectinload(HistorialCosto.proveedor),
                selectinload(HistorialCosto.entrada_detalle),
            )
            .order_by(HistorialCosto.fecha.desc(), HistorialCosto.id.desc())
            .offset((pagina - 1) * por_pagina)
            .limit(por_pagina)
        )
    )
    return filas, total
