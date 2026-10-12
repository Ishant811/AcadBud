from datetime import datetime

from pydantic import BaseModel, ConfigDict


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    body: str
    entity_type: str | None
    entity_id: int | None
    channel: str
    delivery_status: str
    created_at: datetime
    read_at: datetime | None
    sent_at: datetime | None
