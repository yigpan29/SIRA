"""Registro de eventos de auditoría (RF-49 a RF-51, AGENTS §5).

Se escribe **dentro de la misma transacción** de la operación auditada: si la operación
se revierte, su evento tampoco queda. La consulta y los filtros son de la issue 09.

Nunca se registran contraseñas, claves de API, cookies ni el contenido de archivos: el
llamador pasa diccionarios explícitos con los campos del negocio."""

from datetime import date, datetime
from decimal import Decimal
from enum import Enum
from typing import Any

from sqlalchemy.orm import Session

from app.models.auditoria import Auditoria

# Entidades auditadas en esta issue.
ENTIDAD_PRODUCTO = "producto"
ENTIDAD_PROVEEDOR = "proveedor"
ENTIDAD_CATEGORIA = "categoria"
ENTIDAD_UNIDAD = "unidad_medida"
ENTIDAD_ENTRADA = "entrada"

# Acciones (verbo en pasado sobre la entidad, como se leerán en la issue 09).
PRODUCTO_CREADO = "PRODUCTO_CREADO"
PRODUCTO_ACTUALIZADO = "PRODUCTO_ACTUALIZADO"
PRODUCTO_DESACTIVADO = "PRODUCTO_DESACTIVADO"
PRODUCTO_REACTIVADO = "PRODUCTO_REACTIVADO"
EXISTENCIAS_INICIALES = "EXISTENCIAS_INICIALES"
SALIDA_REGISTRADA = "SALIDA_REGISTRADA"
AJUSTE_REGISTRADO = "AJUSTE_REGISTRADO"
PROVEEDOR_CREADO = "PROVEEDOR_CREADO"
PROVEEDOR_ACTUALIZADO = "PROVEEDOR_ACTUALIZADO"
PROVEEDOR_DESACTIVADO = "PROVEEDOR_DESACTIVADO"
PROVEEDOR_REACTIVADO = "PROVEEDOR_REACTIVADO"
CATEGORIA_CREADA = "CATEGORIA_CREADA"
CATEGORIA_ACTUALIZADA = "CATEGORIA_ACTUALIZADA"
UNIDAD_CREADA = "UNIDAD_CREADA"
UNIDAD_ACTUALIZADA = "UNIDAD_ACTUALIZADA"
# Entradas leídas con IA (issue 05). Se registra el metadato del documento y el
# resultado de la lectura; nunca el contenido del archivo (RNF-05).
ENTRADA_CREADA = "ENTRADA_CREADA"
ARCHIVO_SUSTITUIDO = "ARCHIVO_SUSTITUIDO"
FACTURA_PROCESADA = "FACTURA_PROCESADA"
LECTURA_FALLIDA = "LECTURA_FALLIDA"
# Revisión y confirmación de entradas (issue 06). `ENTRADA_REGISTRADA` y
# `COSTO_REGISTRADO` son eventos del **producto**: lo que la confirmación le hizo a cada
# uno. `ENTRADA_CONFIRMADA` es el evento de la entrada completa (RF-49, RF-50).
ENTRADA_CORREGIDA = "ENTRADA_CORREGIDA"
ENTRADA_CONFIRMADA = "ENTRADA_CONFIRMADA"
ENTRADA_CANCELADA = "ENTRADA_CANCELADA"
ENTRADA_REGISTRADA = "ENTRADA_REGISTRADA"
COSTO_REGISTRADO = "COSTO_REGISTRADO"


def valor_auditable(valor: Any) -> Any:
    """Convierte a algo que JSONB admite sin perder precisión: los decimales viajan
    como texto (`"12.5000"`), nunca como coma flotante (RN-18)."""
    if isinstance(valor, Decimal):
        return format(valor, "f")
    if isinstance(valor, Enum):
        return valor.value
    if isinstance(valor, datetime | date):
        return valor.isoformat()
    if isinstance(valor, dict):
        return {clave: valor_auditable(v) for clave, v in valor.items()}
    if isinstance(valor, list | tuple):
        return [valor_auditable(v) for v in valor]
    return valor


def registrar(
    bd: Session,
    *,
    actor_id: int,
    accion: str,
    entidad: str,
    entidad_id: int,
    anteriores: dict[str, Any] | None = None,
    posteriores: dict[str, Any] | None = None,
) -> Auditoria:
    evento = Auditoria(
        actor_id=actor_id,
        accion=accion,
        entidad=entidad,
        entidad_id=entidad_id,
        valores_anteriores=valor_auditable(anteriores) if anteriores is not None else None,
        valores_posteriores=valor_auditable(posteriores) if posteriores is not None else None,
    )
    bd.add(evento)
    bd.flush()
    return evento
