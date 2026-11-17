import json
import tempfile
import unittest
import subprocess
import sys
from pathlib import Path
from scripts.preview_sheet_exports import build_report

class SheetPreviewTests(unittest.TestCase):
    def test_command_resolves_bundled_mapping_without_a_documentation_directory(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "preview.json"
            result = subprocess.run([sys.executable, "-m", "scripts.preview_sheet_exports", "--input-dir", folder, "--output", str(output)],
                cwd=Path(__file__).resolve().parents[1], capture_output=True)
            self.assertIn(result.returncode, (0, 2))
            report = json.loads(output.read_text())
            self.assertEqual(report["mode"], "preview_only_no_database_writes")
            self.assertIn("subjects", report["tabs"])
            self.assertTrue(all(tab["status"] == "missing_file" for tab in report["tabs"].values()))

    def test_maps_flexible_headers_and_reports_duplicate_keys(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "subjects.csv").write_text("Subject Code,Subject Name,Type\nMAT101,Mathematics,theory\nMAT101,Math,theory\n", encoding="utf-8")
            mapping = root / "mapping.json"
            mapping.write_text(json.dumps({"subjects": {"filename": "subjects.csv", "required": ["subject_code", "subject_name", "type"], "columns": {"subject_code": ["subject code"], "subject_name": ["subject name"], "type": ["type"]}, "key": ["subject_code"]}}), encoding="utf-8")
            report = build_report(root, mapping)
            tab = report["tabs"]["subjects"]
            self.assertEqual(tab["status"], "warning")
            self.assertEqual(tab["rows"], 2)
            self.assertEqual(tab["preview"][0]["values"]["subject_code"], "MAT101")
            self.assertTrue(tab["duplicate_rows"])
            self.assertEqual(report["mode"], "preview_only_no_database_writes")


    def test_optional_default_fields_still_participate_in_duplicate_detection(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "pyqs.csv").write_text(
                "subject_code,exam_year,exam_type,question_no,question_text,marks,topic_code\n"
                "MAT101,2025,end-sem,Q1,First question,5,MAT101-T1\n"
                "MAT101,2025,end-sem,Q1,Duplicate question,5,MAT101-T1\n",
                encoding="utf-8",
            )
            mapping = root / "mapping.json"
            mapping.write_text(json.dumps({"pyqs": {
                "filename": "pyqs.csv",
                "required": ["subject_code", "exam_year", "exam_type", "question_no", "question_text", "marks", "topic_code"],
                "columns": {key: [key] for key in ["subject_code", "exam_year", "exam_type", "question_no", "question_text", "marks", "topic_code", "category", "college"]},
                "defaults": {"category": "pyq", "college": ""},
                "key": ["subject_code", "exam_year", "exam_type", "question_no", "category", "college"],
            }}), encoding="utf-8")
            tab = build_report(root, mapping)["tabs"]["pyqs"]
            self.assertEqual(tab["status"], "warning")
            self.assertEqual(tab["preview"][0]["values"]["category"], "pyq")
            self.assertTrue(tab["duplicate_rows"])

    def test_missing_file_is_reported_not_guessed(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            mapping = root / "mapping.json"
            mapping.write_text(json.dumps({"deadlines": {"filename": "deadlines.csv", "required": ["title", "due_date"], "columns": {"title": ["title"], "due_date": ["due date"]}}}), encoding="utf-8")
            report = build_report(root, mapping)
            self.assertEqual(report["tabs"]["deadlines"]["status"], "missing_file")
            self.assertIn("Missing expected export", report["tabs"]["deadlines"]["errors"][0])

if __name__ == "__main__":
    unittest.main()
