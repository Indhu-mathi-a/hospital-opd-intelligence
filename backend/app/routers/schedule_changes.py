from typing import List, Optional
from fastapi import APIRouter, Depends, Query

from app.core.security import (
    CurrentUser,
    UserRole,
    ensure_admin_or_linked_doctor,
    require_roles,
)
from app.dependencies import ServiceContainer, get_container
from app.schemas.schedule import (
    ScheduleChangeResponse,
    ScheduleDisruptionRequest,
    ScheduleReviewRequest,
)

router = APIRouter(prefix="/api/v1/schedule-changes", tags=["Dynamic Schedule Changes"])


@router.post("", response_model=ScheduleChangeResponse, status_code=201)
def create_disruption_proposal(
    payload: ScheduleDisruptionRequest,
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    ensure_admin_or_linked_doctor(actor, payload.doctor_id)
    return container.schedule_changes.create_disruption_proposal(payload, actor)


@router.get("", response_model=List[ScheduleChangeResponse])
def list_schedule_changes(
    status: Optional[str] = Query(default=None),
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    return container.schedule_changes.list_schedule_changes(status_filter=status)


@router.post("/{change_id}/review", response_model=ScheduleChangeResponse)
def review_schedule_change(
    change_id: str,
    payload: ScheduleReviewRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.schedule_changes.review_schedule_change(change_id, payload, actor)
