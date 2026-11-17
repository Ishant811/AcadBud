"""Upload a picture for a question (diagram, circuit, graph)."""
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from sqlalchemy.orm import Session

from app.core.config import MAX_IMAGE_BYTES
from app.core.deps import require_question_editor
from app.core.database import get_db
from app.models import User
from app.schemas.question import ImageOut
from app.services.images import ImageError, ImageStorageError, ImageValidationUnavailable, image_url, save_image
from app.services.upload_limits import enforce_upload_limit

router = APIRouter(prefix="/images", tags=["Images (admin)"])


@router.post("", response_model=ImageOut, status_code=201)
def upload_image(request: Request, file: UploadFile = File(...), _editor: User = Depends(require_question_editor), db: Session = Depends(get_db)):
    """Send the picture as multipart form data, field name `file`.

    The reply holds the file name. Send that name as `image` when you create or
    edit a question.
    """
    enforce_upload_limit(db, request, _editor.id, kind="image")
    data = file.file.read(MAX_IMAGE_BYTES + 1)  # one byte more than allowed, to detect "too big"
    try:
        name = save_image(data)
    except (ImageStorageError, ImageValidationUnavailable) as error:
        raise HTTPException(status_code=503, detail=str(error))
    except ImageError as error:
        raise HTTPException(status_code=422, detail=str(error))
    return {"filename": name, "url": image_url(name)}
