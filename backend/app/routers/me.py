from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, is_platform_admin
from app.models import ClassMembership, College, CollegeAdminGrant, Cohort, CohortAccessRequest, FacultyAssignment, SemesterOffering, StudentStudyProfile, Subject, University, User
from app.services.question_bank_access import can_manage_question_bank

router = APIRouter(prefix="/me", tags=["My Context"])


def _classes(db: Session, user_id: int) -> list[dict]:
    rows = db.execute(
        select(ClassMembership, Cohort, College)
        .join(Cohort, ClassMembership.cohort_id == Cohort.id)
        .join(College, Cohort.college_id == College.id)
        .where(ClassMembership.user_id == user_id, ClassMembership.is_active.is_(True))
        .order_by(Cohort.admission_year.desc(), Cohort.branch)
    ).all()
    result = []
    for membership, cohort, college in rows:
        semesters = db.scalars(select(SemesterOffering).where(
            SemesterOffering.cohort_id == cohort.id,
            SemesterOffering.is_active.is_(True),
        ).order_by(SemesterOffering.semester)).all()
        result.append({
            "membership_id": membership.id,
            "role": membership.role,
            "cohort_id": cohort.id,
            "branch": cohort.branch,
            "admission_year": cohort.admission_year,
            "graduation_year": cohort.graduation_year,
            "college_id": college.id,
            "college_name": college.name,
            "active_semesters": [
                {"id": offering.id, "semester": offering.semester, "academic_year": offering.academic_year}
                for offering in semesters
            ],
        })
    return result


def _assignments(db: Session, user_id: int) -> list[dict]:
    rows = db.execute(
        select(FacultyAssignment, Cohort, College, Subject)
        .join(Cohort, FacultyAssignment.cohort_id == Cohort.id)
        .join(College, Cohort.college_id == College.id)
        .join(Subject, FacultyAssignment.subject_id == Subject.id)
        .where(FacultyAssignment.user_id == user_id, FacultyAssignment.is_active.is_(True))
        .order_by(Cohort.admission_year.desc(), Subject.code)
    ).all()
    return [{
        "assignment_id": assignment.id,
        "cohort_id": cohort.id,
        "college_id": college.id,
        "college_name": college.name,
        "branch": cohort.branch,
        "admission_year": cohort.admission_year,
        "subject_id": subject.id,
        "subject_code": subject.code,
        "subject_name": subject.name,
    } for assignment, cohort, college, subject in rows]


@router.get("/context")
def my_context(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    college = db.get(College, user.college_id) if user.college_id is not None else None
    profile = db.get(StudentStudyProfile, user.id)
    selected_college = db.get(College, profile.college_id) if profile and profile.college_id else None
    selected_university = db.get(University, profile.university_id) if profile and profile.university_id else None
    selected_cohort = db.get(Cohort, profile.cohort_id) if profile and profile.cohort_id else None
    access_request = db.scalars(select(CohortAccessRequest).where(
        CohortAccessRequest.user_id == user.id,
    ).order_by(CohortAccessRequest.created_at.desc(), CohortAccessRequest.id.desc())).first()
    admin_grants = list(db.execute(
        select(CollegeAdminGrant, College)
        .join(College, College.id == CollegeAdminGrant.college_id)
        .where(CollegeAdminGrant.user_id == user.id)
        .order_by(College.name)
    ).all())
    return {
        "user": {"id": user.id, "email": user.email, "college_id": user.college_id},
        "college": {"id": college.id, "name": college.name, "slug": college.slug} if college else None,
        "student_selection": {
            "university_id": profile.university_id,
            "university_name": selected_university.name if selected_university else None,
            "college_id": profile.college_id,
            "college_name": selected_college.name if selected_college else None,
            "cohort_id": profile.cohort_id,
            "branch": selected_cohort.branch if selected_cohort else None,
            "admission_year": selected_cohort.admission_year if selected_cohort else None,
            "semester": profile.semester,
            "setup_complete": profile.setup_complete,
            "access_request_status": access_request.status if access_request else None,
        } if profile else None,
        "is_platform_admin": is_platform_admin(db, user.id),
        "is_college_admin": bool(admin_grants),
        "college_admin_grants": [{"college_id": grant.college_id, "college_name": college_row.name, "granted_by_user_id": grant.granted_by_user_id, "created_at": grant.created_at} for grant, college_row in admin_grants],
        "can_manage_question_bank": can_manage_question_bank(db, user.id),
        "classes": _classes(db, user.id),
        "faculty_assignments": _assignments(db, user.id),
    }


@router.get("/classes")
def my_classes(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _classes(db, user.id)


@router.get("/assignments")
def my_assignments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _assignments(db, user.id)
