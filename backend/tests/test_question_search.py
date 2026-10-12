import unittest

from app.models import Question, Topic
from app.services.questions import list_questions
from tests.test_backend import SeededDatabase


class QuestionSearchTests(SeededDatabase):
    def test_search_matches_question_text_and_paper_metadata(self):
        topic = self.session.query(Topic).filter_by(code="PHY101-U1-T1").one()
        self.session.add(Question(
            topic_id=topic.id,
            exam_year=2025,
            exam_type="end-sem",
            question_no="Q7(b)",
            paper_code="SET-Z-2025",
            question_text="Explain a basic concept",
            marks=5,
            category="pyq",
        ))
        self.session.commit()

        self.assertEqual(len(list_questions(self.session, search="basic concept")), 1)
        self.assertEqual(len(list_questions(self.session, search="SET-Z-2025")), 1)
        self.assertEqual(len(list_questions(self.session, search="Q7(b)")), 1)


if __name__ == "__main__":
    unittest.main()
