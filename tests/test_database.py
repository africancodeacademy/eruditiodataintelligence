import unittest
from unittest.mock import Mock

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
