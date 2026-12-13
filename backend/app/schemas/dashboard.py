"""Contratos del dashboard (RF-03 a RF-07).

Todo lo que hay aquí se calcula al consultar, a partir de los mismos datos que muestran
los módulos: no existe una tabla de indicadores que pudiera quedarse desfasada (PRD §9).

Las cifras de los gráficos se envían como enteros —son conteos de productos— y las
cantidades de existencias como texto decimal con escala fija, igual que en el resto de la
API (RN-18)."""

from pydantic import BaseModel

from app.models.enums import EstadoExistencias
from app.schemas.alertas import AlertaSalida
from app.schemas.costos import CostoHistoricoSalida
from app.schemas.facturas import FacturaResumen


class IndicadoresSalida(BaseModel):
    """Cifras generales del inventario (RF-03).

    `productos_activos` es la suma de disponibles, por reabastecer y agotados: cada
    producto activo está en uno solo de los tres estados (RF-05). Los inactivos se cuentan
    aparte y no entran en los gráficos ni en las alertas.

    `facturas_registradas` cuenta solo las confirmadas: un borrador todavía no registró
    nada (RF-03)."""

    productos_activos: int
    productos_disponibles: int
    productos_por_reabastecer: int
    productos_agotados: int
    productos_inactivos: int
    proveedores_activos: int
    facturas_registradas: int


class PorcionEstadoSalida(BaseModel):
    """Una porción del gráfico de distribución de productos por estado (RF-05)."""

    estado: EstadoExistencias
    cantidad: int


class DashboardSalida(BaseModel):
    """Una sola respuesta para toda la pantalla: así los indicadores, los gráficos y las
    listas corresponden al mismo instante de la base de datos (RF-03 a RF-07).

    `atencion` sirve al gráfico comparativo de existencias y punto de reorden (RF-06) y al
    listado de productos que requieren reabastecimiento (RF-07): son los mismos productos,
    ordenados por urgencia, y la interfaz los muestra una sola vez. Viene recortada a las
    primeras filas; `alertas.total` dice cuántas hay en total."""

    indicadores: IndicadoresSalida
    distribucion: list[PorcionEstadoSalida]
    atencion: list[AlertaSalida]
    # Contador y desglose de la campana, para que el dashboard no tenga que pedirlos aparte.
    total_alertas: int
    criticas: int
    advertencias: int
    facturas_recientes: list[FacturaResumen]
    variaciones_recientes: list[CostoHistoricoSalida]
