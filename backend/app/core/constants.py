"""Allowed values shared by the API, the seed scripts and the models.

Change a list here and every place that validates it follows.
"""

SUBJECT_TYPES = ("theory", "lab")

# Types of exam a question can come from
EXAM_TYPES = ("mid-sem", "end-sem", "quiz", "class-test")

# pyq      = official university (AKTU) papers. Only these count for frequency.
# practice = college-level papers from any college.
QUESTION_CATEGORIES = ("pyq", "practice")

DEADLINE_TYPES = ("assignment", "exam", "personal")

ROLES = ("student", "admin")


def pattern_of(values: tuple[str, ...]) -> str:
    """Turn ("a", "b") into the regex ^(a|b)$ used by pydantic and FastAPI."""
    return "^(" + "|".join(values) + ")$"
