"""Auditoría de solo lectura (issue 09, RF-51)

Un registro de auditoría que se puede editar o borrar no sirve como evidencia. La
aplicación ya solo inserta eventos, pero la garantía vive en el motor: un disparador
rechaza cualquier `UPDATE` o `DELETE` sobre `auditoria`, venga de donde venga, incluida
una consulta suelta en psql (AGENTS §6, §12).

No afecta a `TRUNCATE` ni a `DROP TABLE`: las pruebas vacían las tablas entre casos y las
migraciones necesitan poder revertirse. Son operaciones de estructura, no de edición de
un evento concreto.

Revision ID: 3e0d7a16c4b2
Revises: 5771027b1f60
Create Date: 2026-12-13 10:12:44.108231

"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = '3e0d7a16c4b2'
down_revision: Union[str, Sequence[str], None] = '5771027b1f60'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        CREATE FUNCTION auditoria_solo_lectura() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'El registro de auditoria no se puede modificar ni eliminar.'
                USING ERRCODE = 'restrict_violation';
        END;
        $$;
        """
    )
    op.execute(
        "CREATE TRIGGER trg_auditoria_solo_lectura "
        "BEFORE UPDATE OR DELETE ON auditoria "
        "FOR EACH ROW EXECUTE FUNCTION auditoria_solo_lectura()"
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_auditoria_solo_lectura ON auditoria")
    op.execute("DROP FUNCTION IF EXISTS auditoria_solo_lectura()")
