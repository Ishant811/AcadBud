from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import User
from app.schemas.announcement import AnnouncementCreate, AnnouncementOut, AnnouncementUpdate
from app.services.announcements import (
    AnnouncementError,
    create_announcement,
    list_announcements,
    update_announcement,
    withdraw_announcement,
)

router = APIRouter(prefix="/announcements", tags=["Announcements"])


def _translate_error(error: AnnouncementError):
    raise HTTPException(status_code=error.status_code, detail=error.detail)


@router.get("", response_model=list[AnnouncementOut])
def get_announcements(
    college_id: int | None = Query(None, ge=1),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return list_announcements(db, user, college_id)
    except AnnouncementError as error:
        _translate_error(error)


@router.post("", response_model=AnnouncementOut, status_code=201)
def publish_announcement(
    body: AnnouncementCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return create_announcement(db, user, body.model_dump())
    except AnnouncementError as error:
        _translate_error(error)


@router.patch("/{announcement_id}", response_model=AnnouncementOut)
def edit_announcement(
    announcement_id: int,
    body: AnnouncementUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return update_announcement(db, user, announcement_id, body.model_dump(exclude_unset=True))
    except AnnouncementError as error:
        _translate_error(error)


@router.delete("/{announcement_id}", status_code=204)
def delete_announcement(
    announcement_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        withdraw_announcement(db, user, announcement_id)
    except AnnouncementError as error:
        _translate_error(error)
    return Response(status_code=204)
