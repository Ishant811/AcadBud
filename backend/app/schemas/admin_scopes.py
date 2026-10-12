from pydantic import BaseModel, ConfigDict, Field


class CollegeCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    slug: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", min_length=2, max_length=80)
    university_id: int | None = Field(default=None, gt=0)


class CollegeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    slug: str
    university_id: int | None = None


class UniversityCreate(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    slug: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", min_length=2, max_length=100)
    country: str | None = Field(default=None, max_length=80)


class UniversityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    slug: str
    country: str | None


class CohortCreate(BaseModel):
    college_id: int = Field(gt=0)
    branch: str = Field(min_length=2, max_length=50)
    admission_year: int = Field(ge=2000, le=2100)
    graduation_year: int | None = Field(default=None, ge=2000, le=2110)


class CohortOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    college_id: int
    branch: str
    admission_year: int
    graduation_year: int | None


class SemesterOfferingCreate(BaseModel):
    cohort_id: int = Field(gt=0)
    semester: int = Field(ge=1, le=12)
    academic_year: str = Field(pattern=r"^\d{4}-\d{4}$", min_length=9, max_length=9)
    is_active: bool = True


class SemesterOfferingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    cohort_id: int
    semester: int
    academic_year: str
    is_active: bool


class MembershipCreate(BaseModel):
    user_id: int = Field(gt=0)
    cohort_id: int = Field(gt=0)
    role: str = Field(default="student", pattern=r"^(student|cr)$")


class MembershipOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    cohort_id: int
    role: str
    is_active: bool


class FacultyAssignmentCreate(BaseModel):
    user_id: int = Field(gt=0)
    cohort_id: int = Field(gt=0)
    subject_id: int = Field(gt=0)


class FacultyAssignmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    cohort_id: int
    subject_id: int
    is_active: bool
