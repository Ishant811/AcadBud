from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.constants import QUESTION_CATEGORIES, pattern_of
from app.core.database import get_db
from app.core.deps import get_optional_current_user
from app.core.deps import require_admin
from app.models import AuditEvent, Question, Topic, SyllabusVersion, SyllabusVersionSubject, SyllabusVersionUnit, SyllabusVersionTopic, User
from app.schemas.topic import TopicOut, TopicUpdate
from app.schemas.question import QuestionPublicOut
from app.services.catalogue_access import accessible_topic_ids, selected_college_name

router = APIRouter(prefix="/topics", tags=["Topics"])


@router.get("/{topic_id}/questions", response_model=list[QuestionPublicOut])
def list_topic_questions(
    topic_id: int,
    category: str = Query("pyq", pattern=pattern_of(QUESTION_CATEGORIES)),
    college: str | None = None,
    user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """Questions of a topic, newest first.

    category=pyq       official university papers (default)
    category=practice  college papers; add ?college=... to see one college only
    """
    if not isinstance(user, User):
        user = None
    public_ids, selected_ids = accessible_topic_ids(db, user)
    if topic_id not in public_ids | selected_ids:
        raise HTTPException(status_code=404, detail="Topic not found")
    query = select(Question).where(Question.topic_id == topic_id, Question.category == category)
    if topic_id not in selected_ids:
        query = query.where(Question.is_public.is_(True))
    elif category == "practice":
        from sqlalchemy import or_
        college_name = selected_college_name(db, user)
        if college_name:
            query = query.where(or_(Question.is_public.is_(True), Question.college == college_name))
        else:
            query = query.where(Question.is_public.is_(True))
    if category == "practice" and college:
        query = query.where(Question.college == college)
    query = query.order_by(
        Question.exam_year.desc(), Question.exam_type, Question.question_no
    )
    return db.scalars(query).all()


def _topic_is_published(db: Session, topic_id: int) -> bool:
    return db.scalars(
        select(SyllabusVersionTopic.id)
        .join(SyllabusVersionUnit, SyllabusVersionUnit.id == SyllabusVersionTopic.version_unit_id)
        .join(SyllabusVersionSubject, SyllabusVersionSubject.id == SyllabusVersionUnit.version_subject_id)
        .join(SyllabusVersion, SyllabusVersion.id == SyllabusVersionSubject.syllabus_version_id)
        .where(SyllabusVersionTopic.topic_id == topic_id, SyllabusVersion.status == "published")
        .limit(1)
    ).first() is not None


@router.patch("/{topic_id}", response_model=TopicOut)
def update_topic(topic_id: int, body: TopicUpdate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    topic = db.get(Topic, topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        return topic
    if _topic_is_published(db, topic_id):
        raise HTTPException(status_code=409, detail="This topic belongs to a published syllabus. Create a new syllabus version before changing it.")
    if "code" in changes:
        changes["code"] = changes["code"].upper()
        if db.scalars(select(Topic.id).where(Topic.code == changes["code"], Topic.id != topic_id)).first():
            raise HTTPException(status_code=409, detail="Topic code already exists")
    for key, value in changes.items():
        setattr(topic, key, value.strip() if isinstance(value, str) else value)
    db.add(AuditEvent(actor_user_id=admin.id, action="curriculum.topic_updated", resource_type="topic", resource_id=str(topic.id), event_data={"fields": sorted(changes)}))
    db.commit(); db.refresh(topic)
    return topic


@router.delete("/{topic_id}", status_code=204)
def delete_topic(topic_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    topic = db.get(Topic, topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    if db.scalars(select(Question.id).where(Question.topic_id == topic_id).limit(1)).first():
        raise HTTPException(status_code=409, detail="Topic has linked questions. Archive or move the questions before deleting it.")
    if db.scalars(select(SyllabusVersionTopic.id).where(SyllabusVersionTopic.topic_id == topic_id).limit(1)).first():
        raise HTTPException(status_code=409, detail="Topic is referenced by a syllabus version and cannot be deleted")
    db.add(AuditEvent(actor_user_id=admin.id, action="curriculum.topic_deleted", resource_type="topic", resource_id=str(topic_id), event_data={"code": topic.code, "unit_id": topic.unit_id}))
    db.delete(topic); db.commit()
    return Response(status_code=204)
