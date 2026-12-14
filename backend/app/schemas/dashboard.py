"""Contratos del dashboard (RF-03 a RF-07).

Todo lo que hay aquí se calcula al consultar, a partir de los mismos datos que muestran
los módulos: no existe una tabla de indicadores que pudiera quedarse desfasada (PRD §9).

Las cifras de los gráficos se envían como enteros —son conteos de productos— y las
cantidades de existencias como texto decimal con escala fija, igual que en el resto de la
API (RN-18)."""

from pydantic import BaseModel

from app.models.enums import EstadoExistencias
from app.schemas.alertas import AlertaSalida
from app.schemas.comunes import ImporteSalida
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


class InversionProveedorSalida(BaseModel):
    """Cuánto se le compró a un proveedor: la suma de sus facturas confirmadas (RF-04).

    El importe viaja como texto decimal con dos decimales, igual que los totales del
    módulo de Facturas: nunca como número de coma flotante (RN-18)."""

    proveedor_id: int
    nombre_comercial: str
    total: ImporteSalida


class DashboardSalida(BaseModel):
    """Una sola respuesta para toda la pantalla: así los indicadores, los gráficos y las
    listas corresponden al mismo instante de la base de datos (RF-03 a RF-07).

    `por_reabastecer` y `agotados` son las alertas vigentes separadas por nivel (RF-06,
    RF-07): las primeras alimentan el gráfico comparativo de existencias frente al punto
    de reorden —donde la barra dice cuánto falta— y las segundas se enumeran, porque su
    barra siempre mediría cero. Las dos vienen ordenadas por urgencia y recortadas a las
    primeras filas; `total_alertas` dice cuántas hay en total.

    `inversion_por_proveedor` son los proveedores a los que más se les ha comprado, con la
    suma de sus facturas confirmadas (RF-04)."""

    indicadores: IndicadoresSalida
    distribucion: list[PorcionEstadoSalida]
    por_reabastecer: list[AlertaSalida]
    agotados: list[AlertaSalida]
    # Contador y desglose de la campana, para que el dashboard no tenga que pedirlos aparte.
    total_alertas: int
    criticas: int
    advertencias: int
    inversion_por_proveedor: list[InversionProveedorSalida]
    facturas_recientes: list[FacturaResumen]
    variaciones_recientes: list[CostoHistoricoSalida]
