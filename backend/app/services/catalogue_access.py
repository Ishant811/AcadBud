"""Shared visibility contract for published academic catalogue content.

Students can discover subject metadata from their current semester's published
syllabus, but topic/question access is granted only for subjects they explicitly
enrolled in for that SemesterOffering. Faculty and public catalogue scopes remain
separate from a student's personal subject selections.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.services.authorization import is_platform_admin
from app.models import (
    ClassMembership,
    CollegeSyllabusSelection,
    CollegeTopicOverride,
    Cohort,
    FacultyAssignment,
    Question,
    SemesterOffering,
    StudentStudyProfile,
    StudentSubjectEnrollment,
    SyllabusVersion,
    SyllabusVersionSubject,
    SyllabusVersionTopic,
    SyllabusVersionUnit,
    Topic,
    Unit,
    User,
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


def _active_student_membership(db: Session, user: User | None) -> ClassMembership | None:
    """Resolve one active student/CR membership; fail closed if ambiguous."""
    if user is None:
        return None
    memberships = list(db.scalars(select(ClassMembership).where(
        ClassMembership.user_id == user.id,
        ClassMembership.is_active.is_(True),
    ).limit(2)).all())
    return memberships[0] if len(memberships) == 1 else None


def _active_student_cohort_id(db: Session, user: User | None) -> int | None:
    membership = _active_student_membership(db, user)
    return membership.cohort_id if membership is not None else None


def get_student_subject_context(db: Session, user: User | None, *, require_membership: bool = True):
    """Resolve the student's current semester, active cohort syllabus and offering.

    An approved membership is the access grant. A study profile may choose a
    semester explicitly; when it is absent or has no semester, a single active
    offering is a safe default. Multiple active offerings require an explicit
    semester choice. Without membership, this helper is only used for a
    read-only onboarding preview and therefore requires a selected profile.
    """
    if user is None:
        return None
    profile = db.get(StudentStudyProfile, user.id)
    memberships = list(db.scalars(select(ClassMembership).where(
        ClassMembership.user_id == user.id,
        ClassMembership.is_active.is_(True),
    ).limit(2)).all())
    membership = memberships[0] if len(memberships) == 1 else None

    # An approved membership is authoritative even for older accounts with no
    # onboarding profile. A profile is required only for an unapproved preview.
    if len(memberships) > 1:
        return None
    if membership is not None:
        if profile is not None and profile.cohort_id is not None and profile.cohort_id != membership.cohort_id:
            return None
        cohort_id = membership.cohort_id
    elif require_membership:
        return None
    else:
        if profile is None or profile.cohort_id is None:
            return None
        cohort_id = profile.cohort_id

    cohort = db.get(Cohort, cohort_id)
    if cohort is None:
        return None

    requested_semester = profile.semester if profile is not None and profile.cohort_id == cohort_id else None
    all_active_offerings = list(db.scalars(select(SemesterOffering).where(
        SemesterOffering.cohort_id == cohort_id,
        SemesterOffering.is_active.is_(True),
    ).order_by(SemesterOffering.semester).limit(3)).all())
    if requested_semester is not None:
        matching = [item for item in all_active_offerings if item.semester == requested_semester]
        # When the college moves the cohort to a new semester, its single active
        # offering becomes authoritative even if a student's profile still has
        # the previous semester number. Multiple active offerings remain
        # ambiguous and fail closed.
        if len(matching) == 1:
            offerings = matching
        elif len(all_active_offerings) == 1:
            offerings = all_active_offerings
        else:
            offerings = []
    else:
        offerings = all_active_offerings
    if len(offerings) != 1:
        return None
    offering = offerings[0]
    active_semester = offering.semester

    selections = list(db.scalars(select(CollegeSyllabusSelection).where(
        CollegeSyllabusSelection.cohort_id == cohort_id,
        CollegeSyllabusSelection.is_active.is_(True),
    ).limit(2)).all())
    if len(selections) != 1:
        return None
    version = db.get(SyllabusVersion, selections[0].syllabus_version_id)
    if version is None or version.status != "published":
        return None
    return {
        "profile": profile,
        "membership": membership,
        "cohort": cohort,
        "semester": active_semester,
        "offering": offering,
        "selection": selections[0],
        "version": version,
    }


def previous_student_choice_options(db: Session, user: User | None, context: dict | None = None) -> dict[str, set[str]]:
    """Return the student's active either/or choices from the immediately prior semester.

    The AKTU first-year scheme describes slash-separated course options as a
    cross-semester pair: one member is taken in Semester I and the other in
    Semester II. We preserve that relationship when the student's prior
    semester enrolment is available. Missing prior history does not block a
    legitimate new enrolment.
    """
    if user is None:
        return {}
    context = context or get_student_subject_context(db, user, require_membership=True)
    if context is None or context["semester"] <= 1:
        return {}
    previous_offerings = list(db.scalars(select(SemesterOffering).where(
        SemesterOffering.cohort_id == context["cohort"].id,
        SemesterOffering.semester == context["semester"] - 1,
        SemesterOffering.academic_year == context["offering"].academic_year,
    ).limit(2)).all())
    if len(previous_offerings) != 1:
        return {}
    previous_offering = previous_offerings[0]
    rows = db.execute(
        select(SyllabusVersionSubject.choice_group, SyllabusVersionSubject.choice_option)
        .join(StudentSubjectEnrollment, StudentSubjectEnrollment.version_subject_id == SyllabusVersionSubject.id)
        .where(
            StudentSubjectEnrollment.user_id == user.id,
            StudentSubjectEnrollment.semester_offering_id == previous_offering.id,
            StudentSubjectEnrollment.is_active.is_(True),
            SyllabusVersionSubject.syllabus_version_id == context["version"].id,
            SyllabusVersionSubject.semester == context["semester"] - 1,
            SyllabusVersionSubject.choice_group.is_not(None),
            SyllabusVersionSubject.choice_option.is_not(None),
        )
    ).all()
    result: dict[str, set[str]] = {}
    for group, option in rows:
        result.setdefault(group, set()).add(option)
    return result


def selected_student_version_subject_ids(db: Session, user: User | None) -> set[int]:
    context = get_student_subject_context(db, user, require_membership=True)
    if context is None:
        return set()
    rows = db.scalars(
        select(StudentSubjectEnrollment.version_subject_id)
        .join(SyllabusVersionSubject, SyllabusVersionSubject.id == StudentSubjectEnrollment.version_subject_id)
        .where(
            StudentSubjectEnrollment.user_id == user.id,
            StudentSubjectEnrollment.semester_offering_id == context["offering"].id,
            StudentSubjectEnrollment.is_active.is_(True),
            SyllabusVersionSubject.syllabus_version_id == context["version"].id,
            SyllabusVersionSubject.semester == context["semester"],
        )
    ).all()
    return set(rows)


def selected_student_subject_ids(db: Session, user: User | None) -> set[int]:
    version_subject_ids = selected_student_version_subject_ids(db, user)
    if not version_subject_ids:
        return set()
    return set(db.scalars(select(SyllabusVersionSubject.subject_id).where(
        SyllabusVersionSubject.id.in_(version_subject_ids),
    )).all())


def selected_student_topic_ids(db: Session, user: User | None) -> set[int]:
    context = get_student_subject_context(db, user, require_membership=True)
    if context is None:
        return set()
    version_subject_ids = selected_student_version_subject_ids(db, user)
    if not version_subject_ids:
        return set()
    rows = db.execute(
        select(SyllabusVersionTopic.topic_id, SyllabusVersionTopic.id)
        .join(SyllabusVersionUnit, SyllabusVersionUnit.id == SyllabusVersionTopic.version_unit_id)
        .join(SyllabusVersionSubject, SyllabusVersionSubject.id == SyllabusVersionUnit.version_subject_id)
        .where(
            SyllabusVersionSubject.id.in_(version_subject_ids),
            SyllabusVersionSubject.syllabus_version_id == context["version"].id,
            SyllabusVersionSubject.semester == context["semester"],
        )
    ).all()
    if not rows:
        return set()
    excluded_version_topic_ids = set(db.scalars(select(CollegeTopicOverride.version_topic_id).where(
        CollegeTopicOverride.selection_id == context["selection"].id,
        CollegeTopicOverride.is_excluded.is_(True),
    )).all())
    return {topic_id for topic_id, version_topic_id in rows if version_topic_id not in excluded_version_topic_ids}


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
        offerings = list(db.scalars(select(SemesterOffering).where(
            SemesterOffering.cohort_id == assignment.cohort_id,
            SemesterOffering.is_active.is_(True),
        ).order_by(SemesterOffering.semester).limit(3)).all())
        faculty_profile = db.get(StudentStudyProfile, user.id)
        preferred_semester = faculty_profile.semester if faculty_profile and faculty_profile.cohort_id == assignment.cohort_id else None
        matching_offerings = [item for item in offerings if item.semester == preferred_semester] if preferred_semester else []
        if len(matching_offerings) == 1:
            current_semester = matching_offerings[0].semester
        elif len(offerings) == 1:
            current_semester = offerings[0].semester
        else:
            # A faculty scope with multiple active semester offerings is ambiguous.
            continue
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
                SyllabusVersionSubject.semester == current_semester,
            )
        ).all()
        excluded = set(db.scalars(select(CollegeTopicOverride.version_topic_id).where(
            CollegeTopicOverride.selection_id == selection.id,
            CollegeTopicOverride.is_excluded.is_(True),
        )).all())
        topic_ids.update(topic_id for topic_id, version_topic_id in rows if version_topic_id not in excluded)
    return topic_ids


def accessible_topic_ids(db: Session, user: User | None) -> tuple[set[int], set[int]]:
    """Return (public_topic_ids, selected-scope topic IDs)."""
    public_ids = public_topic_ids(db)
    if user is not None and is_platform_admin(db, user.id):
        return public_ids, set(db.scalars(select(Topic.id)).all())

    # An approved student works only from their own current-semester subject
    # enrolments. Public catalogue content remains discoverable anonymously and
    # to unassigned users, but must not bypass a student's subject choices.
    membership = _active_student_membership(db, user)
    if membership is not None:
        return set(), selected_student_topic_ids(db, user)

    return public_ids, assigned_faculty_topic_ids(db, user)


def has_active_student_syllabus_scope(db: Session, user: User | None) -> bool:
    # An active membership establishes a student access boundary even when the
    # profile/offering/version has not been configured yet. Fail closed rather
    # than falling back to an unrelated public/global catalogue.
    return _active_student_membership(db, user) is not None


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
    """Subject metadata offered in the student's current semester for selection."""
    context = get_student_subject_context(db, user, require_membership=False)
    if context is None:
        return set()
    return set(db.scalars(select(SyllabusVersionSubject.subject_id).where(
        SyllabusVersionSubject.syllabus_version_id == context["version"].id,
        SyllabusVersionSubject.semester == context["semester"],
    )).all())


def accessible_subject_ids(db: Session, user: User | None) -> set[int]:
    if user is not None and is_platform_admin(db, user.id):
        from app.models import Subject
        return set(db.scalars(select(Subject.id)).all())

    if _active_student_membership(db, user) is not None:
        # For enrolled students, only actively selected subjects appear in the
        # workspace. The separate subject-options endpoint supplies the full
        # current-semester list for editing those selections.
        return selected_student_subject_ids(db, user)

    faculty_subject_ids = set()
    if user is not None:
        faculty_subject_ids = set(db.scalars(select(FacultyAssignment.subject_id).where(
            FacultyAssignment.user_id == user.id,
            FacultyAssignment.is_active.is_(True),
        )).all())
    public_ids, selected_ids = accessible_topic_ids(db, user)
    topic_ids = public_ids | selected_ids
    topic_subject_ids = set(db.scalars(
        select(Unit.subject_id).join(Topic, Topic.unit_id == Unit.id).where(Topic.id.in_(topic_ids))
    ).all()) if topic_ids else set()
    # Published activity-only lab courses have no theory Topic rows to join.
    from app.models import CurriculumPackage, Subject
    public_subject_ids = set(db.scalars(select(SyllabusVersionSubject.subject_id).join(SyllabusVersion, SyllabusVersion.id == SyllabusVersionSubject.syllabus_version_id).join(CurriculumPackage, CurriculumPackage.syllabus_version_id == SyllabusVersion.id).join(Subject, Subject.id == SyllabusVersionSubject.subject_id).where(SyllabusVersion.status == "published", SyllabusVersion.is_public.is_(True), Subject.type == "lab")).all())
    return topic_subject_ids | public_subject_ids | discovery_student_subject_ids(db, user) | faculty_subject_ids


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
    """Return a topic only when it belongs to one of the student's active subject enrolments."""
    topic_ids = selected_student_topic_ids(db, user)
    if topic_id not in topic_ids:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Topic is not available in your selected subjects")
    topic = db.get(Topic, topic_id)
    if topic is None:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Topic not found")
    return topic


def subject_is_accessible_for_user(db: Session, user: User, subject_id: int) -> bool:
    return subject_id in accessible_subject_ids(db, user)
