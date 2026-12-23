from enum import Enum
from typing import List, Optional
from pydantic import BaseModel


class TokenStatus(str, Enum):
    WAITING = "WAITING"
    CALLED = "CALLED"
    IN_CONSULTATION = "IN_CONSULTATION"
    SKIPPED = "SKIPPED"
    COMPLETED = "COMPLETED"
    NO_SHOW = "NO_SHOW"
    CANCELLED = "CANCELLED"


class TokenResponse(BaseModel):
    token_id: str
    token_number: int
    token_code: str
    appointment_id: str
    patient_id: str
    doctor_id: str
    queue_date: str
    queue_position: int
    status: TokenStatus
    called_at: str
    consultation_started_at: str
    consultation_ended_at: str
    estimated_wait_minutes: int
    arrived_at: str = ""
    is_estimate: bool = True
    estimate_disclaimer: str = "Estimated waiting time — subject to consultation progress and doctor availability."
    created_at: str
    updated_at: str


class QueueItemResponse(BaseModel):
    token_id: str
    token_number: int
    token_code: str
    appointment_id: str
    patient_id: str
    patient_name: str
    booking_type: str
    slot_time: str
    queue_position: int
    status: TokenStatus
    estimated_wait_minutes: int
    arrived_at: str = ""
    called_at: str
    consultation_started_at: str
    consultation_ended_at: str


class WaitingTimeDetailResponse(BaseModel):
    token_id: str
    token_code: str
    doctor_id: str
    queue_date: str
    queue_position: int
    patients_ahead: int
    consultation_duration_min: int
    remaining_current_consultation_min: int
    delay_offset_min: int
    estimated_wait_minutes: int
    doctor_availability: str
    is_estimate: bool = True
    disclaimer: str = "Estimated waiting time — not a guaranteed consultation start time."


class DoctorQueueResponse(BaseModel):
    doctor_id: str
    doctor_name: str
    queue_date: str
    availability_status: str
    consultation_duration_min: int
    active_delay_minutes: int
    current_token: Optional[QueueItemResponse] = None
    waiting_tokens: List[QueueItemResponse]
    completed_count: int
    no_show_count: int


class DeskSummaryResponse(BaseModel):
    date: str
    total_appointments: int
    checked_in_count: int
    waiting_count: int
    called_count: int
    in_consultation_count: int
    skipped_count: int
    completed_count: int
    no_show_count: int
    cancelled_count: int


class DeskAppointmentItemResponse(BaseModel):
    appointment_id: str
    patient_id: str
    patient_name: str
    patient_phone: str
    patient_email: str
    doctor_id: str
    doctor_name: str
    department_id: str
    department_name: str
    appointment_date: str
    slot_time: str
    booking_type: str
    status: str
    reason: str
    token_id: str
    token_code: str
    token_status: str
    queue_position: int
    estimated_wait_minutes: int
    arrived_at: str


class DeskQueueItemResponse(BaseModel):
    token_id: str
    token_number: int
    token_code: str
    appointment_id: str
    patient_id: str
    patient_name: str
    patient_phone: str
    doctor_id: str
    doctor_name: str
    department_id: str
    department_name: str
    queue_date: str
    slot_time: str
    booking_type: str
    appointment_status: str
    status: TokenStatus
    queue_position: int
    estimated_wait_minutes: int
    arrived_at: str
    called_at: str
    consultation_started_at: str
    consultation_ended_at: str


class ReceptionDeskResponse(BaseModel):
    summary: DeskSummaryResponse
    appointments: List[DeskAppointmentItemResponse]
    queue_items: List[DeskQueueItemResponse]
