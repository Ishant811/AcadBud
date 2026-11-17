"""Every declared authenticated handler rejects anonymous direct HTTP calls."""
import re
import unittest
from unittest.mock import Mock

from fastapi.testclient import TestClient

from app.core.database import get_db
from app.main import app
from scripts.audit_route_inventory import inventory


class RouteAuthenticationInventoryTests(unittest.TestCase):
    def test_all_declared_authenticated_routes_fail_closed_without_credentials(self):
        database = Mock(name="database_must_not_be_queried")
        previous = app.dependency_overrides.copy()
        app.dependency_overrides.clear()
        def isolated_db():
            yield database
        app.dependency_overrides[get_db] = isolated_db
        try:
            guarded = [row for row in inventory()["routes"] if set(row["dependencies"]) & {
                "get_current_user", "require_admin", "require_question_editor",
            }]
            self.assertGreater(len(guarded), 130)
            client = TestClient(app, follow_redirects=True)
            try:
                for row in guarded:
                    path = re.sub(r"\{[^}]+\}", "987654321", row["path"])
                    with self.subTest(method=row["method"], path=row["path"]):
                        response = client.request(row["method"], path)
                        self.assertEqual(response.status_code, 401, response.text)
                database.assert_not_called()
                self.assertEqual(database.mock_calls, [], "No protected handler may query the database anonymously")
            finally:
                client.close()
        finally:
            app.dependency_overrides.clear()
            app.dependency_overrides.update(previous)


if __name__ == "__main__":
    unittest.main()
