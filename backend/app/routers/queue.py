from datetime import date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.security import (
    CurrentUser,
    UserRole,
    ensure_staff_or_self_patient,
    get_current_user,
    require_roles,
)
from app.dependencies import ServiceContainer, get_container
from app.schemas.queue import (
    DoctorQueueResponse,
    ReceptionDeskResponse,
    TokenResponse,
    WaitingTimeDetailResponse,
)

router = APIRouter(prefix="/api/v1/queue", tags=["OPD Queue & Tokens"])


@router.get("/desk", response_model=ReceptionDeskResponse)
def get_reception_desk(
    queue_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    department_id: Optional[str] = Query(default=None),
    doctor_id: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    target_date = queue_date or date.today().isoformat()
    return container.queue.get_desk_overview(
        queue_date=target_date,
        actor=actor,
        department_id=department_id,
        doctor_id=doctor_id,
        status_filter=status_filter,
        search=search,
    )


@router.get("/doctors/{doctor_id}", response_model=DoctorQueueResponse)
def get_doctor_queue(
    doctor_id: str,
    queue_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    actor: CurrentUser = Depends(get_current_user),
    container: ServiceContainer = Depends(get_container),
):
    if actor.role == UserRole.DOCTOR and actor.doctor_id != doctor_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Doctors can only access their own OPD queue.",
        )
    target_date = queue_date or date.today().isoformat()
    return container.queue.get_doctor_queue(doctor_id, target_date)


@router.get("/tokens/{token_id}", response_model=TokenResponse)
def get_token(
    token_id: str,
    actor: CurrentUser = Depends(get_current_user),
    container: ServiceContainer = Depends(get_container),
):
    token = container.queue.get_token(token_id)
    ensure_staff_or_self_patient(actor, token.patient_id)
    return token


@router.get("/tokens/{token_id}/waiting-time", response_model=WaitingTimeDetailResponse)
def get_token_waiting_time(
    token_id: str,
    actor: CurrentUser = Depends(get_current_user),
    container: ServiceContainer = Depends(get_container),
):
    token = container.queue.get_token(token_id)
    ensure_staff_or_self_patient(actor, token.patient_id)
    detail = container.waiting_time.get_token_waiting_detail(token_id)
    if not detail:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token not found.")
    return detail


@router.post("/doctors/{doctor_id}/call-next", response_model=TokenResponse)
def call_next_patient(
    doctor_id: str,
    queue_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    target_date = queue_date or date.today().isoformat()
    return container.queue.call_next_patient(doctor_id, target_date, actor)


@router.post("/tokens/{token_id}/start", response_model=TokenResponse)
def start_consultation(
    token_id: str,
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    return container.queue.start_consultation(token_id, actor)


@router.post("/tokens/{token_id}/complete", response_model=TokenResponse)
def complete_consultation(
    token_id: str,
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    return container.queue.complete_consultation(token_id, actor)


@router.post("/tokens/{token_id}/skip", response_model=TokenResponse)
def skip_patient(
    token_id: str,
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    return container.queue.skip_patient(token_id, actor)


@router.post("/tokens/{token_id}/recall", response_model=TokenResponse)
def recall_skipped_patient(
    token_id: str,
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    return container.queue.recall_skipped_patient(token_id, actor)


@router.post("/tokens/{token_id}/no-show", response_model=TokenResponse)
def mark_no_show(
    token_id: str,
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    return container.queue.mark_no_show(token_id, actor)
