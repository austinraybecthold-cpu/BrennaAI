"""Research33 append-only tenant event ledger & PostgreSQL FORCE RLS migration."""
from __future__ import annotations

from pathlib import Path
from alembic import op

revision = "0002_research33_ledger"
down_revision = "0001_g1_platform"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        sql_path = Path(__file__).resolve().parents[3] / "extensions" / "brenna33" / "postgres" / "001_research33.sql"
        op.execute(sql_path.read_text(encoding="utf-8"))


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("DROP SCHEMA IF EXISTS research33 CASCADE;")
