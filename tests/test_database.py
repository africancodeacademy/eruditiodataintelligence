import os
import sqlite3
import unittest
from unittest.mock import Mock, patch

os.environ["ERUDITIO_TESTING"] = "1"

from backend import main
from backend.database import Connection


class BatchWriteTests(unittest.TestCase):
    def test_import_batches_preserve_duplicates_and_rollback(self):
        conn = sqlite3.connect(":memory:")
        self.addCleanup(conn.close)
        conn.execute("CREATE TABLE records (id INTEGER PRIMARY KEY, import_id TEXT, key TEXT UNIQUE, raw_json TEXT)")
        conn.execute("INSERT INTO records(import_id,key,raw_json) VALUES ('old','existing','existing')")
        conn.commit()
        statements = []
        conn.set_trace_callback(statements.append)
        items = [{"key": str(i), "raw_json": str(i)} for i in range(1000)]
        items += [dict(items[0]), {"key": "existing", "raw_json": "changed"}]
        duplicates = main.insert_import_records(conn, "new", items)
        self.assertEqual(duplicates, items[-2:])
        self.assertEqual(conn.execute("SELECT COUNT(*) FROM records").fetchone()[0], 1001)
        inserts = [sql for sql in statements if sql.startswith("INSERT INTO records")]
        self.assertLess(len(inserts), 10)
        conn.rollback()
        self.assertEqual(conn.execute("SELECT COUNT(*) FROM records").fetchone()[0], 1)

    def test_postgres_import_batches_use_multiple_values_and_returning(self):
        raw = Mock()
        raw.execute.return_value.description = None
        raw.execute.return_value.rowcount = 250
        raw.execute.return_value.fetchall.return_value = [(str(i),) for i in range(250)]
        items = [{"raw_json": str(i)} for i in range(250)]
        self.assertEqual(main.insert_import_records(Connection(raw), "job", items), [])
        raw.execute.assert_called_once()
        sql, params = raw.execute.call_args.args
        self.assertEqual(sql.count("(%s,%s)"), 250)
        self.assertTrue(sql.endswith("ON CONFLICT DO NOTHING RETURNING raw_json"))
        self.assertEqual(len(params), 500)

    def test_batch_write_uses_psycopg_cursor_and_preserves_rowcount(self):
        # Psycopg exposes executemany on cursors, not connections, and returns None.
        raw = Mock(spec=["cursor"])
        cursor = raw.cursor.return_value
        cursor.executemany.return_value = None
        cursor.rowcount = 2
        cursor.description = None
        rows = [{"message": "Missing province"}, {"message": "Duplicate"}]
        result = Connection(raw).executemany(
            "INSERT INTO errors(message) VALUES (:message)", rows
        )
        cursor.executemany.assert_called_once_with(
            "INSERT INTO errors(message) VALUES (%(message)s)", rows
        )
        self.assertEqual(result.rowcount, 2)

    def test_import_progress_nullable_total_is_typed_for_postgres(self):
        class RawConnection:
            def __init__(self):
                self.calls = []

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def execute(self, sql, params):
                self.calls.append((sql, params))
                cursor = Mock()
                cursor.description = None
                cursor.rowcount = 1
                return cursor

        raw = RawConnection()
        with patch.object(main, "db", return_value=Connection(raw)):
            main.set_import_progress("job-1", "uploading")

        sql, params = raw.calls[0]
        self.assertIn("COALESCE(CAST(%s AS INTEGER),total_rows)", sql)
        self.assertNotIn("%s IS NULL", sql)
        self.assertEqual(params, ("uploading", 0, None, "job-1"))
