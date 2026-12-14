"""Siembra datos de demostración: fichas completas, compras y existencias.

    python -m app.sembrar_demostracion

Para enseñar SIRA hace falta volumen: un dashboard con tres variaciones de costo y un
reporte con dos filas no muestra si las pantallas funcionan. Este script escribe ese
volumen **con los mismos servicios que usa la aplicación**, no a mano en la base de
datos:

- completa la ficha de cada producto ya registrado (descripción, categoría y punto de
  reorden) con `services/productos.actualizar`, y crea las categorías que falten;
- registra compras como entradas manuales con factura (`services/borradores.crear_manual`)
  y las **confirma** (`services/confirmacion.confirmar`), que es lo único que mueve
  existencias y escribe costos (RN-02, RN-12). De ahí salen las variaciones de costo que
  se ven en el dashboard y en el reporte de variaciones;
- deja las existencias en la cifra declarada con una salida de almacén
  (`services/inventario.registrar_salida`), para que el estado de reorden de cada
  producto sea el que el catálogo de demostración describe.

Los datos están en `app/datos/demostracion.json` y son **ficticios**: no salen de
facturas reales ni de un inventario real, y el propio archivo lo dice. Son datos de
demostración, no funcionalidad simulada: las cifras que se ven en pantalla las calculan
los servicios de verdad a partir de estas compras.

Es **idempotente**: una compra cuya factura ya está registrada para ese proveedor se
omite (RN-06), y las fichas se dejan como las describe el archivo. Volver a ejecutarlo
no duplica compras ni vuelve a mover el inventario.
"""

import json
import sys
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import obtener_configuracion
from app.db.session import abrir_sesion
from app.models.categoria import Categoria
from app.models.cuenta_acceso import CuentaAcceso
from app.models.enums import TipoCosto
from app.models.factura import Factura
from app.models.producto import Producto
from app.models.proveedor import Proveedor
from app.services import borradores, catalogos, confirmacion, inventario, productos
from app.services.entradas import normalizar_numero

ARCHIVO = Path(__file__).parent / "datos" / "demostracion.json"

MOTIVO_SALIDA = "Despacho a obra (datos de demostración)"


@dataclass
class Resumen:
    """Lo que el sembrado hizo, para poder decirlo al terminar."""

    categorias: int = 0
    fichas: int = 0
    compras: int = 0
    compras_existentes: int = 0
    lineas: int = 0
    salidas: int = 0
    faltantes: list[str] = field(default_factory=list)
    inactivos: list[str] = field(default_factory=list)

    def __str__(self) -> str:
        texto = (
            f"{self.categorias} categorías creadas, {self.fichas} fichas completadas, "
            f"{self.compras} compras confirmadas con {self.lineas} líneas "
            f"({self.compras_existentes} ya estaban registradas) y "
            f"{self.salidas} salidas de almacén."
        )
        if self.faltantes:
            texto += f" Sin registrar en el catálogo: {', '.join(self.faltantes)}."
        if self.inactivos:
            texto += (
                " Desactivados, así que no se les compró nada: "
                f"{', '.join(sorted(set(self.inactivos)))}."
            )
        return texto


def _actor(bd: Session) -> int:
    """La cuenta administrativa firma el sembrado: la auditoría exige un actor real."""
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


def _categoria(bd: Session, actor_id: int, nombre: str, resumen: Resumen) -> Categoria:
    existente = bd.scalars(
        select(Categoria).where(func.lower(Categoria.nombre) == nombre.lower())
    ).first()
    if existente is not None:
        return existente
    resumen.categorias += 1
    return catalogos.crear_categoria(bd, nombre, actor_id)


def _por_codigo(bd: Session, codigo: str) -> Producto | None:
    return bd.scalars(
        select(Producto).where(Producto.codigo_interno == productos.normalizar_codigo_interno(codigo))
    ).first()


def _completar_ficha(
    bd: Session, actor_id: int, datos: dict, categorias: dict[str, Categoria], resumen: Resumen
) -> Producto | None:
    """Deja la ficha como la describe el archivo: descripción, categoría y reorden.

    La categoría del archivo manda, también cuando el producto ya tenía otra: parte del
    sembrado es corregir clasificaciones que quedaron mal (un sellador en «Pinturas»)."""
    producto = _por_codigo(bd, datos["codigo_interno"])
    if producto is None:
        resumen.faltantes.append(datos["codigo_interno"])
        return None
    cambios: dict[str, Any] = {}
    if datos.get("descripcion") and producto.descripcion != datos["descripcion"]:
        cambios["descripcion"] = datos["descripcion"]
    categoria = categorias.get(datos.get("categoria", ""))
    if categoria is not None and producto.categoria_id != categoria.id:
        cambios["categoria_id"] = categoria.id
    if "punto_reorden" in datos:
        reorden = Decimal(datos["punto_reorden"])
        if producto.punto_reorden != reorden:
            cambios["punto_reorden"] = reorden
    if cambios:
        productos.actualizar(bd, producto.id, cambios, actor_id)
        bd.commit()
        resumen.fichas += 1
    return producto


def _proveedor(bd: Session, nombre: str) -> Proveedor:
    proveedor = bd.scalars(
        select(Proveedor).where(func.lower(Proveedor.nombre_comercial) == nombre.lower())
    ).first()
    if proveedor is None:
        raise LookupError(f"No existe el proveedor «{nombre}». Siembre antes el catálogo.")
    return proveedor


def _ya_registrada(bd: Session, proveedor_id: int, numero: str) -> bool:
    """La factura ya está en el sistema para ese proveedor (RN-06): no se compra dos veces."""
    normalizado = normalizar_numero(numero)
    return (
        bd.scalars(
            select(Factura).where(
                Factura.proveedor_id == proveedor_id, Factura.numero_normalizado == normalizado
            )
        ).first()
        is not None
    )


def _linea(bd: Session, datos: dict, resumen: Resumen) -> dict[str, Any] | None:
    """La línea de compra de un producto del catálogo, o `None` si no se le puede comprar.

    Un producto desactivado se omite en lugar de reactivarlo: reactivar es una decisión
    de quien lleva el catálogo, no de un sembrado de datos (RN-08)."""
    producto = _por_codigo(bd, datos["codigo_interno"])
    if producto is None:
        return None
    if not producto.activo:
        resumen.inactivos.append(producto.codigo_interno)
        return None
    return {
        "producto_id": producto.id,
        "codigo": producto.codigo_interno,
        "descripcion": producto.nombre,
        "cantidad": Decimal(datos["cantidad"]),
        "unidad": datos["unidad"],
        "costo_unitario": Decimal(datos["costo_unitario"]),
        "descuento": Decimal(datos["descuento"]) if datos.get("descuento") else None,
        "tipo_costo": TipoCosto(datos["tipo_costo"]),
    }


def _compra(bd: Session, actor_id: int, datos: dict, resumen: Resumen) -> None:
    """Registra la compra como entrada manual con factura y la confirma."""
    proveedor = _proveedor(bd, datos["proveedor"])
    if _ya_registrada(bd, proveedor.id, datos["numero"]):
        resumen.compras_existentes += 1
        return
    lineas = [
        linea for linea in (_linea(bd, d, resumen) for d in datos["lineas"]) if linea is not None
    ]
    if not lineas:
        return
    entrada = borradores.crear_manual(
        bd,
        actor_id,
        proveedor_id=proveedor.id,
        numero=datos["numero"],
        fecha=date.fromisoformat(datos["fecha"]),
        lineas=lineas,
    )
    confirmacion.confirmar(bd, entrada.id, actor_id)
    resumen.compras += 1
    resumen.lineas += len(lineas)


def _ajustar_existencias(bd: Session, actor_id: int, datos: dict, resumen: Resumen) -> None:
    """Despacha lo que sobra hasta dejar las existencias declaradas.

    Las compras solo suman; la cifra que describe el catálogo de demostración se alcanza
    con una salida de almacén, que es como se descarga el inventario de verdad (RF-13)."""
    producto = _por_codigo(bd, datos["codigo_interno"])
    if producto is None or "existencias" not in datos:
        return
    sobrante = producto.existencias - Decimal(datos["existencias"])
    if sobrante <= Decimal(0):
        return
    inventario.registrar_salida(bd, producto.id, sobrante, MOTIVO_SALIDA, actor_id)
    resumen.salidas += 1


def sembrar(bd: Session, datos: dict) -> Resumen:
    """Completa fichas, confirma las compras y deja las existencias declaradas."""
    resumen = Resumen()
    actor_id = _actor(bd)

    nombres = {d.get("categoria") for d in datos["productos"]} | set(datos["categorias"])
    categorias = {
        nombre: _categoria(bd, actor_id, nombre, resumen) for nombre in nombres if nombre
    }
    bd.commit()

    for ficha in datos["productos"]:
        _completar_ficha(bd, actor_id, ficha, categorias, resumen)
    for compra in datos["entradas"]:
        _compra(bd, actor_id, compra, resumen)
    for ficha in datos["productos"]:
        _ajustar_existencias(bd, actor_id, ficha, resumen)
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
        print(f"No se pudieron sembrar los datos de demostración ({type(error).__name__}).",
              file=sys.stderr)
        return 1
    print(f"Datos de demostración: {resumen}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
