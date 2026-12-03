import os
import json
import unittest
from unittest.mock import Mock, patch

os.environ["ERUDITIO_TESTING"] = "1"

from backend import main


class AssistantChartInstructionTests(unittest.TestCase):
    def test_chart_instructions_are_sent_with_aggregate_context(self):
        requests = []

        class Response:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self):
                return b'{"output_text":"Chart response"}'

        def fake_open(request, timeout):
            requests.append(json.loads(request.data))
            return Response()

        opener = Mock()
        opener.open.side_effect = fake_open

        payload = main.AssistantRequest(message="Create a scatter plot", model="gpt-6-luna", history=[])
        gain = {"paired_records": 3, "pre_average_percent": 60, "post_average_percent": 80, "gain_percentage_points": 20}
        with patch.object(main, "require_dataset"), patch.object(main, "stats", return_value={"records": 5, "cognitive_gain": gain}), \
                patch.dict(main.os.environ, {"OPENAI_API_KEY": "test-key"}), \
                patch.object(main.urllib.request, "build_opener", return_value=opener):
            response = main.ai_assistant(payload, dataset_id="default")

        self.assertEqual(response["answer"], "Chart response")
        instructions = requests[0]["instructions"]
        for chart_type in ("line", "area", "scatter", "stacked-bar", "donut", "histogram"):
            self.assertIn(chart_type, instructions)
        self.assertIn("never invent", instructions)
        self.assertIn("eruditio-chart", instructions)
        self.assertIn('"records": 5', requests[0]["input"][-1]["content"])
        self.assertIn(json.dumps(gain), requests[0]["input"][-1]["content"])
        self.assertIn("must include Cognitive gain", instructions)
        self.assertIn("Never substitute the difference between unpaired", instructions)
        self.assertIn("cannot be calculated from valid paired scores", instructions)

    def test_report_templates_ignore_earlier_reports_but_followups_keep_history(self):
        requests = []

        class Response:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self):
                return b'{"output_text":"Response"}'

        def fake_open(request, timeout):
            requests.append(json.loads(request.data))
            return Response()

        opener = Mock()
        opener.open.side_effect = fake_open

        history = [
            main.AssistantTurn(role="user", content="Prepare a data quality report"),
            main.AssistantTurn(role="assistant", content="Earlier quality report"),
        ]
        with patch.object(main, "require_dataset"), patch.object(main, "stats", return_value={"records": 5}), \
                patch.dict(main.os.environ, {"OPENAI_API_KEY": "test-key"}), \
                patch.object(main.urllib.request, "build_opener", return_value=opener):
            for prompt in ("Summarize learner demographics", "Summarize geographic coverage"):
                main.ai_assistant(main.AssistantRequest(message=prompt, history=history, report=True))
            main.ai_assistant(main.AssistantRequest(message="Explain that further", history=history))

        for request, prompt in zip(requests[:2], ("Summarize learner demographics", "Summarize geographic coverage")):
            self.assertEqual(len(request["input"]), 1)
            self.assertIn(prompt, request["input"][0]["content"])
            self.assertIn("omit unrelated dataset dimensions", request["instructions"])
            self.assertNotIn("exact section order", request["instructions"])
        self.assertEqual(requests[2]["input"][:2], [
            {"role": "user", "content": "Prepare a data quality report"},
            {"role": "assistant", "content": "Earlier quality report"},
        ])
        self.assertIn("Explain that further", requests[2]["input"][-1]["content"])


if __name__ == "__main__":
    unittest.main()
