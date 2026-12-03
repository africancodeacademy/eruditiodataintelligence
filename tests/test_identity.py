import os
import asyncio
import sqlite3
import unittest
from contextlib import contextmanager
from datetime import date
from unittest.mock import patch

from fastapi import HTTPException
from backend.identity import derive_identity

os.environ["ERUDITIO_TESTING"] = "1"

from backend import main


def make_id(prefix):
    for digit in range(10):
        candidate=prefix+str(digit)
        total=0
        for index,char in enumerate(candidate):
            value=int(char)*(2 if index%2 else 1)
            total+=value//10+value%10
        if total%10==0:
            return candidate


class IdentityTests(unittest.TestCase):
    def test_custom_identifier_is_explicit(self):
        for value in ['0003138082329', '123', 'abc']:
            with self.subTest(value=value), self.assertRaises(HTTPException):
                main.apply_record_identity({}, value)
        values = {'id_type': 'custom', 'age': 25, 'gender': 'Male', 'learner_name': 'Max Johnson', 'date_of_birth': '2001-03-19', 'session_date': '2026-06-10'}
        main.apply_record_identity(values, '0103191006maj')
        self.assertEqual(values['id_number'], '0103191006maj')
        self.assertEqual(main.clean_id('0103191006maj'), '0103191006maj')
        with self.assertRaises(HTTPException):
            main.apply_record_identity(values, '0103191006max')
        self.assertGreaterEqual(values['age'], 25)
        self.assertEqual(values['gender'], 'Male')
        with self.assertRaises(HTTPException):
            main.apply_record_identity({'id_type': 'custom'}, '123')

    def test_age_gender_and_checksum(self):
        female=make_id('040221051808')
        male=make_id('040221551808')
        self.assertEqual(derive_identity(female,date(2026,2,20))['age'],21)
        self.assertEqual(derive_identity(female,date(2026,2,21))['age'],22)
        self.assertEqual(derive_identity(female,date(2026,2,21))['date_of_birth'],'2004-02-21')
        self.assertEqual(derive_identity(female,date(2026,2,21))['gender'],'Female')
        self.assertEqual(derive_identity(male,date(2026,2,21))['gender'],'Male')
        with self.assertRaisesRegex(ValueError,'checksum'):
            derive_identity(female[:-1]+str((int(female[-1])+1)%10),date(2026,2,21))

    def test_dates_citizenship_and_century(self):
        for prefix in ['040231051808','041301051808','040221051828','000229051808']:
            if prefix=='000229051808':
                self.assertEqual(derive_identity(make_id(prefix),date(2026,11,17))['age'],26)
            else:
                with self.subTest(prefix=prefix),self.assertRaises(ValueError):
                    derive_identity(make_id(prefix),date(2026,11,17))
        self.assertEqual(derive_identity(make_id('990101051808'),date(2026,11,17))['age'],27)
        for invalid in ['', '123','abc','0000000000000']:
            with self.subTest(invalid=invalid),self.assertRaises(ValueError):
                derive_identity(invalid,date(2026,11,17))

    def test_create_and_edit_override_manual_age_and_gender(self):
        conn=sqlite3.connect(':memory:');conn.row_factory=sqlite3.Row
        self.addCleanup(conn.close)
        conn.execute('''CREATE TABLE records(id INTEGER PRIMARY KEY AUTOINCREMENT,dataset_id TEXT,
            learner_name TEXT,id_number TEXT,date_of_birth TEXT,age INTEGER,gender TEXT,session_number TEXT,
            validation_status TEXT,validation_errors TEXT,import_id TEXT,raw_json TEXT)''')
        conn.execute('CREATE TABLE imports(id TEXT,dataset_id TEXT,created_at TEXT)')
        @contextmanager
        def db():
            with conn:
                yield conn
        female=make_id('040221051808');male=make_id('040221551808')
        with patch.object(main,'db',db),patch.object(main,'require_dataset',return_value={'id':'default'}):
            created=asyncio.run(main.create_record(dict(learner_name='Test',id_number=female,age=999,gender='Male'),dataset_id='default'))
            row=dict(conn.execute('SELECT * FROM records').fetchone())
            self.assertEqual(row['age'],derive_identity(female)['age'])
            self.assertEqual(row['gender'],'Female')
            asyncio.run(main.update_record(created['id'],dict(id_number=male,age=0,gender='Female'),dataset_id='default'))
            row=dict(conn.execute('SELECT * FROM records').fetchone())
            self.assertEqual(row['gender'],'Male')
            self.assertEqual(row['age'],derive_identity(male)['age'])
            with self.assertRaises(HTTPException) as error:
                asyncio.run(main.create_record(dict(id_number='123',age=50,gender='Female'),dataset_id='default'))
            self.assertEqual(error.exception.status_code,422)
            self.assertEqual(conn.execute('SELECT COUNT(*) FROM records').fetchone()[0],1)


if __name__=='__main__':
    unittest.main()
