from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from app.core.database import Base
from app.models import (ClassMembership, College, CollegeSyllabusSelection, Cohort, Program, Question, SemesterOffering, StudentStudyProfile, StudentSubjectEnrollment, Subject, SyllabusVersion, SyllabusVersionSubject, SyllabusVersionTopic, SyllabusVersionUnit, Topic, Unit, User)


class RevisionFixture:
    """Shared revision/flashcard data with no discoverable test methods."""
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.college = College(name="Revision College", slug="revision-college")
        self.db.add(self.college); self.db.flush()
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.user = User(email="revision-student@example.test", password_hash="x", college_id=self.college.id)
        self.db.add_all([self.cohort, self.user]); self.db.flush()
        self.program = Program(college="Revision Catalog", branch="CSE", year=1, semester=1)
        self.db.add(self.program); self.db.flush()
        self.subject = Subject(program_id=self.program.id, code="REV101", name="Revision Mathematics", type="theory")
        self.db.add(self.subject); self.db.flush()
        self.unit = Unit(subject_id=self.subject.id, number=1, title="Foundations")
        self.db.add(self.unit); self.db.flush()
        self.topic = Topic(unit_id=self.unit.id, code="REV101-U1-T1", name="Functions")
        self.db.add(self.topic); self.db.flush()
        self.question = Question(
            topic_id=self.topic.id, exam_year=2025, exam_type="end-sem", question_no="1a",
            question_text="Choose the correct statement.", marks=2, category="pyq",
            question_type="single_choice", options=[
                {"key": "A", "text": "Correct answer", "is_correct": True},
                {"key": "B", "text": "Incorrect answer", "is_correct": False},
            ], answer_text="A", solution_text="The first statement is correct.",
            answer_verified=True, solution_verified=True,
        )
        self.db.add(self.question); self.db.flush()
        self.db.add(ClassMembership(user_id=self.user.id, cohort_id=self.cohort.id, role="student", is_active=True))
        version = SyllabusVersion(code="REV-TEST", title="Revision test syllabus", academic_year="2026-2027", status="published")
        self.db.add(version); self.db.flush()
        vs = SyllabusVersionSubject(syllabus_version_id=version.id, subject_id=self.subject.id, position=1)
        self.db.add(vs); self.db.flush()
        vu = SyllabusVersionUnit(version_subject_id=vs.id, unit_id=self.unit.id, position=1)
        self.db.add(vu); self.db.flush()
        self.db.add(SyllabusVersionTopic(version_unit_id=vu.id, topic_id=self.topic.id, position=1))
        self.db.add(CollegeSyllabusSelection(cohort_id=self.cohort.id, syllabus_version_id=version.id, is_active=True))
        offering = SemesterOffering(cohort_id=self.cohort.id, semester=1, academic_year="2026-2027", is_active=True)
        self.db.add(offering)
        self.db.add(StudentStudyProfile(user_id=self.user.id, college_id=self.college.id, cohort_id=self.cohort.id, semester=1, setup_complete=True))
        self.db.flush()
        self.db.add(StudentSubjectEnrollment(user_id=self.user.id, semester_offering_id=offering.id, version_subject_id=vs.id, is_active=True))
        self.db.commit()


    def tearDown(self):
        self.db.close(); self.engine.dispose()
