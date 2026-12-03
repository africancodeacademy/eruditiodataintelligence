import os
import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch

os.environ["ERUDITIO_TESTING"] = "1"

from backend import main


class RecordBrowsingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        path = Path(self.temp.name) / "records.db"
        with closing(sqlite3.connect(path)) as conn:
            conn.execute(
                "CREATE TABLE records (id INTEGER PRIMARY KEY, record_number TEXT, "
                "learner_name TEXT, province TEXT, sector TEXT, venue TEXT, raw_json TEXT, dataset_id TEXT DEFAULT 'default')"
            )
            conn.execute("CREATE TABLE datasets (id TEXT PRIMARY KEY, name TEXT, created_at TEXT)")
            conn.execute("INSERT INTO datasets VALUES ('default','Test','2026-01-01')")
            conn.executemany(
                "INSERT INTO records(id,record_number,learner_name,province,sector,venue,raw_json) VALUES (?,?,?,?,?,?,?)",
                [
                    (
                        i, str(i), "Same name", "Test province", "Test sector", "Test venue",
                        json.dumps({"id": -1, "learner_name": "Original name", "extra_field": "Source value"}),
                    )
                    for i in range(1, 5103)
                ],
            )
            conn.commit()

        def test_db():
            connection = sqlite3.connect(path)
            connection.row_factory = sqlite3.Row
            return closing(connection)

        self.db_patch = patch.object(main, "db", test_db)
        self.db_patch.start()
        self.addCleanup(self.db_patch.stop)

    def test_browsing_reaches_every_record_beyond_5000(self):
        rows = []
        for offset in range(0, 6000, 1000):
            batch = main.records(limit=1000, offset=offset)
            rows.extend(batch)
            if len(batch) < 1000:
                break
        self.assertEqual([row["id"] for row in rows], list(range(1, 5103)))
        self.assertEqual(main.records(limit=50, offset=5102), [])

    def test_stored_identity_and_edited_values_override_workbook_values(self):
        row = main.records(limit=1, offset=0)[0]
        self.assertEqual(row["id"], 1)
        self.assertEqual(row["learner_name"], "Same name")
        self.assertEqual(row["extra_field"], "Source value")

    def test_search_remains_paginated(self):
        rows = main.records(limit=50, search="Original name", offset=50)
        self.assertEqual([row["id"] for row in rows], list(range(51, 101)))
        self.assertEqual(main.records(limit=50, search="No match", offset=0), [])


if __name__ == "__main__":
    unittest.main()
