import io
import unittest

from starlette.datastructures import UploadFile

from fastapi import HTTPException

from app.models import Question, Topic, User
from app.routers.questions import import_questions_csv, update_question
from app.schemas.question import QuestionUpdate
from test_backend import SeededDatabase


class QuestionCsvImportTests(SeededDatabase):
    def setUp(self):
        super().setUp()
        self.editor = User(email="editor@example.com", password_hash="x")
        self.other = User(email="other@example.com", password_hash="x")
        self.session.add_all([self.editor, self.other])
        self.session.commit()

    def test_csv_import_accepts_long_latex_and_structured_options(self):
        csv_text = (
            "subject_code,topic_code,exam_year,exam_type,question_no,question_text,marks,category,paper_code,question_type,options_json,answer_text\n"
            'PHY101,PHY101-U1-T1,2026,end-sem,Q1,"Find the inverse of $A$",5,pyq,Set A,single_choice,"[{""key"":""A"",""text"":""Option A"",""is_correct"":true},{""key"":""B"",""text"":""Option B"",""is_correct"":false}]",A\n'
        )
        upload = UploadFile(filename="questions.csv", file=io.BytesIO(csv_text.encode()))
        result = import_questions_csv(upload, self.editor, self.session)
        self.assertEqual(result["created"], 1)
        self.assertEqual(result["errors"], [])
        question = self.session.query(Question).filter_by(paper_code="Set A").one()
        self.assertEqual(question.question_type, "single_choice")
        self.assertEqual(question.options[0]["key"], "A")

    def test_csv_import_reports_bad_rows_and_continues(self):
        csv_text = (
            "subject_code,topic_code,exam_year,exam_type,question_no,question_text,marks\n"
            "PHY101,UNKNOWN,2026,end-sem,Q1,Unknown topic,5\n"
            "PHY101,PHY101-U1-T1,2026,end-sem,Q2,Valid question,5\n"
        )
        upload = UploadFile(filename="questions.csv", file=io.BytesIO(csv_text.encode()))
        result = import_questions_csv(upload, self.editor, self.session)
        self.assertEqual(result["created"], 1)
        self.assertEqual(len(result["errors"]), 1)
        self.assertIn("Unknown topic", result["errors"][0]["error"])

    def test_contributor_cannot_edit_another_contributors_question(self):
        topic = self.session.query(Topic).filter_by(code="PHY101-U1-T1").one()
        question = Question(
            topic_id=topic.id,
            created_by_user_id=self.editor.id,
            exam_year=2026,
            exam_type="end-sem",
            question_no="OWNED-1",
            question_text="Owner's question",
            marks=5,
            category="pyq",
        )
        self.session.add(question)
        self.session.commit()
        with self.assertRaises(HTTPException) as caught:
            update_question(question.id, QuestionUpdate(question_text="Tampered"), self.other, self.session)
        self.assertEqual(caught.exception.status_code, 403)
        self.session.refresh(question)
        self.assertEqual(question.question_text, "Owner's question")

    def test_csv_import_rejects_non_csv(self):
        upload = UploadFile(filename="questions.txt", file=io.BytesIO(b"not csv"))
        with self.assertRaises(Exception) as caught:
            import_questions_csv(upload, self.editor, self.session)
        self.assertEqual(getattr(caught.exception, "status_code", None), 415)


if __name__ == "__main__":
    unittest.main()
