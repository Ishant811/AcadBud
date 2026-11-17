from fastapi import APIRouter, Depends, HTTPException, Request
from app.services.request_limits import enforce_backup_limit
from sqlalchemy import select
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import AuditEvent, Bookmark, College, CollegePreferences, Progress, StudyPlanItem, User, UserPreferences
from app.schemas.auth import UserOut
from app.schemas.preferences import CollegePreferencesIn, ProfileUpdate, UserPreferencesIn
from app.services.authorization import can_administer_college, is_platform_admin
from app.services.preferences import college_preferences, user_preferences

router = APIRouter(tags=["Preferences"])


@router.get("/me/preferences")
def get_preferences(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return user_preferences(db, user.id)


@router.patch("/me/preferences")
def save_preferences(body: UserPreferencesIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    merged = UserPreferencesIn.model_validate({**user_preferences(db, user.id), **body.model_dump(exclude_unset=True)}).model_dump(mode="json")
    row = db.get(UserPreferences, user.id)
    if row is None:
        row = UserPreferences(user_id=user.id, values=merged)
        db.add(row)
    else:
        row.values = merged
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Preferences changed in another session. Reload and try again.") from exc
    return merged


@router.patch("/me/profile", response_model=UserOut)
def update_profile(body: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.full_name != body.full_name:
        user.full_name = body.full_name
        db.add(AuditEvent(actor_user_id=user.id, college_id=user.college_id, action="user.profile_updated", resource_type="user", resource_id=str(user.id), event_data={"fields": ["full_name"]}))
        db.commit()
        db.refresh(user)
    return {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role,
            "college_id": user.college_id, "is_platform_admin": is_platform_admin(db, user.id)}


@router.get("/catalog/colleges/{college_id}/support")
def public_college_support(college_id: int, db: Session = Depends(get_db)):
    if db.get(College, college_id) is None:
        raise HTTPException(status_code=404, detail="College not found")
    return college_preferences(db, college_id)


@router.get("/admin/college-admin/colleges/{college_id}/settings")
def get_college_settings(college_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if db.get(College, college_id) is None or not can_administer_college(db, user.id, college_id):
        raise HTTPException(status_code=404, detail="College scope not found")
    return college_preferences(db, college_id)


@router.patch("/admin/college-admin/colleges/{college_id}/settings")
def save_college_settings(college_id: int, body: CollegePreferencesIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    before = get_college_settings(college_id, user, db)
    db.execute(select(College.id).where(College.id == college_id).with_for_update())
    db.expire_all()
    before = college_preferences(db, college_id)
    values = CollegePreferencesIn.model_validate({**before, **body.model_dump(exclude_unset=True)}).model_dump(mode="json")
    changed = [key for key in values if before[key] != values[key]]
    if not changed:
        return values
    row = db.get(CollegePreferences, college_id)
    if row is None:
        db.add(CollegePreferences(college_id=college_id, values=values))
    else:
        row.values = values
    db.add(AuditEvent(actor_user_id=user.id, college_id=college_id, action="college.settings_updated", resource_type="college", resource_id=str(college_id), event_data={"before": {key: before[key] for key in changed}, "after": {key: values[key] for key in changed}, "fields": changed}))
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Institution settings changed in another session. Reload and try again.") from exc
    return values


@router.get("/me/study-backup")
def study_backup(user: User = Depends(get_current_user), db: Session = Depends(get_db), request: Request = None):
    """A bounded personal study backup, explicitly not a complete account export."""
    enforce_backup_limit(db, request, user.id)
    result = {"account": {"email": user.email, "full_name": user.full_name}, "preferences": user_preferences(db, user.id), "collections": {}, "truncated": []}
    for name, model, fields in (
        ("progress", Progress, ("topic_id", "done")),
        ("bookmarks", Bookmark, ("question_id", "created_at")),
        ("study_plan", StudyPlanItem, ("topic_id", "title", "scheduled_for", "status", "priority", "notes", "completed_at")),
    ):
        rows = db.scalars(select(model).where(model.user_id == user.id).order_by(model.id).limit(10001)).all()
        if len(rows) > 10000:
            result["truncated"].append(name)
        result["collections"][name] = [{key: getattr(row, key) for key in fields} for row in rows[:10000]]
    result["excludes"] = ["quiz and practice responses", "flashcards", "uploaded files", "class content", "authentication credentials"]
    return result
