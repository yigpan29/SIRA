"""Identificación de proveedores y productos ya registrados (RF-23).

Las coincidencias **se calculan al consultar**, no se guardan. Son una vista del
catálogo actual sobre los datos leídos: si se registra un producto nuevo, la siguiente
consulta de la misma entrada ya lo encuentra, sin reprocesar la factura (RNF-13).

Tres resultados posibles, y solo uno sugiere algo:

| Resultado | Qué significa | Qué hace la aplicación |
|---|---|---|
| `EXACTA` | Una sola coincidencia inequívoca | La propone como sugerencia |
| `AMBIGUA` | Varias candidatas, o una por parecido | Las muestra; decide la persona |
| `NUEVO` | Ninguna candidata | Ofrece registrarlo en la revisión (issue 06) |

Nada de esto escribe en la base de datos: ni crea proveedores, ni crea productos, ni
asigna `producto_id` a una línea. La asignación la confirma la persona usuaria (RN-01)."""

import re
from dataclasses import dataclass, field
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import func, literal, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.producto import Producto
from app.models.producto_proveedor import ProductoProveedor
from app.models.proveedor import Proveedor
from app.repositories.busqueda import ESCAPE, patron_contiene
from app.schemas.extraccion import ExtraccionFactura, LineaExtraida

# Más candidatas que estas no ayudan a decidir: se muestran las primeras.
MAXIMO_CANDIDATAS = 5


class TipoCoincidencia(StrEnum):
    EXACTA = "EXACTA"
    AMBIGUA = "AMBIGUA"
    NUEVO = "NUEVO"


@dataclass(frozen=True)
class CoincidenciaProveedor:
    tipo: TipoCoincidencia
    # Solo con `EXACTA`: la candidata única.
    proveedor: Proveedor | None = None
    candidatos: list[Proveedor] = field(default_factory=list)
    # Por qué coincidió, para explicarlo en la interfaz ("por RUC", "por nombre").
    motivo: str | None = None


@dataclass(frozen=True)
class CoincidenciaProducto:
    tipo: TipoCoincidencia
    producto: Producto | None = None
    candidatos: list[Producto] = field(default_factory=list)
    motivo: str | None = None
    # Factor de conversión registrado para ese proveedor y código, si lo hay (RN-05).
    # Es una referencia: la persona lo confirma antes de registrar nada.
    factor_conversion_conocido: Decimal | None = None


def normalizar_identificador_fiscal(valor: str | None) -> str | None:
    """RUC comparable: solo letras y dígitos en mayúsculas. «8-NT-2-2024» y «8NT22024»
    son el mismo identificador."""
    if not valor:
        return None
    limpio = re.sub(r"[^0-9A-Za-z]", "", valor).upper()
    return limpio or None


def normalizar_nombre(valor: str | None) -> str | None:
    """Nombre comparable: minúsculas, espacios colapsados y sin puntuación de forma
    societaria («Materiales del Istmo, S.A.» → «materiales del istmo sa»)."""
    if not valor:
        return None
    limpio = re.sub(r"[^0-9a-záéíóúñü ]", "", valor.lower())
    return re.sub(r"\s+", " ", limpio).strip() or None


# --- Proveedor -----------------------------------------------------------------------


def _proveedores_por_ruc(bd: Session, ruc: str) -> list[Proveedor]:
    """Compara el RUC ya normalizado, con la misma regla en PostgreSQL que en Python:
    solo letras y dígitos en mayúsculas."""
    normalizado = func.regexp_replace(func.upper(Proveedor.ruc), "[^0-9A-Z]", "", "g")
    return list(
        bd.scalars(
            select(Proveedor)
            .where(Proveedor.ruc.is_not(None), normalizado == ruc)
            .order_by(Proveedor.activo.desc(), Proveedor.nombre_comercial)
            .limit(MAXIMO_CANDIDATAS + 1)
        )
    )


def _proveedores_por_nombre(bd: Session, nombre: str) -> list[Proveedor]:
    return list(
        bd.scalars(
            select(Proveedor)
            .where(func.lower(Proveedor.nombre_comercial) == nombre.lower())
            .limit(MAXIMO_CANDIDATAS + 1)
        )
    )


# Palabras que no distinguen a un proveedor de otro: conectores y formas societarias.
PALABRAS_VACIAS = frozenset(
    {"de", "del", "la", "el", "los", "las", "y", "sa", "srl", "cia", "inc", "ltda"}
)


def palabras_significativas(nombre: str) -> list[str]:
    """Palabras con las que se reconoce un nombre comercial: «Materiales del Istmo,
    S.A.» → `["materiales", "istmo"]`."""
    normalizado = normalizar_nombre(nombre) or ""
    return [p for p in normalizado.split() if len(p) >= 3 and p not in PALABRAS_VACIAS]


def _patron_parecido(nombre: str) -> str | None:
    """Patrón `ILIKE` con las dos primeras palabras significativas en orden.

    «Materiales del Istmo, S.A.» produce `%materiales%istmo%`, que encuentra
    «Materiales del Istmo Norte» y «Materiales del Istmo Sur». Con una sola palabra
    significativa se exige que tenga al menos cuatro letras, para no proponer medio
    catálogo a partir de un nombre genérico."""
    palabras = palabras_significativas(nombre)[:2]
    if not palabras or (len(palabras) == 1 and len(palabras[0]) < 4):
        return None
    return "%" + "%".join(palabras) + "%"


def _proveedores_parecidos(bd: Session, nombre: str) -> list[Proveedor]:
    """Candidatos por parecido. Una factura rara vez escribe el nombre exactamente como
    está en el catálogo, así que se busca de tres formas: el registrado contiene al
    leído, el leído contiene al registrado, y ambos comparten sus palabras
    características. Ninguna produce una sugerencia por sí sola: solo candidatos que
    decide la persona (RF-23)."""
    contiene = patron_contiene(nombre)
    condiciones = [
        Proveedor.nombre_comercial.ilike(contiene, escape=ESCAPE),
        literal(nombre).ilike(func.concat("%", Proveedor.nombre_comercial, "%"), escape=ESCAPE),
    ]
    parecido = _patron_parecido(nombre)
    if parecido is not None:
        condiciones.append(Proveedor.nombre_comercial.ilike(parecido))
    return list(
        bd.scalars(
            select(Proveedor)
            .where(or_(*condiciones))
            .order_by(Proveedor.activo.desc(), Proveedor.nombre_comercial)
            .limit(MAXIMO_CANDIDATAS)
        )
    )


def identificar_proveedor(bd: Session, extraccion: ExtraccionFactura) -> CoincidenciaProveedor:
    """Busca el emisor en el catálogo: primero por identificador fiscal, luego por
    nombre exacto y por último por parecido (RF-23)."""
    ruc = normalizar_identificador_fiscal(extraccion.proveedor.ruc)
    if ruc:
        por_ruc = _proveedores_por_ruc(bd, ruc)
        if len(por_ruc) == 1:
            return CoincidenciaProveedor(TipoCoincidencia.EXACTA, por_ruc[0], motivo="RUC")
        if por_ruc:
            return CoincidenciaProveedor(
                TipoCoincidencia.AMBIGUA, candidatos=por_ruc[:MAXIMO_CANDIDATAS], motivo="RUC"
            )

    nombre = extraccion.proveedor.nombre
    if not nombre:
        return CoincidenciaProveedor(TipoCoincidencia.NUEVO)

    exactos = _proveedores_por_nombre(bd, nombre)
    if len(exactos) == 1:
        return CoincidenciaProveedor(TipoCoincidencia.EXACTA, exactos[0], motivo="nombre")
    if exactos:
        return CoincidenciaProveedor(
            TipoCoincidencia.AMBIGUA, candidatos=exactos[:MAXIMO_CANDIDATAS], motivo="nombre"
        )

    parecidos = _proveedores_parecidos(bd, nombre)
    if parecidos:
        return CoincidenciaProveedor(
            TipoCoincidencia.AMBIGUA, candidatos=parecidos, motivo="nombre parecido"
        )
    return CoincidenciaProveedor(TipoCoincidencia.NUEVO)


# --- Productos -----------------------------------------------------------------------


def _con_relaciones(consulta):  # type: ignore[no-untyped-def]
    return consulta.options(
        selectinload(Producto.categoria), selectinload(Producto.unidad_base)
    )


def _por_codigo_de_proveedor(
    bd: Session, proveedor_id: int, codigo: str
) -> tuple[Producto, ProductoProveedor] | None:
    fila = bd.execute(
        _con_relaciones(select(Producto, ProductoProveedor))
        .join(ProductoProveedor, ProductoProveedor.producto_id == Producto.id)
        .where(
            ProductoProveedor.proveedor_id == proveedor_id,
            func.upper(ProductoProveedor.codigo_proveedor) == codigo.upper(),
        )
    ).first()
    return (fila[0], fila[1]) if fila else None


def _por_codigo_interno(bd: Session, codigo: str) -> Producto | None:
    return bd.scalar(
        _con_relaciones(select(Producto)).where(
            func.upper(Producto.codigo_interno) == codigo.upper()
        )
    )


def _por_codigo_en_cualquier_proveedor(bd: Session, codigo: str) -> list[Producto]:
    return list(
        bd.scalars(
            _con_relaciones(select(Producto))
            .join(ProductoProveedor, ProductoProveedor.producto_id == Producto.id)
            .where(func.upper(ProductoProveedor.codigo_proveedor) == codigo.upper())
            .distinct()
            .limit(MAXIMO_CANDIDATAS + 1)
        )
    )


def _por_nombre(bd: Session, descripcion: str) -> list[Producto]:
    exactos = list(
        bd.scalars(
            _con_relaciones(select(Producto))
            .where(func.lower(Producto.nombre) == descripcion.lower())
            .limit(MAXIMO_CANDIDATAS + 1)
        )
    )
    if exactos:
        return exactos
    patron = patron_contiene(descripcion)
    return list(
        bd.scalars(
            _con_relaciones(select(Producto))
            .where(
                or_(
                    Producto.nombre.ilike(patron, escape=ESCAPE),
                    Producto.codigo_interno.ilike(patron, escape=ESCAPE),
                )
            )
            .order_by(Producto.activo.desc(), Producto.nombre)
            .limit(MAXIMO_CANDIDATAS)
        )
    )


def identificar_producto(
    bd: Session, linea: LineaExtraida, proveedor_id: int | None
) -> CoincidenciaProducto:
    """Busca el producto de una línea. El código del proveedor identificado es la señal
    más fiable; la descripción, la más débil, y nunca produce una sugerencia por sí
    sola si hay varias candidatas."""
    codigo = linea.codigo
    if codigo and proveedor_id is not None:
        vinculo = _por_codigo_de_proveedor(bd, proveedor_id, codigo)
        if vinculo is not None:
            producto, relacion = vinculo
            return CoincidenciaProducto(
                TipoCoincidencia.EXACTA,
                producto,
                motivo="código del proveedor",
                factor_conversion_conocido=relacion.factor_conversion,
            )

    if codigo:
        interno = _por_codigo_interno(bd, codigo)
        if interno is not None:
            return CoincidenciaProducto(
                TipoCoincidencia.EXACTA, interno, motivo="código interno"
            )
        otros = _por_codigo_en_cualquier_proveedor(bd, codigo)
        if len(otros) == 1:
            # El mismo código en otro proveedor: es una pista, no una certeza.
            return CoincidenciaProducto(
                TipoCoincidencia.AMBIGUA, candidatos=otros, motivo="código de otro proveedor"
            )
        if otros:
            return CoincidenciaProducto(
                TipoCoincidencia.AMBIGUA,
                candidatos=otros[:MAXIMO_CANDIDATAS],
                motivo="código de otro proveedor",
            )

    if linea.descripcion:
        por_nombre = _por_nombre(bd, linea.descripcion)
        if len(por_nombre) == 1 and por_nombre[0].nombre.lower() == linea.descripcion.lower():
            return CoincidenciaProducto(TipoCoincidencia.EXACTA, por_nombre[0], motivo="nombre")
        if por_nombre:
            return CoincidenciaProducto(
                TipoCoincidencia.AMBIGUA,
                candidatos=por_nombre[:MAXIMO_CANDIDATAS],
                motivo="descripción parecida",
            )

    return CoincidenciaProducto(TipoCoincidencia.NUEVO)
