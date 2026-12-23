from datetime import date
import json
from typing import List, Optional
from fastapi import HTTPException, status

from app.core.locks import concurrency_manager
from app.core.security import CurrentUser
from app.schemas.hospital import (
    AvailabilityStatus,
    DelayHistoryItem,
    DelayReportRequest,
    DepartmentCreateRequest,
    DepartmentResponse,
    DepartmentUpdateRequest,
    DoctorCreateRequest,
    DoctorResponse,
    DoctorUpdateRequest,
    DoctorWorkloadItem,
    ShiftCreateRequest,
    ShiftLeaveRequest,
    ShiftResponse,
    ShiftUpdateRequest,
)
from app.services.audit_service import AuditService
from app.services.common import (
    day_of_week_from_date,
    new_id,
    parse_bool,
    parse_int,
    time_to_minutes,
    utc_now_iso,
)
from app.storage.sheets_client import BaseSheetRepository
from app.storage.sheets_schema import (
    SHEET_APPOINTMENTS,
    SHEET_AUDIT_LOG,
    SHEET_DEPARTMENTS,
    SHEET_DOCTORS,
    SHEET_SHIFTS,
    SHEET_STAFF,
    SHEET_TOKENS,
)


class HospitalService:
    """Manages hospital departments, doctor profiles, shifts, leaves, delays, and workload."""

    def __init__(self, repo: BaseSheetRepository, audit: AuditService) -> None:
        self.repo = repo
        self.audit = audit

    # --- Departments ---

    def create_department(
        self, payload: DepartmentCreateRequest, actor: CurrentUser
    ) -> DepartmentResponse:
        normalized_name = payload.name.strip()
        with concurrency_manager.acquire("departments:write"):
            existing = self.repo.get_all_records(SHEET_DEPARTMENTS)
            if any(d["name"].strip().lower() == normalized_name.lower() for d in existing):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Department '{normalized_name}' already exists.",
                )
            now = utc_now_iso()
            dept_id = new_id("dep")
            row = self.repo.append_row(
                SHEET_DEPARTMENTS,
                {
                    "department_id": dept_id,
                    "name": normalized_name,
                    "description": payload.description.strip(),
                    "is_active": "true",
                    "created_at": now,
                    "updated_at": now,
                },
            )
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="CREATE_DEPARTMENT",
            entity_type="DEPARTMENT",
            entity_id=dept_id,
            details={"name": normalized_name},
        )
        return self._to_dept_response(row)

    def update_department(
        self, department_id: str, payload: DepartmentUpdateRequest, actor: CurrentUser
    ) -> DepartmentResponse:
        existing = self.repo.get_by_id(SHEET_DEPARTMENTS, department_id)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found.")
        updates = {"updated_at": utc_now_iso()}
        if payload.name is not None:
            updates["name"] = payload.name.strip()
        if payload.description is not None:
            updates["description"] = payload.description.strip()
        if payload.is_active is not None:
            updates["is_active"] = "true" if payload.is_active else "false"
        updated = self.repo.update_row_by_key(
            SHEET_DEPARTMENTS, "department_id", department_id, updates
        )
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="UPDATE_DEPARTMENT",
            entity_type="DEPARTMENT",
            entity_id=department_id,
            details=updates,
        )
        return self._to_dept_response(updated)

    def list_departments(self, active_only: bool = False) -> List[DepartmentResponse]:
        rows = self.repo.get_all_records(SHEET_DEPARTMENTS)
        if active_only:
            rows = [r for r in rows if parse_bool(r.get("is_active", "true"))]
        return [self._to_dept_response(r) for r in rows]

    # --- Doctors ---

    def create_doctor(self, payload: DoctorCreateRequest, actor: CurrentUser) -> DoctorResponse:
        dept = self.repo.get_by_id(SHEET_DEPARTMENTS, payload.department_id)
        if not dept:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found.")
        if not parse_bool(dept.get("is_active", "true")):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot assign a new doctor to an inactive department.",
            )

        if payload.staff_id:
            staff = self.repo.get_by_id(SHEET_STAFF, payload.staff_id)
            if not staff:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Staff account not found.")

        normalized_name = payload.full_name.strip()
        with concurrency_manager.acquire("doctors:write"):
            existing_docs = self.repo.get_all_records(SHEET_DOCTORS)
            if any(
                d.get("department_id") == payload.department_id
                and d.get("full_name", "").strip().lower() == normalized_name.lower()
                for d in existing_docs
            ):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Doctor '{normalized_name}' already exists in this department.",
                )

            now = utc_now_iso()
            doctor_id = new_id("doc")
            row = self.repo.append_row(
                SHEET_DOCTORS,
                {
                    "doctor_id": doctor_id,
                    "staff_id": payload.staff_id or "",
                    "department_id": payload.department_id,
                    "full_name": normalized_name,
                    "specialization": payload.specialization.strip(),
                    "consultation_duration_min": str(payload.consultation_duration_min),
                    "availability_status": AvailabilityStatus.AVAILABLE.value,
                    "is_active": "true",
                    "created_at": now,
                    "updated_at": now,
                },
            )
        if payload.staff_id:
            self.repo.update_row_by_key(
                SHEET_STAFF,
                "staff_id",
                payload.staff_id,
                {"doctor_id": doctor_id, "updated_at": now},
            )
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="CREATE_DOCTOR",
            entity_type="DOCTOR",
            entity_id=doctor_id,
            details={"full_name": payload.full_name, "department_id": payload.department_id},
        )
        return self._to_doctor_response(row)

    def update_doctor(
        self, doctor_id: str, payload: DoctorUpdateRequest, actor: CurrentUser
    ) -> DoctorResponse:
        existing = self.repo.get_by_id(SHEET_DOCTORS, doctor_id)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")
        updates = {"updated_at": utc_now_iso()}
        if payload.department_id is not None:
            dept = self.repo.get_by_id(SHEET_DEPARTMENTS, payload.department_id)
            if not dept:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found.")
            updates["department_id"] = payload.department_id
        if payload.full_name is not None:
            updates["full_name"] = payload.full_name.strip()
        if payload.specialization is not None:
            updates["specialization"] = payload.specialization.strip()
        if payload.consultation_duration_min is not None:
            updates["consultation_duration_min"] = str(payload.consultation_duration_min)
        if payload.is_active is not None:
            updates["is_active"] = "true" if payload.is_active else "false"
        updated = self.repo.update_row_by_key(SHEET_DOCTORS, "doctor_id", doctor_id, updates)
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="UPDATE_DOCTOR",
            entity_type="DOCTOR",
            entity_id=doctor_id,
            details=updates,
        )
        return self._to_doctor_response(updated)

    def update_doctor_availability(
        self,
        doctor_id: str,
        availability_status: AvailabilityStatus,
        actor: CurrentUser,
    ) -> DoctorResponse:
        existing = self.repo.get_by_id(SHEET_DOCTORS, doctor_id)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")
        updated = self.repo.update_row_by_key(
            SHEET_DOCTORS,
            "doctor_id",
            doctor_id,
            {
                "availability_status": availability_status.value,
                "updated_at": utc_now_iso(),
            },
        )
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="UPDATE_DOCTOR_AVAILABILITY",
            entity_type="DOCTOR",
            entity_id=doctor_id,
            details={"availability_status": availability_status.value},
        )
        return self._to_doctor_response(updated)

    def list_doctors(
        self, department_id: Optional[str] = None, active_only: bool = False
    ) -> List[DoctorResponse]:
        rows = self.repo.get_all_records(SHEET_DOCTORS)
        if department_id:
            rows = [r for r in rows if r.get("department_id") == department_id]
        if active_only:
            rows = [r for r in rows if parse_bool(r.get("is_active", "true"))]
        return [self._to_doctor_response(r) for r in rows]

    def get_doctor(self, doctor_id: str) -> DoctorResponse:
        row = self.repo.get_by_id(SHEET_DOCTORS, doctor_id)
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")
        return self._to_doctor_response(row)

    # --- Shifts, Leaves, Delay & Conflict Detection ---

    @staticmethod
    def _validate_shift_times(
        start_time: str,
        end_time: str,
        break_start: str = "",
        break_end: str = "",
    ) -> None:
        start_min = time_to_minutes(start_time)
        end_min = time_to_minutes(end_time)
        if start_min >= end_min:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Shift start_time must be earlier than end_time.",
            )
        b_start_str = (break_start or "").strip()
        b_end_str = (break_end or "").strip()
        if bool(b_start_str) != bool(b_end_str):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Both break_start and break_end must be provided together.",
            )
        if b_start_str and b_end_str:
            b_start = time_to_minutes(b_start_str)
            b_end = time_to_minutes(b_end_str)
            if b_start >= b_end or b_start <= start_min or b_end >= end_min:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Break window must lie strictly inside shift start_time and end_time.",
                )

    @staticmethod
    def _validate_optional_date(date_str: str) -> None:
        if date_str:
            try:
                date.fromisoformat(date_str)
            except ValueError as exc:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid calendar date. Expected YYYY-MM-DD.",
                ) from exc

    def _assert_no_shift_overlap(
        self,
        *,
        doctor_id: str,
        day_of_week: str,
        effective_date: str,
        start_time: str,
        end_time: str,
        exclude_shift_id: str = "",
    ) -> None:
        start_min = time_to_minutes(start_time)
        end_min = time_to_minutes(end_time)
        existing_shifts = self.repo.find_rows(SHEET_SHIFTS, doctor_id=doctor_id)
        for s in existing_shifts:
            if s.get("shift_id") == exclude_shift_id:
                continue
            if not parse_bool(s.get("is_active", "true")) or parse_bool(s.get("is_leave", "false")):
                continue
            if s.get("day_of_week") != day_of_week:
                continue
            if (s.get("effective_date") or "") != (effective_date or ""):
                continue
            s_start = time_to_minutes(s["start_time"])
            s_end = time_to_minutes(s["end_time"])
            if start_min < s_end and end_min > s_start:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Schedule conflict detected with existing shift {s['shift_id']} "
                        f"({s['start_time']} - {s['end_time']} on {s['day_of_week']})."
                    ),
                )

    def create_shift(self, payload: ShiftCreateRequest, actor: CurrentUser) -> ShiftResponse:
        doc = self.repo.get_by_id(SHEET_DOCTORS, payload.doctor_id)
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")
        if not parse_bool(doc.get("is_active", "true")):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot create shifts for an inactive doctor.",
            )

        self._validate_optional_date(payload.effective_date)
        self._validate_shift_times(
            payload.start_time, payload.end_time, payload.break_start, payload.break_end
        )

        with concurrency_manager.acquire(f"shifts:{payload.doctor_id}"):
            self._assert_no_shift_overlap(
                doctor_id=payload.doctor_id,
                day_of_week=payload.day_of_week,
                effective_date=payload.effective_date,
                start_time=payload.start_time,
                end_time=payload.end_time,
            )

            now = utc_now_iso()
            shift_id = new_id("shf")
            row = self.repo.append_row(
                SHEET_SHIFTS,
                {
                    "shift_id": shift_id,
                    "doctor_id": payload.doctor_id,
                    "day_of_week": payload.day_of_week,
                    "start_time": payload.start_time,
                    "end_time": payload.end_time,
                    "effective_date": payload.effective_date,
                    "is_leave": "false",
                    "leave_reason": "",
                    "delay_minutes": "0",
                    "is_active": "true",
                    "created_at": now,
                    "updated_at": now,
                    "break_start": payload.break_start.strip(),
                    "break_end": payload.break_end.strip(),
                },
            )
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="CREATE_SHIFT",
            entity_type="SHIFT",
            entity_id=shift_id,
            details={"doctor_id": payload.doctor_id, "day": payload.day_of_week},
        )
        return self._to_shift_response(row)

    def update_shift(
        self, shift_id: str, payload: ShiftUpdateRequest, actor: CurrentUser
    ) -> ShiftResponse:
        existing = self.repo.get_by_id(SHEET_SHIFTS, shift_id)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shift not found.")
        if parse_bool(existing.get("is_leave", "false")):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Leave records cannot be edited as regular shifts.",
            )

        doctor_id = existing["doctor_id"]
        next_day = payload.day_of_week if payload.day_of_week is not None else existing["day_of_week"]
        next_start = payload.start_time if payload.start_time is not None else existing["start_time"]
        next_end = payload.end_time if payload.end_time is not None else existing["end_time"]
        next_eff = (
            payload.effective_date
            if payload.effective_date is not None
            else existing.get("effective_date", "")
        )
        next_b_start = (
            payload.break_start
            if payload.break_start is not None
            else existing.get("break_start", "")
        )
        next_b_end = (
            payload.break_end
            if payload.break_end is not None
            else existing.get("break_end", "")
        )
        next_active = (
            payload.is_active
            if payload.is_active is not None
            else parse_bool(existing.get("is_active", "true"))
        )

        if next_active:
            doc = self.repo.get_by_id(SHEET_DOCTORS, doctor_id)
            if not doc or not parse_bool(doc.get("is_active", "true")):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot activate shift for an inactive doctor.",
                )

        self._validate_optional_date(next_eff)
        self._validate_shift_times(next_start, next_end, next_b_start, next_b_end)

        with concurrency_manager.acquire(f"shifts:{doctor_id}"):
            if next_active:
                self._assert_no_shift_overlap(
                    doctor_id=doctor_id,
                    day_of_week=next_day,
                    effective_date=next_eff,
                    start_time=next_start,
                    end_time=next_end,
                    exclude_shift_id=shift_id,
                )

            updated = self.repo.update_row_by_key(
                SHEET_SHIFTS,
                "shift_id",
                shift_id,
                {
                    "day_of_week": next_day,
                    "start_time": next_start,
                    "end_time": next_end,
                    "effective_date": next_eff,
                    "break_start": next_b_start.strip(),
                    "break_end": next_b_end.strip(),
                    "is_active": "true" if next_active else "false",
                    "updated_at": utc_now_iso(),
                },
            )

        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="UPDATE_SHIFT",
            entity_type="SHIFT",
            entity_id=shift_id,
            details={"doctor_id": doctor_id, "is_active": next_active},
        )
        return self._to_shift_response(updated)

    def record_leave(self, payload: ShiftLeaveRequest, actor: CurrentUser) -> ShiftResponse:
        doc = self.repo.get_by_id(SHEET_DOCTORS, payload.doctor_id)
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")
        if not parse_bool(doc.get("is_active", "true")):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot record leave for an inactive doctor.",
            )
        self._validate_optional_date(payload.leave_date)
        start_min = time_to_minutes(payload.start_time)
        end_min = time_to_minutes(payload.end_time)
        if start_min >= end_min:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Leave start_time must be earlier than end_time.",
            )

        now = utc_now_iso()
        shift_id = new_id("shf")
        row = self.repo.append_row(
            SHEET_SHIFTS,
            {
                "shift_id": shift_id,
                "doctor_id": payload.doctor_id,
                "day_of_week": day_of_week_from_date(payload.leave_date),
                "start_time": payload.start_time,
                "end_time": payload.end_time,
                "effective_date": payload.leave_date,
                "is_leave": "true",
                "leave_reason": payload.leave_reason.strip(),
                "delay_minutes": "0",
                "is_active": "true",
                "created_at": now,
                "updated_at": now,
                "break_start": "",
                "break_end": "",
            },
        )
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="RECORD_DOCTOR_LEAVE",
            entity_type="SHIFT",
            entity_id=shift_id,
            details={"doctor_id": payload.doctor_id, "leave_date": payload.leave_date},
        )
        return self._to_shift_response(row)

    def cancel_leave(self, shift_id: str, actor: CurrentUser) -> ShiftResponse:
        existing = self.repo.get_by_id(SHEET_SHIFTS, shift_id)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Leave record not found.")
        if not parse_bool(existing.get("is_leave", "false")):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Specified record is not a leave entry.",
            )
        if not parse_bool(existing.get("is_active", "true")):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Leave record is already cancelled.",
            )

        now = utc_now_iso()
        updated = self.repo.update_row_by_key(
            SHEET_SHIFTS,
            "shift_id",
            shift_id,
            {"is_active": "false", "updated_at": now},
        )

        # If doctor is currently marked UNAVAILABLE and no active leave remains for today, restore AVAILABLE
        doctor_id = existing["doctor_id"]
        today_iso = date.today().isoformat()
        doc = self.repo.get_by_id(SHEET_DOCTORS, doctor_id)
        if (
            doc
            and doc.get("availability_status") == AvailabilityStatus.UNAVAILABLE.value
            and existing.get("effective_date") == today_iso
            and len(self.get_leaves_for_date(doctor_id, today_iso)) == 0
        ):
            self.repo.update_row_by_key(
                SHEET_DOCTORS,
                "doctor_id",
                doctor_id,
                {"availability_status": AvailabilityStatus.AVAILABLE.value, "updated_at": now},
            )

        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="CANCEL_DOCTOR_LEAVE",
            entity_type="SHIFT",
            entity_id=shift_id,
            details={"doctor_id": doctor_id, "leave_date": existing.get("effective_date", "")},
        )
        return self._to_shift_response(updated)

    def report_delay(self, payload: DelayReportRequest, actor: CurrentUser) -> ShiftResponse:
        self._validate_optional_date(payload.queue_date)
        doc = self.repo.get_by_id(SHEET_DOCTORS, payload.doctor_id)
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")

        shifts = self.get_effective_shifts_for_date(payload.doctor_id, payload.queue_date)
        if not shifts:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No active shift found for this doctor on the specified date.",
            )
        now = utc_now_iso()
        updated_rows = []
        with concurrency_manager.acquire(f"shifts:{payload.doctor_id}"):
            for s in shifts:
                updated_rows.append(
                    self.repo.update_row_by_key(
                        SHEET_SHIFTS,
                        "shift_id",
                        s.shift_id,
                        {
                            "delay_minutes": str(payload.delay_minutes),
                            "updated_at": now,
                        },
                    )
                )
        new_status = (
            AvailabilityStatus.DELAYED.value
            if payload.delay_minutes > 0
            else AvailabilityStatus.AVAILABLE.value
        )
        self.repo.update_row_by_key(
            SHEET_DOCTORS,
            "doctor_id",
            payload.doctor_id,
            {"availability_status": new_status, "updated_at": now},
        )
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="REPORT_DOCTOR_DELAY",
            entity_type="DOCTOR",
            entity_id=payload.doctor_id,
            details={
                "doctor_id": payload.doctor_id,
                "doctor_name": doc["full_name"],
                "queue_date": payload.queue_date,
                "delay_minutes": payload.delay_minutes,
                "reason": payload.reason.strip(),
                "resolved": payload.delay_minutes == 0,
                "updated_shift_ids": [s.shift_id for s in shifts],
            },
        )
        return self._to_shift_response(updated_rows[0])

    def list_delay_history(
        self,
        *,
        doctor_id: Optional[str] = None,
        queue_date: Optional[str] = None,
    ) -> List[DelayHistoryItem]:
        logs = self.repo.find_rows(SHEET_AUDIT_LOG, action="REPORT_DOCTOR_DELAY")
        docs_by_id = {d["doctor_id"]: d["full_name"] for d in self.repo.get_all_records(SHEET_DOCTORS)}
        items: List[DelayHistoryItem] = []
        for row in logs:
            try:
                details = json.loads(row.get("details_json") or "{}")
            except json.JSONDecodeError:
                details = {}
            row_doc_id = details.get("doctor_id") or row.get("entity_id", "")
            row_date = details.get("queue_date", "")
            if doctor_id and row_doc_id != doctor_id:
                continue
            if queue_date and row_date != queue_date:
                continue
            delay_min = parse_int(str(details.get("delay_minutes", 0)), 0)
            items.append(
                DelayHistoryItem(
                    audit_id=row["audit_id"],
                    doctor_id=row_doc_id,
                    doctor_name=details.get("doctor_name") or docs_by_id.get(row_doc_id, row_doc_id),
                    queue_date=row_date,
                    delay_minutes=delay_min,
                    reason=details.get("reason", ""),
                    resolved=bool(details.get("resolved", delay_min == 0)),
                    actor_id=row["actor_id"],
                    actor_role=row["actor_role"],
                    created_at=row["created_at"],
                )
            )
        items.sort(key=lambda item: item.created_at, reverse=True)
        return items

    def list_shifts(self, doctor_id: Optional[str] = None) -> List[ShiftResponse]:
        rows = (
            self.repo.find_rows(SHEET_SHIFTS, doctor_id=doctor_id)
            if doctor_id
            else self.repo.get_all_records(SHEET_SHIFTS)
        )
        return [self._to_shift_response(r) for r in rows]

    def get_effective_shifts_for_date(self, doctor_id: str, target_date: str) -> List[ShiftResponse]:
        """Returns non-leave active shifts for a doctor on target_date (date-specific overrides or weekday)."""
        dow = day_of_week_from_date(target_date)
        rows = self.repo.find_rows(SHEET_SHIFTS, doctor_id=doctor_id)
        active = [
            self._to_shift_response(r)
            for r in rows
            if parse_bool(r.get("is_active", "true")) and not parse_bool(r.get("is_leave", "false"))
        ]
        specific = [s for s in active if s.effective_date == target_date]
        if specific:
            return specific
        return [s for s in active if s.effective_date == "" and s.day_of_week == dow]

    def get_leaves_for_date(self, doctor_id: str, target_date: str) -> List[ShiftResponse]:
        rows = self.repo.find_rows(SHEET_SHIFTS, doctor_id=doctor_id)
        return [
            self._to_shift_response(r)
            for r in rows
            if parse_bool(r.get("is_active", "true"))
            and parse_bool(r.get("is_leave", "false"))
            and r.get("effective_date") == target_date
        ]

    def get_active_delay_minutes(self, doctor_id: str, target_date: str) -> int:
        shifts = self.get_effective_shifts_for_date(doctor_id, target_date)
        return max((s.delay_minutes for s in shifts), default=0)

    def get_doctor_workload(self, target_date: str) -> List[DoctorWorkloadItem]:
        doctors = self.list_doctors(active_only=True)
        appointments = self.repo.find_rows(SHEET_APPOINTMENTS, appointment_date=target_date)
        tokens = self.repo.find_rows(SHEET_TOKENS, queue_date=target_date)

        items: List[DoctorWorkloadItem] = []
        for doc in doctors:
            doc_appts = [a for a in appointments if a["doctor_id"] == doc.doctor_id]
            doc_tokens = [t for t in tokens if t["doctor_id"] == doc.doctor_id]
            waiting = sum(1 for t in doc_tokens if t["status"] in {"WAITING", "CALLED"})
            in_consult = sum(1 for t in doc_tokens if t["status"] == "IN_CONSULTATION")
            completed = sum(1 for a in doc_appts if a["status"] == "COMPLETED")
            no_show = sum(1 for a in doc_appts if a["status"] == "NO_SHOW")
            cancelled = sum(1 for a in doc_appts if a["status"] == "CANCELLED")
            est_total = (waiting + in_consult) * doc.consultation_duration_min
            items.append(
                DoctorWorkloadItem(
                    doctor_id=doc.doctor_id,
                    doctor_name=doc.full_name,
                    department_id=doc.department_id,
                    availability_status=doc.availability_status.value,
                    total_appointments=len(doc_appts),
                    waiting_count=waiting,
                    in_consultation_count=in_consult,
                    completed_count=completed,
                    no_show_count=no_show,
                    cancelled_count=cancelled,
                    estimated_total_queue_minutes=est_total,
                )
            )
        return items

    @staticmethod
    def _to_dept_response(row: dict) -> DepartmentResponse:
        return DepartmentResponse(
            department_id=row["department_id"],
            name=row["name"],
            description=row.get("description", ""),
            is_active=parse_bool(row.get("is_active", "true")),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )

    @staticmethod
    def _to_doctor_response(row: dict) -> DoctorResponse:
        return DoctorResponse(
            doctor_id=row["doctor_id"],
            staff_id=row.get("staff_id") or None,
            department_id=row["department_id"],
            full_name=row["full_name"],
            specialization=row["specialization"],
            consultation_duration_min=parse_int(row.get("consultation_duration_min", "15"), 15),
            availability_status=AvailabilityStatus(
                row.get("availability_status") or AvailabilityStatus.AVAILABLE.value
            ),
            is_active=parse_bool(row.get("is_active", "true")),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )

    @staticmethod
    def _to_shift_response(row: dict) -> ShiftResponse:
        return ShiftResponse(
            shift_id=row["shift_id"],
            doctor_id=row["doctor_id"],
            day_of_week=row["day_of_week"],
            start_time=row["start_time"],
            end_time=row["end_time"],
            effective_date=row.get("effective_date", ""),
            break_start=row.get("break_start", ""),
            break_end=row.get("break_end", ""),
            is_leave=parse_bool(row.get("is_leave", "false")),
            leave_reason=row.get("leave_reason", ""),
            delay_minutes=parse_int(row.get("delay_minutes", "0"), 0),
            is_active=parse_bool(row.get("is_active", "true")),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )
