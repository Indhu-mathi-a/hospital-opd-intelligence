from typing import List, Optional
from fastapi import APIRouter, Depends, Query

from app.core.security import (
    CurrentUser,
    UserRole,
    ensure_staff_or_self_patient,
    get_current_user,
    require_roles,
)
from app.dependencies import ServiceContainer, get_container
from app.schemas.appointment import AppointmentResponse
from app.schemas.patient import (
    DuplicatePatientCandidate,
    PatientCreateByStaffRequest,
    PatientResponse,
    PatientUpdateRequest,
)

router = APIRouter(prefix="/api/v1/patients", tags=["Patients"])


@router.post("", response_model=PatientResponse, status_code=201)
def create_patient_by_staff(
    payload: PatientCreateByStaffRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST)),
    container: ServiceContainer = Depends(get_container),
):
    return container.patients.create_patient_by_staff(payload, actor)


@router.get("/duplicates", response_model=List[DuplicatePatientCandidate])
def check_duplicate_patient(
    email: Optional[str] = Query(default=None),
    phone: Optional[str] = Query(default=None),
    full_name: Optional[str] = Query(default=None),
    date_of_birth: Optional[str] = Query(default=None),
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST)),
    container: ServiceContainer = Depends(get_container),
):
    return container.patients.find_duplicates(
        email=email, phone=phone, full_name=full_name, date_of_birth=date_of_birth
    )


@router.get("", response_model=List[PatientResponse])
def search_patients(
    query: str = Query(default=""),
    actor: CurrentUser = Depends(
        require_roles(UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR)
    ),
    container: ServiceContainer = Depends(get_container),
):
    return container.patients.search_patients(query=query)


@router.get("/{patient_id}", response_model=PatientResponse)
def get_patient(
    patient_id: str,
    actor: CurrentUser = Depends(get_current_user),
    container: ServiceContainer = Depends(get_container),
):
    ensure_staff_or_self_patient(actor, patient_id)
    return container.patients.get_patient(patient_id)


@router.patch("/{patient_id}", response_model=PatientResponse)
def update_patient(
    patient_id: str,
    payload: PatientUpdateRequest,
    actor: CurrentUser = Depends(get_current_user),
    container: ServiceContainer = Depends(get_container),
):
    ensure_staff_or_self_patient(actor, patient_id)
    return container.patients.update_patient(patient_id, payload, actor)


@router.get("/{patient_id}/appointments", response_model=List[AppointmentResponse])
def get_patient_appointment_history(
    patient_id: str,
    actor: CurrentUser = Depends(get_current_user),
    container: ServiceContainer = Depends(get_container),
):
    ensure_staff_or_self_patient(actor, patient_id)
    return container.appointments.list_appointments(patient_id=patient_id)
