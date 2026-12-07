"""Registro de todos los modelos para SQLAlchemy y Alembic."""

from app.models.archivo_factura import ArchivoFactura
from app.models.auditoria import Auditoria
from app.models.categoria import Categoria
from app.models.cuenta_acceso import CuentaAcceso
from app.models.entrada import Entrada
from app.models.entrada_detalle import EntradaDetalle
from app.models.factura import Factura
from app.models.historial_costo import HistorialCosto
from app.models.intento_inicio_sesion import IntentoInicioSesion
from app.models.movimiento_inventario import MovimientoInventario
from app.models.producto import Producto
from app.models.producto_proveedor import ProductoProveedor
from app.models.proveedor import Proveedor
from app.models.sesion import Sesion
from app.models.unidad_medida import UnidadMedida

__all__ = [
    "ArchivoFactura",
    "Auditoria",
    "Categoria",
    "CuentaAcceso",
    "Entrada",
    "EntradaDetalle",
    "Factura",
    "HistorialCosto",
    "IntentoInicioSesion",
    "MovimientoInventario",
    "Producto",
    "ProductoProveedor",
    "Proveedor",
    "Sesion",
    "UnidadMedida",
]
