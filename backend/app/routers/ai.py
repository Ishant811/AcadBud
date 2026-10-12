from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import User
from app.schemas.ai import AITaskRequest, AITaskResponse
from app.services.ai import run_ai_task

router = APIRouter(prefix="/ai", tags=["AI study assistant"])

@router.post("/task", response_model=AITaskResponse)
def create_ai_task(body: AITaskRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return run_ai_task(db, user, body.task, body.content, body.level)
