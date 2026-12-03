import os
import sqlite3
import unittest
from contextlib import contextmanager
from unittest.mock import patch

os.environ["ERUDITIO_TESTING"] = "1"

from backend import main


class LocationTests(unittest.TestCase):
    def setUp(self):
        self.conn=sqlite3.connect(':memory:');self.conn.row_factory=sqlite3.Row
        self.addCleanup(self.conn.close)
        self.conn.execute('CREATE TABLE records(dataset_id TEXT,province TEXT,municipality TEXT,village_town TEXT,venue TEXT)')
        self.conn.execute('CREATE TABLE datasets(id TEXT,name TEXT)')
        self.conn.executemany('INSERT INTO datasets VALUES(?,?)',[('default','Test'),('other','Other')])
        @contextmanager
        def db():
            with self.conn:
                yield self.conn
        database=patch.object(main,'db',db);database.start();self.addCleanup(database.stop)

    def test_locations_are_distinct_dataset_scoped_and_require_province(self):
        self.conn.executemany('INSERT INTO records VALUES(?,?,?,?,?)',[
            ('default','Free State','M1','Town1','Venue1'),
            ('default','Free State','M1','Town1','Venue1'),
            ('default','Gauteng','M2','Town2','Venue2'),
            ('default','','Orphan','Orphan','Orphan'),
            ('other','Free State','Other municipality','Other town','Other venue')])
        result=main.dataset_locations('default')
        self.assertEqual(len(result),2)
        self.assertEqual({r['venue'] for r in result},{'Venue1','Venue2'})
        self.assertEqual(main.dataset_locations('other')[0]['venue'],'Other venue')

    def test_choices_include_locations_beyond_dashboard_preview(self):
        self.conn.executemany('INSERT INTO records VALUES(?,?,?,?,?)',[
            ('default','Free State','M1','Town1',f'Venue {i}') for i in range(5001)])
        result=main.dataset_locations('default')
        self.assertEqual(len(result),5001)
        self.assertIn('Venue 5000',{r['venue'] for r in result})


if __name__=='__main__':
    unittest.main()
