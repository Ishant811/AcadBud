from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str | None = None
    role: str  # legacy display field; not an authorization source
    college_id: int | None = None
    is_platform_admin: bool = False


class RegisterIn(BaseModel):
    email: EmailStr
    # Optional at the API boundary for compatibility with older clients; the
    # current signup interface requires it for new registrations.
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    invitation_token: str | None = Field(default=None, min_length=32, max_length=256)
    captcha_token: str | None = Field(default=None, max_length=2048)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class SupabaseIdentityBootstrapIn(BaseModel):
    """Link an old account or provision a new verified Supabase identity."""
    legacy_password: SecretStr | None = Field(default=None, max_length=128)
    invitation_token: str | None = Field(default=None, min_length=32, max_length=256)
    captcha_token: str | None = Field(default=None, max_length=2048)
