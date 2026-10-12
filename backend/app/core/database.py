"""Database connection, the base class for tables, and a schema check."""
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import DATABASE_POOL_MODE, DATABASE_URL

# SQLite-only option; psycopg rejects check_same_thread. For PostgreSQL, disable
# automatic prepared statements for compatibility with Supabase's PgBouncer
# transaction pooler. NullPool is a safe default for serverless deployments.
if DATABASE_URL.startswith("sqlite"):
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
        pool_pre_ping=True,
    )
else:
    engine_options = {"connect_args": {"prepare_threshold": None}}
    if DATABASE_POOL_MODE == "null":
        engine_options["poolclass"] = NullPool
    else:
        engine_options["pool_pre_ping"] = True
    engine = create_engine(DATABASE_URL, **engine_options)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    """Parent class for all our table classes."""


def get_db():
    """Gives one request its own database session, and closes it afterwards."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_schema(bind: Engine) -> None:
    """Stop with a clear message if the database file is older than the models.

    `create_all` only creates missing tables. It never adds a new column to a
    table that already exists, so an old database file would fail later with a
    confusing error. We catch it at startup instead.
    """
    inspector = inspect(bind)
    for table in Base.metadata.sorted_tables:
        if not inspector.has_table(table.name):
            continue
        in_db = {column["name"] for column in inspector.get_columns(table.name)}
        missing = {column.name for column in table.columns} - in_db
        if missing:
            repair = "Apply a reviewed Alembic migration. Do not reset the database to resolve schema drift."
            raise RuntimeError(
                f"The database schema is out of date: table '{table.name}' has no "
                f"column(s) {sorted(missing)}.\n{repair}"
            )


def upgrade_schema(bind: Engine) -> None:
    """Legacy helper retained for old tests; never use for application migrations.

    Real schema changes must be reviewed Alembic revisions. This function is not
    called by application startup or the seed bootstrap command.
    """
    inspector = inspect(bind)
    with bind.begin() as connection:
        for table in Base.metadata.sorted_tables:
            if not inspector.has_table(table.name):
                continue
            in_db = {column["name"] for column in inspector.get_columns(table.name)}
            for column in table.columns:
                if column.name in in_db or column.primary_key:
                    continue
                # This test-only compatibility helper may add optional fields and
                # required fields that have an explicit safe server default. It
                # never guesses required data.
                if not column.nullable and column.server_default is None:
                    continue
                column_type = column.type.compile(dialect=bind.dialect)
                default_arg = str(column.server_default.arg) if column.server_default is not None else ""
                if bind.dialect.name == "sqlite" and default_arg.lower() == "true":
                    default_arg = "1"
                default_sql = f" DEFAULT {default_arg}" if column.server_default is not None else ""
                null_sql = " NOT NULL" if not column.nullable else ""
                connection.execute(
                    text(f'ALTER TABLE "{table.name}" ADD COLUMN "{column.name}" {column_type}{default_sql}{null_sql}')
                )


def check_migration_state(bind: Engine) -> None:
    """Require the database to be stamped at the current Alembic head.

    This check is read-only. It prevents the application from serving requests
    against an untracked or outdated schema. Existing databases must be verified
    first, then explicitly stamped by an operator.
    """
    from alembic.config import Config
    from alembic.runtime.migration import MigrationContext
    from alembic.script import ScriptDirectory

    from app.core.config import BACKEND_DIR

    alembic_config = Config(str(BACKEND_DIR / "alembic.ini"))
    script = ScriptDirectory.from_config(alembic_config)
    expected_heads = set(script.get_heads())
    with bind.connect() as connection:
        current_heads = set(MigrationContext.configure(connection).get_current_heads())
    if current_heads != expected_heads:
        raise RuntimeError(
            "Database Alembic revision does not match the application's migration head. "
            f"Current revisions: {sorted(current_heads) or ['none']}; "
            f"expected: {sorted(expected_heads)}. Back up and verify the schema first, "
            "then run the documented Alembic upgrade or explicit baseline-stamp procedure."
        )
