from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.security import CurrentUser, UserRole, get_current_user, require_roles
from app.dependencies import ServiceContainer, get_container
from app.schemas.appointment import (
    AppointmentCancelRequest,
    AppointmentCheckInRequest,
    AppointmentCreateRequest,
    AppointmentRescheduleRequest,
    AppointmentResponse,
    SlotResponse,
    WalkInCreateRequest,
)

router = APIRouter(prefix="/api/v1/appointments", tags=["Appointments"])


@router.get("/slots", response_model=List[SlotResponse])
def get_available_slots(
    doctor_id: str = Query(...),
    appointment_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    container: ServiceContainer = Depends(get_container),
):
    return container.appointments.get_available_slots(doctor_id, appointment_date)


@router.post("", response_model=AppointmentResponse, status_code=201)
def book_appointment(
    payload: AppointmentCreateRequest,
    actor: CurrentUser = Depends(
        require_roles(UserRole.PATIENT, UserRole.RECEPTIONIST, UserRole.ADMIN)
    ),
    container: ServiceContainer = Depends(get_container),
):
    return container.appointments.book_appointment(payload, actor)


@router.post("/walk-in", response_model=AppointmentResponse, status_code=201)
def register_walk_in(
    payload: WalkInCreateRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.RECEPTIONIST, UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.appointments.register_walk_in(payload, actor)


@router.get("", response_model=List[AppointmentResponse])
def list_appointments(
    patient_id: Optional[str] = Query(default=None),
    doctor_id: Optional[str] = Query(default=None),
    appointment_date: Optional[str] = Query(default=None),
    actor: CurrentUser = Depends(get_current_user),
    container: ServiceContainer = Depends(get_container),
):
    if actor.role == UserRole.PATIENT:
        patient_id = actor.patient_id
    elif actor.role == UserRole.DOCTOR and doctor_id and doctor_id != actor.doctor_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Doctors can only filter appointments for their own profile.",
        )
    elif actor.role == UserRole.DOCTOR and not doctor_id:
        doctor_id = actor.doctor_id
    return container.appointments.list_appointments(
        patient_id=patient_id,
        doctor_id=doctor_id,
        appointment_date=appointment_date,
    )


@router.post("/{appointment_id}/cancel", response_model=AppointmentResponse)
def cancel_appointment(
    appointment_id: str,
    payload: AppointmentCancelRequest,
    actor: CurrentUser = Depends(
        require_roles(UserRole.PATIENT, UserRole.RECEPTIONIST, UserRole.ADMIN)
    ),
    container: ServiceContainer = Depends(get_container),
):
    return container.appointments.cancel_appointment(appointment_id, payload.reason, actor)


@router.post("/{appointment_id}/reschedule", response_model=AppointmentResponse)
def reschedule_appointment(
    appointment_id: str,
    payload: AppointmentRescheduleRequest,
    actor: CurrentUser = Depends(
        require_roles(UserRole.PATIENT, UserRole.RECEPTIONIST, UserRole.ADMIN)
    ),
    container: ServiceContainer = Depends(get_container),
):
    return container.appointments.reschedule_appointment(appointment_id, payload, actor)


@router.post("/{appointment_id}/check-in", response_model=AppointmentResponse)
def check_in_appointment(
    appointment_id: str,
    payload: Optional[AppointmentCheckInRequest] = None,
    actor: CurrentUser = Depends(require_roles(UserRole.RECEPTIONIST, UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    check_in_date = payload.check_in_date if payload else None
    return container.appointments.check_in_appointment(appointment_id, check_in_date, actor)
