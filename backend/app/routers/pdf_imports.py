from datetime import datetime, timezone
from pathlib import Path
import os
import re
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import MAX_PDF_BYTES, PDF_IMPORT_DIR
from app.core.database import get_db
from app.core.deps import get_current_user, require_admin
from app.models import PDFImportJob, User, Question, Topic, Unit, AuditEvent
from app.services import questions as question_service
from app.schemas.pdf_import import PDFImportOut
from app.schemas.pdf_review import PDFReviewIn
from app.services.upload_limits import enforce_upload_limit

router = APIRouter(prefix="/imports/pdf", tags=["PDF imports"])
admin_router = APIRouter(prefix="/admin/imports", tags=["PDF review administration"])

@router.post("", response_model=PDFImportOut, status_code=status.HTTP_202_ACCEPTED)
def upload_pdf(file: UploadFile = File(...), consent_to_ai_processing: bool = Form(...), user: User = Depends(get_current_user), db: Session = Depends(get_db), request: Request = None):
    enforce_upload_limit(db, request, user.id, kind="pdf")
    if not consent_to_ai_processing:
        raise HTTPException(status_code=400, detail="Consent is required because extracted text may be sent to Gemini for draft question extraction")
    if os.getenv("VERCEL"):
        raise HTTPException(status_code=503, detail="PDF imports require the persistent worker/storage service and are disabled on Vercel.")
    original = Path(file.filename or "upload.pdf").name[:255]
    if not original.lower().endswith(".pdf") or file.content_type not in {"application/pdf", "application/octet-stream"}:
        raise HTTPException(status_code=415, detail="Upload a PDF file")
    content = file.file.read(MAX_PDF_BYTES + 1)
    if len(content) > MAX_PDF_BYTES:
        raise HTTPException(status_code=413, detail=f"PDF exceeds the {MAX_PDF_BYTES // (1024 * 1024)} MB limit")
    if not content.startswith(b"%PDF-"):
        raise HTTPException(status_code=415, detail="File does not have a valid PDF signature")
    try:
        PDF_IMPORT_DIR.mkdir(parents=True, exist_ok=True)
        # Restrict storage to the configured private directory and never use the client filename as a path.
        stored_name = f"{uuid.uuid4().hex}.pdf"
        target = (PDF_IMPORT_DIR / stored_name).resolve()
        if target.parent != PDF_IMPORT_DIR:
            raise HTTPException(status_code=500, detail="Invalid private storage path")
        with target.open("xb") as handle:
            handle.write(content)
    except OSError as exc:
        raise HTTPException(status_code=503, detail="Private PDF storage is unavailable") from exc
    job = PDFImportJob(user_id=user.id, college_id=user.college_id, original_filename=original, storage_path=str(target), status="queued")
    db.add(job)
    try:
        db.flush()
        db.add(AuditEvent(actor_user_id=user.id, college_id=job.college_id,
            action="pdf_import.queued", resource_type="pdf_import_job", resource_id=str(job.id),
            event_data={"filename": original, "status": "queued"}))
        db.commit()
        db.refresh(job)
    except Exception:
        db.rollback()
        target.unlink(missing_ok=True)
        raise
    return job

@router.get("", response_model=list[PDFImportOut])
def list_pdf_imports(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(PDFImportJob).where(PDFImportJob.user_id == user.id).order_by(PDFImportJob.created_at.desc(), PDFImportJob.id.desc())).all()

@router.get("/{job_id}", response_model=PDFImportOut)
def get_pdf_import(job_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    job = db.get(PDFImportJob, job_id)
    if job is None or job.user_id != user.id:
        raise HTTPException(status_code=404, detail="PDF import not found")
    return job


@admin_router.get("/pdf")
def list_pdf_imports_for_review(status_filter: str | None = None, limit: int = 50, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Platform admins can discover pending review jobs without exposing storage paths."""
    if status_filter is not None and status_filter not in {"queued", "processing", "needs_review", "imported", "reviewed", "failed"}:
        raise HTTPException(status_code=422, detail="Unsupported import status filter")
    limit = max(1, min(limit, 200))
    query = select(PDFImportJob, User.email).join(User, User.id == PDFImportJob.user_id)
    if status_filter:
        query = query.where(PDFImportJob.status == status_filter)
    rows = db.execute(query.order_by(PDFImportJob.created_at.desc(), PDFImportJob.id.desc()).limit(limit)).all()
    return [{
        "id": job.id, "user_id": job.user_id, "user_email": email, "college_id": job.college_id,
        "original_filename": job.original_filename, "status": job.status, "error_message": job.error_message,
        "result_summary": job.result_summary, "created_at": job.created_at, "completed_at": job.completed_at,
    } for job, email in rows]


@router.post("/{job_id}/review")
def review_pdf_import(job_id: int, body: PDFReviewIn, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Approve selected draft candidates into the shared bank; nothing imports automatically."""
    job = db.get(PDFImportJob, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="PDF import not found")
    if job.status != "needs_review" or not isinstance(job.result_summary, dict):
        raise HTTPException(status_code=409, detail="This PDF import is not awaiting review")
    candidates = job.result_summary.get("questions")
    if not isinstance(candidates, list):
        raise HTTPException(status_code=409, detail="This import has no reviewable question candidates")
    # Pre-validate every decision before inserting any question, so the request is atomic.
    for decision in body.decisions:
        if decision.candidate_index >= len(candidates):
            raise HTTPException(status_code=422, detail=f"Candidate index {decision.candidate_index} does not exist")
        if candidates[decision.candidate_index].get("review_status") in {"accepted", "rejected"}:
            raise HTTPException(status_code=409, detail=f"Candidate {decision.candidate_index} has already been reviewed")
        if decision.accepted:
            topic = db.get(Topic, decision.topic_id)
            if topic is None:
                raise HTTPException(status_code=422, detail=f"Topic {decision.topic_id} does not exist")
            if db.get(Unit, topic.unit_id) is None:
                raise HTTPException(status_code=422, detail=f"Topic {decision.topic_id} has no valid unit")
    created = []
    # Validate all accepted candidates with the same domain rules as manual/CSV
    # question creation before adding any rows. This keeps the batch atomic and
    # prevents PDF review from bypassing duplicate/category/image invariants.
    prepared: dict[int, dict] = {}
    for decision in body.decisions:
        if not decision.accepted:
            continue
        try:
            prepared[decision.candidate_index] = question_service._validated(
                db,
                {
                    "topic_id": decision.topic_id,
                    "exam_year": decision.exam_year,
                    "exam_type": decision.exam_type,
                    "question_no": decision.question_no.strip(),
                    "question_text": decision.question_text.strip(),
                    "marks": decision.marks,
                    "category": decision.category,
                    "college": decision.college.strip() if decision.college else None,
                    "image": None,
                    "question_type": "descriptive",
                    "options": None,
                    "answer_text": None,
                    "solution_text": None,
                    "matrix_data": None,
                    "content_blocks": None,
                },
                upload_dir=None,
            )
        except question_service.QuestionError as exc:
            raise HTTPException(status_code=exc.status_code, detail=f"Candidate {decision.candidate_index}: {exc.detail}") from exc

    try:
        for decision in body.decisions:
            candidate = candidates[decision.candidate_index]
            if decision.accepted:
                values = prepared[decision.candidate_index]
                values["created_by_user_id"] = user.id
                question = Question(**values)
                db.add(question)
                db.flush()
                created.append(question.id)
                candidate["review_status"] = "accepted"
                candidate["imported_question_id"] = question.id
            else:
                candidate["review_status"] = "rejected"
            candidate["reviewed_by_user_id"] = user.id
            candidate["reviewed_at"] = datetime.now(timezone.utc).isoformat()
        job.result_summary = {**job.result_summary, "questions": candidates, "reviewed_by_user_id": user.id}
        remaining = sum(1 for item in candidates if not item.get("review_status"))
        job.status = "needs_review" if remaining else ("imported" if any(item.get("review_status") == "accepted" for item in candidates) else "reviewed")
        db.add(AuditEvent(actor_user_id=user.id, college_id=job.college_id, action="pdf_import.reviewed", resource_type="pdf_import_job", resource_id=str(job.id), event_data={"accepted_count": len(created), "decision_count": len(body.decisions), "question_ids": created, "remaining_unreviewed": remaining}))
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"job_id": job.id, "status": job.status, "accepted_question_ids": created, "decisions_recorded": len(body.decisions), "remaining_unreviewed": sum(1 for item in candidates if not item.get("review_status"))}
