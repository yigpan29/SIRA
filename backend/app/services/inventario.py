"""Servicio único de inventario (RN-02 a RN-05, RF-12, RF-13, AGENTS §5).

Ninguna otra capa suma ni resta existencias. Cada operación:

1. bloquea la fila del producto (`SELECT ... FOR UPDATE`), de modo que dos peticiones
   simultáneas sobre el mismo producto se apliquen una después de otra;
2. valida la cantidad y que el resultado no sea negativo (RN-03, RN-04);
3. escribe el movimiento en el libro mayor `movimiento_inventario`;
4. actualiza `producto.existencias` (valor derivado) en la **misma** transacción;
5. registra el evento de auditoría (RF-49).

Las cantidades están siempre en la unidad base del producto (RN-05). La conversión de
presentaciones de factura es de la issue 06; aquí las cantidades llegan ya convertidas.

Las entradas por factura (tipo `ENTRADA`) y las reversiones son de las issues 06 y 07:
reutilizarán `asentar`, no una copia de estas reglas."""

from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.enums import EstadoExistencias, TipoMovimiento
from app.models.movimiento_inventario import MovimientoInventario
from app.models.producto import Producto
from app.services import auditoria, reorden

CERO = Decimal(0)


class ProductoNoEncontrado(Exception):
    """El producto no existe (404)."""


class ProductoInactivo(Exception):
    """Un producto desactivado no admite movimientos hasta reactivarlo (RN-08, 409)."""


class CantidadNoPositiva(Exception):
    """Las entradas y salidas se registran con cantidades positivas (RN-03, 422)."""


class ExistenciasInsuficientes(Exception):
    """La salida supera las existencias registradas (RN-04, 409; CP-15)."""

    def __init__(self, disponibles: Decimal) -> None:
        super().__init__("Existencias insuficientes")
        self.disponibles = disponibles


@dataclass(frozen=True)
class ResultadoMovimiento:
    """Lo que la interfaz necesita mostrar tras la operación (PRD §7.2)."""

    movimiento_id: int
    producto_id: int
    tipo: TipoMovimiento
    cantidad: Decimal
    existencias_anterior: Decimal
    existencias_posterior: Decimal
    # Estado antes y después del movimiento, los dos calculados por `services/reorden`.
    # Si cambian, el movimiento acaba de generar o de resolver una alerta y la interfaz lo
    # dice (RF-08, RN-22, RN-24); el frontend no compara existencias con el umbral (RN-25).
    estado_anterior: EstadoExistencias
    estado_existencias: EstadoExistencias

    @property
    def cambio_de_estado(self) -> bool:
        return self.estado_anterior is not self.estado_existencias


def bloquear_producto(bd: Session, producto_id: int) -> Producto:
    """Carga el producto con la fila bloqueada hasta el fin de la transacción."""
    producto = bd.scalar(select(Producto).where(Producto.id == producto_id).with_for_update())
    if producto is None:
        raise ProductoNoEncontrado(producto_id)
    return producto


def asentar(
    bd: Session,
    producto: Producto,
    *,
    tipo: TipoMovimiento,
    cantidad: Decimal,
    motivo: str | None,
    actor_id: int,
    accion: str,
    entrada_detalle_id: int | None = None,
) -> ResultadoMovimiento:
    """Escribe un movimiento y actualiza las existencias. **No confirma la transacción**:
    la confirma la operación que lo invoca, para que movimiento, producto y auditoría
    queden juntos o no queden (RN-04, RN-07).

    El producto debe venir bloqueado por `bloquear_producto` (o recién creado en esta
    misma transacción, que es su primer movimiento)."""
    anterior: Decimal = producto.existencias
    # El estado de antes se calcula antes de mover nada: después, `producto.existencias`
    # ya es el nuevo saldo y no habría con qué comparar (RN-22).
    estado_anterior = reorden.estado_de(anterior, producto.punto_reorden, producto.activo)
    posterior = anterior + cantidad
    if posterior < CERO:
        raise ExistenciasInsuficientes(anterior)

    movimiento = MovimientoInventario(
        producto_id=producto.id,
        entrada_detalle_id=entrada_detalle_id,
        tipo=tipo,
        cantidad=cantidad,
        existencias_anterior=anterior,
        existencias_posterior=posterior,
        motivo=motivo,
    )
    bd.add(movimiento)
    producto.existencias = posterior
    bd.flush()

    auditoria.registrar(
        bd,
        actor_id=actor_id,
        accion=accion,
        entidad=auditoria.ENTIDAD_PRODUCTO,
        entidad_id=producto.id,
        anteriores={"existencias": anterior},
        posteriores={
            "existencias": posterior,
            "movimiento_id": movimiento.id,
            "tipo": tipo,
            "cantidad": cantidad,
            "motivo": motivo,
        },
    )
    return ResultadoMovimiento(
        movimiento_id=movimiento.id,
        producto_id=producto.id,
        tipo=tipo,
        cantidad=cantidad,
        existencias_anterior=anterior,
        existencias_posterior=posterior,
        estado_anterior=estado_anterior,
        estado_existencias=reorden.estado_de_producto(producto),
    )


def asentar_existencias_iniciales(
    bd: Session, producto: Producto, cantidad: Decimal, actor_id: int
) -> ResultadoMovimiento | None:
    """Primer movimiento del producto (RF-12). Sin confirmar la transacción: se registra
    dentro de la creación del producto. Una cantidad de cero no genera movimiento."""
    if cantidad < CERO:
        raise CantidadNoPositiva(cantidad)
    if cantidad == CERO:
        return None
    return asentar(
        bd,
        producto,
        tipo=TipoMovimiento.INICIAL,
        cantidad=cantidad,
        motivo=None,
        actor_id=actor_id,
        accion=auditoria.EXISTENCIAS_INICIALES,
    )


def registrar_salida(
    bd: Session, producto_id: int, cantidad: Decimal, motivo: str, actor_id: int
) -> ResultadoMovimiento:
    """Salida manual (RF-13): `cantidad` es positiva y se resta. Rechaza dejar
    existencias negativas sin aplicar ningún cambio (CP-15)."""
    if cantidad <= CERO:
        raise CantidadNoPositiva(cantidad)
    producto = bloquear_producto(bd, producto_id)
    if not producto.activo:
        raise ProductoInactivo(producto_id)
    resultado = asentar(
        bd,
        producto,
        tipo=TipoMovimiento.SALIDA,
        cantidad=-cantidad,
        motivo=motivo,
        actor_id=actor_id,
        accion=auditoria.SALIDA_REGISTRADA,
    )
    bd.commit()
    return resultado


def registrar_ajuste(
    bd: Session, producto_id: int, conteo_fisico: Decimal, motivo: str, actor_id: int
) -> ResultadoMovimiento:
    """Ajuste por conteo físico (RF-13): el movimiento guarda la diferencia entre el
    conteo y las existencias registradas (RN-03). Un conteo igual deja constancia del
    recuento con una diferencia de cero."""
    if conteo_fisico < CERO:
        raise CantidadNoPositiva(conteo_fisico)
    producto = bloquear_producto(bd, producto_id)
    if not producto.activo:
        raise ProductoInactivo(producto_id)
    diferencia = conteo_fisico - producto.existencias
    resultado = asentar(
        bd,
        producto,
        tipo=TipoMovimiento.AJUSTE,
        cantidad=diferencia,
        motivo=motivo,
        actor_id=actor_id,
        accion=auditoria.AJUSTE_REGISTRADO,
    )
    bd.commit()
    return resultado
