from datetime import datetime, timedelta, timezone
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import Flashcard, FlashcardReview, Topic, Unit, Subject, User
from app.services.catalogue_access import accessible_topic_ids

router = APIRouter(prefix="/flashcards", tags=["Flashcards"])

class CardCreate(BaseModel):
    topic_id: int
    front: str = Field(min_length=1, max_length=2000)
    back: str = Field(min_length=1, max_length=8000)

class CardUpdate(BaseModel):
    front: str = Field(min_length=1, max_length=2000)
    back: str = Field(min_length=1, max_length=8000)

class ReviewBody(BaseModel):
    rating: str = Field(pattern="^(again|got_it)$")
    request_id: UUID

def _serialize(card, topic, unit, subject):
    return {"id": card.id, "topic_id": topic.id, "topic_name": topic.name,
            "unit_title": unit.title, "subject_id": subject.id, "subject_name": subject.name,
            "front": card.front, "back": card.back, "due_at": card.due_at,
            "interval_days": card.interval_days}


def _review_result(card_id: int, review: FlashcardReview):
    interval_days = int((review.next_due_at - review.reviewed_at).total_seconds() // 86400)
    return {
        "id": card_id,
        "rating": review.rating,
        "due_at": review.next_due_at,
        "interval_days": interval_days,
    }

@router.get("")
def list_cards(topic_id: int | None = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    accessible, selected = accessible_topic_ids(db, user)
    allowed = accessible | selected
    stmt = select(Flashcard, Topic, Unit, Subject).join(Topic, Topic.id == Flashcard.topic_id).join(Unit, Unit.id == Topic.unit_id).join(Subject, Subject.id == Unit.subject_id).where(Flashcard.user_id == user.id, Topic.id.in_(allowed))
    if topic_id is not None: stmt = stmt.where(Topic.id == topic_id)
    rows = db.execute(stmt.order_by(Flashcard.due_at, Flashcard.id)).all()
    now = datetime.now(timezone.utc)
    cards = [_serialize(*r) for r in rows]
    return {"items": cards, "due_count": sum(1 for c in cards if c["due_at"].replace(tzinfo=timezone.utc) <= now)}

@router.post("", status_code=201)
def create_card(body: CardCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    allowed = accessible_topic_ids(db, user)
    if body.topic_id not in allowed[0] | allowed[1]: raise HTTPException(404, "Topic not found")
    topic = db.get(Topic, body.topic_id); unit = db.get(Unit, topic.unit_id); subject = db.get(Subject, unit.subject_id)
    card = Flashcard(user_id=user.id, topic_id=topic.id, front=body.front.strip(), back=body.back.strip())
    if not card.front or not card.back: raise HTTPException(422, "Front and back are required")
    db.add(card); db.commit(); db.refresh(card)
    return _serialize(card, topic, unit, subject)

@router.patch("/{card_id}")
def update_card(card_id: int, body: CardUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    card = db.scalar(select(Flashcard).where(Flashcard.id == card_id, Flashcard.user_id == user.id))
    if not card: raise HTTPException(404, "Flashcard not found")
    accessible, selected = accessible_topic_ids(db, user)
    if card.topic_id not in accessible | selected: raise HTTPException(404, "Flashcard not found")
    card.front = body.front.strip(); card.back = body.back.strip()
    if not card.front or not card.back: raise HTTPException(422, "Front and back are required")
    db.commit(); topic = db.get(Topic, card.topic_id); unit = db.get(Unit, topic.unit_id); subject = db.get(Subject, unit.subject_id)
    return _serialize(card, topic, unit, subject)

@router.delete("/{card_id}", status_code=204)
def delete_card(card_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    card = db.scalar(select(Flashcard).where(Flashcard.id == card_id, Flashcard.user_id == user.id))
    if not card: raise HTTPException(404, "Flashcard not found")
    db.delete(card); db.commit()

@router.post("/{card_id}/review")
def review_card(card_id: int, body: ReviewBody, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    card = db.scalar(select(Flashcard).where(Flashcard.id == card_id, Flashcard.user_id == user.id))
    if not card: raise HTTPException(404, "Flashcard not found")
    accessible, selected = accessible_topic_ids(db, user)
    if card.topic_id not in accessible | selected: raise HTTPException(404, "Flashcard not found")
    request_id = str(body.request_id)
    previous_review = db.scalar(select(FlashcardReview).where(FlashcardReview.request_id == request_id))
    if previous_review is not None:
        if (previous_review.user_id, previous_review.flashcard_id, previous_review.rating) != (user.id, card.id, body.rating):
            raise HTTPException(409, "This review request was already used for a different review")
        return _review_result(card.id, previous_review)
    now = datetime.now(timezone.utc)
    due_at = card.due_at
    if due_at.tzinfo is None:
        due_at = due_at.replace(tzinfo=timezone.utc)
    if due_at > now:
        raise HTTPException(409, "Flashcard is not due for review yet")
    card.interval_days = 1 if body.rating == "again" else min(365, max(2, card.interval_days * 2 if card.interval_days else 2))
    card.due_at = now + timedelta(days=card.interval_days)
    review = FlashcardReview(
        user_id=user.id,
        flashcard_id=card.id,
        rating=body.rating,
        request_id=request_id,
        reviewed_at=now,
        next_due_at=card.due_at,
    )
    db.add(review)
    try:
        db.commit()
    except IntegrityError as exc:
        # A concurrent retry may have inserted the same request after our
        # initial lookup. Roll back its schedule update and return that result.
        db.rollback()
        previous_review = db.scalar(select(FlashcardReview).where(FlashcardReview.request_id == request_id))
        if previous_review is None:
            raise HTTPException(409, "The review could not be saved; refresh and try again") from exc
        if (previous_review.user_id, previous_review.flashcard_id, previous_review.rating) != (user.id, card_id, body.rating):
            raise HTTPException(409, "This review request was already used for a different review") from exc
        card = db.scalar(select(Flashcard).where(Flashcard.id == card_id, Flashcard.user_id == user.id))
        if card is None:
            raise HTTPException(404, "Flashcard not found") from exc
        return _review_result(card.id, previous_review)
    return {"id": card.id, "rating": body.rating, "due_at": card.due_at, "interval_days": card.interval_days}
