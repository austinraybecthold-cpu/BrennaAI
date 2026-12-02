import os
from pathlib import Path

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    # asyncpg does not accept a multi-statement prepared command. Alembic uses
    # a raw driver connection only for the static, trusted schema script.
    from sqlalchemy import text
    from sqlalchemy.util.concurrency import await_only

    connection = op.get_bind()
    driver = connection.connection.driver_connection
    await_only(driver.execute(Path("infra/001_schema.sql").read_text()))
    password = os.environ["APP_DB_PASSWORD"]
    if len(password) < 24 or not password.isalnum():
        raise ValueError("Generated alphanumeric application password required")
    connection.execute(
        text(
            "CREATE ROLE brenna_app LOGIN PASSWORD '"
            + password
            + "' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS"
        )
    )
    connection.execute(text("GRANT USAGE ON SCHEMA public TO brenna_app"))
    connection.execute(
        text("GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO brenna_app")
    )
    connection.execute(text("GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO brenna_app"))
    connection.execute(
        text("REVOKE UPDATE ON signal_receipts,legal_acceptances,audit_events FROM brenna_app")
    )


def downgrade():
    raise RuntimeError(
        "Destructive rollback disabled. Restore a verified backup into an isolated database."
    )
