from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import Progress, Topic, User
from app.schemas.progress import ProgressOut, ProgressUpdate

router = APIRouter(prefix="/progress", tags=["Progress"])


@router.get("", response_model=list[ProgressOut])
def list_progress(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.scalars(select(Progress).where(Progress.user_id == user.id)).all()


@router.put("/{topic_id}", response_model=ProgressOut)
def set_progress(
    topic_id: int,
    body: ProgressUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    topic = db.get(Topic, topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail="Topic not found")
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
