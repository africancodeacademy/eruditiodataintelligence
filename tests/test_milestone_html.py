import base64
import json
import unittest
from html.parser import HTMLParser

from backend.milestone_html import build_milestone_html
from backend.milestone_report import COVER_LOGO, build_milestone_report, metrics, milestone_narrative


class ReportParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.pages = 0
        self.editable = 0
        self.charts = []
        self.images = []
        self.scripts = 0
        self.iframes = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "section" and "milestone-page" in attrs.get("class", "").split():
            self.pages += 1
        self.editable += attrs.get("contenteditable") == "true"
        if "data-chart" in attrs:
            self.charts.append(json.loads(attrs["data-chart"]))
        if tag == "img":
            self.images.append(attrs)
        self.scripts += tag == "script"
        self.iframes += tag == "iframe"


class MilestoneHtmlTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = [
            dict(id_number="fixture-a", province="Gauteng", sector="Personal Banking",
                 gender="Female", age=24, ethnic_group="B", bank_account="Yes",
                 urban_rural="Urban", session_number="S1", session_date="2026-03-01",
                 pre_assessment_percent=.5, post_assessment_percent=.75),
            dict(id_number="fixture-b", province="Free State", sector="Agri Business",
                 gender="Male", age=40, ethnic_group="C", bank_account="No",
                 urban_rural="Rural", session_number="S2", session_date="2026-03-02"),
        ]
        cls.html = build_milestone_html(cls.rows, 'Demo <script>alert("x")</script>', "test")
        cls.parsed = ReportParser()
        cls.parsed.feed(cls.html)

    def test_native_editable_document(self):
        self.assertEqual(self.parsed.pages, 11)
        self.assertGreater(self.parsed.editable, 100)
        self.assertEqual(len(self.parsed.charts), 8)
        self.assertEqual(self.parsed.iframes, 0)

    def test_dataset_values_and_missing_targets(self):
        reach = self.parsed.charts[0]
        self.assertEqual(reach["series"][0]["values"], [2, None])
        gain = next(chart for chart in self.parsed.charts if chart["title"] == "Cognitive Gain")
        self.assertEqual(gain["series"][0]["values"], [50, 75, 25])
        self.assertNotIn("2,220 beneficiaries", self.html)

    def test_embedded_assets_and_safe_text(self):
        self.assertEqual(self.parsed.scripts, 1)
        cover = next(image for image in self.parsed.images if image.get("class") == "cover-photo")
        logo = next(image for image in self.parsed.images if image.get("class") == "cover-logo")
        self.assertTrue(cover["src"].startswith("data:image/"))
        self.assertTrue(logo["src"].startswith("data:image/png;base64,"))
        self.assertEqual(logo.get("data-transparent-logo"), "true")
        self.assertEqual(base64.b64decode(logo["src"].split(",", 1)[1]), COVER_LOGO.read_bytes())
        self.assertIn("&lt;script&gt;", self.html)
        self.assertIn("@page{size:Letter portrait;margin:0}", self.html)

    def test_toolbar_controls_are_present_and_wired(self):
        for control in ("reportZoom", "saveReportDraft", "restoreReportDraft", "addPhotoPlaceholder",
                        "deletePhotoPlaceholder", "undoEditor", "downloadReportHtml", "printReportHtml"):
            self.assertIn(f'id="{control}"', self.html)
        for binding in ("document.querySelector('#downloadReportHtml').onclick=downloadHtml",
                        "document.querySelector('#printReportHtml').onclick=printReport",
                        "document.querySelector('#restoreReportDraft').onclick=restoreDraft"):
            self.assertIn(binding, self.html)

    def test_pdf_cover_uses_empowerment_logo(self):
        import pymupdf
        with pymupdf.open() as expected_pdf:
            page = expected_pdf.new_page()
            xref = page.insert_image(page.rect, filename=str(COVER_LOGO))
            expected = expected_pdf.extract_image(xref)
            with pymupdf.open(stream=build_milestone_report(self.rows, "Demo"), filetype="pdf") as report:
                images = [report.extract_image(image[0]) for image in report[0].get_images(full=True)]
                logo = next(image for image in images if image["image"] == expected["image"])
                self.assertEqual(report.extract_image(logo["smask"])["image"],
                                 expected_pdf.extract_image(expected["smask"])["image"])

    def test_empty_dataset_and_negative_gain(self):
        empty = ReportParser()
        empty.feed(build_milestone_html([], "Empty dataset", "empty"))
        self.assertEqual(empty.pages, 11)
        self.assertEqual(empty.charts[0]["series"][0]["values"], [0, None])
        rows = [dict(self.rows[0], pre_assessment_percent=.8, post_assessment_percent=.5)]
        parsed = ReportParser()
        parsed.feed(build_milestone_html(rows, "Declining scores", "negative"))
        gain = next(chart for chart in parsed.charts if chart["title"] == "Cognitive Gain")
        self.assertEqual(gain["series"][0]["values"][2], -30)

    def test_client_provider_and_dataset_dates(self):
        self.assertIn('Executive Summary', self.html)
        self.assertIn('Prepared for Absa as the commissioning client', self.html)
        self.assertIn('submits this Milestone 1 Report', self.html)
        self.assertIn('Key results for the reporting period:', self.html)
        self.assertIn('Absa Consumer\nFinancial Education', self.html)
        self.assertIn('as service provider to Absa', self.html)
        self.assertIn('2026-03-01 to 2026-03-02', self.html)
        self.assertIn('>02/03/2026</div>', self.html)
        self.assertNotIn('>11/06/2026</div>', self.html)

    def test_sample_aligned_narrative_is_shared_by_html_and_pdf(self):
        import html
        import pymupdf
        narrative = milestone_narrative(metrics(self.rows), "Demo")
        document = build_milestone_html(self.rows, "Demo")
        keys = [
            "executive_intro", "executive_aim", "executive_reach", "executive_close",
            "overview", "purpose", "province_intro", "measurement_intro", "reach_intro",
            "target_note", "reach_insight", "gender_result", "gender_insight", "age_intro",
            "age_result", "age_insight", "demographic_intro", "demographic_result",
            "demographic_insight", "province_demographics", "rural_intro", "rural_insight",
            "bank_intro", "bank_result", "bank_insight", "reaction", "comments",
            "cognitive_intro", "cognitive_insight", "expectations_intro", "expectations_close",
            "conclusion_intro", "conclusion_reach", "conclusion_results",
            "conclusion_commitment", "conclusion_close", "gallery",
        ]
        with pymupdf.open(stream=build_milestone_report(self.rows, "Demo"), filetype="pdf") as pdf:
            pdf_text = " ".join(" ".join(page.get_text() for page in pdf).split()).replace("\u2010", "-")
            for key in keys:
                with self.subTest(section=key):
                    self.assertIn(html.escape(narrative[key], quote=True), document)
                    self.assertIn(" ".join(narrative[key].split()), pdf_text)
        self.assertIn("The programme aims to improve financial literacy", narrative["executive_aim"])
        self.assertIn("Youth development remains a strategic focus", narrative["age_intro"])
        self.assertIn("improving financial resilience", narrative["conclusion_commitment"])
        for claim in ("2,220 beneficiaries", "6,900 beneficiaries", "100% achievement",
                      "91% facilitator", "21% improvement", "audit confirmation of training"):
            self.assertNotIn(claim, document)

    def test_narrative_follows_selected_data_and_does_not_invent_success(self):
        rows = [dict(self.rows[0], pre_assessment_percent=.8, post_assessment_percent=.5)]
        narrative = milestone_narrative(metrics(rows), "Changed dataset")
        self.assertIn("Changed dataset", narrative["executive_reach"])
        self.assertIn("1 learner entries", narrative["executive_reach"])
        self.assertIn("100.0%", narrative["gender_result"])
        self.assertIn("Female participation exceeded", narrative["gender_insight"])
        self.assertIn("decreased", narrative["cognitive_insight"])
        self.assertIn("-30.00 percentage points", narrative["cognitive_insight"])
        self.assertNotIn("improvement", narrative["cognitive_insight"])
        empty = milestone_narrative(metrics([]), "Empty")
        self.assertIn("cannot be compared", empty["gender_insight"])
        self.assertIn("cannot be calculated", empty["cognitive_insight"])
        self.assertIn("Not available", empty["reaction"])
        self.assertIn("target not supplied", " ".join(empty["key_results"]))
        import pymupdf
        for records in ([], rows):
            with pymupdf.open(stream=build_milestone_report(records, "Test"), filetype="pdf") as pdf:
                self.assertEqual(len(pdf), 11)


if __name__ == "__main__":
    unittest.main()
