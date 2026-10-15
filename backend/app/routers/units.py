from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin
from app.models import AuditEvent, SyllabusVersion, SyllabusVersionSubject, SyllabusVersionUnit, Topic, Unit, User
from app.schemas.unit import UnitOut, UnitUpdate
from app.schemas.topic import TopicCreate, TopicOut

router = APIRouter(prefix="/units", tags=["Units"])


def _unit(db: Session, unit_id: int) -> Unit:
    unit = db.get(Unit, unit_id)
    if unit is None:
        raise HTTPException(status_code=404, detail="Unit not found")
    return unit


def _published_reference_exists(db: Session, unit_id: int) -> bool:
    return db.scalars(
        select(SyllabusVersionUnit.id)
        .join(SyllabusVersionSubject, SyllabusVersionSubject.id == SyllabusVersionUnit.version_subject_id)
        .join(SyllabusVersion, SyllabusVersion.id == SyllabusVersionSubject.syllabus_version_id)
        .where(SyllabusVersionUnit.unit_id == unit_id, SyllabusVersion.status == "published")
        .limit(1)
    ).first() is not None


@router.patch("/{unit_id}", response_model=UnitOut)
def update_unit(unit_id: int, body: UnitUpdate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    unit = _unit(db, unit_id)
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        return unit
    if _published_reference_exists(db, unit_id):
        raise HTTPException(status_code=409, detail="This unit belongs to a published syllabus. Create a new draft version before changing it.")
    if "number" in changes and db.scalars(select(Unit.id).where(Unit.subject_id == unit.subject_id, Unit.number == changes["number"], Unit.id != unit_id)).first():
        raise HTTPException(status_code=409, detail="A unit with this number already exists for the subject")
    for key, value in changes.items():
        setattr(unit, key, value.strip() if isinstance(value, str) else value)
    db.add(AuditEvent(actor_user_id=admin.id, action="curriculum.unit_updated", resource_type="unit", resource_id=str(unit.id), event_data={"fields": sorted(changes)}))
    db.commit(); db.refresh(unit)
    return unit


@router.delete("/{unit_id}", status_code=204)
def delete_unit(unit_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    unit = _unit(db, unit_id)
    if db.scalars(select(Topic.id).where(Topic.unit_id == unit_id).limit(1)).first():
        raise HTTPException(status_code=409, detail="Unit still contains topics. Remove or move its topics before deleting the unit.")
    if db.scalars(select(SyllabusVersionUnit.id).where(SyllabusVersionUnit.unit_id == unit_id).limit(1)).first():
        raise HTTPException(status_code=409, detail="Unit is referenced by a syllabus version and cannot be deleted")
    db.add(AuditEvent(actor_user_id=admin.id, action="curriculum.unit_deleted", resource_type="unit", resource_id=str(unit_id), event_data={"number": unit.number, "subject_id": unit.subject_id}))
    db.delete(unit); db.commit()
    return Response(status_code=204)


@router.post("/{unit_id}/topics", response_model=TopicOut, status_code=201)
def create_topic(unit_id: int, body: TopicCreate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    unit = _unit(db, unit_id)
    existing = db.scalars(select(Topic.id).where(Topic.code == body.code.upper())).first()
    if existing:
        raise HTTPException(status_code=409, detail="Topic code already exists")
    topic = Topic(unit_id=unit.id, code=body.code.upper(), name=body.name.strip())
    db.add(topic); db.flush()
    db.add(AuditEvent(actor_user_id=admin.id, action="curriculum.topic_created", resource_type="topic", resource_id=str(topic.id), event_data={"unit_id": unit.id}))
    db.commit(); db.refresh(topic)
    return topic
