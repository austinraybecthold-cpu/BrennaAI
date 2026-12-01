"""G1 platform tables and PostgreSQL Row-Level Security (RLS) policies."""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0001_g1_platform"
down_revision = None
branch_labels = None
depends_on = None

TENANT_SCOPED_TABLES = (
    "memberships",
    "user_sessions",
    "subscriptions",
    "action_requests",
    "approvals",
    "outbox_events",
    "evidence_records",
    "receipts",
    "cross_product_grants",
    "business_memory",
    "stored_files",
    "model_usage",
)


def upgrade() -> None:
    # Tables are managed by SQLAlchemy metadata in local dev; on PostgreSQL enforce RLS + non-BYPASSRLS role.
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute(
            """
            DO $$
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brenna_app') THEN
                    CREATE ROLE brenna_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
                END IF;
            END $$;
            """
        )
        for table in TENANT_SCOPED_TABLES:
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;")
            op.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY;")
            op.execute(
                f"""
                CREATE POLICY {table}_tenant_isolation ON {table}
                USING (tenant_id = current_setting('app.current_tenant_id', true))
                WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true));
                """
            )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        for table in TENANT_SCOPED_TABLES:
            op.execute(f"DROP POLICY IF EXISTS {table}_tenant_isolation ON {table};")
            op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY;")
