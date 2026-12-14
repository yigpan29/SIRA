"""Confirmación y cancelación de una entrada de inventario (RF-33, RF-34).

Es el único punto del sistema en el que una factura leída se convierte en mercancía
registrada. Todo ocurre en **una transacción**: proveedor y productos nuevos, factura,
movimientos de inventario, costos y auditoría quedan juntos o no queda ninguno (RN-07,
CP-07). Si algo falla a mitad, la sesión se cierra sin confirmar y la base de datos queda
exactamente como estaba.

Qué reglas se aplican y dónde viven:

| Regla | Dónde |
|---|---|
| Existencias y libro mayor (RN-02 a RN-04) | `services/inventario.asentar` |
| Conversión de unidades (RN-05) | `services/costos.unidades_base` |
| Costo neto, variación y costo habitual (RN-11 a RN-19) | `services/costos` |
| Alta de producto y de proveedor (RF-09, RF-17) | `services/productos`, `services/proveedores` |
| Factura única por proveedor y número (RN-06) | índice de PostgreSQL + `requisitos` |

Aquí no se reimplementa ninguna: este módulo **orquesta** (AGENTS §5).

Idempotencia (RN-07, CP-06): se bloquea la fila de la entrada y se vuelve a leer su
estado. Dos peticiones simultáneas se ordenan, y la segunda encuentra CONFIRMADA y
devuelve el mismo resultado sin volver a sumar existencias.
"""

import logging
from dataclasses import dataclass, field
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy.orm import Session

from app.models.entrada import Entrada
from app.models.entrada_detalle import EntradaDetalle
from app.models.enums import (
    EstadoEntrada,
    EstadoExistencias,
    EstadoFactura,
    OrigenEntrada,
    TipoCosto,
    TipoMovimiento,
)
from app.models.producto import Producto
from app.models.producto_proveedor import ProductoProveedor
from app.repositories import entradas as repositorio, productos as repo_productos
from app.services import auditoria, costos, inventario, productos, proveedores, validacion_monetaria
from app.services.borradores import ProductoPropuesto, ProveedorPropuesto
from app.services.entradas import (
    promocion_sugerida,
    EDITABLES,
    MENSAJE_NO_EDITABLE,
    EstadoNoPermitido,
    NoEncontrada,
    factor_efectivo,
    obtener,
    recalcular_totales,
)
from app.services.integridad import traducir_unicidad

logger = logging.getLogger(__name__)

CERO = Decimal(0)

MENSAJE_YA_CANCELADA = "Esta entrada ya está cancelada."
MENSAJE_CONFIRMADA_NO_SE_CANCELA = (
    "Una entrada confirmada ya movió existencias y no se cancela. Habría que revertirla."
)
MENSAJE_NO_CONFIRMABLE = "Esta entrada no está en un estado que se pueda confirmar."

# Restricción que impide registrar dos veces la misma factura (RN-06, `models/factura.py`).
UQ_FACTURA_REGISTRADA = "uq_factura_proveedor_numero_registrada"
MENSAJE_DUPLICADO = (
    "Esa factura ya está registrada para este proveedor. No se puede registrar dos veces."
)


# --- Errores -------------------------------------------------------------------------


class RequisitosPendientes(Exception):
    """Faltan datos obligatorios para confirmar (422, RF-33)."""

    def __init__(self, requisitos: list["Requisito"]) -> None:
        super().__init__("Requisitos pendientes")
        self.requisitos = requisitos
        self.mensaje = requisitos[0].mensaje if requisitos else MENSAJE_NO_CONFIRMABLE


class FacturaDuplicada(Exception):
    """Ya hay una factura registrada con ese proveedor y número (409, RN-06)."""

    def __init__(self, mensaje: str = MENSAJE_DUPLICADO) -> None:
        super().__init__(mensaje)
        self.mensaje = mensaje


# --- Requisitos para confirmar (RF-33) -----------------------------------------------


@dataclass(frozen=True)
class Requisito:
    """Algo que falta antes de poder confirmar. `linea_id` lo sitúa en una línea."""

    mensaje: str
    linea_id: int | None = None


def _requisitos_generales(bd: Session, entrada: Entrada) -> list[Requisito]:
    """Qué hace falta para registrar, según lo que la entrada tenga detrás.

    - Con documento cargado: proveedor, número y fecha.
    - Manual con número de factura: es una factura y exige proveedor (RN-06); la fecha se
      completa si se tiene (decisión de la dirección, 2026-12-12).
    - Manual sin número: no se inventa una factura y se exige el motivo (RN-10)."""
    requisitos: list[Requisito] = []
    factura = entrada.factura
    con_archivo = repositorio.archivo_de_entrada(bd, entrada.id) is not None
    manual = entrada.origen is OrigenEntrada.MANUAL and not con_archivo
    numero = factura.numero_original if factura is not None else None

    if manual and not numero:
        if not entrada.motivo:
            requisitos.append(
                Requisito("Escribe el motivo de esta entrada manual, que no tiene factura.")
            )
        return requisitos

    if entrada.proveedor_id is None and entrada.proveedor_nuevo is None:
        requisitos.append(Requisito("Elige el proveedor de la factura o regístralo como nuevo."))
    if not numero:
        requisitos.append(Requisito("Escribe el número de la factura."))
    if not manual and (factura is None or factura.fecha is None):
        requisitos.append(Requisito("Escribe la fecha de la factura."))
    return requisitos


def _requisitos_de_linea(bd: Session, detalle: EntradaDetalle) -> list[Requisito]:
    requisitos: list[Requisito] = []
    numero = detalle.orden

    if detalle.producto_id is None and detalle.producto_nuevo is None:
        requisitos.append(
            Requisito(
                f"Línea {numero}: asóciala a un producto del catálogo, regístrala como "
                "producto nuevo o exclúyela.",
                detalle.id,
            )
        )
    elif detalle.producto_id is not None:
        producto = repo_productos.por_id(bd, detalle.producto_id)
        if producto is None or not producto.activo:
            requisitos.append(
                Requisito(
                    f"Línea {numero}: el producto está desactivado. Reactívalo o elige otro.",
                    detalle.id,
                )
            )
    if detalle.cantidad is None or detalle.cantidad <= CERO:
        requisitos.append(Requisito(f"Línea {numero}: escribe la cantidad de la factura.", detalle.id))
    factor = factor_efectivo(bd, detalle)
    if factor is None or factor <= CERO:
        # Sin producto todavía no hay unidad base con la que comparar: el requisito de
        # arriba ya dice qué hacer, y repetirlo aquí solo añade ruido.
        if detalle.producto_id is not None or detalle.producto_nuevo is not None:
            requisitos.append(
                Requisito(
                    f"Línea {numero}: confirma las unidades por medida: cuánto contiene cada "
                    f"{detalle.unidad or 'medida'} de la factura en la medida base.",
                    detalle.id,
                )
            )
    if detalle.costo_unitario is None:
        requisitos.append(Requisito(f"Línea {numero}: escribe el costo unitario.", detalle.id))
    if costos.clasificacion_efectiva(
        detalle.tipo_costo, detalle.descuento, promocion_sugerida(detalle)
    ) is None:
        requisitos.append(
            Requisito(
                f"Línea {numero}: tiene descuento; indica si el costo es normal o "
                "promocional.",
                detalle.id,
            )
        )
    if not requisitos:
        try:
            costos.costo_neto_unitario(
                cantidad=detalle.cantidad,
                costo_unitario=detalle.costo_unitario,
                descuento=detalle.descuento,
                factor_conversion=factor,
            )
        except costos.CostoNegativo:
            requisitos.append(
                Requisito(
                    f"Línea {numero}: el descuento supera el importe de la línea. "
                    "Revisa las dos cifras.",
                    detalle.id,
                )
            )
        except costos.DatosInsuficientes:  # pragma: no cover - cubierto por los anteriores
            pass
    return requisitos


def _requisito_de_duplicado(bd: Session, entrada: Entrada) -> list[Requisito]:
    """Un duplicado impide confirmar, no solo avisa (RF-25). Con el proveedor todavía sin
    asignar no hay nada que comparar: la clave de RN-06 es proveedor + número."""
    factura = entrada.factura
    if factura is None or not factura.numero_normalizado or entrada.proveedor_id is None:
        return []
    registrada = repositorio.factura_registrada(
        bd, entrada.proveedor_id, factura.numero_normalizado, excepto_entrada_id=entrada.id
    )
    if registrada is None:
        return []
    return [
        Requisito(
            f"La factura {registrada.numero_original} de este proveedor ya está registrada "
            f"en la entrada n.º {registrada.entrada_id}. No se puede registrar dos veces."
        )
    ]


def requisitos(bd: Session, entrada: Entrada) -> list[Requisito]:
    """Todo lo que falta para poder confirmar, en el orden en que conviene resolverlo.

    La pantalla de revisión muestra esta lista y deshabilita el botón de confirmar; la
    confirmación la vuelve a calcular antes de escribir, así que la validación de la
    interfaz y la del backend son literalmente la misma (AGENTS §6)."""
    if entrada.estado not in EDITABLES:
        return [Requisito(MENSAJE_NO_CONFIRMABLE)]
    lista = _requisitos_generales(bd, entrada)
    incluidas = [d for d in entrada.detalles if d.incluido]
    if not incluidas:
        lista.append(
            Requisito("Incluye al menos una línea: una entrada sin líneas no registra nada.")
        )
    for detalle in sorted(incluidas, key=lambda d: d.orden):
        lista.extend(_requisitos_de_linea(bd, detalle))
        if validacion_monetaria.problemas_linea(detalle):
            lista.append(Requisito("Revisa el importe o descuento marcado en esta línea.", detalle.id))
    if validacion_monetaria.problemas_factura(entrada):
        lista.append(Requisito("Revisa los totales marcados antes de confirmar."))
    lista.extend(_requisito_de_duplicado(bd, entrada))
    return lista


# --- Resultado -----------------------------------------------------------------------


@dataclass(frozen=True)
class LineaAplicada:
    """Qué le hizo la confirmación a una línea: cuánto entró y a qué costo (PRD §11)."""

    linea_id: int
    producto_id: int
    producto_creado: bool
    cantidad_base: Decimal
    existencias_anterior: Decimal
    existencias_posterior: Decimal
    # Estado de existencias antes y después de la entrada, los dos de `services/reorden`.
    # Si cambian, la confirmación acaba de resolver —o de cambiar de nivel— la alerta del
    # producto, y la pantalla lo dice (RF-08, RN-22, RN-24, CP-14).
    estado_anterior: EstadoExistencias
    estado_posterior: EstadoExistencias
    costo_neto: Decimal
    tipo_costo: TipoCosto
    variacion: costos.Variacion


@dataclass(frozen=True)
class ResultadoConfirmacion:
    entrada: Entrada
    lineas: list[LineaAplicada] = field(default_factory=list)
    proveedor_creado_id: int | None = None
    productos_creados: int = 0
    # `True` si la entrada ya estaba confirmada: la petición no cambió nada (RN-07).
    ya_estaba_confirmada: bool = False


# --- Materialización de las altas propuestas (RF-29) ---------------------------------


def _crear_proveedor(bd: Session, entrada: Entrada, actor_id: int) -> int | None:
    if entrada.proveedor_nuevo is None:
        return None
    propuesto = ProveedorPropuesto.desde_json(entrada.proveedor_nuevo)
    proveedor = proveedores.crear_sin_confirmar(
        bd,
        actor_id,
        nombre_comercial=propuesto.nombre_comercial,
        ruc=propuesto.ruc,
        telefono=propuesto.telefono,
        correo=propuesto.correo,
        direccion=propuesto.direccion,
    )
    entrada.proveedor_nuevo = None
    return proveedor.id


def _crear_producto(
    bd: Session, detalle: EntradaDetalle, proveedor_id: int | None, actor_id: int
) -> Producto:
    """Da de alta el producto propuesto para la línea, con existencias en cero: las
    unidades de esta factura entran después, como movimiento de entrada, igual que
    cualquier otra (RN-02)."""
    propuesto = ProductoPropuesto.desde_json(detalle.producto_nuevo or {})
    codigos: list[productos.CodigoDeProveedor] = []
    if propuesto.codigo_proveedor and proveedor_id is not None:
        codigos.append(
            productos.CodigoDeProveedor(
                proveedor_id=proveedor_id,
                codigo=propuesto.codigo_proveedor,
                factor_conversion=detalle.factor_conversion,
            )
        )
    producto = productos.crear_sin_confirmar(
        bd,
        actor_id,
        codigo_interno=propuesto.codigo_interno,
        nombre=propuesto.nombre,
        unidad_base_id=propuesto.unidad_base_id,
        descripcion=propuesto.descripcion,
        categoria_id=propuesto.categoria_id,
        punto_reorden=propuesto.punto_reorden,
        existencias_iniciales=CERO,
        codigos=codigos,
    )
    detalle.producto_id = producto.id
    detalle.producto_nuevo = None
    return producto


def _aprender_codigo(
    bd: Session, detalle: EntradaDetalle, producto: Producto, proveedor_id: int | None
) -> str | None:
    """Guarda el código con el que este proveedor nombra el producto, con el factor que
    la persona acaba de confirmar (RF-11, RN-05).

    Es lo que hace que la siguiente factura del mismo proveedor reconozca la línea sola
    (RF-23). No se toca una asociación que ya existe, ni se roba un código que apunta a
    otro producto."""
    codigo = (detalle.codigo or "").strip().upper()
    if not codigo or proveedor_id is None:
        return None
    existente = repo_productos.producto_con_codigo_de_proveedor(
        bd, proveedor_id, codigo, excepto_producto_id=None
    )
    if existente is not None:
        return None
    bd.add(
        ProductoProveedor(
            producto_id=producto.id,
            proveedor_id=proveedor_id,
            codigo_proveedor=codigo,
            factor_conversion=detalle.factor_conversion,
        )
    )
    bd.flush()
    return codigo


# --- Confirmación (RF-33) ------------------------------------------------------------


def confirmar(bd: Session, entrada_id: int, actor_id: int) -> ResultadoConfirmacion:
    """Registra la entrada: factura, movimientos, costos y existencias, en una transacción.

    Las violaciones de unicidad que PostgreSQL detecte en una carrera (dos peticiones que
    registran la misma factura, o el mismo código interno) se traducen al mismo error de
    negocio que la comprobación previa, en lugar de un 500 (AGENTS §6)."""
    traducciones = {
        **productos.traducciones_unicidad(),
        UQ_FACTURA_REGISTRADA: FacturaDuplicada,
    }
    with traducir_unicidad(bd, traducciones):
        return _confirmar(bd, entrada_id, actor_id)


def _confirmar(bd: Session, entrada_id: int, actor_id: int) -> ResultadoConfirmacion:
    entrada = repositorio.bloquear(bd, entrada_id)
    if entrada is None:
        raise NoEncontrada(entrada_id)
    if entrada.estado is EstadoEntrada.CONFIRMADA:
        # Reintentar una confirmación no vuelve a sumar existencias (RN-07, CP-06).
        bd.rollback()
        return ResultadoConfirmacion(
            entrada=obtener(bd, entrada_id), ya_estaba_confirmada=True
        )
    if entrada.estado not in EDITABLES:
        raise EstadoNoPermitido(MENSAJE_NO_CONFIRMABLE)

    # Un duplicado no es un dato que falte, sino un conflicto con lo ya registrado: se
    # comprueba aparte para responder 409 y no 422 (AGENTS §6, RN-06).
    duplicado = _requisito_de_duplicado(bd, entrada)
    if duplicado:
        raise FacturaDuplicada(duplicado[0].mensaje)
    pendientes = requisitos(bd, entrada)
    if pendientes:
        raise RequisitosPendientes(pendientes)

    proveedor_creado_id = _crear_proveedor(bd, entrada, actor_id)
    if proveedor_creado_id is not None:
        entrada.proveedor_id = proveedor_creado_id
    proveedor_id = entrada.proveedor_id

    factura = entrada.factura
    if factura is not None:
        factura.proveedor_id = proveedor_id
        # Lo que se registra son los totales de las líneas que entran.
        recalcular_totales(bd, entrada)
        bd.flush()

    aplicadas: list[LineaAplicada] = []
    creados = 0
    codigos_aprendidos: dict[str, int] = {}

    for detalle in sorted((d for d in entrada.detalles if d.incluido), key=lambda d: d.orden):
        # El factor derivado de la unidad base y la clasificación normal por defecto se
        # escriben en la línea antes de registrar nada: lo que queda en la factura y en el
        # historial es explícito, no una regla que haya que volver a aplicar para leerlo.
        # Va antes de crear el producto: el factor de uno nuevo se deduce de la propuesta, y
        # al crearlo la propuesta se borra de la línea.
        detalle.factor_conversion = factor_efectivo(bd, detalle)
        detalle.tipo_costo = costos.clasificacion_efectiva(
            detalle.tipo_costo, detalle.descuento, promocion_sugerida(detalle)
        )
        if detalle.producto_nuevo is not None:
            producto = _crear_producto(bd, detalle, proveedor_id, actor_id)
            producto_creado = True
            creados += 1
        else:
            assert detalle.producto_id is not None
            producto = inventario.bloquear_producto(bd, detalle.producto_id)
            producto_creado = False
            aprendido = _aprender_codigo(bd, detalle, producto, proveedor_id)
            if aprendido is not None:
                codigos_aprendidos[aprendido] = producto.id

        assert detalle.cantidad is not None and detalle.factor_conversion is not None
        assert detalle.costo_unitario is not None and detalle.tipo_costo is not None
        cantidad_base = costos.unidades_base(detalle.cantidad, detalle.factor_conversion)
        movimiento = inventario.asentar(
            bd,
            producto,
            tipo=TipoMovimiento.ENTRADA,
            cantidad=cantidad_base,
            motivo=None,
            actor_id=actor_id,
            accion=auditoria.ENTRADA_REGISTRADA,
            entrada_detalle_id=detalle.id,
        )
        costo_neto = costos.costo_neto_unitario(
            cantidad=detalle.cantidad,
            costo_unitario=detalle.costo_unitario,
            descuento=detalle.descuento,
            factor_conversion=detalle.factor_conversion,
        )
        anterior = producto.costo_habitual
        costos.registrar(
            bd,
            producto,
            costo_nuevo=costo_neto,
            tipo=detalle.tipo_costo,
            proveedor_id=proveedor_id,
            entrada_detalle_id=detalle.id,
            actor_id=actor_id,
        )
        aplicadas.append(
            LineaAplicada(
                linea_id=detalle.id,
                producto_id=producto.id,
                producto_creado=producto_creado,
                cantidad_base=cantidad_base,
                existencias_anterior=movimiento.existencias_anterior,
                existencias_posterior=movimiento.existencias_posterior,
                estado_anterior=movimiento.estado_anterior,
                estado_posterior=movimiento.estado_existencias,
                costo_neto=costo_neto,
                tipo_costo=detalle.tipo_costo,
                variacion=costos.comparar(anterior, costo_neto, tipo=detalle.tipo_costo),
            )
        )

    if factura is not None:
        factura.estado = EstadoFactura.CONFIRMADA
    entrada.estado = EstadoEntrada.CONFIRMADA
    entrada.fecha_confirmacion = datetime.now(UTC)
    bd.flush()

    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=auditoria.ENTRADA_CONFIRMADA,
        entidad=auditoria.ENTIDAD_ENTRADA,
        entidad_id=entrada.id,
        posteriores={
            "estado": entrada.estado,
            "proveedor_id": proveedor_id,
            "proveedor_creado": proveedor_creado_id,
            "factura_id": factura.id if factura is not None else None,
            "numero": factura.numero_original if factura is not None else None,
            "productos_creados": creados,
            "codigos_aprendidos": codigos_aprendidos,
            "lineas": [
                {
                    "linea_id": linea.linea_id,
                    "producto_id": linea.producto_id,
                    "cantidad_base": linea.cantidad_base,
                    "costo_neto": linea.costo_neto,
                    "tipo_costo": linea.tipo_costo,
                }
                for linea in aplicadas
            ],
        },
    )
    bd.commit()
    bd.expire_all()
    logger.info(
        "Entrada %s confirmada: lineas=%s productos_nuevos=%s",
        entrada_id,
        len(aplicadas),
        creados,
    )
    return ResultadoConfirmacion(
        entrada=obtener(bd, entrada_id),
        lineas=aplicadas,
        proveedor_creado_id=proveedor_creado_id,
        productos_creados=creados,
    )


# --- Cancelación (RF-34, CP-21) ------------------------------------------------------


def cancelar(bd: Session, entrada_id: int, actor_id: int, *, motivo: str | None = None) -> Entrada:
    """Descarta un borrador sin tocar inventario ni costos (RF-34, CP-21).

    El documento se conserva: la factura pasa a CANCELADA y deja de contar como
    registrada, así que su número vuelve a estar libre (RN-06). Una entrada ya confirmada
    no se cancela: movió existencias, y deshacerlo es una reversión (RF-35, RN-09)."""
    entrada = repositorio.bloquear(bd, entrada_id)
    if entrada is None:
        raise NoEncontrada(entrada_id)
    if entrada.estado is EstadoEntrada.CANCELADA:
        bd.rollback()
        return obtener(bd, entrada_id)
    if entrada.estado is EstadoEntrada.CONFIRMADA:
        raise EstadoNoPermitido(MENSAJE_CONFIRMADA_NO_SE_CANCELA)
    if entrada.estado not in EDITABLES:
        raise EstadoNoPermitido(MENSAJE_NO_EDITABLE)

    anterior = entrada.estado
    entrada.estado = EstadoEntrada.CANCELADA
    limpio = (motivo or "").strip() or None
    if limpio is not None:
        entrada.motivo = limpio
    factura = entrada.factura
    if factura is not None:
        factura.estado = EstadoFactura.CANCELADA
    bd.flush()
    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=auditoria.ENTRADA_CANCELADA,
        entidad=auditoria.ENTIDAD_ENTRADA,
        entidad_id=entrada.id,
        anteriores={"estado": anterior},
        posteriores={"estado": entrada.estado, "motivo": limpio},
    )
    bd.commit()
    bd.expire_all()
    return obtener(bd, entrada_id)
