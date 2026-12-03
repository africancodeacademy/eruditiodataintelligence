"""Copy the local SQLite database to an already-migrated Postgres database.

Run without --apply first. The apply mode refuses to append to non-empty target
tables and copies all recognized tables in one Postgres transaction.
"""

from __future__ import annotations

import argparse
import os
import sqlite3
import sys
from pathlib import Path

import psycopg
from psycopg import sql


TABLES = (
    "datasets",
    "users",
    "auth_sessions",
    "user_datasets",
    "imports",
    "records",
    "errors",
    "recycled_records",
    "performance_plans",
    "performance_reports",
)
IDENTITY_TABLES = ("users", "records", "errors", "recycled_records", "performance_reports")
DEFAULT_SQLITE_PATH = Path(__file__).resolve().parents[1] / "data" / "eruditio.db"


def local_tables(connection: sqlite3.Connection) -> set[str]:
    return {
        row[0]
        for row in connection.execute("SELECT name FROM sqlite_master WHERE type='table'")
    }


def target_columns(connection, table: str) -> list[str]:
    return [
        row[0]
        for row in connection.execute(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name=%s ORDER BY ordinal_position",
            (table,),
        )
    ]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sqlite", type=Path, default=DEFAULT_SQLITE_PATH, help="Path to the local SQLite database")
    parser.add_argument("--apply", action="store_true", help="Copy data. Without this flag, only print counts and checks.")
    args = parser.parse_args()
    database_url = os.getenv("DATABASE_URL", "").strip()
    if not database_url:
        from run import load_local_environment

        load_local_environment()
        database_url = os.getenv("DATABASE_URL", "").strip()
    if not database_url:
        parser.error("Set DATABASE_URL in the local ignored .env file or your process environment.")
    if not args.sqlite.is_file():
        parser.error(f"SQLite database not found: {args.sqlite}")

    source = sqlite3.connect(f"{args.sqlite.resolve().as_uri()}?mode=ro", uri=True)
    source.row_factory = sqlite3.Row
    try:
        present = local_tables(source)
        tables = [table for table in TABLES if table in present]
        counts = {table: source.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0] for table in tables}

        with psycopg.connect(database_url, sslmode="require", prepare_threshold=None) as target:
            missing = [table for table in tables if not target_columns(target, table)]
            if missing:
                print("Missing Supabase tables: " + ", ".join(missing), file=sys.stderr)
                return 2
            existing = {
                table: target.execute(sql.SQL("SELECT COUNT(*) FROM public.{}").format(sql.Identifier(table))).fetchone()[0]
                for table in tables
            }
            nonempty = [table for table, count in existing.items() if count]
            print("Source row counts: " + ", ".join(f"{table}={counts[table]}" for table in tables))
            if nonempty:
                print("Refusing to copy because target tables are not empty: " + ", ".join(nonempty), file=sys.stderr)
                return 2
            if not args.apply:
                print("Dry run only. Review these counts, back up both databases, then rerun with --apply to copy.")
                return 0

            # Table names are a fixed allowlist. Copy only columns present in
            # both schemas so older SQLite installations remain migratable.
            for table in tables:
                source_columns = [row[1] for row in source.execute(f'PRAGMA table_info("{table}")')]
                columns = [column for column in source_columns if column in target_columns(target, table)]
                if not columns or not counts[table]:
                    continue
                select_columns = ",".join(f'"{column}"' for column in columns)
                insert = sql.SQL("INSERT INTO public.{} ({}) VALUES ({})").format(
                    sql.Identifier(table),
                    sql.SQL(", ").join(map(sql.Identifier, columns)),
                    sql.SQL(", ").join(sql.Placeholder() for _ in columns),
                )
                cursor = source.execute(f'SELECT {select_columns} FROM "{table}"')
                with target.cursor() as target_cursor:
                    while rows := cursor.fetchmany(500):
                        values = []
                        for row in rows:
                            record = []
                            for column in columns:
                                value = row[column]
                                if table == "users" and column in {"active", "is_superuser"} and value is not None:
                                    value = bool(value)
                                record.append(value)
                            values.append(tuple(record))
                        target_cursor.executemany(insert, values)

            for table in IDENTITY_TABLES:
                if table not in tables:
                    continue
                target.execute(
                    "SELECT setval(pg_get_serial_sequence(%s, 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) "
                    f"FROM public.{table}",
                    (f"public.{table}",),
                )
        print("Copy complete. Row counts: " + ", ".join(f"{table}={counts[table]}" for table in tables))
        return 0
    finally:
        source.close()


if __name__ == "__main__":
    raise SystemExit(main())
