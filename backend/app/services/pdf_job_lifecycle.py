"""Bounded lease recovery and fenced completion; expired work is never retried automatically."""
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from sqlalchemy import exists, select, update
from app.core import config
from app.models import PDFImportJob, User


def claim_job(db, job_id, *, now=None):
    now = now or datetime.now(timezone.utc)
    token = uuid4().hex
    active_owner = exists(select(User.id).where(User.id == PDFImportJob.user_id, User.deactivated_at.is_(None)))
    result = db.execute(update(PDFImportJob).where(
        PDFImportJob.id == job_id, PDFImportJob.status == "queued", active_owner,
    ).values(status="processing", error_message=None, processing_token=token, processing_started_at=now).execution_options(synchronize_session=False))
    db.commit()
    return token if result.rowcount == 1 else None


def finish_job(db, job_id, token, values, *, now=None):
    now = now or datetime.now(timezone.utc)
    result = db.execute(update(PDFImportJob).where(
        PDFImportJob.id == job_id, PDFImportJob.status == "processing",
        PDFImportJob.processing_token == token,
        PDFImportJob.processing_started_at > now - timedelta(seconds=config.PDF_WORKER_LEASE_SECONDS),
    ).values(**values, processing_token=None, processing_started_at=None, completed_at=now).execution_options(synchronize_session=False))
    db.commit()
    return result.rowcount == 1


def recover_expired_jobs(db, *, now=None, limit=None):
    now = now or datetime.now(timezone.utc)
    cutoff = now - timedelta(seconds=config.PDF_WORKER_LEASE_SECONDS)
    expired = (PDFImportJob.status == "processing", PDFImportJob.processing_started_at <= cutoff)
    ids = list(db.scalars(select(PDFImportJob.id).where(*expired).order_by(
        PDFImportJob.processing_started_at, PDFImportJob.id).limit(limit or config.PDF_WORKER_BATCH_SIZE)))
    if not ids:
        return 0
    result = db.execute(update(PDFImportJob).where(PDFImportJob.id.in_(ids), *expired).values(
        status="failed", error_message="Processing was interrupted or exceeded its lease. Contact support before retrying.",
        processing_token=None, processing_started_at=None, completed_at=now,
    ).execution_options(synchronize_session=False))
    db.commit()
    return result.rowcount
