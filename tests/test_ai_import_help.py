import io
import json
import os
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from pydantic import ValidationError

os.environ["ERUDITIO_TESTING"] = "1"

from backend import main


class AIImportHelpTests(unittest.TestCase):
    def test_openai_request_uses_default_text_mode_without_storage(self):
        requests = []

        class Response:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self):
                return b'{"output_text":"{\\"advice\\":\\"ok\\",\\"mapping\\":{}}"}'

        patcher = patch.object(main.urllib.request, "build_opener")
        opener = patcher.start()
        self.addCleanup(patcher.stop)
        opener.return_value.open.side_effect = lambda request, timeout: (
            requests.append(json.loads(request.data)) or Response()
        )

        text = main.request_openai_text(
            "test-key",
            "gpt-6-luna",
            "instructions",
            [{"role": "user", "content": "{}"}],
            1000,
        )

        self.assertIn('"advice"', text)
        self.assertNotIn("text", requests[0])
        self.assertFalse(requests[0]["store"])

    def test_openai_http_400_includes_safe_provider_message(self):
        error = main.urllib.error.HTTPError(
            "https://api.openai.com/v1/responses",
            400,
            "Bad Request",
            hdrs=None,
            fp=io.BytesIO(b'{"error":{"message":"This model does not support JSON mode."}}'),
        )
        patcher = patch.object(main.urllib.request, "build_opener")
        opener = patcher.start()
        self.addCleanup(patcher.stop)
        opener.return_value.open.side_effect = error

        with self.assertRaises(HTTPException) as raised:
            main.request_openai_text(
                "test-key",
                "gpt-6-luna",
                "instructions",
                [{"role": "user", "content": "{}"}],
                1000,
            )

        self.assertEqual(raised.exception.status_code, 502)
        self.assertIn("This model does not support JSON mode.", raised.exception.detail)

    def test_sends_only_headers_and_diagnostics_and_filters_suggestions(self):
        requests = []

        def fake_request(api_key, model, instructions, input_items, max_output_tokens, json_mode=False):
            requests.append((instructions, input_items, max_output_tokens, json_mode))
            return json.dumps({
                "advice": "Review these suggestions before importing.",
                "mapping": {
                    "Learner": "learner_name",
                    "Unknown": "province",
                    "Age": "learner_name",
                    "Date": "not_a_field",
                },
            })

        payload = main.ImportHelpRequest(stage="mapping", headers=["Learner", "Age", "Date"])
        with patch.object(main, "require_dataset"), \
                patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}, clear=True), \
                patch.object(main, "request_openai_text", side_effect=fake_request):
            response = main.ai_import_help(payload, dataset_id="default")

        self.assertEqual(response["mapping"], {"Learner": "learner_name"})
        self.assertEqual(response["advice"], "Review these suggestions before importing.")
        instructions, input_items, max_output_tokens, json_mode = requests[0]
        self.assertFalse(json_mode)
        self.assertEqual(max_output_tokens, 1000)
        self.assertIn("never workbook rows, cell values, filenames, or personal identifiers", instructions)
        diagnostics = json.loads(input_items[0]["content"])
        self.assertEqual(diagnostics["headers"], ["Learner", "Age", "Date"])
        self.assertNotIn("rows", diagnostics)
        self.assertNotIn("filename", diagnostics)

    def test_rejects_workbook_rows_in_request(self):
        with self.assertRaises(ValidationError):
            main.ImportHelpRequest(
                stage="mapping",
                headers=["Learner"],
                rows=[{"learner_name": "Sensitive row"}],
            )

    def test_reports_invalid_ai_response_explicitly(self):
        payload = main.ImportHelpRequest(stage="mapping", headers=["Learner"])
        with patch.object(main, "require_dataset"), \
                patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}, clear=True), \
                patch.object(main, "request_openai_text", return_value="not json"):
            with self.assertRaises(HTTPException) as raised:
                main.ai_import_help(payload, dataset_id="default")

        self.assertEqual(raised.exception.status_code, 502)

    def test_reports_unconfigured_ai_explicitly(self):
        payload = main.ImportHelpRequest(stage="upload")
        with patch.object(main, "require_dataset"), patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(HTTPException) as raised:
                main.ai_import_help(payload, dataset_id="default")

        self.assertEqual(raised.exception.status_code, 503)


if __name__ == "__main__":
    unittest.main()
