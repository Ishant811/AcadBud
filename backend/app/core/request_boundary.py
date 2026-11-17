"""Bound request bodies before multipart/JSON parsing and redact production faults."""
import logging
import re
from tempfile import SpooledTemporaryFile

from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse

from app.core import config

logger = logging.getLogger("acadbud.http")
MAX_AUTHORIZATION_BYTES = 16 * 1024
JSON_BODY_LIMIT = 1024 * 1024
PDF_REVIEW_BODY_LIMIT = 32 * 1024 * 1024
MULTIPART_OVERHEAD = 64 * 1024
# identity_mapping permits 128,000 characters, including four-byte UTF-8.
PACKAGE_FORM_OVERHEAD = MULTIPART_OVERHEAD + 4 * 128000


class RequestBoundaryMiddleware:
    def __init__(self, app, *, json_limit=JSON_BODY_LIMIT, upload_limits=None):
        self.app = app
        self.json_limit = json_limit
        self.upload_limits = upload_limits if upload_limits is not None else {
            "/images": config.MAX_IMAGE_BYTES + MULTIPART_OVERHEAD,
            "/imports/pdf": config.MAX_PDF_BYTES + MULTIPART_OVERHEAD,
            "/questions/import-csv": 10 * 1024 * 1024 + MULTIPART_OVERHEAD,
            "/admin/curriculum/import-csv": 5 * 1024 * 1024 + MULTIPART_OVERHEAD,
            "/admin/curriculum/packages/preview": 10 * 1024 * 1024 + PACKAGE_FORM_OVERHEAD,
            "/admin/curriculum/packages/import": 10 * 1024 * 1024 + PACKAGE_FORM_OVERHEAD,
        }

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        started = finished = False

        async def tracked_send(message):
            nonlocal started, finished
            if message["type"] == "http.response.start":
                started = True
            elif message["type"] == "http.response.body" and not message.get("more_body", False):
                finished = True
            await send(message)

        try:
            return await self._bounded_request(scope, receive, tracked_send)
        except Exception as exc:
            if config.APP_ENV != "production":
                raise
            # Never include exception text/tracebacks, request values, SQL
            # parameters, bearer tokens or document content in production logs.
            logger.error("Request failed", extra={
                "error_type": type(exc).__name__, "method": scope.get("method"),
                "route": getattr(scope.get("route"), "path", "unmatched"),
            })
            try:
                if not started:
                    response = JSONResponse({"detail": "The request could not be completed. Please try again."}, status_code=500)
                    await response(scope, receive, tracked_send)
                elif not finished:
                    # A stream already sent its headers. End it without appending
                    # diagnostics or rethrowing sensitive exceptions to server logs.
                    await tracked_send({"type": "http.response.body", "body": b"", "more_body": False})
            except Exception:
                # A disconnect or content-length failure while ending a broken
                # stream must not re-expose the original exception through chaining.
                logger.warning("Error response could not be delivered")

    async def _bounded_request(self, scope, receive, send):
        headers = scope.get("headers", [])
        authorization = [value for name, value in headers if name.lower() == b"authorization"]
        if len(authorization) > 1 or any(len(value) > MAX_AUTHORIZATION_BYTES for value in authorization):
            return await JSONResponse({"detail": "Invalid authentication header"}, status_code=401)(scope, receive, send)
        path = scope.get("path", "").rstrip("/")
        limit = self.upload_limits.get(path, self.json_limit)
        # Existing admin review accepts 200 decisions with 20,000-character
        # questions. Keep that bounded bulk workflow above the ordinary JSON cap.
        if scope.get("method") == "POST" and re.fullmatch(r"/imports/pdf/[0-9]+/review", path):
            limit = PDF_REVIEW_BODY_LIMIT
        lengths = [value for name, value in headers if name.lower() == b"content-length"]
        has_transfer_encoding = any(name.lower() == b"transfer-encoding" for name, _ in headers)
        if len(lengths) > 1 or (lengths and (has_transfer_encoding or not re.fullmatch(rb"[0-9]{1,12}", lengths[0]))):
            return await JSONResponse({"detail": "Invalid request length"}, status_code=400)(scope, receive, send)
        declared = int(lengths[0]) if lengths else None
        if declared is not None and declared > limit:
            return await JSONResponse({"detail": "Request body is too large"}, status_code=413)(scope, receive, send)
        if scope.get("method") in {"GET", "HEAD", "OPTIONS"} and not declared and not has_transfer_encoding:
            return await self.app(scope, receive, send)

        # Large accepted uploads spill into an OS-private temporary file. No
        # parser or route runs until the complete transport body is within limit.
        with SpooledTemporaryFile(max_size=256 * 1024, mode="w+b") as body:
            total = 0
            while True:
                message = await receive()
                if message["type"] == "http.disconnect":
                    return
                chunk = message.get("body", b"")
                total += len(chunk)
                if total > limit:
                    return await JSONResponse({"detail": "Request body is too large"}, status_code=413)(scope, receive, send)
                await run_in_threadpool(body.write, chunk)
                if not message.get("more_body", False):
                    break
            if declared is not None and total != declared:
                return await JSONResponse({"detail": "Invalid request length"}, status_code=400)(scope, receive, send)
            await run_in_threadpool(body.seek, 0)
            replayed = False

            async def replay():
                nonlocal replayed
                if replayed:
                    return await receive()
                chunk = await run_in_threadpool(body.read, 64 * 1024)
                more = body.tell() < total
                replayed = not more
                return {"type": "http.request", "body": chunk, "more_body": more}

            return await self.app(scope, replay, send)
