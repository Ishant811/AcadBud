"""Pagination and recipient isolation for the private notification inbox."""
import unittest
from datetime import datetime, timezone

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import Notification, User
from app.routers.notifications import list_my_notifications


class NotificationPaginationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.user = User(email="student@example.com", password_hash="x")
        self.other = User(email="other@example.com", password_hash="x")
        self.db.add_all([self.user, self.other])
        self.db.flush()
        self.rows = [
            Notification(user_id=self.user.id, title=f"Notice {n}", body=f"Body {n}", channel="in_app", delivery_status="sent")
            for n in range(1, 6)
        ]
        self.db.add_all(self.rows)
        self.db.add(Notification(user_id=self.other.id, title="Private elsewhere", body="Do not leak", channel="in_app", delivery_status="sent"))
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_offset_returns_next_page_in_newest_first_order_for_current_user_only(self):
        first_page = list_my_notifications(unread_only=False, limit=2, offset=0, user=self.user, db=self.db)
        next_page = list_my_notifications(unread_only=False, limit=2, offset=2, user=self.user, db=self.db)
        self.assertEqual([item.id for item in first_page], sorted([item.id for item in self.rows], reverse=True)[:2])
        self.assertEqual([item.id for item in next_page], sorted([item.id for item in self.rows], reverse=True)[2:4])
        self.assertFalse(any(item.title == "Private elsewhere" for item in first_page + next_page))

    def test_unread_filter_is_applied_before_pagination(self):
        newest = max(self.rows, key=lambda item: item.id)
        newest.read_at = datetime.now(timezone.utc)
        self.db.commit()
        rows = list_my_notifications(unread_only=True, limit=10, offset=0, user=self.user, db=self.db)
        self.assertNotIn(newest.id, [item.id for item in rows])
        self.assertEqual(len(rows), 4)


if __name__ == "__main__":
    unittest.main()
