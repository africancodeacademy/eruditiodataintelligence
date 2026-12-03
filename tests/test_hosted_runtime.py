import os
import asyncio
import unittest
from unittest.mock import patch
from starlette.requests import Request
from starlette.responses import Response

os.environ["ERUDITIO_TESTING"] = "1"

from backend import main


class HostedRuntimeTests(unittest.TestCase):
    def test_security_policy_blocks_external_fonts_and_stylesheets(self):
        async def call_next(request):
            return Response()

        response = asyncio.run(main.security_headers(
            Request({"type": "http", "path": "/login.html", "headers": []}), call_next
        ))
        policy = response.headers["Content-Security-Policy"]
        self.assertIn("font-src 'self';", policy)
        self.assertIn("style-src 'self' 'unsafe-inline';", policy)
        self.assertNotIn("googleapis.com", policy)
        self.assertNotIn("gstatic.com", policy)

    def test_only_inline_milestone_report_can_be_embedded_same_origin(self):
        async def call_next(request):
            return Response()

        def headers(path, query=""):
            request = Request({
                "type": "http", "method": "GET", "path": path,
                "query_string": query.encode(), "headers": [],
            })
            return asyncio.run(main.security_headers(request, call_next))

        report = headers("/api/reports/eruditio-milestone.html", "dataset_id=default")
        self.assertEqual(report.headers["X-Frame-Options"], "SAMEORIGIN")
        self.assertIn("frame-ancestors 'self'", report.headers["Content-Security-Policy"])

        download = headers("/api/reports/eruditio-milestone.html", "download=true")
        self.assertEqual(download.headers["X-Frame-Options"], "DENY")
        self.assertNotIn("frame-ancestors 'self'", download.headers["Content-Security-Policy"])

        other = headers("/api/reports/eruditio-milestone.pdf")
        self.assertEqual(other.headers["X-Frame-Options"], "DENY")

    def test_application_rejects_local_runtime_even_with_database_url(self):
        with patch.object(main, "IS_TESTING", False), \
                patch.object(main, "IS_VERCEL", False), \
                patch.object(main, "DATABASE_URL", "postgresql://example.invalid/database"):
            with self.assertRaisesRegex(RuntimeError, "hosted-only"):
                main.validate_runtime_config()

    def test_hosted_runtime_requires_database_url(self):
        with patch.object(main, "IS_TESTING", False), \
                patch.object(main, "IS_VERCEL", True), \
                patch.object(main, "DATABASE_URL", ""):
            with self.assertRaisesRegex(RuntimeError, "DATABASE_URL is required"):
                main.validate_runtime_config()

    def test_vercel_rejects_test_mode(self):
        with patch.object(main, "IS_TESTING", True), patch.object(main, "IS_VERCEL", True):
            with self.assertRaisesRegex(RuntimeError, "must not be enabled on Vercel"):
                main.validate_runtime_config()

    def test_database_refuses_sqlite_outside_test_mode(self):
        with patch.object(main, "IS_TESTING", False), \
                patch.object(main, "IS_VERCEL", False), \
                patch.object(main, "DATABASE_URL", ""):
            with self.assertRaisesRegex(RuntimeError, "DATABASE_URL is required"):
                main.db()

    def test_test_mode_uses_sqlite_even_if_database_url_is_set(self):
        with patch.object(main, "IS_TESTING", True), \
                patch.object(main, "IS_VERCEL", False), \
                patch.object(main, "DATABASE_URL", "postgresql://example.invalid/database"), \
                patch.object(main.sqlite3, "connect") as sqlite_connect, \
                patch.object(main, "connect_postgres") as postgres_connect:
            main.db()

        sqlite_connect.assert_called_once_with(main.DB_PATH)
        postgres_connect.assert_not_called()


if __name__ == "__main__":
    unittest.main()
