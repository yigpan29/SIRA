"""Traducción de lo que calculan los servicios a los contratos de la API.

Los contratos (`app.schemas`) no pueden importar servicios y los servicios no pueden
importar contratos: la regla de dependencias lo prohíbe en las dos direcciones
(`tests/test_arquitectura.py`, AGENTS §3). La capa de API es la que ve a ambas, así que es
aquí donde una `Variacion` se convierte en `VariacionSalida`.

Cada traducción se escribe **una sola vez**, aunque la usen varios routers: un producto se
presenta igual en su listado, en el dashboard y en el reporte de inventario, y una
variación de costo igual en la revisión de una entrada (RF-32), en el comparador de un
producto, en su historial (RF-40, RF-43) y en el reporte de variaciones (RF-47). Si cada
router la armara por su cuenta, un día dirían cosas distintas de la misma fila.
"""

from sqlalchemy.orm import Session

from app.models.entrada import Entrada
from app.models.historial_costo import HistorialCosto
from app.models.producto import Producto
from app.schemas.alertas import AlertaSalida, AlertasSalida
from app.schemas.costos import CostoHistoricoSalida
from app.schemas.entradas import EntradaResumen, ProductoCandidato, VariacionSalida
from app.schemas.facturas import FacturaBreve, FacturaResumen
from app.schemas.productos import ProductoResumen
from app.schemas.proveedores import ProveedorBreve
from app.services import alertas, costos, entradas, facturas, reorden
from app.services.costos import Variacion


def variacion_salida(variacion: Variacion) -> VariacionSalida:
    """Lo que calculó `services/costos`, tal cual. Aquí no se recalcula nada (RN-13)."""
    return VariacionSalida(
        costo_anterior=variacion.costo_anterior,
        costo_nuevo=variacion.costo_nuevo,
        diferencia=variacion.diferencia,
        porcentaje=variacion.porcentaje,
        sentido=variacion.sentido,
    )


def producto_resumen(producto: Producto) -> ProductoResumen:
    """Fila de producto. El estado lo calcula `services/reorden`, nunca el cliente (RN-25)."""
    return ProductoResumen(
        id=producto.id,
        codigo_interno=producto.codigo_interno,
        nombre=producto.nombre,
        categoria=producto.categoria,
        unidad_base=producto.unidad_base,
        existencias=producto.existencias,
        punto_reorden=producto.punto_reorden,
        costo_habitual=producto.costo_habitual,
        activo=producto.activo,
        estado_existencias=reorden.estado_de_producto(producto),
    )


def alerta_salida(alerta: alertas.Alerta) -> AlertaSalida:
    """Un producto con alerta vigente. Su identidad es la del producto: una alerta no es un
    registro guardado, es su estado de ahora mismo (RN-23)."""
    producto = alerta.producto
    return AlertaSalida(
        producto_id=producto.id,
        codigo_interno=producto.codigo_interno,
        nombre=producto.nombre,
        unidad_base=producto.unidad_base,
        existencias=producto.existencias,
        punto_reorden=producto.punto_reorden,
        faltante=alerta.faltante,
        estado=alerta.estado,
        nivel=alerta.nivel.value,
    )


def alertas_salida(conteo: alertas.Conteo, vigentes: list[alertas.Alerta]) -> AlertasSalida:
    """Contador y lista de la campana (RF-08). El contador sale de `conteo`, no de la
    longitud de la lista, que puede venir recortada."""
    return AlertasSalida(
        total=conteo.total,
        criticas=conteo.criticas,
        advertencias=conteo.advertencias,
        alertas=[alerta_salida(alerta) for alerta in vigentes],
    )


def factura_resumen(resumen: facturas.ResumenFactura) -> FacturaResumen:
    """Fila de factura, con lo que hay que contar de sus líneas (RF-37)."""
    factura = resumen.factura
    return FacturaResumen(
        id=factura.id,
        entrada_id=factura.entrada_id,
        numero_original=factura.numero_original,
        fecha=factura.fecha,
        proveedor=(
            ProveedorBreve.model_validate(factura.proveedor)
            if factura.proveedor is not None
            else None
        ),
        subtotal=factura.subtotal,
        descuento=factura.descuento,
        impuesto=factura.impuesto,
        total=factura.total,
        estado=factura.estado.value,
        total_lineas=resumen.total_lineas,
        lineas_incluidas=resumen.lineas_incluidas,
        tiene_archivo=resumen.tiene_archivo,
    )


def costo_historico(fila: HistorialCosto) -> CostoHistoricoSalida:
    """Fila del historial con su origen: producto, proveedor, entrada y factura si la hay.

    La variación sale de `costos.comparar`, no de una resta escrita aquí: el historial
    guarda los dos costos y la aritmética vive en un solo sitio (AGENTS §5)."""
    detalle = fila.entrada_detalle
    entrada = detalle.entrada if detalle is not None else None
    factura = entrada.factura if entrada is not None else None
    return CostoHistoricoSalida(
        id=fila.id,
        fecha=fila.fecha,
        tipo=fila.tipo,
        estado=fila.estado,
        moneda=fila.moneda,
        producto=(
            ProductoCandidato.model_validate(fila.producto)
            if fila.producto is not None
            else None
        ),
        proveedor=ProveedorBreve.model_validate(fila.proveedor) if fila.proveedor else None,
        factura=FacturaBreve.model_validate(factura) if factura is not None else None,
        entrada_id=entrada.id if entrada is not None else None,
        variacion=variacion_salida(
            costos.comparar(fila.costo_anterior, fila.costo_nuevo, tipo=fila.tipo)
        ),
    )


def entrada_resumen(bd: Session, entrada: Entrada) -> EntradaResumen:
    from app.repositories import entradas as repositorio

    factura = entrada.factura
    archivo = repositorio.archivo_de_entrada(bd, entrada.id)
    proveedor = entrada.proveedor or (factura.proveedor if factura is not None else None)
    return EntradaResumen(
        id=entrada.id,
        origen=entrada.origen.value,
        estado=entrada.estado.value,
        fecha=entrada.fecha,
        proveedor=ProveedorBreve.model_validate(proveedor) if proveedor is not None else None,
        numero_factura=factura.numero_original if factura is not None else None,
        fecha_factura=factura.fecha if factura is not None else None,
        total=factura.total if factura is not None else (
            totales.total if (totales := entradas.totales_manual(entrada)) is not None else None
        ),
        nombre_archivo=archivo.nombre_original if archivo is not None else None,
        total_lineas=len(entrada.detalles),
        extraccion_error=entrada.extraccion_error,
    )
