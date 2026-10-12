import sys
import types
import unittest
from unittest.mock import patch
from pathlib import Path
from scripts import process_pdf_imports as worker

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

if __name__ == "__main__":
    unittest.main()
