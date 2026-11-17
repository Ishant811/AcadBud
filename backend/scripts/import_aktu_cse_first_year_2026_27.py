"""Import the AKTU CSE Stream 2026-27 first-year curriculum as a draft.

Default behaviour is a dry run that writes inside a transaction and rolls back.
Use --apply only after reviewing the plan and taking a database backup.
The importer is idempotent and deliberately never deletes or rewrites existing
subjects, units, topics, questions, progress, attempts, or published versions.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models import (
    AuditEvent,
    Program,
    Question,
    Subject,
    SyllabusVersion,
    SyllabusVersionSubject,
    SyllabusVersionTopic,
    SyllabusVersionUnit,
    Topic,
    Unit,
)

BACKEND_DIR = Path(__file__).resolve().parents[1]
DEFAULT_DATA = BACKEND_DIR / "data" / "curricula" / "aktu_cse_stream_2026_27.json"


class ImportValidationError(RuntimeError):
    pass


def load_dataset(path: Path) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ImportValidationError(f"Cannot read curriculum dataset {path}: {exc}") from exc
    if data.get("schema_version") != 1:
        raise ImportValidationError("Unsupported curriculum dataset schema_version")
    validate_dataset(data)
    return data


def validate_dataset(data: dict[str, Any]) -> None:
    version = data.get("version") or {}
    if not version.get("code") or not version.get("academic_year"):
        raise ImportValidationError("Version code and academic year are required")
    subjects = data.get("subjects")
    if not isinstance(subjects, list) or not subjects:
        raise ImportValidationError("Dataset must contain a non-empty subjects array")

    canonical_codes: set[str] = set()
    placements: dict[int, list[tuple[int, str]]] = {1: [], 2: []}
    placement_keys: set[tuple[int, str]] = set()
    for subject in subjects:
        code = subject.get("canonical_code")
        if not code or code in canonical_codes:
            raise ImportValidationError(f"Missing or duplicate canonical subject code: {code!r}")
        canonical_codes.add(code)
        if subject.get("type") not in {"theory", "lab"}:
            raise ImportValidationError(f"Invalid subject type for {code}: {subject.get('type')}")
        for unit_index, unit in enumerate(subject.get("units", []), 1):
            if unit.get("number") != unit_index or not unit.get("title"):
                raise ImportValidationError(f"Invalid unit sequence/title in {code}")
            if not isinstance(unit.get("topics"), list):
                raise ImportValidationError(f"Topics must be a list in {code} unit {unit_index}")
            for topic in unit["topics"]:
                if not isinstance(topic, str) or not topic.strip():
                    raise ImportValidationError(f"Empty topic in {code} unit {unit_index}")
        for placement in subject.get("placements", []):
            semester = int(placement["semester"])
            course_code = placement["code"]
            position = int(placement["position"])
            credits = placement.get("credits", subject.get("credits", 0))
            if not isinstance(credits, int) or credits < 0 or credits > 30:
                raise ImportValidationError(f"Invalid course credits for {course_code}: {credits!r}")
            choice_group = placement.get("choice_group")
            choice_option = placement.get("choice_option")
            if choice_group is not None and (not isinstance(choice_group, str) or not choice_group or len(choice_group) > 60):
                raise ImportValidationError(f"Invalid choice group for {course_code}: {choice_group!r}")
            if choice_group is None and choice_option is not None:
                raise ImportValidationError(f"Standalone course {course_code} cannot have a choice option")
            if choice_group is not None and (not isinstance(choice_option, str) or not choice_option or len(choice_option) > 60):
                raise ImportValidationError(f"Choice group {choice_group} requires a choice option for {course_code}")
            if semester not in placements:
                raise ImportValidationError(f"Unexpected semester {semester} for {course_code}")
            if (semester, course_code) in placement_keys:
                raise ImportValidationError(f"Duplicate semester course code: {semester}/{course_code}")
            if not 1 <= position <= 100:
                raise ImportValidationError(f"Invalid position for {course_code}: {position}")
            placement_keys.add((semester, course_code))
            placements[semester].append((position, course_code))

    for semester, items in placements.items():
        ordered = sorted(items)
        positions = [position for position, _ in ordered]
        if positions != list(range(1, len(ordered) + 1)):
            raise ImportValidationError(f"Semester {semester} positions must be contiguous from 1; got {positions}")
        if len(items) != 19:
            raise ImportValidationError(f"Expected 19 Semester {semester} course options; got {len(items)}")
        semester_placements = [
            (subject, placement)
            for subject in subjects for placement in subject.get("placements", [])
            if int(placement["semester"]) == semester
        ]
        choice_groups: dict[str, list[int]] = {}
        standalone_credits = 0
        for subject, placement in semester_placements:
            credits = int(placement.get("credits", subject.get("credits", 0)))
            group = placement.get("choice_group")
            if group:
                choice_groups.setdefault(group, []).append(credits)
            else:
                standalone_credits += credits
        if len(choice_groups) != 8 or any(len(values) != 2 or len(set(values)) != 1 for values in choice_groups.values()):
            raise ImportValidationError(
                f"Semester {semester} must have eight either/or pairs with matching credits; "
                f"found {len(choice_groups)} choice groups."
            )
        total_credits = standalone_credits + sum(values[0] for values in choice_groups.values())
        if total_credits != 21:
            raise ImportValidationError(f"Semester {semester} should total 21 credits when one option is chosen per pair; got {total_credits}")
        option_sets = {
            group: {placement.get("choice_option") for subject, placement in semester_placements if placement.get("choice_group") == group}
            for group in choice_groups
        }
        if any(len(options) != 2 for options in option_sets.values()):
            raise ImportValidationError(f"Semester {semester} each either/or group must contain two distinct choice options")

    for group in set(
        placement.get("choice_group")
        for subject in subjects for placement in subject.get("placements", [])
        if placement.get("choice_group")
    ):
        semester_options = {}
        for semester in (1, 2):
            semester_options[semester] = {
                placement.get("choice_option")
                for subject in subjects for placement in subject.get("placements", [])
                if int(placement["semester"]) == semester and placement.get("choice_group") == group
            }
        if semester_options[1] != semester_options[2] or len(semester_options[1]) != 2:
            raise ImportValidationError(
                f"Either/or group {group} must use the same two option identities across Semesters 1 and 2"
            )


def _one_or_none(db: Session, stmt, description: str):
    rows = list(db.scalars(stmt.limit(2)).all())
    if len(rows) > 1:
        raise ImportValidationError(f"Multiple existing records found for {description}; resolve duplicates before importing")
    return rows[0] if rows else None


def import_dataset(db: Session, data: dict[str, Any]) -> dict[str, Any]:
    """Upsert the draft catalogue and return record counts; caller owns commit/rollback."""
    validate_dataset(data)
    counts: Counter[str] = Counter()

    program_data = data["program"]
    program = _one_or_none(db, select(Program).where(
        Program.college == program_data["college"],
        Program.branch == program_data["branch"],
        Program.year == program_data["year"],
        Program.semester == program_data["semester"],
    ), "AKTU CSE catalogue program")
    if program is None:
        program = Program(**program_data)
        db.add(program)
        db.flush()
        counts["programs_created"] += 1
    else:
        counts["programs_reused"] += 1

    version_data = data["version"]
    version = _one_or_none(db, select(SyllabusVersion).where(SyllabusVersion.code == version_data["code"]), "syllabus version")
    if version is None:
        version = SyllabusVersion(
            code=version_data["code"],
            title=version_data["title"],
            academic_year=version_data["academic_year"],
            source=version_data.get("source"),
            status="draft",
            is_public=False,
        )
        db.add(version)
        db.flush()
        counts["versions_created"] += 1
    else:
        if version.status != "draft":
            raise ImportValidationError(
                f"Version {version.code} is {version.status!r}; the importer only modifies a draft. "
                "Create a new version code to revise a published syllabus."
            )
        if version.academic_year != version_data["academic_year"]:
            raise ImportValidationError("Existing draft has a different academic year")
        if version.title != version_data["title"]:
            raise ImportValidationError("Existing draft title differs from the dataset; review before proceeding")
        counts["versions_reused"] += 1

    # Check old placements before writing. A conflict must fail closed, not move
    # another subject out of its position or silently rewrite the draft.
    planned_positions = {
        (int(p["semester"]), int(p["position"])): p["code"]
        for s in data["subjects"] for p in s["placements"]
    }
    for (semester, position), course_code in planned_positions.items():
        current = _one_or_none(db, select(SyllabusVersionSubject).where(
            SyllabusVersionSubject.syllabus_version_id == version.id,
            SyllabusVersionSubject.semester == semester,
            SyllabusVersionSubject.position == position,
        ), f"semester {semester} position {position}")
        if current is not None:
            subject = db.get(Subject, current.subject_id)
            expected = next(
                (s for s in data["subjects"] for p in s["placements"] if p["semester"] == semester and p["position"] == position),
                None,
            )
            if expected is None or subject is None or subject.code != expected["canonical_code"]:
                raise ImportValidationError(
                    f"Semester {semester} position {position} is already occupied by "
                    f"{subject.code if subject else 'missing subject'}, expected {course_code}. "
                    "No records were changed."
                )

    for item in data["subjects"]:
        canonical_code = item["canonical_code"]
        subject = _one_or_none(db, select(Subject).where(Subject.code == canonical_code), f"subject {canonical_code}")
        if subject is None:
            subject = Subject(
                program_id=program.id,
                code=canonical_code,
                name=item["name"],
                type=item["type"],
            )
            db.add(subject)
            db.flush()
            counts["subjects_created"] += 1
        else:
            if subject.name != item["name"] or subject.type != item["type"]:
                raise ImportValidationError(
                    f"Existing subject {canonical_code} does not match the canonical name/type. "
                    "The importer will not rename or repurpose an existing subject."
                )
            counts["subjects_reused"] += 1

        canonical_units: list[Unit] = []
        for unit_data in item.get("units", []):
            unit = _one_or_none(db, select(Unit).where(
                Unit.subject_id == subject.id,
                Unit.number == unit_data["number"],
            ), f"{canonical_code} unit {unit_data['number']}")
            if unit is None:
                unit = Unit(subject_id=subject.id, number=unit_data["number"], title=unit_data["title"])
                db.add(unit)
                db.flush()
                counts["units_created"] += 1
            else:
                if unit.title != unit_data["title"]:
                    raise ImportValidationError(
                        f"Existing {canonical_code} unit {unit.number} has a different title; refusing to overwrite"
                    )
                counts["units_reused"] += 1
            canonical_units.append(unit)

            for topic_position, raw_topic in enumerate(unit_data.get("topics", []), 1):
                topic_code = f"{canonical_code}-U{unit.number}-T{topic_position}"
                topic_name = raw_topic.strip()
                topic = _one_or_none(db, select(Topic).where(Topic.code == topic_code), f"topic {topic_code}")
                if topic is None:
                    topic = Topic(unit_id=unit.id, code=topic_code, name=topic_name)
                    db.add(topic)
                    db.flush()
                    counts["topics_created"] += 1
                else:
                    if topic.unit_id != unit.id or topic.name != topic_name:
                        raise ImportValidationError(f"Existing topic {topic_code} conflicts with the imported curriculum")
                    counts["topics_reused"] += 1

        for placement in item.get("placements", []):
            semester = int(placement["semester"])
            version_subject = _one_or_none(db, select(SyllabusVersionSubject).where(
                SyllabusVersionSubject.syllabus_version_id == version.id,
                SyllabusVersionSubject.semester == semester,
                SyllabusVersionSubject.subject_id == subject.id,
            ), f"{canonical_code} semester {semester} placement")
            if version_subject is None:
                version_subject = SyllabusVersionSubject(
                    syllabus_version_id=version.id,
                    subject_id=subject.id,
                    semester=semester,
                    position=int(placement["position"]),
                    credits=int(placement.get("credits", item.get("credits", 0))),
                    choice_group=placement.get("choice_group"),
                    choice_option=placement.get("choice_option"),
                    code_override=placement["code"],
                )
                db.add(version_subject)
                db.flush()
                counts["placements_created"] += 1
            else:
                if (version_subject.position != int(placement["position"])
                        or version_subject.code_override != placement["code"]
                        or version_subject.credits != int(placement.get("credits", item.get("credits", 0)))
                        or version_subject.choice_group != placement.get("choice_group")
                        or version_subject.choice_option != placement.get("choice_option")):
                    raise ImportValidationError(
                        f"Existing placement for {placement['code']} differs from the dataset; "
                        "use a new draft version rather than silently rewriting it."
                    )
                counts["placements_reused"] += 1

            for unit_position, unit in enumerate(canonical_units, 1):
                version_unit = _one_or_none(db, select(SyllabusVersionUnit).where(
                    SyllabusVersionUnit.version_subject_id == version_subject.id,
                    SyllabusVersionUnit.unit_id == unit.id,
                ), f"version {version.code} {placement['code']} unit {unit.number}")
                if version_unit is None:
                    version_unit = SyllabusVersionUnit(
                        version_subject_id=version_subject.id,
                        unit_id=unit.id,
                        position=unit_position,
                    )
                    db.add(version_unit)
                    db.flush()
                    counts["version_units_created"] += 1
                elif version_unit.position != unit_position:
                    raise ImportValidationError(f"Existing placement order differs for {placement['code']} unit {unit.number}")
                else:
                    counts["version_units_reused"] += 1

                unit_data = item["units"][unit_position - 1]
                for topic_position, _raw_topic in enumerate(unit_data.get("topics", []), 1):
                    topic_code = f"{canonical_code}-U{unit.number}-T{topic_position}"
                    topic = _one_or_none(db, select(Topic).where(Topic.code == topic_code), f"topic {topic_code}")
                    if topic is None:
                        raise ImportValidationError(f"Missing canonical topic after insert: {topic_code}")
                    version_topic = _one_or_none(db, select(SyllabusVersionTopic).where(
                        SyllabusVersionTopic.version_unit_id == version_unit.id,
                        SyllabusVersionTopic.topic_id == topic.id,
                    ), f"version topic {topic_code}")
                    if version_topic is None:
                        version_topic = SyllabusVersionTopic(
                            version_unit_id=version_unit.id,
                            topic_id=topic.id,
                            position=topic_position,
                        )
                        db.add(version_topic)
                        counts["version_topics_created"] += 1
                    elif version_topic.position != topic_position:
                        raise ImportValidationError(f"Existing topic order differs for {placement['code']} {topic_code}")
                    else:
                        counts["version_topics_reused"] += 1

    # Keep the draft private. A college/platform administrator must review and
    # publish it explicitly through the normal syllabus workflow.
    version.status = "draft"
    version.is_public = False
    db.add(AuditEvent(
        actor_user_id=None,
        action="curriculum.aktu_first_year_imported",
        resource_type="syllabus_version",
        resource_id=str(version.id),
        event_data={
            "version_code": version.code,
            "academic_year": version.academic_year,
            "subjects": len(data["subjects"]),
            "semester_1_options": 19,
            "semester_2_options": 19,
            "mode": "dry_run_or_apply",
        },
    ))
    db.flush()
    counts["existing_questions_left_untouched"] = int(db.scalar(select(func.count(Question.id))) or 0)
    return {
        "version_id": version.id,
        "version_code": version.code,
        "semester_1_options": 19,
        "semester_2_options": 19,
        "canonical_subjects": len(data["subjects"]),
        "counts": dict(sorted(counts.items())),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=DEFAULT_DATA, help="JSON curriculum dataset path")
    parser.add_argument("--apply", action="store_true", help="Commit changes; default is dry-run and rollback")
    parser.add_argument("--version-code", help="Override the dataset version code (use only for a new draft)")
    args = parser.parse_args()

    data = load_dataset(args.data)
    if args.version_code:
        data["version"]["code"] = args.version_code

    with SessionLocal() as db:
        try:
            result = import_dataset(db, data)
            if args.apply:
                db.commit()
                mode = "APPLIED"
            else:
                db.rollback()
                mode = "DRY RUN — ROLLED BACK"
            print(json.dumps({"mode": mode, **result}, indent=2))
            print("Existing legacy syllabus rows, questions, progress and attempts were not deleted.")
            print("The new syllabus remains a private draft; it is not published or assigned to a cohort.")
            return 0
        except (ImportValidationError, IntegrityError) as exc:
            db.rollback()
            print(f"IMPORT ABORTED: {exc}", file=sys.stderr)
            return 2
        except Exception:
            db.rollback()
            raise


if __name__ == "__main__":
    raise SystemExit(main())
