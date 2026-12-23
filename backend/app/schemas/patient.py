from typing import Optional
from pydantic import BaseModel, EmailStr, Field


class PatientCreateByStaffRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=20)
    date_of_birth: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    gender: str = Field(min_length=1, max_length=32)
    address: str = Field(default="", max_length=300)
    password: Optional[str] = Field(default=None, min_length=6, max_length=128)


class PatientUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, min_length=7, max_length=20)
    date_of_birth: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    gender: Optional[str] = Field(default=None, min_length=1, max_length=32)
    address: Optional[str] = Field(default=None, max_length=300)


class PatientResponse(BaseModel):
    patient_id: str
    full_name: str
    email: EmailStr
    phone: str
    date_of_birth: str
    gender: str
    address: str
    is_active: bool
    created_at: str
    updated_at: str


class DuplicatePatientCandidate(BaseModel):
    patient_id: str
    full_name: str
    email: str
    phone: str
    date_of_birth: str
    match_reason: str
