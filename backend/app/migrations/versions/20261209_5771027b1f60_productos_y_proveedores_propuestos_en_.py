"""Productos y proveedores propuestos en la revisión (issue 06, RF-29)

Durante la revisión se puede proponer el alta de un proveedor o de un producto que no
está en el catálogo. La propuesta se guarda en el borrador y **el alta se materializa al
confirmar la entrada**, dentro de la misma transacción que la factura y los movimientos
(PRD §5.6, RF-29). Así un borrador cancelado no deja registros sueltos en el catálogo.

- `entrada.proveedor_nuevo`: datos del proveedor por dar de alta, ya validados.
- `entrada_detalle.producto_nuevo`: datos del producto por dar de alta para esa línea.
- `ck_entrada_detalle_producto_o_propuesta`: una línea apunta a un producto del catálogo
  o propone uno nuevo, nunca las dos cosas.

Revision ID: 5771027b1f60
Revises: 719b4362ae1e
Create Date: 2026-12-09 00:51:33.673153

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '5771027b1f60'
down_revision: Union[str, Sequence[str], None] = '719b4362ae1e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('entrada', sa.Column('proveedor_nuevo', postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.add_column('entrada_detalle', sa.Column('producto_nuevo', postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.create_check_constraint(
        'producto_o_propuesta',
        'entrada_detalle',
        'producto_id IS NULL OR producto_nuevo IS NULL',
    )


def downgrade() -> None:
    op.drop_constraint('producto_o_propuesta', 'entrada_detalle', type_='check')
    op.drop_column('entrada_detalle', 'producto_nuevo')
    op.drop_column('entrada', 'proveedor_nuevo')
