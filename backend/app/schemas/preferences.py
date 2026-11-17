from typing import Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, EmailStr, HttpUrl, Field, field_validator


class UserPreferencesIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reading_size: Literal["standard", "large", "extra_large"] = "standard"
    motion: Literal["system", "reduced"] = "system"
    study_items_per_day: int = Field(default=2, ge=1, le=6)
    quiz_question_count: int = Field(default=10, ge=1, le=40)
    quiz_duration_minutes: int = Field(default=20, ge=0, le=180)
    inbox_default: Literal["unread", "all"] = "unread"
    show_announcement_alerts: bool = True
    show_deadline_alerts: bool = True
    assessment_duration_minutes: int = Field(default=30, ge=0, le=180)
    assessment_attempt_limit: int = Field(default=1, ge=1, le=5)
    assessment_publish_immediately: bool = False


class CollegePreferencesIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    access_requests_enabled: bool = True
    welcome_note: str = Field(default="", max_length=400)
    support_email: EmailStr | None = None
    support_url: HttpUrl | None = Field(default=None, max_length=300)

    @field_validator("support_url")
    @classmethod
    def secure_support_url(cls, value):
        if value is None:
            return None
        parsed = urlsplit(str(value))
        if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
            raise ValueError("Use an HTTPS support URL without embedded credentials")
        return value


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    full_name: str = Field(min_length=2, max_length=120)

    @field_validator("full_name")
    @classmethod
    def normalize_name(cls, value):
        name = " ".join(value.split())
        if len(name) < 2:
            raise ValueError("Enter at least two characters for your name")
        return name
