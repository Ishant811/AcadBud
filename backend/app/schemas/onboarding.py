from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator


class InvitationCreate(BaseModel):
    email: EmailStr
    role: Literal['student', 'cr', 'faculty'] = 'student'
    cohort_id: int = Field(gt=0)
    subject_id: int | None = Field(default=None, gt=0)
    expires_in_days: int = Field(default=7, ge=1, le=30)
    account_upgrade: bool = False

    @model_validator(mode='after')
    def faculty_requires_subject(self):
        if self.account_upgrade and (self.role != 'student' or self.subject_id is not None):
            raise ValueError('Account upgrades do not assign a role or subject')
        if self.role == 'faculty' and self.subject_id is None:
            raise ValueError('subject_id is required for faculty invitations')
        if self.role != 'faculty' and self.subject_id is not None:
            raise ValueError('subject_id is only valid for faculty invitations')
        return self


class InvitationCreated(BaseModel):
    id: int
    email: str
    role: str
    cohort_id: int
    subject_id: int | None
    expires_at: datetime
    invitation_token: str
    account_upgrade: bool = False
    delivery_note: str = 'Copy this token into your invitation message. It is shown only once; email delivery is not configured.'
    delivery_status: Literal['disabled', 'accepted', 'unconfirmed', 'skipped'] = 'disabled'


class InvitationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    role: str
    cohort_id: int
    subject_id: int | None
    expires_at: datetime
    used_at: datetime | None
    revoked_at: datetime | None
