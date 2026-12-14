"""Entradas de inventario leídas con IA (RF-19 a RF-26).

Lo que este servicio **sí** hace: guardar el documento original, pedir su lectura al
puerto de extracción, validar lo leído y dejarlo en un borrador junto a las coincidencias
del catálogo y los avisos de duplicado.

Lo que **no** hace, y es deliberado:

- no toca `producto.existencias`, `movimiento_inventario` ni `historial_costo`: ningún
  estado anterior a CONFIRMADA modifica inventario o costos (PRD §7.4);
- no crea proveedores ni productos: las coincidencias se calculan al consultar y lo que
  no está en el catálogo lo da de alta la confirmación (RN-01, RF-23). Lo que sí deja
  hecho al **leer** el documento es lo que el catálogo reconoce sin ambigüedad: el
  proveedor de la entrada (`_preseleccionar_proveedor`) y el producto de cada línea
  cuya coincidencia es exacta (`_asociar_productos_reconocidos`). Son puntos de partida
  revisables, no decisiones tomadas: se cambian en la revisión y nada entra al
  inventario hasta confirmar;
- no confirma ni cancela nada: eso lo hacen `services/confirmacion.py` (RF-33, RF-34) y
  `services/borradores.py` (RF-28 a RF-31), que son los únicos que corrigen un borrador.

Estados que recorre un borrador aquí: `BORRADOR → PROCESANDO → PENDIENTE_REVISION`, y
de vuelta a `BORRADOR` si la lectura falla, para poder reintentar o capturar a mano."""

import logging
import re
from collections.abc import Mapping
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from decimal import Decimal
from enum import StrEnum
from pathlib import Path
from typing import Any, BinaryIO

from sqlalchemy import ColumnElement
from sqlalchemy.orm import Session

from app.models.archivo_factura import ArchivoFactura
from app.models.entrada import Entrada
from app.models.entrada_detalle import EntradaDetalle
from app.models.enums import EstadoEntrada, EstadoFactura, OrigenEntrada, TipoCosto
from app.models.factura import Factura
from app.models.producto import Producto
from app.models.unidad_medida import UnidadMedida
from app.repositories import entradas as repositorio
from app.repositories.entradas import FiltrosEntrada
from app.schemas.extraccion import ExtraccionFactura, FacturaExtraida, LineaExtraida
from app.services import archivos, auditoria, coincidencias, costos, productos, validacion_monetaria
from app.services.archivos import ArchivoGuardado
from app.services.coincidencias import CoincidenciaProducto, CoincidenciaProveedor
from app.services.extraccion import Documento, ExtractorFacturas, FalloExtraccion

logger = logging.getLogger(__name__)

# Estados desde los que se puede cargar o sustituir un documento y pedir la lectura.
EDITABLES = frozenset({EstadoEntrada.BORRADOR, EstadoEntrada.PENDIENTE_REVISION})

# Factor de una línea cuya unidad ya es la unidad base del producto (RN-05).
UNO = Decimal(1)

MENSAJE_SIN_ARCHIVO = "Esta entrada no tiene ningún documento cargado."
MENSAJE_YA_PROCESANDO = "La factura se está procesando en este momento."
MENSAJE_YA_PROCESADA = (
    "Esta factura ya se procesó. Vuelve a procesarla solo si el resultado no sirve."
)
MENSAJE_NO_EDITABLE = "Esta entrada ya no admite cambios."


# --- Errores del servicio ------------------------------------------------------------


class NoEncontrada(Exception):
    """La entrada no existe (404)."""


class SinArchivo(Exception):
    """La entrada no tiene documento que leer (409)."""


class EstadoNoPermitido(Exception):
    """La operación no corresponde al estado actual (409)."""

    def __init__(self, mensaje: str) -> None:
        super().__init__(mensaje)
        self.mensaje = mensaje


class ArchivoRepetido(Exception):
    """El mismo documento ya está en otra entrada (RF-25).

    No es un rechazo: la persona puede pedir la carga de todos modos. Mientras no lo haga,
    no se crea nada."""

    def __init__(self, otra: Entrada) -> None:
        estado = {
            EstadoEntrada.CONFIRMADA: "ya confirmada",
            EstadoEntrada.BORRADOR: "sin procesar",
            EstadoEntrada.PENDIENTE_REVISION: "por revisar",
        }.get(otra.estado)
        detalle = f" ({estado})" if estado else ""
        self.mensaje = f"Este mismo archivo ya está en la entrada n.º {otra.id}{detalle}."
        super().__init__(self.mensaje)


class LecturaFallida(Exception):
    """El servicio de IA no devolvió datos (502/503). Nada se registró (RF-26)."""

    def __init__(self, fallo: FalloExtraccion, mensaje: str) -> None:
        super().__init__(mensaje)
        self.fallo = fallo
        self.mensaje = mensaje


# --- Normalización -------------------------------------------------------------------


def normalizar_numero(numero: str | None) -> str | None:
    """Número comparable de una factura: solo letras y dígitos, en mayúsculas.

    «A-00123», «A 00123» y «a00123» son el mismo documento. Es la clave que usan la
    restricción única de PostgreSQL y la detección de duplicados (RN-06, RF-25)."""
    if not numero:
        return None
    limpio = re.sub(r"[^0-9A-Za-z]", "", numero).upper()
    return limpio or None


def normalizar_unidad(unidad: str | None) -> str | None:
    """Unidad comparable: minúsculas, sin puntuación y sin la «s» del plural.

    «UND», «und.» y «unds» son la misma unidad. Solo sirve para decidir si la factura usa
    la presentación base del producto; nunca convierte nada."""
    if not unidad:
        return None
    limpio = re.sub(r"[^0-9a-záéíóúñü]", "", unidad.lower())
    if not limpio:
        return None
    return limpio[:-1] if len(limpio) > 2 and limpio.endswith("s") else limpio


# Formas de escribir «unidad» en una factura, ya pasadas por `normalizar_unidad`.
UNIDADES_SUELTAS = frozenset({"u", "un", "ud", "und", "uni", "unid", "unidad", "unidade", "pza", "pieza"})


def _unidad_base_de(bd: Session, detalle: EntradaDetalle) -> UnidadMedida | None:
    """Unidad base del producto de la línea: el del catálogo o el que se dará de alta."""
    if detalle.producto is not None:
        return detalle.producto.unidad_base
    propuesto = detalle.producto_nuevo
    if isinstance(propuesto, dict):
        unidad_id = propuesto.get("unidad_base_id")
        if isinstance(unidad_id, int):
            return bd.get(UnidadMedida, unidad_id)
    return None


def evidencia_monetaria(detalle: EntradaDetalle) -> list[str]:
    m = (detalle.datos_originales or {}).get("monetario") or {}
    textos = [f"{nombre}: {m[nombre]}" for nombre in ("texto_original", "evidencia_descuento", "pagina", "ubicacion") if m.get(nombre) is not None]
    if m.get("descuento_incluido") is True:
        textos.append("El precio impreso ya incluye el descuento; no se resta nuevamente.")
    return textos


def promocion_sugerida(detalle: EntradaDetalle) -> bool | None:
    originales = detalle.datos_originales or {}
    if originales and validacion_monetaria.evaluar(LineaExtraida.model_validate(originales)).descuento_detectado:
        return True
    valor = originales.get("promocion_sugerida") if isinstance(originales, dict) else None
    return valor if isinstance(valor, bool) else None


def factor_efectivo(bd: Session, detalle: EntradaDetalle) -> Decimal | None:
    """Factor con el que se registraría la línea, o `None` si falta confirmarlo (RN-05).

    RN-05 exige que la persona confirme el factor **«si la factura usa otra
    presentación»**: una caja no se presupone igual a una unidad. Cuando la unidad de la
    factura es la unidad base del producto no hay presentación distinta que convertir, y
    el factor es 1 sin que nadie tenga que escribirlo. Decidido por la dirección del
    proyecto el 2026-12-10 para quitar un paso por línea que no aportaba nada.

    Una línea que la factura vende **por unidad** tiene factor 1 por omisión, tenga o no
    producto: no es una presentación que haya que convertir. Se puede escribir otro.
    Decidido por la dirección del proyecto el 2026-12-12.

    Para cualquier otra unidad, mientras la línea no tenga producto no se puede afirmar
    nada: sin unidad base con la que comparar, devuelve `None`.

    Es la única definición de esta regla: requisitos, previsualización y confirmación la
    consumen (AGENTS §5)."""
    if detalle.factor_conversion is not None:
        return detalle.factor_conversion
    linea = normalizar_unidad(detalle.unidad)
    if linea is None:
        return None
    if linea in UNIDADES_SUELTAS:
        return UNO
    unidad_base = _unidad_base_de(bd, detalle)
    if unidad_base is None:
        return None
    equivalentes = {
        normalizar_unidad(unidad_base.nombre),
        normalizar_unidad(unidad_base.abreviatura),
    }
    return UNO if linea in equivalentes else None


# --- Vista de revisión (calculada, nunca almacenada) ---------------------------------


class TipoAviso(StrEnum):
    DUPLICADO_REGISTRADO = "DUPLICADO_REGISTRADO"
    """Ya existe una factura registrada con ese proveedor y número (RN-06)."""
    DUPLICADO_BORRADOR = "DUPLICADO_BORRADOR"
    """Otro borrador tiene el mismo número."""
    ARCHIVO_REPETIDO = "ARCHIVO_REPETIDO"
    """El mismo archivo se cargó antes en otra entrada."""
    DATOS_INCOMPLETOS = "DATOS_INCOMPLETOS"
    """Faltan datos generales que harán falta para confirmar (RF-24)."""
    TOTALES_NO_CUADRAN = "TOTALES_NO_CUADRAN"
    """La suma de las líneas no coincide con el subtotal leído (RN-18)."""
    LECTURA = "LECTURA"
    """Advertencia que informó el servicio de lectura sobre el documento."""


@dataclass(frozen=True)
class Aviso:
    tipo: TipoAviso
    mensaje: str
    # Identificadores a los que apunta el aviso (entrada o factura), si los hay.
    entrada_id: int | None = None
    factura_id: int | None = None


@dataclass(frozen=True)
class LineaRevisada:
    detalle: EntradaDetalle
    coincidencia: CoincidenciaProducto
    # Producto ya asociado a la línea, si la persona lo eligió o lo creó (RF-28).
    producto: Producto | None = None
    # Lo que entraría al inventario si se confirmara ahora: unidades base, costo neto y
    # variación frente al costo habitual (RF-32, RN-05, RN-13). Todo esto es una
    # previsualización: se calcula al consultar y no se guarda en ninguna parte.
    cantidad_base: Decimal | None = None
    costo_neto: Decimal | None = None
    variacion: costos.Variacion | None = None
    existencias_anterior: Decimal | None = None
    existencias_resultantes: Decimal | None = None
    # Valores con los que se registraría la línea aunque nadie los haya escrito: el factor
    # implícito cuando la factura ya viene en la unidad base (RN-05) y la clasificación
    # normal cuando la línea no tiene descuento (RN-16). La pantalla los muestra como lo
    # que son, un valor por omisión que se puede cambiar.
    factor_efectivo: Decimal | None = None
    tipo_costo_efectivo: TipoCosto | None = None
    # Código interno que recibiría el producto propuesto si se confirmara ahora.
    codigo_previsto: str | None = None


@dataclass(frozen=True)
class Revision:
    """Todo lo que la pantalla de revisión necesita, calculado sobre el catálogo actual."""

    entrada: Entrada
    factura: Factura | None
    archivo: ArchivoFactura | None
    proveedor: CoincidenciaProveedor
    # Lo que la factura dice del proveedor, se haya reconocido o no: sin esto, una
    # factura de un proveedor nuevo no mostraría a nombre de quién viene (RF-20).
    proveedor_leido: str | None = None
    ruc_leido: str | None = None
    lineas: list[LineaRevisada] = field(default_factory=list)
    avisos: list[Aviso] = field(default_factory=list)
    # Suma de los importes de las líneas incluidas; `None` si alguna no se pudo leer.
    suma_lineas: Decimal | None = None


# Diferencia que se tolera al conciliar la suma de líneas con el subtotal.
TOLERANCIA_CONCILIACION = Decimal("0.05")


def _suma_de_lineas(detalles: list[EntradaDetalle]) -> Decimal | None:
    incluidas = [d for d in detalles if d.incluido]
    if not incluidas or any(d.importe is None for d in incluidas):
        return None
    return sum((d.importe for d in incluidas), Decimal(0))


def _avisos_de_datos(
    entrada: Entrada, factura: Factura | None, proveedor: CoincidenciaProveedor
) -> list[Aviso]:
    """Lo que el documento no dejó leer, contando ya las correcciones (RF-24, RF-28).

    Este aviso habla de la **lectura**: un dato que la persona completó deja de faltar.
    No es lo mismo que la lista de requisitos para confirmar (`services/confirmacion.py`),
    que además exige decisiones como asociar el proveedor reconocido.

    El proveedor solo falta si el documento no dejó identificarlo con certeza y la
    persona todavía no ha elegido ninguno: una coincidencia exacta ya dice de quién es la
    factura, aunque asignarla siga siendo decisión suya (RN-01)."""
    faltantes: list[str] = []
    if factura is None or not factura.numero_original:
        faltantes.append("el número")
    if factura is None or factura.fecha is None:
        faltantes.append("la fecha")
    sin_elegir = entrada.proveedor_id is None and entrada.proveedor_nuevo is None
    if sin_elegir and proveedor.tipo is not coincidencias.TipoCoincidencia.EXACTA:
        faltantes.append("el proveedor")
    if not faltantes:
        return []
    # "el número", "el número y la fecha", "el número, la fecha y el proveedor".
    if len(faltantes) == 1:
        lista, cierre = faltantes[0], "Complétalo"
    else:
        lista = ", ".join(faltantes[:-1]) + " y " + faltantes[-1]
        cierre = "Complétalos"
    return [
        Aviso(
            TipoAviso.DATOS_INCOMPLETOS,
            f"No se pudo leer {lista}. {cierre} antes de confirmar la entrada.",
        )
    ]


def _avisos_de_duplicado(bd: Session, entrada: Entrada, factura: Factura | None) -> list[Aviso]:
    avisos: list[Aviso] = []
    numero = factura.numero_normalizado if factura else None
    if numero:
        if factura is not None and factura.proveedor_id is not None:
            registrada = repositorio.factura_registrada(
                bd, factura.proveedor_id, numero, excepto_entrada_id=entrada.id
            )
            if registrada is not None:
                avisos.append(
                    Aviso(
                        TipoAviso.DUPLICADO_REGISTRADO,
                        f"La factura {registrada.numero_original} de este proveedor ya está "
                        "registrada. No se puede confirmar dos veces.",
                        entrada_id=registrada.entrada_id,
                        factura_id=registrada.id,
                    )
                )
        for borrador in repositorio.borradores_con_el_mismo_numero(
            bd, numero, excepto_entrada_id=entrada.id
        ):
            avisos.append(
                Aviso(
                    TipoAviso.DUPLICADO_BORRADOR,
                    f"Otro borrador tiene el mismo número ({borrador.numero_original}). "
                    "Revisa cuál corresponde antes de continuar.",
                    entrada_id=borrador.entrada_id,
                    factura_id=borrador.id,
                )
            )
    return avisos


def _avisos_de_archivo(bd: Session, entrada: Entrada, archivo: ArchivoFactura | None) -> list[Aviso]:
    if archivo is None:
        return []
    repetidas = repositorio.entradas_con_el_mismo_archivo(
        bd, archivo.hash_sha256, excepto_entrada_id=entrada.id
    )
    return [
        Aviso(
            TipoAviso.ARCHIVO_REPETIDO,
            f"Este mismo archivo ya se cargó en la entrada n.º {otra.id}.",
            entrada_id=otra.id,
        )
        for otra in repetidas
    ]


def _descuento_global(
    datos: FacturaExtraida, importes: list[Decimal | None]
) -> Decimal | None:
    """El descuento que la factura aplica **después** del subtotal. Si los importes de las
    líneas ya suman lo que queda tras descontar, el descuento está dentro de ellas y
    restarlo otra vez lo cobraría dos veces."""
    if datos.naturaleza_descuento in {"RESUMEN_LINEAS", "INCLUIDO"}:
        return Decimal("0.00")
    if datos.naturaleza_descuento == "GENERAL_ADICIONAL":
        if datos.descuento is not None:
            return datos.descuento
        if datos.subtotal is not None and datos.descuento_porcentaje is not None and 0 <= datos.descuento_porcentaje <= 100:
            return validacion_monetaria.moneda(datos.subtotal * datos.descuento_porcentaje / 100)
        return None
    # Sin naturaleza explícita no se decide por una diferencia de totales.
    return Decimal("0.00") if datos.descuento == 0 else None


def _base_e_impuesto_leidos(
    datos: FacturaExtraida, importes: list[Decimal | None]
) -> tuple[Decimal | None, Decimal | None]:
    """Sobre qué base calculó el documento su impuesto, y cuánto fue."""
    if datos.impuesto is None:
        return None, None
    if datos.total is not None:
        return datos.total - datos.impuesto, datos.impuesto
    if datos.subtotal is not None:
        return datos.subtotal - (_descuento_global(datos, importes) or Decimal(0)), datos.impuesto
    return None, datos.impuesto


def _lectura_de(entrada: Entrada) -> ExtraccionFactura:
    return ExtraccionFactura.model_validate((entrada.extraccion or {}).get("datos") or {})


def recalcular_totales(bd: Session, entrada: Entrada) -> None:
    """Deja el subtotal, el impuesto y el total de la factura según las líneas incluidas.

    Se llama en cada cambio del borrador y antes de confirmar. Lo que decía el documento
    no se pierde: queda en el rastro de la extracción y se sigue cotejando (RN-18)."""
    bd.flush()
    bd.refresh(entrada, ["factura", "detalles"])
    factura = entrada.factura
    if factura is None:
        return
    if not entrada.detalles:
        factura.subtotal = factura.impuesto = factura.total = None
        return
    lectura = _lectura_de(entrada)
    base, impuesto = _base_e_impuesto_leidos(
        lectura.factura, [linea.importe for linea in lectura.lineas]
    )
    totales = costos.totales_de(
        (detalle.importe for detalle in entrada.detalles if detalle.incluido),
        descuento=factura.descuento,
        base_leida=base,
        impuesto_leido=impuesto,
    )
    factura.subtotal = totales.subtotal
    if entrada.extraccion and lectura.factura.impuesto is None:
        factura.impuesto = None
        factura.total = None
    else:
        factura.impuesto = totales.impuesto
        factura.total = totales.total


def _avisos_de_conciliacion(entrada: Entrada) -> list[Aviso]:
    """Coteja lo que dice el documento con **todas** sus líneas, incluidas o no: excluir
    una es una decisión y no un descuadre. Lo que sí avisa es una cantidad o un importe
    mal leídos, porque entonces las líneas no suman lo que la factura imprime (RN-18).

    Hay facturas que listan el subtotal antes de descontar y ya traen el descuento en cada
    línea, y otras que descuentan solo al final: valen las dos formas."""
    leida = _lectura_de(entrada).factura
    importes = [detalle.importe for detalle in entrada.detalles]
    if not importes or any(importe is None for importe in importes):
        return []
    suma = sum(importes, Decimal(0))
    if leida.subtotal is not None:
        referencias = [leida.subtotal]
        if leida.descuento is not None:
            referencias.append(leida.subtotal - leida.descuento)
        if not any(abs(suma - r) <= TOLERANCIA_CONCILIACION for r in referencias):
            return [
                Aviso(
                    TipoAviso.TOTALES_NO_CUADRAN,
                    f"La suma de las líneas ({suma}) no coincide con el subtotal de la factura "
                    f"({leida.subtotal}). Revisa las cantidades y los importes.",
                )
            ]
    if leida.total is None:
        return []
    base, impuesto = _base_e_impuesto_leidos(leida, importes)
    calculado = costos.totales_de(
        importes,
        descuento=_descuento_global(leida, importes),
        base_leida=base,
        impuesto_leido=impuesto,
    ).total
    if abs(calculado - leida.total) <= TOLERANCIA_CONCILIACION:
        return []
    return [
        Aviso(
            TipoAviso.TOTALES_NO_CUADRAN,
            f"El total calculado ({calculado}) no coincide con el total de la factura "
            f"({leida.total}). Compara con el documento.",
        )
    ]


def _avisos_de_lectura(entrada: Entrada) -> list[Aviso]:
    extraccion = entrada.extraccion or {}
    descartadas = set(extraccion.get("advertencias_descartadas", []))
    return [
        Aviso(TipoAviso.LECTURA, texto)
        for texto in dict.fromkeys(extraccion.get("advertencias", []))
        if isinstance(texto, str) and texto not in descartadas
    ]


def descartar_anotacion(bd: Session, entrada_id: int, mensaje: str) -> Entrada:
    """Quita de la pantalla una anotación de la lectura que la persona ya atendió.

    La anotación sigue guardada en el rastro de la extracción: solo se marca para no
    mostrarla. No toca el documento ni el inventario, así que vale en cualquier estado.
    Una nueva lectura reescribe el rastro y trae sus propias anotaciones."""
    entrada = repositorio.bloquear(bd, entrada_id)
    if entrada is None:
        raise NoEncontrada(entrada_id)
    extraccion = entrada.extraccion or {}
    descartadas = extraccion.get("advertencias_descartadas", [])
    if mensaje in extraccion.get("advertencias", []) and mensaje not in descartadas:
        # Diccionario nuevo: SQLAlchemy no detecta cambios dentro de un JSON.
        entrada.extraccion = {**extraccion, "advertencias_descartadas": [*descartadas, mensaje]}
    bd.commit()
    _releer(bd)
    return obtener(bd, entrada_id)


def totales_manual(entrada: Entrada) -> costos.Totales | None:
    if entrada.origen is not OrigenEntrada.MANUAL:
        return None
    if entrada.factura is not None:
        factura = entrada.factura
        return costos.Totales(factura.subtotal, factura.impuesto, factura.total)
    return costos.totales_manual(
        (detalle.cantidad, detalle.costo_unitario, detalle.descuento)
        for detalle in entrada.detalles if detalle.incluido
    )


def proveedor_efectivo(
    bd: Session,
    entrada: Entrada,
    coincidencia: coincidencias.CoincidenciaProveedor | None = None,
) -> int | None:
    """Con qué proveedor se buscan los códigos de producto de una entrada.

    El proveedor elegido manda sobre el sugerido. Primero el de la entrada, que es la
    decisión de la persona (RF-28): mientras la entrada es un borrador la factura todavía
    no lo tiene —se le asigna al confirmar—, así que mirar solo ahí dejaba sin efecto
    elegir el proveedor a mano, que es precisamente lo que hay que hacer cuando la IA leyó
    mal el RUC. Si nadie ha elegido, vale la coincidencia exacta del catálogo.

    Lo usan la revisión y la asociación de productos reconocidos, para que las dos miren
    el mismo proveedor: con un criterio distinto, la pantalla encontraba por código un
    producto que la asociación no asociaba, y volvía a pedir que lo eligieran."""
    if entrada.proveedor_id is not None:
        return entrada.proveedor_id
    if entrada.factura is not None and entrada.factura.proveedor_id is not None:
        return entrada.factura.proveedor_id
    if coincidencia is None:
        extraida = ExtraccionFactura.model_validate(
            (entrada.extraccion or {}).get("datos") or {}
        )
        coincidencia = coincidencias.identificar_proveedor(bd, extraida)
    if coincidencia.proveedor is not None:
        return coincidencia.proveedor.id
    return None


def revisar(bd: Session, entrada: Entrada) -> Revision:
    """Construye la vista de revisión: coincidencias de catálogo, avisos y conciliación.

    Se recalcula en cada consulta, contra el catálogo del momento. No escribe nada."""
    factura = entrada.factura
    archivo = repositorio.archivo_de_entrada(bd, entrada.id)
    extraida = ExtraccionFactura.model_validate((entrada.extraccion or {}).get("datos") or {})
    proveedor = coincidencias.identificar_proveedor(bd, extraida)
    leido = extraida.proveedor
    proveedor_id = proveedor_efectivo(bd, entrada, proveedor)

    previstos = codigos_previstos(bd, entrada) if entrada.estado in EDITABLES else {}
    lineas = [
        replace(
            _revisar_linea(bd, detalle, proveedor_id),
            codigo_previsto=previstos.get(detalle.id),
        )
        for detalle in entrada.detalles
    ]
    suma = _suma_de_lineas(entrada.detalles)
    avisos = [
        *_avisos_de_lectura(entrada),
        # Los avisos de lectura incompleta requieren una extracción realizada.
        *(
            _avisos_de_datos(entrada, factura, proveedor)
            if entrada.extraccion
            else []
        ),
        *_avisos_de_duplicado(bd, entrada, factura),
        *_avisos_de_archivo(bd, entrada, archivo),
        *_avisos_de_conciliacion(entrada),
    ]
    return Revision(
        entrada=entrada,
        factura=factura,
        archivo=archivo,
        proveedor=proveedor,
        proveedor_leido=leido.nombre if leido is not None else None,
        ruc_leido=leido.ruc if leido is not None else None,
        lineas=lineas,
        avisos=avisos,
        suma_lineas=suma,
    )


def codigos_previstos(
    bd: Session, entrada: Entrada, propuestas: Mapping[int, Mapping[str, Any]] | None = None
) -> dict[int, str]:
    """Código interno de cada producto propuesto, por id de línea, en el mismo orden en
    que la confirmación los dará de alta. Es una previsión: no reserva nada.

    `propuestas` sustituye la de una línea por la que aún se está escribiendo."""
    propuestas = propuestas or {}
    con_proveedor = entrada.proveedor_id is not None or entrada.proveedor_nuevo is not None
    previstos: dict[int, str] = {}
    for detalle in sorted(entrada.detalles, key=lambda d: d.orden):
        propuesta = propuestas.get(detalle.id)
        if propuesta is None:
            propuesta = detalle.producto_nuevo if detalle.incluido else None
        if not propuesta:
            continue
        codigo = productos.normalizar_codigo_interno(propuesta.get("codigo_interno") or "")
        if not codigo:
            externo = productos.normalizar_codigo_proveedor(propuesta.get("codigo_proveedor") or "")
            codigo = productos.prever_codigo_interno(
                bd,
                propuesta.get("categoria_id"),
                [externo] if con_proveedor and externo else [],
                list(previstos.values()),
            )
        previstos[detalle.id] = codigo
    return previstos


def _revisar_linea(bd: Session, detalle: EntradaDetalle, proveedor_id: int | None) -> LineaRevisada:
    """Una línea con lo que el catálogo encuentra (RF-23) y lo que entraría si se
    confirmara ahora (RF-32).

    El cálculo del costo y de las unidades base sale del servicio de costos, el mismo que
    usará la confirmación: lo que se previsualiza aquí es lo que se registrará (RN-12)."""
    coincidencia = coincidencias.identificar_producto(bd, _linea_de(detalle), proveedor_id)
    producto = detalle.producto
    factor = factor_efectivo(bd, detalle)
    tipo = costos.clasificacion_efectiva(
        detalle.tipo_costo, detalle.descuento, promocion_sugerida(detalle)
    )
    base: Decimal | None = None
    if detalle.cantidad is not None and factor is not None:
        if detalle.cantidad > 0 and factor > 0:
            base = costos.unidades_base(detalle.cantidad, factor)
    neto: Decimal | None = None
    try:
        neto = costos.costo_neto_unitario(
            cantidad=detalle.cantidad,
            costo_unitario=detalle.costo_unitario,
            descuento=detalle.descuento,
            factor_conversion=factor,
        )
    except (costos.DatosInsuficientes, costos.CostoNegativo):
        neto = None
    variacion = costos.comparar(producto.costo_habitual, neto, tipo=tipo) if producto and neto is not None else None
    anterior = producto.existencias if producto is not None else None
    resultantes = anterior + base if anterior is not None and base is not None and detalle.incluido else None
    return LineaRevisada(
        detalle=detalle,
        coincidencia=coincidencia,
        producto=producto,
        cantidad_base=base,
        costo_neto=neto,
        variacion=variacion,
        existencias_anterior=anterior,
        existencias_resultantes=resultantes,
        factor_efectivo=factor,
        tipo_costo_efectivo=tipo,
    )


def _linea_de(detalle: EntradaDetalle) -> LineaExtraida:
    """Línea en el formato que entiende el buscador de coincidencias. Usa los valores
    vigentes del detalle, que son los leídos hasta que alguien los corrija."""
    return LineaExtraida(codigo=detalle.codigo, descripcion=detalle.descripcion)


# --- Listado -------------------------------------------------------------------------


class OrdenEntradas(StrEnum):
    FECHA = "fecha"
    FECHA_DESC = "-fecha"


def _criterios_de_orden(orden: OrdenEntradas | None) -> list[ColumnElement[Any]]:
    """Por defecto, la más reciente primero: es la que se está revisando."""
    if orden is OrdenEntradas.FECHA:
        return [Entrada.fecha.asc(), Entrada.id.asc()]
    return [Entrada.fecha.desc(), Entrada.id.desc()]


def listar(
    bd: Session,
    *,
    estado: EstadoEntrada | None = None,
    origen: OrigenEntrada | None = None,
    proveedor_id: int | None = None,
    busqueda: str | None = None,
    producto_id: int | None = None,
    desde: datetime | None = None,
    hasta: datetime | None = None,
    orden: OrdenEntradas | None = None,
    pagina: int,
    por_pagina: int | None,
) -> tuple[list[Entrada], int]:
    filtros = FiltrosEntrada(
        producto_id=producto_id,
        desde=desde,
        hasta=hasta,
        estado=estado,
        origen=origen,
        proveedor_id=proveedor_id,
        busqueda=(busqueda or "").strip() or None,
    )
    return repositorio.listar(
        bd, filtros, orden=_criterios_de_orden(orden), pagina=pagina, por_pagina=por_pagina
    )


def contar_por_estado(bd: Session) -> dict[EstadoEntrada, int]:
    return repositorio.contar_por_estado(bd)


def _releer(bd: Session) -> None:
    """Invalida lo que la sesión tiene en memoria tras escribir.

    La sesión se abre con `expire_on_commit=False` (`db/session.py`), así que un objeto
    cargado antes del commit conservaría sus relaciones tal como estaban: una entrada
    recién procesada seguiría pareciendo no tener factura ni líneas. Al expirarlas, la
    consulta siguiente lee de PostgreSQL."""
    bd.expire_all()


def obtener(bd: Session, entrada_id: int) -> Entrada:
    entrada = repositorio.por_id(bd, entrada_id)
    if entrada is None:
        raise NoEncontrada(entrada_id)
    return entrada


def documento(bd: Session, entrada_id: int, *, directorio: Path) -> tuple[ArchivoFactura, Path]:
    """Documento original de la entrada y su ruta real, para servirlo con sesión (CP-18)."""
    obtener(bd, entrada_id)
    archivo = repositorio.archivo_de_entrada(bd, entrada_id)
    if archivo is None:
        raise SinArchivo(entrada_id)
    ruta = archivos.ruta_absoluta(archivo.ruta_interna, directorio=directorio)
    if not ruta.is_file():
        # Metadatos sin contenido: el volumen no está montado o se perdió (RNF-11).
        logger.error("Falta en disco el documento de la entrada %s", entrada_id)
        raise SinArchivo(entrada_id)
    return archivo, ruta


# --- Carga del documento (RF-19) -----------------------------------------------------


def _exigir_archivo_nuevo(
    bd: Session, guardado: ArchivoGuardado, *, directorio: Path, excepto_entrada_id: int | None
) -> None:
    """Si ese contenido ya está en otra entrada, borra lo recién guardado y lo avisa."""
    repetidas = repositorio.entradas_con_el_mismo_archivo(
        bd, guardado.hash_sha256, excepto_entrada_id=excepto_entrada_id
    )
    if repetidas:
        archivos.eliminar(guardado.ruta_interna, directorio=directorio)
        raise ArchivoRepetido(repetidas[0])


def _registrar_archivo(bd: Session, entrada: Entrada, guardado: ArchivoGuardado) -> ArchivoFactura:
    archivo = ArchivoFactura(
        entrada_id=entrada.id,
        nombre_original=guardado.nombre_original,
        ruta_interna=guardado.ruta_interna,
        tipo_mime=guardado.tipo_mime,
        tamano_bytes=guardado.tamano_bytes,
        hash_sha256=guardado.hash_sha256,
    )
    bd.add(archivo)
    bd.flush()
    return archivo


def crear_con_documento(
    bd: Session,
    actor_id: int,
    *,
    flujo: BinaryIO,
    nombre: str | None,
    tipo_declarado: str | None,
    directorio: Path,
    maximo_bytes: int,
    permitir_repetido: bool = False,
) -> Entrada:
    """Crea el borrador con su documento en una sola operación (RF-19).

    El archivo se valida y se guarda **antes** de crear la entrada: si el documento no
    sirve, no queda ningún borrador vacío ni ningún archivo huérfano (RNF-11)."""
    guardado = archivos.guardar(
        flujo, nombre, tipo_declarado, directorio=directorio, maximo_bytes=maximo_bytes
    )
    if not permitir_repetido:
        _exigir_archivo_nuevo(bd, guardado, directorio=directorio, excepto_entrada_id=None)
    try:
        entrada = Entrada(origen=OrigenEntrada.IA, estado=EstadoEntrada.BORRADOR)
        bd.add(entrada)
        bd.flush()
        archivo = _registrar_archivo(bd, entrada, guardado)
        auditoria.registrar(
            bd,
            actor_id=actor_id,
            accion=auditoria.ENTRADA_CREADA,
            entidad=auditoria.ENTIDAD_ENTRADA,
            entidad_id=entrada.id,
            posteriores={
                "origen": entrada.origen,
                "estado": entrada.estado,
                "archivo_id": archivo.id,
                "nombre_original": archivo.nombre_original,
                "tipo_mime": archivo.tipo_mime,
                "tamano_bytes": archivo.tamano_bytes,
                "hash_sha256": archivo.hash_sha256,
            },
        )
        bd.commit()
        _releer(bd)
    except BaseException:
        bd.rollback()
        archivos.eliminar(guardado.ruta_interna, directorio=directorio)
        raise
    return obtener(bd, entrada.id)


def reemplazar_documento(
    bd: Session,
    entrada_id: int,
    actor_id: int,
    *,
    flujo: BinaryIO,
    nombre: str | None,
    tipo_declarado: str | None,
    directorio: Path,
    maximo_bytes: int,
    permitir_repetido: bool = False,
) -> Entrada:
    """Sustituye el documento de un borrador (por ejemplo, tras cargar el archivo
    equivocado). El anterior se borra del volumen una vez guardado el nuevo."""
    entrada = obtener(bd, entrada_id)
    if entrada.estado not in EDITABLES:
        raise EstadoNoPermitido(MENSAJE_NO_EDITABLE)

    anterior = repositorio.archivo_de_entrada(bd, entrada_id)
    guardado = archivos.guardar(
        flujo, nombre, tipo_declarado, directorio=directorio, maximo_bytes=maximo_bytes
    )
    if not permitir_repetido:
        _exigir_archivo_nuevo(
            bd, guardado, directorio=directorio, excepto_entrada_id=entrada_id
        )
    try:
        if anterior is not None:
            bd.delete(anterior)
            bd.flush()
        archivo = _registrar_archivo(bd, entrada, guardado)
        auditoria.registrar(
            bd,
            actor_id=actor_id,
            accion=auditoria.ARCHIVO_SUSTITUIDO,
            entidad=auditoria.ENTIDAD_ENTRADA,
            entidad_id=entrada.id,
            anteriores=(
                {"archivo_id": anterior.id, "nombre_original": anterior.nombre_original}
                if anterior is not None
                else None
            ),
            posteriores={
                "archivo_id": archivo.id,
                "nombre_original": archivo.nombre_original,
                "tipo_mime": archivo.tipo_mime,
                "tamano_bytes": archivo.tamano_bytes,
                "hash_sha256": archivo.hash_sha256,
            },
        )
        bd.commit()
        _releer(bd)
    except BaseException:
        bd.rollback()
        archivos.eliminar(guardado.ruta_interna, directorio=directorio)
        raise
    if anterior is not None:
        archivos.eliminar(anterior.ruta_interna, directorio=directorio)
    return obtener(bd, entrada_id)


# --- Procesamiento con IA (RF-20 a RF-26) --------------------------------------------


def _marcar_procesando(bd: Session, entrada_id: int, *, forzar: bool) -> ArchivoFactura:
    """Primera transacción: comprueba el estado y reserva la entrada.

    El bloqueo de fila hace que dos peticiones simultáneas no produzcan dos llamadas al
    servicio de IA: la segunda encuentra PROCESANDO y se rechaza (RN-07, RNF-13)."""
    entrada = repositorio.bloquear(bd, entrada_id)
    if entrada is None:
        raise NoEncontrada(entrada_id)
    if entrada.origen is OrigenEntrada.MANUAL:
        raise EstadoNoPermitido("Las entradas manuales no admiten lectura con IA.")
    if entrada.estado is EstadoEntrada.PROCESANDO:
        raise EstadoNoPermitido(MENSAJE_YA_PROCESANDO)
    if entrada.estado not in EDITABLES:
        raise EstadoNoPermitido(MENSAJE_NO_EDITABLE)
    # Una factura ya leída no se vuelve a enviar salvo petición expresa (RNF-13).
    if entrada.estado is EstadoEntrada.PENDIENTE_REVISION and not forzar:
        raise EstadoNoPermitido(MENSAJE_YA_PROCESADA)

    archivo = repositorio.archivo_de_entrada(bd, entrada_id)
    if archivo is None:
        raise SinArchivo(entrada_id)

    entrada.estado = EstadoEntrada.PROCESANDO
    entrada.extraccion_intentos += 1
    entrada.extraccion_error = None
    bd.commit()
    return archivo


def _anotar_fallo(bd: Session, entrada_id: int, actor_id: int, mensaje: str) -> None:
    """Segunda transacción cuando la lectura falla: el borrador vuelve a su estado
    anterior con el motivo, sin perder el documento ni lo que ya se hubiera leído."""
    entrada = repositorio.bloquear(bd, entrada_id)
    if entrada is None:
        return
    entrada.estado = (
        EstadoEntrada.PENDIENTE_REVISION if entrada.extraccion else EstadoEntrada.BORRADOR
    )
    entrada.extraccion_error = mensaje[:500]
    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=auditoria.LECTURA_FALLIDA,
        entidad=auditoria.ENTIDAD_ENTRADA,
        entidad_id=entrada.id,
        posteriores={"estado": entrada.estado, "motivo": entrada.extraccion_error},
    )
    bd.commit()


def _preseleccionar_proveedor(
    bd: Session, entrada: Entrada, extraida: ExtraccionFactura
) -> int | None:
    """Deja elegido el proveedor cuando la factura lo identifica sin ambigüedad (RF-28).

    Decisión de la dirección del proyecto (2026-12-12): si la entrada ya sabe de quién es
    la factura, se elige ese proveedor en vez de pedir que lo confirmen otra vez. Sigue
    siendo cambiable en la revisión («Cambiar», «Quitar»), y quitarlo no se rellena solo:
    esto ocurre una vez, al leer el documento, no en cada consulta de la revisión.

    No lo decide la IA: la coincidencia es exacta por RUC o por nombre contra el catálogo
    (`services/coincidencias`), y nada se registra hasta que una persona confirma la
    entrada (RN-01). Un proveedor ya elegido o una propuesta de proveedor nuevo manda
    sobre esto: volver a leer el documento no deshace esa decisión.

    Devuelve el id preseleccionado, para que quede en la auditoría de la lectura."""
    if entrada.proveedor_id is not None or entrada.proveedor_nuevo is not None:
        return None
    coincidencia = coincidencias.identificar_proveedor(bd, extraida)
    if coincidencia.tipo is not coincidencias.TipoCoincidencia.EXACTA:
        return None
    if coincidencia.proveedor is None:
        return None
    entrada.proveedor_id = coincidencia.proveedor.id
    return coincidencia.proveedor.id


def _escribir_factura(bd: Session, entrada: Entrada, extraida: ExtraccionFactura) -> Factura:
    """Datos generales leídos, en la factura en BORRADOR de la entrada (RF-21).

    El proveedor no se escribe en la **factura**: se le asigna al confirmar la entrada,
    que es cuando deja de ser un borrador (`services/confirmacion.py`). Lo que sí puede
    quedar elegido en la entrada es el de `_preseleccionar_proveedor`."""
    factura = entrada.factura
    if factura is None:
        factura = Factura(entrada_id=entrada.id, estado=EstadoFactura.BORRADOR)
        bd.add(factura)
    datos = extraida.factura
    factura.numero_original = datos.numero
    factura.numero_normalizado = normalizar_numero(datos.numero)
    factura.fecha = datos.fecha
    factura.subtotal = datos.subtotal
    factura.descuento = datos.descuento
    factura.impuesto = datos.impuesto
    factura.total = datos.total
    bd.flush()
    return factura


def _escribir_lineas(
    bd: Session, entrada: Entrada, extraida: ExtraccionFactura
) -> list[EntradaDetalle]:
    """Líneas leídas (RF-22). `datos_originales` conserva la lectura tal cual, para que
    la pantalla de revisión pueda mostrar siempre de dónde viene cada valor."""
    repositorio.borrar_detalles(bd, entrada.id)
    creadas: list[EntradaDetalle] = []
    for orden, linea in enumerate(extraida.lineas, start=1):
        evaluada = validacion_monetaria.evaluar(linea)
        creadas.append(
            EntradaDetalle(
                entrada_id=entrada.id,
                orden=orden,
                producto_id=None,
                datos_originales=auditoria.valor_auditable(linea.model_dump()),
                codigo=linea.codigo,
                descripcion=linea.descripcion,
                cantidad=linea.cantidad,
                unidad=linea.unidad,
                factor_conversion=None,
                costo_unitario=evaluada.costo,
                descuento=evaluada.descuento,
                importe=evaluada.importe if evaluada.importe is not None else evaluada.referencia,
                # La clasificación normal/promocional la confirma la persona (RN-16).
                tipo_costo=None,
                incluido=True,
            )
        )
    bd.add_all(creadas)
    bd.flush()
    return creadas


def asociar_productos_reconocidos(
    bd: Session, entrada: Entrada, lineas: list[EntradaDetalle]
) -> int:
    """Asocia cada línea cuyo producto el catálogo reconoce sin ambigüedad (RF-23, RF-28).

    Decisión de la dirección del proyecto (2026-12-12), la misma que la del proveedor: lo
    que la entrada ya sabe no se vuelve a preguntar. Una coincidencia `EXACTA` es el
    código que ese proveedor usa para el producto, el código interno del catálogo o el
    mismo nombre: no hay una segunda candidata entre la que elegir. Las ambiguas y las
    nuevas se quedan como están, que ahí sí hay algo que decidir.

    Sigue siendo revisable: en la tabla de revisión cada línea se cambia a otro producto,
    se da de alta como nuevo o se excluye, y nada entra al inventario hasta confirmar
    (RN-01). Un producto desactivado no se asocia: no puede recibir existencias.

    Se llama al leer el documento y al elegir el proveedor a mano (`services/borradores`),
    que es justo cuando aparecen los códigos de ese proveedor; nunca al consultar la
    revisión, porque entonces deshacer una asociación sería imposible: quitar el producto
    de una línea es una decisión que se respeta (`producto_id: null`, RF-28).

    Devuelve cuántas líneas quedaron asociadas, para la auditoría de la lectura."""
    asociadas = 0
    # Con una propuesta de proveedor nuevo, los códigos del proveedor que el catálogo
    # sugiere no valen para asociar: la persona ya dijo que la factura es de otro. La
    # revisión los sigue mostrando como pista, pero mostrar no es escribir.
    proveedor_id = (
        None
        if entrada.proveedor_id is None and entrada.proveedor_nuevo is not None
        else proveedor_efectivo(bd, entrada)
    )
    for detalle in lineas:
        if detalle.producto_id is not None or detalle.producto_nuevo is not None:
            continue
        coincidencia = coincidencias.identificar_producto(
            bd, _linea_de(detalle), proveedor_id
        )
        producto = coincidencia.producto
        if coincidencia.tipo is not coincidencias.TipoCoincidencia.EXACTA:
            continue
        if producto is None or not producto.activo:
            continue
        detalle.producto_id = producto.id
        asociadas += 1
    if asociadas:
        bd.flush()
    return asociadas


def procesar(
    bd: Session,
    entrada_id: int,
    actor_id: int,
    extractor: ExtractorFacturas,
    *,
    directorio: Path,
    forzar: bool = False,
) -> Entrada:
    """Lee la factura con IA y deja el resultado pendiente de revisión.

    La llamada al servicio externo ocurre **fuera** de cualquier transacción abierta:
    una lectura lenta no mantiene bloqueada la base de datos."""
    archivo = _marcar_procesando(bd, entrada_id, forzar=forzar)
    ruta = archivos.ruta_absoluta(archivo.ruta_interna, directorio=directorio)
    try:
        contenido = ruta.read_bytes()
    except OSError:
        logger.exception("No se pudo leer del volumen el documento de la entrada %s", entrada_id)
        _anotar_fallo(bd, entrada_id, actor_id, MENSAJE_SIN_ARCHIVO)
        raise SinArchivo(entrada_id) from None

    resultado = extractor.extraer(
        Documento(nombre=archivo.nombre_original, tipo_mime=archivo.tipo_mime, contenido=contenido)
    )
    if not resultado.correcto:
        mensaje = resultado.mensaje or "No se pudo leer la factura."
        _anotar_fallo(bd, entrada_id, actor_id, mensaje)
        raise LecturaFallida(resultado.fallo or FalloExtraccion.NO_DISPONIBLE, mensaje)

    extraida = resultado.extraccion
    assert extraida is not None
    original = auditoria.valor_auditable(extraida.model_dump())
    objetivos = tuple(i for i, linea in enumerate(extraida.lineas, 1)
                      if validacion_monetaria.evaluar(linea).problemas)
    segunda = None
    if objetivos:
        segunda = extractor.extraer(Documento(
            nombre=archivo.nombre_original, tipo_mime=archivo.tipo_mime,
            contenido=contenido, lineas_objetivo=objetivos,
        ))
        if segunda.correcto:
            propuestas = segunda.extraccion.lineas
            ordenes = [linea.orden_documento for linea in propuestas]
            if len(ordenes) == len(set(ordenes)):
                for propuesta in propuestas:
                    orden = propuesta.orden_documento
                    if orden not in objetivos:
                        continue
                    anterior = extraida.lineas[orden - 1]
                    if propuesta.codigo != anterior.codigo or validacion_monetaria.evaluar(propuesta).problemas or validacion_monetaria.evaluar(propuesta).importe is None:
                        continue
                    extraida.lineas[orden - 1] = propuesta
    entrada = repositorio.bloquear(bd, entrada_id)
    if entrada is None:
        raise NoEncontrada(entrada_id)
    if segunda is not None:
        entrada.extraccion_intentos += 1
    rastro_anterior = entrada.extraccion or {}
    previas = list(rastro_anterior.get("lecturas_previas", []))
    if rastro_anterior.get("datos"):
        previas.append({clave: valor for clave, valor in rastro_anterior.items() if clave != "lecturas_previas"})
    entrada.extraccion = {
        "lecturas_previas": previas,
        "original": original,
        "segunda_lectura": {
            "lineas_objetivo": list(objetivos),
            "datos": auditoria.valor_auditable(segunda.extraccion.model_dump()) if segunda and segunda.correcto else None,
            "fallo": segunda.mensaje if segunda and not segunda.correcto else None,
        } if objetivos else None,
        "datos": auditoria.valor_auditable(extraida.model_dump()),
        "advertencias": extraida.advertencias,
    }
    entrada.extraccion_modelo = resultado.modelo
    entrada.extraccion_fecha = datetime.now(UTC)
    entrada.extraccion_error = None
    factura = _escribir_factura(bd, entrada, extraida)
    preseleccionado = _preseleccionar_proveedor(bd, entrada, extraida)
    lineas = _escribir_lineas(bd, entrada, extraida)
    asociadas = asociar_productos_reconocidos(bd, entrada, lineas)
    total_lineas = len(lineas)
    factura.descuento = _descuento_global(
        extraida.factura, [linea.importe for linea in extraida.lineas]
    )
    recalcular_totales(bd, entrada)
    entrada.estado = EstadoEntrada.PENDIENTE_REVISION
    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=auditoria.FACTURA_PROCESADA,
        entidad=auditoria.ENTIDAD_ENTRADA,
        entidad_id=entrada.id,
        posteriores={
            "estado": entrada.estado,
            "modelo": resultado.modelo,
            "lineas": total_lineas,
            "proveedor_preseleccionado": preseleccionado,
            "productos_asociados": asociadas,
            "advertencias": len(extraida.advertencias),
            "intento": entrada.extraccion_intentos,
        },
    )
    bd.commit()
    _releer(bd)
    logger.info(
        "Entrada %s procesada: lineas=%s advertencias=%s",
        entrada_id,
        total_lineas,
        len(extraida.advertencias),
    )
    return obtener(bd, entrada_id)
