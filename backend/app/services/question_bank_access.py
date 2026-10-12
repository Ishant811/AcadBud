from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import QuestionBankContributor
from app.services.authorization import is_platform_admin


def can_manage_question_bank(db: Session, user_id: int) -> bool:
    if is_platform_admin(db, user_id):
        return True
    grant = db.scalars(
        select(QuestionBankContributor).where(
            QuestionBankContributor.user_id == user_id,
            QuestionBankContributor.is_active.is_(True),
        )
    ).first()
    return grant is not None
