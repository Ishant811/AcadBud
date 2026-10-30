/** Required columns accepted by the curriculum CSV import endpoints. */
export const CURRICULUM_CSV_HEADERS = Object.freeze([
  "college",
  "branch",
  "year",
  "semester",
  "subject_code",
  "subject_name",
  "subject_type",
  "unit_number",
  "unit_title",
  "topic_code",
  "topic_name",
]);

/**
 * Parse RFC-4180-style CSV rows, including quoted commas, escaped quotes,
 * quoted line breaks, CRLF files, and a UTF-8 BOM. Empty rows are omitted.
 * Throws on an unclosed quoted field rather than silently shifting columns.
 */
export function parseCsvRows(input) {
  if (typeof input !== "string") {
    throw new TypeError("CSV content must be text.");
  }

  const text = input.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inQuotes) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell.replace(/\r$/, ""));
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (inQuotes) {
    throw new Error("CSV contains an unclosed quoted field.");
  }

  if (cell.length || row.length) {
    row.push(cell.replace(/\r$/, ""));
    if (row.some((value) => value.trim() !== "")) rows.push(row);
  }

  return rows;
}


/**
 * Validate the shared curriculum-import preview contract before either UI
 * offers the server-side import action. Extra named columns are permitted,
 * but required names must be present exactly once and every row must align
 * with the header row. The backend remains authoritative for data semantics.
 */
export function validateCurriculumCsvRows(rows, { maxRows = 5000 } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("The CSV is empty.");
  }

  const headers = rows[0].map((value) => String(value ?? "").trim().replace(/^\uFEFF/, ""));
  if (headers.some((header) => !header)) {
    throw new Error("Every CSV column must have a header.");
  }

  const seen = new Set();
  const duplicateHeaders = new Set();
  for (const header of headers) {
    const normalized = header.toLocaleLowerCase("en-US");
    if (seen.has(normalized)) duplicateHeaders.add(header);
    seen.add(normalized);
  }
  if (duplicateHeaders.size) {
    throw new Error(`CSV contains duplicate column headers: ${[...duplicateHeaders].join(", ")}.`);
  }

  const missing = CURRICULUM_CSV_HEADERS.filter((header) => !headers.includes(header));
  if (missing.length) {
    throw new Error(`CSV is missing required columns: ${missing.join(", ")}`);
  }

  const dataRows = rows.slice(1);
  if (!dataRows.length) {
    throw new Error("The CSV has a header row but no curriculum data rows.");
  }
  if (dataRows.length > maxRows) {
    throw new Error(`Import at most ${maxRows.toLocaleString("en-US")} curriculum rows at a time.`);
  }

  const malformedRow = dataRows.findIndex((row) => row.length !== headers.length);
  if (malformedRow !== -1) {
    throw new Error(`CSV row ${malformedRow + 2} has ${dataRows[malformedRow].length} columns; expected ${headers.length}. Check for a missing or extra delimiter.`);
  }

  return { headers, dataRows };
}
