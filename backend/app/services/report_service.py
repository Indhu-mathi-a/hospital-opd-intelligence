from typing import List, Optional

from app.core.security import CurrentUser, UserRole
from app.schemas.appointment import AppointmentStatus, BookingType
from app.schemas.queue import TokenStatus
from app.schemas.report import (
    DailyOpdSummaryResponse,
    DashboardAppointmentPreview,
    DashboardDoctorShiftItem,
    DashboardOverviewResponse,
    DashboardQueuePreview,
    DashboardScheduleIssueItem,
    DepartmentVolumeReportItem,
    DoctorWorkloadReportItem,
    OperationalReportResponse,
    StaffingUtilizationItem,
    WaitingTimeAnalysisResponse,
)
from app.services.common import parse_bool, parse_int, parse_iso_datetime, time_to_minutes, utc_now_iso
from app.services.hospital_service import HospitalService
from app.storage.sheets_client import BaseSheetRepository
from app.storage.sheets_schema import (
    SHEET_APPOINTMENTS,
    SHEET_DEPARTMENTS,
    SHEET_DOCTORS,
    SHEET_PATIENTS,
    SHEET_SCHEDULE_CHANGES,
    SHEET_STAFF,
    SHEET_TOKENS,
)


class ReportService:
    """Computes operational reports and analytics strictly from stored Google Sheets records."""

    def __init__(self, repo: BaseSheetRepository, hospital_service: HospitalService) -> None:
        self.repo = repo
        self.hospital = hospital_service

    def get_operational_report(self, report_date: str) -> OperationalReportResponse:
        appointments = self.repo.find_rows(SHEET_APPOINTMENTS, appointment_date=report_date)
        tokens = self.repo.find_rows(SHEET_TOKENS, queue_date=report_date)
        doctors = self.repo.get_all_records(SHEET_DOCTORS)
        departments = self.repo.get_all_records(SHEET_DEPARTMENTS)

        daily_summary = DailyOpdSummaryResponse(
            report_date=report_date,
            total_appointments=len(appointments),
            scheduled_appointments=sum(
                1 for a in appointments if a["booking_type"] == BookingType.SCHEDULED.value
            ),
            walk_in_appointments=sum(
                1 for a in appointments if a["booking_type"] == BookingType.WALK_IN.value
            ),
            completed_appointments=sum(
                1 for a in appointments if a["status"] == AppointmentStatus.COMPLETED.value
            ),
            cancelled_appointments=sum(
                1 for a in appointments if a["status"] == AppointmentStatus.CANCELLED.value
            ),
            no_show_appointments=sum(
                1 for a in appointments if a["status"] == AppointmentStatus.NO_SHOW.value
            ),
            active_waiting_count=sum(
                1 for t in tokens if t["status"] in {TokenStatus.WAITING.value, TokenStatus.CALLED.value}
            ),
        )

        doctor_workload: List[DoctorWorkloadReportItem] = []
        staffing_utilization: List[StaffingUtilizationItem] = []

        for doc in doctors:
            doc_id = doc["doctor_id"]
            doc_appts = [a for a in appointments if a["doctor_id"] == doc_id]
            doc_tokens = [t for t in tokens if t["doctor_id"] == doc_id]
            delay_min = self.hospital.get_active_delay_minutes(doc_id, report_date)
            duration_min = parse_int(doc.get("consultation_duration_min", "15"), 15)

            completed = sum(1 for a in doc_appts if a["status"] == AppointmentStatus.COMPLETED.value)
            cancelled = sum(1 for a in doc_appts if a["status"] == AppointmentStatus.CANCELLED.value)
            no_show = sum(1 for a in doc_appts if a["status"] == AppointmentStatus.NO_SHOW.value)
            waiting = sum(
                1 for t in doc_tokens if t["status"] in {TokenStatus.WAITING.value, TokenStatus.CALLED.value}
            )

            doctor_workload.append(
                DoctorWorkloadReportItem(
                    doctor_id=doc_id,
                    doctor_name=doc["full_name"],
                    department_id=doc["department_id"],
                    total_appointments=len(doc_appts),
                    completed=completed,
                    waiting=waiting,
                    cancelled=cancelled,
                    no_show=no_show,
                    total_delay_minutes=delay_min,
                )
            )

            shifts = self.hospital.get_effective_shifts_for_date(doc_id, report_date)
            shift_minutes = sum(
                max(0, time_to_minutes(s.end_time) - time_to_minutes(s.start_time))
                for s in shifts
            )
            non_cancelled = len(doc_appts) - cancelled
            booked_minutes = non_cancelled * duration_min
            completed_minutes = completed * duration_min
            utilization = round((booked_minutes / shift_minutes) * 100, 2) if shift_minutes > 0 else 0.0

            staffing_utilization.append(
                StaffingUtilizationItem(
                    doctor_id=doc_id,
                    doctor_name=doc["full_name"],
                    configured_shift_minutes=shift_minutes,
                    booked_consultation_minutes=booked_minutes,
                    completed_consultation_minutes=completed_minutes,
                    utilization_percent=utilization,
                )
            )

        department_volume: List[DepartmentVolumeReportItem] = []
        for dept in departments:
            dept_id = dept["department_id"]
            dept_appts = [a for a in appointments if a["department_id"] == dept_id]
            department_volume.append(
                DepartmentVolumeReportItem(
                    department_id=dept_id,
                    department_name=dept["name"],
                    total_appointments=len(dept_appts),
                    completed=sum(
                        1 for a in dept_appts if a["status"] == AppointmentStatus.COMPLETED.value
                    ),
                    cancelled=sum(
                        1 for a in dept_appts if a["status"] == AppointmentStatus.CANCELLED.value
                    ),
                    no_show=sum(
                        1 for a in dept_appts if a["status"] == AppointmentStatus.NO_SHOW.value
                    ),
                )
            )

        est_waits = [
            parse_int(t.get("estimated_wait_minutes", "0"), 0)
            for t in tokens
            if t["status"] != TokenStatus.CANCELLED.value
        ]
        actual_waits: List[float] = []
        for t in tokens:
            if t.get("consultation_started_at") and t.get("created_at"):
                try:
                    created = parse_iso_datetime(t["created_at"])
                    started = parse_iso_datetime(t["consultation_started_at"])
                    diff_min = max(0.0, (started - created).total_seconds() / 60.0)
                    actual_waits.append(diff_min)
                except ValueError:
                    continue

        waiting_analysis = WaitingTimeAnalysisResponse(
            report_date=report_date,
            sample_size=len(est_waits),
            avg_estimated_wait_minutes=round(sum(est_waits) / len(est_waits), 2) if est_waits else 0.0,
            max_estimated_wait_minutes=max(est_waits, default=0),
            min_estimated_wait_minutes=min(est_waits, default=0),
            avg_actual_wait_minutes=round(sum(actual_waits) / len(actual_waits), 2) if actual_waits else 0.0,
        )

        return OperationalReportResponse(
            daily_summary=daily_summary,
            doctor_workload=doctor_workload,
            department_volume=department_volume,
            waiting_time_analysis=waiting_analysis,
            staffing_utilization=staffing_utilization,
        )

    def get_dashboard_overview(
        self, target_date: str, actor: CurrentUser
    ) -> DashboardOverviewResponse:
        doctors = self.repo.get_all_records(SHEET_DOCTORS)
        departments = self.repo.get_all_records(SHEET_DEPARTMENTS)
        appointments = self.repo.find_rows(SHEET_APPOINTMENTS, appointment_date=target_date)
        tokens = self.repo.find_rows(SHEET_TOKENS, queue_date=target_date)
        patients = {p["patient_id"]: p for p in self.repo.get_all_records(SHEET_PATIENTS)}

        doctors_by_id = {d["doctor_id"]: d for d in doctors}
        depts_by_id = {dp["department_id"]: dp for dp in departments}
        tokens_by_id = {t["token_id"]: t for t in tokens}
        appts_by_id = {a["appointment_id"]: a for a in appointments}

        active_doctors = [d for d in doctors if parse_bool(d.get("is_active", "true"))]
        active_departments = [dp for dp in departments if parse_bool(dp.get("is_active", "true"))]

        doctors_on_duty_count = 0
        for doc in active_doctors:
            shifts_today = self.hospital.get_effective_shifts_for_date(doc["doctor_id"], target_date)
            leaves_today = self.hospital.get_leaves_for_date(doc["doctor_id"], target_date)
            has_full_leave = any(
                lv.start_time == "00:00" and lv.end_time == "23:59" for lv in leaves_today
            )
            if shifts_today and not has_full_leave:
                doctors_on_duty_count += 1

        is_doctor = actor.role == UserRole.DOCTOR
        scoped_doctor_id = actor.doctor_id if is_doctor else None

        if is_doctor:
            if scoped_doctor_id:
                scoped_appts = [a for a in appointments if a["doctor_id"] == scoped_doctor_id]
                scoped_tokens = [t for t in tokens if t["doctor_id"] == scoped_doctor_id]
            else:
                scoped_appts = []
                scoped_tokens = []
        else:
            scoped_appts = appointments
            scoped_tokens = tokens

        awaiting_checkin_count = sum(
            1
            for a in scoped_appts
            if a.get("status") in {AppointmentStatus.BOOKED.value, AppointmentStatus.CONFIRMED.value}
            and not tokens_by_id.get(a.get("token_id", ""), {}).get("arrived_at")
        )
        checked_in_count = sum(
            1
            for a in scoped_appts
            if a.get("status") == AppointmentStatus.CHECKED_IN.value
            or bool(tokens_by_id.get(a.get("token_id", ""), {}).get("arrived_at"))
        )
        waiting_count = sum(
            1 for t in scoped_tokens if t.get("status") == TokenStatus.WAITING.value
        )
        called_count = sum(
            1 for t in scoped_tokens if t.get("status") == TokenStatus.CALLED.value
        )
        in_consultation_count = sum(
            1 for t in scoped_tokens if t.get("status") == TokenStatus.IN_CONSULTATION.value
        )
        completed_count = sum(
            1 for t in scoped_tokens if t.get("status") == TokenStatus.COMPLETED.value
        )
        no_show_count = sum(
            1 for t in scoped_tokens if t.get("status") == TokenStatus.NO_SHOW.value
        )
        cancelled_count = sum(
            1 for a in scoped_appts if a.get("status") == AppointmentStatus.CANCELLED.value
        )

        active_wait_values = [
            parse_int(t.get("estimated_wait_minutes", "0"), 0)
            for t in scoped_tokens
            if t.get("status")
            in {TokenStatus.WAITING.value, TokenStatus.CALLED.value}
        ]
        if not active_wait_values:
            active_wait_values = [
                parse_int(t.get("estimated_wait_minutes", "0"), 0)
                for t in scoped_tokens
                if t.get("status") != TokenStatus.CANCELLED.value
            ]
        average_wait_minutes: Optional[int] = (
            round(sum(active_wait_values) / len(active_wait_values))
            if active_wait_values
            else None
        )

        def to_queue_preview(t: dict) -> DashboardQueuePreview:
            appt = appts_by_id.get(t["appointment_id"], {})
            pat = patients.get(t["patient_id"], {})
            doc = doctors_by_id.get(t["doctor_id"], {})
            dept_id = appt.get("department_id", doc.get("department_id", ""))
            dept = depts_by_id.get(dept_id, {})
            return DashboardQueuePreview(
                token_id=t["token_id"],
                token_code=t["token_code"],
                patient_name=pat.get("full_name", "Unknown Patient"),
                doctor_id=t["doctor_id"],
                doctor_name=doc.get("full_name", "Doctor"),
                department_name=dept.get("name", ""),
                slot_time=appt.get("slot_time", ""),
                status=t["status"],
                queue_position=parse_int(t.get("queue_position", "0"), 0),
                estimated_wait_minutes=parse_int(t.get("estimated_wait_minutes", "0"), 0),
                arrived_at=t.get("arrived_at", ""),
                called_at=t.get("called_at", ""),
                consultation_started_at=t.get("consultation_started_at", ""),
            )

        in_consult_tokens = [
            t for t in scoped_tokens if t.get("status") == TokenStatus.IN_CONSULTATION.value
        ]
        called_tokens = [
            t for t in scoped_tokens if t.get("status") == TokenStatus.CALLED.value
        ]
        waiting_tokens = [
            t for t in scoped_tokens if t.get("status") == TokenStatus.WAITING.value
        ]
        waiting_tokens.sort(key=lambda t: parse_int(t.get("token_number", "0"), 0))
        called_tokens.sort(key=lambda t: parse_int(t.get("token_number", "0"), 0))

        current_patient = to_queue_preview(in_consult_tokens[0]) if in_consult_tokens else None
        if called_tokens:
            next_patient = to_queue_preview(called_tokens[0])
        elif waiting_tokens:
            next_patient = to_queue_preview(waiting_tokens[0])
        else:
            next_patient = None

        ordered_active_queue = called_tokens + waiting_tokens
        waiting_queue_preview = [to_queue_preview(t) for t in ordered_active_queue[:10]]

        upcoming_rows = [
            a
            for a in scoped_appts
            if a.get("status") in {AppointmentStatus.BOOKED.value, AppointmentStatus.CONFIRMED.value}
        ]
        upcoming_rows.sort(key=lambda a: (a.get("slot_time", ""), a.get("created_at", "")))
        upcoming_appointments: List[DashboardAppointmentPreview] = []
        for a in upcoming_rows[:10]:
            pat = patients.get(a["patient_id"], {})
            doc = doctors_by_id.get(a["doctor_id"], {})
            dept = depts_by_id.get(a["department_id"], {})
            tok = tokens_by_id.get(a.get("token_id", ""), {})
            upcoming_appointments.append(
                DashboardAppointmentPreview(
                    appointment_id=a["appointment_id"],
                    patient_id=a["patient_id"],
                    patient_name=pat.get("full_name", "Unknown Patient"),
                    doctor_id=a["doctor_id"],
                    doctor_name=doc.get("full_name", "Doctor"),
                    department_name=dept.get("name", ""),
                    appointment_date=a["appointment_date"],
                    slot_time=a.get("slot_time", ""),
                    booking_type=a.get("booking_type", "SCHEDULED"),
                    status=a.get("status", ""),
                    token_id=tok.get("token_id", a.get("token_id", "")),
                    token_code=tok.get("token_code", ""),
                    token_status=tok.get("status", ""),
                    estimated_wait_minutes=parse_int(tok.get("estimated_wait_minutes", "0"), 0),
                )
            )

        active_staff_count = 0
        total_staff_count = 0
        schedule_issues: List[DashboardScheduleIssueItem] = []
        doctor_shifts: List[DashboardDoctorShiftItem] = []
        doctor_availability_status: Optional[str] = None
        doctor_delay_minutes = 0

        if actor.role == UserRole.ADMIN:
            staff_rows = self.repo.get_all_records(SHEET_STAFF)
            total_staff_count = len(staff_rows)
            active_staff_count = sum(
                1 for s in staff_rows if parse_bool(s.get("is_active", "true"))
            )
            pending_changes = self.repo.find_rows(SHEET_SCHEDULE_CHANGES, status="PENDING")
            for ch in pending_changes[:10]:
                doc = doctors_by_id.get(ch.get("doctor_id", ""), {})
                schedule_issues.append(
                    DashboardScheduleIssueItem(
                        issue_type="PENDING_SCHEDULE_CHANGE",
                        title=f"Pending schedule change for {doc.get('full_name', ch.get('doctor_id', 'Doctor'))}",
                        subtitle=f"{ch.get('start_time', '')}–{ch.get('end_time', '')} • {ch.get('reason', 'Disruption review needed')}",
                        doctor_id=ch.get("doctor_id", ""),
                        doctor_name=doc.get("full_name", "Doctor"),
                        date=ch.get("change_date", target_date),
                        severity="warning",
                    )
                )

        if actor.role in {UserRole.ADMIN, UserRole.RECEPTIONIST}:
            for doc in active_doctors:
                delay_min = self.hospital.get_active_delay_minutes(doc["doctor_id"], target_date)
                if delay_min > 0:
                    schedule_issues.append(
                        DashboardScheduleIssueItem(
                            issue_type="DOCTOR_DELAY",
                            title=f"{doc['full_name']} delayed by +{delay_min} min",
                            subtitle=f"Availability status: {doc.get('availability_status', 'DELAYED')}",
                            doctor_id=doc["doctor_id"],
                            doctor_name=doc["full_name"],
                            date=target_date,
                            severity="warning",
                        )
                    )
        elif is_doctor and scoped_doctor_id:
            doc = doctors_by_id.get(scoped_doctor_id, {})
            doctor_availability_status = doc.get("availability_status", "AVAILABLE")
            doctor_delay_minutes = self.hospital.get_active_delay_minutes(
                scoped_doctor_id, target_date
            )
            if doctor_delay_minutes > 0:
                schedule_issues.append(
                    DashboardScheduleIssueItem(
                        issue_type="DOCTOR_DELAY",
                        title=f"Reported OPD delay: +{doctor_delay_minutes} min",
                        subtitle=f"Active for {target_date}",
                        doctor_id=scoped_doctor_id,
                        doctor_name=doc.get("full_name", actor.full_name),
                        date=target_date,
                        severity="warning",
                    )
                )
            raw_shifts = self.hospital.list_shifts(doctor_id=scoped_doctor_id)
            for s in raw_shifts:
                if not s.is_active:
                    continue
                if s.is_leave and s.effective_date and s.effective_date >= target_date:
                    schedule_issues.append(
                        DashboardScheduleIssueItem(
                            issue_type="UPCOMING_LEAVE",
                            title=f"Scheduled leave on {s.effective_date}",
                            subtitle=s.leave_reason or f"{s.start_time}–{s.end_time}",
                            doctor_id=scoped_doctor_id,
                            doctor_name=doc.get("full_name", actor.full_name),
                            date=s.effective_date,
                            severity="info",
                        )
                    )
                doctor_shifts.append(
                    DashboardDoctorShiftItem(
                        shift_id=s.shift_id,
                        day_of_week=s.day_of_week,
                        start_time=s.start_time,
                        end_time=s.end_time,
                        break_start=s.break_start,
                        break_end=s.break_end,
                        effective_date=s.effective_date,
                        is_leave=s.is_leave,
                        leave_reason=s.leave_reason,
                        delay_minutes=s.delay_minutes,
                    )
                )

        return DashboardOverviewResponse(
            date=target_date,
            generated_at=utc_now_iso(),
            role=actor.role.value,
            total_appointments_today=len(scoped_appts),
            awaiting_checkin_count=awaiting_checkin_count,
            checked_in_count=checked_in_count,
            waiting_count=waiting_count,
            called_count=called_count,
            in_consultation_count=in_consultation_count,
            completed_count=completed_count,
            no_show_count=no_show_count,
            cancelled_count=cancelled_count,
            doctors_on_duty_count=doctors_on_duty_count,
            active_doctors_count=len(active_doctors),
            total_doctors_count=len(doctors),
            active_departments_count=len(active_departments),
            active_staff_count=active_staff_count,
            total_staff_count=total_staff_count,
            average_wait_minutes=average_wait_minutes,
            doctor_availability_status=doctor_availability_status,
            doctor_delay_minutes=doctor_delay_minutes,
            current_patient=current_patient,
            next_patient=next_patient,
            upcoming_appointments=upcoming_appointments,
            waiting_queue_preview=waiting_queue_preview,
            schedule_issues=schedule_issues,
            doctor_shifts=doctor_shifts,
        )
