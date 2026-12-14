"""Estado de existencias y punto de reorden: la única fuente de la regla (RN-21 a RN-25).

| Estado | Condición |
|---|---|
| INACTIVO | producto desactivado |
| AGOTADO | existencias = 0 |
| REABASTECER | 0 < existencias <= punto de reorden |
| DISPONIBLE | existencias > punto de reorden |

Lo consumen el servicio de productos (listado, detalle y filtros) y, desde la issue 08, el
dashboard, la campana de alertas y los reportes. El frontend no replica el umbral: recibe
el estado ya calculado (AGENTS §5).

`estado_de` resuelve el estado de un producto ya cargado y `condicion` expresa la misma
regla en SQL, para filtrar sin traer todas las filas. Las dos salen de la tabla de arriba
y se comparan entre sí en `tests/test_reorden.py`. El resto se construye sobre ellas, sin
repetir ningún umbral:

- `orden_de_atencion` ordena por estado, de lo más urgente a lo inactivo (RF-16);
- `condicion_con_alerta` selecciona los productos con alerta vigente (RF-08);
- `deficit_relativo` prioriza dentro de un mismo estado, por lo lejos que está del umbral
  (RF-06).

No hay tabla de alertas ni tarea programada: el estado se calcula en cada consulta, así
que una alerta aparece y se resuelve sola con el movimiento que cambia las existencias
(PRD §9, RN-24)."""

from decimal import Decimal

from sqlalchemy import ColumnElement, and_, case, literal, or_

from app.models.enums import EstadoExistencias
from app.models.producto import Producto

CERO = Decimal(0)
UNO = Decimal(1)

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


def condicion_con_alerta() -> ColumnElement[bool]:
    """Productos con alerta vigente: activos, agotados o por reabastecer (RF-08, RN-23).

    Es la unión de las dos condiciones de la tabla, no una comparación escrita aparte: la
    campana, el dashboard y el reporte de inventario preguntan por lo mismo (RN-25). Un
    producto desactivado nunca entra, porque las dos condiciones exigen `activo`
    (RN-24, CP-16)."""
    return or_(
        condicion(EstadoExistencias.AGOTADO), condicion(EstadoExistencias.REABASTECER)
    )


def deficit_relativo() -> ColumnElement[Decimal]:
    """Qué parte del punto de reorden le falta al producto, entre 0 y 1, como expresión SQL.

    Con existencias 0 vale 1 (le falta todo) y con el punto justo cubierto vale 0. Sirve
    para priorizar la atención dentro de un mismo estado (RF-06): primero lo que está más
    lejos de su umbral. Un punto de reorden de 0 no deja nada que comparar —un producto así
    solo puede estar agotado o disponible— y vale 1 cuando está agotado y 0 cuando no."""
    return case(
        (
            Producto.punto_reorden > CERO,
            (Producto.punto_reorden - Producto.existencias) / Producto.punto_reorden,
        ),
        (Producto.existencias <= CERO, literal(UNO)),
        else_=literal(CERO),
    )


def orden_de_atencion() -> ColumnElement[int]:
    """Posición del estado en `ORDEN_DE_ATENCION` como expresión SQL, para ordenar (RF-16).
    Se construye con `condicion`: no repite los umbrales."""
    return case(
        *((condicion(estado), posicion) for posicion, estado in enumerate(ORDEN_DE_ATENCION)),
        else_=len(ORDEN_DE_ATENCION),
    )
