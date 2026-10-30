"""Shared visibility contract for published academic catalogue content.

Anonymous catalogue access requires an explicitly public, published syllabus.
Student-specific access additionally requires an active cohort membership, an
explicitly selected cohort, a published active syllabus selection, and topic
inclusion in that selected version (excluding college-excluded topics).
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.services.authorization import is_platform_admin

from app.models import (
    ClassMembership, CollegeSyllabusSelection, CollegeTopicOverride, Cohort, FacultyAssignment,
    Question, StudentStudyProfile, SyllabusVersion,
    SyllabusVersionSubject, SyllabusVersionTopic, SyllabusVersionUnit,
    Topic, Unit, User,
)


def public_topic_ids(db: Session) -> set[int]:
    rows = db.scalars(
        select(SyllabusVersionTopic.topic_id)
        .join(SyllabusVersionUnit, SyllabusVersionUnit.id == SyllabusVersionTopic.version_unit_id)
        .join(SyllabusVersionSubject, SyllabusVersionSubject.id == SyllabusVersionUnit.version_subject_id)
        .join(SyllabusVersion, SyllabusVersion.id == SyllabusVersionSubject.syllabus_version_id)
        .where(SyllabusVersion.status == "published", SyllabusVersion.is_public.is_(True))
    ).all()
    return set(rows)


def _active_student_cohort_id(db: Session, user: User | None) -> int | None:
    """Resolve the student's active cohort without relying on legacy profile fields.

    An active ClassMembership is the access grant and takes precedence over
    the discovery-only study profile. Older accounts that have a valid
    membership but no StudentStudyProfile still resolve to their one active
    cohort. The database permits one membership per user; if corrupt data
    produces multiple active scopes, this helper fails closed.
    """
    if user is None:
        return None
    memberships = list(db.scalars(select(ClassMembership.cohort_id).where(
        ClassMembership.user_id == user.id,
        ClassMembership.is_active.is_(True),
    ).limit(2)).all())
    if len(memberships) != 1:
        return None
    return memberships[0]


def selected_student_topic_ids(db: Session, user: User | None) -> set[int]:
    cohort_id = _active_student_cohort_id(db, user)
    if cohort_id is None:
        return set()
    cohort = db.get(Cohort, cohort_id)
    if cohort is None:
        return set()
    selection = db.scalars(select(CollegeSyllabusSelection).where(
        CollegeSyllabusSelection.cohort_id == cohort.id,
        CollegeSyllabusSelection.is_active.is_(True),
    ).limit(2)).all()
    # Fail closed if context is missing or ambiguous.
    if len(selection) != 1:
        return set()
    version = db.get(SyllabusVersion, selection[0].syllabus_version_id)
    if version is None or version.status != "published":
        return set()
    rows = db.execute(
        select(SyllabusVersionTopic.topic_id, SyllabusVersionTopic.id)
        .join(SyllabusVersionUnit, SyllabusVersionUnit.id == SyllabusVersionTopic.version_unit_id)
        .join(SyllabusVersionSubject, SyllabusVersionSubject.id == SyllabusVersionUnit.version_subject_id)
        .where(SyllabusVersionSubject.syllabus_version_id == version.id)
    ).all()
    topic_ids = {topic_id for topic_id, _ in rows}
    if not topic_ids:
        return set()
    excluded = set(db.scalars(select(CollegeTopicOverride.version_topic_id).where(
        CollegeTopicOverride.selection_id == selection[0].id,
        CollegeTopicOverride.is_excluded.is_(True),
    )).all())
    excluded_topic_ids = {topic_id for topic_id, version_topic_id in rows if version_topic_id in excluded}
    return topic_ids - excluded_topic_ids


def assigned_faculty_topic_ids(db: Session, user: User | None) -> set[int]:
    if user is None:
        return set()
    assignments = db.scalars(select(FacultyAssignment).where(
        FacultyAssignment.user_id == user.id,
        FacultyAssignment.is_active.is_(True),
    )).all()
    cohort_ids = {assignment.cohort_id for assignment in assignments}
    # Do not silently aggregate curricula when faculty has multiple cohort scopes.
    if len(cohort_ids) > 1:
        return set()
    topic_ids: set[int] = set()
    for assignment in assignments:
        selections = db.scalars(select(CollegeSyllabusSelection).where(
            CollegeSyllabusSelection.cohort_id == assignment.cohort_id,
            CollegeSyllabusSelection.is_active.is_(True),
        ).limit(2)).all()
        if len(selections) != 1:
            continue
        selection = selections[0]
        version = db.get(SyllabusVersion, selection.syllabus_version_id)
        if version is None or version.status != "published":
            continue
        rows = db.execute(
            select(SyllabusVersionTopic.topic_id, SyllabusVersionTopic.id)
            .join(SyllabusVersionUnit, SyllabusVersionUnit.id == SyllabusVersionTopic.version_unit_id)
            .join(SyllabusVersionSubject, SyllabusVersionSubject.id == SyllabusVersionUnit.version_subject_id)
            .where(
                SyllabusVersionSubject.syllabus_version_id == version.id,
                SyllabusVersionSubject.subject_id == assignment.subject_id,
            )
        ).all()
        excluded = set(db.scalars(select(CollegeTopicOverride.version_topic_id).where(
            CollegeTopicOverride.selection_id == selection.id,
            CollegeTopicOverride.is_excluded.is_(True),
        )).all())
        topic_ids.update(topic_id for topic_id, version_topic_id in rows if version_topic_id not in excluded)
    return topic_ids


def accessible_topic_ids(db: Session, user: User | None) -> tuple[set[int], set[int]]:
    """Return (public_topic_ids, selected-scope topic IDs).

    Explicit platform admins retain full catalogue visibility. This does not
    grant them student progress scope; write routes use
    `selected_student_topic_ids` directly.
    """
    public_ids = public_topic_ids(db)
    if user is not None and is_platform_admin(db, user.id):
        return public_ids, set(db.scalars(select(Topic.id)).all())
    return public_ids, selected_student_topic_ids(db, user) | assigned_faculty_topic_ids(db, user)


def has_active_student_syllabus_scope(db: Session, user: User | None) -> bool:
    cohort_id = _active_student_cohort_id(db, user)
    if cohort_id is None:
        return False
    selection = db.scalars(select(CollegeSyllabusSelection).where(
        CollegeSyllabusSelection.cohort_id == cohort_id,
        CollegeSyllabusSelection.is_active.is_(True),
    ).limit(2)).all()
    if len(selection) != 1:
        return False
    version = db.get(SyllabusVersion, selection[0].syllabus_version_id)
    return version is not None and version.status == "published"


def syllabus_visible_topic_ids(db: Session, user: User | None) -> set[int]:
    """Topics suitable for a syllabus tree: selected scope takes precedence over public fallback."""
    if user is not None and is_platform_admin(db, user.id):
        return set(db.scalars(select(Topic.id)).all())
    if has_active_student_syllabus_scope(db, user):
        return selected_student_topic_ids(db, user)
    faculty_ids = assigned_faculty_topic_ids(db, user)
    if faculty_ids:
        return faculty_ids
    return public_topic_ids(db)


def discovery_student_subject_ids(db: Session, user: User | None) -> set[int]:
    """Subjects in a student's selected published syllabus preview.

    Saving a study context intentionally permits read-only syllabus discovery
    before class membership is approved. This exposes only subject metadata;
    topic/question access continues to require public visibility or an active
    membership through `accessible_topic_ids`.
    """
    if user is None:
        return set()
    profile = db.get(StudentStudyProfile, user.id)
    if profile is None or profile.cohort_id is None or db.get(Cohort, profile.cohort_id) is None:
        return set()
    selections = db.scalars(select(CollegeSyllabusSelection).where(
        CollegeSyllabusSelection.cohort_id == profile.cohort_id,
        CollegeSyllabusSelection.is_active.is_(True),
    ).limit(2)).all()
    if len(selections) != 1:
        return set()
    version = db.get(SyllabusVersion, selections[0].syllabus_version_id)
    if version is None or version.status != "published":
        return set()
    return set(db.scalars(select(SyllabusVersionSubject.subject_id).where(
        SyllabusVersionSubject.syllabus_version_id == version.id,
    )).all())


def accessible_subject_ids(db: Session, user: User | None) -> set[int]:
    if user is not None and is_platform_admin(db, user.id):
        from app.models import Subject
        return set(db.scalars(select(Subject.id)).all())
    public_ids, selected_ids = accessible_topic_ids(db, user)
    topic_ids = public_ids | selected_ids
    topic_subject_ids = set(db.scalars(
        select(Unit.subject_id).join(Topic, Topic.unit_id == Unit.id).where(Topic.id.in_(topic_ids))
    ).all()) if topic_ids else set()
    return topic_subject_ids | discovery_student_subject_ids(db, user)


def selected_college_name(db: Session, user: User | None) -> str | None:
    if user is None:
        return None
    profile = db.get(StudentStudyProfile, user.id)
    from app.models import College
    if profile is not None and profile.cohort_id is not None:
        cohort = db.get(Cohort, profile.cohort_id)
        college = db.get(College, cohort.college_id) if cohort is not None else None
        if college is not None:
            return college.name
    college = db.get(College, user.college_id) if user.college_id is not None else None
    return college.name if college is not None else None


def question_is_accessible(question: Question, public_ids: set[int], selected_ids: set[int], college_name: str | None = None) -> bool:
    if question.topic_id in public_ids and question.is_public:
        return True
    if question.topic_id not in selected_ids:
        return False
    if question.category == "practice" and question.college != college_name and not question.is_public:
        return False
    return True


def accessible_questions_query(db: Session, user: User | None):
    public_ids, selected_ids = accessible_topic_ids(db, user)
    allowed = set(selected_ids)
    if public_ids:
        allowed.update(public_ids)
    if not allowed:
        return select(Question).where(Question.id == -1)
    if selected_ids:
        from sqlalchemy import or_
        return select(Question).where(
            Question.topic_id.in_(allowed),
            or_(Question.topic_id.in_(selected_ids), Question.is_public.is_(True)),
        )
    return select(Question).where(Question.topic_id.in_(public_ids), Question.is_public.is_(True))


def require_selected_student_topic(db: Session, user: User, topic_id: int) -> Topic:
    """Return a topic only when it belongs to the user's active selected syllabus."""
    topic_ids = selected_student_topic_ids(db, user)
    if topic_id not in topic_ids:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Topic is not available in your selected syllabus")
    topic = db.get(Topic, topic_id)
    if topic is None:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Topic not found")
    return topic



def subject_is_accessible_for_user(db: Session, user: User, subject_id: int) -> bool:
    if subject_id in accessible_subject_ids(db, user):
        return True
    return db.scalars(select(FacultyAssignment.id).where(
        FacultyAssignment.user_id == user.id,
        FacultyAssignment.subject_id == subject_id,
        FacultyAssignment.is_active.is_(True),
    ).limit(1)).first() is not None
