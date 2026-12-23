from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field


class ScheduleChangeStatus(str, Enum):
    PENDING_REVIEW = "PENDING_REVIEW"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class ScheduleDisruptionRequest(BaseModel):
    doctor_id: str
    change_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: str = Field(default="00:00", pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(default="23:59", pattern=r"^\d{2}:\d{2}$")
    reason: str = Field(min_length=2, max_length=250)


class ProposedRescheduleItem(BaseModel):
    appointment_id: str
    patient_id: str
    original_doctor_id: str
    original_date: str
    original_slot_time: str
    proposed_doctor_id: Optional[str] = None
    proposed_doctor_name: Optional[str] = None
    proposed_date: Optional[str] = None
    proposed_slot_time: Optional[str] = None
    resolution_status: str  # PROPOSED_ALTERNATIVE | NO_SLOT_FOUND


class ScheduleReviewRequest(BaseModel):
    approve: bool
    review_notes: str = Field(default="", max_length=300)
    custom_proposals: Optional[List[ProposedRescheduleItem]] = None


class ScheduleChangeResponse(BaseModel):
    change_id: str
    doctor_id: str
    change_date: str
    start_time: str
    end_time: str
    reason: str
    affected_appointment_ids: List[str]
    proposed_reschedules: List[ProposedRescheduleItem]
    status: ScheduleChangeStatus
    requested_by_id: str
    reviewed_by_id: str
    review_notes: str
    created_at: str
    updated_at: str
