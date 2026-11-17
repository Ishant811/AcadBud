"""Validate source archives without extraction; import immutable, isolated drafts.

Package documents are source material, never executable importer instructions.
Original files and structured tables are retained together for reproducibility.
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import re
import stat
from collections import defaultdict
from dataclasses import dataclass
from pathlib import PurePosixPath
from zipfile import BadZipFile, ZipFile

from pypdf import PdfReader
from sqlalchemy import select

from app.models import (
    AuditEvent, CurriculumPackage, Program, Subject, SyllabusVersion,
    SyllabusVersionSubject, SyllabusVersionTopic, SyllabusVersionUnit, Topic, Unit,
)

MAX_ARCHIVE_BYTES = 10 * 1024 * 1024
MAX_EXPANDED_BYTES = 25 * 1024 * 1024
TABLE_NAMES = {
    "subjects", "units", "theory_topics", "lab_activities", "resources",
    "course_details", "assessment_components", "co_po_matrix_raw",
    "subject_attributes", "semester_slots", "branch_applicability",
    "activity_point_requirements", "activity_points", "source_pages",
    "source_audit", "supplementary_sections",
}
REQUIRED = {
    "subjects": {"curriculum_version", "semester", "subject_code", "subject_name", "subject_type", "year", "credits", "academic_session", "semester_slot", "alternative_group", "is_alternative_slot", "is_non_credit"},
    "units": {"curriculum_version", "semester", "subject_code", "unit_number", "unit_key", "unit_title", "unit_kind"},
    "theory_topics": {"curriculum_version", "semester", "subject_code", "unit_number", "topic_code", "topic_name", "topic_number"},
    "lab_activities": {"curriculum_version", "semester", "subject_code", "activity_code", "activity_title", "activity_type", "unit_number"},
}


class PackageValidationError(ValueError):
    def __init__(self, errors):
        self.errors = errors[:100]
        super().__init__(self.errors[0]["message"] if self.errors else "The curriculum package has validation errors")


@dataclass
class ParsedPackage:
    sha256: str
    tables: dict
    report: dict


def _identity(row):
    return f"{row.get('semester', '')}/{row.get('subject_code', '')}"


def _key(row, field):
    return f"{_identity(row)}/{row.get(field, '')}"


def _number(value, low=1, high=9999):
    if not re.fullmatch(r"\d+", value or "") or not low <= int(value) <= high:
        raise ValueError(f"Expected an integer from {low} to {high}")
    return int(value)


def parse_package(raw: bytes) -> ParsedPackage:
    errors = []

    def problem(file, row, message):
        if len(errors) < 100:
            errors.append({"file": file, "row": row, "message": message})

    if len(raw) > MAX_ARCHIVE_BYTES:
        raise PackageValidationError([{"file": "archive", "row": None, "message": "Upload a ZIP of 10 MB or smaller"}])
    try:
        with ZipFile(io.BytesIO(raw)) as archive:
            files = [item for item in archive.infolist() if not item.is_dir()]
            if not files or len(files) > 100 or sum(item.file_size for item in files) > MAX_EXPANDED_BYTES:
                raise ValueError("Archive must contain 1–100 files and expand to at most 25 MB")
            paths = set()
            contents = {}
            for item in files:
                path = PurePosixPath(item.filename.replace("\\", "/"))
                if path.is_absolute() or ".." in path.parts or ":" in str(path) or stat.S_ISLNK(item.external_attr >> 16):
                    raise ValueError("Archive contains an unsafe path or symbolic link")
                normalized = str(path)
                if normalized.casefold() in paths:
                    raise ValueError("Archive contains duplicate file paths")
                paths.add(normalized.casefold())
                if item.flag_bits & 1 or item.file_size > 8 * 1024 * 1024 or item.file_size > max(item.compress_size, 1) * 200:
                    raise ValueError("Archive contains an encrypted, oversized or excessively compressed file")
                contents[normalized] = archive.read(item)
    except (BadZipFile, ValueError, RuntimeError, NotImplementedError, OSError) as exc:
        raise PackageValidationError([{"file": "archive", "row": None, "message": str(exc)}]) from exc
    manifests = [path for path in contents if PurePosixPath(path).name == "MANIFEST.sha256"]
    if len(manifests) != 1:
        raise PackageValidationError([{"file": "MANIFEST.sha256", "row": None, "message": "Include exactly one SHA-256 manifest"}])
    manifest_path = PurePosixPath(manifests[0])
    root = manifest_path.parent
    covered = set()
    try:
        for line_number, line in enumerate(contents[str(manifest_path)].decode("utf-8-sig").splitlines(), 1):
            if not line.strip():
                continue
            match = re.fullmatch(r"([a-fA-F0-9]{64})\s+\*?(.+)", line)
            if not match:
                problem("MANIFEST.sha256", line_number, "Expected a SHA-256 digest and relative filename")
                continue
            name = match[2].replace("\\", "/")
            path = str(root / name)
            if path in covered or path not in contents or path == str(manifest_path):
                problem("MANIFEST.sha256", line_number, "Missing, duplicate or invalid manifest entry")
                continue
            covered.add(path)
            if hashlib.sha256(contents[path]).hexdigest() != match[1].lower():
                problem("MANIFEST.sha256", line_number, f"Checksum mismatch for {name}")
    except UnicodeDecodeError:
        problem("MANIFEST.sha256", None, "Manifest must use UTF-8 encoding")
    if covered != set(contents) - {str(manifest_path)}:
        problem("MANIFEST.sha256", None, "Every source file must be covered by the manifest")
    tables = {}
    row_count = 0
    for path, data in contents.items():
        if not path.lower().endswith(".csv"):
            continue
        name = PurePosixPath(path).stem
        if name not in TABLE_NAMES or str(PurePosixPath(path).parent) != str(root) or name in tables:
            problem(path, None, "Unrecognized or duplicate curriculum table")
            continue
        try:
            reader = csv.DictReader(io.StringIO(data.decode("utf-8-sig"), newline=""), strict=True)
            headers = reader.fieldnames or []
            if len(headers) != len(set(headers)) or any(not header or header != header.strip() for header in headers):
                raise ValueError("CSV headers must be unique, non-empty and have no surrounding spaces")
            missing = REQUIRED.get(name, set()) - set(headers)
            if missing:
                raise ValueError(f"Missing columns: {', '.join(sorted(missing))}")
            rows = []
            for line_number, row in enumerate(reader, 2):
                row_count += 1
                if row_count > 50000 or len(rows) >= 20000:
                    raise ValueError("Package exceeds the 50,000 total / 20,000 per-table row limit")
                if None in row or any(value is None or len(value) > 64000 or "\x00" in value for value in row.values()):
                    problem(name + ".csv", line_number, "Incorrect column count, null byte or field longer than 64,000 characters")
                    continue
                rows.append({key: value.strip() for key, value in row.items()})
            tables[name] = rows
        except (UnicodeDecodeError, csv.Error, ValueError) as exc:
            problem(name + ".csv", None, str(exc))
    for name in REQUIRED:
        if not tables.get(name):
            problem(name + ".csv", None, "Required table is missing or empty")
    if errors:
        raise PackageValidationError(errors)

    editions = {row["curriculum_version"] for rows in tables.values() for row in rows if "curriculum_version" in row}
    if len(editions) != 1 or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{1,59}", next(iter(editions), "")):
        problem("subjects.csv", None, "All tables must use the same valid curriculum edition code")
    edition = next(iter(editions), "")
    sessions = {row["academic_session"] for row in tables["subjects"]}
    if len(sessions) != 1 or not re.fullmatch(r"\d{4}-\d{2}(?:\d{2})?", next(iter(sessions), "")):
        problem("subjects.csv", None, "Use one academic session, such as 2026-27")
    session = next(iter(sessions), "")
    start_year = int(session[:4]) if session[:4].isdigit() else 0
    if session and session.split("-")[-1] not in {str(start_year + 1), str(start_year + 1)[-2:]}:
        problem("subjects.csv", None, "Academic session must cover consecutive years")
    subjects, units, topic_codes, activity_codes = {}, {}, set(), set()
    unit_keys, topic_positions = set(), set()
    for table in ("subjects", "units", "theory_topics", "lab_activities"):
        for line_number, row in enumerate(tables[table], 2):
            try:
                _number(row["semester"], 1, 12)
                if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,19}", row["subject_code"]):
                    raise ValueError("Invalid subject code (maximum 20 characters)")
                identity = _identity(row)
                if table == "subjects":
                    if identity in subjects:
                        raise ValueError("Duplicate semester/subject identity")
                    if row.get("subject_display_name") and len(row["subject_display_name"]) > 100:
                        raise ValueError("Subject display name exceeds 100 characters")
                    if row["subject_type"] not in {"Theory", "Lab"} or not 1 <= len(row["subject_name"]) <= 100:
                        raise ValueError("Use Theory or Lab and a subject name of 1–100 characters")
                    if row["year"] not in {"First Year", "Second Year", "Third Year", "Fourth Year", "Fifth Year", "1", "2", "3", "4", "5"}:
                        raise ValueError("Unrecognized academic year")
                    _number(row["credits"], 0, 30)
                    _number(row["semester_slot"], 1, 500)
                    for field in ("is_alternative_slot", "is_non_credit"):
                        if row[field] not in {"true", "false"}:
                            raise ValueError(f"{field} must be true or false")
                    if (row["is_alternative_slot"] == "true") != bool(row["alternative_group"]):
                        raise ValueError("Alternative courses require an alternative group; standalone courses must not have one")
                    if len(row["alternative_group"]) > 60:
                        raise ValueError("Alternative group exceeds 60 characters")
                    if (row["is_non_credit"] == "true") != (int(row["credits"]) == 0):
                        raise ValueError("Non-credit status and credits disagree")
                    subjects[identity] = row
                else:
                    if identity not in subjects:
                        raise ValueError("Unknown subject/semester parent")
                    if row.get("subject_type") and row["subject_type"] != subjects[identity]["subject_type"]:
                        raise ValueError("Subject type differs from the subject record")
                    if table == "units":
                        _number(row["unit_number"], 1, 500)
                        key = _key(row, "unit_number")
                        if key in units or row["unit_key"] in unit_keys or not row["unit_key"] or not 1 <= len(row["unit_title"]) <= 100:
                            raise ValueError("Duplicate unit, missing stable unit key or invalid unit title")
                        if row["unit_kind"] not in {"theory_unit", "lab_module", "lab_experiment_list", "noncredit_activity"}:
                            raise ValueError("Unrecognized unit kind")
                        units[key] = row
                        unit_keys.add(row["unit_key"])
                    else:
                        field = "topic_code" if table == "theory_topics" else "activity_code"
                        codes = topic_codes if table == "theory_topics" else activity_codes
                        code = row[field]
                        title = row["topic_name"] if table == "theory_topics" else row["activity_title"]
                        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,79}", code) or code in codes or not title or len(title) > (150 if table == "theory_topics" else 500):
                            raise ValueError("Duplicate/invalid stable code or missing/oversized title")
                        codes.add(code)
                        if table == "theory_topics" or row["unit_number"]:
                            parent = units.get(_key(row, "unit_number"))
                            if parent is None:
                                raise ValueError("Unknown unit parent")
                            if table == "theory_topics":
                                _number(row["topic_number"], 1, 1000)
                                position = (_key(row, "unit_number"), row["topic_number"])
                                if position in topic_positions:
                                    raise ValueError("Duplicate topic position in a unit")
                                topic_positions.add(position)
                                if row.get("source_text_reference") and row["source_text_reference"] != parent["unit_key"]:
                                    raise ValueError("Topic source-text reference differs from its unit")
                                if parent["unit_kind"] != "theory_unit":
                                    raise ValueError("Theory topics must reference a theory unit")
            except ValueError as exc:
                problem(table + ".csv", line_number, str(exc))
    if topic_codes & activity_codes:
        problem("lab_activities.csv", None, "Activity codes overlap theory topic codes")
    for table, rows in tables.items():
        if table in REQUIRED:
            continue
        for line_number, row in enumerate(rows, 2):
            if row.get("subject_code") and _identity(row) not in subjects:
                problem(table + ".csv", line_number, "Unknown subject/semester parent")
    for key, unit in units.items():
        linked = [row for row in tables["theory_topics"] if _key(row, "unit_number") == key]
        if unit.get("topic_count") and unit["topic_count"] != str(len(linked)):
            problem("units.csv", None, f"Topic count differs for {unit['unit_key']}")
    pdfs = [data for path, data in contents.items() if path.lower().endswith(".pdf")]
    if len(pdfs) != 1:
        problem("source", None, "Include exactly one source PDF")
        page_count = 0
    else:
        try:
            pdf = PdfReader(io.BytesIO(pdfs[0]))
            if pdf.is_encrypted:
                raise ValueError("Source PDF must not be encrypted")
            page_count = len(pdf.pages)
            if not 1 <= page_count <= 2000:
                raise ValueError("Source PDF must contain 1–2,000 pages")
        except Exception:
            page_count = 0
            problem("source", None, "Source PDF could not be read")
    for table, rows in tables.items():
        for line_number, row in enumerate(rows, 2):
            for field in ("source_page", "source_page_start", "source_page_end", "source_pages", "unit_source_pages"):
                value = row.get(field, "")
                if value and (not re.fullmatch(r"[\d;,\s\-–]+", value) or any(not 1 <= int(n) <= page_count for n in re.findall(r"\d+", value))):
                    problem(table + ".csv", line_number, f"{field} must reference a valid source PDF page")
    audit_ids = [row.get("issue_id", "") for row in tables.get("source_audit", [])]
    if len(audit_ids) > 100 or len(audit_ids) != len(set(audit_ids)) or any(not value or len(value) > 80 for value in audit_ids):
        problem("source_audit.csv", None, "Use at most 100 unique, non-empty source issue IDs")
    if errors:
        raise PackageValidationError(errors)
    warnings = [row for row in tables.get("source_audit", []) if row.get("severity", "").lower() != "resolved"]
    semester_credits = []
    for semester in sorted({row["semester"] for row in subjects.values()}, key=int):
        standalone = 0
        options = defaultdict(list)
        for row in subjects.values():
            if row["semester"] != semester:
                continue
            if row["alternative_group"]:
                options[row["alternative_group"]].append(int(row["credits"]))
            else:
                standalone += int(row["credits"])
        semester_credits.append({"semester": int(semester), "minimum": standalone + sum(min(v) for v in options.values()), "maximum": standalone + sum(max(v) for v in options.values()), "alternative_groups": len(options)})
    return ParsedPackage(hashlib.sha256(raw).hexdigest(), tables, {
        "valid": True, "edition": edition, "academic_year": f"{start_year}-{start_year + 1}",
        "counts": {name: len(rows) for name, rows in tables.items()},
        "source_pages": page_count, "source_issues": warnings, "semester_credits": semester_credits,
        "file_hashes": {str(PurePosixPath(path).relative_to(root)): hashlib.sha256(data).hexdigest() for path, data in contents.items()},
        "errors": [],
    })


def parse_identity_mapping(value):
    if value is None or not isinstance(value, str):
        return {}
    try:
        mapping = json.loads(value)
    except (ValueError, TypeError) as exc:
        raise PackageValidationError([{"file": "identity mapping", "row": None, "message": "Identity mapping must be a JSON object"}]) from exc
    if not isinstance(mapping, dict):
        raise PackageValidationError([{"file": "identity mapping", "row": None, "message": "Identity mapping must be a JSON object"}])
    return mapping


def validate_identity_mapping(db, parsed, mapping):
    errors = []
    if not isinstance(mapping, dict) or set(mapping) - {"subjects", "units", "topics"}:
        raise PackageValidationError([{"file": "identity mapping", "row": None, "message": "Use only subjects, units and topics mappings"}])
    definitions = {
        "subjects": ({_identity(row): row for row in parsed.tables["subjects"]}, Subject),
        "units": ({_key(row, "unit_number"): row for row in parsed.tables["units"]}, Unit),
        "topics": ({row["topic_code"]: row for row in parsed.tables["theory_topics"]}, Topic),
    }
    mapped = {}
    for section, (sources, model) in definitions.items():
        values = mapping.get(section, {})
        if not isinstance(values, dict) or len(values) > 5000:
            raise PackageValidationError([{"file": "identity mapping", "row": None, "message": f"{section} must be an object with at most 5,000 mappings"}])
        target_ids = [target for target in values.values() if type(target) is int and target > 0]
        objects = {}
        for offset in range(0, len(target_ids), 500):
            objects.update({obj.id: obj for obj in db.scalars(select(model).where(model.id.in_(target_ids[offset:offset + 500])))})
        seen = set()
        for source, target in values.items():
            row = sources.get(source)
            obj = objects.get(target) if type(target) is int else None
            valid = row is not None and obj is not None
            if valid and section == "subjects":
                valid = obj.type == row["subject_type"].lower()
                uniqueness = (row["semester"], target)
            else:
                uniqueness = target
            if valid and section == "units":
                valid = obj.subject_id == mapping.get("subjects", {}).get(_identity(row))
            if valid and section == "topics":
                valid = obj.unit_id == mapping.get("units", {}).get(_key(row, "unit_number"))
            if not valid or uniqueness in seen:
                errors.append({"file": "identity mapping", "row": None, "message": f"Invalid or duplicate {section} mapping for {source}. Map its existing parent first and keep the same parent relationship."})
            else:
                seen.add(uniqueness)
        mapped[section] = values
    for row in parsed.tables["units"]:
        identity = _identity(row)
        parent = mapping.get("subjects", {}).get(identity)
        if parent and _key(row, "unit_number") not in mapping.get("units", {}):
            existing = db.scalar(select(Unit.id).where(Unit.subject_id == parent, Unit.number == int(row["unit_number"])))
            if existing is not None:
                errors.append({"file": "identity mapping", "row": None, "message": f"Map the existing unit explicitly before reusing {identity} unit {row['unit_number']}"})
    if errors:
        raise PackageValidationError(errors)
    return mapped


def mapping_digest(mapping):
    normalized = {key: mapping.get(key, {}) for key in ("subjects", "units", "topics")}
    return hashlib.sha256(json.dumps(normalized, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def preview_package(db, parsed, identity_mapping=None):
    identity_mapping = validate_identity_mapping(db, parsed, identity_mapping or {})
    report = dict(parsed.report, sha256=parsed.sha256)
    report["identity_mapping_sha256"] = mapping_digest(identity_mapping)
    version = db.scalar(select(SyllabusVersion).where(SyllabusVersion.code == report["edition"]))
    package = db.scalar(select(CurriculumPackage).where(CurriculumPackage.syllabus_version_id == version.id)) if version else None
    same = package and package.sha256 == parsed.sha256 and package.report.get("identity_mapping_sha256", mapping_digest({})) == report["identity_mapping_sha256"]
    report["operation"] = "unchanged" if same else "conflict" if version else "create"
    report["version_id"] = version.id if version else None
    report["package_id"] = package.id if package else None
    report["reviewed"] = bool(package and package.reviewed_at)
    creating = report["operation"] == "create"
    report["changes"] = {"subjects_created": report["counts"]["subjects"] - len(identity_mapping["subjects"]) if creating else 0, "units_created": report["counts"]["units"] - len(identity_mapping["units"]) if creating else 0, "topics_created": report["counts"]["theory_topics"] - len(identity_mapping["topics"]) if creating else 0, "topics_reused": len(identity_mapping["topics"]), "activities_preserved": report["counts"]["lab_activities"], "existing_records_updated": 0}
    report["student_records_changed"] = 0
    report["identity_policy"] = "Unmapped topics receive new identities. Explicitly mapped topics keep their existing progress and question links. Existing canonical records are never renamed or overwritten."
    if report["operation"] == "conflict":
        report["errors"] = [{"file": "subjects.csv", "row": None, "message": "This edition code already exists with different content. Use a new edition; existing drafts and published versions are not overwritten."}]
        report["valid"] = False
    return report


def _internal_code(prefix, edition, key, length):
    return prefix + hashlib.sha256(f"{edition}/{key}".encode()).hexdigest()[:length - len(prefix)]


def import_package(db, raw, filename, actor, expected_sha256, identity_mapping=None, expected_mapping_sha256=""):
    parsed = parse_package(raw)
    if parsed.sha256 != expected_sha256:
        raise PackageValidationError([{"file": "archive", "row": None, "message": "Package changed since preview; validate it again"}])
    identity_mapping = validate_identity_mapping(db, parsed, identity_mapping or {})
    digest = mapping_digest(identity_mapping)
    has_mapping = any(identity_mapping.values())
    if (has_mapping or expected_mapping_sha256) and expected_mapping_sha256 != digest:
        raise PackageValidationError([{"file": "identity mapping", "row": None, "message": "Identity mapping changed since preview; validate the package again"}])
    report = preview_package(db, parsed, identity_mapping)
    if not report["valid"]:
        raise PackageValidationError(report["errors"])
    if report["operation"] == "unchanged":
        return report
    edition = report["edition"]
    version = SyllabusVersion(code=edition, title=f"{edition} curriculum", academic_year=report["academic_year"], source="Imported curriculum source package", status="draft", is_public=False)
    db.add(version)
    db.flush()
    program = None
    if len(identity_mapping["subjects"]) < len(parsed.tables["subjects"]):
        program = Program(college="Shared curriculum catalogue", branch="Curriculum packages", year=1, semester=1)
        db.add(program)
        db.flush()
    mappings = {"subjects": {}, "units": {}, "topics": {}}
    tables = parsed.tables
    # Batch each dependency level. A real catalogue must not issue one database
    # round trip per topic when imported over a hosted PostgreSQL connection.
    existing = {}
    for section, model in (("subjects", Subject), ("units", Unit), ("topics", Topic)):
        ids = set(identity_mapping[section].values())
        existing[section] = {obj.id: obj for obj in db.scalars(select(model).where(model.id.in_(ids)))} if ids else {}
    subject_objects, new_subjects = {}, []
    ordered_subjects = sorted(tables["subjects"], key=lambda row: (int(row["semester"]), int(row["semester_slot"]), row["subject_code"]))
    for row in ordered_subjects:
        identity = _identity(row)
        subject = existing["subjects"].get(identity_mapping["subjects"].get(identity))
        if subject is None:
            subject = Subject(program_id=program.id, code=_internal_code("CS", edition, identity, 20), name=row.get("subject_display_name") or row["subject_name"], type=row["subject_type"].lower())
            new_subjects.append(subject)
        subject_objects[identity] = subject
    db.add_all(new_subjects)
    db.flush()
    semester_positions = defaultdict(int)
    placements = {}
    for row in ordered_subjects:
        identity = _identity(row)
        semester_positions[row["semester"]] += 1
        placements[identity] = SyllabusVersionSubject(syllabus_version_id=version.id, subject_id=subject_objects[identity].id, position=semester_positions[row["semester"]], semester=int(row["semester"]), credits=int(row["credits"]), choice_group=row["alternative_group"] or None, choice_option=row["subject_code"] if row["alternative_group"] else None, code_override=row["subject_code"], name_override=row.get("subject_display_name") or row["subject_name"])
    db.add_all(placements.values())
    db.flush()
    for identity, placement in placements.items():
        mappings["subjects"][identity] = {"subject_id": placement.subject_id, "version_subject_id": placement.id}
    unit_objects, new_units = {}, []
    for row in tables["units"]:
        key = _key(row, "unit_number")
        unit = existing["units"].get(identity_mapping["units"].get(key))
        if unit is None:
            unit = Unit(subject_id=subject_objects[_identity(row)].id, number=int(row["unit_number"]), title=row["unit_title"])
            new_units.append(unit)
        unit_objects[key] = unit
    db.add_all(new_units)
    db.flush()
    version_units = {}
    for row in tables["units"]:
        key = _key(row, "unit_number")
        version_units[key] = SyllabusVersionUnit(version_subject_id=placements[_identity(row)].id, unit_id=unit_objects[key].id, position=int(row["unit_number"]), title_override=row["unit_title"])
    db.add_all(version_units.values())
    db.flush()
    for key, unit in version_units.items():
        mappings["units"][key] = {"unit_id": unit.unit_id, "version_unit_id": unit.id}
    candidate_codes = {row["topic_code"] for row in tables["theory_topics"]} | {_internal_code("CT", edition, row["topic_code"], 30) for row in tables["theory_topics"]}
    reserved_codes = set()
    candidate_codes = sorted(candidate_codes)
    for offset in range(0, len(candidate_codes), 500):
        reserved_codes.update(db.scalars(select(Topic.code).where(Topic.code.in_(candidate_codes[offset:offset + 500]))))
    topic_objects, new_topics = {}, []
    for row in tables["theory_topics"]:
        code = row["topic_code"]
        topic = existing["topics"].get(identity_mapping["topics"].get(code))
        if topic is None:
            internal = code if len(code) <= 30 and code not in reserved_codes else _internal_code("CT", edition, code, 30)
            if internal in reserved_codes:
                raise PackageValidationError([{"file": "identity mapping", "row": None, "message": f"Topic identity collision for {code}; review an explicit existing-topic mapping"}])
            reserved_codes.add(internal)
            topic = Topic(unit_id=unit_objects[_key(row, "unit_number")].id, code=internal, name=row["topic_name"])
            new_topics.append(topic)
        topic_objects[code] = topic
    db.add_all(new_topics)
    db.flush()
    db.add_all([SyllabusVersionTopic(version_unit_id=version_units[_key(row, "unit_number")].id, topic_id=topic_objects[row["topic_code"]].id, position=int(row["topic_number"]), name_override=row["topic_name"]) for row in tables["theory_topics"]])
    for code, topic in topic_objects.items():
        mappings["topics"][code] = topic.id
    package = CurriculumPackage(syllabus_version_id=version.id, imported_by_user_id=actor.id, filename=PurePosixPath(filename.replace("\\", "/")).name[:180], sha256=parsed.sha256, archive=raw, tables=tables, mappings=mappings, report=dict(parsed.report, identity_mapping_sha256=digest, identity_mapping=identity_mapping))
    db.add(package)
    db.flush()
    db.add(AuditEvent(actor_user_id=actor.id, action="curriculum.package_imported", resource_type="syllabus_version", resource_id=str(version.id), event_data={"edition": edition, "package_id": package.id, "sha256": parsed.sha256, "counts": report["counts"], "source_issue_count": len(report["source_issues"])}))
    return dict(report, version_id=version.id, package_id=package.id, status="draft", is_public=False)


def enrich_subject(db, version_id, tree):
    """Called only after normal syllabus authorization has resolved a subject."""
    package = db.scalar(select(CurriculumPackage).where(CurriculumPackage.syllabus_version_id == version_id))
    if package is None:
        return tree
    identity = next((key for key, value in package.mappings["subjects"].items() if value["subject_id"] == tree["id"]), None)
    if identity is None:
        return tree
    rows = package.tables
    tree["catalogue"] = next(row for row in rows["subjects"] if _identity(row) == identity)
    for name in ("lab_activities", "resources", "course_details", "assessment_components", "subject_attributes"):
        tree[name] = [row for row in rows.get(name, []) if _identity(row) == identity]
    reverse_topics = {value: key for key, value in package.mappings["topics"].items()}
    for unit in tree["units"]:
        unit_source = next((row for row in rows["units"] if _identity(row) == identity and package.mappings["units"][_key(row, "unit_number")]["unit_id"] == unit["id"]), None)
        unit["catalogue"] = unit_source
        for topic in unit["topics"]:
            if topic["id"] in reverse_topics:
                topic["code"] = reverse_topics[topic["id"]]
    return tree


def resolve_package_topic(db, edition, semester, subject_code, topic_code):
    """Resolve a question CSV against explicit source identities, not aliases alone."""
    package = db.scalar(select(CurriculumPackage).join(SyllabusVersion, SyllabusVersion.id == CurriculumPackage.syllabus_version_id).where(SyllabusVersion.code == edition))
    if package is None:
        raise ValueError("Unknown curriculum_version for a source package")
    matches = [row for row in package.tables["theory_topics"] if row["subject_code"].upper() == subject_code.upper() and row["topic_code"].upper() == topic_code.upper() and (not semester or row["semester"] == str(semester))]
    if len(matches) != 1:
        raise ValueError("Source topic/subject does not resolve uniquely in this curriculum version; include the correct semester")
    row = matches[0]
    subject = db.get(Subject, package.mappings["subjects"][_identity(row)]["subject_id"])
    topic = db.get(Topic, package.mappings["topics"][row["topic_code"]])
    if subject is None or topic is None or db.get(Unit, topic.unit_id).subject_id != subject.id:
        raise ValueError("Imported topic mapping no longer matches its subject")
    return subject, topic
