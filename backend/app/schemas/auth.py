from typing import Optional
from pydantic import BaseModel, EmailStr, Field

from app.core.security import UserRole


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)


class PatientRegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=20)
    date_of_birth: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    gender: str = Field(min_length=1, max_length=32)
    address: str = Field(default="", max_length=300)
    password: str = Field(min_length=6, max_length=128)


class StaffCreateRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    role: UserRole
    password: str = Field(min_length=6, max_length=128)
    doctor_id: Optional[str] = None


class StaffUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    email: Optional[EmailStr] = None
    doctor_id: Optional[str] = None
    password: Optional[str] = Field(default=None, min_length=6, max_length=128)


class StaffStatusUpdateRequest(BaseModel):
    is_active: bool


class StaffResponse(BaseModel):
    staff_id: str
    full_name: str
    email: EmailStr
    role: UserRole
    doctor_id: Optional[str] = None
    is_active: bool
    created_at: str
    updated_at: str


class TokenAuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: UserRole
    user_id: str
    full_name: str
    email: EmailStr
    doctor_id: Optional[str] = None
    patient_id: Optional[str] = None


class UserMeResponse(BaseModel):
    user_id: str
    email: EmailStr
    full_name: str
    role: UserRole
    doctor_id: Optional[str] = None
    patient_id: Optional[str] = None
