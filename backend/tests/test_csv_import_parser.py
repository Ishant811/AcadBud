import unittest

from app.services.csv_imports import CsvImportError, csv_integer, parse_csv_rows


class CsvImportParserTests(unittest.TestCase):
    def parse(self, raw, limit=2):
        return parse_csv_rows(raw, required={"code", "text"}, max_rows=limit)

    def test_normalizes_bom_headers_and_preserves_csv_content(self):
        rows = self.parse('\ufeff code , text ,optional\r\n A ,"quoted, text with ""quotes""\nand a second line",\r\n\r\n'.encode())
        self.assertEqual(rows, [{"code": "A", "text": 'quoted, text with "quotes"\nand a second line', "optional": ""}])

    def test_rejects_ambiguous_headers_invalid_encoding_and_ragged_rows(self):
        for raw in [b"code,text, text \nA,one,two", b"code,,text\nA,,one", b"code,text\nA", b"code,text\nA,one,extra", b"code,text\nA,\xff", b'code,text\nA,"unclosed', b"code,text\n", b""]:
            with self.subTest(raw=raw), self.assertRaises(CsvImportError) as caught:
                self.parse(raw)
            self.assertEqual(caught.exception.status_code, 422)

    def test_row_limit_is_enforced_without_accepting_partial_rows(self):
        with self.assertRaises(CsvImportError) as caught:
            self.parse(b"code,text\nA,one\nB,two\nC,three")
        self.assertEqual(caught.exception.status_code, 413)

    def test_oversized_fields_have_a_safe_parser_error(self):
        import csv
        raw = b"code,text\nA," + b"x" * (csv.field_size_limit() + 1)
        with self.assertRaises(CsvImportError) as caught:
            self.parse(raw)
        self.assertEqual(caught.exception.status_code, 422)
        self.assertEqual(caught.exception.detail, "CSV is malformed or contains an oversized field")

    def test_numeric_validation_does_not_echo_source_values(self):
        self.assertEqual(csv_integer({"marks": "12"}, "marks"), 12)
        with self.assertRaises(ValueError) as caught:
            csv_integer({"marks": "private-invalid-value"}, "marks")
        self.assertEqual(str(caught.exception), "marks must be an integer")
