"""Categorías y unidades sin nombres repetidos (issue 04, RF-10)

Índices únicos sobre `lower(...)`: "Cemento" y "cemento" son la misma categoría, y una
unidad no repite nombre ni abreviatura. El servicio de catálogos responde 409 antes de
llegar aquí; estos índices cubren las peticiones simultáneas.

Revision ID: 4a33f3ae224e
Revises: b1f1d149bb63
Create Date: 2026-12-08 15:45:31.286392

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '4a33f3ae224e'
down_revision: Union[str, Sequence[str], None] = 'b1f1d149bb63'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index('uq_categoria_nombre_normalizado', 'categoria', [sa.literal_column('lower(nombre)')], unique=True)
    op.create_index('uq_unidad_medida_abreviatura_normalizada', 'unidad_medida', [sa.literal_column('lower(abreviatura)')], unique=True)
    op.create_index('uq_unidad_medida_nombre_normalizado', 'unidad_medida', [sa.literal_column('lower(nombre)')], unique=True)


def downgrade() -> None:
    op.drop_index('uq_unidad_medida_nombre_normalizado', table_name='unidad_medida')
    op.drop_index('uq_unidad_medida_abreviatura_normalizada', table_name='unidad_medida')
    op.drop_index('uq_categoria_nombre_normalizado', table_name='categoria')
