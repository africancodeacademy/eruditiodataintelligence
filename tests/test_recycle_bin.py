import json
import sqlite3
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from fastapi import HTTPException

from backend import recycle_bin


class RecycleBinTests(unittest.TestCase):
    def setUp(self):
        self.conn=sqlite3.connect(':memory:')
        self.conn.row_factory=sqlite3.Row
        self.addCleanup(self.conn.close)
        self.now=datetime(2026,11,17,10,tzinfo=timezone.utc)
        clock=patch.object(recycle_bin,'now_utc',return_value=self.now)
        clock.start();self.addCleanup(clock.stop)
        with self.conn:
            self.conn.execute('''CREATE TABLE records(id INTEGER PRIMARY KEY AUTOINCREMENT,
                dataset_id TEXT, id_number TEXT, session_number TEXT, learner_name TEXT,
                province TEXT, raw_json TEXT, validation_status TEXT,
                UNIQUE(dataset_id,id_number,session_number))''')
            recycle_bin.initialize(self.conn)
            self.conn.executemany('INSERT INTO records VALUES(?,?,?,?,?,?,?,?)',[
                (1,'default','123','S1','Test learner','Free State',json.dumps({'custom':'Preserved'}),'rejected'),
                (2,'other','123','S1','Other learner','Gauteng','{}','validated')])

    def delete(self,record_id=1,dataset_id='default'):
        with self.conn:
            return recycle_bin.move_to_bin(self.conn,record_id,dataset_id)

    def test_delete_retains_full_record_for_thirty_days_and_excludes_live_counts(self):
        result=self.delete()
        self.assertEqual(result['status'],'recycled')
        self.assertEqual(datetime.fromisoformat(result['expires_at']),self.now+timedelta(days=30))
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM records WHERE dataset_id='default'").fetchone()[0],0)
        deleted=recycle_bin.list_records(self.conn,'default')
        self.assertEqual(len(deleted),1)
        self.assertEqual(deleted[0]['learner_name'],'Test learner')
        self.assertEqual(recycle_bin.list_records(self.conn,'other'),[])

    def test_restore_preserves_id_source_data_and_validation(self):
        original=dict(self.conn.execute('SELECT * FROM records WHERE id=1').fetchone())
        deleted=self.delete()
        with self.conn:
            restored=recycle_bin.restore(self.conn,deleted['recycle_id'],'default')
        self.assertEqual(restored['id'],1)
        self.assertEqual(dict(self.conn.execute('SELECT * FROM records WHERE id=1').fetchone()),original)
        self.assertEqual(recycle_bin.list_records(self.conn,'default'),[])

    def test_wrong_dataset_cannot_delete_or_restore(self):
        with self.assertRaises(HTTPException) as error:
            self.delete(dataset_id='other')
        self.assertEqual(error.exception.status_code,404)
        deleted=self.delete()
        with self.assertRaises(HTTPException) as error, self.conn:
            recycle_bin.restore(self.conn,deleted['recycle_id'],'other')
        self.assertEqual(error.exception.status_code,404)
        self.assertEqual(len(recycle_bin.list_records(self.conn,'default')),1)

    def test_expired_record_cannot_be_restored_and_is_purged(self):
        deleted=self.delete()
        with patch.object(recycle_bin,'now_utc',return_value=self.now+timedelta(days=30)):
            with self.assertRaises(HTTPException) as error, self.conn:
                recycle_bin.restore(self.conn,deleted['recycle_id'],'default')
            self.assertEqual(error.exception.status_code,404)
            with self.conn:
                self.assertEqual(recycle_bin.list_records(self.conn,'default'),[])
            self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM recycled_records').fetchone()[0],0)

    def test_can_restore_just_before_expiry(self):
        deleted=self.delete()
        with patch.object(recycle_bin,'now_utc',return_value=self.now+timedelta(days=30)-timedelta(seconds=1)),self.conn:
            self.assertEqual(recycle_bin.restore(self.conn,deleted['recycle_id'],'default')['status'],'restored')

    def test_duplicate_conflict_keeps_deleted_copy_and_never_overwrites(self):
        deleted=self.delete()
        with self.conn:
            self.conn.execute("INSERT INTO records(dataset_id,id_number,session_number,learner_name) VALUES('default','123','S1','New record')")
        with self.assertRaises(HTTPException) as error,self.conn:
            recycle_bin.restore(self.conn,deleted['recycle_id'],'default')
        self.assertEqual(error.exception.status_code,409)
        self.assertEqual(len(recycle_bin.list_records(self.conn,'default')),1)
        self.assertEqual(self.conn.execute("SELECT learner_name FROM records WHERE dataset_id='default'").fetchone()[0],'New record')

    def test_failed_delete_rolls_back_snapshot_and_preserves_record(self):
        with self.conn:
            self.conn.execute("CREATE TRIGGER reject_delete BEFORE DELETE ON records BEGIN SELECT RAISE(ABORT,'test failure'); END")
        with self.assertRaises(sqlite3.IntegrityError):
            self.delete()
        self.assertEqual(self.conn.execute('SELECT COUNT(*) FROM records WHERE id=1').fetchone()[0],1)
        self.assertEqual(recycle_bin.list_records(self.conn,'default'),[])


if __name__=='__main__':
    unittest.main()
