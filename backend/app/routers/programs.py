from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_optional_current_user
from app.core.deps import require_admin
from app.models import AuditEvent, Program, Subject, User
from app.services.catalogue_access import accessible_subject_ids
from app.schemas.program import ProgramCreate, ProgramOut

router = APIRouter(prefix="/programs", tags=["Programs"])


@router.get("", response_model=list[ProgramOut])
def list_programs(user: User | None = Depends(get_optional_current_user), db: Session = Depends(get_db)):
    subject_ids = accessible_subject_ids(db, user)
    if not subject_ids:
        return []
    program_ids = db.scalars(select(Subject.program_id).where(Subject.id.in_(subject_ids)).distinct()).all()
    if not program_ids:
        return []
    return db.scalars(select(Program).where(Program.id.in_(program_ids)).order_by(Program.id)).all()


@router.post("", response_model=ProgramOut, status_code=201)
def create_program(
    body: ProgramCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    program = Program(
        college=body.college,
        branch=body.branch,
        year=body.year,
        semester=body.semester,
    )
    db.add(program)
    db.flush()
    # Keep the audit record in the same transaction as the program write.
    db.add(AuditEvent(
        actor_user_id=_admin.id,
        college_id=_admin.college_id,
        action="program.created",
        resource_type="program",
        resource_id=str(program.id),
        event_data={
            "college": program.college,
            "branch": program.branch,
            "year": program.year,
            "semester": program.semester,
        },
    ))
    db.commit()
    db.refresh(program)
    return program
