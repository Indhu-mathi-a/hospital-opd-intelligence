from typing import List, Optional
from fastapi import APIRouter, Depends, Query

from app.core.security import CurrentUser, UserRole, require_roles
from app.dependencies import ServiceContainer, get_container
from app.schemas.auth import (
    StaffCreateRequest,
    StaffResponse,
    StaffStatusUpdateRequest,
    StaffUpdateRequest,
)
from app.schemas.hospital import (
    DepartmentCreateRequest,
    DepartmentResponse,
    DepartmentUpdateRequest,
    DoctorCreateRequest,
    DoctorResponse,
    DoctorUpdateRequest,
)

router = APIRouter(prefix="/api/v1/admin", tags=["Hospital Administration"])


@router.post("/staff", response_model=StaffResponse, status_code=201)
def create_staff_account(
    payload: StaffCreateRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.auth.create_staff_account(payload, actor)


@router.get("/staff", response_model=List[StaffResponse])
def list_staff_accounts(
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.auth.list_staff()


@router.patch("/staff/{staff_id}", response_model=StaffResponse)
def update_staff_account(
    staff_id: str,
    payload: StaffUpdateRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.auth.update_staff_account(staff_id, payload, actor)


@router.patch("/staff/{staff_id}/status", response_model=StaffResponse)
def update_staff_status(
    staff_id: str,
    payload: StaffStatusUpdateRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.auth.set_staff_active_status(staff_id, payload.is_active, actor)


@router.post("/departments", response_model=DepartmentResponse, status_code=201)
def create_department(
    payload: DepartmentCreateRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.hospital.create_department(payload, actor)


@router.patch("/departments/{department_id}", response_model=DepartmentResponse)
def update_department(
    department_id: str,
    payload: DepartmentUpdateRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.hospital.update_department(department_id, payload, actor)


@router.get("/departments", response_model=List[DepartmentResponse])
def list_departments_public(
    active_only: bool = Query(default=True),
    container: ServiceContainer = Depends(get_container),
):
    return container.hospital.list_departments(active_only=active_only)


@router.post("/doctors", response_model=DoctorResponse, status_code=201)
def create_doctor(
    payload: DoctorCreateRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.hospital.create_doctor(payload, actor)


@router.patch("/doctors/{doctor_id}", response_model=DoctorResponse)
def update_doctor(
    doctor_id: str,
    payload: DoctorUpdateRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.hospital.update_doctor(doctor_id, payload, actor)


@router.get("/doctors", response_model=List[DoctorResponse])
def list_doctors_public(
    department_id: Optional[str] = Query(default=None),
    active_only: bool = Query(default=True),
    container: ServiceContainer = Depends(get_container),
):
    return container.hospital.list_doctors(department_id=department_id, active_only=active_only)


@router.get("/audit-logs")
def list_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    actor: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    container: ServiceContainer = Depends(get_container),
):
    return container.audit.list_logs(limit=limit)
