from fastapi import APIRouter, Depends

from app.core.security import CurrentUser, get_current_user
from app.dependencies import ServiceContainer, get_container
from app.schemas.auth import (
    LoginRequest,
    PatientRegisterRequest,
    TokenAuthResponse,
    UserMeResponse,
)

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


@router.post("/patient/register", response_model=TokenAuthResponse, status_code=201)
def register_patient(
    payload: PatientRegisterRequest,
    container: ServiceContainer = Depends(get_container),
):
    return container.auth.register_patient(payload)


@router.post("/patient/login", response_model=TokenAuthResponse)
def login_patient(
    payload: LoginRequest,
    container: ServiceContainer = Depends(get_container),
):
    return container.auth.login_patient(payload)


@router.post("/staff/login", response_model=TokenAuthResponse)
def login_staff(
    payload: LoginRequest,
    container: ServiceContainer = Depends(get_container),
):
    return container.auth.login_staff(payload)


@router.get("/me", response_model=UserMeResponse)
def get_me(current_user: CurrentUser = Depends(get_current_user)):
    return UserMeResponse(
        user_id=current_user.user_id,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        doctor_id=current_user.doctor_id,
        patient_id=current_user.patient_id,
    )
