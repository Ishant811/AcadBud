"""Preview-first operator removal of structured account data, never a public API.

Shared required authorship blocks removal until a separately reviewed transfer.
Semantic content, providers, backup expiry and legal holds require case clearance.
"""
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from uuid import UUID

from sqlalchemy import delete, func, or_, select, update
from app.core.database import Base
from app.models import AccountDeletionCase, AuditEvent, AuthIdentity, AuthSession, PDFImportJob, PlatformAdmin, User
from app.services.deletion_operations import RECEIPT, reserve_case, sync_directory, write_receipt

PRIVATE = {
    name: "user_id" for name in (
        "account_security_state", "ai_usage_records", "auth_identities", "auth_sessions",
        "class_memberships", "cohort_access_requests", "college_admin_grants", "faculty_assignments",
        "notifications", "pdf_import_jobs", "platform_admins", "question_bank_contributors",
        "student_study_profiles", "user_preferences", "deadline_status", "flashcards", "progress",
        "quiz_attempts", "student_subject_enrollments", "study_plan_items", "bookmarks",
        "flashcard_reviews", "practice_attempts", "revision_schedules",
    )
}
PRIVATE["deadlines"] = "owner_id"
SHARED_REQUIRED = {("announcements", "author_id"), ("classroom_assessments", "faculty_user_id"),
                   ("onboarding_invitations", "created_by_user_id"),
                   ("question_bank_contributors", "granted_by_user_id"), ("deadline_approvals", "approver_user_id")}
NULLABLE = {
    (table, column) for table, columns in {
        "audit_events": "actor_user_id", "cohort_access_requests": "reviewed_by_user_id",
        "college_admin_grants": "granted_by_user_id", "college_syllabus_selections": "selected_by_user_id",
        "curriculum_packages": "imported_by_user_id reviewed_by_user_id", "deadlines": "created_by_id approved_by_id",
        "platform_admins": "granted_by_user_id", "beta_access_requests": "reviewed_by_user_id",
        "questions": "created_by_user_id", "student_subject_enrollments": "selected_by_user_id",
        "account_deletion_cases": "user_id", "exam_papers": "owner_id",
    }.items() for column in columns.split()
}


class LifecycleError(ValueError):
    pass


def _check_classification():
    for table in Base.metadata.tables.values():
        for column in table.columns:
            if not any(f.target_fullname == "users.id" for f in column.foreign_keys):
                continue
            key = (table.name, column.name)
            if PRIVATE.get(table.name) != column.name and key not in SHARED_REQUIRED | NULLABLE:
                raise LifecycleError("An account reference has no reviewed deletion policy; update the lifecycle inventory first.")


def _count(db, table, condition):
    return db.scalar(select(func.count()).select_from(table).where(condition)) or 0


def _audit_related(row, user, subjects):
    if row.actor_user_id == user.id or (row.resource_type in {"user", "users"} and row.resource_id == str(user.id)):
        return True
    identifiers = {user.email.strip().lower(), *(s.lower() for s in subjects)}
    def contains(value):
        if isinstance(value, str):
            return value.strip().lower() in identifiers
        if isinstance(value, list):
            return any(contains(item) for item in value)
        if isinstance(value, dict):
            return any((key in {"user_id", "actor_user_id", "target_user_id"} and item == user.id) or contains(item)
                       for key, item in value.items())
        return False
    return row.resource_id in subjects or contains(row.event_data)


def _plan(db, user_id, root):
    _check_classification()
    user = db.get(User, user_id)
    if user is None:
        raise LifecycleError("Account not found.")
    conditions = {name: Base.metadata.tables[name].c[column] == user_id for name, column in PRIVATE.items()}
    for name in ("onboarding_invitations", "beta_access_requests"):
        conditions[name] = func.lower(Base.metadata.tables[name].c.email) == user.email.lower()
    # Delete children explicitly: SQLite tests and tools need not rely on FK cascades.
    for child, foreign, parent in (("quiz_attempt_questions", "quiz_attempt_id", "quiz_attempts"),
                                   ("flashcard_reviews", "flashcard_id", "flashcards"),
                                   ("deadline_status", "deadline_id", "deadlines"),
                                   ("deadline_approvals", "deadline_id", "deadlines")):
        table = Base.metadata.tables[child]
        predicate = table.c[foreign].in_(select(Base.metadata.tables[parent].c.id).where(conditions[parent]))
        conditions[child] = or_(conditions[child], predicate) if child in conditions else predicate
    subjects = set(db.scalars(select(AuthIdentity.provider_subject).where(AuthIdentity.user_id == user_id)))
    audit_ids = [row.id for row in db.scalars(select(AuditEvent).execution_options(yield_per=250)) if _audit_related(row, user, subjects)]
    conditions["audit_events"] = AuditEvent.id.in_(audit_ids)
    blockers = []
    counts, row_keys = {}, {}
    for name, condition in conditions.items():
        table = Base.metadata.tables[name]
        keys = list(db.execute(select(*table.primary_key.columns).where(condition).limit(100001)))
        if len(keys) > 100000:
            raise LifecycleError("Account exceeds the bounded maintenance batch; prepare a reviewed large-account procedure.")
        counts[name] = len(keys)
        row_keys[name] = sorted([list(key) for key in keys], key=str)
    for name, column in sorted(SHARED_REQUIRED):
        table = Base.metadata.tables[name]
        predicate = table.c[column] == user_id
        if name in conditions:
            predicate = predicate & ~conditions[name]
        count = _count(db, table, predicate)
        if count:
            blockers.append({"reason": "shared_authorship_requires_reviewed_transfer", "table": name, "count": count})
    if user.deactivated_at is None:
        blockers.append({"reason": "account_must_be_suspended"})
    if db.scalar(select(PDFImportJob.id).where(PDFImportJob.user_id == user_id, PDFImportJob.status == "processing").limit(1)):
        blockers.append({"reason": "processing_jobs_must_be_reconciled_with_workers_stopped"})
    paths = []
    root = Path(root).resolve()
    for path in db.scalars(select(PDFImportJob.storage_path).where(PDFImportJob.user_id == user_id)):
        candidate = Path(path)
        if candidate.is_symlink() or candidate.resolve().parent != root or candidate.suffix.lower() != ".pdf":
            blockers.append({"reason": "private_storage_path_requires_review"})
        else:
            paths.append(candidate.resolve())
    # Sensitive values only enter the digest, never the printable plan.
    material = {"user_id": user_id, "email": user.email, "deactivated_at": str(user.deactivated_at),
                "rows": row_keys, "paths": sorted(str(p) for p in paths), "blockers": blockers}
    digest = hashlib.sha256(json.dumps(material, sort_keys=True).encode()).hexdigest()
    public = {"user_id": user_id, "deactivated": user.deactivated_at is not None, "row_counts": counts,
              "private_file_count": len(set(paths)), "blockers": blockers, "plan_sha256": digest}
    return public, conditions, sorted(set(paths)), user


def deletion_plan(db, user_id, root):
    return _plan(db, user_id, root)[0]


def suspend_account(db, user_id, *, case_id):
    case_id = str(UUID(case_id))
    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if user is None:
        raise LifecycleError("Account not found.")
    if db.get(PlatformAdmin, user_id) is not None:
        remaining = db.scalar(select(PlatformAdmin.user_id).join(User, User.id == PlatformAdmin.user_id).where(
            PlatformAdmin.user_id != user_id, User.deactivated_at.is_(None)).limit(1))
        if remaining is None:
            raise LifecycleError("Transfer platform administration before suspending this account.")
    try:
        reserve_case(db, user_id, case_id)
    except ValueError as exc:
        raise LifecycleError(str(exc)) from None
    now = datetime.now(timezone.utc)
    user.deactivated_at = user.deactivated_at or now
    db.execute(update(AuthSession).where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None)).values(revoked_at=now))
    db.add(AuditEvent(actor_user_id=None, action="account.suspended", resource_type="account_deletion", resource_id=case_id))
    db.commit()


def purge_account(db, user_id, root, *, case_id, expected_plan, services_stopped=False, external_clearance=False):
    """Apply only during approved maintenance, after provider/content/hold clearance.

    Move only owned PDFs to a private quarantine before commit. Rollback restores
    them. Post-commit cleanup failure is explicit and must be resolved by operator.
    """
    case_id = str(UUID(case_id))
    if not services_stopped or not external_clearance:
        raise LifecycleError("Maintenance and external/content/legal-hold clearance are required.")
    db.execute(select(User.id).where(User.id == user_id).with_for_update())
    plan, conditions, paths, user = _plan(db, user_id, root)
    if plan["plan_sha256"] != expected_plan or plan["blockers"]:
        raise LifecycleError("Deletion plan changed or has blockers; preview and review again.")
    quarantine = Path(root).resolve() / (".account-purge-" + case_id)
    if quarantine.exists():
        raise LifecycleError("A case quarantine already exists; reconcile it before continuing.")
    operation = db.scalar(select(AccountDeletionCase).where(AccountDeletionCase.case_id == case_id).with_for_update())
    if operation is None or operation.user_id != user_id or operation.state not in {"suspended", "purging"}:
        raise LifecycleError("No matching active deletion operation. Suspend with a fresh case or reconcile first.")
    # Reserve durable identity BEFORE moving files. Completion changes this same
    # row in the deletion transaction, so audit markers cannot misidentify a case.
    operation.state = "purging"
    db.commit()
    moved = []
    created = commit_attempted = False
    try:
        if paths:
            quarantine.mkdir(mode=0o700)
            created = True
            write_receipt(quarantine, operation, [path.name for path in paths])
        for path in paths:
            if path.is_symlink() or path.resolve().parent != Path(root).resolve():
                raise LifecycleError("Private storage changed; no deletion completed.")
            if path.exists():
                destination = quarantine / path.name
                path.rename(destination)
                moved.append((path, destination))
        if created:
            sync_directory(quarantine)
            sync_directory(quarantine.parent)
        for table in reversed(Base.metadata.sorted_tables):
            if table.name in conditions:
                db.execute(delete(table).where(conditions[table.name]))
        for name, column in sorted(NULLABLE):
            table = Base.metadata.tables[name]
            db.execute(update(table).where(table.c[column] == user_id).values({column: None}))
        db.execute(delete(User).where(User.id == user_id))
        completed = datetime.now(timezone.utc)
        db.execute(update(AccountDeletionCase).where(AccountDeletionCase.case_id == case_id,
            AccountDeletionCase.operation_id == operation.operation_id).values(
                state="completed", user_id=None, completed_at=completed))
        db.add(AuditEvent(action="account.structured_data_removed", resource_type="account_deletion", resource_id=case_id,
                          event_data={"private_file_count": len(paths)}))
        commit_attempted = True
        db.commit()
    except Exception:
        try:
            db.rollback()
        except Exception:
            raise LifecycleError("Deletion outcome is uncertain; keep services stopped and reconcile storage in a fresh session.") from None
        if commit_attempted:
            # Even a successful rollback cannot disprove a committed-but-unacknowledged
            # transaction. Never restore or erase files based on that assumption.
            raise LifecycleError("Deletion commit outcome is uncertain; keep services stopped and reconcile storage in a fresh session.") from None
        for original, destination in reversed(moved):
            if original.exists():
                raise LifecycleError("Storage rollback requires operator reconciliation.") from None
            destination.rename(original)
        if created:
            (quarantine / RECEIPT).unlink(missing_ok=True)
            quarantine.rmdir()
        raise
    pending = False
    for _, destination in moved:
        try:
            destination.unlink()
        except OSError:
            pending = True
    if quarantine.exists() and not pending:
        try:
            (quarantine / RECEIPT).unlink()
            quarantine.rmdir()
        except OSError:
            pending = True
    return {"case_id": case_id, "structured_data_removed_at": completed.isoformat(), "storage_cleanup_pending": pending,
            "external_completion_required": True}
