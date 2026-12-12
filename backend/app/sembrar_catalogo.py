"""Siembra el catálogo inicial de unidades, categorías, proveedores y productos.

    python -m app.sembrar_catalogo

Los datos están en `app/datos/catalogo_inicial.json` y salen de las facturas reales de
los proveedores de Materiales JK: así la lectura con IA reconoce el producto por el
código del proveedor (RF-23) en lugar de proponerlo todo como nuevo.

Es **idempotente**: lo que ya existe se deja como está, identificado por su abreviatura
(unidades), su nombre (categorías), su RUC o nombre comercial (proveedores) y su código
interno (productos). Volver a ejecutarlo no duplica nada ni toca existencias ni costos:
el inventario solo se mueve al confirmar una entrada (RN-02).
"""

import json
import sys
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import obtener_configuracion
from app.db.session import abrir_sesion
from app.models.categoria import Categoria
from app.models.cuenta_acceso import CuentaAcceso
from app.models.producto import Producto
from app.models.proveedor import Proveedor
from app.models.unidad_medida import UnidadMedida
from app.services import catalogos, productos, proveedores

ARCHIVO = Path(__file__).parent / "datos" / "catalogo_inicial.json"


@dataclass
class Resumen:
    """Lo creado y lo que ya estaba, para poder decirlo al terminar."""

    unidades: int = 0
    categorias: int = 0
    proveedores: int = 0
    productos: int = 0
    existentes: int = 0

    def __str__(self) -> str:
        return (
            f"{self.unidades} unidades, {self.categorias} categorías, "
            f"{self.proveedores} proveedores y {self.productos} productos creados; "
            f"{self.existentes} ya existían."
        )


def _actor(bd: Session) -> int:
    """La cuenta administrativa firma el sembrado: la auditoría exige un actor real.

    Si el entorno no dice cuál es, se toma la cuenta más antigua: en una instalación
    recién levantada solo existe la administrativa."""
    consulta = select(CuentaAcceso).order_by(CuentaAcceso.id)
    identificador = obtener_configuracion().admin_identificador
    if identificador:
        consulta = consulta.where(CuentaAcceso.identificador == identificador)
    cuenta = bd.scalars(consulta).first()
    if cuenta is None:
        raise LookupError(
            "No existe la cuenta administrativa. Ejecute antes `python -m app.sembrar_cuenta`."
        )
    return cuenta.id


def _unidad(bd: Session, actor_id: int, datos: dict, resumen: Resumen) -> UnidadMedida:
    existente = bd.scalars(
        select(UnidadMedida).where(
            func.lower(UnidadMedida.abreviatura) == datos["abreviatura"].lower()
        )
    ).first()
    if existente is not None:
        resumen.existentes += 1
        return existente
    resumen.unidades += 1
    return catalogos.crear_unidad(bd, datos["nombre"], datos["abreviatura"], actor_id)


def _categoria(bd: Session, actor_id: int, nombre: str, resumen: Resumen) -> Categoria:
    existente = bd.scalars(
        select(Categoria).where(func.lower(Categoria.nombre) == nombre.lower())
    ).first()
    if existente is not None:
        resumen.existentes += 1
        return existente
    resumen.categorias += 1
    return catalogos.crear_categoria(bd, nombre, actor_id)


def _proveedor(bd: Session, actor_id: int, datos: dict, resumen: Resumen) -> Proveedor:
    consulta = select(Proveedor).where(
        func.lower(Proveedor.nombre_comercial) == datos["nombre_comercial"].lower()
    )
    if datos.get("ruc"):
        consulta = select(Proveedor).where(Proveedor.ruc == datos["ruc"])
    existente = bd.scalars(consulta).first()
    if existente is not None:
        resumen.existentes += 1
        return existente
    resumen.proveedores += 1
    return proveedores.crear(
        bd,
        actor_id,
        nombre_comercial=datos["nombre_comercial"],
        ruc=datos.get("ruc"),
        telefono=datos.get("telefono"),
        correo=datos.get("correo"),
        direccion=datos.get("direccion"),
    )


def _producto(
    bd: Session,
    actor_id: int,
    datos: dict,
    unidades: dict[str, UnidadMedida],
    categorias: dict[str, Categoria],
    proveedores_por_nombre: dict[str, Proveedor],
    resumen: Resumen,
) -> None:
    codigo = productos.normalizar_codigo_interno(datos["codigo_interno"])
    if bd.scalars(select(Producto).where(Producto.codigo_interno == codigo)).first():
        resumen.existentes += 1
        return
    proveedor = proveedores_por_nombre[datos["proveedor"]]
    categoria = categorias.get(datos.get("categoria", ""))
    # Sin existencias ni costo: esos los escribe la confirmación de una entrada (RN-02,
    # RN-12). El punto de reorden queda en cero hasta que alguien decida el suyo.
    productos.crear(
        bd,
        actor_id,
        codigo_interno=codigo,
        nombre=datos["nombre"],
        unidad_base_id=unidades[datos["unidad"]].id,
        categoria_id=categoria.id if categoria else None,
        codigos=[
            productos.CodigoDeProveedor(
                proveedor_id=proveedor.id, codigo=datos["codigo_proveedor"]
            )
        ],
    )
    resumen.productos += 1


def sembrar(bd: Session, datos: dict) -> Resumen:
    """Crea lo que falte del catálogo y devuelve el recuento."""
    resumen = Resumen()
    actor_id = _actor(bd)
    unidades = {
        u["abreviatura"]: _unidad(bd, actor_id, u, resumen) for u in datos["unidades"]
    }
    categorias = {
        nombre: _categoria(bd, actor_id, nombre, resumen) for nombre in datos["categorias"]
    }
    proveedores_por_nombre = {
        p["nombre_comercial"]: _proveedor(bd, actor_id, p, resumen)
        for p in datos["proveedores"]
    }
    for producto in datos["productos"]:
        _producto(
            bd, actor_id, producto, unidades, categorias, proveedores_por_nombre, resumen
        )
    return resumen


def main() -> int:
    datos = json.loads(ARCHIVO.read_text(encoding="utf-8"))
    try:
        with abrir_sesion() as bd:
            resumen = sembrar(bd, datos)
    except LookupError as error:
        print(str(error), file=sys.stderr)
        return 1
    except SQLAlchemyError as error:
        # Solo el tipo: la traza podría incluir datos de la sentencia.
        print(f"No se pudo sembrar el catálogo ({type(error).__name__}).", file=sys.stderr)
        return 1
    print(f"Catálogo inicial: {resumen}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
