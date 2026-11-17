"""Preview stale/legacy PDF recovery; explicit maintenance confirmation for apply."""
import argparse
import hashlib
import json
from datetime import datetime, timedelta, timezone
from sqlalchemy import or_, select, update
from app.core import config
from app.core.database import SessionLocal
from app.models import PDFImportJob


def recovery_plan(db, include_unleased=False, *, now=None):
    now = now or datetime.now(timezone.utc)
    condition = PDFImportJob.processing_started_at <= now - timedelta(seconds=config.PDF_WORKER_LEASE_SECONDS)
    if include_unleased:
        condition = or_(condition, PDFImportJob.processing_started_at.is_(None))
    rows = list(db.execute(select(PDFImportJob.id, PDFImportJob.processing_token, PDFImportJob.processing_started_at)
        .where(PDFImportJob.status == "processing", condition).order_by(PDFImportJob.id).limit(1001)))
    if len(rows) > 1000:
        raise ValueError("Recovery exceeds bounded batch; prepare an operator-reviewed partition.")
    digest = hashlib.sha256(json.dumps([[key, token, str(start)] for key, token, start in rows]).encode()).hexdigest()
    return {"job_count": len(rows), "include_unleased": include_unleased, "plan_sha256": digest}, [row[0] for row in rows], condition


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--include-unleased", action="store_true")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--confirm-workers-stopped", action="store_true")
    parser.add_argument("--plan-sha256")
    args = parser.parse_args(argv)
    try:
        with SessionLocal() as db:
            plan, ids, condition = recovery_plan(db, args.include_unleased)
            if not args.apply:
                print(json.dumps({"mode": "preview_only", **plan}, indent=2)); return 0
            if not args.confirm_workers_stopped or args.plan_sha256 != plan["plan_sha256"]:
                raise ValueError
            count = db.execute(update(PDFImportJob).where(PDFImportJob.id.in_(ids), PDFImportJob.status == "processing", condition)
                .values(status="failed", error_message="Interrupted processing was reconciled by an operator. Contact support before retrying.",
                    completed_at=datetime.now(timezone.utc), processing_token=None, processing_started_at=None)
                .execution_options(synchronize_session=False)).rowcount
            db.commit()
            print(json.dumps({"recovered_count": count, "automatically_requeued": False})); return 0
    except Exception:
        print(json.dumps({"error": "Recovery refused or failed. Stop workers, review a fresh bounded preview and supply its digest."})); return 2


if __name__ == "__main__":
    raise SystemExit(main())
