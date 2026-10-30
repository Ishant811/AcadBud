from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import Progress, User
from app.services.catalogue_access import selected_student_topic_ids, require_selected_student_topic
from app.schemas.progress import ProgressOut, ProgressUpdate

router = APIRouter(prefix="/progress", tags=["Progress"])


@router.get("", response_model=list[ProgressOut])
def list_progress(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    topic_ids = selected_student_topic_ids(db, user)
    if not topic_ids:
        return []
    return db.scalars(select(Progress).where(Progress.user_id == user.id, Progress.topic_id.in_(topic_ids))).all()


@router.put("/{topic_id}", response_model=ProgressOut)
def set_progress(
    topic_id: int,
    body: ProgressUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    require_selected_student_topic(db, user, topic_id)
    row = db.scalars(
        select(Progress).where(
            Progress.user_id == user.id,
            Progress.topic_id == topic_id,
        )
    ).first()
    if row is None:
        row = Progress(user_id=user.id, topic_id=topic_id, done=body.done)
        db.add(row)
    else:
        row.done = body.done
    db.commit()
    db.refresh(row)
    return row
