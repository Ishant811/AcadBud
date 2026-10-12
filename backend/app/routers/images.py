"""Upload a picture for a question (diagram, circuit, graph)."""
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.core.config import MAX_IMAGE_BYTES
from app.core.deps import require_question_editor
from app.models import User
from app.schemas.question import ImageOut
from app.services.images import ImageError, image_url, save_image

router = APIRouter(prefix="/images", tags=["Images (admin)"])


@router.post("", response_model=ImageOut, status_code=201)
def upload_image(file: UploadFile = File(...), _editor: User = Depends(require_question_editor)):
    """Send the picture as multipart form data, field name `file`.

    The reply holds the file name. Send that name as `image` when you create or
    edit a question.
    """
    data = file.file.read(MAX_IMAGE_BYTES + 1)  # one byte more than allowed, to detect "too big"
    try:
        name = save_image(data)
    except ImageError as error:
        raise HTTPException(status_code=422, detail=str(error))
    return {"filename": name, "url": image_url(name)}
