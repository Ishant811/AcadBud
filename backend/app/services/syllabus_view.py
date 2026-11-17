"""Build a syllabus tree from one authorized published version, not the global catalogue."""
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    ClassMembership, College, CollegeAdminGrant, CollegeSubjectOverride,
    CollegeSyllabusSelection, CollegeTopicOverride, CollegeUnitOverride, Cohort,
    FacultyAssignment, SemesterOffering, Subject, SyllabusVersion, SyllabusVersionSubject,
    SyllabusVersionTopic, SyllabusVersionUnit, StudentStudyProfile, Topic, Unit, User,
)
from app.services.authorization import can_administer_college, is_platform_admin
from app.services.catalogue_access import discovery_student_subject_ids, selected_student_subject_ids


def _active_selection(db: Session, cohort_id: int):
    selections = db.scalars(select(CollegeSyllabusSelection).where(
        CollegeSyllabusSelection.cohort_id == cohort_id,
        CollegeSyllabusSelection.is_active.is_(True),
    ).limit(2)).all()
    if len(selections) > 1:
        raise HTTPException(status_code=409, detail="Multiple active syllabus selections exist for this cohort")
    return selections[0] if selections else None


def _resolve_selection(db: Session, user: User | None, cohort_id: int | None):
    if cohort_id is not None:
        cohort = db.get(Cohort, cohort_id)
        if cohort is None:
            raise HTTPException(status_code=404, detail="Study scope not found")
        allowed = user is not None and is_platform_admin(db, user.id)
        if user is not None and not allowed:
            allowed = can_administer_college(db, user.id, cohort.college_id)
            if not allowed:
                allowed = db.scalars(select(ClassMembership.id).where(
                    ClassMembership.user_id == user.id,
                    ClassMembership.cohort_id == cohort_id,
                    ClassMembership.is_active.is_(True),
                ).limit(1)).first() is not None
            if not allowed:
                allowed = db.scalars(select(FacultyAssignment.id).where(
                    FacultyAssignment.user_id == user.id,
                    FacultyAssignment.cohort_id == cohort_id,
                    FacultyAssignment.is_active.is_(True),
                ).limit(1)).first() is not None
            # A cohort chosen in onboarding grants read-only access to its
            # published syllabus preview, not to class-only workspace data.
            if not allowed:
                profile = db.get(StudentStudyProfile, user.id)
                allowed = profile is not None and profile.cohort_id == cohort_id
        if not allowed:
            raise HTTPException(status_code=404, detail="Study scope not found")
        return _active_selection(db, cohort_id), cohort

    if user is None or is_platform_admin(db, user.id):
        return None, None

    memberships = list(db.scalars(select(ClassMembership).where(
        ClassMembership.user_id == user.id,
        ClassMembership.is_active.is_(True),
    ).limit(2)).all())
    if memberships:
        # Membership is the access grant. Resolve it even for older accounts
        # without a study profile so they cannot fall through to the public
        # catalogue and bypass subject enrolment scope.
        if len(memberships) != 1:
            raise HTTPException(status_code=409, detail="Multiple active student scopes exist; select a valid class scope")
        cohort = db.get(Cohort, memberships[0].cohort_id)
        if cohort is None:
            raise HTTPException(status_code=404, detail="Study scope not found")
        return _active_selection(db, cohort.id), cohort

    assignments = db.scalars(select(FacultyAssignment).where(
        FacultyAssignment.user_id == user.id,
        FacultyAssignment.is_active.is_(True),
    )).all()
    cohort_ids = {assignment.cohort_id for assignment in assignments}
    if len(cohort_ids) > 1:
        raise HTTPException(status_code=400, detail="cohort_id is required when faculty has multiple active cohort scopes")
    if len(cohort_ids) == 1:
        cohort_id = next(iter(cohort_ids))
        cohort = db.get(Cohort, cohort_id)
        return _active_selection(db, cohort_id), cohort
    return None, None


def _build_versioned_tree(
    db: Session,
    subject: Subject,
    version: SyllabusVersion,
    selection: CollegeSyllabusSelection | None,
    semester: int | None = None,
) -> dict | None:
    query = select(SyllabusVersionSubject).where(
        SyllabusVersionSubject.syllabus_version_id == version.id,
        SyllabusVersionSubject.subject_id == subject.id,
    )
    if semester is not None:
        query = query.where(SyllabusVersionSubject.semester == semester)
    placements = list(db.scalars(query.order_by(SyllabusVersionSubject.semester).limit(2)).all())
    if len(placements) > 1:
        raise HTTPException(status_code=400, detail="Semester is required to resolve this subject's syllabus placement")
    version_subject = placements[0] if placements else None
    if version_subject is None:
        return None

    subject_override = None
    if selection is not None:
        subject_override = db.scalars(select(CollegeSubjectOverride).where(
            CollegeSubjectOverride.selection_id == selection.id,
            CollegeSubjectOverride.version_subject_id == version_subject.id,
        )).first()

    units = db.scalars(select(SyllabusVersionUnit).where(
        SyllabusVersionUnit.version_subject_id == version_subject.id,
    )).all()
    unit_rows = []
    for version_unit in units:
        unit = db.get(Unit, version_unit.unit_id)
        if unit is None:
            continue
        unit_override = None
        if selection is not None:
            unit_override = db.scalars(select(CollegeUnitOverride).where(
                CollegeUnitOverride.selection_id == selection.id,
                CollegeUnitOverride.version_unit_id == version_unit.id,
            )).first()
        display_number = (unit_override.position_override if unit_override and unit_override.position_override is not None else version_unit.position)
        display_title = (unit_override.title_override if unit_override and unit_override.title_override is not None else version_unit.title_override or unit.title)
        topic_rows = db.execute(
            select(SyllabusVersionTopic, Topic)
            .join(Topic, Topic.id == SyllabusVersionTopic.topic_id)
            .where(SyllabusVersionTopic.version_unit_id == version_unit.id)
        ).all()
        topics = []
        for version_topic, topic in topic_rows:
            topic_override = None
            if selection is not None:
                topic_override = db.scalars(select(CollegeTopicOverride).where(
                    CollegeTopicOverride.selection_id == selection.id,
                    CollegeTopicOverride.version_topic_id == version_topic.id,
                )).first()
                if topic_override is not None and topic_override.is_excluded:
                    continue
            display_name = (topic_override.name_override if topic_override and topic_override.name_override is not None else version_topic.name_override or topic.name)
            topics.append({"id": topic.id, "unit_id": topic.unit_id, "code": topic.code, "name": display_name,
                           "_position": topic_override.position_override if topic_override and topic_override.position_override is not None else version_topic.position})
        topics.sort(key=lambda item: (item["_position"], item["id"]))
        for topic in topics:
            topic.pop("_position", None)
        unit_rows.append({"id": unit.id, "number": display_number, "title": display_title,
                          "topics": topics, "_position": display_number})
    unit_rows.sort(key=lambda item: (item["_position"], item["id"]))
    for unit_row in unit_rows:
        unit_row.pop("_position", None)
    tree = {
        "id": subject.id,
        "program_id": subject.program_id,
        "code": (subject_override.code_override if subject_override and subject_override.code_override is not None else version_subject.code_override or subject.code),
        "name": (subject_override.name_override if subject_override and subject_override.name_override is not None else version_subject.name_override or subject.name),
        "type": (subject_override.type_override if subject_override and subject_override.type_override is not None else version_subject.type_override or subject.type),
        "semester": version_subject.semester,
        "credits": version_subject.credits,
        "choice_group": version_subject.choice_group,
        "choice_option": version_subject.choice_option,
        "units": unit_rows,
    }
    from app.services.curriculum_packages import enrich_subject
    return enrich_subject(db, version.id, tree)


def get_authorized_subject_syllabus(
    db: Session,
    subject_id: int,
    user: User | None,
    cohort_id: int | None = None,
    semester: int | None = None,
) -> dict | None:
    subject = db.get(Subject, subject_id)
    if subject is None:
        return None
    if user is not None and is_platform_admin(db, user.id) and cohort_id is None:
        # Imported editions retain source metadata even in the private admin preview.
        from app.models import CurriculumPackage
        imported_version = db.scalar(select(SyllabusVersion).join(SyllabusVersionSubject, SyllabusVersionSubject.syllabus_version_id == SyllabusVersion.id).join(CurriculumPackage, CurriculumPackage.syllabus_version_id == SyllabusVersion.id).where(SyllabusVersionSubject.subject_id == subject.id).order_by(SyllabusVersion.id.desc()).limit(1))
        if imported_version is not None:
            return _build_versioned_tree(db, subject, imported_version, None, semester)
        # Platform admins may inspect canonical authoring data, including drafts.
        from app.schemas.subject import SubjectSyllabusOut
        return SubjectSyllabusOut.model_validate(subject).model_dump()

    selection, cohort = _resolve_selection(db, user, cohort_id)
    # Once a request resolves to a cohort scope, a missing published syllabus
    # must not fall through to an unrelated public version.
    if cohort is not None and selection is None:
        return None
    if selection is not None:
        if user is not None and not is_platform_admin(db, user.id):
            member = db.scalars(select(ClassMembership.id).where(
                ClassMembership.user_id == user.id,
                ClassMembership.cohort_id == selection.cohort_id,
                ClassMembership.is_active.is_(True),
            ).limit(1)).first() is not None
            college_admin = cohort is not None and can_administer_college(db, user.id, cohort.college_id)
            faculty_subject = db.scalars(select(FacultyAssignment.id).where(
                FacultyAssignment.user_id == user.id,
                FacultyAssignment.cohort_id == selection.cohort_id,
                FacultyAssignment.subject_id == subject_id,
                FacultyAssignment.is_active.is_(True),
            ).limit(1)).first() is not None
            profile = db.get(StudentStudyProfile, user.id)
            student_preview = profile is not None and profile.cohort_id == selection.cohort_id
            if not (member or college_admin or faculty_subject or student_preview):
                return None
            # A current student may open only a subject they explicitly selected
            # for the current SemesterOffering. Even where one canonical subject
            # has placements in both semesters, a query parameter cannot expose
            # the other semester's placement.
            student_context = None
            preview_context = None
            if member and not (college_admin or faculty_subject):
                from app.services.catalogue_access import get_student_subject_context
                student_context = get_student_subject_context(db, user, require_membership=True)
                if student_context is None or student_context["cohort"].id != selection.cohort_id:
                    return None
                if semester is not None and semester != student_context["semester"]:
                    return None
                if subject_id not in selected_student_subject_ids(db, user):
                    return None
            elif student_preview and not member and not (college_admin or faculty_subject):
                from app.services.catalogue_access import get_student_subject_context
                preview_context = get_student_subject_context(db, user, require_membership=False)
                if preview_context is None or preview_context["cohort"].id != selection.cohort_id:
                    return None
                if semester is not None and semester != preview_context["semester"]:
                    return None
                if subject_id not in discovery_student_subject_ids(db, user):
                    return None
        else:
            student_context = None
            preview_context = None
        version = db.get(SyllabusVersion, selection.syllabus_version_id)
        if version is None or version.status != "published":
            raise HTTPException(status_code=409, detail="Selected syllabus version is not published")
        resolved_semester = semester
        if user is not None and not is_platform_admin(db, user.id):
            if student_context is not None:
                resolved_semester = student_context["semester"]
            elif preview_context is not None:
                resolved_semester = preview_context["semester"]
        if resolved_semester is None:
            active_offerings = list(db.scalars(select(SemesterOffering.semester).where(
                SemesterOffering.cohort_id == selection.cohort_id,
                SemesterOffering.is_active.is_(True),
            ).limit(2)).all())
            if len(active_offerings) == 1:
                resolved_semester = active_offerings[0]
        tree = _build_versioned_tree(db, subject, version, selection, resolved_semester)
        if tree is not None:
            return tree
        if cohort_id is not None:
            return None

    # Anonymous/public fallback is one explicitly public published version, not
    # a union of topics from unrelated versions.
    public_version = db.scalars(
        select(SyllabusVersion)
        .join(SyllabusVersionSubject, SyllabusVersionSubject.syllabus_version_id == SyllabusVersion.id)
        .where(
            SyllabusVersion.status == "published",
            SyllabusVersion.is_public.is_(True),
            SyllabusVersionSubject.subject_id == subject_id,
        )
        .order_by(SyllabusVersion.academic_year.desc(), SyllabusVersion.id.desc())
        .limit(1)
    ).first()
    if public_version is None:
        return None
    return _build_versioned_tree(db, subject, public_version, None, semester)
