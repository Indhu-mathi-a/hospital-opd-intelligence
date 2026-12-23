from typing import List, Optional
from pydantic import BaseModel


class DashboardAppointmentPreview(BaseModel):
    appointment_id: str
    patient_id: str
    patient_name: str
    doctor_id: str
    doctor_name: str
    department_name: str
    appointment_date: str
    slot_time: str
    booking_type: str
    status: str
    token_id: str
    token_code: str
    token_status: str
    estimated_wait_minutes: int


class DashboardQueuePreview(BaseModel):
    token_id: str
    token_code: str
    patient_name: str
    doctor_id: str
    doctor_name: str
    department_name: str
    slot_time: str
    status: str
    queue_position: int
    estimated_wait_minutes: int
    arrived_at: str
    called_at: str
    consultation_started_at: str


class DashboardScheduleIssueItem(BaseModel):
    issue_type: str
    title: str
    subtitle: str
    doctor_id: str
    doctor_name: str
    date: str
    severity: str


class DashboardDoctorShiftItem(BaseModel):
    shift_id: str
    day_of_week: str
    start_time: str
    end_time: str
    break_start: str
    break_end: str
    effective_date: str
    is_leave: bool
    leave_reason: str
    delay_minutes: int


class DashboardOverviewResponse(BaseModel):
    date: str
    generated_at: str
    role: str
    total_appointments_today: int
    awaiting_checkin_count: int
    checked_in_count: int
    waiting_count: int
    called_count: int
    in_consultation_count: int
    completed_count: int
    no_show_count: int
    cancelled_count: int
    doctors_on_duty_count: int
    active_doctors_count: int
    total_doctors_count: int
    active_departments_count: int
    active_staff_count: int
    total_staff_count: int
    average_wait_minutes: Optional[int] = None
    doctor_availability_status: Optional[str] = None
    doctor_delay_minutes: int = 0
    current_patient: Optional[DashboardQueuePreview] = None
    next_patient: Optional[DashboardQueuePreview] = None
    upcoming_appointments: List[DashboardAppointmentPreview]
    waiting_queue_preview: List[DashboardQueuePreview]
    schedule_issues: List[DashboardScheduleIssueItem]
    doctor_shifts: List[DashboardDoctorShiftItem]


class DailyOpdSummaryResponse(BaseModel):
    report_date: str
    total_appointments: int
    scheduled_appointments: int
    walk_in_appointments: int
    completed_appointments: int
    cancelled_appointments: int
    no_show_appointments: int
    active_waiting_count: int


class DoctorWorkloadReportItem(BaseModel):
    doctor_id: str
    doctor_name: str
    department_id: str
    total_appointments: int
    completed: int
    waiting: int
    cancelled: int
    no_show: int
    total_delay_minutes: int


class DepartmentVolumeReportItem(BaseModel):
    department_id: str
    department_name: str
    total_appointments: int
    completed: int
    cancelled: int
    no_show: int


class WaitingTimeAnalysisResponse(BaseModel):
    report_date: str
    sample_size: int
    avg_estimated_wait_minutes: float
    max_estimated_wait_minutes: int
    min_estimated_wait_minutes: int
    avg_actual_wait_minutes: float


class StaffingUtilizationItem(BaseModel):
    doctor_id: str
    doctor_name: str
    configured_shift_minutes: int
    booked_consultation_minutes: int
    completed_consultation_minutes: int
    utilization_percent: float


class OperationalReportResponse(BaseModel):
    daily_summary: DailyOpdSummaryResponse
    doctor_workload: List[DoctorWorkloadReportItem]
    department_volume: List[DepartmentVolumeReportItem]
    waiting_time_analysis: WaitingTimeAnalysisResponse
    staffing_utilization: List[StaffingUtilizationItem]
