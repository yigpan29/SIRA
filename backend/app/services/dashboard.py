"""Dashboard: indicadores, series de los gráficos y lo más reciente (RF-03 a RF-07).

Este servicio **no tiene reglas propias**. Compone lo que ya calculan otros (AGENTS §5):

| Qué | De dónde sale |
|---|---|
| Estado de cada producto y conteos por estado | `services/reorden` (RN-25) |
| Productos que piden atención y su prioridad | `services/alertas` (RF-06, RF-07, RF-08) |
| Facturas recientes | `services/facturas` (RF-04) |
| Variaciones de costo recientes | `services/costos` (RF-04, RF-43) |

Los conteos y el gráfico de distribución salen de la **misma** consulta por estado, así
que el gráfico nunca contradice a los indicadores: cada producto activo cae en un solo
estado y la suma de los tres es la cantidad de productos activos (RF-05).

El gráfico comparativo (RF-06) y el listado de reabastecimiento (RF-07) miran la misma
lista: los productos con alerta vigente, ordenados por urgencia. Son la misma información
—qué falta y cuánto— y tenerla dos veces solo daría ocasión de que un día no coincidan;
la interfaz la presenta una vez, con la barra y la cifra en el mismo renglón (decisión
técnica de la issue 08, documentada en `specs/architecture.md`).

Es de solo lectura: no escribe en la base de datos ni registra auditoría.
"""

from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy.orm import Session

from app.models.enums import EstadoExistencias
from app.models.historial_costo import HistorialCosto
from app.repositories import indicadores
from app.services import alertas, costos, facturas, reorden

# Estados de un producto activo: los tres que reparten el gráfico de distribución (RF-05).
ESTADOS_ACTIVOS = (
    EstadoExistencias.DISPONIBLE,
    EstadoExistencias.REABASTECER,
    EstadoExistencias.AGOTADO,
)

# Cuántas filas trae cada bloque del dashboard. Son listas para echar un vistazo: lo
# completo está en su módulo, a un clic desde cada bloque (RF-04, RF-07).
PRODUCTOS_EN_ATENCION = 8
FACTURAS_RECIENTES = 5
VARIACIONES_RECIENTES = 5


@dataclass(frozen=True)
class Indicadores:
    """Cifras generales del inventario (RF-03)."""

    productos_activos: int
    productos_disponibles: int
    productos_por_reabastecer: int
    productos_agotados: int
    productos_inactivos: int
    proveedores_activos: int
    facturas_registradas: int


@dataclass(frozen=True)
class PorcionEstado:
    """Una porción del gráfico de distribución (RF-05): un estado y cuántos productos
    activos están en él."""

    estado: EstadoExistencias
    cantidad: Decimal | int


@dataclass(frozen=True)
class Resumen:
    """Todo lo que muestra el dashboard, en una sola respuesta."""

    indicadores: Indicadores
    distribucion: list[PorcionEstado]
    atencion: list[alertas.Alerta]
    conteo_alertas: alertas.Conteo
    facturas_recientes: list[facturas.ResumenFactura]
    variaciones_recientes: list[HistorialCosto]


def _indicadores(bd: Session) -> tuple[Indicadores, list[PorcionEstado]]:
    """Conteos por estado y distribución, de una sola consulta (RF-03, RF-05)."""
    conteos = indicadores.conteos_de_productos(
        bd, {estado: reorden.condicion(estado) for estado in EstadoExistencias}
    )
    activos = sum(conteos[estado] for estado in ESTADOS_ACTIVOS)
    cifras = Indicadores(
        productos_activos=activos,
        productos_disponibles=conteos[EstadoExistencias.DISPONIBLE],
        productos_por_reabastecer=conteos[EstadoExistencias.REABASTECER],
        productos_agotados=conteos[EstadoExistencias.AGOTADO],
        productos_inactivos=conteos[EstadoExistencias.INACTIVO],
        proveedores_activos=indicadores.contar_proveedores_activos(bd),
        facturas_registradas=indicadores.contar_facturas_registradas(bd),
    )
    distribucion = [
        PorcionEstado(estado=estado, cantidad=conteos[estado]) for estado in ESTADOS_ACTIVOS
    ]
    return cifras, distribucion


def resumen(bd: Session) -> Resumen:
    """Lo que se ve al entrar: qué pide atención, cuánto hay y qué pasó últimamente.

    Las facturas recientes son las registradas, en el mismo orden y con los mismos estados
    visibles que el módulo de Facturas, porque es la misma consulta (RF-04). Las
    variaciones recientes son las mismas que lista el historial de costos de cada producto,
    sin acotar a uno."""
    cifras, distribucion = _indicadores(bd)
    resumenes, _ = facturas.listar(bd, pagina=1, por_pagina=FACTURAS_RECIENTES)
    recientes, _ = costos.variaciones(bd, pagina=1, por_pagina=VARIACIONES_RECIENTES)
    return Resumen(
        indicadores=cifras,
        distribucion=distribucion,
        atencion=alertas.vigentes(bd, limite=PRODUCTOS_EN_ATENCION),
        conteo_alertas=alertas.contar(bd),
        facturas_recientes=resumenes,
        variaciones_recientes=recientes,
    )
