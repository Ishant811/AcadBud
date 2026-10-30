import assert from "node:assert/strict";
import test from "node:test";
import { CURRICULUM_CSV_HEADERS, parseCsvRows, validateCurriculumCsvRows } from "./csv.js";

test("CSV parser handles quoted commas, escaped quotes, CRLF and UTF-8 BOM", () => {
  const rows = parseCsvRows('\uFEFFname,note\r\n"Smith, Jr.","said ""hello"""\r\n');
  assert.deepEqual(rows, [["name", "note"], ["Smith, Jr.", 'said "hello"']]);
});

test("CSV parser preserves line breaks inside quoted fields", () => {
  assert.deepEqual(parseCsvRows('title,description\nTopic,"line one\nline two"\n'), [["title", "description"], ["Topic", "line one\nline two"]]);
});

test("CSV parser skips empty rows and rejects unclosed quoted fields", () => {
  assert.deepEqual(parseCsvRows("a,b\n\n1,2\n"), [["a", "b"], ["1", "2"]]);
  assert.throws(() => parseCsvRows('topic,"unfinished'), /unclosed quoted field/);
});

test("curriculum CSV contract exposes the expected required header columns", () => {
  assert.deepEqual(CURRICULUM_CSV_HEADERS, ["college", "branch", "year", "semester", "subject_code", "subject_name", "subject_type", "unit_number", "unit_title", "topic_code", "topic_name"]);
});

test("curriculum CSV validation rejects duplicate headers and misaligned rows", () => {
  const validHeaders = [...CURRICULUM_CSV_HEADERS];
  const validData = validHeaders.map((_, index) => `value-${index}`);
  assert.throws(
    () => validateCurriculumCsvRows([[...validHeaders.slice(0, -1), " topic_code "], validData]),
    /duplicate column headers/i,
  );
  assert.throws(
    () => validateCurriculumCsvRows([validHeaders, validData.slice(1)]),
    /row 2 has 10 columns; expected 11/i,
  );
});

test("curriculum CSV validation rejects missing required columns and header-only files", () => {
  const headers = [...CURRICULUM_CSV_HEADERS];
  assert.throws(() => validateCurriculumCsvRows([headers.slice(0, -1), ["row"]]), /missing required columns/i);
  assert.throws(() => validateCurriculumCsvRows([headers]), /no curriculum data rows/i);
});
