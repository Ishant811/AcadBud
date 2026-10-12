"""Read-only comparison of a database against the current SQLAlchemy models.

Use this before stamping an existing database with the Alembic baseline. This
script never creates, alters, stamps, or deletes schema objects.

Run from backend/:
    python -m scripts.verify_schema
    DATABASE_URL='postgresql+psycopg://...' python -m scripts.verify_schema
"""
from __future__ import annotations

import argparse

from sqlalchemy import create_engine, inspect

from app import models  # noqa: F401 - register all tables
from app.core.config import DATABASE_URL
from app.core.database import Base


def compare_schema(engine, metadata=None) -> list[str]:
    metadata = metadata or Base.metadata
    inspector = inspect(engine)
    errors: list[str] = []
    expected_tables = set(metadata.tables)
    actual_tables = set(inspector.get_table_names()) - {"alembic_version"}

    for missing in sorted(expected_tables - actual_tables):
        errors.append(f"Missing table: {missing}")
    for extra in sorted(actual_tables - expected_tables):
        errors.append(f"Unexpected table: {extra}")

    for table_name in sorted(expected_tables & actual_tables):
        expected = metadata.tables[table_name]
        actual_columns = {col["name"]: col for col in inspector.get_columns(table_name)}
        expected_columns = set(expected.columns.keys())
        for missing in sorted(expected_columns - set(actual_columns)):
            errors.append(f"{table_name}: missing column {missing}")
        for extra in sorted(set(actual_columns) - expected_columns):
            errors.append(f"{table_name}: unexpected column {extra}")
        for column_name in sorted(expected_columns & set(actual_columns)):
            expected_column = expected.columns[column_name]
            actual_column = actual_columns[column_name]
            if bool(expected_column.nullable) != bool(actual_column["nullable"]):
                errors.append(
                    f"{table_name}.{column_name}: nullability differs "
                    f"(model nullable={expected_column.nullable}, database nullable={actual_column['nullable']})"
                )

        expected_pk = tuple(col.name for col in expected.primary_key.columns)
        actual_pk = tuple(inspector.get_pk_constraint(table_name).get("constrained_columns") or ())
        if set(expected_pk) != set(actual_pk):
            errors.append(f"{table_name}: primary key differs (model={expected_pk}, database={actual_pk})")

        def fk_set_from_model():
            return {
                (tuple(element.parent.name for element in fk.elements), fk.referred_table.name,
                 tuple(element.column.name for element in fk.elements))
                for fk in expected.foreign_key_constraints
            }

        fk_actual = {
            (tuple(fk.get("constrained_columns") or ()), fk.get("referred_table"),
             tuple(fk.get("referred_columns") or ()))
            for fk in inspector.get_foreign_keys(table_name)
        }
        if fk_set_from_model() != fk_actual:
            errors.append(f"{table_name}: foreign-key relationships differ")

        expected_unique = {
            tuple(column.name for column in constraint.columns)
            for constraint in expected.constraints
            if constraint.__class__.__name__ == "UniqueConstraint"
        }
        expected_unique.update(
            tuple(column.name for column in index.columns)
            for index in expected.indexes
            if index.unique
        )
        actual_unique = {
            tuple(item.get("column_names") or ())
            for item in inspector.get_unique_constraints(table_name)
        }
        actual_unique.update(
            tuple(index.get("column_names") or ())
            for index in inspector.get_indexes(table_name)
            if index.get("unique")
        )
        if expected_unique != actual_unique:
            errors.append(
                f"{table_name}: unique constraints differ "
                f"(model={sorted(expected_unique)}, database={sorted(actual_unique)})"
            )
    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--baseline", action="store_true",
        help="compare against the immutable original nine-table schema before stamping the initial revision",
    )
    args = parser.parse_args()
    if args.baseline:
        from app.legacy_baseline import metadata
        expected_label = "original nine-table Alembic baseline"
    else:
        metadata = Base.metadata
        expected_label = "current SQLAlchemy models"
    engine = create_engine(DATABASE_URL)
    try:
        errors = compare_schema(engine, metadata)
    finally:
        engine.dispose()
    if errors:
        print(f"SCHEMA DOES NOT MATCH {expected_label.upper()}. Do not stamp this database.")
        for error in errors:
            print(f" - {error}")
        return 1
    print(f"Schema matches the {expected_label} (table/column names, nullability, primary keys, foreign keys and uniqueness).")
    print("This check is read-only. It does not stamp or modify the database.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
