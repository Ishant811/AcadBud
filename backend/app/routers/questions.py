"""Admin endpoints for adding and fixing questions from the app's admin screen."""
import json
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.constants import QUESTION_CATEGORIES, pattern_of
from app.core.database import get_db
from app.core.deps import get_current_user, require_admin, require_question_editor
from app.models import AuditEvent, Question, QuestionBankContributor, Topic, Unit, User
from app.schemas.question import QuestionCreate, QuestionOut, QuestionUpdate, QuestionVerificationUpdate, QuestionAnswerRevealOut, QuestionFrequencyVerificationUpdate
from pydantic import BaseModel, EmailStr
from app.services import question_csv, questions as service
from app.services.authorization import is_platform_admin
from app.services.catalogue_access import accessible_topic_ids, question_is_accessible, selected_college_name
from app.services.csv_imports import CsvImportError
from app.services.upload_limits import enforce_upload_limit

router = APIRouter(prefix="/questions", tags=["Questions (admin)"])


class ContributorGrantIn(BaseModel):
    email: EmailStr


@router.get("/contributors")
def list_contributors(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(QuestionBankContributor, User.email)
        .join(User, User.id == QuestionBankContributor.user_id)
        .order_by(User.email)
    ).all()
    return [
        {"user_id": grant.user_id, "email": email, "is_active": grant.is_active}
        for grant, email in rows
    ]


@router.post("/contributors", status_code=201)
def grant_contributor(
    body: ContributorGrantIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    email = str(body.email).lower()
    target = db.scalars(select(User).where(User.email == email)).first()
    if target is None:
        raise HTTPException(status_code=404, detail="No registered user has that email yet")
    if target.id == admin.id:
        raise HTTPException(status_code=409, detail="You already have platform-admin access")
    grant = db.scalars(
        select(QuestionBankContributor).where(QuestionBankContributor.user_id == target.id)
    ).first()
    if grant is None:
        grant = QuestionBankContributor(user_id=target.id, granted_by_user_id=admin.id, is_active=True)
        db.add(grant)
    else:
        grant.is_active = True
        grant.granted_by_user_id = admin.id
    db.add(AuditEvent(
        actor_user_id=admin.id,
        action="question_bank.contributor_granted",
        resource_type="user",
        resource_id=str(target.id),
        event_data={"email": target.email},
    ))
    db.commit()
    return {"user_id": target.id, "email": target.email, "is_active": True}


@router.delete("/contributors/{user_id}", status_code=204)
def revoke_contributor(
    user_id: int,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    grant = db.scalars(
        select(QuestionBankContributor).where(QuestionBankContributor.user_id == user_id)
    ).first()
    if grant is None:
        raise HTTPException(status_code=404, detail="Question-bank contributor not found")
    grant.is_active = False
    db.add(AuditEvent(
        actor_user_id=_admin.id,
        action="question_bank.contributor_revoked",
        resource_type="user",
        resource_id=str(user_id),
    ))
    db.commit()
    return Response(status_code=204)


@router.get("/import-csv/targets")
def list_question_csv_targets(
    _editor: User = Depends(require_question_editor), db: Session = Depends(get_db),
):
    return question_csv.published_targets(db)


def _prepare_question_csv(file, editor, db, syllabus_version_id, semester, *, canonical_only=False, lock=False):
    try:
        rows, file_digest = question_csv.parse_upload(file)
        selection = None
        if syllabus_version_id is not None and semester is not None:
            selection = question_csv.scoped_topics(db, syllabus_version_id, semester, lock=lock)
    except CsvImportError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    if any(question_csv.publishes(row) for row in rows) and not is_platform_admin(db, editor.id):
        raise HTTPException(status_code=403, detail="Only platform admins can publish questions to the public catalogue")
    review, ready = question_csv.prepare_rows(db, rows, selection, canonical_only=canonical_only)
    fingerprint = question_csv.review_fingerprint(file_digest, selection, review)
    return review, ready, fingerprint


def preview_questions_csv(
    syllabus_version_id: int | None,
    semester: int | None,
    file: UploadFile,
    editor: User,
    db: Session,
    request: Request = None,
):
    """Review the exact mappings and import results without writing any questions."""
    enforce_upload_limit(db, request, editor.id, kind="question_csv_preview")
    review, ready, fingerprint = _prepare_question_csv(
        file, editor, db, syllabus_version_id, semester, canonical_only=syllabus_version_id is None,
    )
    return {
        "rows": review, "ready": len(ready), "fingerprint": fingerprint,
        "duplicates": sum(item["status"] == "duplicate" for item in review),
        "errors": sum(item["status"] == "error" for item in review),
    }


@router.post("/import-csv")
def import_questions_csv(
    file: UploadFile = File(...),
    _editor: User = Depends(require_question_editor),
    db: Session = Depends(get_db),
    request: Request = None,
    syllabus_version_id: Annotated[int | None, Query(gt=0)] = None,
    semester: Annotated[int | None, Query(ge=1, le=12)] = None,
    preview_fingerprint: Annotated[str | None, Query(pattern=r"^[0-9a-f]{64}$")] = None,
    preview: bool = False,
):
    """Preview or import CSV. Both operations share the upload limit at the proxy."""
    if (syllabus_version_id is None) != (semester is None):
        raise HTTPException(status_code=422, detail="Select both a syllabus edition and semester")
    if preview:
        return preview_questions_csv(syllabus_version_id, semester, file, _editor, db, request)
    reviewed = preview_fingerprint is not None
    if syllabus_version_id is not None and not reviewed:
        raise HTTPException(status_code=422, detail="Preview the CSV before importing into a selected syllabus edition")
    enforce_upload_limit(db, request, _editor.id, kind="question_csv")
    review, ready, fingerprint = _prepare_question_csv(
        file, _editor, db, syllabus_version_id, semester,
        canonical_only=reviewed and syllabus_version_id is None, lock=reviewed,
    )
    if reviewed and preview_fingerprint != fingerprint:
        raise HTTPException(status_code=409, detail="The CSV or its preview results have changed. Preview the file again before importing.")
    if reviewed and ready:
        topic_ids = {values["topic_id"] for _, values in ready}
        # Reviewed imports can share a topic even when their syllabus editions differ.
        db.scalars(select(Topic.id).where(Topic.id.in_(topic_ids)).order_by(Topic.id).with_for_update()).all()

    created = 0
    duplicates = sum(item["status"] == "duplicate" for item in review)
    errors = [{"row": item["row"], "error": item["error"]} for item in review if item["status"] == "error"]
    for row_number, values in ready:
        try:
            service.create_question(db, values, created_by_user_id=_editor.id, commit=not reviewed)
            created += 1
        except service.QuestionError as exc:
            db.rollback()
            if reviewed:
                raise HTTPException(status_code=409, detail="An import row changed during confirmation. Preview the file again.") from exc
            if exc.status_code == 409:
                duplicates += 1
            else:
                errors.append({"row": row_number, "error": exc.detail})
    db.add(AuditEvent(actor_user_id=_editor.id, college_id=_editor.college_id,
        action="question.csv_imported", resource_type="question_import",
        event_data={"rows_processed": len(review), "questions_created": created,
                    "duplicates_skipped": duplicates, "rows_rejected": len(errors)}))
    db.commit()
    return {"processed": len(review), "created": created, "duplicates": duplicates, "errors": sorted(errors, key=lambda item: item["row"])}


def _get_or_404(db: Session, question_id: int) -> Question:
    question = db.get(Question, question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Question not found")
    return question


@router.get("", response_model=list[QuestionOut])
def list_questions(
    subject_id: int | None = None,
    topic_id: int | None = None,
    category: str | None = Query(None, pattern=pattern_of(QUESTION_CATEGORIES)),
    exam_year: int | None = None,
    search: str | None = Query(None, max_length=100),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    _editor: User = Depends(require_question_editor),
    db: Session = Depends(get_db),
):
    """Find questions to check or fix. Newest year first."""
    return service.list_questions(
        db, subject_id, topic_id, category, exam_year, search, limit, offset
    )


@router.post("", response_model=QuestionOut, status_code=201)
def create_question(
    body: QuestionCreate,
    _editor: User = Depends(require_question_editor),
    db: Session = Depends(get_db),
):
    if body.is_public and not is_platform_admin(db, _editor.id):
        raise HTTPException(status_code=403, detail="Only platform admins can publish questions to the public catalogue")
    try:
        return service.create_question(db, body.model_dump(), created_by_user_id=_editor.id)
    except service.QuestionError as error:
        raise HTTPException(status_code=error.status_code, detail=error.detail)


@router.patch("/{question_id}/verification", response_model=QuestionOut)
def update_question_verification(
    question_id: int,
    body: QuestionVerificationUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Mark answer/solution content verified; only platform admins can attest to it."""
    question = _get_or_404(db, question_id)
    options = question.options
    if isinstance(options, str):
        try:
            options = json.loads(options)
        except json.JSONDecodeError:
            options = None
    has_correct_option = isinstance(options, list) and any(
        isinstance(option, dict) and option.get("is_correct") is True for option in options
    )
    if body.answer_verified and not ((question.answer_text or "").strip() or has_correct_option):
        raise HTTPException(status_code=422, detail="Cannot verify an answer when no answer text or correct option is available")
    if body.solution_verified and not (question.solution_text or "").strip():
        raise HTTPException(status_code=422, detail="Cannot verify a solution when no solution text is available")
    question.answer_verified = body.answer_verified
    question.solution_verified = body.solution_verified
    db.add(AuditEvent(
        actor_user_id=admin.id, action="question.answer_verification_changed",
        resource_type="question", resource_id=str(question.id),
        event_data={"answer_verified": body.answer_verified, "solution_verified": body.solution_verified},
    ))
    db.commit()
    db.refresh(question)
    return question


@router.patch("/{question_id}/frequency-verification", response_model=QuestionOut)
def update_question_frequency_verification(
    question_id: int,
    body: QuestionFrequencyVerificationUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Attest a positive PYQ paper/topic mapping for frequency aggregation."""
    question = _get_or_404(db, question_id)
    if body.frequency_verified:
        if question.category != "pyq":
            raise HTTPException(status_code=422, detail="Only official PYQs can be included in frequency data")
        if not (question.paper_code or "").strip():
            raise HTTPException(status_code=422, detail="A verified paper/set code is required for frequency data")
        if question.exam_year is None or not (question.exam_type or "").strip() or question.topic_id is None:
            raise HTTPException(status_code=422, detail="Paper identity and topic mapping must be complete")
    question.frequency_verified = body.frequency_verified
    db.add(AuditEvent(
        actor_user_id=admin.id, action="question.frequency_verification_changed",
        resource_type="question", resource_id=str(question.id),
        event_data={"frequency_verified": body.frequency_verified, "exam_year": question.exam_year,
                    "exam_type": question.exam_type, "paper_code": question.paper_code, "topic_id": question.topic_id},
    ))
    db.commit()
    db.refresh(question)
    return question


@router.get("/{question_id}/answer", response_model=QuestionAnswerRevealOut)
def reveal_verified_question_answer(
    question_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return only explicitly verified answer/solution content for an accessible question."""
    question = db.get(Question, question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Question not found")
    public_ids, selected_ids = accessible_topic_ids(db, user)
    if not question_is_accessible(question, public_ids, selected_ids, selected_college_name(db, user)):
        raise HTTPException(status_code=404, detail="Question not found")
    correct_keys: list[str] = []
    options = question.options
    if isinstance(options, str):
        try:
            options = json.loads(options)
        except json.JSONDecodeError:
            options = None
    if question.answer_verified and isinstance(options, list):
        correct_keys = [
            str(option.get("key")) for option in options
            if isinstance(option, dict) and option.get("is_correct") is True and option.get("key") is not None
        ]
    return {
        "question_id": question.id,
        "answer_text": question.answer_text if question.answer_verified else None,
        "solution_text": question.solution_text if question.solution_verified else None,
        "correct_option_keys": correct_keys,
        "answer_verified": bool(question.answer_verified),
        "solution_verified": bool(question.solution_verified),
    }


@router.get("/{question_id}", response_model=QuestionOut)
def get_question(
    question_id: int,
    _editor: User = Depends(require_question_editor),
    db: Session = Depends(get_db),
):
    return _get_or_404(db, question_id)


@router.patch("/{question_id}", response_model=QuestionOut)
def update_question(
    question_id: int,
    body: QuestionUpdate,
    _editor: User = Depends(require_question_editor),
    db: Session = Depends(get_db),
):
    question = _get_or_404(db, question_id)
    changes = body.model_dump(exclude_unset=True)
    if "is_public" in changes and changes["is_public"] is not None and not is_platform_admin(db, _editor.id):
        raise HTTPException(status_code=403, detail="Only platform admins can change public catalogue visibility")
    if not is_platform_admin(db, _editor.id) and question.created_by_user_id != _editor.id:
        raise HTTPException(status_code=403, detail="Contributors can edit only questions they created")
    try:
        return service.update_question(db, question, changes, updated_by_user_id=_editor.id)
    except service.QuestionError as error:
        raise HTTPException(status_code=error.status_code, detail=error.detail)


@router.delete("/{question_id}", status_code=204)
def delete_question(
    question_id: int,
    _editor: User = Depends(require_question_editor),
    db: Session = Depends(get_db),
):
    question = _get_or_404(db, question_id)
    if not is_platform_admin(db, _editor.id) and question.created_by_user_id != _editor.id:
        raise HTTPException(status_code=403, detail="Contributors can delete only questions they created")
    try:
        service.delete_question(db, question, deleted_by_user_id=_editor.id)
    except service.QuestionError as exc:
        raise HTTPException(exc.status_code, exc.detail) from exc
    return Response(status_code=204)
