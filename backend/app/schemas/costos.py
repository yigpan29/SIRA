"""Contratos del control e historial de costos (RF-40 a RF-44).

El control de costos no es un módulo aparte: vive dentro de Productos y de Entradas de
inventario (issue 07). Aquí solo están los contratos que **no** caben en ninguno de los
dos, porque mezclan producto, proveedor y factura: las filas del historial de variaciones
de costo.

La variación de cada fila no se guarda, se calcula: la escribe `services/costos.comparar`
a partir del costo anterior y el nuevo de la fila, la misma función que usa la revisión
antes de confirmar (AGENTS §5). Así la pantalla nunca ve dos aritméticas distintas.
"""

from datetime import datetime

from pydantic import BaseModel

from app.models.enums import EstadoCosto, TipoCosto
from app.schemas.comunes import Pagina
from app.schemas.entradas import ProductoCandidato, VariacionSalida
from app.schemas.facturas import FacturaBreve
from app.schemas.proveedores import ProveedorBreve


class CostoHistoricoSalida(BaseModel):
    """Una compra confirmada que cambió el costo del producto (RF-43, RN-17).

    `factura` es nula cuando la compra se registró como entrada manual, sin documento; en
    ese caso `entrada_id` sigue permitiendo llegar al origen del costo. `proveedor` es nulo
    solo en entradas manuales sin proveedor indicado.

    No hay un campo "actualizó el costo habitual": lo dice `tipo`. Un costo `NORMAL` lo
    actualizó, un `PROMOCIONAL` no lo sustituyó nunca (RN-14), y guardar la misma cosa dos
    veces es pedir que un día se contradigan."""

    id: int
    fecha: datetime
    tipo: TipoCosto
    estado: EstadoCosto
    moneda: str
    # Qué producto cambió de costo. En el historial de un producto es el de la pantalla;
    # en el reporte de variaciones (RF-47) es lo que distingue una fila de otra.
    producto: ProductoCandidato | None
    proveedor: ProveedorBreve | None
    factura: FacturaBreve | None
    entrada_id: int | None
    variacion: VariacionSalida


class HistorialCostosSalida(Pagina[CostoHistoricoSalida]):
    """Página de las variaciones más las opciones de su filtro de proveedor.

    `proveedores` son los que aparecen en **todas** las variaciones del producto, no los de
    la página ni los del filtro aplicado: si dependieran del filtro, elegir un proveedor
    vaciaría la lista desde la que se eligió."""

    proveedores: list[ProveedorBreve]
