"""Dashboard: indicadores, series de los gráficos y lo más reciente (RF-03 a RF-07).

Solo traduce HTTP ↔ servicio y es de solo lectura. Una sola ruta para toda la pantalla: si
cada tarjeta pidiera su propia consulta, el gráfico podría dibujar una foto y los
indicadores otra, y nadie entendería por qué no suman."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api import presentacion
from app.db.session import obtener_sesion
from app.schemas.dashboard import (
    DashboardSalida,
    IndicadoresSalida,
    InversionProveedorSalida,
    PorcionEstadoSalida,
)
from app.services import dashboard

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("", response_model=DashboardSalida)
def consultar(bd: Session = Depends(obtener_sesion)) -> DashboardSalida:
    """Lo que se ve al entrar (RF-03 a RF-07).

    Los conteos por estado y el gráfico de distribución salen de la misma consulta, así
    que coinciden siempre (RF-05). `por_reabastecer` y `agotados` son los productos con
    alerta vigente, separados por nivel y ordenados por urgencia: los primeros alimentan el
    gráfico comparativo de existencias frente al punto de reorden (RF-06), donde la barra
    dice cuánto falta, y los segundos se enumeran, porque su barra siempre mediría cero
    (RF-07).

    Nada de esto se guarda calculado: el estado de cada producto lo decide
    `services/reorden` en el momento de la consulta (RN-25), de modo que el dashboard
    siempre refleja los movimientos ya registrados."""
    resumen = dashboard.resumen(bd)
    cifras = resumen.indicadores
    return DashboardSalida(
        indicadores=IndicadoresSalida(
            productos_activos=cifras.productos_activos,
            productos_disponibles=cifras.productos_disponibles,
            productos_por_reabastecer=cifras.productos_por_reabastecer,
            productos_agotados=cifras.productos_agotados,
            productos_inactivos=cifras.productos_inactivos,
            proveedores_activos=cifras.proveedores_activos,
            facturas_registradas=cifras.facturas_registradas,
        ),
        distribucion=[
            PorcionEstadoSalida(estado=porcion.estado, cantidad=int(porcion.cantidad))
            for porcion in resumen.distribucion
        ],
        por_reabastecer=[
            presentacion.alerta_salida(alerta) for alerta in resumen.por_reabastecer
        ],
        agotados=[presentacion.alerta_salida(alerta) for alerta in resumen.agotados],
        total_alertas=resumen.conteo_alertas.total,
        criticas=resumen.conteo_alertas.criticas,
        advertencias=resumen.conteo_alertas.advertencias,
        inversion_por_proveedor=[
            InversionProveedorSalida(
                proveedor_id=fila.proveedor_id,
                nombre_comercial=fila.nombre_comercial,
                total=fila.total,
            )
            for fila in resumen.inversion_por_proveedor
        ],
        facturas_recientes=[
            presentacion.factura_resumen(factura) for factura in resumen.facturas_recientes
        ],
        variaciones_recientes=[
            presentacion.costo_historico(fila) for fila in resumen.variaciones_recientes
        ],
    )
