"""Alertas internas de existencias (RF-08, RN-21 a RN-26).

**No hay tabla de alertas ni tarea programada** (PRD §9). Una alerta es la lectura del
estado de un producto en el momento de la consulta, y por eso:

- se **genera** sola en cuanto las existencias bajan al punto de reorden o a cero;
- se **resuelve** sola en cuanto las superan o el producto se desactiva (RN-24);
- **no se duplica**: un producto tiene un estado y nada más que uno, así que como mucho
  produce una alerta (RN-23). Pasar de advertencia a crítica cambia el nivel de la misma
  alerta, no añade otra;
- **no incluye productos desactivados**, porque el estado de un producto inactivo es
  INACTIVO y ese no pide atención (CP-16).

La regla que decide todo eso vive en `services/reorden` y aquí no se vuelve a escribir
(RN-25, AGENTS §5). Este módulo solo elige **a quién se mira primero**: lo crítico antes
que lo que advierte, y dentro de cada nivel lo que está más lejos de su umbral.

Es un módulo de solo lectura: no escribe en la base de datos ni registra auditoría.
"""

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.enums import EstadoExistencias
from app.models.producto import Producto
from app.services import reorden


class NivelAlerta(StrEnum):
    """PRD §6.3: agotado es crítico; por debajo del punto de reorden, advertencia."""

    CRITICA = "CRITICA"
    ADVERTENCIA = "ADVERTENCIA"


NIVEL_POR_ESTADO: dict[EstadoExistencias, NivelAlerta] = {
    EstadoExistencias.AGOTADO: NivelAlerta.CRITICA,
    EstadoExistencias.REABASTECER: NivelAlerta.ADVERTENCIA,
}


@dataclass(frozen=True)
class Alerta:
    """Un producto que pide atención, con el estado que la causa.

    No tiene identificador propio ni fecha de creación: la alerta no es un registro, es la
    condición del producto. Su identidad es la del producto (RN-23)."""

    producto: Producto
    estado: EstadoExistencias
    nivel: NivelAlerta

    @property
    def faltante(self) -> Decimal:
        """Cuánto falta para llegar al punto de reorden, en la unidad base del producto.

        Es la cifra que la persona necesita para pedir: cero cuando el punto de reorden es
        cero y el producto solo está agotado."""
        return max(self.producto.punto_reorden - self.producto.existencias, Decimal(0))


@dataclass(frozen=True)
class Conteo:
    """Contador de la campana (RF-08) y su desglose por nivel."""

    total: int
    criticas: int
    advertencias: int


def _alerta_de(producto: Producto) -> Alerta:
    estado = reorden.estado_de_producto(producto)
    return Alerta(producto=producto, estado=estado, nivel=NIVEL_POR_ESTADO[estado])


def contar(bd: Session) -> Conteo:
    """Cuántas alertas hay vigentes ahora mismo, sin traer los productos."""
    conteos = {
        estado: int(valor or 0)
        for estado, valor in zip(
            NIVEL_POR_ESTADO,
            bd.execute(
                select(
                    *(
                        func.count().filter(reorden.condicion(estado))
                        for estado in NIVEL_POR_ESTADO
                    )
                ).select_from(Producto)
            ).one(),
            strict=True,
        )
    }
    criticas = conteos[EstadoExistencias.AGOTADO]
    advertencias = conteos[EstadoExistencias.REABASTECER]
    return Conteo(total=criticas + advertencias, criticas=criticas, advertencias=advertencias)


def vigentes(
    bd: Session,
    *,
    estado: EstadoExistencias | None = None,
    limite: int | None = None,
) -> list[Alerta]:
    """Alertas vigentes, de la más urgente a la menos (RF-08).

    El orden es el de la campana y el del dashboard, que miran lo mismo: primero los
    agotados (`orden_de_atencion`), después los que están proporcionalmente más lejos de
    su punto de reorden (`deficit_relativo`), y a igualdad, por nombre, para que la lista
    no baile entre consultas.

    `limite` recorta la lista para una vista que no muestra todo —el panel de la campana o
    el gráfico del dashboard—; el contador sigue saliendo de `contar`, de modo que recortar
    lo que se ve no cambia cuántas hay.

    `estado` acota a un nivel cuando la vista presenta cada uno de otra forma: el dashboard
    dibuja las barras de los que están por reabastecer —que es donde una barra dice algo— y
    enumera aparte los agotados, cuya barra siempre mediría cero (decisión de la dirección
    del proyecto, 2026-12-13). Es el mismo orden y la misma regla, solo que filtrada; sin
    `estado` la lista es la de la campana, con los dos niveles."""
    consulta = (
        select(Producto)
        .where(
            reorden.condicion(estado) if estado is not None else reorden.condicion_con_alerta()
        )
        .options(selectinload(Producto.unidad_base), selectinload(Producto.categoria))
        .order_by(
            reorden.orden_de_atencion(),
            reorden.deficit_relativo().desc(),
            Producto.nombre,
            Producto.id,
        )
    )
    if limite is not None:
        consulta = consulta.limit(limite)
    return [_alerta_de(producto) for producto in bd.scalars(consulta)]
