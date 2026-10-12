FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN groupadd --system acadbud && useradd --system --gid acadbud --home-dir /var/lib/acadbud acadbud \
    && mkdir -p /var/lib/acadbud/private_pdf_imports /app/uploads \
    && chown -R acadbud:acadbud /var/lib/acadbud /app/uploads

COPY requirements.txt ./requirements.txt
RUN python -m pip install --upgrade pip \
    && pip install -r requirements.txt

COPY alembic.ini ./alembic.ini
COPY alembic ./alembic
COPY app ./app
COPY scripts ./scripts

USER acadbud
EXPOSE 8000

# Override command for the worker with:
# python -m scripts.process_pdf_imports
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
