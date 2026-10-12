import unittest

from pydantic import ValidationError

from app.schemas.question import QuestionCreate, QuestionPublicOut, validate_structured_fields


class StructuredQuestionValidationTests(unittest.TestCase):
    def base(self, **changes):
        data = {
            "topic_id": 1,
            "exam_year": 2025,
            "exam_type": "end-sem",
            "question_no": "Q1(a)",
            "question_text": "Find the inverse of $A$ where $$A=\\begin{bmatrix}1&2\\\\3&4\\end{bmatrix}$$.",
            "marks": 5,
            "category": "pyq",
        }
        data.update(changes)
        return data

    def test_long_latex_question_and_paper_code_are_preserved(self):
        item = QuestionCreate(**self.base(paper_code="Set B"))
        self.assertIn(r"\begin{bmatrix}", item.question_text)
        self.assertEqual(item.paper_code, "Set B")
        self.assertEqual(item.question_type, "descriptive")

    def test_single_choice_requires_exactly_one_correct_option(self):
        options = [
            {"key": "A", "text": "First", "is_correct": True},
            {"key": "B", "text": "Second", "is_correct": False},
        ]
        item = QuestionCreate(**self.base(question_type="single_choice", options=options))
        self.assertEqual(len(item.options), 2)
        with self.assertRaises(ValidationError):
            QuestionCreate(**self.base(question_type="single_choice", options=[{**options[0], "is_correct": False}, options[1]]))

    def test_multiple_choice_requires_at_least_one_correct_option(self):
        options = [{"key": "A", "text": "First", "is_correct": False}, {"key": "B", "text": "Second", "is_correct": False}]
        with self.assertRaises(ValidationError):
            QuestionCreate(**self.base(question_type="multiple_choice", options=options))

    def test_matrix_rows_must_be_rectangular(self):
        validate_structured_fields("matrix", None, [["a", "b"], ["c", "d"]])
        with self.assertRaises(ValueError):
            validate_structured_fields("matrix", None, [["a", "b"], ["c"]])

    def test_matrix_question_requires_structured_cells(self):
        with self.assertRaises(ValidationError):
            QuestionCreate(**self.base(question_type="matrix", matrix_data=[]))
        item = QuestionCreate(**self.base(question_type="matrix", matrix_data=[["1", "2"], ["3", "4"]]))
        self.assertEqual(item.matrix_data[1][1], "4")

    def test_student_payload_does_not_expose_answer_key_or_solution(self):
        public = QuestionPublicOut.model_validate({
            "id": 1, "topic_id": 1, "exam_year": 2025, "exam_type": "end-sem",
            "question_no": "1", "question_text": "Choose one", "marks": 2,
            "category": "pyq", "college": None, "image": None, "image_url": None,
            "question_type": "single_choice",
            "options": [{"key": "A", "text": "Correct", "is_correct": True}, {"key": "B", "text": "Wrong", "is_correct": False}],
            "answer_text": "A", "solution_text": "The answer is A",
        })
        serialized = public.model_dump()
        self.assertNotIn("answer_text", serialized)
        self.assertNotIn("solution_text", serialized)
        self.assertNotIn("is_correct", serialized["options"][0])

    def test_student_payload_preserves_structured_matrix_cells(self):
        cells = [[r"\(x^2\)", "2"], ["3", r"\frac{1}{2}"]]
        public = QuestionPublicOut.model_validate({
            "id": 2, "topic_id": 1, "exam_year": 2025, "exam_type": "end-sem",
            "question_no": "Q2", "question_text": "Complete the table", "marks": 4,
            "category": "practice", "college": "Test College", "image": None,
            "image_url": None, "question_type": "matrix", "matrix_data": cells,
            "answer_text": "private answer", "solution_text": "private solution",
        })
        serialized = public.model_dump()
        self.assertEqual(serialized["matrix_data"], cells)
        self.assertNotIn("answer_text", serialized)
        self.assertNotIn("solution_text", serialized)


if __name__ == "__main__":
    unittest.main()
