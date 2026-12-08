"""Estado de existencias y punto de reorden: la única fuente de la regla (RN-21 a RN-25).

| Estado | Condición |
|---|---|
| INACTIVO | producto desactivado |
| AGOTADO | existencias = 0 |
| REABASTECER | 0 < existencias <= punto de reorden |
| DISPONIBLE | existencias > punto de reorden |

Lo consumen el servicio de productos (listado, detalle y filtros) y, a partir de la
issue 08, el dashboard, la campana y los reportes. El frontend no replica el umbral:
recibe el estado ya calculado (AGENTS §5).

`estado_de` resuelve el estado de un producto ya cargado y `condicion` expresa la misma
regla en SQL, para filtrar sin traer todas las filas. Las dos salen de la tabla de arriba
y se comparan entre sí en `tests/test_reorden.py`. `orden_de_atencion` reutiliza
`condicion` para ordenar el listado por estado, de lo más urgente a lo inactivo."""

from decimal import Decimal

from sqlalchemy import ColumnElement, and_, case

from app.models.enums import EstadoExistencias
from app.models.producto import Producto

CERO = Decimal(0)

# Del estado que más atención pide al que menos: así ordena el listado la columna Estado.
ORDEN_DE_ATENCION = (
    EstadoExistencias.AGOTADO,
    EstadoExistencias.REABASTECER,
    EstadoExistencias.DISPONIBLE,
    EstadoExistencias.INACTIVO,
)


def estado_de(existencias: Decimal, punto_reorden: Decimal, activo: bool) -> EstadoExistencias:
    if not activo:
        return EstadoExistencias.INACTIVO
    if existencias <= CERO:
        return EstadoExistencias.AGOTADO
    if existencias <= punto_reorden:
        return EstadoExistencias.REABASTECER
    return EstadoExistencias.DISPONIBLE


def estado_de_producto(producto: Producto) -> EstadoExistencias:
    return estado_de(producto.existencias, producto.punto_reorden, producto.activo)


def requiere_atencion(estado: EstadoExistencias) -> bool:
    """Un producto activo agotado o por reabastecer tiene alerta vigente (RN-23, RN-24)."""
    return estado in (EstadoExistencias.AGOTADO, EstadoExistencias.REABASTECER)


def condicion(estado: EstadoExistencias) -> ColumnElement[bool]:
    """La misma regla como condición SQL sobre `producto`, para los filtros (RF-16)."""
    activo = Producto.activo.is_(True)
    if estado is EstadoExistencias.INACTIVO:
        return Producto.activo.is_(False)
    if estado is EstadoExistencias.AGOTADO:
        return and_(activo, Producto.existencias <= CERO)
    if estado is EstadoExistencias.REABASTECER:
        return and_(
            activo,
            Producto.existencias > CERO,
            Producto.existencias <= Producto.punto_reorden,
        )
    return and_(activo, Producto.existencias > Producto.punto_reorden)


def orden_de_atencion() -> ColumnElement[int]:
    """Posición del estado en `ORDEN_DE_ATENCION` como expresión SQL, para ordenar (RF-16).
    Se construye con `condicion`: no repite los umbrales."""
    return case(
        *((condicion(estado), posicion) for posicion, estado in enumerate(ORDEN_DE_ATENCION)),
        else_=len(ORDEN_DE_ATENCION),
    )
