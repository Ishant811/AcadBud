"""Immutable SQLAlchemy metadata for the original nine-table ZIP schema.

This snapshot exists only to verify an existing database before it is stamped
with the initial Alembic baseline. Do not use it for application queries or new
schema changes; current models live in app.models.
"""
import sqlalchemy as sa
from sqlalchemy import MetaData, Table, Column, ForeignKey, UniqueConstraint

metadata = MetaData()

programs = Table(
    "programs", metadata,
    Column("id", sa.Integer, primary_key=True, nullable=False),
    Column("college", sa.String(100), nullable=False),
    Column("branch", sa.String(50), nullable=False),
    Column("year", sa.Integer, nullable=False),
    Column("semester", sa.Integer, nullable=False),
)
users = Table(
    "users", metadata,
    Column("id", sa.Integer, primary_key=True, nullable=False),
    Column("email", sa.String(255), nullable=False, unique=True),
    Column("password_hash", sa.String(255), nullable=False),
    Column("role", sa.String(10), nullable=False),
)
subjects = Table(
    "subjects", metadata,
    Column("id", sa.Integer, primary_key=True, nullable=False),
    Column("program_id", sa.Integer, ForeignKey("programs.id"), nullable=False),
    Column("code", sa.String(20), nullable=False, unique=True),
    Column("name", sa.String(100), nullable=False),
    Column("type", sa.String(10), nullable=False),
)
units = Table(
    "units", metadata,
    Column("id", sa.Integer, primary_key=True, nullable=False),
    Column("subject_id", sa.Integer, ForeignKey("subjects.id"), nullable=False),
    Column("number", sa.Integer, nullable=False),
    Column("title", sa.String(100), nullable=False),
)
topics = Table(
    "topics", metadata,
    Column("id", sa.Integer, primary_key=True, nullable=False),
    Column("unit_id", sa.Integer, ForeignKey("units.id"), nullable=False),
    Column("code", sa.String(30), nullable=False, unique=True),
    Column("name", sa.String(150), nullable=False),
)
questions = Table(
    "questions", metadata,
    Column("id", sa.Integer, primary_key=True, nullable=False),
    Column("topic_id", sa.Integer, ForeignKey("topics.id"), nullable=False),
    Column("exam_year", sa.Integer, nullable=False),
    Column("exam_type", sa.String(20), nullable=False),
    Column("question_no", sa.String(10), nullable=False),
    Column("question_text", sa.Text, nullable=False),
    Column("marks", sa.Integer, nullable=False),
    Column("category", sa.String(10), nullable=False),
    Column("college", sa.String(100), nullable=True),
    Column("image", sa.String(64), nullable=True),
)
deadlines = Table(
    "deadlines", metadata,
    Column("id", sa.Integer, primary_key=True, nullable=False),
    Column("type", sa.String(20), nullable=False),
    Column("title", sa.String(200), nullable=False),
    Column("subject_id", sa.Integer, ForeignKey("subjects.id"), nullable=True),
    Column("due_date", sa.Date, nullable=False),
    Column("source", sa.String(20), nullable=False),
    Column("notes", sa.Text, nullable=True),
    Column("owner_id", sa.Integer, ForeignKey("users.id"), nullable=True),
)
progress = Table(
    "progress", metadata,
    Column("id", sa.Integer, primary_key=True, nullable=False),
    Column("user_id", sa.Integer, ForeignKey("users.id"), nullable=False),
    Column("topic_id", sa.Integer, ForeignKey("topics.id"), nullable=False),
    Column("done", sa.Boolean, nullable=False),
    UniqueConstraint("user_id", "topic_id"),
)
deadline_status = Table(
    "deadline_status", metadata,
    Column("id", sa.Integer, primary_key=True, nullable=False),
    Column("deadline_id", sa.Integer, ForeignKey("deadlines.id"), nullable=False),
    Column("user_id", sa.Integer, ForeignKey("users.id"), nullable=False),
    Column("done", sa.Boolean, nullable=False),
    UniqueConstraint("deadline_id", "user_id"),
)
