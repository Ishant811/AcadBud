from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_admin
from app.models import (
    AuditEvent, ClassMembership, College, CollegeSyllabusSelection, CollegeSubjectOverride,
    CollegeTopicOverride, CollegeUnitOverride, Cohort, FacultyAssignment, SyllabusVersion,
    SyllabusVersionSubject, SyllabusVersionTopic, SyllabusVersionUnit, Subject, Topic,
    Unit, User, StudentStudyProfile,
)
from app.schemas.syllabus_version import (
    SyllabusSelectionCreate, SyllabusVersionCreate, SyllabusVersionOut,
    SubjectOverrideUpdate, TopicOverrideUpdate, UnitOverrideUpdate, SyllabusVisibilityUpdate,
    VersionSubjectCreate, VersionTopicCreate, VersionUnitCreate,
)
from app.services.authorization import can_administer_college, is_platform_admin

router = APIRouter(tags=["Versioned syllabus"])


def _admin(db: Session, user: User):
    if not is_platform_admin(db, user.id):
        raise HTTPException(status_code=403, detail="Platform admin access required")


def _require_college_syllabus_admin(db: Session, user: User, college_id: int) -> None:
    if not can_administer_college(db, user.id, college_id):
        raise HTTPException(status_code=403, detail="College admin access required for this college")


def _version_is_draft(db: Session, version_id: int) -> SyllabusVersion:
    version = db.get(SyllabusVersion, version_id)
    if version is None:
        raise HTTPException(status_code=404, detail="Syllabus version not found")
    if version.status != "draft":
        raise HTTPException(status_code=409, detail="Published syllabus versions are immutable")
    return version


def _commit(db: Session, obj, actor: User, action: str, college_id: int | None = None):
    try:
        db.flush()
        db.add(AuditEvent(actor_user_id=actor.id, college_id=college_id, action=action,
            resource_type=obj.__tablename__, resource_id=str(obj.id), event_data=None))
        db.commit()
        db.refresh(obj)
        return obj
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Duplicate version item or position") from exc


@router.get("/syllabus-versions", response_model=list[SyllabusVersionOut])
def list_published_versions(db: Session = Depends(get_db)):
    return db.scalars(select(SyllabusVersion).where(SyllabusVersion.status == "published", SyllabusVersion.is_public.is_(True)).order_by(SyllabusVersion.academic_year.desc(), SyllabusVersion.id.desc())).all()


@router.get("/admin/syllabus-versions", response_model=list[SyllabusVersionOut])
def list_all_versions_for_admin(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """List draft and published syllabus versions for the administration workspace."""
    _admin(db, user)
    return db.scalars(select(SyllabusVersion).order_by(SyllabusVersion.academic_year.desc(), SyllabusVersion.id.desc())).all()


@router.get("/admin/colleges/{college_id}/published-syllabus-versions", response_model=list[SyllabusVersionOut])
def list_published_versions_for_college_admin(college_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """List published versions selectable for a college without exposing drafts."""
    college = db.get(College, college_id)
    if college is None:
        raise HTTPException(status_code=404, detail="College not found")
    _require_college_syllabus_admin(db, user, college_id)
    return db.scalars(select(SyllabusVersion).where(SyllabusVersion.status == "published").order_by(SyllabusVersion.academic_year.desc(), SyllabusVersion.id.desc())).all()


@router.post("/admin/syllabus-versions", response_model=SyllabusVersionOut, status_code=201)
def create_syllabus_version(body: SyllabusVersionCreate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    version = SyllabusVersion(code=body.code, title=body.title.strip(), academic_year=body.academic_year, source=body.source, status="draft", is_public=body.is_public)
    db.add(version)
    return _commit(db, version, user, "syllabus_version.created")


@router.put("/admin/syllabus-versions/{version_id}/public-visibility", response_model=SyllabusVersionOut)
def update_syllabus_public_visibility(
    version_id: int, body: SyllabusVisibilityUpdate, user: User = Depends(require_admin), db: Session = Depends(get_db)
):
    """Explicitly designate a syllabus version as public or restricted.

    Public visibility never overrides draft status: public catalogue access still
    requires both `status == published` and `is_public == true`.
    """
    version = db.get(SyllabusVersion, version_id)
    if version is None:
        raise HTTPException(status_code=404, detail="Syllabus version not found")
    if version.is_public == body.is_public:
        return version
    version.is_public = body.is_public
    db.add(AuditEvent(
        actor_user_id=user.id, action="syllabus_version.public_visibility_changed",
        resource_type="syllabus_version", resource_id=str(version.id),
        event_data={"is_public": body.is_public, "status": version.status},
    ))
    db.commit()
    db.refresh(version)
    return version


@router.post("/admin/syllabus-versions/{version_id}/subjects", status_code=201)
def add_version_subject(version_id: int, body: VersionSubjectCreate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    _version_is_draft(db, version_id)
    if db.get(Subject, body.subject_id) is None:
        raise HTTPException(status_code=404, detail="Subject not found")
    item = SyllabusVersionSubject(syllabus_version_id=version_id, subject_id=body.subject_id,
        position=body.position, code_override=body.code_override, name_override=body.name_override, type_override=body.type_override)
    db.add(item)
    return _commit(db, item, user, "syllabus_version.subject_added")


@router.post("/admin/syllabus-versions/{version_id}/canonical-subjects", status_code=201)
def add_canonical_subject_structure(version_id: int, body: VersionSubjectCreate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Add a canonical subject and its entire current unit/topic tree atomically."""
    _version_is_draft(db, version_id)
    subject = db.get(Subject, body.subject_id)
    if subject is None:
        raise HTTPException(status_code=404, detail="Subject not found")
    version_subject = SyllabusVersionSubject(
        syllabus_version_id=version_id, subject_id=subject.id, position=body.position,
        code_override=body.code_override, name_override=body.name_override, type_override=body.type_override,
    )
    try:
        db.add(version_subject)
        db.flush()
        units = list(db.scalars(select(Unit).where(Unit.subject_id == subject.id).order_by(Unit.number, Unit.id)))
        topic_count = 0
        for unit_position, unit in enumerate(units, start=1):
            version_unit = SyllabusVersionUnit(version_subject_id=version_subject.id, unit_id=unit.id, position=unit_position)
            db.add(version_unit)
            db.flush()
            topics = list(db.scalars(select(Topic).where(Topic.unit_id == unit.id).order_by(Topic.id)))
            for topic_position, topic in enumerate(topics, start=1):
                db.add(SyllabusVersionTopic(version_unit_id=version_unit.id, topic_id=topic.id, position=topic_position))
                topic_count += 1
        db.add(AuditEvent(actor_user_id=user.id, action="syllabus_version.canonical_subject_added", resource_type="syllabus_version", resource_id=str(version_id), event_data={"subject_id": subject.id, "unit_count": len(units), "topic_count": topic_count}))
        db.commit()
        return {"version_subject_id": version_subject.id, "subject_id": subject.id, "subject_name": subject.name, "units_added": len(units), "topics_added": topic_count}
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Subject or syllabus positions conflict with items already in this draft; no changes were saved.") from exc
    except Exception:
        db.rollback()
        raise


@router.post("/admin/syllabus-versions/{version_id}/canonical-subjects/{subject_id}/sync")
def sync_canonical_subject_structure(version_id: int, subject_id: int, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Add canonical units/topics missing from an existing draft's subject tree without overwriting its order or overrides."""
    _version_is_draft(db, version_id)
    subject = db.get(Subject, subject_id)
    if subject is None:
        raise HTTPException(status_code=404, detail="Subject not found")
    version_subject = db.scalars(select(SyllabusVersionSubject).where(
        SyllabusVersionSubject.syllabus_version_id == version_id,
        SyllabusVersionSubject.subject_id == subject_id,
    )).first()
    if version_subject is None:
        raise HTTPException(status_code=404, detail="Add this subject to the draft before syncing its units/topics")
    units = list(db.scalars(select(Unit).where(Unit.subject_id == subject_id).order_by(Unit.number, Unit.id)))
    existing_units = list(db.scalars(select(SyllabusVersionUnit).where(SyllabusVersionUnit.version_subject_id == version_subject.id)))
    existing_by_unit = {item.unit_id: item for item in existing_units}
    next_unit_position = max((item.position for item in existing_units), default=0) + 1
    units_added = 0
    topics_added = 0
    try:
        for unit in units:
            version_unit = existing_by_unit.get(unit.id)
            if version_unit is None:
                version_unit = SyllabusVersionUnit(version_subject_id=version_subject.id, unit_id=unit.id, position=next_unit_position)
                next_unit_position += 1
                db.add(version_unit); db.flush()
                existing_by_unit[unit.id] = version_unit
                units_added += 1
            existing_topics = list(db.scalars(select(SyllabusVersionTopic).where(SyllabusVersionTopic.version_unit_id == version_unit.id)))
            topic_ids = {item.topic_id for item in existing_topics}
            next_topic_position = max((item.position for item in existing_topics), default=0) + 1
            canonical_topics = list(db.scalars(select(Topic).where(Topic.unit_id == unit.id).order_by(Topic.id)))
            for topic in canonical_topics:
                if topic.id in topic_ids:
                    continue
                db.add(SyllabusVersionTopic(version_unit_id=version_unit.id, topic_id=topic.id, position=next_topic_position))
                next_topic_position += 1
                topics_added += 1
        db.add(AuditEvent(actor_user_id=user.id, action="syllabus_version.canonical_subject_synced", resource_type="syllabus_version", resource_id=str(version_id), event_data={"subject_id": subject_id, "units_added": units_added, "topics_added": topics_added}))
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="The draft could not be synchronized due to conflicting syllabus positions") from exc
    return {"subject_id": subject_id, "units_added": units_added, "topics_added": topics_added}


@router.post("/admin/syllabus-version-subjects/{version_subject_id}/units", status_code=201)
def add_version_unit(version_subject_id: int, body: VersionUnitCreate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    item = db.get(SyllabusVersionSubject, version_subject_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Version subject not found")
    _version_is_draft(db, item.syllabus_version_id)
    unit = db.get(Unit, body.unit_id)
    if unit is None:
        raise HTTPException(status_code=404, detail="Unit not found")
    if unit.subject_id != item.subject_id:
        raise HTTPException(status_code=422, detail="Unit must belong to the selected canonical subject")
    version_unit = SyllabusVersionUnit(version_subject_id=item.id, unit_id=unit.id,
        position=body.position, title_override=body.title_override)
    db.add(version_unit)
    return _commit(db, version_unit, user, "syllabus_version.unit_added")


@router.post("/admin/syllabus-version-units/{version_unit_id}/topics", status_code=201)
def add_version_topic(version_unit_id: int, body: VersionTopicCreate, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    version_unit = db.get(SyllabusVersionUnit, version_unit_id)
    if version_unit is None:
        raise HTTPException(status_code=404, detail="Version unit not found")
    version_subject = db.get(SyllabusVersionSubject, version_unit.version_subject_id)
    _version_is_draft(db, version_subject.syllabus_version_id)
    topic = db.get(Topic, body.topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    if topic.unit_id != version_unit.unit_id:
        raise HTTPException(status_code=422, detail="Topic must belong to the selected canonical unit")
    version_topic = SyllabusVersionTopic(version_unit_id=version_unit.id, topic_id=topic.id,
        position=body.position, name_override=body.name_override)
    db.add(version_topic)
    return _commit(db, version_topic, user, "syllabus_version.topic_added")


@router.post("/admin/syllabus-versions/{version_id}/publish", response_model=SyllabusVersionOut)
def publish_syllabus_version(version_id: int, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    version = _version_is_draft(db, version_id)
    version_subjects = list(db.scalars(select(SyllabusVersionSubject).where(SyllabusVersionSubject.syllabus_version_id == version.id)))
    if not version_subjects:
        raise HTTPException(status_code=422, detail="Add at least one subject before publishing")
    for version_subject in version_subjects:
        version_units = list(db.scalars(select(SyllabusVersionUnit).where(SyllabusVersionUnit.version_subject_id == version_subject.id)))
        if not version_units:
            raise HTTPException(status_code=422, detail=f"Version subject {version_subject.id} has no units/topics")
        for version_unit in version_units:
            if db.scalars(select(SyllabusVersionTopic.id).where(SyllabusVersionTopic.version_unit_id == version_unit.id).limit(1)).first() is None:
                raise HTTPException(status_code=422, detail=f"Version unit {version_unit.id} has no topics/experiments")
    version.status = "published"
    db.add(AuditEvent(actor_user_id=user.id, action="syllabus_version.published", resource_type="syllabus_version", resource_id=str(version.id), event_data={"code": version.code}))
    db.commit()
    db.refresh(version)
    return version


@router.get("/admin/college-admin/cohorts/{cohort_id}/syllabus-selection")
def get_syllabus_selection_for_college_admin(
    cohort_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Read the active syllabus assignment for a cohort within an explicit college grant."""
    cohort = db.get(Cohort, cohort_id)
    if cohort is None:
        raise HTTPException(status_code=404, detail="Cohort not found")
    _require_college_syllabus_admin(db, user, cohort.college_id)
    selection = db.scalars(select(CollegeSyllabusSelection).where(
        CollegeSyllabusSelection.cohort_id == cohort.id,
        CollegeSyllabusSelection.is_active.is_(True),
    )).first()
    if selection is None:
        return {"selection": None, "version": None}
    version = db.get(SyllabusVersion, selection.syllabus_version_id)
    if version is None or version.status != "published":
        raise HTTPException(status_code=409, detail="The active syllabus assignment references a version that is not published")
    return {
        "selection": {
            "id": selection.id,
            "cohort_id": selection.cohort_id,
            "syllabus_version_id": selection.syllabus_version_id,
            "effective_from": selection.effective_from,
            "effective_to": selection.effective_to,
            "is_active": selection.is_active,
            "selected_by_user_id": selection.selected_by_user_id,
            "created_at": selection.created_at,
        },
        "version": {
            "id": version.id,
            "code": version.code,
            "title": version.title,
            "academic_year": version.academic_year,
            "source": version.source,
            "status": version.status,
            "is_public": version.is_public,
        },
    }


@router.put("/admin/cohorts/{cohort_id}/syllabus-selection")
def select_syllabus_for_cohort(cohort_id: int, body: SyllabusSelectionCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cohort = db.get(Cohort, cohort_id)
    if cohort is None:
        raise HTTPException(status_code=404, detail="Cohort not found")
    _require_college_syllabus_admin(db, user, cohort.college_id)
    version = db.get(SyllabusVersion, body.syllabus_version_id)
    if version is None or version.status != "published":
        raise HTTPException(status_code=422, detail="Only a published syllabus version can be selected")
    current = db.scalars(select(CollegeSyllabusSelection).where(
        CollegeSyllabusSelection.cohort_id == cohort.id,
        CollegeSyllabusSelection.is_active.is_(True))).first()
    if current is not None and current.syllabus_version_id == version.id:
        return {"id": current.id, "cohort_id": cohort.id, "syllabus_version_id": version.id, "is_active": True}
    if current is not None:
        current.is_active = False
    selection = CollegeSyllabusSelection(cohort_id=cohort.id, syllabus_version_id=version.id,
        effective_from=body.effective_from, is_active=True, selected_by_user_id=user.id)
    db.add(selection)
    db.add(AuditEvent(actor_user_id=user.id, college_id=cohort.college_id, action="cohort.syllabus_selected",
        resource_type="cohort", resource_id=str(cohort.id), event_data={"syllabus_version_id": version.id}))
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="A syllabus selection already exists; retry after refresh") from exc
    db.refresh(selection)
    return {"id": selection.id, "cohort_id": cohort.id, "syllabus_version_id": version.id, "is_active": selection.is_active}


@router.patch("/admin/syllabus-selections/{selection_id}/subjects/{version_subject_id}")
def update_subject_override(selection_id: int, version_subject_id: int, body: SubjectOverrideUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    selection, version_subject = _validate_override_scope(db, selection_id, version_subject_id, SyllabusVersionSubject)
    cohort = db.get(Cohort, selection.cohort_id)
    if cohort is None:
        raise HTTPException(status_code=404, detail="Cohort not found")
    _require_college_syllabus_admin(db, user, cohort.college_id)
    override = db.scalars(select(CollegeSubjectOverride).where(CollegeSubjectOverride.selection_id == selection.id, CollegeSubjectOverride.version_subject_id == version_subject.id)).first()
    if override is None:
        override = CollegeSubjectOverride(selection_id=selection.id, version_subject_id=version_subject.id)
        db.add(override)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(override, key, value)
    db.add(AuditEvent(actor_user_id=user.id, college_id=db.get(Cohort, selection.cohort_id).college_id, action="syllabus.subject_overridden", resource_type="syllabus_selection", resource_id=str(selection.id), event_data={"version_subject_id": version_subject.id, "fields": list(body.model_dump(exclude_unset=True))}))
    db.commit()
    db.refresh(override)
    return override


@router.patch("/admin/syllabus-selections/{selection_id}/units/{version_unit_id}")
def update_unit_override(selection_id: int, version_unit_id: int, body: UnitOverrideUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    selection, version_unit = _validate_override_scope(db, selection_id, version_unit_id, SyllabusVersionUnit)
    cohort = db.get(Cohort, selection.cohort_id)
    if cohort is None:
        raise HTTPException(status_code=404, detail="Cohort not found")
    _require_college_syllabus_admin(db, user, cohort.college_id)
    override = db.scalars(select(CollegeUnitOverride).where(CollegeUnitOverride.selection_id == selection.id, CollegeUnitOverride.version_unit_id == version_unit.id)).first()
    if override is None:
        override = CollegeUnitOverride(selection_id=selection.id, version_unit_id=version_unit.id)
        db.add(override)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(override, key, value)
    db.add(AuditEvent(actor_user_id=user.id, college_id=db.get(Cohort, selection.cohort_id).college_id, action="syllabus.unit_overridden", resource_type="syllabus_selection", resource_id=str(selection.id), event_data={"version_unit_id": version_unit.id, "fields": list(body.model_dump(exclude_unset=True))}))
    db.commit()
    db.refresh(override)
    return override


@router.patch("/admin/syllabus-selections/{selection_id}/topics/{version_topic_id}")
def update_topic_override(selection_id: int, version_topic_id: int, body: TopicOverrideUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    selection, version_topic = _validate_override_scope(db, selection_id, version_topic_id, SyllabusVersionTopic)
    cohort = db.get(Cohort, selection.cohort_id)
    if cohort is None:
        raise HTTPException(status_code=404, detail="Cohort not found")
    _require_college_syllabus_admin(db, user, cohort.college_id)
    override = db.scalars(select(CollegeTopicOverride).where(CollegeTopicOverride.selection_id == selection.id, CollegeTopicOverride.version_topic_id == version_topic.id)).first()
    if override is None:
        override = CollegeTopicOverride(selection_id=selection.id, version_topic_id=version_topic.id)
        db.add(override)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(override, key, value)
    db.add(AuditEvent(actor_user_id=user.id, college_id=db.get(Cohort, selection.cohort_id).college_id, action="syllabus.topic_overridden", resource_type="syllabus_selection", resource_id=str(selection.id), event_data={"version_topic_id": version_topic.id, "fields": list(body.model_dump(exclude_unset=True))}))
    db.commit()
    db.refresh(override)
    return override


def _validate_override_scope(db: Session, selection_id: int, item_id: int, model):
    selection = db.get(CollegeSyllabusSelection, selection_id)
    item = db.get(model, item_id)
    if selection is None or item is None:
        raise HTTPException(status_code=404, detail="Syllabus selection or version item not found")
    if not selection.is_active:
        raise HTTPException(status_code=409, detail="Historical syllabus selections are immutable")
    version_id = selection.syllabus_version_id
    if model is SyllabusVersionSubject:
        belongs = item.syllabus_version_id == version_id
    elif model is SyllabusVersionUnit:
        parent = db.get(SyllabusVersionSubject, item.version_subject_id)
        belongs = parent is not None and parent.syllabus_version_id == version_id
    else:
        parent_unit = db.get(SyllabusVersionUnit, item.version_unit_id)
        parent_subject = db.get(SyllabusVersionSubject, parent_unit.version_subject_id) if parent_unit else None
        belongs = parent_subject is not None and parent_subject.syllabus_version_id == version_id
    if not belongs:
        raise HTTPException(status_code=404, detail="Version item is not part of the selected syllabus")
    return selection, item


@router.get("/me/syllabus")
def get_my_selected_syllabus(
    cohort_id: int | None = Query(None, ge=1),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if cohort_id is None:
        memberships = list(db.scalars(select(ClassMembership.cohort_id).where(
            ClassMembership.user_id == user.id, ClassMembership.is_active.is_(True))))
        faculty_cohorts = list(db.scalars(select(FacultyAssignment.cohort_id).where(
            FacultyAssignment.user_id == user.id, FacultyAssignment.is_active.is_(True))))
        candidates = set(memberships) | set(faculty_cohorts)
        if len(candidates) != 1:
            raise HTTPException(status_code=400, detail="cohort_id is required unless your account has exactly one active cohort scope")
        cohort_id = next(iter(candidates))
    membership = db.scalars(select(ClassMembership.id).where(
        ClassMembership.user_id == user.id, ClassMembership.cohort_id == cohort_id,
        ClassMembership.is_active.is_(True))).first()
    faculty_scope = db.scalars(select(FacultyAssignment.id).where(
        FacultyAssignment.user_id == user.id, FacultyAssignment.cohort_id == cohort_id,
        FacultyAssignment.is_active.is_(True))).first()
    student_profile = db.get(StudentStudyProfile, user.id)
    selected_for_discovery = bool(student_profile and student_profile.cohort_id == cohort_id)
    cohort = db.get(Cohort, cohort_id)
    if cohort is None:
        raise HTTPException(status_code=404, detail="Syllabus not found")

    # Explicit, active cohort relationships are the authorization source of
    # truth. User.college_id is a legacy display/mapping field and may be null
    # or stale for otherwise valid student/faculty accounts.
    authorized = (
        is_platform_admin(db, user.id)
        or can_administer_college(db, user.id, cohort.college_id)
        or selected_for_discovery
        or membership is not None
        or faculty_scope is not None
    )
    if not authorized:
        raise HTTPException(status_code=404, detail="Syllabus not found")
    selection = db.scalars(select(CollegeSyllabusSelection).where(
        CollegeSyllabusSelection.cohort_id == cohort_id, CollegeSyllabusSelection.is_active.is_(True))).first()
    if selection is None:
        raise HTTPException(status_code=404, detail="No syllabus version is selected for this cohort")
    version = db.get(SyllabusVersion, selection.syllabus_version_id)
    if version is None or version.status != "published":
        raise HTTPException(status_code=409, detail="Selected syllabus version is not published")
    subject_items = list(db.scalars(select(SyllabusVersionSubject).where(
        SyllabusVersionSubject.syllabus_version_id == version.id).order_by(SyllabusVersionSubject.position)))
    result_subjects = []
    for subject_item in subject_items:
        subject = db.get(Subject, subject_item.subject_id)
        subject_override = db.scalars(select(CollegeSubjectOverride).where(
            CollegeSubjectOverride.selection_id == selection.id,
            CollegeSubjectOverride.version_subject_id == subject_item.id)).first()
        version_units = list(db.scalars(select(SyllabusVersionUnit).where(
            SyllabusVersionUnit.version_subject_id == subject_item.id).order_by(SyllabusVersionUnit.position)))
        result_units = []
        for unit_item in version_units:
            unit = db.get(Unit, unit_item.unit_id)
            unit_override = db.scalars(select(CollegeUnitOverride).where(
                CollegeUnitOverride.selection_id == selection.id,
                CollegeUnitOverride.version_unit_id == unit_item.id)).first()
            version_topics = list(db.scalars(select(SyllabusVersionTopic).where(
                SyllabusVersionTopic.version_unit_id == unit_item.id).order_by(SyllabusVersionTopic.position)))
            result_topics = []
            for topic_item in version_topics:
                topic = db.get(Topic, topic_item.topic_id)
                topic_override = db.scalars(select(CollegeTopicOverride).where(
                    CollegeTopicOverride.selection_id == selection.id,
                    CollegeTopicOverride.version_topic_id == topic_item.id)).first()
                if topic_override is not None and topic_override.is_excluded:
                    continue
                result_topics.append({
                    "id": topic.id, "canonical_topic_id": topic.id, "code": topic.code,
                    "name": (topic_override.name_override if topic_override and topic_override.name_override is not None else topic_item.name_override or topic.name),
                    "position": topic_override.position_override if topic_override and topic_override.position_override is not None else topic_item.position,
                })
            result_topics.sort(key=lambda item: item["position"])
            result_units.append({
                "id": unit.id, "canonical_unit_id": unit.id,
                "number": unit_override.position_override if unit_override and unit_override.position_override is not None else unit_item.position,
                "title": unit_override.title_override if unit_override and unit_override.title_override is not None else unit_item.title_override or unit.title,
                "topics": result_topics,
            })
        result_units.sort(key=lambda item: item["number"])
        result_subjects.append({
            "id": subject.id, "canonical_subject_id": subject.id,
            "code": (subject_override.code_override if subject_override and subject_override.code_override is not None else subject_item.code_override or subject.code),
            "name": (subject_override.name_override if subject_override and subject_override.name_override is not None else subject_item.name_override or subject.name),
            "type": (subject_override.type_override if subject_override and subject_override.type_override is not None else subject_item.type_override or subject.type),
            "position": subject_item.position,
            "units": result_units,
        })
    return {
        "cohort_id": cohort_id,
        "selection_id": selection.id,
        "syllabus_version": {"id": version.id, "code": version.code, "title": version.title, "academic_year": version.academic_year},
        "effective_from": selection.effective_from,
        "subjects": result_subjects,
    }
