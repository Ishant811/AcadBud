import io
import unittest

from starlette.datastructures import UploadFile

from fastapi import HTTPException

from app.models import AuditEvent, Question, SyllabusVersion, SyllabusVersionSubject, SyllabusVersionTopic, SyllabusVersionUnit, Topic, Unit, User
from app.routers.questions import import_questions_csv, list_question_csv_targets, preview_questions_csv, update_question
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

    def published_edition(self):
        topic = self.session.query(Topic).filter_by(code="PHY101-U1-T1").one()
        unit = self.session.get(Unit, topic.unit_id)
        edition = SyllabusVersion(code="TEST-CURRENT", title="Current syllabus", academic_year="2026-2027", status="published")
        self.session.add(edition)
        self.session.flush()
        for semester, code in ((1, "PHY101"), (2, "PHY201")):
            course = SyllabusVersionSubject(syllabus_version_id=edition.id, subject_id=unit.subject_id,
                semester=semester, position=1, code_override=code, name_override="Applied Physics")
            self.session.add(course)
            self.session.flush()
            placement = SyllabusVersionUnit(version_subject_id=course.id, unit_id=unit.id, position=3, title_override="Applied Optics")
            self.session.add(placement)
            self.session.flush()
            self.session.add(SyllabusVersionTopic(version_unit_id=placement.id, topic_id=topic.id, position=1, name_override="Wave Interference"))
        self.session.commit()
        return edition.id, topic.id

    @staticmethod
    def scoped_csv(*rows):
        header = "subject_code,topic_code,exam_year,exam_type,question_no,question_text,marks,paper_code,curriculum_version,semester,source_subject_code,source_session\n"
        return UploadFile(filename="questions.csv", file=io.BytesIO((header + "\n".join(rows) + "\n").encode()))

    def test_preview_maps_semester_alias_and_imports_only_reviewed_ready_rows(self):
        edition_id, topic_id = self.published_edition()
        rows = (
            "PHY201,PHY101-U1-T1,2026,end-sem,1a,Describe optical interference,2,AKTU-311753,TEST-CURRENT,2,BAS101,2025-26",
            "PHY101,PHY101-U1-T1,2026,end-sem,1a,Same source identity,2,AKTU-311753,TEST-CURRENT,2,BAS101,2025-26",
            "PHY201,PHY101-U1-T2,2026,end-sem,1b,Topic outside the edition,2,AKTU-311753,TEST-CURRENT,2,BAS101,2025-26",
            "PHY201,PHY101-U1-T1,2026,end-sem,1c,Wrong semester,2,AKTU-311753,TEST-CURRENT,1,BAS101,2025-26",
        )
        targets = list_question_csv_targets(self.editor, self.session)
        self.assertEqual(targets, [{"id": edition_id, "code": "TEST-CURRENT", "title": "Current syllabus", "semesters": [1, 2]}])
        before = self.session.query(Question).count(), self.session.query(AuditEvent).count()
        preview = preview_questions_csv(edition_id, 2, self.scoped_csv(*rows), self.editor, self.session)
        self.assertEqual((preview["ready"], preview["duplicates"], preview["errors"]), (1, 1, 2))
        self.assertEqual([row["status"] for row in preview["rows"]], ["ready", "duplicate", "error", "error"])
        target = preview["rows"][0]["target"]
        self.assertEqual((target["topic_id"], target["subject_code"], target["unit_name"], target["topic_name"]),
                         (topic_id, "PHY201", "Applied Optics", "Wave Interference"))
        self.assertEqual(preview["rows"][0]["source_subject_code"], "BAS101")
        self.assertEqual(preview["rows"][0]["source_session"], "2025-26")
        self.assertEqual((self.session.query(Question).count(), self.session.query(AuditEvent).count()), before)

        result = import_questions_csv(self.scoped_csv(*rows), self.editor, self.session, syllabus_version_id=edition_id,
                                      semester=2, preview_fingerprint=preview["fingerprint"])
        self.assertEqual((result["created"], result["duplicates"], len(result["errors"])), (1, 1, 2))
        saved = self.session.query(Question).filter_by(paper_code="AKTU-311753").one()
        self.assertEqual(saved.topic_id, topic_id)
        self.assertFalse(saved.frequency_verified)

    def test_confirmation_rejects_changed_file_or_stale_duplicate_results(self):
        edition_id, _ = self.published_edition()
        row = "PHY201,PHY101-U1-T1,2026,end-sem,2a,Explain the pattern,2,PAPER-42,TEST-CURRENT,2,PHY101,2025-26"
        preview = preview_questions_csv(edition_id, 2, self.scoped_csv(row), self.editor, self.session)
        self.assertEqual(preview["ready"], 1)
        selection = dict(syllabus_version_id=edition_id, semester=2, preview_fingerprint=preview["fingerprint"])
        with self.assertRaises(HTTPException) as changed:
            import_questions_csv(self.scoped_csv(row.replace("Explain", "Describe")), self.editor, self.session, **selection)
        self.assertEqual(changed.exception.status_code, 409)
        self.assertEqual(self.session.query(Question).filter_by(paper_code="PAPER-42").count(), 0)
        import_questions_csv(self.scoped_csv(row), self.editor, self.session, **selection)
        with self.assertRaises(HTTPException) as replayed:
            import_questions_csv(self.scoped_csv(row), self.editor, self.session, **selection)
        self.assertEqual(replayed.exception.status_code, 409)
        self.assertEqual(self.session.query(Question).filter_by(paper_code="PAPER-42").count(), 1)

    def test_edition_csv_without_ui_selection_supports_non_package_versions(self):
        edition_id, topic_id = self.published_edition()
        row = "PHY201,PHY101-U1-T1,2026,end-sem,3a,Explain interference,2,PAPER-43,TEST-CURRENT,2,BAS101,2025-26"
        result = import_questions_csv(self.scoped_csv(row), self.editor, self.session)
        self.assertEqual(result["created"], 1)
        self.assertEqual(self.session.query(Question).filter_by(paper_code="PAPER-43").one().topic_id, topic_id)
        with self.assertRaises(HTTPException) as missing:
            import_questions_csv(self.scoped_csv(row), self.editor, self.session, syllabus_version_id=edition_id, semester=2)
        self.assertEqual(missing.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
