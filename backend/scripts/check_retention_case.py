"""Validate one restricted, operator-managed case file offline; no database or provider calls."""
import argparse
import json
from pathlib import Path
from app.services.retention import retention_report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case_file", type=Path)
    args = parser.parse_args()
    try:
        if args.case_file.stat().st_size > 65536:
            raise ValueError
        report = retention_report(json.loads(args.case_file.read_text(encoding="utf-8")))
        print(json.dumps(report, indent=2))
        return 2 if report["overdue_scopes"] else 0
    except Exception:
        print(json.dumps({"error": "Case evidence is unreadable, incomplete, overdue-policy or invalid; review it in the restricted case system."}))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
