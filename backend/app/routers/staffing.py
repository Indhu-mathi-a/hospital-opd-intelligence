from datetime import date
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.security import (
    CurrentUser,
    UserRole,
    ensure_admin_or_linked_doctor,
    require_roles,
)
from app.dependencies import ServiceContainer, get_container
from app.schemas.hospital import (
    DelayHistoryItem,
    DelayReportRequest,
    DoctorAvailabilityUpdateRequest,
    DoctorResponse,
    DoctorWorkloadItem,
    LeaveBatchResponse,
    ShiftCreateRequest,
    ShiftLeaveRequest,
    ShiftResponse,
    ShiftUpdateRequest,
)
from app.storage.sheets_schema import SHEET_SHIFTS

router = APIRouter(prefix="/api/v1/staffing", tags=["Doctor Staffing & Availability"])


@router.post("/shifts", response_model=ShiftResponse, status_code=201)
def create_shift(
    payload: ShiftCreateRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.hospital.create_shift(payload, actor)


@router.patch("/shifts/{shift_id}", response_model=ShiftResponse)
def update_shift(
    shift_id: str,
    payload: ShiftUpdateRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.hospital.update_shift(shift_id, payload, actor)


@router.get("/shifts", response_model=List[ShiftResponse])
def list_shifts(
    doctor_id: Optional[str] = Query(default=None),
    container: ServiceContainer = Depends(get_container),
):
    return container.hospital.list_shifts(doctor_id=doctor_id)


@router.post("/leaves", response_model=LeaveBatchResponse, status_code=201)
def record_leave(
    payload: ShiftLeaveRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN, UserRole.DOCTOR)),
    container: ServiceContainer = Depends(get_container),
):
    ensure_admin_or_linked_doctor(actor, payload.doctor_id)
    return container.schedule_changes.record_leave_range_and_detect_overlaps(payload, actor)


@router.post("/leaves/{shift_id}/cancel", response_model=ShiftResponse)
def cancel_leave(
    shift_id: str,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN, UserRole.DOCTOR)),
    container: ServiceContainer = Depends(get_container),
):
    existing = container.repo.get_by_id(SHEET_SHIFTS, shift_id)
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Leave record not found.")
    ensure_admin_or_linked_doctor(actor, existing["doctor_id"])
    return container.hospital.cancel_leave(shift_id, actor)


@router.patch("/doctors/{doctor_id}/availability", response_model=DoctorResponse)
def update_doctor_availability(
    doctor_id: str,
    payload: DoctorAvailabilityUpdateRequest,
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    ensure_admin_or_linked_doctor(actor, doctor_id)
    updated = container.hospital.update_doctor_availability(
        doctor_id, payload.availability_status, actor
    )
    container.waiting_time.recalculate_doctor_queue(doctor_id, date.today().isoformat())
    return updated


@router.post("/delays", response_model=ShiftResponse)
def report_consultation_delay(
    payload: DelayReportRequest,
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    ensure_admin_or_linked_doctor(actor, payload.doctor_id)
    updated = container.hospital.report_delay(payload, actor)
    container.waiting_time.recalculate_doctor_queue(payload.doctor_id, payload.queue_date)
    return updated


@router.get("/delays", response_model=List[DelayHistoryItem])
def list_delay_history(
    doctor_id: Optional[str] = Query(default=None),
    queue_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    if actor.role == UserRole.DOCTOR and doctor_id and doctor_id != actor.doctor_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Doctors can only view delay history for their own profile.",
        )
    if actor.role == UserRole.DOCTOR and not doctor_id:
        doctor_id = actor.doctor_id
    return container.hospital.list_delay_history(doctor_id=doctor_id, queue_date=queue_date)


@router.get("/workload", response_model=List[DoctorWorkloadItem])
def get_doctor_workload(
    target_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    return container.hospital.get_doctor_workload(target_date or date.today().isoformat())
