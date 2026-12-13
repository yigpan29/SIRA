"""Corrección de un borrador de entrada antes de confirmarlo (RF-28 a RF-31).

Lo que se puede hacer aquí:

- corregir los datos generales de la factura y asociar el proveedor, o proponer uno
  nuevo (RF-28, RF-29);
- corregir cada línea, asociarla a un producto del catálogo o proponer un producto
  nuevo, confirmar el factor de conversión y la clasificación del costo (RF-28, RF-29,
  RN-05, RN-16);
- excluir una línea: sigue visible en la factura y no moverá existencias ni costos
  (RF-30);
- añadir y quitar líneas escritas a mano, y abrir una entrada manual sin IA (RF-31).

Lo que **no** hace: nada de esto toca `producto.existencias`, `movimiento_inventario` ni
`historial_costo`. Un borrador corregido sigue siendo una propuesta; el inventario se
mueve al confirmar (`services/confirmacion.py`, PRD §7.4).

Las altas de proveedor y de producto se **proponen** aquí y se **materializan al
confirmar** (RF-29): un borrador que se cancela no deja registros sueltos en el catálogo.
"""

from collections.abc import Mapping
from datetime import date
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from sqlalchemy.orm import Session

from app.models.entrada import Entrada
from app.models.entrada_detalle import EntradaDetalle
from app.models.enums import EstadoEntrada, EstadoFactura, OrigenEntrada
from app.models.factura import Factura
from app.repositories import catalogos, productos as repo_productos, proveedores as repo_proveedores
from app.repositories import entradas as repo_entradas
from app.services import auditoria, costos
from app.services.entradas import (
    EDITABLES,
    MENSAJE_NO_EDITABLE,
    EstadoNoPermitido,
    NoEncontrada,
    asociar_productos_reconocidos,
    normalizar_numero,
    obtener,
    recalcular_totales,
)

CERO = Decimal(0)

MENSAJE_PROVEEDOR_NO_VALIDO = (
    "Ese proveedor no existe o está desactivado. Reactívalo antes de usarlo en una entrada."
)
MENSAJE_PRODUCTO_NO_VALIDO = (
    "Ese producto no existe o está desactivado. Reactívalo antes de usarlo en una entrada."
)
MENSAJE_UNIDAD_NO_VALIDA = "Esa medida no existe o está desactivada."
MENSAJE_CATEGORIA_NO_VALIDA = "Esa categoría no existe o está desactivada."
MENSAJE_LINEA_NO_EXISTE = "Esa línea no pertenece a esta entrada."
MENSAJE_LINEA_LEIDA = (
    "Esta línea viene de la lectura de la factura y no se borra: exclúyela para que no "
    "entre en el inventario."
)

# Campos de los datos generales que admite una corrección.
CAMPOS_GENERALES = frozenset(
    {
        "proveedor_id",
        "proveedor_nuevo",
        "motivo",
        "numero",
        "fecha",
        "descuento",
    }
)
# Campos de la factura que, si vienen, obligan a que la entrada tenga un documento fiscal.
# El subtotal, el impuesto y el total no están: se calculan de las líneas.
CAMPOS_FACTURA = ("numero", "fecha", "descuento")

CAMPOS_LINEA = frozenset(
    {
        "producto_id",
        "producto_nuevo",
        "codigo",
        "descripcion",
        "cantidad",
        "unidad",
        "factor_conversion",
        "costo_unitario",
        "descuento",
        "importe",
        "tipo_costo",
        "incluido",
    }
)


# --- Errores -------------------------------------------------------------------------


class DatoNoValido(Exception):
    """Un dato de la corrección no es válido (422): proveedor, producto, unidad…"""

    def __init__(self, mensaje: str, campo: str | None = None) -> None:
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.campo = campo


class LineaNoEncontrada(Exception):
    """La línea no existe o no es de esta entrada (404)."""


class LineaNoBorrable(Exception):
    """Una línea leída de la factura se excluye, no se borra (409, RF-30)."""


# --- Propuestas de alta (RF-29) ------------------------------------------------------


@dataclass(frozen=True)
class ProveedorPropuesto:
    """Proveedor por dar de alta al confirmar. Mismos campos que el alta normal (RF-17)."""

    nombre_comercial: str
    ruc: str | None = None
    telefono: str | None = None
    correo: str | None = None
    direccion: str | None = None

    def como_json(self) -> dict[str, Any]:
        return {
            "nombre_comercial": self.nombre_comercial,
            "ruc": self.ruc,
            "telefono": self.telefono,
            "correo": self.correo,
            "direccion": self.direccion,
        }

    @classmethod
    def desde_json(cls, datos: Mapping[str, Any]) -> "ProveedorPropuesto":
        return cls(
            nombre_comercial=str(datos["nombre_comercial"]),
            ruc=datos.get("ruc"),
            telefono=datos.get("telefono"),
            correo=datos.get("correo"),
            direccion=datos.get("direccion"),
        )


@dataclass(frozen=True)
class ProductoPropuesto:
    """Producto por dar de alta al confirmar, con el código del proveedor de la factura.

    `codigo_proveedor` y `factor_conversion` se guardan como `producto_proveedor` al
    crearlo, así que la próxima factura de ese proveedor ya lo reconoce (RF-11, RN-05)."""

    nombre: str
    unidad_base_id: int
    codigo_interno: str | None = None
    descripcion: str | None = None
    categoria_id: int | None = None
    punto_reorden: Decimal = CERO
    codigo_proveedor: str | None = None

    def como_json(self) -> dict[str, Any]:
        return auditoria.valor_auditable(
            {
                "codigo_interno": self.codigo_interno,
                "nombre": self.nombre,
                "unidad_base_id": self.unidad_base_id,
                "descripcion": self.descripcion,
                "categoria_id": self.categoria_id,
                "punto_reorden": self.punto_reorden,
                "codigo_proveedor": self.codigo_proveedor,
            }
        )

    @classmethod
    def desde_json(cls, datos: Mapping[str, Any]) -> "ProductoPropuesto":
        reorden = datos.get("punto_reorden")
        return cls(
            codigo_interno=datos.get("codigo_interno"),
            nombre=str(datos["nombre"]),
            unidad_base_id=int(datos["unidad_base_id"]),
            descripcion=datos.get("descripcion"),
            categoria_id=datos.get("categoria_id"),
            punto_reorden=Decimal(str(reorden)) if reorden is not None else CERO,
            codigo_proveedor=datos.get("codigo_proveedor"),
        )


# --- Validaciones compartidas --------------------------------------------------------


def _exigir_editable(entrada: Entrada) -> None:
    if entrada.estado not in EDITABLES:
        raise EstadoNoPermitido(MENSAJE_NO_EDITABLE)


def _validar_proveedor(bd: Session, proveedor_id: int) -> None:
    proveedor = repo_proveedores.por_id(bd, proveedor_id)
    if proveedor is None or not proveedor.activo:
        raise DatoNoValido(MENSAJE_PROVEEDOR_NO_VALIDO, "proveedor_id")


def _validar_producto(bd: Session, producto_id: int) -> None:
    producto = repo_productos.por_id(bd, producto_id)
    if producto is None or not producto.activo:
        raise DatoNoValido(MENSAJE_PRODUCTO_NO_VALIDO, "producto_id")


def _validar_producto_propuesto(bd: Session, propuesto: ProductoPropuesto) -> None:
    """Las mismas comprobaciones que el alta de producto, pero ahora, para que la
    persona vea el error mientras revisa y no al confirmar (AGENTS §6)."""
    unidad = catalogos.unidad_por_id(bd, propuesto.unidad_base_id)
    if unidad is None or not unidad.activo:
        raise DatoNoValido(MENSAJE_UNIDAD_NO_VALIDA, "producto_nuevo.unidad_base_id")
    if propuesto.categoria_id is not None:
        categoria = catalogos.categoria_por_id(bd, propuesto.categoria_id)
        if categoria is None or not categoria.activo:
            raise DatoNoValido(MENSAJE_CATEGORIA_NO_VALIDA, "producto_nuevo.categoria_id")
    if not propuesto.codigo_interno:
        return  # lo asignará el sistema al confirmar
    codigo = propuesto.codigo_interno.strip().upper()
    if codigo == (propuesto.codigo_proveedor or "").strip().upper():
        raise DatoNoValido(
            "El código interno no puede ser igual al del proveedor. Déjalo vacío y el sistema asigna uno.",
            "producto_nuevo.codigo_interno",
        )
    existente = repo_productos.por_codigo_interno(bd, codigo)
    if existente is not None:
        raise DatoNoValido(
            f"El código interno {codigo} ya es de «{existente.nombre}». "
            "Asocia la línea a ese producto o usa otro código.",
            "producto_nuevo.codigo_interno",
        )


# --- Datos generales (RF-28, RF-29) --------------------------------------------------


def _asegurar_factura(bd: Session, entrada: Entrada) -> Factura:
    """La factura en BORRADOR de la entrada; se crea si aún no existe.

    Una entrada manual puede empezar sin documento fiscal y recibirlo después, cuando la
    persona escribe el número y la fecha (RF-31)."""
    if entrada.factura is not None:
        return entrada.factura
    factura = Factura(entrada_id=entrada.id, estado=EstadoFactura.BORRADOR)
    bd.add(factura)
    bd.flush()
    bd.refresh(entrada, ["factura"])
    return factura


def _aplicar_proveedor(bd: Session, entrada: Entrada, cambios: Mapping[str, Any]) -> None:
    """Asocia un proveedor del catálogo o propone uno nuevo. Son excluyentes: elegir uno
    borra la otra opción, para que no quede un borrador con las dos cosas.

    Elegir el proveedor cambia lo que el catálogo reconoce: los códigos de la factura son
    los suyos. Las líneas que con ese proveedor coinciden sin ambigüedad quedan asociadas
    en el mismo momento, igual que al leer el documento (`entradas`, RF-23). Era el caso
    de la factura cuyo RUC se leyó mal: se elegía el proveedor a mano y las líneas
    seguían pidiendo que se eligiera producto por producto lo que ya estaba identificado.
    """
    if "proveedor_id" in cambios:
        proveedor_id = cambios["proveedor_id"]
        if proveedor_id is not None:
            _validar_proveedor(bd, proveedor_id)
            entrada.proveedor_nuevo = None
        cambia = proveedor_id != entrada.proveedor_id
        entrada.proveedor_id = proveedor_id
        if proveedor_id is not None and cambia:
            asociar_productos_reconocidos(bd, entrada, list(entrada.detalles))
    if "proveedor_nuevo" in cambios:
        propuesto = cambios["proveedor_nuevo"]
        if propuesto is None:
            entrada.proveedor_nuevo = None
        else:
            entrada.proveedor_nuevo = propuesto.como_json()
            entrada.proveedor_id = None


def _aplicar_factura(bd: Session, entrada: Entrada, cambios: Mapping[str, Any]) -> Factura | None:
    if not any(campo in cambios for campo in CAMPOS_FACTURA):
        return entrada.factura
    # Una entrada manual sin documento solo tiene factura si tiene número (RN-10): sin él
    # no se crea, y borrarlo quita la factura del borrador con lo que dependía de ella.
    if (
        entrada.origen is OrigenEntrada.MANUAL
        and repo_entradas.archivo_de_entrada(bd, entrada.id) is None
    ):
        if "numero" in cambios:
            numero_final = (cambios["numero"] or "").strip() or None
        else:
            numero_final = entrada.factura.numero_original if entrada.factura else None
        if numero_final is None:
            if cambios.get("fecha") is not None:
                raise DatoNoValido("Escribe primero el número de la factura.", "fecha")
            if entrada.factura is not None:
                bd.delete(entrada.factura)
                bd.flush()
                bd.refresh(entrada, ["factura"])
            return None
    factura = _asegurar_factura(bd, entrada)
    if "numero" in cambios:
        numero = (cambios["numero"] or "").strip() or None
        factura.numero_original = numero
        factura.numero_normalizado = normalizar_numero(numero)
    for campo in ("fecha", "descuento"):
        if campo in cambios:
            setattr(factura, campo, cambios[campo])
    return factura


def _retrato_general(entrada: Entrada) -> dict[str, Any]:
    factura = entrada.factura
    return auditoria.valor_auditable(
        {
            "proveedor_id": entrada.proveedor_id,
            "proveedor_nuevo": entrada.proveedor_nuevo,
            "motivo": entrada.motivo,
            "numero": factura.numero_original if factura else None,
            "fecha": factura.fecha if factura else None,
            "subtotal": factura.subtotal if factura else None,
            "descuento": factura.descuento if factura else None,
            "impuesto": factura.impuesto if factura else None,
            "total": factura.total if factura else None,
        }
    )


def corregir(
    bd: Session, entrada_id: int, cambios: Mapping[str, Any], actor_id: int
) -> Entrada:
    """Aplica solo los campos presentes en `cambios` (claves de `CAMPOS_GENERALES`).

    El número se guarda tal como lo escribe la persona y, además, normalizado: es la
    clave con la que PostgreSQL impide registrar dos veces la misma factura (RN-06)."""
    entrada = obtener(bd, entrada_id)
    _exigir_editable(entrada)
    anteriores = _retrato_general(entrada)

    _aplicar_proveedor(bd, entrada, cambios)
    if _aplicar_factura(bd, entrada, cambios) is not None:
        recalcular_totales(bd, entrada)
    if "motivo" in cambios:
        motivo = cambios["motivo"]
        entrada.motivo = (motivo or "").strip() or None if isinstance(motivo, str) else motivo

    bd.flush()
    posteriores = _retrato_general(entrada)
    if posteriores == anteriores and not cambios.get("revision_monetaria"):
        return entrada
    if cambios.get("revision_monetaria"):
        from app.services.validacion_monetaria import huella_factura
        entrada.extraccion = {**(entrada.extraccion or {}), "revision_monetaria_factura": {
            "motivo": cambios["revision_monetaria"], "actor_id": actor_id, "huella": huella_factura(entrada),
        }}
    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=auditoria.ENTRADA_CORREGIDA,
        entidad=auditoria.ENTIDAD_ENTRADA,
        entidad_id=entrada.id,
        anteriores=anteriores,
        posteriores={**posteriores, "revision_monetaria": cambios.get("revision_monetaria")},
    )
    bd.commit()
    bd.expire_all()
    return obtener(bd, entrada_id)


# --- Entrada manual (RF-31) ----------------------------------------------------------


def crear_manual(
    bd: Session,
    actor_id: int,
    *,
    motivo: str | None = None,
    proveedor_id: int | None = None,
    proveedor_nuevo: ProveedorPropuesto | None = None,
    lineas: list[Mapping[str, Any]] | None = None,
    numero: str | None = None,
    fecha: date | None = None,
) -> Entrada:
    """Abre una entrada escrita a mano, sin IA y sin documento (RF-31).

    Nace en PENDIENTE_REVISION porque no hay nada que leer: está lista para que se le
    escriban las líneas (PRD §7.4). Sin factura no se crea ningún documento fiscal: una
    entrada manual no inventa una factura que no existe (RN-10)."""
    if proveedor_id is not None:
        _validar_proveedor(bd, proveedor_id)
    entrada = Entrada(
        origen=OrigenEntrada.MANUAL,
        estado=EstadoEntrada.PENDIENTE_REVISION,
        proveedor_id=proveedor_id,
        proveedor_nuevo=proveedor_nuevo.como_json() if proveedor_nuevo is not None else None,
        motivo=(motivo or "").strip() or None,
    )
    bd.add(entrada)
    bd.flush()
    for orden, datos in enumerate(lineas or [], start=1):
        detalle = EntradaDetalle(entrada_id=entrada.id, orden=orden, incluido=True)
        bd.add(detalle)
        _aplicar_linea(bd, detalle, datos)
    bd.flush()
    if numero or fecha:
        _aplicar_factura(bd, entrada, {"numero": numero, "fecha": fecha})
        recalcular_totales(bd, entrada)
    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=auditoria.ENTRADA_CREADA,
        entidad=auditoria.ENTIDAD_ENTRADA,
        entidad_id=entrada.id,
        posteriores={
            "origen": entrada.origen,
            "estado": entrada.estado,
            "motivo": entrada.motivo,
            "proveedor_id": entrada.proveedor_id,
            "numero": entrada.factura.numero_original if entrada.factura else None,
        },
    )
    bd.commit()
    bd.expire_all()
    return obtener(bd, entrada.id)


# --- Líneas (RF-28 a RF-31) ----------------------------------------------------------


def _linea_de(entrada: Entrada, linea_id: int) -> EntradaDetalle:
    for detalle in entrada.detalles:
        if detalle.id == linea_id:
            return detalle
    raise LineaNoEncontrada(linea_id)


def _retrato_linea(detalle: EntradaDetalle) -> dict[str, Any]:
    return auditoria.valor_auditable(
        {
            campo: getattr(detalle, campo)
            for campo in (
                "producto_id",
                "producto_nuevo",
                "codigo",
                "descripcion",
                "cantidad",
                "unidad",
                "factor_conversion",
                "costo_unitario",
                "descuento",
                "importe",
                "tipo_costo",
                "incluido",
            )
        }
    )


def _aplicar_linea(bd: Session, detalle: EntradaDetalle, cambios: Mapping[str, Any]) -> None:
    """Asigna los campos presentes. `producto_id` y `producto_nuevo` son excluyentes: la
    línea apunta a un producto del catálogo o propone uno (RF-28, RF-29)."""
    if "producto_id" in cambios:
        producto_id = cambios["producto_id"]
        if producto_id is not None:
            _validar_producto(bd, producto_id)
            detalle.producto_nuevo = None
        detalle.producto_id = producto_id
    if "producto_nuevo" in cambios:
        propuesto = cambios["producto_nuevo"]
        if propuesto is None:
            detalle.producto_nuevo = None
        else:
            _validar_producto_propuesto(bd, propuesto)
            detalle.producto_nuevo = propuesto.como_json()
            detalle.producto_id = None
    cifras = (detalle.cantidad, detalle.costo_unitario, detalle.descuento)
    for campo in (
        "codigo",
        "descripcion",
        "cantidad",
        "unidad",
        "factor_conversion",
        "costo_unitario",
        "descuento",
        "tipo_costo",
        "incluido",
    ):
        if campo in cambios:
            setattr(detalle, campo, cambios[campo])
    if "importe" in cambios:
        detalle.importe = cambios["importe"]
    _completar_importe(
        detalle,
        explicito="importe" in cambios,
        cambian_cifras=cifras != (detalle.cantidad, detalle.costo_unitario, detalle.descuento),
    )


def _completar_importe(
    detalle: EntradaDetalle, *, explicito: bool, cambian_cifras: bool = False
) -> None:
    """Una línea conserva el importe que dice el documento mientras no se toquen sus
    cifras. Si cambian la cantidad, el costo o el descuento, el importe se vuelve a
    calcular, porque de él salen los totales. La cuenta la hace el servicio de costos."""
    if explicito or (detalle.importe is not None and not cambian_cifras):
        return
    if detalle.cantidad is None or detalle.costo_unitario is None:
        detalle.importe = None
        return
    neto = costos.importe_neto(detalle.cantidad, detalle.costo_unitario, detalle.descuento)
    # Un descuento mayor que la línea se señala al confirmar; no produce un importe negativo.
    detalle.importe = neto if neto >= 0 else None


def corregir_linea(
    bd: Session, entrada_id: int, linea_id: int, cambios: Mapping[str, Any], actor_id: int
) -> Entrada:
    """Corrige una línea: asociar producto, cantidad, factor, costo, clasificación o
    exclusión (RF-28, RF-30, RN-05, RN-16)."""
    entrada = obtener(bd, entrada_id)
    _exigir_editable(entrada)
    detalle = _linea_de(entrada, linea_id)
    anteriores = _retrato_linea(detalle)

    _aplicar_linea(bd, detalle, cambios)
    razon_revision = cambios.get("revision_monetaria")
    if razon_revision:
        from app.services.validacion_monetaria import huella
        rastro = dict(entrada.extraccion or {})
        revisiones = dict(rastro.get("revisiones_monetarias", {}))
        revisiones[str(detalle.id)] = {"motivo": razon_revision, "huella": huella(detalle), "actor_id": actor_id}
        entrada.extraccion = {**rastro, "revisiones_monetarias": revisiones}
    bd.flush()
    posteriores = _retrato_linea(detalle)
    if posteriores == anteriores and not cambios.get("revision_monetaria"):
        return entrada
    recalcular_totales(bd, entrada)
    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=auditoria.ENTRADA_CORREGIDA,
        entidad=auditoria.ENTIDAD_ENTRADA,
        entidad_id=entrada.id,
        anteriores={"linea_id": linea_id, **anteriores},
        posteriores={"linea_id": linea_id, "revision_monetaria": cambios.get("revision_monetaria"), **posteriores},
    )
    bd.commit()
    bd.expire_all()
    return obtener(bd, entrada_id)


def agregar_linea(
    bd: Session, entrada_id: int, datos: Mapping[str, Any], actor_id: int
) -> Entrada:
    """Añade una línea escrita a mano (RF-31): captura manual de una factura o entrada
    sin documento. `datos_originales` queda nulo, que es lo que distingue una línea
    escrita de una leída."""
    entrada = obtener(bd, entrada_id)
    _exigir_editable(entrada)
    siguiente = max((d.orden for d in entrada.detalles), default=0) + 1
    detalle = EntradaDetalle(entrada_id=entrada.id, orden=siguiente, incluido=True)
    bd.add(detalle)
    _aplicar_linea(bd, detalle, datos)
    recalcular_totales(bd, entrada)
    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=auditoria.ENTRADA_CORREGIDA,
        entidad=auditoria.ENTIDAD_ENTRADA,
        entidad_id=entrada.id,
        posteriores={"linea_id": detalle.id, "agregada": True, **_retrato_linea(detalle)},
    )
    bd.commit()
    bd.expire_all()
    return obtener(bd, entrada_id)


def borrar_linea(bd: Session, entrada_id: int, linea_id: int, actor_id: int) -> Entrada:
    """Borra una línea **escrita a mano**. Una línea leída de la factura no se borra: se
    excluye, y así sigue visible en el documento (RF-30)."""
    entrada = obtener(bd, entrada_id)
    _exigir_editable(entrada)
    detalle = _linea_de(entrada, linea_id)
    if detalle.datos_originales is not None:
        raise LineaNoBorrable(linea_id)
    anteriores = _retrato_linea(detalle)
    bd.delete(detalle)
    recalcular_totales(bd, entrada)
    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=auditoria.ENTRADA_CORREGIDA,
        entidad=auditoria.ENTIDAD_ENTRADA,
        entidad_id=entrada.id,
        anteriores={"linea_id": linea_id, **anteriores},
        posteriores={"linea_id": linea_id, "borrada": True},
    )
    bd.commit()
    bd.expire_all()
    return obtener(bd, entrada_id)

