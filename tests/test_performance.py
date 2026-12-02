import sqlite3
import unittest
from contextlib import contextmanager

from fastapi import FastAPI, HTTPException
from pydantic import ValidationError

from backend.performance import Plan, register


class PerformanceTests(unittest.TestCase):
    def setUp(self):
        connection = sqlite3.connect(':memory:')
        connection.row_factory = sqlite3.Row
        self.addCleanup(connection.close)

        @contextmanager
        def db():
            with connection:
                yield connection

        self.db = db
        with db() as conn:
            conn.execute('CREATE TABLE records(id INTEGER PRIMARY KEY,dataset_id TEXT,id_number TEXT,province TEXT,sector TEXT)')
            conn.executemany('INSERT INTO records(id,dataset_id,id_number,province,sector) VALUES(?,?,?,?,?)', [
                (1,'default','111','FS','Personal Banking'),
                (2,'default','111','FS','Personal Banking'),
                (3,'default','222','Gauteng North','Public Sector'),
                (4,'default','333','Gauteng','Public Sector'),
                (5,'other','444','Northern Cape','Public Sector')])

        with db() as conn:
            conn.execute('ALTER TABLE records ADD COLUMN session_date TEXT')
            conn.execute('ALTER TABLE records ADD COLUMN session_number TEXT')

        def require_dataset(dataset_id):
            if dataset_id not in ('default','other'):
                raise HTTPException(404, 'Dataset not found')
            return {'name': dataset_id}

        app = FastAPI()
        register(app, db, require_dataset)
        self.routes = {(r.path, method):r.endpoint for r in app.routes for method in r.methods}

    def call(self, path='/api/performance', method='GET', **kwargs):
        return self.routes[path,method](**kwargs)

    def plan(self, **changes):
        data = dict(target=6400,onboarded=6400,period_start='2026-11-17',targets=[],pipeline=[],region_mapping={})
        data.update(changes)
        return Plan(**data)

    def test_existing_records_count_matches_records_tab_and_is_dataset_scoped(self):
        report = self.call(dataset_id='default')
        self.assertEqual(report['uploaded'],4)
        self.assertEqual(sum(r['uploaded'] for r in report['regions']),4)
        self.assertEqual(report['upload_percent'],100)
        self.assertEqual(report['target'],report['onboarded'])
        self.assertEqual(self.call(dataset_id='other')['uploaded'],1)
        self.assertEqual(next(r for r in report['regions'] if r['region']=='GP North')['uploaded'],1)
        self.assertEqual(next(r for r in report['regions'] if r['region']=='Gauteng')['uploaded'],1)

    def test_plan_persists_breakdown_mapping_and_pipeline(self):
        plan = self.plan(targets=[dict(region='GP North',sector='Public Sector',target=5,onboarded=4)],
                         region_mapping={'Gauteng':'GP North'},
                         pipeline=[dict(date='2026-11-25',region='GP North',sector='Public Sector',students=2)])
        self.call(method='PUT', payload=plan, dataset_id='default')
        report = self.call(dataset_id='default')
        self.assertEqual(report['remaining'],6396)
        self.assertEqual(report['period_end'],'2026-11-30')
        self.assertEqual(report['pipeline_total'],0)
        north = next(r for r in report['regions'] if r['region']=='GP North')
        self.assertEqual(north['uploaded'],2)
        self.assertEqual(north['outstanding'],3)
        self.assertEqual(north['upload_backlog'],3)
        self.assertEqual(north['onboarded'],2)
        self.assertEqual(self.call(dataset_id='other')['onboarded'],1)

    def test_example_3400_of_6400(self):
        with self.db() as conn:
            conn.execute('DELETE FROM records')
            conn.executemany('INSERT INTO records(id,dataset_id,id_number,province,sector) VALUES(?,?,?,?,?)',[(i,'default',str(i),'FS','Personal Banking') for i in range(1,3401)])
        report=self.call(method='PUT',payload=self.plan(),dataset_id='default')
        self.assertEqual(report['uploaded'],3400)
        self.assertEqual(report['remaining'],3000)
        self.assertEqual(report['upload_percent'],53.1)
        self.assertEqual(report['variance'],-3000)

    def test_snapshot_is_frozen_and_dataset_scoped(self):
        self.call(method='PUT',payload=self.plan(),dataset_id='default')
        saved=self.call('/api/performance/reports','POST',dataset_id='default')
        self.call(method='PUT',payload=self.plan(onboarded=7000),dataset_id='default')
        with self.db() as conn:
            conn.execute("DELETE FROM records WHERE dataset_id='default'")
        report=self.call('/api/performance/reports/{report_id}',report_id=saved['id'],dataset_id='default')
        self.assertEqual(report['uploaded'],4)
        self.assertEqual(report['onboarded'],4)
        self.assertEqual(self.call(dataset_id='default')['uploaded'],0)
        self.assertEqual(len(self.call(dataset_id='default')['history']),1)
        with self.assertRaises(HTTPException):
            self.call('/api/performance/reports/{report_id}',report_id=saved['id'],dataset_id='other')

    def test_onboarding_and_sessions_are_derived_and_ignore_manual_counts(self):
        with self.db() as conn:
            conn.execute("UPDATE records SET session_date='2099-01-01', session_number='S1' WHERE dataset_id='default'")
        report=self.call(method='PUT',payload=self.plan(onboarded=9999,
            targets=[dict(region='Free State',sector='Personal Banking',target=10,onboarded=999)],
            pipeline=[dict(date='2099-01-02',region='Fake',sector='Fake',students=500)]),dataset_id='default')
        self.assertEqual(report['onboarded'],4)
        self.assertEqual(report['pipeline_total'],4)
        self.assertEqual(sum(s['students'] for s in report['sessions']),4)
        self.assertEqual(len(report['sessions']),3)
        fs=next(r for r in report['regions'] if r['region']=='Free State')
        self.assertEqual(fs['onboarded'],2)
        self.assertEqual(fs['target'],10)
        self.assertNotIn('Fake',report['available_regions'])
        with self.db() as conn:
            conn.execute("DELETE FROM records WHERE id=1")
        updated=self.call(dataset_id='default')
        self.assertEqual(updated['onboarded'],3)
        self.assertEqual(updated['pipeline_total'],3)

    def test_validation(self):
        for changes in [dict(target=-1),dict(target=1.5),dict(period_start='bad'),
                        dict(region_mapping={'Gauteng':' '}),
                        dict(targets=[dict(region='FS',sector='Public Sector',target=6401)]),
                        dict(targets=[dict(region='FS',sector='Public Sector'),dict(region='Free State',sector='Public Sector')])]:
            with self.subTest(changes=changes), self.assertRaises(ValidationError):
                self.plan(**changes)

    def test_regions_sectors_and_pipeline_come_only_from_selected_dataset(self):
        self.call(method='PUT',payload=self.plan(
            targets=[dict(region='Western Cape',sector='Education',target=20,onboarded=12)],
            pipeline=[dict(date='2026-12-01',region='Eastern Cape',sector='Healthcare',students=7)],
            region_mapping={'Northern Cape':'Local Region'}),dataset_id='other')
        other=self.call(dataset_id='other')
        self.assertEqual(other['available_regions'],['Local Region'])
        self.assertEqual(other['available_sectors'],['Public Sector'])
        self.assertEqual({r['region'] for r in other['regions']},set(other['available_regions']))
        default=self.call(dataset_id='default')
        self.assertNotIn('Western Cape',default['available_regions'])
        self.assertNotIn('Education',default['available_sectors'])
        self.assertEqual(default['pipeline_total'],0)
        self.assertEqual(default['region_mapping'],{})
        self.assertTrue(all(t['target']==t['onboarded'] for t in default['targets']))

    def test_sector_targets_default_to_onboarded_but_preserve_manual_targets(self):
        initial=self.call(dataset_id='default')
        self.assertTrue(all(t['target']==t['onboarded'] for t in initial['targets']))
        self.call(method='PUT',payload=self.plan(targets=[dict(
            region='Free State',sector='Personal Banking',target=450)]),dataset_id='default')
        updated=self.call(dataset_id='default')
        banking=next(t for t in updated['targets'] if t['region']=='Free State')
        self.assertEqual(banking['target'],450)
        self.assertEqual(banking['onboarded'],2)
        self.assertTrue(all(t['target']==t['onboarded'] for t in updated['targets'] if t['region']!='Free State'))

    def test_empty_dataset_does_not_show_reference_regions_or_sectors(self):
        with self.db() as conn:
            conn.execute("DELETE FROM records WHERE dataset_id='other'")
        other=self.call(dataset_id='other')
        self.assertEqual(other['regions'],[])
        self.assertEqual(other['available_regions'],[])
        self.assertEqual(other['available_sectors'],[])


if __name__ == '__main__':
    unittest.main()
