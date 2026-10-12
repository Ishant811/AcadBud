"""Validate Google Sheets CSV exports against a configurable mapping; never writes to the DB.

Usage: python -m scripts.preview_sheet_exports --input-dir /path/to/exports --mapping docs/google-sheets-mapping.template.json
"""
import argparse
import csv
import json
import re
import sys
from collections import Counter
from pathlib import Path


def normalize_header(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (value or "").strip().lower()).strip()


def map_file(path: Path, spec: dict) -> dict:
    if not path.is_file():
        return {"file": path.name, "status": "missing_file", "errors": [f"Missing expected export: {path.name}"], "rows": 0, "preview": []}
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        headers = reader.fieldnames or []
        normalized_headers = {normalize_header(header): header for header in headers}
        aliases = spec.get("columns", {})
        resolved = {}
        for canonical, names in aliases.items():
            candidates = [canonical, *names] if isinstance(names, list) else [canonical, names]
            match = next((normalized_headers.get(normalize_header(name)) for name in candidates if normalized_headers.get(normalize_header(name))), None)
            if match:
                resolved[canonical] = match
        errors, warnings, output_rows = [], [], []
        defaults = spec.get("defaults", {})
        missing_required = [name for name in spec.get("required", []) if name not in resolved and name not in defaults]
        if missing_required:
            errors.append("Could not map required columns: " + ", ".join(missing_required))
        seen = Counter()
        total = 0
        blank_required_rows = []
        duplicate_rows = []
        for row_number, source in enumerate(reader, start=2):
            total += 1
            mapped = {canonical: (source.get(source_header) or "").strip() for canonical, source_header in resolved.items()}
            for canonical, default in defaults.items():
                mapped.setdefault(canonical, str(default))
            missing = [field for field in spec.get("required", []) if not mapped.get(field)]
            if missing:
                blank_required_rows.append({"row": row_number, "fields": missing})
            key_fields = spec.get("key", [])
            if key_fields and all(field in mapped for field in key_fields):
                key = tuple(str(mapped.get(field, "")).strip().casefold() for field in key_fields)
                # Optional key components (e.g. college for official PYQs) may
                # legitimately be empty; the full key is still useful when at
                # least one identifying component is populated.
                if any(key):
                    seen[key] += 1
                    if seen[key] == 2:
                        duplicate_rows.append({"row": row_number, "key": dict(zip(key_fields, key))})
            if len(output_rows) < 5:
                output_rows.append({"source_row": row_number, "values": mapped, "missing_required": missing})
        if blank_required_rows:
            errors.append(f"{len(blank_required_rows)} row(s) have blank required values")
        if duplicate_rows:
            warnings.append(f"{len(duplicate_rows)} duplicate business key(s) detected")
        return {
            "file": path.name, "status": "error" if errors else ("warning" if warnings else "ok"),
            "source_headers": headers, "mapped_columns": resolved, "unmapped_source_headers": [h for h in headers if h not in resolved.values()],
            "rows": total, "errors": errors, "warnings": warnings,
            "blank_required_rows": blank_required_rows[:100], "duplicate_rows": duplicate_rows[:100], "preview": output_rows,
        }


def build_report(input_dir: Path, mapping_path: Path) -> dict:
    mapping = json.loads(mapping_path.read_text(encoding="utf-8"))
    tabs = {}
    for name, spec in mapping.items():
        filename = spec.get("filename")
        if not filename or Path(filename).name != filename:
            tabs[name] = {"status": "error", "errors": ["Mapping filename must be a simple filename"], "rows": 0, "preview": []}
            continue
        tabs[name] = map_file(input_dir / filename, spec)
    return {"mode": "preview_only_no_database_writes", "input_directory": str(input_dir.resolve()), "tabs": tabs,
            "summary": {"tabs": len(tabs), "errors": sum(1 for t in tabs.values() if t.get("status") in {"error", "missing_file"}),
                        "warnings": sum(1 for t in tabs.values() if t.get("status") == "warning"),
                        "rows": sum(t.get("rows", 0) for t in tabs.values())}}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input-dir", required=True, type=Path, help="Directory containing CSV exports from Google Sheets")
    parser.add_argument("--mapping", type=Path, default=Path(__file__).resolve().parents[1] / "docs" / "google-sheets-mapping.template.json")
    parser.add_argument("--output", type=Path, help="Optional JSON report path (defaults to stdout)")
    args = parser.parse_args()
    report = build_report(args.input_dir, args.mapping)
    rendered = json.dumps(report, indent=2, ensure_ascii=False)
    if args.output:
        args.output.write_text(rendered + "\n", encoding="utf-8")
    else:
        print(rendered)
    return 2 if report["summary"]["errors"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
