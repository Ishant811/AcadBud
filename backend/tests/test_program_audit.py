import unittest
import sys
import types

try:
    import bcrypt  # noqa: F401
except ModuleNotFoundError:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import AuditEvent, Program, User
from app.routers.programs import create_program
from app.schemas.program import ProgramCreate


class ProgramAuditTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.admin = User(email="program-admin@example.test", password_hash="test-only", role="admin")
        self.db.add(self.admin)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_program_creation_is_audited_in_same_database_transaction(self):
        program = create_program(
            ProgramCreate(college="Example Institute", branch="CSE", year=1, semester=1),
            _admin=self.admin,
            db=self.db,
        )
        event = self.db.query(AuditEvent).filter_by(action="program.created", resource_id=str(program.id)).one()
        self.assertEqual(event.actor_user_id, self.admin.id)
        self.assertEqual(event.resource_type, "program")
        self.assertEqual({key: value for key, value in event.event_data.items() if key != "_audit"}, {
            "college": "Example Institute",
            "branch": "CSE",
            "year": 1,
            "semester": 1,
        })
        self.assertEqual(self.db.query(Program).filter_by(id=program.id).count(), 1)


if __name__ == "__main__":
    unittest.main()
