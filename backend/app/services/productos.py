"""Productos: alta, edición, consulta, desactivación, códigos de proveedor y punto de
reorden (RF-09 a RF-16).

Reglas que se aplican aquí:

- El código interno lo asigna el sistema (`siguiente_codigo_interno`) y nunca es el del
  proveedor: tres letras de la categoría y un consecutivo, como `CEM-005`.
- El código interno es único. Se normaliza a mayúsculas sin espacios en los extremos,
  para que `p-001` y `P-001` sean el mismo código; PostgreSQL mantiene la unicidad.
- Una combinación proveedor + código externo no apunta a dos productos (RF-11).
- Categoría, unidad y proveedores deben existir y estar activos al asociarlos (RN-08).
- La unidad base no se cambia cuando el producto ya tiene movimientos: las cantidades
  registradas están expresadas en ella (RN-05).
- Un producto se desactiva, nunca se borra; su historial se conserva (RN-08).
- Las existencias **no** se editan como un campo: se mueven con el servicio de
  inventario, que es el único que las toca (RN-02, AGENTS §5).
- El estado de existencias no se guarda: lo calcula `services/reorden` (RN-25)."""

import re
import unicodedata
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Any

from sqlalchemy import ColumnElement, Numeric, cast, func, select
from sqlalchemy.orm import Session

from app.models.enums import EstadoExistencias
from app.models.movimiento_inventario import MovimientoInventario
from app.models.producto import Producto
from app.models.producto_proveedor import ProductoProveedor
from app.repositories import catalogos, productos, proveedores
from app.repositories.productos import FiltrosProducto
from app.services import auditoria, inventario, reorden
from app.services.integridad import traducir_unicidad

CAMPOS_EDITABLES = frozenset(
    {
        "codigo_interno",
        "nombre",
        "descripcion",
        "categoria_id",
        "unidad_base_id",
        "punto_reorden",
        "activo",
        "codigos_proveedor",
    }
)
CAMPOS_AUDITADOS = (
    "codigo_interno",
    "nombre",
    "descripcion",
    "categoria_id",
    "unidad_base_id",
    "punto_reorden",
    "activo",
)


# Restricciones de PostgreSQL que garantizan RF-09 y RF-11 (ver data-model.md).
UQ_CODIGO_INTERNO = "uq_producto_codigo_interno"
UQ_CODIGO_PROVEEDOR = "uq_producto_proveedor_proveedor_id_codigo_proveedor"


class NoEncontrado(Exception):
    """El producto no existe (404)."""


class CodigoInternoDuplicado(Exception):
    """Otro producto ya usa ese código interno (409)."""

    def __init__(self, codigo: str) -> None:
        super().__init__(codigo)
        self.codigo = codigo


class CodigoInternoDeProveedor(Exception):
    """El código interno escrito es el mismo que usa un proveedor del producto (422)."""

    def __init__(self, codigo: str) -> None:
        super().__init__(codigo)
        self.codigo = codigo


class CodigoProveedorEnUso(Exception):
    """Esa combinación proveedor + código ya identifica a otro producto (409, RF-11).
    `codigo` y `producto` son nulos cuando lo detectó PostgreSQL en una carrera."""

    def __init__(self, codigo: str | None, producto: str | None) -> None:
        super().__init__(codigo)
        self.codigo = codigo
        self.producto = producto


class CodigoProveedorRepetido(Exception):
    """La misma combinación proveedor + código viene dos veces en la solicitud (422)."""

    def __init__(self, codigo: str) -> None:
        super().__init__(codigo)
        self.codigo = codigo


class CategoriaNoValida(Exception):
    """La categoría no existe o está desactivada (422)."""


class UnidadNoValida(Exception):
    """La unidad de medida no existe o está desactivada (422)."""


class ProveedorNoValido(Exception):
    """Un proveedor de los códigos no existe o está desactivado (422)."""


class UnidadNoModificable(Exception):
    """El producto ya tiene movimientos en su unidad base, que no puede cambiar (409)."""


@dataclass(frozen=True)
class CodigoDeProveedor:
    """Código con el que un proveedor identifica el producto (RF-11)."""

    proveedor_id: int
    codigo: str
    factor_conversion: Decimal | None = None


def normalizar_codigo_interno(codigo: str) -> str:
    return codigo.strip().upper()


def normalizar_codigo_proveedor(codigo: str) -> str:
    return codigo.strip().upper()


# Prefijo del código interno de un producto sin categoría.
PREFIJO_SIN_CATEGORIA = "GEN"


def prefijo_de_categoria(nombre: str | None) -> str:
    """Las tres primeras letras de la categoría, sin acentos: «Fontanería» → `FON`."""
    letras = [c for c in unicodedata.normalize("NFKD", nombre or "") if c.isascii() and c.isalpha()]
    return "".join(letras[:3]).upper() or PREFIJO_SIN_CATEGORIA


def siguiente_codigo_interno(
    bd: Session, categoria_id: int | None, excluidos: Sequence[str] = ()
) -> str:
    """El siguiente código libre del prefijo de la categoría, saltando `excluidos` (los
    códigos de proveedor del producto).

    El código es permanente: cambiar después la categoría no lo cambia. Un bloqueo de
    transacción por prefijo evita que dos altas simultáneas tomen el mismo número."""
    prefijo = _prefijo_de(bd, categoria_id)
    bd.execute(select(func.pg_advisory_xact_lock(func.hashtext(f"codigo_interno:{prefijo}"))))
    return _codigo_libre(bd, prefijo, excluidos)


def prever_codigo_interno(
    bd: Session,
    categoria_id: int | None,
    excluidos: Sequence[str] = (),
    reservados: Sequence[str] = (),
) -> str:
    """El código que `siguiente_codigo_interno` daría ahora, sin reservarlo ni bloquear.

    `reservados` son los de las altas que irán antes en la misma transacción."""
    return _codigo_libre(bd, _prefijo_de(bd, categoria_id), excluidos, reservados)


def _prefijo_de(bd: Session, categoria_id: int | None) -> str:
    categoria = catalogos.categoria_por_id(bd, categoria_id) if categoria_id is not None else None
    return prefijo_de_categoria(categoria.nombre if categoria else None)


def _codigo_libre(
    bd: Session, prefijo: str, excluidos: Sequence[str], reservados: Sequence[str] = ()
) -> str:
    patron = f"^{prefijo}-[0-9]+$"
    ultimo = bd.scalar(
        select(func.max(cast(func.split_part(Producto.codigo_interno, "-", 2), Numeric))).where(
            Producto.codigo_interno.regexp_match(patron)
        )
    )
    previos = [int(c.split("-")[1]) for c in reservados if re.match(patron, c)]
    numero = max([int(ultimo or 0), *previos]) + 1
    while (codigo := f"{prefijo}-{numero:03d}") in excluidos:
        numero += 1
    return codigo


def _retrato(producto: Producto) -> dict[str, Any]:
    return {campo: getattr(producto, campo) for campo in CAMPOS_AUDITADOS}


def _codigos_auditables(producto: Producto) -> list[dict[str, Any]]:
    return [
        {
            "proveedor_id": codigo.proveedor_id,
            "codigo": codigo.codigo_proveedor,
            "factor_conversion": codigo.factor_conversion,
        }
        for codigo in sorted(producto.codigos_proveedor, key=lambda c: (c.proveedor_id, c.codigo_proveedor))
    ]


# ---------- consultas ----------


class OrdenProductos(StrEnum):
    """Columnas por las que se puede ordenar el listado; con «-» delante, descendente."""

    CODIGO = "codigo"
    CODIGO_DESC = "-codigo"
    NOMBRE = "nombre"
    NOMBRE_DESC = "-nombre"
    ESTADO = "estado"
    ESTADO_DESC = "-estado"
    EXISTENCIAS = "existencias"
    EXISTENCIAS_DESC = "-existencias"
    PUNTO_REORDEN = "punto_reorden"
    PUNTO_REORDEN_DESC = "-punto_reorden"


def _expresion_de_orden(campo: str) -> ColumnElement[Any]:
    if campo == "codigo":
        return Producto.codigo_interno
    if campo == "nombre":
        return Producto.nombre
    if campo == "estado":
        # La misma regla del estado (RN-25): de agotado a inactivo, sin repetir umbrales.
        return reorden.orden_de_atencion()
    if campo == "existencias":
        return Producto.existencias
    return Producto.punto_reorden


def _criterios_de_orden(orden: OrdenProductos | None) -> list[ColumnElement[Any]]:
    """Sin orden elegido: activos primero y por nombre. Con orden: esa columna y, en caso de
    empate, el nombre y el id, para que la paginación sea estable."""
    if orden is None:
        return [Producto.activo.desc(), Producto.nombre, Producto.id]
    campo = orden.value.removeprefix("-")
    expresion = _expresion_de_orden(campo)
    principal = expresion.desc() if orden.value.startswith("-") else expresion.asc()
    return [principal, Producto.nombre, Producto.id]


def listar(
    bd: Session,
    *,
    busqueda: str | None = None,
    categoria_id: int | None = None,
    proveedor_id: int | None = None,
    activo: bool | None = None,
    estado_existencias: EstadoExistencias | None = None,
    orden: OrdenProductos | None = None,
    pagina: int,
    por_pagina: int | None,
) -> tuple[list[Producto], int]:
    """Listado con los filtros de RF-16 combinados. El filtro y el orden por estado de
    existencias usan las expresiones de `services/reorden`, no una copia de la regla."""
    filtros = FiltrosProducto(
        busqueda=busqueda.strip() if busqueda else None,
        categoria_id=categoria_id,
        proveedor_id=proveedor_id,
        activo=activo,
        condicion_estado=reorden.condicion(estado_existencias) if estado_existencias else None,
    )
    return productos.listar(
        bd, filtros, orden=_criterios_de_orden(orden), pagina=pagina, por_pagina=por_pagina
    )


def obtener(bd: Session, producto_id: int) -> Producto:
    producto = productos.por_id(bd, producto_id)
    if producto is None:
        raise NoEncontrado(producto_id)
    return producto


def movimientos(
    bd: Session, producto_id: int, *, pagina: int, por_pagina: int
) -> tuple[list[MovimientoInventario], int]:
    """Movimientos del producto (RF-15). Comprueba que el producto exista para
    distinguir "sin movimientos" de "producto inexistente"."""
    obtener(bd, producto_id)
    return productos.movimientos(bd, producto_id, pagina=pagina, por_pagina=por_pagina)


# ---------- validaciones ----------


def _validar_categoria(bd: Session, categoria_id: int | None) -> None:
    if categoria_id is None:
        return
    categoria = catalogos.categoria_por_id(bd, categoria_id)
    if categoria is None or not categoria.activo:
        raise CategoriaNoValida(categoria_id)


def _validar_unidad(bd: Session, unidad_id: int) -> None:
    unidad = catalogos.unidad_por_id(bd, unidad_id)
    if unidad is None or not unidad.activo:
        raise UnidadNoValida(unidad_id)


def _normalizar_codigos(codigos: Sequence[CodigoDeProveedor]) -> list[CodigoDeProveedor]:
    normalizados: list[CodigoDeProveedor] = []
    vistos: set[tuple[int, str]] = set()
    for codigo in codigos:
        texto = normalizar_codigo_proveedor(codigo.codigo)
        clave = (codigo.proveedor_id, texto)
        if clave in vistos:
            raise CodigoProveedorRepetido(texto)
        vistos.add(clave)
        normalizados.append(
            CodigoDeProveedor(
                proveedor_id=codigo.proveedor_id,
                codigo=texto,
                factor_conversion=codigo.factor_conversion,
            )
        )
    return normalizados


def _validar_codigos(
    bd: Session,
    codigos: Sequence[CodigoDeProveedor],
    *,
    producto_id: int | None,
    existentes: frozenset[tuple[int, str]] = frozenset(),
) -> None:
    """Los proveedores de códigos **nuevos** deben existir y estar activos (RN-08). Un
    código que el producto ya tenía se conserva aunque su proveedor se haya desactivado
    después: la asociación es historia, no un uso nuevo."""
    nuevos = [c for c in codigos if (c.proveedor_id, c.codigo) not in existentes]
    activos = proveedores.existen_activos(bd, [c.proveedor_id for c in nuevos])
    for codigo in nuevos:
        if codigo.proveedor_id not in activos:
            raise ProveedorNoValido(codigo.proveedor_id)
        en_uso = productos.producto_con_codigo_de_proveedor(
            bd, codigo.proveedor_id, codigo.codigo, excepto_producto_id=producto_id
        )
        if en_uso is not None:
            raise CodigoProveedorEnUso(codigo.codigo, en_uso.nombre)


def _claves_codigos(producto: Producto) -> frozenset[tuple[int, str]]:
    return frozenset((c.proveedor_id, c.codigo_proveedor) for c in producto.codigos_proveedor)


def _reemplazar_codigos(
    bd: Session, producto: Producto, codigos: Sequence[CodigoDeProveedor]
) -> None:
    """Deja en el producto exactamente `codigos`. Los que ya existían se conservan (solo
    cambia su factor) y los retirados se borran **antes** de insertar los nuevos: así un
    código que pasa de un producto a otro, o que se vuelve a escribir igual, no choca con
    la unicidad proveedor + código de PostgreSQL."""
    deseados = {(c.proveedor_id, c.codigo): c for c in codigos}
    for actual in list(producto.codigos_proveedor):
        deseado = deseados.pop((actual.proveedor_id, actual.codigo_proveedor), None)
        if deseado is None:
            producto.codigos_proveedor.remove(actual)
        else:
            actual.factor_conversion = deseado.factor_conversion
    if producto.id is not None:
        bd.flush()
    for codigo in deseados.values():
        producto.codigos_proveedor.append(
            ProductoProveedor(
                proveedor_id=codigo.proveedor_id,
                codigo_proveedor=codigo.codigo,
                factor_conversion=codigo.factor_conversion,
            )
        )


def _tiene_movimientos(bd: Session, producto_id: int) -> bool:
    total = bd.scalar(
        select(func.count())
        .select_from(MovimientoInventario)
        .where(MovimientoInventario.producto_id == producto_id)
    )
    return bool(total)


# ---------- escritura ----------


def crear(
    bd: Session,
    actor_id: int,
    *,
    codigo_interno: str | None = None,
    nombre: str,
    unidad_base_id: int,
    descripcion: str | None = None,
    categoria_id: int | None = None,
    punto_reorden: Decimal = Decimal(0),
    existencias_iniciales: Decimal = Decimal(0),
    codigos: Sequence[CodigoDeProveedor] = (),
) -> Producto:
    """Alta de producto con sus códigos de proveedor y, si se indica, sus existencias
    iniciales. Todo ocurre en una sola transacción: si algo falla, no queda producto a
    medias (RF-12). Sin `codigo_interno`, el sistema asigna el siguiente de la categoría."""
    codigo = normalizar_codigo_interno(codigo_interno or "")
    with traducir_unicidad(bd, _traducciones(codigo)):
        return _crear(
            bd,
            actor_id,
            codigo=codigo,
            nombre=nombre,
            unidad_base_id=unidad_base_id,
            descripcion=descripcion,
            categoria_id=categoria_id,
            punto_reorden=punto_reorden,
            existencias_iniciales=existencias_iniciales,
            codigos=codigos,
        )


def traducciones_unicidad(codigo_interno: str = "") -> dict[str, Any]:
    """Restricciones de PostgreSQL de este módulo, traducidas a errores de negocio.

    Las usa `crear`, y también la confirmación de una entrada, que puede dar de alta
    productos nuevos dentro de su propia transacción (RF-29)."""
    return {
        UQ_CODIGO_INTERNO: lambda: CodigoInternoDuplicado(codigo_interno),
        UQ_CODIGO_PROVEEDOR: lambda: CodigoProveedorEnUso(None, None),
    }


_traducciones = traducciones_unicidad


def crear_sin_confirmar(
    bd: Session,
    actor_id: int,
    *,
    codigo_interno: str | None = None,
    nombre: str,
    unidad_base_id: int,
    descripcion: str | None = None,
    categoria_id: int | None = None,
    punto_reorden: Decimal = Decimal(0),
    existencias_iniciales: Decimal = Decimal(0),
    codigos: Sequence[CodigoDeProveedor] = (),
) -> Producto:
    """Las mismas validaciones y la misma auditoría que `crear`, **sin confirmar la
    transacción** y sin traducir las violaciones de unicidad.

    Es la puerta que usa la confirmación de una entrada para materializar los productos
    nuevos de la revisión (RF-29): así las reglas de alta se aplican una sola vez
    (AGENTS §5) y el producto nace dentro de la misma transacción que su movimiento de
    inventario, o no nace."""
    return _crear(
        bd,
        actor_id,
        codigo=normalizar_codigo_interno(codigo_interno or ""),
        nombre=nombre,
        unidad_base_id=unidad_base_id,
        descripcion=descripcion,
        categoria_id=categoria_id,
        punto_reorden=punto_reorden,
        existencias_iniciales=existencias_iniciales,
        codigos=codigos,
        confirmar=False,
    )


def _crear(
    bd: Session,
    actor_id: int,
    *,
    codigo: str,
    nombre: str,
    unidad_base_id: int,
    descripcion: str | None,
    categoria_id: int | None,
    punto_reorden: Decimal,
    existencias_iniciales: Decimal,
    codigos: Sequence[CodigoDeProveedor],
    confirmar: bool = True,
) -> Producto:
    if codigo and productos.por_codigo_interno(bd, codigo):
        raise CodigoInternoDuplicado(codigo)
    _validar_categoria(bd, categoria_id)
    _validar_unidad(bd, unidad_base_id)
    normalizados = _normalizar_codigos(codigos)
    _validar_codigos(bd, normalizados, producto_id=None)
    de_proveedor = [c.codigo for c in normalizados]
    if not codigo:
        codigo = siguiente_codigo_interno(bd, categoria_id, de_proveedor)
    elif codigo in de_proveedor:
        raise CodigoInternoDeProveedor(codigo)

    producto = Producto(
        codigo_interno=codigo,
        nombre=nombre,
        descripcion=descripcion,
        categoria_id=categoria_id,
        unidad_base_id=unidad_base_id,
        punto_reorden=punto_reorden,
        existencias=Decimal(0),
        activo=True,
    )
    _reemplazar_codigos(bd, producto, normalizados)
    bd.add(producto)
    bd.flush()

    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=auditoria.PRODUCTO_CREADO,
        entidad=auditoria.ENTIDAD_PRODUCTO,
        entidad_id=producto.id,
        posteriores={**_retrato(producto), "codigos_proveedor": _codigos_auditables(producto)},
    )
    # El movimiento inicial y su auditoría entran en esta misma transacción (RF-12).
    inventario.asentar_existencias_iniciales(bd, producto, existencias_iniciales, actor_id)
    if confirmar:
        bd.commit()
    return producto


def actualizar(
    bd: Session, producto_id: int, cambios: Mapping[str, Any], actor_id: int
) -> Producto:
    """Aplica solo los campos presentes en `cambios` (claves de `CAMPOS_EDITABLES`).

    `codigos_proveedor` reemplaza la lista completa. `activo=False` desactiva el
    producto. Las existencias no se admiten aquí (RN-02)."""
    codigo = normalizar_codigo_interno(cambios.get("codigo_interno") or "")
    with traducir_unicidad(bd, _traducciones(codigo)):
        return _actualizar(bd, producto_id, cambios, actor_id)


def _actualizar(
    bd: Session, producto_id: int, cambios: Mapping[str, Any], actor_id: int
) -> Producto:
    obtener(bd, producto_id)
    # Bloqueo de la fila, como en el servicio de inventario: sin él, una salida simultánea
    # podría confirmarse entre `_tiene_movimientos` y el cambio de unidad (RN-05), o sobre un
    # producto que esta misma edición desactiva.
    producto = inventario.bloquear_producto(bd, producto_id)
    anteriores = _retrato(producto)
    codigos_anteriores = _codigos_auditables(producto)

    if "codigo_interno" in cambios:
        codigo = normalizar_codigo_interno(cambios["codigo_interno"])
        if codigo != producto.codigo_interno and productos.por_codigo_interno(
            bd, codigo, excepto_id=producto_id
        ):
            raise CodigoInternoDuplicado(codigo)
        if codigo != producto.codigo_interno and codigo in {
            c.codigo_proveedor for c in producto.codigos_proveedor
        }:
            raise CodigoInternoDeProveedor(codigo)
        producto.codigo_interno = codigo
    if "categoria_id" in cambios and cambios["categoria_id"] != producto.categoria_id:
        # Solo se valida una categoría nueva: la actual se conserva aunque se desactivara.
        _validar_categoria(bd, cambios["categoria_id"])
        producto.categoria_id = cambios["categoria_id"]
    if "unidad_base_id" in cambios and cambios["unidad_base_id"] != producto.unidad_base_id:
        if _tiene_movimientos(bd, producto_id):
            raise UnidadNoModificable(producto_id)
        _validar_unidad(bd, cambios["unidad_base_id"])
        producto.unidad_base_id = cambios["unidad_base_id"]
    for campo in ("nombre", "descripcion", "punto_reorden", "activo"):
        if campo in cambios:
            setattr(producto, campo, cambios[campo])

    codigos_nuevos = codigos_anteriores
    if "codigos_proveedor" in cambios:
        normalizados = _normalizar_codigos(cambios["codigos_proveedor"])
        existentes = _claves_codigos(producto)
        if any(
            c.codigo == producto.codigo_interno and (c.proveedor_id, c.codigo) not in existentes
            for c in normalizados
        ):
            raise CodigoInternoDeProveedor(producto.codigo_interno)
        _validar_codigos(bd, normalizados, producto_id=producto_id, existentes=existentes)
        _reemplazar_codigos(bd, producto, normalizados)
        bd.flush()
        codigos_nuevos = _codigos_auditables(producto)

    posteriores = _retrato(producto)
    if posteriores == anteriores and codigos_nuevos == codigos_anteriores:
        return producto

    if posteriores["activo"] != anteriores["activo"]:
        accion = (
            auditoria.PRODUCTO_REACTIVADO if posteriores["activo"] else auditoria.PRODUCTO_DESACTIVADO
        )
    else:
        accion = auditoria.PRODUCTO_ACTUALIZADO
    bd.flush()
    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=accion,
        entidad=auditoria.ENTIDAD_PRODUCTO,
        entidad_id=producto.id,
        anteriores={**anteriores, "codigos_proveedor": codigos_anteriores},
        posteriores={**posteriores, "codigos_proveedor": codigos_nuevos},
    )
    bd.commit()
    return producto
