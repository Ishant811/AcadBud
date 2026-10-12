"""Helpers for reading the CSV files exported from the team's Google Sheet.

Each tab of the sheet becomes one CSV file in database/seed/ (for example the
`pyqs` tab becomes database/seed/pyqs.csv). A bad row never stops the import:
it is skipped and reported, and the good rows are still loaded.
"""
import csv
from datetime import date
from pathlib import Path

SEED_DIR = Path(__file__).resolve().parents[2] / "database" / "seed"


class SeedError(Exception):
    """A whole file is unusable, for example a required column is missing."""


class SeedReport:
    """What happened while loading one CSV file."""

    def __init__(self, name: str):
        self.name = name
        self.added = 0
        self.updated = 0
        self.unchanged = 0
        self.file_missing = False
        self.problems: list[str] = []

    def problem(self, row_no: int, message: str) -> None:
        self.problems.append(f"{self.name}.csv, row {row_no}: {message}")

    def summary(self) -> str:
        if self.file_missing:
            return f"{self.name}: skipped (no {self.name}.csv in database/seed)"
        text = f"{self.name}: {self.added} added, {self.updated} updated, {self.unchanged} unchanged"
        if self.problems:
            text += f", {len(self.problems)} problem(s)"
        return text


def load_rows(report: SeedReport, required: list[str], seed_dir=SEED_DIR):
    """Read database/seed/<report.name>.csv into [(row_number, {column: text})].

    Returns None when the file is missing or unusable (and says so in the report).
    Cells are stripped. Blank rows are ignored. A byte-order mark added by Excel
    is handled.
    """
    path = Path(seed_dir) / f"{report.name}.csv"
    if not path.exists():
        report.file_missing = True
        return None
    try:
        with open(path, newline="", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            header = [h.strip() for h in (reader.fieldnames or []) if h]
            missing = [column for column in required if column not in header]
            if missing:
                raise SeedError(f"{report.name}.csv is missing column(s): {', '.join(missing)}")
            rows = []
            for raw in reader:
                row = {k.strip(): (v or "").strip() for k, v in raw.items() if k}
                if any(row.values()):
                    rows.append((reader.line_num, row))
            return rows
    except SeedError as error:
        report.problems.append(str(error))
        return None


# ---- small validators. Each raises ValueError with a message the team can act on ----

def need(value: str, field: str) -> str:
    if not value:
        raise ValueError(f"{field} is empty")
    return value


def code_of(value: str, field: str) -> str:
    """Subject and topic codes: required, and upper-cased so 'phy101' matches 'PHY101'."""
    return need(value, field).upper()


def to_int(value: str, field: str, minimum: int | None = None, maximum: int | None = None) -> int:
    try:
        number = int(value)
    except ValueError:
        raise ValueError(f"{field} must be a whole number, got '{value}'") from None
    if minimum is not None and number < minimum:
        raise ValueError(f"{field} must be at least {minimum}, got {number}")
    if maximum is not None and number > maximum:
        raise ValueError(f"{field} must be at most {maximum}, got {number}")
    return number


def to_date(value: str, field: str) -> date:
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise ValueError(f"{field} must look like 2026-10-15, got '{value}'") from None


def one_of(value: str, allowed: tuple[str, ...], field: str) -> str:
    value = value.lower()
    if value not in allowed:
        raise ValueError(f"{field} must be one of: {', '.join(allowed)} (got '{value}')")
    return value
