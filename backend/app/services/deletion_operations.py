"""Durable operation identity and crash-safe, operation-bound storage receipts."""
import json
import os
from pathlib import Path
from uuid import UUID, uuid4
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from app.models import AccountDeletionCase, AuditEvent

RECEIPT = ".operation.json"
MAX_RECEIPT_BYTES = 1024 * 1024


def reserve_case(db, user_id, case_id):
    case_id = str(UUID(case_id))
    operation = db.scalar(select(AccountDeletionCase).where(AccountDeletionCase.case_id == case_id).with_for_update())
    if operation is not None:
        if operation.user_id != user_id or operation.state == "completed":
            raise ValueError("Deletion case is already bound or completed. Use a fresh case UUID.")
        return operation
    legacy = db.scalar(select(AuditEvent.id).where(AuditEvent.resource_type == "account_deletion", func.lower(AuditEvent.resource_id) == case_id).limit(1))
    if legacy is not None or db.scalar(select(AccountDeletionCase.case_id).where(AccountDeletionCase.user_id == user_id)) is not None:
        raise ValueError("Deletion case requires reconciliation or is already bound. Do not reuse its UUID.")
    operation = AccountDeletionCase(case_id=case_id, operation_id=str(uuid4()), user_id=user_id, state="suspended")
    db.add(operation)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise ValueError("Deletion case was claimed concurrently; preview again.") from None
    return operation


def write_receipt(directory, operation, filenames):
    data = {"version": 1, "case_id": operation.case_id, "operation_id": operation.operation_id,
            "files": sorted(set(filenames))}
    rendered = json.dumps(data, sort_keys=True)
    if len(rendered.encode("utf-8")) > MAX_RECEIPT_BYTES:
        raise ValueError("Deletion receipt exceeds the recovery bound; prepare a reviewed large-account procedure.")
    with (directory / RECEIPT).open("x", encoding="utf-8") as handle:
        handle.write(rendered)
        handle.flush()
        os.fsync(handle.fileno())
    sync_directory(directory)
    sync_directory(directory.parent)


def sync_directory(directory):
    """Persist Linux rename/receipt directory entries before DB completion."""
    if os.name == "posix":
        descriptor = os.open(directory, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(descriptor)
        finally:
            os.close(descriptor)


def read_receipt(directory, operation):
    path = directory / RECEIPT
    if path.is_symlink() or not path.is_file() or path.stat().st_size > MAX_RECEIPT_BYTES:
        raise ValueError("Missing or unsafe operation receipt; manual reconciliation required.")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if (set(data) != {"version", "case_id", "operation_id", "files"} or data["version"] != 1
                or data["case_id"] != operation.case_id or data["operation_id"] != operation.operation_id
                or not isinstance(data["files"], list) or len(data["files"]) != len(set(data["files"]))):
            raise ValueError
        for name in data["files"]:
            if not isinstance(name, str) or Path(name).name != name or "/" in name or "\\" in name or not name.lower().endswith(".pdf"):
                raise ValueError
        return data
    except (ValueError, TypeError, KeyError):
        raise ValueError("Invalid or mismatched operation receipt; manual reconciliation required.") from None
