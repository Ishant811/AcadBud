import sys
import types
import unittest
import tempfile
import io
import json
from unittest.mock import patch
from pathlib import Path
from scripts import process_pdf_imports as worker
from app.services.pdf_extraction import PdfExtractionError
from app.services.pdf_processing import extract_private_pdf, parse_draft_result
from pypdf import PdfWriter
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from app.core.database import Base
from app.models import AIUsageRecord, PDFImportJob, User
from app.services import gemini

class FakePage:
    def __init__(self, text): self.text = text
    def extract_text(self): return self.text

class FakeImage:
    def __init__(self): self.closed = False
    def close(self): self.closed = True

class PDFWorkerOCRTests(unittest.TestCase):
    def test_selectable_text_does_not_use_ocr(self):
        reader = types.SimpleNamespace(pages=[FakePage("A selectable question")])
        with patch.object(worker, "PDF_OCR_ENABLED", True):
            text, used_ocr = worker.extract_pdf_text(reader, Path("paper.pdf"))
        self.assertIn("A selectable question", text)
        self.assertFalse(used_ocr)

    def test_scanned_pdf_uses_optional_ocr_when_enabled(self):
        reader = types.SimpleNamespace(pages=[FakePage("")])
        image = FakeImage()
        pdf2image = types.SimpleNamespace(convert_from_path=lambda *args, **kwargs: [image])
        pytesseract = types.SimpleNamespace(image_to_string=lambda img, timeout: "OCR question text")
        with patch.object(worker, "PDF_OCR_ENABLED", True), patch.dict(sys.modules, {"pdf2image": pdf2image, "pytesseract": pytesseract}):
            text, used_ocr = worker.extract_pdf_text(reader, Path("scanned.pdf"))
        self.assertIn("OCR question text", text)
        self.assertIn("OCR", text)
        self.assertTrue(used_ocr)
        self.assertTrue(image.closed)

    def test_scanned_pdf_ocr_is_opt_in(self):
        reader = types.SimpleNamespace(pages=[FakePage("")])
        with patch.object(worker, "PDF_OCR_ENABLED", False):
            text, used_ocr = worker.extract_pdf_text(reader, Path("scanned.pdf"))
        self.assertEqual(text, "")
        self.assertFalse(used_ocr)

    def test_text_stops_at_budget_with_truncation_sentinel(self):
        class UnexpectedPage:
            def extract_text(self):
                raise AssertionError("No later pages should be parsed after budget is filled")
        reader = types.SimpleNamespace(pages=[FakePage("x" * 2000), UnexpectedPage()])
        with patch.object(worker, "AI_MAX_INPUT_CHARS", 100):
            text, used_ocr = worker.extract_pdf_text(reader, Path("paper.pdf"))
        self.assertEqual(len(text), 101)
        self.assertFalse(used_ocr)


class PdfExtractionIsolationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name).resolve()
        self.path = self.root / "source.pdf"
        self.options = dict(root=self.root, max_bytes=1024 * 1024, max_pages=5, max_chars=1000, ocr_enabled=False, timeout=15)

    def tearDown(self):
        self.temp.cleanup()

    def write_pdf(self, pages=1):
        writer = PdfWriter()
        for _ in range(pages):
            writer.add_blank_page(width=100, height=100)
        writer.write(self.path)

    def test_generated_pdf_is_extracted_in_real_child_process(self):
        self.write_pdf()
        self.assertEqual(extract_private_pdf(self.path, **self.options), ("", False))

    def test_malformed_and_over_page_limit_files_have_safe_errors(self):
        self.path.write_bytes(b"private invalid PDF diagnostic fixture")
        with self.assertRaises(PdfExtractionError) as caught:
            extract_private_pdf(self.path, **self.options)
        self.assertNotIn("private invalid", str(caught.exception))
        self.write_pdf(pages=2)
        with self.assertRaisesRegex(PdfExtractionError, "page limit"):
            extract_private_pdf(self.path, **{**self.options, "max_pages": 1})

    def test_rejects_source_outside_private_root_and_oversized_file_before_spawn(self):
        self.path.write_bytes(b"x" * 10)
        with patch("app.services.pdf_processing.subprocess.Popen") as spawn:
            for options in [{**self.options, "root": self.root / "nested"}, {**self.options, "max_bytes": 1}]:
                with self.assertRaises(PdfExtractionError):
                    extract_private_pdf(self.path, **options)
            spawn.assert_not_called()

    def test_timeout_terminates_real_child(self):
        import subprocess
        import sys
        self.path.write_bytes(b"fixture")
        original = subprocess.Popen
        processes = []
        def sleeping_child(command, **kwargs):
            if command[0] != sys.executable:
                return original(command, **kwargs)
            child = original([sys.executable, "-c", "import time; time.sleep(60)"], **kwargs)
            processes.append(child)
            return child
        with patch("app.services.pdf_processing.subprocess.Popen", side_effect=sleeping_child):
            with self.assertRaisesRegex(PdfExtractionError, "time limit"):
                extract_private_pdf(self.path, **{**self.options, "timeout": 0.1})
        self.assertIsNotNone(processes[0].poll())

    def test_provider_result_discards_control_fields_and_rejects_bad_structure(self):
        result = parse_draft_result(json.dumps({"questions": [{"question_text": "A draft", "review_status": "accepted", "imported_question_id": 999}], "status": "imported"}), 5)
        self.assertNotIn("review_status", result["questions"][0])
        self.assertNotIn("status", result)
        for value in [{"questions": ["private provider payload"]}, {"questions": [{"question_text": "x"}] * 201}, {"questions": [], "source_pages": [6]}, {"questions": [], "warnings": ["x" * 1001]}]:
            with self.assertRaises(PdfExtractionError) as caught:
                parse_draft_result(json.dumps(value), 5)
            self.assertNotIn("private provider payload", str(caught.exception))


class PdfWorkerStateTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        user = User(email="worker-test@example.test", password_hash="unused")
        self.db.add(user)
        self.db.flush()
        self.job = PDFImportJob(user_id=user.id, original_filename="source.pdf", storage_path="source.pdf", status="queued")
        self.db.add(self.job)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_failed_extraction_does_not_call_provider_and_claim_is_not_repeated(self):
        with patch.object(worker, "extract_private_pdf", side_effect=PdfExtractionError("PDF exceeds the configured page limit")), patch.object(worker, "generate_text") as generate:
            worker.process_one(self.db, self.job)
            self.assertEqual(self.job.status, "failed")
            self.assertIsNotNone(self.job.completed_at)
            generate.assert_not_called()
            worker.process_one(self.db, self.job)
            generate.assert_not_called()

    def test_provider_and_unexpected_errors_are_redacted_in_state_and_logs(self):
        for error in [worker.AIProviderError("private provider diagnostic"), RuntimeError("private provider diagnostic")]:
            self.job.status = "queued"
            self.db.commit()
            with patch.object(worker, "extract_private_pdf", return_value=("Question text", False)), patch.object(worker, "generate_text", side_effect=error), self.assertLogs(worker.logger, level="WARNING") as logs:
                worker.process_one(self.db, self.job)
            self.assertEqual(self.job.status, "failed")
            self.assertNotIn("private provider diagnostic", self.job.error_message)
            self.assertNotIn("private provider diagnostic", str(logs.output))

    def test_success_remains_review_only_with_bounded_text_and_usage(self):
        with patch.object(worker, "extract_private_pdf", return_value=("x" * (worker.AI_MAX_INPUT_CHARS + 1), False)), patch.object(worker, "generate_text", return_value='{"questions":[{"question_text":"Draft","review_status":"accepted"}]}') as generate:
            worker.process_one(self.db, self.job)
        self.assertEqual(self.job.status, "needs_review")
        self.assertTrue(self.job.result_summary["review_required"])
        self.assertTrue(self.job.result_summary["text_truncated"])
        self.assertNotIn("review_status", self.job.result_summary["questions"][0])
        self.assertEqual(self.db.query(AIUsageRecord).count(), 1)

    def test_queue_fetch_is_bounded(self):
        for _ in range(4):
            self.db.add(PDFImportJob(user_id=self.job.user_id, original_filename="more.pdf", storage_path="more.pdf", status="queued"))
        self.db.commit()
        with patch.object(worker, "SessionLocal", sessionmaker(bind=self.engine)), patch.object(worker, "PDF_WORKER_BATCH_SIZE", 2), patch.object(worker, "process_one") as process:
            self.assertEqual(worker.process_queued_batch(), 2)
            self.assertEqual(process.call_count, 2)


class PdfProviderBoundsTests(unittest.TestCase):
    def test_provider_read_is_bounded_and_oversized_payload_is_safe(self):
        body = io.BytesIO(b"x" * (gemini.MAX_PROVIDER_RESPONSE_BYTES + 100))
        with patch.object(gemini, "GEMINI_API_KEY", "fixture-only"), patch.object(gemini.urllib.request, "urlopen", return_value=body):
            with self.assertRaisesRegex(gemini.AIProviderError, "size limit"):
                gemini.generate_text("fixture prompt")

    def test_invalid_provider_encoding_and_parts_return_safe_errors(self):
        for raw in [b"\xff", b'{"candidates":[{"content":{"parts":["private malformed payload"]}}]}']:
            with patch.object(gemini, "GEMINI_API_KEY", "fixture-only"), patch.object(gemini.urllib.request, "urlopen", return_value=io.BytesIO(raw)):
                with self.assertRaises(gemini.AIProviderError) as caught:
                    gemini.generate_text("fixture prompt")
                self.assertNotIn("private malformed payload", str(caught.exception))

if __name__ == "__main__":
    unittest.main()
