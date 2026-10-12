# Optional OCR for scanned PDF imports

The PDF worker extracts selectable text by default. OCR is deliberately opt-in because rendering and OCR increase CPU and memory use.

On a Debian/Ubuntu worker, install system dependencies and Python extras:

```bash
sudo apt-get update
sudo apt-get install -y tesseract-ocr poppler-utils
cd backend
python -m pip install -r requirements-ocr.txt
```

Set `PDF_OCR_ENABLED=true` only on the persistent worker. Restart the worker after changing configuration. The worker renders one page at a time, respects `MAX_PDF_PAGES`, limits extracted text sent to Gemini, and records that OCR was used in the draft summary. The configured Tesseract language is currently English (`eng`). OCR output can be inaccurate; every candidate remains a draft and requires an authorized human reviewer before entering the shared question bank.

Do not enable OCR on Vercel functions. Keep PDF processing on the persistent EC2 worker with private durable storage.
