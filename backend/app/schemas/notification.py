from enum import Enum
from pydantic import BaseModel


class NotificationStatus(str, Enum):
    PENDING = "PENDING"
    SENT = "SENT"
    FAILED = "FAILED"


class NotificationResponse(BaseModel):
    notification_id: str
    recipient_email: str
    recipient_type: str
    patient_id: str
    appointment_id: str
    event_type: str
    subject: str
    body_preview: str
    status: NotificationStatus
    error_message: str
    sent_at: str
    created_at: str
