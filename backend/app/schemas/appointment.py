from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


class BookingType(str, Enum):
    SCHEDULED = "SCHEDULED"
    WALK_IN = "WALK_IN"


class AppointmentStatus(str, Enum):
    BOOKED = "BOOKED"
    CONFIRMED = "CONFIRMED"
    CHECKED_IN = "CHECKED_IN"
    IN_CONSULTATION = "IN_CONSULTATION"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"
    RESCHEDULED = "RESCHEDULED"
    NO_SHOW = "NO_SHOW"


class SlotResponse(BaseModel):
    slot_time: str
    available: bool
    reason: Optional[str] = None


class AppointmentCreateRequest(BaseModel):
    patient_id: Optional[str] = None
    doctor_id: str
    department_id: str
    appointment_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    slot_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    reason: str = Field(default="", max_length=300)


class WalkInCreateRequest(BaseModel):
    patient_id: str
    doctor_id: str
    department_id: str
    appointment_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    slot_time: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    reason: str = Field(default="Walk-in OPD consultation", max_length=300)


class AppointmentCheckInRequest(BaseModel):
    check_in_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class AppointmentRescheduleRequest(BaseModel):
    new_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    new_slot_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    new_doctor_id: Optional[str] = None


class AppointmentCancelRequest(BaseModel):
    reason: str = Field(default="Cancelled by request", max_length=250)


class AppointmentResponse(BaseModel):
    appointment_id: str
    patient_id: str
    doctor_id: str
    department_id: str
    appointment_date: str
    slot_time: str
    booking_type: BookingType
    status: AppointmentStatus
    reason: str
    token_id: str
    token_code: Optional[str] = None
    estimated_wait_minutes: Optional[int] = None
    booked_by_role: str
    booked_by_id: str
    created_at: str
    updated_at: str
