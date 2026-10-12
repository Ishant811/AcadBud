from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin
from app.models import Program, User
from app.schemas.program import ProgramCreate, ProgramOut

router = APIRouter(prefix="/programs", tags=["Programs"])


@router.get("", response_model=list[ProgramOut])
def list_programs(db: Session = Depends(get_db)):
    return db.scalars(select(Program).order_by(Program.id)).all()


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
    db.commit()
    db.refresh(program)
    return program
