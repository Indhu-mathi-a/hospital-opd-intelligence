from typing import List, Optional
from fastapi import APIRouter, Depends, Query

from app.core.security import (
    CurrentUser,
    UserRole,
    ensure_staff_or_self_patient,
    get_current_user,
)
from app.dependencies import ServiceContainer, get_container
from app.schemas.notification import NotificationResponse

router = APIRouter(prefix="/api/v1/notifications", tags=["Email Notifications"])


@router.get("", response_model=List[NotificationResponse])
def list_notifications(
    patient_id: Optional[str] = Query(default=None),
    appointment_id: Optional[str] = Query(default=None),
    actor: CurrentUser = Depends(get_current_user),
    container: ServiceContainer = Depends(get_container),
):
    if actor.role == UserRole.PATIENT:
        ensure_staff_or_self_patient(actor, actor.patient_id or "")
        patient_id = actor.patient_id
    return container.email.list_notifications(
        patient_id=patient_id, appointment_id=appointment_id
    )
