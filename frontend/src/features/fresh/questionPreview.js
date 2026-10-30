/** Parse matrix-editor JSON for a non-blocking live preview. Saving still validates server-side. */
export function parseMatrixPreview(value) {
  let rows;
  try {
    rows = JSON.parse(String(value ?? ""));
  } catch {
    return { rows: null, error: "enter valid JSON containing an array of rows." };
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    return { rows: null, error: "provide a non-empty array of rows." };
  }
  if (rows.some((row) => !Array.isArray(row) || row.length === 0)) {
    return { rows: null, error: "each row must be a non-empty array." };
  }
  if (rows.some((row) => row.length !== rows[0].length)) {
    return { rows: null, error: "all rows must have the same number of columns." };
  }
  return { rows, error: "" };
}
