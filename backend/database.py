"""Small compatibility layer for SQLite locally and Postgres in hosting."""

from __future__ import annotations

import re
import sqlite3
from typing import Any, Iterable

try:
    import psycopg
    from psycopg.rows import tuple_row
except ImportError:  # SQLite development does not require the Postgres driver.
    psycopg = None
    tuple_row = None


class Row:
    """A row supporting both SQLite's integer and name based access."""

    def __init__(self, values: tuple[Any, ...], names: tuple[str, ...]):
        self._values = values
        self._names = names
        self._mapping = dict(zip(names, values))

    def __getitem__(self, key):
        if isinstance(key, int):
            return self._values[key]
        return self._mapping[key]

    def __iter__(self):
        return iter(self._values)

    def __len__(self):
        return len(self._values)

    def keys(self):
        return self._names


class Cursor:
    def __init__(self, cursor, lastrowid=None):
        self._cursor = cursor
        self.lastrowid = lastrowid
        self.rowcount = cursor.rowcount
        self._names = tuple(column.name for column in (cursor.description or ()))

    def _row(self, value):
        return Row(value, self._names) if value is not None else None

    def fetchone(self):
        return self._row(self._cursor.fetchone())

    def fetchall(self):
        return [self._row(row) for row in self._cursor.fetchall()]

    def __iter__(self):
        for row in self._cursor:
            yield self._row(row)


_IDENTITY_TABLES = {"records", "users", "recycled_records", "performance_reports"}
_QMARK = re.compile(r"\?")
_NAMED = re.compile(r"(?<!:):([A-Za-z_][A-Za-z0-9_]*)")


def _postgres_sql(sql: str) -> tuple[str, bool]:
    statement = sql.strip()
    if statement.upper() == "BEGIN IMMEDIATE":
        # psycopg has already started a transaction on the first statement.
        return "SELECT 1 WHERE false", False
    ignore = bool(re.match(r"(?is)^\s*INSERT\s+OR\s+IGNORE\s+INTO\b", sql))
    if ignore:
        sql = re.sub(r"(?is)^\s*INSERT\s+OR\s+IGNORE\s+INTO\b", "INSERT INTO", sql, count=1)
        if not re.search(r"(?is)\bON\s+CONFLICT\b", sql):
            sql = sql.rstrip().rstrip(";") + " ON CONFLICT DO NOTHING"
    sql = sql.replace("GROUP_CONCAT(d.name, ', ')", "string_agg(d.name, ', ')")
    sql = re.sub(r"(?i)\bCOLLATE\s+NOCASE\b", "", sql)
    sql = re.sub(r"(?i)\bLIKE\b", "ILIKE", sql)
    sql = re.sub(
        r"(?i)CAST\(\s*record_number\s+AS\s+INTEGER\s*\)",
        "CASE WHEN record_number ~ '^[0-9]+$' THEN record_number::bigint ELSE 0 END",
        sql,
    )
    sql = re.sub(
        r"(?i)ROUND\(AVG\(CAST\(age AS REAL\)\),\s*1\)",
        "ROUND(AVG(CAST(age AS NUMERIC)), 1)",
        sql,
    )
    # Psycopg uses percent-style placeholders, so preserve SQL LIKE wildcards.
    sql = sql.replace("%", "%%")
    sql = _NAMED.sub(r"%(\1)s", sql)
    sql = _QMARK.sub("%s", sql)
    table = re.match(r"(?is)^\s*INSERT\s+INTO\s+([A-Za-z_][A-Za-z0-9_]*)\b", sql)
    return_sql = bool(table and table.group(1).lower() in _IDENTITY_TABLES and " RETURNING " not in sql.upper())
    if return_sql:
        sql = sql.rstrip().rstrip(";") + " RETURNING id"
    return sql, return_sql


class Connection:
    def __init__(self, connection):
        self._connection = connection

    def __enter__(self):
        self._connection.__enter__()
        return self

    def __exit__(self, exc_type, exc, traceback):
        return self._connection.__exit__(exc_type, exc, traceback)

    def execute(self, sql: str, params: Any = None):
        sql, returns_id = _postgres_sql(sql)
        try:
            cursor = self._connection.execute(sql, params or ())
            lastrowid = cursor.fetchone()[0] if returns_id and cursor.rowcount else None
            return Cursor(cursor, lastrowid)
        except Exception as error:
            if psycopg and isinstance(error, psycopg.IntegrityError):
                raise sqlite3.IntegrityError(str(error)) from error
            if psycopg and isinstance(error, psycopg.Error):
                raise sqlite3.DatabaseError(str(error)) from error
            raise

    def executemany(self, sql: str, parameters: Iterable[Any]):
        sql, _ = _postgres_sql(sql)
        try:
            cursor = self._connection.cursor()
            cursor.executemany(sql, parameters)
            return Cursor(cursor)
        except Exception as error:
            if psycopg and isinstance(error, psycopg.IntegrityError):
                raise sqlite3.IntegrityError(str(error)) from error
            if psycopg and isinstance(error, psycopg.Error):
                raise sqlite3.DatabaseError(str(error)) from error
            raise

    def executescript(self, sql: str):
        cursor = None
        for statement in sql.split(";"):
            if statement.strip():
                cursor = self.execute(statement)
        return cursor

    def commit(self):
        self._connection.commit()

    def rollback(self):
        self._connection.rollback()

    def close(self):
        self._connection.close()


def is_postgres(connection) -> bool:
    return isinstance(connection, Connection)


def connect_postgres(database_url: str) -> Connection:
    if psycopg is None:
        raise RuntimeError("Postgres support requires psycopg[binary]. Install the requirements.txt dependencies.")
    try:
        connection = psycopg.connect(
            database_url,
            sslmode="require",
            row_factory=tuple_row,
            connect_timeout=10,
            # Transaction poolers do not support named server-side prepared
            # statements; keep psycopg compatible with Supavisor pool mode.
            prepare_threshold=None,
        )
        return Connection(connection)
    except Exception as error:
        if isinstance(error, psycopg.Error):
            raise sqlite3.OperationalError(str(error)) from error
        raise


def column_names(connection, table: str) -> list[str]:
    if isinstance(connection, Connection):
        rows = connection.execute(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name=? ORDER BY ordinal_position",
            (table,),
        )
        return [row[0] for row in rows]
    return [row[1] for row in connection.execute(f"PRAGMA table_info({table})")]


def columns(connection, table: str) -> set[str]:
    return set(column_names(connection, table))
