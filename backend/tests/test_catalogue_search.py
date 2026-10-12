from app.models import Question, Topic
from app.routers.search import search_catalogue
from tests.test_backend import SeededDatabase


class CatalogueSearchTests(SeededDatabase):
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
