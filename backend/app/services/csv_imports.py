"""Bounded, normalized CSV structure shared by administrative import routes."""
import csv
import io


class CsvImportError(ValueError):
    def __init__(self, detail: str, status_code: int = 422):
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code


def csv_integer(row: dict[str, str], name: str) -> int:
    try:
        return int(row[name])
    except (ValueError, TypeError):
        raise ValueError(f"{name} must be an integer") from None


def parse_csv_rows(raw: bytes, *, required: set[str], max_rows: int) -> list[dict[str, str]]:
    try:
        decoded = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise CsvImportError("CSV must use UTF-8 encoding") from None
    try:
        reader = csv.reader(io.StringIO(decoded, newline=""), strict=True)
        headers = [cell.strip() for cell in next(reader, [])]
        if not headers or any(not header for header in headers):
            raise CsvImportError("CSV requires nonempty column names")
        if len(set(headers)) != len(headers):
            raise CsvImportError("CSV column names must be unique after trimming whitespace")
        missing = sorted(required - set(headers))
        if missing:
            raise CsvImportError(f"CSV is missing required columns: {', '.join(missing)}")
        rows = []
        for cells in reader:
            if not cells:  # Preserve ordinary blank-line handling.
                continue
            if len(rows) >= max_rows:
                raise CsvImportError(f"Import at most {max_rows:,} rows per CSV file", 413)
            if len(cells) != len(headers):
                raise CsvImportError(f"CSV record {len(rows) + 2} must have the same number of fields as the header")
            rows.append(dict(zip(headers, (cell.strip() for cell in cells))))
        if not rows:
            raise CsvImportError("CSV contains no data rows")
        return rows
    except csv.Error:
        # Parser errors can include source details. Return a stable message only.
        raise CsvImportError("CSV is malformed or contains an oversized field") from None
