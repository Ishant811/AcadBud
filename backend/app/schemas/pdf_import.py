from datetime import datetime
from typing import Any
from pydantic import BaseModel

class PDFImportOut(BaseModel):
    id: int
    original_filename: str
    status: str
    error_message: str | None = None
    result_summary: dict[str, Any] | None = None
    created_at: datetime
    completed_at: datetime | None = None
    model_config = {"from_attributes": True}
