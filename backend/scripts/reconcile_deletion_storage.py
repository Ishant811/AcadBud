"""Preview/reconcile one interrupted deletion quarantine during maintenance."""
import argparse
import hashlib
import json
from pathlib import Path
from uuid import UUID
from sqlalchemy import select
from app.core.config import PDF_IMPORT_DIR
from app.core.database import SessionLocal
from app.models import AccountDeletionCase, PDFImportJob, User
from app.services.deletion_operations import RECEIPT, read_receipt


def reconcile(db, root, case_id, *, apply=False, expected_plan=None, services_stopped=False):
    case_id = str(UUID(case_id)); root = Path(root).resolve()
    directory = root / (".account-purge-" + case_id)
    if directory.is_symlink() or directory.resolve().parent != root or not directory.is_dir():
        raise ValueError("Case quarantine is unavailable.")
    # CLI opens a fresh SessionLocal per invocation. Refresh ORM state too, so
    # callers cannot decide a commit outcome from an old identity-map object.
    operation = db.scalar(select(AccountDeletionCase).where(AccountDeletionCase.case_id == case_id)
        .execution_options(populate_existing=True))
    if operation is None:
        raise ValueError("Legacy/unknown case requires manual reconciliation.")
    receipt = read_receipt(directory, operation)
    committed = operation.state == "completed"
    if not committed and (operation.state not in {"suspended", "purging"} or operation.user_id is None):
        raise ValueError("Ambiguous deletion operation state.")
    files = sorted(path for path in directory.iterdir() if path.name != RECEIPT)
    for path in files:
        if path.is_symlink() or not path.is_file() or path.suffix.lower() != ".pdf" or path.resolve().parent != directory:
            raise ValueError("Quarantine requires manual review.")
        if path.name not in receipt["files"]:
            raise ValueError("File does not belong to this deletion operation.")
        target = root / path.name
        if committed and db.scalar(select(PDFImportJob.id).where(PDFImportJob.storage_path == str(target)).limit(1)) is not None:
            raise ValueError("A live job still references quarantined storage.")
        if not committed:
            owner = db.scalar(select(User).join(PDFImportJob, PDFImportJob.user_id == User.id)
                .where(PDFImportJob.storage_path == str(target), User.id == operation.user_id, User.deactivated_at.is_not(None)).limit(1))
            if target.exists() or owner is None:
                raise ValueError("Storage restoration is not safe.")
    material = [case_id, operation.operation_id, operation.state, receipt, [(p.name, p.stat().st_size, p.stat().st_mtime_ns) for p in files]]
    digest = hashlib.sha256(json.dumps(material).encode()).hexdigest()
    report = {"case_id": case_id, "file_count": len(files), "action": "erase_committed_quarantine" if committed else "restore_uncommitted_quarantine", "plan_sha256": digest}
    if apply:
        if not services_stopped or digest != expected_plan:
            raise ValueError("Maintenance confirmation and fresh preview digest are required.")
        for path in files:
            if committed: path.unlink()
            else: path.rename(root / path.name)
        (directory / RECEIPT).unlink()
        directory.rmdir()
        report["applied"] = True
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case-id", required=True)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--plan-sha256")
    parser.add_argument("--confirm-services-stopped", action="store_true")
    args = parser.parse_args()
    try:
        with SessionLocal() as db:
            result = reconcile(db, PDF_IMPORT_DIR, args.case_id, apply=args.apply,
                expected_plan=args.plan_sha256, services_stopped=args.confirm_services_stopped)
        print(json.dumps(result)); return 0
    except Exception:
        print(json.dumps({"error": "Quarantine reconciliation refused or interrupted. Keep services stopped and review a fresh preview."})); return 2


if __name__ == "__main__":
    raise SystemExit(main())
