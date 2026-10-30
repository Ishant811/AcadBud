from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import User
from app.schemas.dashboard import DashboardOut
from app.services.dashboard import build_dashboard
from app.services.catalogue_access import selected_student_topic_ids

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("", response_model=DashboardOut)
def get_dashboard(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Home screen data: progress per subject and your next 5 deadlines."""
    topic_ids = selected_student_topic_ids(db, user)
    return build_dashboard(db, user.id, topic_ids=topic_ids)
