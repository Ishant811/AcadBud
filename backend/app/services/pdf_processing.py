"""Bounded parser execution and provider-result contracts for PDF drafts."""
import json
import os
from pathlib import Path
import signal
import subprocess

from pydantic import BaseModel, Field, ValidationError
from app.services.pdf_extraction import PdfExtractionError
from app.core.parser_sandbox import ParserSandboxUnavailable, parser_command


def extract_private_pdf(path, *, root, max_bytes, max_pages, max_chars, ocr_enabled, timeout):
    path = Path(path).resolve()
    if path.parent != Path(root).resolve() or path.suffix.lower() != ".pdf" or not path.is_file():
        raise PdfExtractionError("Private source PDF is missing or outside private storage")
    if path.stat().st_size > max_bytes:
        raise PdfExtractionError("Private source PDF exceeds the configured size limit")
    environment = {key: value for key, value in os.environ.items() if key.upper() in {"PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "LANG", "LC_ALL", "TESSDATA_PREFIX"}}
    environment.update({"PYTHON_DOTENV_DISABLED": "1", "PYTHONIOENCODING": "utf-8"})
    try:
        command, sandbox_path = parser_command("pdf_extraction", source=path)
        process = subprocess.Popen(command, cwd=Path(__file__).resolve().parents[2], env=environment, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8", start_new_session=os.name != "nt")
    except (OSError, ParserSandboxUnavailable):
        raise PdfExtractionError("PDF isolation is unavailable. Ask support to check the parser sandbox.") from None
    try:
        output, _ = process.communicate(json.dumps({"path": sandbox_path, "max_pages": max_pages, "max_chars": max_chars, "ocr_enabled": ocr_enabled}), timeout=timeout)
    except subprocess.TimeoutExpired:
        if os.name != "nt":
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        else:
            # Terminate the parser's OCR descendants too, using only its PID.
            try:
                subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10, check=False)
            except (OSError, subprocess.SubprocessError):
                pass  # The direct child is still terminated and reaped below.
            finally:
                process.kill()
        process.communicate()
        raise PdfExtractionError("PDF extraction exceeded its time limit. Try a smaller or simpler PDF.") from None
    try:
        result = json.loads(output)
        if process.returncode or not isinstance(result, dict):
            raise ValueError
        if result.get("error"):
            raise PdfExtractionError(result["error"])
        if not isinstance(result.get("text"), str) or len(result["text"]) > max_chars + 1 or not isinstance(result.get("used_ocr"), bool):
            raise ValueError
        return result["text"], result["used_ocr"]
    except (ValueError, TypeError) as exc:
        if isinstance(exc, PdfExtractionError):
            raise
        raise PdfExtractionError("PDF extraction could not complete safely. Try a smaller or simpler PDF.") from None


class PdfDraftQuestion(BaseModel):
    question_text: str = Field(min_length=1, max_length=20000)
    question_no: str | None = Field(default=None, max_length=10)
    marks: int | None = Field(default=None, ge=0, le=100)
    page_reference: str | int | None = Field(default=None)


class PdfDraftResult(BaseModel):
    questions: list[PdfDraftQuestion] = Field(max_length=200)
    warnings: list[str] = Field(default_factory=list, max_length=50)
    source_pages: list[int] = Field(default_factory=list, max_length=200)


def parse_draft_result(raw, max_pages):
    try:
        if len(raw) > 1024 * 1024:
            raise ValueError
        result = PdfDraftResult.model_validate_json(raw).model_dump()
        if any(len(item) > 1000 for item in result["warnings"]) or any(not 1 <= page <= max_pages for page in result["source_pages"]):
            raise ValueError
        if any(isinstance(question["page_reference"], str) and len(question["page_reference"]) > 120 for question in result["questions"]):
            raise ValueError
        return result
    except (ValidationError, ValueError, TypeError):
        raise PdfExtractionError("AI returned an unexpected extraction format. No questions were imported.") from None
