import asyncio
import csv
import hashlib
import io
import json
import os
import sqlite3
import tempfile
import threading
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch

import pandas as pd
from fastapi import BackgroundTasks, HTTPException, UploadFile

os.environ["ERUDITIO_TESTING"] = "1"

from backend import main


class DatasetTests(unittest.TestCase):
    def test_cleanup_preview_does_not_write_until_applied(self):
        self.upload(self.other)
        with main.db() as conn:
            conn.execute("UPDATE records SET learner_name='  Test   Learner  ',gender='female' WHERE dataset_id=?", (self.other,))
        preview = main.preview_record_cleanup(self.other)
        self.assertEqual(preview['records_changed'], 1)
        self.assertEqual(preview['fields']['learner_name'], 1)
        self.assertEqual(preview['examples'][0]['changes'][0]['after'], 'Test Learner')
        with main.db() as conn:
            self.assertEqual(conn.execute("SELECT learner_name FROM records WHERE dataset_id=?", (self.other,)).fetchone()[0], '  Test   Learner  ')
        result = main.clean_existing_records(self.other)
        self.assertEqual(result['records_changed'], 1)
        self.assertEqual(self.rows(self.other)[0]['learner_name'], 'Test Learner')
        self.assertEqual(self.rows(self.other)[0]['gender'], 'Female')
        self.assertEqual(main.preview_record_cleanup(self.other)['records_changed'], 0)

    def test_mojibake_text_is_repaired(self):
        value = (
            "Z" + chr(0xe2) + chr(0x80) + chr(0x94)
            + "Free State " + chr(0xc2) + chr(0xb7)
            + " U" + chr(0xe2) + chr(0x80) + chr(0x99) + "rban"
        )
        repaired = main.clean_text(value)
        self.assertEqual(
            repaired,
            "Z" + chr(0x2014) + "Free State " + chr(0xb7)
            + " U" + chr(0x2019) + "rban",
        )

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        path = root / "test.db"

        @contextmanager
        def test_db():
            conn = sqlite3.connect(path)
            conn.row_factory = sqlite3.Row
            try:
                with conn:
                    yield conn
            finally:
                conn.close()

        for item in (patch.object(main, "db", test_db), patch.object(main, "UPLOAD_DIR", root)):
            item.start()
            self.addCleanup(item.stop)
        main.init_db()
        # Existing-dataset scenarios use an explicit fixture; startup creates none.
        with main.db() as conn:
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM datasets").fetchone()[0], 0)
            conn.execute("INSERT INTO datasets VALUES ('default','Financial Education Trainning','2026-01-01')")
        self.other = main.create_dataset(main.DatasetCreate(name="Other programme"))["id"]

    def workbook(self, custom=False):
        values = {
            "learner_name": ["Test Learner"], "learner_surname": ["Surname"],
            "id_number": ["0402210518088"], "session_date": ["2026-01-01"],
            "province": ["Test Province"], "session_number": ["S1"], "sector": ["Banking"],
            "post_assessment_percent": ["93.75%"], "extra_notes": ["Retained"],
        }
        mapping = {}
        if custom:
            renames = {"learner_name": "Participant", "id_number": "Identity",
                       "session_date": "Training day", "province": "Region"}
            values = {renames.get(key, key): value for key, value in values.items()}
            mapping = {source: target for target, source in renames.items()}
        stream = io.BytesIO()
        pd.DataFrame(values).to_excel(stream, index=False)
        return stream.getvalue(), mapping

    def upload(self, dataset_id, custom=False, filename="test.xlsx"):
        payload, mapping = self.workbook(custom)

        async def run():
            tasks = BackgroundTasks()
            response = await main.upload(tasks, UploadFile(filename=filename, file=io.BytesIO(payload)),
                                         dataset_id, json.dumps(mapping))
            await tasks()
            return response

        return asyncio.run(run())

    def rows(self, dataset_id):
        return main.records(limit=5000, offset=0, dataset_id=dataset_id)

    def test_import_mapping_and_identical_workbooks_are_isolated(self):
        first = self.upload("default")
        second = self.upload(self.other)
        self.assertNotEqual(first["id"], second["id"])
        self.assertEqual(len(self.rows("default")), 1)
        self.assertEqual(len(self.rows(self.other)), 1)
        self.assertEqual(main.stats(self.other)["records"], 1)
        self.assertEqual(len(main.imports(self.other)), 1)
        self.assertEqual(self.rows(self.other)[0]["learner_surname"], "Surname")
        report_stats = main.stats(self.other)
        self.assertEqual(report_stats["sector_counts"], [{"category": "Banking", "count": 1}])
        self.assertEqual(report_stats["assessment_aggregates"]["post_assessment_percent"]["average_percent"], 93.75)
        self.assertEqual(report_stats["assessment_aggregates"]["post_assessment_percent"]["record_count"], 1)
        mapped = main.create_dataset(main.DatasetCreate(name="Custom columns"))["id"]
        response = self.upload(mapped, custom=True)
        self.assertEqual(main.import_detail(response["id"], mapped)["status"], "completed")
        row = self.rows(mapped)[0]
        self.assertEqual(row["province"], "Test Province")
        self.assertEqual(row["extra_notes"], "Retained")
        self.assertEqual(row["learner_name"], "Test Learner")

    def test_import_uses_database_fields_from_supplied_template(self):
        values = {
            "NO": [1],
            "SUPPLIER_NAME": ["Eruditio"],
            "DATE": ["09/04/2026"],
            "REGISTER_NUMBER": [1],
            "SESSION_NR": ["FS-PB-001"],
            "FILE_CODE": ["FS-PB-001"],
            "FACILITATOR_NAME": ["Dimpho"],
            "FACILITATOR_SURNAME": ["Machakela"],
            "VENUE": ["CWP Kronstad"],
            "PROVINCE": ["Free State"],
            "MUNICIPALITY": ["Fezile Dabi District Municipality"],
            "VILLAGE_TOWN": ["Bultfontein"],
            "URBAN_RURAL": ["Rural"],
            "LEARNER_NAME": ["Botumelo"],
            "LEARNER_SURNAME": ["Mahlatsi"],
            "ID_NUMBER": ["0606110720887"],
            "DATE_OF_BIRTH": ["06/11/2007"],
            "AGE": [19],
            "GENDER": ["Female"],
            "ETHNIC_GROUP": ["African"],
            "CONTACT_NUMBER": ["0797124931"],
            "BANK_ACC": ["Yes"],
            "INCOME_PER_MONTH": ["Zero to R20,833 per month"],
            "EMPLOYMENT_STATUS": ["Unemployed"],
            "PRE_ASSESSMENT": [9.5],
            "PRE": ["56%"],
            "POST_ASSESSMENT": [14],
            "POST": ["14%"],
            "OVERALL_IMPRESSION": [8],
            "IMPRESSION": ["100%"],
            "SHEETS_MATCHING_REGISTER": ["Yes"],
            "SECTOR": ["Personal Banking"],
        }
        stream = io.BytesIO()
        pd.DataFrame(values).to_excel(stream, index=False)
        payload = stream.getvalue()

        async def run():
            tasks = BackgroundTasks()
            result = await main.upload(
                tasks,
                UploadFile(filename="template.xlsx", file=io.BytesIO(payload)),
                self.other,
                "{}",
            )
            await tasks()
            return result

        imported = asyncio.run(run())
        self.assertEqual(main.import_detail(imported["id"], self.other)["status"], "completed")
        row = self.rows(self.other)[0]
        expected = {
            "record_number": "1",
            "supplier_name": "Eruditio",
            "session_date": "2026-04-09",
            "register_number": "1",
            "session_number": "FS-PB-001",
            "file_code": "FS-PB-001",
            "facilitator_name": "Dimpho",
            "facilitator_surname": "Machakela",
            "venue": "CWP Kronstad",
            "province": "Free State",
            "municipality": "Fezile Dabi District Municipality",
            "village_town": "Bultfontein",
            "urban_rural": "Rural",
            "learner_name": "Botumelo",
            "learner_surname": "Mahlatsi",
            "id_number": "0606110720887",
            "date_of_birth": "2007-11-06",
            "age": 19,
            "gender": "Female",
            "ethnic_group": "African",
            "contact_number": "0797124931",
            "bank_account": "Yes",
            "income_band": "Zero to R20,833 per month",
            "employment_status": "Unemployed",
            "pre_assessment": 9.5,
            "pre_assessment_percent": 56.0,
            "post_assessment": 14.0,
            "post_assessment_percent": 14.0,
            "overall_impression": 8.0,
            "overall_impression_percent": 100.0,
            "register_match": "Yes",
            "sector": "Personal Banking",
        }
        for field, value in expected.items():
            with self.subTest(field=field):
                self.assertEqual(row[field], value)

    def test_consolidated_workbook_headings_percentages_and_sparse_rows(self):
        from openpyxl import Workbook

        headers = [
            "NO", "SUPPLIER_NAME", "DATE", "REGISTER_NUMBER", "SESSION_NR", "FILE_CODE",
            "FACILITATOR_NAME_SURNAME", "VENUE", "PROVINCE", "MUNICIPALITY", "VILLAGE/TOWN",
            "URBAN/RURAL", "LEARNER_NAME_SURNAME", "ID_Number", "DATE_OF_BIRTH", "AGE",
            "GENDER", "ETHNIC_GROUP", "CONTACT_NUMBER", "BANK_ACC",
            "Income per month\nZero_to_0R20,833_per_month_More_than_R20,833_per_month",
            "Employment_Status", "PRE_ASSESSMENT", "Percent", "POST_ASSESSMENT", "Percent",
            "Overall _Impression", "Percent", "SHEETS_MATCHING_REGISTER", "Sectors ",
            "Section_1_(out of 25)", " Section_2_(out of 4)", "Section_2.4_Debt", "Section_3_(out of 25)",
        ]
        values = [
            1, "Eruditio", "09/04/2026", 1, "FS-PB-001", "FS-PB-001", "Anne Marie Jones",
            "Test venue", "Free State", "Test municipality", "Test town", "Rural", "Mary Jane Smith",
            "0402210518088", "2004-02-21", 22, "Female", "African", "0791234567", "Yes",
            "Zero to R20833 per month", "Employed-Full time", 9, .5625, 14, .875, 5, 1, 1,
            "Personal Banking", 21, 1, "N/A", 11,
        ]
        workbook = Workbook()
        sheet = workbook.active
        sheet.append(headers)
        sheet.append(values)
        for position in (24, 26, 28):
            sheet.cell(2, position).number_format = "0.00%"
        # A later row uses ordinary numbers, which must not be scaled.
        for position, value in enumerate(values, 1):
            sheet.cell(1223, position, value)
        sheet.cell(1223, 1, 2)
        sheet.cell(1223, 14, "0309100627087")
        sheet.cell(1223, 24, 56.25)
        sheet.cell(1223, 26, 87.5)
        sheet.cell(1223, 28, 100)
        sheet.cell(1224, 13, "   ")
        # A rejected row must still report its actual Excel row number.
        sheet.cell(1225, 13, "Missing required fields")
        sheet.cell(1048560, 63).number_format = "0.00"
        stream = io.BytesIO()
        workbook.save(stream)
        payload = stream.getvalue()
        preview = asyncio.run(main.preview_import(UploadFile(filename="consolidated.xlsx", file=io.BytesIO(payload))))
        expected = {
            "FACILITATOR_NAME_SURNAME": "facilitator_name", "LEARNER_NAME_SURNAME": "learner_name",
            headers[20]: "income_band", "Percent": "pre_assessment_percent",
            "Percent.1": "post_assessment_percent", "Percent.2": "overall_impression_percent",
        }
        for source, target in expected.items():
            self.assertEqual(preview["suggested"][source], target)
        main.validate_mapping(preview["columns"], preview["suggested"])

        async def run():
            tasks = BackgroundTasks()
            result = await main.upload(tasks, UploadFile(filename="consolidated.xlsx", file=io.BytesIO(payload)),
                                       self.other, json.dumps(preview["suggested"]))
            await tasks()
            return result

        imported = asyncio.run(run())
        detail = main.import_detail(imported["id"], self.other)
        self.assertEqual(detail["status"], "completed")
        self.assertEqual((detail["total_rows"], detail["processed_rows"], detail["rejected_rows"]), (3, 3, 1))
        rows = [row for row in self.rows(self.other) if row["validation_status"] != "rejected"]
        self.assertEqual(len(rows), 2)
        for row in rows:
            self.assertEqual((row["learner_name"], row["learner_surname"]), ("Mary Jane", "Smith"))
            self.assertEqual((row["facilitator_name"], row["facilitator_surname"]), ("Anne Marie", "Jones"))
            self.assertEqual(row["income_band"], "Zero to R20,833 per month")
            self.assertEqual([row[field] for field in ("pre_assessment_percent", "post_assessment_percent", "overall_impression_percent")],
                             [56.25, 87.5, 100])
            self.assertEqual(row["section_1_out_of_25"], 21)
            self.assertEqual(row["section_3_out_of_25"], 11)
        self.assertEqual(json.loads(rows[0]["raw_json"])["post_assessment_percent"], .875)
        with main.db() as conn:
            errors = conn.execute("SELECT row_number FROM errors WHERE import_id=?", (imported["id"],)).fetchall()
        self.assertTrue(errors)
        self.assertEqual({row[0] for row in errors}, {1225})

    def test_clear_import_history_preserves_records_and_active_imports(self):
        completed = self.upload("default")
        other_dataset_import = self.upload(self.other)
        with main.db() as conn:
            conn.execute(
                "INSERT INTO imports(id,filename,file_hash,status,created_at,dataset_id) "
                "VALUES (?,?,?,?,?,?)",
                ("failed-history", "failed.xlsx", "failed-history-hash", "failed",
                 "2026-01-02T00:00:00+00:00", "default"),
            )
            conn.execute(
                "INSERT INTO imports(id,filename,file_hash,status,created_at,dataset_id) "
                "VALUES (?,?,?,?,?,?)",
                ("active-history", "active.xlsx", "active-history-hash", "processing",
                 "2026-01-03T00:00:00+00:00", "default"),
            )
            conn.executemany(
                "INSERT INTO errors(import_id,row_number,field,message) VALUES (?,?,?,?)",
                [(completed["id"], 2, "province", "Invalid province"),
                 ("failed-history", 3, "session_date", "Invalid date")],
            )

        with patch.object(main.object_storage, "ENABLED", False):
            result = main.clear_import_history(dataset_id="default", request=None)

        self.assertEqual(result, {"status": "cleared", "deleted_imports": 2})
        records = self.rows("default")
        self.assertEqual(len(records), 1)
        self.assertIsNone(records[0]["import_id"])
        self.assertEqual([item["id"] for item in main.imports("default")], ["active-history"])
        self.assertEqual(main.errors(dataset_id="default"), [])
        self.assertEqual([item["id"] for item in main.imports(self.other)], [other_dataset_import["id"]])

    def test_clear_import_history_is_admin_only(self):
        self.upload("default")
        with patch.object(main, "request_user", return_value={"role": "data_capturer"}):
            with self.assertRaises(HTTPException) as error:
                main.clear_import_history(dataset_id="default", request=None)
        self.assertEqual(error.exception.status_code, 403)
        self.assertEqual(len(main.imports("default")), 1)

    def test_cancel_pending_and_orphaned_imports_preserves_records(self):
        self.upload("default")
        with main.db() as conn:
            conn.executemany(
                "INSERT INTO imports(id,filename,file_hash,status,created_at,dataset_id,progress_phase) "
                "VALUES (?,?,?,?,?,?,?)",
                [
                    ("uploading-job", "uploading.xlsx", "uploading-hash", "uploading",
                     "2026-01-02T00:00:00+00:00", "default", "uploading"),
                    ("queued-job", "queued.xlsx", "queued-hash", "queued",
                     "2026-01-03T00:00:00+00:00", "default", "queued"),
                    ("orphaned-job", "orphaned.xlsx", "orphaned-hash", "processing",
                     "2026-01-04T00:00:00+00:00", "default", "reading"),
                ],
            )

        with patch.object(main.object_storage, "ENABLED", False):
            for import_id in ("uploading-job", "queued-job", "orphaned-job"):
                result = main.cancel_import(import_id, "default")
                self.assertEqual(result["status"], "cancelled")

        self.assertEqual(len(self.rows("default")), 1)
        self.assertTrue(all(main.import_detail(import_id)["status"] == "cancelled"
                            for import_id in ("uploading-job", "queued-job", "orphaned-job")))

    def test_cancel_does_not_interrupt_a_leased_or_restarting_worker(self):
        with main.db() as conn:
            conn.executemany(
                "INSERT INTO imports(id,filename,file_hash,status,created_at,dataset_id,worker_lock_until) "
                "VALUES (?,?,?,?,?,?,?)",
                [
                    ("leased-job", "leased.xlsx", "leased-hash", "processing",
                     "2026-01-02T00:00:00+00:00", "default", "2999-01-01T00:00:00+00:00"),
                    ("expired-job", "expired.xlsx", "expired-hash", "processing",
                     "2026-01-03T00:00:00+00:00", "default", "2000-01-01T00:00:00+00:00"),
                ],
            )
        for import_id in ("leased-job", "expired-job"):
            with self.assertRaises(HTTPException) as error:
                main.cancel_import(import_id, "default")
            self.assertEqual(error.exception.status_code, 409)
            self.assertEqual(main.import_detail(import_id)["status"], "processing")

    def test_no_cross_dataset_reads_writes_or_import_actions(self):
        response = self.upload("default")
        row_id = self.rows("default")[0]["id"]
        calls = [
            lambda: main.import_detail(response["id"], self.other),
            lambda: main.cancel_import(response["id"], self.other),
            lambda: main.import_errors(response["id"], self.other),
            lambda: main.error_csv(response["id"], self.other),
            lambda: main.delete_record(row_id, self.other),
            lambda: asyncio.run(main.update_record(row_id, {"province": "Wrong"}, self.other)),
        ]
        for call in calls:
            with self.assertRaises(HTTPException) as error:
                call()
            self.assertEqual(error.exception.status_code, 404)
        self.assertEqual(main.powerbi_records(self.other), [])
        self.assertEqual(main.errors(dataset_id=self.other), [])
        self.assertEqual(main.clean_existing_records(self.other)["records_checked"], 0)
        self.assertEqual(main.delete_current_import(self.other)["status"], "empty")
        self.assertEqual(main.cancel_latest_import(self.other)["status"], "idle")
        self.assertEqual(self.rows("default")[0]["province"], "Test Province")

    def test_reset_preserves_other_dataset_and_cancels_pending_work(self):
        first = self.upload("default")
        self.upload(self.other)
        flag = threading.Event()
        main.CANCEL_FLAGS[first["id"]] = flag
        try:
            main.reset_local_data("default")
            self.assertTrue(flag.is_set())
            self.assertEqual(self.rows("default"), [])
            self.assertEqual(main.imports("default"), [])
            self.assertEqual(len(self.rows(self.other)), 1)
            self.assertEqual({item['id'] for item in main.datasets()}, {'default', self.other})
            # Reset clears records; deleting the dataset is a separate action.
            with main.db() as conn:
                self.assertIsNotNone(conn.execute("SELECT id FROM datasets WHERE id='default'").fetchone())
        finally:
            main.CANCEL_FLAGS.pop(first["id"], None)

    def test_deleted_default_dataset_stays_deleted_after_startup(self):
        self.upload("default")
        self.upload(self.other)
        self.assertEqual(main.delete_dataset("default")["status"], "deleted")
        main.init_db()
        main.init_db()
        self.assertEqual([dataset["id"] for dataset in main.datasets()], [self.other])
        with main.db() as conn:
            self.assertIsNone(conn.execute("SELECT id FROM datasets WHERE id='default'").fetchone())
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM records WHERE dataset_id='default'").fetchone()[0], 0)
        self.assertEqual(len(self.rows(self.other)), 1)

    def test_dataset_deletion_clears_assignments_and_pending_imports(self):
        uploaded = self.upload(self.other)
        flag = threading.Event()
        main.CANCEL_FLAGS[uploaded["id"]] = flag
        self.addCleanup(main.CANCEL_FLAGS.pop, uploaded["id"], None)
        with main.db() as conn:
            user = conn.execute(
                "INSERT INTO users(email,password_hash,display_name,role,assigned_dataset_id,created_at) "
                "VALUES ('delete-test@example.test','unused','Test capturer','data_capturer',?,'2026-12-08')",
                (self.other,),
            ).lastrowid
            conn.execute("INSERT INTO user_datasets(user_id,dataset_id) VALUES (?,?)", (user, self.other))
            conn.execute("INSERT INTO user_datasets(user_id,dataset_id) VALUES (?,?)", (user, "default"))
            conn.execute("INSERT INTO errors(import_id,row_number,field,message) VALUES (?,2,'id_number','test')", (uploaded["id"],))
        main.delete_dataset(self.other)
        self.assertTrue(flag.is_set())
        main.init_db()
        with main.db() as conn:
            self.assertIsNone(conn.execute("SELECT id FROM datasets WHERE id=?", (self.other,)).fetchone())
            self.assertIsNone(conn.execute("SELECT assigned_dataset_id FROM users WHERE id=?", (user,)).fetchone()[0])
            self.assertEqual([row[0] for row in conn.execute("SELECT dataset_id FROM user_datasets WHERE user_id=?", (user,))], ["default"])
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM imports WHERE dataset_id=?", (self.other,)).fetchone()[0], 0)
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM errors WHERE import_id=?", (uploaded["id"],)).fetchone()[0], 0)

    def test_worker_cannot_save_after_dataset_is_deleted_on_another_instance(self):
        payload, _ = self.workbook()
        tasks = BackgroundTasks()
        imported = asyncio.run(main.upload(tasks, UploadFile(filename="pending.xlsx", file=io.BytesIO(payload)), self.other, "{}"))
        original_clean = main.clean_record
        deleted = False

        def delete_while_processing(item):
            nonlocal deleted
            if not deleted:
                main.delete_dataset(self.other)
                # Other instances do not share the cancellation Event dictionary.
                main.CANCEL_FLAGS.pop(imported["id"], None)
                deleted = True
            return original_clean(item)

        with patch.object(main, "clean_record", side_effect=delete_while_processing):
            asyncio.run(tasks())
        self.assertTrue(deleted)
        main.init_db()
        with main.db() as conn:
            for table in ("datasets", "records", "imports"):
                field = "id" if table == "datasets" else "dataset_id"
                self.assertEqual(conn.execute(f"SELECT COUNT(*) FROM {table} WHERE {field}=?", (self.other,)).fetchone()[0], 0)

    def test_last_dataset_can_be_deleted_and_workspace_stays_empty(self):
        main.delete_dataset("default")
        self.upload(self.other)
        self.assertEqual(main.delete_dataset(self.other)["status"], "deleted")
        main.init_db()
        main.init_db()
        self.assertEqual(main.datasets(), [])
        with main.db() as conn:
            for table in ("datasets", "records", "imports"):
                self.assertEqual(conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0], 0)
        new_dataset = main.create_dataset(main.DatasetCreate(name="Start again"))["id"]
        self.upload(new_dataset)
        self.assertEqual([item["id"] for item in main.datasets()], [new_dataset])
        self.assertEqual(len(self.rows(new_dataset)), 1)

    def test_mapping_validation_does_not_replace_existing_import(self):
        self.upload("default")
        with self.assertRaises(HTTPException):
            main.validate_mapping(["Participant"], {})
        with self.assertRaises(HTTPException):
            main.validate_mapping(["Name", "Other"], {"Name": "learner_name", "Other": "learner_name"})
        with self.assertRaises(HTTPException):
            main.validate_mapping(["Name"], {"Name": "dataset_id"})
        self.assertEqual(len(self.rows("default")), 1)
        mapping = {"learner_name": "", "Participant": "learner_name"}
        main.validate_mapping(["learner_name", "Participant", "id_number", "session_date", "province"], mapping)
        self.assertEqual(main.mapped_column("learner_name", mapping), "source_learner_name")

    def test_conflicting_preview_mappings_can_preserve_the_extra_column(self):
        data, _ = self.workbook()
        frame = pd.read_excel(io.BytesIO(data))
        frame["Learner Full Name"] = "Alternative name"
        stream = io.BytesIO()
        frame.to_excel(stream, index=False)
        payload = stream.getvalue()
        preview = asyncio.run(main.preview_import(UploadFile(filename="conflict.xlsx", file=io.BytesIO(payload))))
        self.assertEqual(preview["suggested"]["Learner Full Name"], "learner_name")
        self.assertEqual(preview["suggested"]["learner_name"], "learner_name")
        mapping = {column: preview["suggested"].get(column, "") for column in preview["columns"]}
        with self.assertRaises(HTTPException):
            main.validate_mapping(preview["columns"], mapping)
        mapping["Learner Full Name"] = ""

        async def run():
            tasks = BackgroundTasks()
            await main.upload(tasks, UploadFile(filename="conflict.xlsx", file=io.BytesIO(payload)),
                              self.other, json.dumps(mapping))
            await tasks()

        asyncio.run(run())
        record = self.rows(self.other)[0]
        self.assertEqual(record["learner_name"], "Test Learner")
        self.assertEqual(record["source_learner_full_name"], "Alternative name")

    def test_import_reports_real_row_progress_until_commit(self):
        data, _ = self.workbook()
        frame = pd.read_excel(io.BytesIO(data))
        frame = pd.concat([frame] * 30, ignore_index=True)
        stream = io.BytesIO()
        frame.to_excel(stream, index=False)
        tasks = BackgroundTasks()
        response = asyncio.run(main.upload(tasks, UploadFile(filename="progress.xlsx",
                                   file=io.BytesIO(stream.getvalue())), self.other, "{}"))
        queued = main.import_detail(response["id"], self.other)
        self.assertEqual(queued["progress"]["phase"], "queued")
        paused, proceed = threading.Event(), threading.Event()
        clean_record = main.clean_record
        calls = 0

        def wait_on_row(item):
            nonlocal calls
            calls += 1
            if calls == 26:
                paused.set()
                if not proceed.wait(10):
                    raise TimeoutError("Test did not resume import")
            return clean_record(item)

        with patch.object(main, "clean_record", side_effect=wait_on_row):
            worker = threading.Thread(target=lambda: asyncio.run(tasks()))
            worker.start()
            try:
                self.assertTrue(paused.wait(10), "Import did not reach the progress checkpoint")
                detail = main.import_detail(response["id"], self.other)
                self.assertEqual(detail["status"], "processing")
                self.assertEqual(detail["progress"], {"phase": "checking", "processed_rows": 25, "total_rows": 30})
                self.assertEqual(self.rows(self.other), [])
            finally:
                proceed.set()
                worker.join(10)
            self.assertFalse(worker.is_alive())
        detail = main.import_detail(response["id"], self.other)
        self.assertEqual(detail["status"], "completed")
        self.assertEqual(detail["total_rows"], 30)
        self.assertIsNone(detail["progress"])

    def test_direct_supabase_upload_queues_durable_job_and_deletes_source(self):
        data, mapping = self.workbook()
        request = main.ImportUploadRequest(
            filename="direct.xlsx",
            file_size=len(data),
            sha256=hashlib.sha256(data).hexdigest(),
        )
        with (
            patch.object(main.object_storage, "ENABLED", True),
            patch.object(main.object_storage, "create_signed_upload_url", return_value="signed-token"),
            patch.object(main.object_storage, "resumable_upload_endpoint", return_value="https://project.storage.supabase.co/storage/v1/upload/resumable"),
        ):
            upload = main.create_import_upload(request, self.other)
        self.assertTrue(upload["direct_upload"])
        self.assertEqual(upload["status"], "uploading")

        with patch.object(main.object_storage, "download", return_value=data):
            preview = asyncio.run(main.preview_stored_import(upload["id"], self.other))
        self.assertIn("learner_name", preview["columns"])
        queued = main.start_stored_import(
            upload["id"], main.ImportStartRequest(mapping=mapping), self.other
        )
        self.assertEqual(queued["status"], "queued")

        with main.IMPORT_PROGRESS_LOCK:
            main.IMPORT_PROGRESS.pop(upload["id"], None)
        self.assertEqual(main.import_detail(upload["id"], self.other)["progress"]["phase"], "queued")

        first_claim = main.claim_next_import()
        self.assertEqual(first_claim["worker_attempts"], 1)
        with main.db() as conn:
            conn.execute(
                "UPDATE imports SET worker_lock_until=? WHERE id=?",
                ("2000-01-01T00:00:00+00:00", upload["id"]),
            )
        second_claim = main.claim_next_import()
        self.assertEqual(second_claim["worker_attempts"], 2)

        with (
            patch.object(main.object_storage, "download", return_value=data),
            patch.object(main.object_storage, "delete"),
        ):
            main.run_import_job(second_claim)
        detail = main.import_detail(upload["id"], self.other)
        self.assertEqual(detail["status"], "completed")
        self.assertIsNotNone(detail["source_deleted_at"])
        self.assertEqual(len(self.rows(self.other)), 1)

    def test_upload_size_limit_is_enforced_at_15_mib(self):
        payload = main.ImportUploadRequest(
            filename="too-large.xlsx",
            file_size=main.MAX_IMPORT_SIZE + 1,
            sha256="a" * 64,
        )
        with self.assertRaises(HTTPException) as error:
            main.create_import_upload(payload, self.other)
        self.assertEqual(error.exception.status_code, 413)

    def test_browser_worker_processes_only_requested_job_and_is_idempotent(self):
        data, mapping = self.workbook()
        ids = []
        with (
            patch.object(main.object_storage, "ENABLED", True),
            patch.object(main.object_storage, "create_signed_upload_url", return_value="token"),
            patch.object(main.object_storage, "download", return_value=data),
            patch.object(main.object_storage, "delete"),
            patch.object(main.object_storage, "resumable_upload_endpoint", return_value="https://storage.example"),
        ):
            for dataset_id in ("default", self.other):
                job = main.create_import_upload(main.ImportUploadRequest(
                    filename="browser.xlsx", file_size=len(data), sha256=hashlib.sha256(data).hexdigest()
                ), dataset_id)
                ids.append(job["id"])
                asyncio.run(main.preview_stored_import(job["id"], dataset_id))
                main.start_stored_import(job["id"], main.ImportStartRequest(mapping=mapping), dataset_id)
            with self.assertRaises(HTTPException):
                main.process_stored_import(ids[1], "default")
            result = main.process_stored_import(ids[1], self.other)
            self.assertEqual(result["status"], "completed")
            self.assertEqual(result["valid_rows"], 1)
            self.assertEqual(main.import_detail(ids[0], "default")["status"], "queued")
            self.assertEqual(main.process_stored_import(ids[1], self.other)["worker_attempts"], 1)
            active = main.claim_next_import(ids[0])
            self.assertIsNotNone(active)
            self.assertIsNone(main.claim_next_import(ids[0]))

    def test_shared_database_progress_overrides_stale_instance_cache(self):
        job = self.upload(self.other)
        with main.db() as conn:
            conn.execute("UPDATE imports SET status='processing',progress_phase='checking',processed_rows=250,total_rows=500 WHERE id=?", (job["id"],))
        main.IMPORT_PROGRESS[job["id"]] = {"phase": "queued", "processed_rows": 0, "total_rows": 0}
        try:
            with patch.object(main, "DATABASE_URL", "postgres://test"):
                result = main.import_detail(job["id"], self.other)
            self.assertEqual(result["progress"]["processed_rows"], 250)
            self.assertEqual(result["progress"]["phase"], "checking")
        finally:
            main.IMPORT_PROGRESS.pop(job["id"], None)

    def test_failed_replacement_preserves_previous_import_data(self):
        self.upload(self.other, filename="replacement.xlsx")
        data, _ = self.workbook()
        tasks = BackgroundTasks()
        response = asyncio.run(main.upload(
            tasks,
            UploadFile(filename="replacement.xlsx", file=io.BytesIO(data)),
            self.other,
            "{}",
        ))
        with patch.object(main, "clean_record", side_effect=ValueError("replacement failed")):
            asyncio.run(tasks())
        self.assertEqual(len(self.rows(self.other)), 1)
        self.assertEqual(main.import_detail(response["id"], self.other)["status"], "failed")

    def test_failed_import_reports_failure_and_clears_live_progress(self):
        data, _ = self.workbook()
        tasks = BackgroundTasks()
        response = asyncio.run(main.upload(tasks, UploadFile(filename="failure.xlsx",
                                   file=io.BytesIO(data)), self.other, "{}"))
        with patch.object(main, "clean_record", side_effect=ValueError("test failure")):
            asyncio.run(tasks())
        detail = main.import_detail(response["id"], self.other)
        self.assertEqual(detail["status"], "failed")
        self.assertEqual(detail["error"], "test failure")
        self.assertIsNone(detail["progress"])

    def test_errors_and_latest_import_operations_are_dataset_scoped(self):
        first = self.upload("default")
        second = self.upload(self.other)
        with main.db() as conn:
            for response in (first, second):
                conn.execute("INSERT INTO errors(import_id,row_number,field,message) VALUES (?,?,?,?)",
                             (response["id"], 2, "id_number", "Duplicate record already exists"))
        self.assertEqual(main.stats("default")["duplicate_errors"], 1)
        self.assertEqual(main.stats(self.other)["validation_errors"], 1)
        self.assertEqual([row["import_id"] for row in main.errors(dataset_id=self.other)], [second["id"]])
        self.assertEqual(main.errors(kind="duplicates", dataset_id=self.other, offset=1), [])
        with self.assertRaises(HTTPException):
            main.errors(dataset_id=self.other, offset=-1)
        deleted = main.delete_duplicate_errors(self.other)
        self.assertEqual(deleted["deleted"], 1)
        self.assertEqual(main.stats(self.other)["duplicate_errors"], 0)
        self.assertEqual(main.import_errors(second["id"], self.other), [])
        main.delete_current_import(self.other)
        self.assertEqual(main.stats(self.other)["validation_errors"], 0)
        self.assertEqual(main.stats("default")["duplicate_errors"], 1)
        self.assertEqual(len(self.rows("default")), 1)

    def test_reupload_only_replaces_the_destination_import(self):
        first = self.upload("default")
        second = self.upload(self.other)
        replacement = self.upload(self.other)
        self.assertNotEqual(second["id"], replacement["id"])
        self.assertEqual(main.imports("default")[0]["id"], first["id"])
        self.assertEqual(len(self.rows("default")), 1)
        self.assertEqual(len(self.rows(self.other)), 1)

    def test_rename_uploaded_dataset_preserves_records_and_imports(self):
        uploaded = self.upload(self.other)
        before_rows = self.rows(self.other)
        before_imports = main.imports(self.other)
        before_dataset = main.require_dataset(self.other)
        renamed = main.rename_dataset(self.other, main.DatasetCreate(name="  Renamed programme  "))
        self.assertEqual(renamed, {**before_dataset, "name": "Renamed programme"})
        self.assertEqual(main.require_dataset(self.other)["name"], "Renamed programme")
        self.assertEqual(self.rows(self.other), before_rows)
        self.assertEqual(main.imports(self.other), before_imports)
        self.assertEqual(main.import_detail(uploaded["id"], self.other)["status"], "completed")
        self.assertEqual(main.require_dataset("default")["name"], "Financial Education Trainning")
        main.init_db()
        self.assertEqual(main.require_dataset(self.other)["name"], "Renamed programme")

    def test_rename_rejects_blank_names_and_unknown_datasets(self):
        before = main.require_dataset(self.other)
        with self.assertRaises(HTTPException) as error:
            main.rename_dataset(self.other, main.DatasetCreate(name="   "))
        self.assertEqual(error.exception.status_code, 422)
        self.assertEqual(main.require_dataset(self.other), before)
        with self.assertRaises(HTTPException) as error:
            main.rename_dataset("missing", main.DatasetCreate(name="Renamed"))
        self.assertEqual(error.exception.status_code, 404)

    def test_unknown_dataset_and_blank_names_are_rejected(self):
        with self.assertRaises(HTTPException):
            main.stats("unknown")
        with self.assertRaises(HTTPException):
            main.create_dataset(main.DatasetCreate(name="   "))

    def test_powerbi_csv_scoped_to_dataset(self):
        self.upload(self.other)

        async def body():
            response = main.powerbi_records_csv(self.other)
            chunks = []
            async for chunk in response.body_iterator:
                chunks.append(chunk.decode() if isinstance(chunk, bytes) else chunk)
            return "".join(chunks)

        rows = list(csv.DictReader(io.StringIO(asyncio.run(body()))))
        self.assertEqual(len(rows), 1)
        self.assertNotIn("id_number", rows[0])
        self.assertEqual(main.powerbi_records("default"), [])

    def test_combined_name_splitting_preserves_existing_surnames_and_single_words(self):
        cases = [
            ({"learner_name": "  Mary \t Jane\u00a0Smith  "}, {"learner_name": "Mary Jane", "learner_surname": "Smith"}),
            ({"facilitator_name": "Anne-Marie O'Neil"}, {"facilitator_name": "Anne-Marie", "facilitator_surname": "O'Neil"}),
            ({"learner_name": "Mary Jane", "learner_surname": "van der Merwe"}, {}),
            ({"learner_name": "Mary Jane Smith", "learner_surname": " \t "}, {"learner_name": "Mary Jane", "learner_surname": "Smith"}),
            ({"learner_name": "Cher"}, {}),
            ({"learner_name": "  "}, {}),
            ({"learner_name": None, "facilitator_name": None}, {}),
        ]
        for item, expected in cases:
            with self.subTest(item=item):
                original = dict(item)
                self.assertEqual(main.split_combined_names(item), expected)
                self.assertEqual(item, original)

    def test_import_splits_combined_columns_using_last_word_and_retains_source(self):
        values = {
            "Name & Surname": ["Mary Jane Smith", "Cher", "Given Names"],
            "Surname": [None, None, "van der Merwe"],
            "Facilitator Full Name": ["Anne Marie Jones"] * 3,
            "id_number": ["0402210518088", "0309100627087", "1234567890123"],
            "session_number": ["S1"] * 3, "session_date": ["2026-01-01"] * 3,
            "province": ["Test Province"] * 3,
        }
        stream = io.BytesIO()
        pd.DataFrame(values).to_excel(stream, index=False)
        payload = stream.getvalue()
        preview = asyncio.run(main.preview_import(UploadFile(filename="combined.xlsx", file=io.BytesIO(payload))))
        self.assertEqual(preview["suggested"]["Name & Surname"], "learner_name")
        self.assertEqual(preview["suggested"]["Surname"], "learner_surname")
        self.assertEqual(preview["suggested"]["Facilitator Full Name"], "facilitator_name")

        async def run():
            tasks = BackgroundTasks()
            result = await main.upload(tasks, UploadFile(filename="combined.xlsx", file=io.BytesIO(payload)),
                                       self.other, "{}")
            await tasks()
            return result

        imported = asyncio.run(run())
        self.assertEqual(main.import_detail(imported["id"], self.other)["status"], "completed")
        rows = self.rows(self.other)
        self.assertEqual(len(rows), 3)
        self.assertEqual((rows[0]["learner_name"], rows[0]["learner_surname"]), ("Mary Jane", "Smith"))
        self.assertEqual((rows[0]["facilitator_name"], rows[0]["facilitator_surname"]), ("Anne Marie", "Jones"))
        self.assertEqual(json.loads(rows[0]["raw_json"])["learner_name"], "Mary Jane Smith")
        self.assertEqual((rows[1]["learner_name"], rows[1]["learner_surname"]), ("Cher", None))
        self.assertEqual((rows[2]["learner_name"], rows[2]["learner_surname"]), ("Given Names", "van der Merwe"))
        self.assertEqual(self.rows("default"), [])

    def test_existing_name_split_is_explicit_scoped_persistent_and_idempotent(self):
        with main.db() as conn:
            conn.executemany(
                "INSERT INTO records(learner_name,learner_surname,facilitator_name,facilitator_surname,"
                "dataset_id,raw_json,validation_status,validation_errors) VALUES (?,?,?,?,?,?,?,?)",
                [
                    ("Mary Jane Smith", None, "Anne Marie Jones", None, self.other, '{"source":"Original"}', "rejected", "Keep issue"),
                    ("Given Names", "van der Merwe", "Cher", None, self.other, "{}", "validated", None),
                    ("Unchanged Other Person", None, None, None, "default", "{}", "validated", None),
                ],
            )
        # Starting the app must not silently alter an existing dataset.
        main.init_db()
        self.assertEqual(self.rows(self.other)[0]["learner_name"], "Mary Jane Smith")
        preview = main.preview_split_names(self.other)
        self.assertEqual(preview, {"records_checked": 2, "records_to_split": 1, "learner_names": 1,
                                   "facilitator_names": 1, "single_word_names": 1})
        self.assertEqual(self.rows(self.other)[0]["learner_surname"], None)
        result = main.apply_split_names(self.other)
        self.assertEqual(result, {"status": "split", **preview})
        row = self.rows(self.other)[0]
        self.assertEqual((row["learner_name"], row["learner_surname"]), ("Mary Jane", "Smith"))
        self.assertEqual((row["facilitator_name"], row["facilitator_surname"]), ("Anne Marie", "Jones"))
        self.assertEqual(row["validation_status"], "rejected")
        self.assertEqual(row["validation_errors"], "Keep issue")
        self.assertEqual(row["raw_json"], '{"source":"Original"}')
        self.assertEqual(self.rows(self.other)[1]["learner_surname"], "van der Merwe")
        self.assertEqual(self.rows("default")[0]["learner_name"], "Unchanged Other Person")
        self.assertEqual(main.apply_split_names(self.other)["records_to_split"], 0)
        self.assertEqual(main.preview_split_names(self.other)["records_to_split"], 0)
        for call in (main.preview_split_names, main.apply_split_names):
            with self.assertRaises(HTTPException) as error:
                call("unknown")
            self.assertEqual(error.exception.status_code, 404)

    def test_existing_name_split_covers_more_than_dashboard_preview(self):
        with main.db() as conn:
            conn.executemany("INSERT INTO records(learner_name,dataset_id) VALUES (?,?)",
                             [("Multiple Given Names Surname", self.other)] * 5001)
        self.assertEqual(main.preview_split_names(self.other)["records_to_split"], 5001)
        self.assertEqual(main.apply_split_names(self.other)["records_to_split"], 5001)
        last = main.records(limit=1, offset=5000, dataset_id=self.other)[0]
        self.assertEqual((last["learner_name"], last["learner_surname"]), ("Multiple Given Names", "Surname"))


class DatasetMigrationTests(unittest.TestCase):
    def test_legacy_migration_preserves_rows_and_replaces_global_uniqueness(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "legacy.db"

            @contextmanager
            def test_db():
                conn = sqlite3.connect(path)
                conn.row_factory = sqlite3.Row
                try:
                    with conn:
                        yield conn
                finally:
                    conn.close()

            with test_db() as conn:
                conn.execute("CREATE TABLE imports (id TEXT PRIMARY KEY, file_hash TEXT UNIQUE)")
                conn.execute("CREATE TABLE records (id INTEGER PRIMARY KEY AUTOINCREMENT, id_number TEXT, session_number TEXT, UNIQUE(id_number, session_number))")
                conn.execute("INSERT INTO imports VALUES ('old','hash')")
                conn.execute("INSERT INTO records VALUES (42,'ID','S1')")
                conn.execute("INSERT INTO records VALUES (99,'Deleted','S1')")
                conn.execute("DELETE FROM records WHERE id=99")
            with patch.object(main, "db", test_db):
                main.migrate_datasets()
                main.migrate_datasets()
                with test_db() as conn:
                    self.assertEqual(conn.execute("SELECT id,dataset_id FROM records").fetchone()[:], (42, "default"))
                    conn.execute("INSERT INTO records(id_number,session_number,dataset_id) VALUES ('ID','S1','other')")
                    self.assertGreater(conn.execute("SELECT id FROM records WHERE dataset_id='other'").fetchone()[0], 99)
                    conn.execute("INSERT INTO imports(id,file_hash,dataset_id) VALUES ('new','hash','other')")
                    self.assertEqual(conn.execute("SELECT COUNT(*) FROM records").fetchone()[0], 2)
                    with self.assertRaises(sqlite3.IntegrityError):
                        conn.execute("INSERT INTO records(id_number,session_number,dataset_id) VALUES ('ID','S1','default')")


if __name__ == "__main__":
    unittest.main()
