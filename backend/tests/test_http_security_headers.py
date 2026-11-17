import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient
from app.core.http_security import secure_responses


class HttpSecurityHeaderTests(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.middleware("http")(secure_responses)

        @app.get("/public")
        def public():
            return {"ok": True}

        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()

    def test_private_and_rejected_requests_cannot_be_cached(self):
        for path, headers in [("/public", {"Authorization": "Bearer test"}), ("/missing", {"Authorization": "Bearer test"}), ("/me/missing", {}), ("/auth/missing", {})]:
            with self.subTest(path=path):
                response = self.client.get(path, headers=headers)
                self.assertEqual(response.headers["cache-control"], "no-store")
                self.assertEqual(response.headers["pragma"], "no-cache")

    def test_public_content_retains_cache_policy_and_security_headers(self):
        response = self.client.get("/public")
        self.assertNotIn("cache-control", response.headers)
        self.assertEqual(response.headers["x-content-type-options"], "nosniff")
        self.assertEqual(response.headers["x-frame-options"], "DENY")
        self.assertEqual(response.headers["referrer-policy"], "strict-origin-when-cross-origin")
