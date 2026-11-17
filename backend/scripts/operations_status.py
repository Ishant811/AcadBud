"""Read-only aggregate queue/storage signals; never print filenames, users or URLs."""
import argparse
from datetime import datetime, timedelta, timezone
import json
import shutil
from sqlalchemy import func, select
from app.core import config
from app.core.database import SessionLocal
from app.models import PDFImportJob


def status_snapshot(db, root, *, now=None, max_queue_age=300, min_free_mib=1024):
    now = now or datetime.now(timezone.utc)
    counts = {state: count for state, count in db.execute(select(PDFImportJob.status, func.count()).group_by(PDFImportJob.status))}
    oldest = db.scalar(select(func.min(PDFImportJob.created_at)).where(PDFImportJob.status == "queued"))
    if oldest and oldest.tzinfo is None: oldest = oldest.replace(tzinfo=timezone.utc)
    age = max(0, int((now - oldest).total_seconds())) if oldest else 0
    stale = db.scalar(select(func.count()).select_from(PDFImportJob).where(PDFImportJob.status == "processing",
        PDFImportJob.processing_started_at <= now - timedelta(seconds=config.PDF_WORKER_LEASE_SECONDS))) or 0
    legacy = db.scalar(select(func.count()).select_from(PDFImportJob).where(PDFImportJob.status == "processing",
        PDFImportJob.processing_started_at.is_(None))) or 0
    free = shutil.disk_usage(root).free // (1024 * 1024)
    quarantines = sum(1 for path in root.iterdir() if path.name.startswith(".account-purge-"))
    alerts = []
    if age > max_queue_age: alerts.append("pdf_backlog_age")
    if stale: alerts.append("expired_processing_lease")
    if legacy: alerts.append("legacy_processing_requires_reconciliation")
    if free < min_free_mib: alerts.append("private_storage_low_space")
    if quarantines: alerts.append("deletion_quarantine_requires_reconciliation")
    return {"queue_counts": counts, "oldest_queued_seconds": age, "expired_leases": stale,
            "unleased_processing": legacy, "private_storage_free_mib": free, "quarantines": quarantines, "alerts": alerts}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--max-queue-age", type=int, default=300)
    parser.add_argument("--min-free-mib", type=int, default=1024)
    args = parser.parse_args()
    try:
        with SessionLocal() as db:
            report = status_snapshot(db, config.PDF_IMPORT_DIR, max_queue_age=args.max_queue_age, min_free_mib=args.min_free_mib)
        print(json.dumps(report)); return 2 if report["alerts"] else 0
    except Exception:
        print(json.dumps({"alerts": ["operations_check_unavailable"]})); return 2


if __name__ == "__main__":
    raise SystemExit(main())
