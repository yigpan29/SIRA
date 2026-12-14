"""Las filas y las columnas de cada reporte exportado (RF-48).

Está en `api/` y no en `services/` porque es **presentación**: parte de los mismos esquemas
de salida que el reporte en pantalla (`api/presentacion`), de modo que un PDF no puede decir
de un registro algo distinto de su módulo. Lo que no está aquí es cómo se ve el documento:
eso lo decide `services/exportaciones`, una sola vez para los tres reportes.

Los valores van **sin formatear** —`Decimal`, `date`, `datetime`— y es el tipo de cada
columna el que decide cómo se escriben: así el Excel recibe números y fechas de verdad, que
se pueden ordenar y sumar, en lugar de texto con aspecto de cifra."""

from collections.abc import Sequence
from decimal import Decimal

from fastapi import Request, Response
from sqlalchemy.orm import Session

from app.schemas.costos import CostoHistoricoSalida
from app.schemas.entradas import EntradaResumen
from app.schemas.facturas import FacturaResumen
from app.schemas.productos import ProductoResumen
from app.services import exportaciones as servicio
from app.services.exportaciones import Columna as C
from app.services.exportaciones import ValorCelda


def inventario(filas: Sequence[ProductoResumen]) -> list[tuple[ValorCelda, ...]]:
    return [(p.codigo_interno, p.nombre, p.categoria.nombre if p.categoria else "Sin categoría",
             p.existencias, p.unidad_base.abreviatura, p.costo_habitual, "USD", p.punto_reorden,
             servicio.ESTADOS[p.estado_existencias]) for p in filas]


def entradas(filas: Sequence[EntradaResumen]) -> list[tuple[ValorCelda, ...]]:
    return [(e.id, "Manual" if e.origen == "MANUAL" else "Por factura (IA)", e.fecha,
             e.proveedor.nombre_comercial if e.proveedor else "Sin proveedor",
             e.numero_factura or "Sin factura", e.total_lineas, e.total,
             e.estado.replace("_", " ").capitalize()) for e in filas]


def facturas(filas: Sequence[FacturaResumen]) -> list[tuple[ValorCelda, ...]]:
    return [(f.numero_original, f.proveedor.nombre_comercial if f.proveedor else "Sin proveedor", f.fecha,
             f.subtotal, f.descuento, f.impuesto, f.total, "USD", f.estado.capitalize()) for f in filas]


def variaciones(filas: Sequence[CostoHistoricoSalida]) -> list[tuple[ValorCelda, ...]]:
    return [(c.producto.nombre if c.producto else "Producto no disponible",
             c.proveedor.nombre_comercial if c.proveedor else "Sin proveedor", c.fecha,
             c.producto.unidad_base.abreviatura if c.producto else "N/D", c.moneda,
             c.variacion.costo_anterior, c.variacion.costo_nuevo, c.variacion.diferencia,
             c.variacion.porcentaje / Decimal(100) if c.variacion.porcentaje is not None else None,
             "Promocional" if c.tipo == "PROMOCIONAL" else "Normal", c.estado.value.capitalize(),
             c.factura.numero_original if c.factura else f"Entrada n.º {c.entrada_id}") for c in filas]


TITULOS = {"entradas": "Entradas de inventario", "inventario": "Inventario y puntos de reorden", "facturas": "Facturas registradas", "variaciones-costo": "Variaciones de costos"}
COLUMNAS = {
    "entradas": (C("Entrada", 13, "cantidad"), C("Origen", 23), C("Fecha", 24, "fecha_hora"), C("Proveedor", 32), C("Factura", 23), C("Líneas", 12, "cantidad"), C("Total", 17, "importe"), C("Estado", 25)),
    "inventario": (C("Código", 15), C("Producto", 36), C("Categoría", 23), C("Existencias", 17, "cantidad"), C("Unidad", 12), C("Costo habitual", 19, "costo"), C("Moneda", 12), C("Punto de reorden", 19, "cantidad"), C("Estado", 21)),
    "facturas": (C("Número", 21), C("Proveedor", 38), C("Fecha", 17, "fecha"), C("Subtotal", 17, "importe"), C("Descuento", 17, "importe"), C("Impuesto", 17, "importe"), C("Total", 17, "importe"), C("Moneda", 12), C("Estado", 18)),
    "variaciones-costo": (C("Producto", 34), C("Proveedor", 28), C("Fecha del registro", 24, "fecha_hora"), C("Unidad", 12), C("Moneda", 12), C("Costo anterior", 18, "costo"), C("Costo nuevo", 18, "costo"), C("Diferencia", 18, "costo"), C("Variación", 16, "porcentaje"), C("Tipo de costo", 18), C("Estado", 16), C("Origen", 23)),
}


def respuesta(bd: Session, request: Request, tipo: str, filas: list[tuple[ValorCelda, ...]], formato: str, zona: str) -> Response:
    reporte = servicio.crear_reporte(TITULOS[tipo], COLUMNAS[tipo], filas,
        servicio.filtros_aplicados(bd, tipo, request.query_params, zona), zona)
    if formato == "pdf":
        contenido = servicio.generar_pdf(reporte)
        mime = "application/pdf"
    else:
        contenido = servicio.generar_excel(reporte)
        mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    nombre = f"SIRA-{tipo}-{reporte.generado_en:%Y%m%d-%H%M%S}.{formato}"
    return Response(contenido, media_type=mime, headers={
        "Content-Disposition": f'attachment; filename="{nombre}"',
        "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    })
