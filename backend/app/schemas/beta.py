from datetime import datetime
from typing import Literal
from pydantic import BaseModel, EmailStr, Field, ConfigDict


class BetaAccessRequestIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    cohort_id: int = Field(gt=0)
    note: str | None = Field(default=None, max_length=1000)
    captcha_token: str | None = Field(default=None, max_length=2048)


class RegistrationPolicyOut(BaseModel):
    registration_mode: Literal["invite_only", "approval_required", "open"]
    access_requests_enabled: bool = True
    beta_label: str = "AcadBud Beta"


class RegistrationPolicyIn(BaseModel):
    registration_mode: Literal["invite_only", "approval_required", "open"]


class BetaAccessRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    full_name: str
    email: str
    cohort_id: int
    note: str | None
    status: str
    created_at: datetime
    reviewed_at: datetime | None
    review_note: str | None
    invitation_id: int | None = None


class BetaAccessDecisionIn(BaseModel):
    decision: Literal["approved", "rejected"]
    note: str | None = Field(default=None, max_length=1000)
    captcha_token: str | None = Field(default=None, max_length=2048)


class BlockedEmailDomainIn(BaseModel):
    domain: str = Field(min_length=3, max_length=253, pattern=r"^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$")
    reason: str | None = Field(default=None, max_length=500)


class BlockedEmailDomainStatusIn(BaseModel):
    is_active: bool


class BlockedEmailDomainOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    domain: str
    reason: str | None
    is_active: bool
    created_at: datetime
