"""Sesiones e intentos de inicio de sesión (issue 03, RF-01, RNF-02)

Revision ID: b1f1d149bb63
Revises: c22c215cf9d6
Create Date: 2026-12-07 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'b1f1d149bb63'
down_revision: Union[str, Sequence[str], None] = 'c22c215cf9d6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('sesion',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column('cuenta_id', sa.BigInteger(), nullable=False),
    sa.Column('hash_token', sa.String(length=64), nullable=False),
    sa.Column('token_csrf', sa.String(length=64), nullable=False),
    sa.Column('creada_en', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('ultima_actividad_en', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('expira_en', sa.DateTime(timezone=True), nullable=False),
    sa.Column('revocada_en', sa.DateTime(timezone=True), nullable=True),
    sa.CheckConstraint('expira_en > creada_en', name=op.f('ck_sesion_expira_despues_de_creada')),
    sa.CheckConstraint('ultima_actividad_en >= creada_en', name=op.f('ck_sesion_actividad_desde_creacion')),
    sa.ForeignKeyConstraint(['cuenta_id'], ['cuenta_acceso.id'], name=op.f('fk_sesion_cuenta_id_cuenta_acceso')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_sesion')),
    sa.UniqueConstraint('hash_token', name=op.f('uq_sesion_hash_token'))
    )
    op.create_index(op.f('ix_sesion_cuenta_id'), 'sesion', ['cuenta_id'], unique=False)
    op.create_table('intento_inicio_sesion',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column('identificador_hash', sa.String(length=64), nullable=False),
    sa.Column('ip', sa.String(length=45), nullable=False),
    sa.Column('exitoso', sa.Boolean(), nullable=False),
    sa.Column('fecha', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_intento_inicio_sesion'))
    )
    op.create_index(op.f('ix_intento_inicio_sesion_fecha'), 'intento_inicio_sesion', ['fecha'], unique=False)
    op.create_index('ix_intento_inicio_sesion_identificador_hash_ip_fecha', 'intento_inicio_sesion', ['identificador_hash', 'ip', 'fecha'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_intento_inicio_sesion_identificador_hash_ip_fecha', table_name='intento_inicio_sesion')
    op.drop_index(op.f('ix_intento_inicio_sesion_fecha'), table_name='intento_inicio_sesion')
    op.drop_table('intento_inicio_sesion')
    op.drop_index(op.f('ix_sesion_cuenta_id'), table_name='sesion')
    op.drop_table('sesion')
