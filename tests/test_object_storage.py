import io
import json
import unittest
from urllib.error import HTTPError
from unittest.mock import patch

from backend import object_storage


class SignedUploadTests(unittest.TestCase):
    TOKEN = "eyJhbGciOiJub25lIn0.eyJzdWIiOiJ1cGxvYWQifQ.signature"

    def test_resumable_endpoint_uses_signed_route(self):
        for project_url, expected_origin in (
            ("https://project.supabase.co", "https://project.storage.supabase.co"),
            ("https://project.storage.supabase.co", "https://project.storage.supabase.co"),
            ("http://127.0.0.1:54321", "http://127.0.0.1:54321"),
            ("https://storage.example.com", "https://storage.example.com"),
        ):
            with self.subTest(project_url=project_url), patch.object(object_storage, "SUPABASE_URL", project_url):
                self.assertEqual(
                    object_storage.resumable_upload_endpoint(),
                    expected_origin + "/storage/v1/upload/resumable/sign",
                )
                self.assertEqual(object_storage.browser_upload_origin(), expected_origin)

    def test_secret_api_key_is_not_sent_as_bearer_jwt(self):
        key = "sb_secret_test-key"
        with patch.object(object_storage, "SERVICE_ROLE_KEY", key):
            self.assertEqual(object_storage._auth_headers(), {"apikey": key})

    def test_legacy_service_role_jwt_is_sent_as_bearer(self):
        key = "eyJlegacy-service-role"
        with patch.object(object_storage, "SERVICE_ROLE_KEY", key):
            self.assertEqual(
                object_storage._auth_headers(),
                {"apikey": key, "Authorization": f"Bearer {key}"},
            )

    def sign(self, response):
        with (
            patch.object(object_storage, "ENABLED", True),
            patch.object(object_storage, "SUPABASE_URL", "https://project.supabase.co"),
            patch.object(object_storage, "SERVICE_ROLE_KEY", "test-service-key"),
            patch.object(object_storage, "urlopen", return_value=io.BytesIO(json.dumps(response).encode())),
        ):
            return object_storage.create_signed_upload_url("imports/test/workbook.xlsx")

    def test_rest_response_extracts_token_from_signed_url(self):
        self.assertEqual(
            self.sign({"url": f"/object/upload/sign/private-imports/test.xlsx?token={self.TOKEN}"}),
            self.TOKEN,
        )

    def test_explicit_token_is_supported(self):
        self.assertEqual(self.sign({"token": self.TOKEN}), self.TOKEN)

    def test_signed_url_token_takes_precedence_over_response_token(self):
        response = {
            "token": "not-a-jws",
            "url": f"/object/upload/sign/private-imports/test.xlsx?token={self.TOKEN}",
        }
        self.assertEqual(self.sign(response), self.TOKEN)

    def test_invalid_responses_fail_without_exposing_response(self):
        for response in (
            {},
            {"url": "/object/upload/sign/test.xlsx"},
            {"url": "https://[invalid"},
            {"token": 123},
            {"token": "not-a-jws"},
            [],
        ):
            with self.subTest(response=response), self.assertRaises(RuntimeError):
                self.sign(response)

    def test_delete_ignores_supabase_missing_object_response(self):
        body = json.dumps({
            "statusCode": "404",
            "error": "not_found",
            "message": "Object not found",
            "code": "NoSuchKey",
        }).encode()
        error = HTTPError("https://project.supabase.co/object/test", 400, "Bad Request", {}, io.BytesIO(body))
        with (
            patch.object(object_storage, "ENABLED", True),
            patch.object(object_storage, "SUPABASE_URL", "https://project.supabase.co"),
            patch.object(object_storage, "SERVICE_ROLE_KEY", "test-service-key"),
            patch.object(object_storage, "urlopen", side_effect=error),
        ):
            object_storage.delete("imports/test/missing.xlsx")

    def test_delete_still_reports_other_storage_errors(self):
        body = json.dumps({"statusCode": "404", "error": "not_found", "code": "NoSuchBucket"}).encode()
        error = HTTPError("https://project.supabase.co/object/test", 400, "Bad Request", {}, io.BytesIO(body))
        with (
            patch.object(object_storage, "ENABLED", True),
            patch.object(object_storage, "SUPABASE_URL", "https://project.supabase.co"),
            patch.object(object_storage, "SERVICE_ROLE_KEY", "test-service-key"),
            patch.object(object_storage, "urlopen", side_effect=error),
            self.assertRaisesRegex(RuntimeError, "HTTP 400"),
        ):
            object_storage.delete("imports/test/missing.xlsx")
