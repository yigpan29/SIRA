"""Servicio único de costos (RN-11 a RN-19, RF-40 a RF-44, AGENTS §5).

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

from collections.abc import Iterable
from dataclasses import dataclass, replace
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.entrada import Entrada
from app.models.entrada_detalle import EntradaDetalle
from app.models.enums import EstadoCosto, TipoCosto
from app.models.historial_costo import HistorialCosto
from app.models.producto import Producto
from app.models.proveedor import Proveedor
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
    tipo_costo: TipoCosto | None, descuento: Decimal | None, promocion_sugerida: bool | None = None
) -> TipoCosto | None:
    """Propone promoción si se detectó o hay descuento positivo; la elección humana manda.

    Confirmar la entrada confirma la clasificación propuesta. Una elección explícita
    normal/promocional siempre prevalece sobre el valor por omisión.
    """
    if tipo_costo is not None:
        return tipo_costo
    if promocion_sugerida is True or (descuento is not None and descuento > CERO):
        return TipoCosto.PROMOCIONAL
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
    """Respeta el impuesto explícito y su proporción; el 7 % es solo el valor manual por defecto."""
    estandar = (base * TASA_IMPUESTO / CIEN).quantize(ESCALA_IMPORTE, rounding=ROUND_HALF_UP)
    if impuesto_leido is None or base_leida is None or base_leida <= CERO:
        return estandar
    if base == base_leida:
        return impuesto_leido
    if abs(impuesto_leido - base_leida * TASA_IMPUESTO / CIEN) <= TOLERANCIA_IMPUESTO:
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
    tipo: TipoCosto | None = TipoCosto.NORMAL

    @property
    def sentido(self) -> str:
        """Una promoción se distingue de las variaciones habituales (RF-40)."""
        if self.tipo is TipoCosto.PROMOCIONAL:
            return "PROMOCIONAL"
        if self.diferencia is None:
            return "SIN_REFERENCIA"
        if self.diferencia > CERO:
            return "AUMENTO"
        if self.diferencia < CERO:
            return "DISMINUCION"
        return "IGUAL"


def comparar(
    costo_anterior: Decimal | None, costo_nuevo: Decimal, *, tipo: TipoCosto | None = TipoCosto.NORMAL
) -> Variacion:
    """Diferencia monetaria y porcentual (RN-13). Sin costo anterior, ambas son `None`:
    el primer costo de un producto no «aumenta» nada (CP-10)."""
    if tipo is TipoCosto.PROMOCIONAL:
        return Variacion(costo_anterior, costo_nuevo, None, None, tipo)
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

    variacion = comparar(anterior, costo_nuevo, tipo=tipo)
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


# --- Consulta (RF-43, RF-44) --------------------------------------------------------


@dataclass(frozen=True)
class FiltrosHistorial:
    """Filtros del historial de variaciones de costo (RF-43, RF-44, RF-47).

    `producto_id` acota el historial a un producto —la pestaña Costos de su ficha— y, sin
    él, la consulta abarca todo el catálogo, que es el reporte de variaciones de costos de
    la issue 08. Una sola consulta para las dos pantallas: la regla de qué cuenta como
    variación (`COSTO_EN_HISTORIAL`) no se escribe dos veces (AGENTS §5).

    `desde` y `hasta` son **instantes**, no fechas: la columna `fecha` es `timestamptz` y
    el día que ve la persona depende de su zona horaria, así que es la interfaz la que
    convierte el día elegido en el instante que lo abre y el que lo cierra (AGENTS §9).

    El rango es semiabierto, `desde <= fecha < hasta`: un día completo son dos medianoches
    consecutivas. Con un extremo cerrado habría que escribir el último instante del día, y
    ese instante no existe en una columna continua.
    """

    producto_id: int | None = None
    tipo: TipoCosto | None = None
    proveedor_id: int | None = None
    desde: datetime | None = None
    hasta: datetime | None = None


SIN_FILTROS = FiltrosHistorial()

# Las variaciones normales y todas las compras promocionales, identificadas por su tipo.
# Una compra normal al mismo costo sigue registrada, pero no añade una variación.
COSTO_EN_HISTORIAL = or_(
    HistorialCosto.tipo == TipoCosto.PROMOCIONAL,
    HistorialCosto.costo_anterior.is_(None),
    HistorialCosto.costo_anterior != HistorialCosto.costo_nuevo,
)


def _condiciones(filtros: FiltrosHistorial) -> list[Any]:
    condiciones: list[Any] = [COSTO_EN_HISTORIAL]
    if filtros.producto_id is not None:
        condiciones.append(HistorialCosto.producto_id == filtros.producto_id)
    if filtros.tipo is not None:
        condiciones.append(HistorialCosto.tipo == filtros.tipo)
    if filtros.proveedor_id is not None:
        condiciones.append(HistorialCosto.proveedor_id == filtros.proveedor_id)
    if filtros.desde is not None:
        condiciones.append(HistorialCosto.fecha >= filtros.desde)
    if filtros.hasta is not None:
        condiciones.append(HistorialCosto.fecha < filtros.hasta)
    return condiciones


def variaciones(
    bd: Session,
    *,
    filtros: FiltrosHistorial = SIN_FILTROS,
    pagina: int = 1,
    por_pagina: int | None = 20,
) -> tuple[list[HistorialCosto], int]:
    """Variaciones de costo, de la más reciente a la más antigua (RF-43, RF-47).

    Sin `filtros.producto_id` recorre todo el catálogo: es el reporte de variaciones de
    costos y la lista de variaciones recientes del dashboard (RF-04). Con él, el historial
    de un producto, que es lo que hace `historial`.

    Trae ya cargados el producto, el proveedor y —por la línea de origen— la entrada y su
    factura, para que la pantalla pueda nombrarlos y enlazarlos sin una consulta por fila.
    """
    condiciones = _condiciones(filtros)
    total = bd.scalar(select(func.count()).select_from(HistorialCosto).where(*condiciones)) or 0
    filas = list(
        bd.scalars(
            select(HistorialCosto)
            .where(*condiciones)
            .options(
                selectinload(HistorialCosto.producto).selectinload(Producto.unidad_base),
                selectinload(HistorialCosto.proveedor),
                selectinload(HistorialCosto.entrada_detalle)
                .selectinload(EntradaDetalle.entrada)
                .selectinload(Entrada.factura),
            )
            .order_by(HistorialCosto.fecha.desc(), HistorialCosto.id.desc())
            .offset((pagina - 1) * por_pagina if por_pagina is not None else 0)
            .limit(por_pagina)
        )
    )
    return filas, total


def historial(
    bd: Session,
    producto_id: int,
    *,
    filtros: FiltrosHistorial = SIN_FILTROS,
    pagina: int = 1,
    por_pagina: int = 20,
) -> tuple[list[HistorialCosto], int]:
    """Variaciones de costo de un producto, de la más reciente a la más antigua.

    Lista variaciones normales y compras promocionales. Las compras normales al mismo
    costo siguen registradas en `historial_costo`, pero no añaden una variación.

    Solo contiene compras **confirmadas**: una entrada cancelada nunca llegó a escribir
    aquí, y una línea excluida tampoco (RN-17, CP-07). Trae ya cargados el proveedor y,
    por la línea de origen, la entrada y su factura, para que la pantalla pueda enlazar
    al documento sin una consulta por fila.

    Hoy devuelve todas las filas porque todas son `VIGENTE`: nada escribe `REVERTIDO`
    mientras la reversión de una entrada confirmada (RF-35) no esté implementada. Cuando
    se implemente, **esta consulta tendrá que distinguir el estado** (RN-19), o un costo
    revertido se leerá aquí como si siguiera vigente.

    Es `variaciones` acotado a un producto: la consulta y sus condiciones son las mismas.
    """
    return variaciones(
        bd,
        filtros=replace(filtros, producto_id=producto_id),
        pagina=pagina,
        por_pagina=por_pagina,
    )


def proveedores_del_historial(bd: Session, producto_id: int | None = None) -> list[Proveedor]:
    """Proveedores que aparecen en las variaciones de este producto, por nombre.

    Sin `producto_id`, los que aparecen en las variaciones de todo el catálogo: las
    opciones del filtro del reporte de variaciones de costos (RF-47).

    Son las únicas opciones que tiene sentido ofrecer en el filtro: la lista completa de
    proveedores haría elegir entre decenas que nunca le vendieron este producto. Se
    excluyen los que solo le vendieron al mismo costo normal, porque filtrar por ellos no
    devolvería ninguna fila (`COSTO_EN_HISTORIAL`)."""
    condiciones: list[Any] = [COSTO_EN_HISTORIAL]
    if producto_id is not None:
        condiciones.append(HistorialCosto.producto_id == producto_id)
    return list(
        bd.scalars(
            select(Proveedor)
            .join(HistorialCosto, HistorialCosto.proveedor_id == Proveedor.id)
            .where(*condiciones)
            .distinct()
            .order_by(Proveedor.nombre_comercial)
        )
    )
