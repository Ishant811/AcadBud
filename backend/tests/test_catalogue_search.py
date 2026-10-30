from app.models import (Question, Topic, Program, Subject, Unit, SyllabusVersion, SyllabusVersionSubject, SyllabusVersionUnit, SyllabusVersionTopic)
from app.routers.search import search_catalogue
from tests.test_backend import SeededDatabase


class CatalogueSearchTests(SeededDatabase):
    def setUp(self):
        super().setUp()
        # Public access requires an explicitly public, published version and
        # an explicitly public question record.
        version = SyllabusVersion(code="PUBLIC-TEST", title="Public test syllabus", academic_year="2025-2026", status="published", is_public=True)
        self.session.add(version); self.session.flush()
        subjects = self.session.query(Subject).all()
        for s_pos, subject in enumerate(subjects, start=1):
            vs = SyllabusVersionSubject(syllabus_version_id=version.id, subject_id=subject.id, position=s_pos)
            self.session.add(vs); self.session.flush()
            units = self.session.query(Unit).filter_by(subject_id=subject.id).order_by(Unit.number).all()
            for u_pos, unit in enumerate(units, start=1):
                vu = SyllabusVersionUnit(version_subject_id=vs.id, unit_id=unit.id, position=u_pos)
                self.session.add(vu); self.session.flush()
                topics = self.session.query(Topic).filter_by(unit_id=unit.id).all()
                for t_pos, topic in enumerate(topics, start=1):
                    self.session.add(SyllabusVersionTopic(version_unit_id=vu.id, topic_id=topic.id, position=t_pos))
        for question in self.session.query(Question).all():
            question.is_public = True
        self.session.commit()

    def test_unpublished_or_non_public_catalogue_content_is_not_searchable(self):
        # A question that is not explicitly public is not returned, even when
        # its topic is in a public published syllabus.
        topic = self.session.query(Topic).filter_by(code="PHY101-U1-T1").one()
        private = Question(topic_id=topic.id, exam_year=2025, exam_type="end-sem", question_no="PRIVATE", question_text="private-only marker", marks=2, category="pyq", is_public=False)
        self.session.add(private); self.session.commit()
        result = search_catalogue(q="private-only marker", category="pyq", limit=6, db=self.session)
        self.assertFalse(any(item["question_no"] == "PRIVATE" for item in result["questions"]))

    def test_search_returns_subject_topic_and_public_question_matches(self):
        subject_result = search_catalogue(q="Physics", category="pyq", limit=6, db=self.session)
        result = search_catalogue(q="interference", category="pyq", limit=6, db=self.session)
        self.assertTrue(any("Physics" in item["name"] for item in subject_result["subjects"]))
        self.assertTrue(any("interference" in item["name"].lower() for item in result["topics"]))
        self.assertTrue(any("interference" in item["question_text"].lower() for item in result["questions"]))

    def test_question_search_never_exposes_answer_keys(self):
        topic = self.session.query(Topic).filter_by(code="PHY101-U1-T1").one()
        self.session.add(Question(
            topic_id=topic.id,
            exam_year=2025,
            exam_type="end-sem",
            question_no="Q9",
            question_text="Search visibility test for correct option",
            marks=2,
            category="pyq",
            question_type="single_choice",
            options=[{"key": "A", "text": "Correct", "is_correct": True}, {"key": "B", "text": "Wrong", "is_correct": False}],
            answer_text="Secret answer",
            solution_text="Secret solution",
            is_public=True,
        ))
        self.session.commit()
        result = search_catalogue(q="correct option", category="pyq", limit=6, db=self.session)
        question = next(item for item in result["questions"] if item["question_no"] == "Q9")
        self.assertNotIn("answer_text", question)
        self.assertNotIn("solution_text", question)
        self.assertNotIn("is_correct", str(question["options"]))

    def test_search_can_filter_to_practice_questions(self):
        result = search_catalogue(q="practice", category="practice", limit=6, db=self.session)
        self.assertTrue(all(item["category"] == "practice" for item in result["questions"]))
