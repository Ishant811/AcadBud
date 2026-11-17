"""Disposable PDF/OCR parser. No database or provider credentials are required."""
import json
from pathlib import Path
import sys


class PdfExtractionError(ValueError):
    pass


def extract_reader_text(reader, path, *, ocr_enabled, max_chars, max_pages):
    parts = []
    size = 0
    for page_num, page in enumerate(reader.pages, 1):
        if page_num > max_pages:
            raise PdfExtractionError("PDF exceeds the configured page limit")
        text = (page.extract_text() or "").strip()
        if text:
            part = f"[Page {page_num}]\n{text}"
            parts.append((("\n\n" if parts else "") + part)[:max_chars + 1 - size])
            size += len(parts[-1])
        if size > max_chars:
            break
    extracted = "".join(parts)
    if extracted or not ocr_enabled:
        return extracted, False
    try:
        from pdf2image import convert_from_path
        import pytesseract
    except ImportError:
        raise PdfExtractionError("OCR is unavailable. Ask support to check worker OCR configuration.") from None
    for page_num in range(1, len(reader.pages) + 1):
        images = convert_from_path(str(path), first_page=page_num, last_page=page_num, dpi=160, fmt="png", timeout=30)
        try:
            if images:
                text = pytesseract.image_to_string(images[0], timeout=20).strip()
                if text:
                    part = f"[Page {page_num} · OCR]\n{text}"
                    parts.append((("\n\n" if parts else "") + part)[:max_chars + 1 - size])
                    size += len(parts[-1])
        finally:
            for image in images:
                image.close()
        if size > max_chars:
            break
    return "".join(parts), True


def main():
    options = json.load(sys.stdin)
    try:
        # Linux parser memory is independently capped; the worker service has
        # an additional cgroup cap. Windows relies on host process limits.
        if sys.platform == "linux":
            import resource
            resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024,) * 2)
        from pypdf import PdfReader
        with Path(options["path"]).open("rb") as source:
            reader = PdfReader(source, strict=True)
            if reader.is_encrypted:
                raise PdfExtractionError("Password-protected PDFs are not supported")
            if len(reader.pages) > options["max_pages"]:
                raise PdfExtractionError("PDF exceeds the configured page limit")
            text, used_ocr = extract_reader_text(reader, Path(options["path"]), ocr_enabled=options["ocr_enabled"], max_chars=options["max_chars"], max_pages=options["max_pages"])
        result = {"text": text, "used_ocr": used_ocr}
    except PdfExtractionError as exc:
        result = {"error": str(exc)}
    except Exception:
        result = {"error": "PDF extraction failed. Check that the file is a readable, supported PDF."}
    print(json.dumps(result))


if __name__ == "__main__":
    main()
