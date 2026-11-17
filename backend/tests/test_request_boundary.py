"""Transport limits apply before parsing; production faults never echo values."""
import unittest
from tempfile import SpooledTemporaryFile
from unittest.mock import patch

from fastapi import FastAPI, File, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

from app.core import config
from app.core.request_boundary import MAX_AUTHORIZATION_BYTES, PACKAGE_FORM_OVERHEAD, RequestBoundaryMiddleware
from app.schemas.pdf_review import PDFReviewIn


class RequestBoundaryTests(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.app = FastAPI()
        self.app.add_middleware(RequestBoundaryMiddleware, json_limit=64, upload_limits={"/upload": 400})
        self.app.add_middleware(CORSMiddleware, allow_origins=["https://app.example.test"])

        @self.app.post("/echo")
        async def echo(request: Request):
            self.calls.append("echo")
            return {"body": (await request.body()).decode()}

        @self.app.post("/upload")
        async def upload(file: UploadFile = File(...)):
            self.calls.append("upload")
            return {"size": len(await file.read())}

        @self.app.get("/failure/{identifier}")
        def failure(identifier: str):
            raise RuntimeError("private-document-and-token-fixture")

        self.client = TestClient(self.app)
        self.addCleanup(self.client.close)

    def test_declared_and_chunked_oversize_bodies_never_enter_handler(self):
        for content in (b"x" * 65, iter([b"x" * 32, b"y" * 33])):
            response = self.client.post("/echo", content=content)
            self.assertEqual(response.status_code, 413, response.text)
        self.assertEqual(self.calls, [])

    def test_valid_json_and_multipart_are_replayed_without_truncation(self):
        self.assertEqual(self.client.post("/echo", content=b'{"ok":true}').json(), {"body": '{"ok":true}'})
        response = self.client.post("/upload", files={"file": ("test.txt", b"x" * 128, "text/plain")})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json(), {"size": 128})

    def test_package_limit_preserves_archive_and_full_unicode_mapping_allowance(self):
        app = FastAPI()
        app.add_middleware(RequestBoundaryMiddleware)
        @app.post("/admin/curriculum/packages/import")
        async def accepted(request: Request):
            return {"size": len(await request.body())}
        client = TestClient(app)
        self.addCleanup(client.close)
        size = 10 * 1024 * 1024 + 4 * 128000
        response = client.post("/admin/curriculum/packages/import", content=b"x" * size)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["size"], size)
        response = client.post("/admin/curriculum/packages/import", content=b"", headers={"Content-Length": str(10 * 1024 * 1024 + PACKAGE_FORM_OVERHEAD + 1)})
        self.assertEqual(response.status_code, 413)

    def test_full_existing_pdf_review_batch_remains_accepted(self):
        app = FastAPI()
        app.add_middleware(RequestBoundaryMiddleware)
        @app.post("/imports/pdf/{job_id}/review")
        def reviewed(job_id: int, body: PDFReviewIn):
            return {"count": len(body.decisions)}
        client = TestClient(app)
        self.addCleanup(client.close)
        payload = {"decisions": [{"candidate_index": index, "accepted": True,
                    "topic_id": 1, "exam_year": 2026, "exam_type": "end-sem",
                    "question_no": "1", "question_text": "x" * 20000, "marks": 2}
                    for index in range(200)]}
        response = client.post("/imports/pdf/1/review", json=payload)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json(), {"count": 200})

    def test_invalid_duplicate_and_false_content_lengths_are_rejected(self):
        for headers in (
            {"Content-Length": "-1"}, {"Content-Length": "1"},
            {"Content-Length": "1, 2"}, [("Content-Length", "2"), ("Content-Length", "2")],
            {"Content-Length": "2", "Transfer-Encoding": "chunked"},
        ):
            response = self.client.post("/echo", content=b"xx", headers=headers)
            self.assertEqual(response.status_code, 400, response.text)
        self.assertEqual(self.calls, [])

    def test_oversized_authentication_header_rejected_before_handler(self):
        response = self.client.post("/echo", content=b"ok", headers={"Authorization": "Bearer " + "x" * MAX_AUTHORIZATION_BYTES})
        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.calls, [])

    def test_duplicate_authentication_headers_are_not_ambiguous(self):
        response = self.client.post("/echo", content=b"ok", headers=[("Authorization", "Bearer first"), ("Authorization", "Bearer second")])
        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.calls, [])

    def test_production_fault_redacts_message_traceback_and_path_values(self):
        with patch.object(config, "APP_ENV", "production"), self.assertLogs("acadbud.http", level="ERROR") as logs:
            response = self.client.get("/failure/private-path-value?secret=private-query-value", headers={"Origin": "https://app.example.test"})
        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.headers["access-control-allow-origin"], "https://app.example.test")
        self.assertNotIn("private", response.text)
        self.assertIsNone(logs.records[0].exc_info)
        self.assertEqual(logs.records[0].route, "/failure/{identifier}")
        self.assertNotIn("private", " ".join(logs.output))

    def test_test_fault_retains_debuggability(self):
        with patch.object(config, "APP_ENV", "test"), self.assertRaisesRegex(RuntimeError, "private-document"):
            self.client.get("/failure/example")

    def test_spooled_body_closes_after_accepted_and_rejected_chunked_requests(self):
        files = []
        def spool(*args, **kwargs):
            file = SpooledTemporaryFile(*args, **kwargs)
            files.append(file)
            return file
        with patch("app.core.request_boundary.SpooledTemporaryFile", side_effect=spool):
            self.assertEqual(self.client.post("/echo", content=b"ok").status_code, 200)
            self.assertEqual(self.client.post("/echo", content=iter([b"x" * 65])).status_code, 413)
        self.assertEqual(len(files), 2)
        self.assertTrue(all(file.closed for file in files))


class RequestBoundaryTransportTests(unittest.IsolatedAsyncioTestCase):
    async def test_actual_asgi_chunks_are_counted_together_before_dispatch(self):
        dispatched = []
        async def app(scope, receive, send):
            dispatched.append(True)
        messages = iter([
            {"type": "http.request", "body": b"xx", "more_body": True},
            {"type": "http.request", "body": b"yyy", "more_body": False},
        ])
        sent = []
        async def receive():
            return next(messages)
        async def send(message):
            sent.append(message)
        scope = {"type": "http", "method": "POST", "path": "/example", "headers": []}
        await RequestBoundaryMiddleware(app, json_limit=4)(scope, receive, send)
        self.assertEqual(sent[0]["status"], 413)
        self.assertEqual(dispatched, [])

    async def test_partial_upload_disconnect_closes_spool_without_dispatch(self):
        dispatched, files, sent = [], [], []
        async def app(scope, receive, send):
            dispatched.append(True)
        messages = iter([
            {"type": "http.request", "body": b"xx", "more_body": True},
            {"type": "http.disconnect"},
        ])
        async def receive():
            return next(messages)
        async def send(message):
            sent.append(message)
        def spool(*args, **kwargs):
            file = SpooledTemporaryFile(*args, **kwargs)
            files.append(file)
            return file
        with patch("app.core.request_boundary.SpooledTemporaryFile", side_effect=spool):
            await RequestBoundaryMiddleware(app)({"type": "http", "method": "POST", "path": "/example", "headers": []}, receive, send)
        self.assertEqual(dispatched, [])
        self.assertEqual(sent, [])
        self.assertEqual(len(files), 1)
        self.assertTrue(files[0].closed)


if __name__ == "__main__":
    unittest.main()
