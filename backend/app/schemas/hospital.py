from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


class AvailabilityStatus(str, Enum):
    AVAILABLE = "AVAILABLE"
    IN_CONSULTATION = "IN_CONSULTATION"
    DELAYED = "DELAYED"
    ON_BREAK = "ON_BREAK"
    UNAVAILABLE = "UNAVAILABLE"


class DepartmentCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: str = Field(default="", max_length=300)


class DepartmentUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    description: Optional[str] = Field(default=None, max_length=300)
    is_active: Optional[bool] = None


class DepartmentResponse(BaseModel):
    department_id: str
    name: str
    description: str
    is_active: bool
    created_at: str
    updated_at: str


class DoctorCreateRequest(BaseModel):
    department_id: str
    full_name: str = Field(min_length=2, max_length=120)
    specialization: str = Field(min_length=2, max_length=120)
    consultation_duration_min: int = Field(default=15, ge=5, le=120)
    staff_id: Optional[str] = None


class DoctorUpdateRequest(BaseModel):
    department_id: Optional[str] = None
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    specialization: Optional[str] = Field(default=None, min_length=2, max_length=120)
    consultation_duration_min: Optional[int] = Field(default=None, ge=5, le=120)
    is_active: Optional[bool] = None


class DoctorAvailabilityUpdateRequest(BaseModel):
    availability_status: AvailabilityStatus


class DoctorResponse(BaseModel):
    doctor_id: str
    staff_id: Optional[str] = None
    department_id: str
    full_name: str
    specialization: str
    consultation_duration_min: int
    availability_status: AvailabilityStatus
    is_active: bool
    created_at: str
    updated_at: str


class ShiftCreateRequest(BaseModel):
    doctor_id: str
    day_of_week: str = Field(
        pattern=r"^(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY)$"
    )
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    effective_date: str = Field(default="", pattern=r"^(\d{4}-\d{2}-\d{2})?$")
    break_start: str = Field(default="", pattern=r"^(\d{2}:\d{2})?$")
    break_end: str = Field(default="", pattern=r"^(\d{2}:\d{2})?$")


class ShiftUpdateRequest(BaseModel):
    day_of_week: Optional[str] = Field(
        default=None,
        pattern=r"^(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY)$",
    )
    start_time: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    end_time: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    effective_date: Optional[str] = Field(default=None, pattern=r"^(\d{4}-\d{2}-\d{2})?$")
    break_start: Optional[str] = Field(default=None, pattern=r"^(\d{2}:\d{2})?$")
    break_end: Optional[str] = Field(default=None, pattern=r"^(\d{2}:\d{2})?$")
    is_active: Optional[bool] = None


class ShiftLeaveRequest(BaseModel):
    doctor_id: str
    leave_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    leave_end_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: str = Field(default="00:00", pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(default="23:59", pattern=r"^\d{2}:\d{2}$")
    leave_reason: str = Field(min_length=2, max_length=250)


class DelayReportRequest(BaseModel):
    doctor_id: str
    queue_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    delay_minutes: int = Field(ge=0, le=360)
    reason: str = Field(default="", max_length=250)


class ShiftResponse(BaseModel):
    shift_id: str
    doctor_id: str
    day_of_week: str
    start_time: str
    end_time: str
    effective_date: str
    break_start: str = ""
    break_end: str = ""
    is_leave: bool
    leave_reason: str
    delay_minutes: int
    is_active: bool
    created_at: str
    updated_at: str


class LeaveBatchResponse(BaseModel):
    leaves: list[ShiftResponse]
    affected_appointment_count: int
    schedule_change_ids: list[str]


class DelayHistoryItem(BaseModel):
    audit_id: str
    doctor_id: str
    doctor_name: str
    queue_date: str
    delay_minutes: int
    reason: str
    resolved: bool
    actor_id: str
    actor_role: str
    created_at: str


class DoctorWorkloadItem(BaseModel):
    doctor_id: str
    doctor_name: str
    department_id: str
    availability_status: str
    total_appointments: int
    waiting_count: int
    in_consultation_count: int
    completed_count: int
    no_show_count: int
    cancelled_count: int
    estimated_total_queue_minutes: int
