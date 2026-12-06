from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from sqlalchemy import inspect, text
from fastapi.staticfiles import StaticFiles

from app.core import config
from app.core.config import CORS_ORIGINS, SUPABASE_STORAGE_CONFIGURED, UPLOAD_DIR, get_secret_key
from app.core.database import Base, check_migration_state, check_schema, engine
from app.core.http_security import secure_responses
from app.core.request_boundary import RequestBoundaryMiddleware
from app import models  # noqa: F401  (register every table with metadata)
from app.routers import search
from app.routers import (
    auth,
    beta,
    announcements,
    audit_logs,
    admin_scopes,
    ai,
    pdf_imports,
    dashboard,
    deadlines,
    images,
    learning_tools,
    me,
    notifications,
    onboarding,
    programs,
    progress,
    questions,
    paper_bank,
    subjects,
    topics,
    units,
    syllabus_versions,
    quizzes,
    revision,
    classroom,
    flashcards,
    preferences,
    account_security,
)

STATIC_DIR = Path(__file__).resolve().parent / "static"


@asynccontextmanager
async def lifespan(app: FastAPI):
    if config.APP_ENV == "production":
        from app.core.logging_policy import configure_logging
        configure_logging()
    if config.AUTH_MODE in {"legacy", "hybrid"}:
        get_secret_key()  # refuse to start with a missing or weak legacy signing key
    # Vercel's filesystem is ephemeral/read-only outside temporary paths. Refuse
    # to start with local-only uploads on Vercel rather than silently losing files.
    import os
    if os.getenv("VERCEL") and not SUPABASE_STORAGE_CONFIGURED:
        raise RuntimeError(
            "Supabase Storage is required on Vercel. Set SUPABASE_URL, "
            "SUPABASE_SERVICE_ROLE_KEY and SUPABASE_STORAGE_BUCKET."
        )
    # Schema is managed exclusively by Alembic. The app must never create or
    # mutate tables during startup, including local development and tests.
    inspector = inspect(engine)
    missing_tables = [table.name for table in Base.metadata.sorted_tables if not inspector.has_table(table.name)]
    if missing_tables:
        raise RuntimeError(
            "Database schema is not initialized. From backend/, run `alembic upgrade head`. "
            f"Missing tables: {missing_tables}"
        )
    check_schema(engine)  # fail clearly when the database is behind the models
    check_migration_state(engine)  # require an explicit Alembic revision at the current head
    yield


DOCS_ENABLED = config.APP_ENV != "production"

app = FastAPI(
    title="AcadBud",
    lifespan=lifespan,
    docs_url="/docs" if DOCS_ENABLED else None,
    redoc_url="/redoc" if DOCS_ENABLED else None,
    openapi_url="/openapi.json" if DOCS_ENABLED else None,
)
app.add_middleware(RequestBoundaryMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def safe_validation_errors(_request, exc):
    # Validation failures must not echo passwords, OTPs or bearer values back
    # through debug input/context fields. The UI uses locations and messages.
    return JSONResponse(status_code=422, content={"detail": [{"loc": list(error["loc"]), "msg": error["msg"], "type": error["type"]} for error in exc.errors()]})


app.middleware("http")(secure_responses)

app.include_router(programs.router)
app.include_router(preferences.router)
app.include_router(account_security.router)
app.include_router(ai.router)
app.include_router(pdf_imports.router)
app.include_router(pdf_imports.admin_router)
app.include_router(me.router)
app.include_router(onboarding.router)
app.include_router(onboarding.admin_router)
app.include_router(announcements.router)
app.include_router(audit_logs.router)
app.include_router(admin_scopes.router)
app.include_router(notifications.router)
app.include_router(subjects.router)
app.include_router(subjects.admin_router)
app.include_router(units.router)
app.include_router(topics.router)
app.include_router(search.router)
app.include_router(syllabus_versions.router)
app.include_router(auth.router)
app.include_router(beta.router)
app.include_router(beta.admin_router)
app.include_router(progress.router)
app.include_router(deadlines.router)
app.include_router(dashboard.router)
app.include_router(questions.router)
app.include_router(paper_bank.router)
app.include_router(images.router)
app.include_router(learning_tools.router)
app.include_router(quizzes.router)
app.include_router(revision.router)
app.include_router(classroom.router)
app.include_router(flashcards.router)

if not SUPABASE_STORAGE_CONFIGURED:
    # Persistent only on local/dev hosts with a durable filesystem. Cloud uploads
    # should use Supabase Storage, configured with SUPABASE_* environment vars.
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


@app.get("/health")
def health():
    """Readiness probe: return healthy only when the configured database responds."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    return {"status": "ok", "database": "connected"}


@app.get("/", include_in_schema=False)
def home():
    return FileResponse(STATIC_DIR / "index.html")
