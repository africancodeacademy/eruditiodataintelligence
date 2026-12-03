import os
import unittest
from unittest.mock import Mock, patch

os.environ["ERUDITIO_TESTING"] = "1"

from backend import main
from backend.database import Connection


class BatchWriteTests(unittest.TestCase):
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
