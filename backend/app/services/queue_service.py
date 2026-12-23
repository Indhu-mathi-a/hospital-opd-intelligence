from typing import Dict, List, Optional
from fastapi import HTTPException, status

from app.core.locks import concurrency_manager
from app.core.security import CurrentUser, UserRole, ensure_admin_or_linked_doctor
from app.schemas.appointment import AppointmentStatus
from app.schemas.hospital import AvailabilityStatus
from app.schemas.queue import (
    DeskAppointmentItemResponse,
    DeskQueueItemResponse,
    DeskSummaryResponse,
    DoctorQueueResponse,
    QueueItemResponse,
    ReceptionDeskResponse,
    TokenResponse,
    TokenStatus,
)
from app.services.audit_service import AuditService
from app.services.common import parse_int, utc_now_iso
from app.services.hospital_service import HospitalService
from app.services.waiting_time_service import WaitingTimeService
from app.storage.sheets_client import BaseSheetRepository
from app.storage.sheets_schema import (
    SHEET_APPOINTMENTS,
    SHEET_DEPARTMENTS,
    SHEET_DOCTORS,
    SHEET_PATIENTS,
    SHEET_TOKENS,
)


class QueueService:
    """Manages doctor-wise live OPD queues, token transitions, and automatic waiting-time recalculation."""

    def __init__(
        self,
        repo: BaseSheetRepository,
        hospital_service: HospitalService,
        waiting_time_service: WaitingTimeService,
        audit: AuditService,
    ) -> None:
        self.repo = repo
        self.hospital = hospital_service
        self.waiting_time = waiting_time_service
        self.audit = audit

    def get_doctor_queue(self, doctor_id: str, queue_date: str) -> DoctorQueueResponse:
        doc = self.repo.get_by_id(SHEET_DOCTORS, doctor_id)
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")

        self.waiting_time.recalculate_doctor_queue(doctor_id, queue_date)
        tokens = self.repo.find_rows(SHEET_TOKENS, doctor_id=doctor_id, queue_date=queue_date)
        appts = {
            a["appointment_id"]: a
            for a in self.repo.find_rows(SHEET_APPOINTMENTS, doctor_id=doctor_id, appointment_date=queue_date)
        }
        patients = {p["patient_id"]: p for p in self.repo.get_all_records(SHEET_PATIENTS)}

        current_tok_row = next(
            (t for t in tokens if t["status"] == TokenStatus.IN_CONSULTATION.value),
            None,
        )
        waiting_rows = [
            t
            for t in tokens
            if t["status"] in {TokenStatus.WAITING.value, TokenStatus.CALLED.value}
        ]
        waiting_rows.sort(key=lambda t: parse_int(t.get("token_number", "0"), 0))

        completed_count = sum(1 for t in tokens if t["status"] == TokenStatus.COMPLETED.value)
        no_show_count = sum(1 for t in tokens if t["status"] == TokenStatus.NO_SHOW.value)
        delay_min = self.hospital.get_active_delay_minutes(doctor_id, queue_date)

        return DoctorQueueResponse(
            doctor_id=doctor_id,
            doctor_name=doc["full_name"],
            queue_date=queue_date,
            availability_status=doc.get("availability_status", AvailabilityStatus.AVAILABLE.value),
            consultation_duration_min=parse_int(doc.get("consultation_duration_min", "15"), 15),
            active_delay_minutes=delay_min,
            current_token=self._to_queue_item(current_tok_row, appts, patients) if current_tok_row else None,
            waiting_tokens=[self._to_queue_item(t, appts, patients) for t in waiting_rows],
            completed_count=completed_count,
            no_show_count=no_show_count,
        )

    def get_token(self, token_id: str) -> TokenResponse:
        tok = self.repo.get_by_id(SHEET_TOKENS, token_id)
        if not tok:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token not found.")
        return self._to_token_response(tok)

    def call_next_patient(
        self, doctor_id: str, queue_date: str, actor: CurrentUser
    ) -> TokenResponse:
        ensure_admin_or_linked_doctor(actor, doctor_id)
        with concurrency_manager.acquire(f"queue:{doctor_id}:{queue_date}"):
            tokens = self.repo.find_rows(SHEET_TOKENS, doctor_id=doctor_id, queue_date=queue_date)
            already_called = [t for t in tokens if t["status"] == TokenStatus.CALLED.value]
            if already_called:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Token {already_called[0]['token_code']} is already called and awaiting consultation start or no-show.",
                )
            waiting = [t for t in tokens if t["status"] == TokenStatus.WAITING.value]
            if not waiting:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="No waiting patients remaining in this doctor's queue.",
                )
            waiting.sort(key=lambda t: parse_int(t.get("token_number", "0"), 0))
            next_tok = waiting[0]
            now = utc_now_iso()
            updated = self.repo.update_row_by_key(
                SHEET_TOKENS,
                "token_id",
                next_tok["token_id"],
                {"status": TokenStatus.CALLED.value, "called_at": now, "updated_at": now},
            )
        self.waiting_time.recalculate_doctor_queue(doctor_id, queue_date)
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="CALL_NEXT_PATIENT",
            entity_type="TOKEN",
            entity_id=updated["token_id"],
            details={"token_code": updated["token_code"], "doctor_id": doctor_id},
        )
        return self._to_token_response(self.repo.get_by_id(SHEET_TOKENS, updated["token_id"]) or updated)

    def start_consultation(self, token_id: str, actor: CurrentUser) -> TokenResponse:
        tok = self.repo.get_by_id(SHEET_TOKENS, token_id)
        if not tok:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token not found.")
        ensure_admin_or_linked_doctor(actor, tok["doctor_id"])

        with concurrency_manager.acquire(f"queue:{tok['doctor_id']}:{tok['queue_date']}"):
            tokens = self.repo.find_rows(
                SHEET_TOKENS, doctor_id=tok["doctor_id"], queue_date=tok["queue_date"]
            )
            if any(t["status"] == TokenStatus.IN_CONSULTATION.value for t in tokens):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Doctor already has an active consultation in progress.",
                )
            if tok["status"] not in {TokenStatus.WAITING.value, TokenStatus.CALLED.value}:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot start consultation from token status {tok['status']}.",
                )
            now = utc_now_iso()
            updated = self.repo.update_row_by_key(
                SHEET_TOKENS,
                "token_id",
                token_id,
                {
                    "status": TokenStatus.IN_CONSULTATION.value,
                    "called_at": tok.get("called_at") or now,
                    "consultation_started_at": now,
                    "queue_position": "0",
                    "estimated_wait_minutes": "0",
                    "updated_at": now,
                },
            )
            self.repo.update_row_by_key(
                SHEET_APPOINTMENTS,
                "appointment_id",
                tok["appointment_id"],
                {"status": AppointmentStatus.IN_CONSULTATION.value, "updated_at": now},
            )
            self.repo.update_row_by_key(
                SHEET_DOCTORS,
                "doctor_id",
                tok["doctor_id"],
                {"availability_status": AvailabilityStatus.IN_CONSULTATION.value, "updated_at": now},
            )

        self.waiting_time.recalculate_doctor_queue(tok["doctor_id"], tok["queue_date"])
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="START_CONSULTATION",
            entity_type="TOKEN",
            entity_id=token_id,
            details={"token_code": tok["token_code"]},
        )
        return self._to_token_response(updated)

    def complete_consultation(self, token_id: str, actor: CurrentUser) -> TokenResponse:
        tok = self.repo.get_by_id(SHEET_TOKENS, token_id)
        if not tok:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token not found.")
        ensure_admin_or_linked_doctor(actor, tok["doctor_id"])

        if tok["status"] != TokenStatus.IN_CONSULTATION.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only an IN_CONSULTATION token can be marked completed.",
            )

        now = utc_now_iso()
        with concurrency_manager.acquire(f"queue:{tok['doctor_id']}:{tok['queue_date']}"):
            updated = self.repo.update_row_by_key(
                SHEET_TOKENS,
                "token_id",
                token_id,
                {
                    "status": TokenStatus.COMPLETED.value,
                    "consultation_ended_at": now,
                    "queue_position": "0",
                    "estimated_wait_minutes": "0",
                    "updated_at": now,
                },
            )
            self.repo.update_row_by_key(
                SHEET_APPOINTMENTS,
                "appointment_id",
                tok["appointment_id"],
                {"status": AppointmentStatus.COMPLETED.value, "updated_at": now},
            )
            self.repo.update_row_by_key(
                SHEET_DOCTORS,
                "doctor_id",
                tok["doctor_id"],
                {"availability_status": AvailabilityStatus.AVAILABLE.value, "updated_at": now},
            )

        self.waiting_time.recalculate_doctor_queue(tok["doctor_id"], tok["queue_date"])
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="COMPLETE_CONSULTATION",
            entity_type="TOKEN",
            entity_id=token_id,
            details={"token_code": tok["token_code"]},
        )
        return self._to_token_response(updated)

    def skip_patient(self, token_id: str, actor: CurrentUser) -> TokenResponse:
        tok = self.repo.get_by_id(SHEET_TOKENS, token_id)
        if not tok:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token not found.")
        ensure_admin_or_linked_doctor(actor, tok["doctor_id"])

        now = utc_now_iso()
        with concurrency_manager.acquire(f"queue:{tok['doctor_id']}:{tok['queue_date']}"):
            tok = self.repo.get_by_id(SHEET_TOKENS, token_id)
            if not tok:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token not found.")
            if tok["status"] not in {TokenStatus.WAITING.value, TokenStatus.CALLED.value}:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot skip token from status {tok['status']}.",
                )
            updated = self.repo.update_row_by_key(
                SHEET_TOKENS,
                "token_id",
                token_id,
                {
                    "status": TokenStatus.SKIPPED.value,
                    "queue_position": "0",
                    "estimated_wait_minutes": "0",
                    "updated_at": now,
                },
            )

        self.waiting_time.recalculate_doctor_queue(tok["doctor_id"], tok["queue_date"])
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="SKIP_PATIENT",
            entity_type="TOKEN",
            entity_id=token_id,
            details={"token_code": tok["token_code"]},
        )
        return self._to_token_response(updated)

    def recall_skipped_patient(self, token_id: str, actor: CurrentUser) -> TokenResponse:
        tok = self.repo.get_by_id(SHEET_TOKENS, token_id)
        if not tok:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token not found.")
        ensure_admin_or_linked_doctor(actor, tok["doctor_id"])

        now = utc_now_iso()
        with concurrency_manager.acquire(f"queue:{tok['doctor_id']}:{tok['queue_date']}"):
            tok = self.repo.get_by_id(SHEET_TOKENS, token_id)
            if not tok:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token not found.")
            if tok["status"] != TokenStatus.SKIPPED.value:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Only SKIPPED tokens can be re-called (current status: {tok['status']}).",
                )
            tokens = self.repo.find_rows(
                SHEET_TOKENS, doctor_id=tok["doctor_id"], queue_date=tok["queue_date"]
            )
            already_called = [t for t in tokens if t["status"] == TokenStatus.CALLED.value]
            if already_called:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Token {already_called[0]['token_code']} is already called and awaiting consultation start or skip/no-show.",
                )
            updated = self.repo.update_row_by_key(
                SHEET_TOKENS,
                "token_id",
                token_id,
                {
                    "status": TokenStatus.CALLED.value,
                    "called_at": now,
                    "updated_at": now,
                },
            )

        self.waiting_time.recalculate_doctor_queue(tok["doctor_id"], tok["queue_date"])
        refreshed = self.repo.get_by_id(SHEET_TOKENS, token_id) or updated
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="RECALL_PATIENT",
            entity_type="TOKEN",
            entity_id=token_id,
            details={"token_code": tok["token_code"]},
        )
        return self._to_token_response(refreshed)

    def mark_no_show(self, token_id: str, actor: CurrentUser) -> TokenResponse:
        tok = self.repo.get_by_id(SHEET_TOKENS, token_id)
        if not tok:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Token not found.")
        ensure_admin_or_linked_doctor(actor, tok["doctor_id"])

        if tok["status"] not in {TokenStatus.WAITING.value, TokenStatus.CALLED.value, TokenStatus.SKIPPED.value}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot mark token as NO_SHOW from status {tok['status']}.",
            )

        now = utc_now_iso()
        with concurrency_manager.acquire(f"queue:{tok['doctor_id']}:{tok['queue_date']}"):
            tok = self.repo.get_by_id(SHEET_TOKENS, token_id)
            if not tok or tok["status"] not in {
                TokenStatus.WAITING.value,
                TokenStatus.CALLED.value,
                TokenStatus.SKIPPED.value,
            }:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Token status changed and can no longer be marked NO_SHOW.",
                )
            updated = self.repo.update_row_by_key(
                SHEET_TOKENS,
                "token_id",
                token_id,
                {
                    "status": TokenStatus.NO_SHOW.value,
                    "queue_position": "0",
                    "estimated_wait_minutes": "0",
                    "updated_at": now,
                },
            )
            self.repo.update_row_by_key(
                SHEET_APPOINTMENTS,
                "appointment_id",
                tok["appointment_id"],
                {"status": AppointmentStatus.NO_SHOW.value, "updated_at": now},
            )

        self.waiting_time.recalculate_doctor_queue(tok["doctor_id"], tok["queue_date"])
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="MARK_NO_SHOW",
            entity_type="TOKEN",
            entity_id=token_id,
            details={"token_code": tok["token_code"]},
        )
        return self._to_token_response(updated)

    def get_desk_overview(
        self,
        *,
        queue_date: str,
        actor: CurrentUser,
        department_id: Optional[str] = None,
        doctor_id: Optional[str] = None,
        status_filter: Optional[str] = None,
        search: Optional[str] = None,
    ) -> ReceptionDeskResponse:
        effective_doctor_id = doctor_id
        if actor.role == UserRole.DOCTOR:
            if not actor.doctor_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Doctor staff account is not linked to a doctor profile.",
                )
            if doctor_id and doctor_id != actor.doctor_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Doctors can only access their own OPD queue.",
                )
            effective_doctor_id = actor.doctor_id

        all_appts = self.repo.find_rows(SHEET_APPOINTMENTS, appointment_date=queue_date)
        all_tokens = self.repo.find_rows(SHEET_TOKENS, queue_date=queue_date)
        patients = {p["patient_id"]: p for p in self.repo.get_all_records(SHEET_PATIENTS)}
        doctors = {d["doctor_id"]: d for d in self.repo.get_all_records(SHEET_DOCTORS)}
        departments = {dp["department_id"]: dp for dp in self.repo.get_all_records(SHEET_DEPARTMENTS)}

        tok_by_id = {t["token_id"]: t for t in all_tokens}
        appt_by_id = {a["appointment_id"]: a for a in all_appts}

        scoped_appts = [
            a
            for a in all_appts
            if (not department_id or a.get("department_id") == department_id)
            and (not effective_doctor_id or a.get("doctor_id") == effective_doctor_id)
        ]
        scoped_tokens = [
            t
            for t in all_tokens
            if (
                not department_id
                or appt_by_id.get(t["appointment_id"], {}).get("department_id") == department_id
                or doctors.get(t["doctor_id"], {}).get("department_id") == department_id
            )
            and (not effective_doctor_id or t.get("doctor_id") == effective_doctor_id)
        ]

        checked_in_count = sum(
            1
            for a in scoped_appts
            if a.get("status") == AppointmentStatus.CHECKED_IN.value
            or bool(tok_by_id.get(a.get("token_id", ""), {}).get("arrived_at"))
        )
        summary = DeskSummaryResponse(
            date=queue_date,
            total_appointments=len(scoped_appts),
            checked_in_count=checked_in_count,
            waiting_count=sum(1 for t in scoped_tokens if t.get("status") == TokenStatus.WAITING.value),
            called_count=sum(1 for t in scoped_tokens if t.get("status") == TokenStatus.CALLED.value),
            in_consultation_count=sum(
                1 for t in scoped_tokens if t.get("status") == TokenStatus.IN_CONSULTATION.value
            ),
            skipped_count=sum(1 for t in scoped_tokens if t.get("status") == TokenStatus.SKIPPED.value),
            completed_count=sum(1 for t in scoped_tokens if t.get("status") == TokenStatus.COMPLETED.value),
            no_show_count=sum(1 for t in scoped_tokens if t.get("status") == TokenStatus.NO_SHOW.value),
            cancelled_count=sum(
                1 for a in scoped_appts if a.get("status") == AppointmentStatus.CANCELLED.value
            ),
        )

        search_term = (search or "").strip().lower()
        normalized_status = (status_filter or "").strip().upper()

        appt_items: List[DeskAppointmentItemResponse] = []
        for a in scoped_appts:
            pat = patients.get(a["patient_id"], {})
            doc = doctors.get(a["doctor_id"], {})
            dept = departments.get(a["department_id"], {})
            tok = tok_by_id.get(a.get("token_id", ""), {})
            if normalized_status and normalized_status != "ALL":
                if normalized_status == "CHECKED_IN":
                    if a.get("status") != AppointmentStatus.CHECKED_IN.value and not tok.get("arrived_at"):
                        continue
                elif tok.get("status") != normalized_status and a.get("status") != normalized_status:
                    continue
            if search_term:
                haystack = " ".join(
                    [
                        pat.get("full_name", ""),
                        pat.get("phone", ""),
                        pat.get("email", ""),
                        tok.get("token_code", ""),
                    ]
                ).lower()
                if search_term not in haystack:
                    continue
            appt_items.append(
                DeskAppointmentItemResponse(
                    appointment_id=a["appointment_id"],
                    patient_id=a["patient_id"],
                    patient_name=pat.get("full_name", "Unknown Patient"),
                    patient_phone=pat.get("phone", ""),
                    patient_email=pat.get("email", ""),
                    doctor_id=a["doctor_id"],
                    doctor_name=doc.get("full_name", "Doctor"),
                    department_id=a["department_id"],
                    department_name=dept.get("name", ""),
                    appointment_date=a["appointment_date"],
                    slot_time=a.get("slot_time", ""),
                    booking_type=a.get("booking_type", "SCHEDULED"),
                    status=a.get("status", ""),
                    reason=a.get("reason", ""),
                    token_id=tok.get("token_id", a.get("token_id", "")),
                    token_code=tok.get("token_code", ""),
                    token_status=tok.get("status", ""),
                    queue_position=parse_int(tok.get("queue_position", "0"), 0),
                    estimated_wait_minutes=parse_int(tok.get("estimated_wait_minutes", "0"), 0),
                    arrived_at=tok.get("arrived_at", ""),
                )
            )
        appt_items.sort(key=lambda item: (item.slot_time, item.token_code))

        status_priority = {
            TokenStatus.IN_CONSULTATION.value: 0,
            TokenStatus.CALLED.value: 1,
            TokenStatus.WAITING.value: 2,
            TokenStatus.SKIPPED.value: 3,
            TokenStatus.COMPLETED.value: 4,
            TokenStatus.NO_SHOW.value: 5,
            TokenStatus.CANCELLED.value: 6,
        }
        queue_items: List[DeskQueueItemResponse] = []
        for t in scoped_tokens:
            appt = appt_by_id.get(t["appointment_id"], {})
            pat = patients.get(t["patient_id"], {})
            doc = doctors.get(t["doctor_id"], {})
            dept_id = appt.get("department_id", doc.get("department_id", ""))
            dept = departments.get(dept_id, {})
            if normalized_status and normalized_status != "ALL":
                if normalized_status == "CHECKED_IN":
                    if not t.get("arrived_at") and appt.get("status") != AppointmentStatus.CHECKED_IN.value:
                        continue
                elif t.get("status") != normalized_status:
                    continue
            if search_term:
                haystack = " ".join(
                    [
                        pat.get("full_name", ""),
                        pat.get("phone", ""),
                        pat.get("email", ""),
                        t.get("token_code", ""),
                    ]
                ).lower()
                if search_term not in haystack:
                    continue
            queue_items.append(
                DeskQueueItemResponse(
                    token_id=t["token_id"],
                    token_number=parse_int(t.get("token_number", "0"), 0),
                    token_code=t["token_code"],
                    appointment_id=t["appointment_id"],
                    patient_id=t["patient_id"],
                    patient_name=pat.get("full_name", "Unknown Patient"),
                    patient_phone=pat.get("phone", ""),
                    doctor_id=t["doctor_id"],
                    doctor_name=doc.get("full_name", "Doctor"),
                    department_id=dept_id,
                    department_name=dept.get("name", ""),
                    queue_date=t["queue_date"],
                    slot_time=appt.get("slot_time", ""),
                    booking_type=appt.get("booking_type", "SCHEDULED"),
                    appointment_status=appt.get("status", ""),
                    status=TokenStatus(t["status"]),
                    queue_position=parse_int(t.get("queue_position", "0"), 0),
                    estimated_wait_minutes=parse_int(t.get("estimated_wait_minutes", "0"), 0),
                    arrived_at=t.get("arrived_at", ""),
                    called_at=t.get("called_at", ""),
                    consultation_started_at=t.get("consultation_started_at", ""),
                    consultation_ended_at=t.get("consultation_ended_at", ""),
                )
            )
        queue_items.sort(key=lambda q: (status_priority.get(q.status.value, 99), q.doctor_name, q.token_number))

        return ReceptionDeskResponse(
            summary=summary,
            appointments=appt_items,
            queue_items=queue_items,
        )

    @staticmethod
    def _to_queue_item(
        tok: dict,
        appts: Dict[str, dict],
        patients: Dict[str, dict],
    ) -> QueueItemResponse:
        appt = appts.get(tok["appointment_id"], {})
        patient = patients.get(tok["patient_id"], {})
        return QueueItemResponse(
            token_id=tok["token_id"],
            token_number=parse_int(tok.get("token_number", "0"), 0),
            token_code=tok["token_code"],
            appointment_id=tok["appointment_id"],
            patient_id=tok["patient_id"],
            patient_name=patient.get("full_name", "Unknown Patient"),
            booking_type=appt.get("booking_type", "SCHEDULED"),
            slot_time=appt.get("slot_time", ""),
            queue_position=parse_int(tok.get("queue_position", "0"), 0),
            status=TokenStatus(tok["status"]),
            estimated_wait_minutes=parse_int(tok.get("estimated_wait_minutes", "0"), 0),
            arrived_at=tok.get("arrived_at", ""),
            called_at=tok.get("called_at", ""),
            consultation_started_at=tok.get("consultation_started_at", ""),
            consultation_ended_at=tok.get("consultation_ended_at", ""),
        )

    @staticmethod
    def _to_token_response(tok: dict) -> TokenResponse:
        return TokenResponse(
            token_id=tok["token_id"],
            token_number=parse_int(tok.get("token_number", "0"), 0),
            token_code=tok["token_code"],
            appointment_id=tok["appointment_id"],
            patient_id=tok["patient_id"],
            doctor_id=tok["doctor_id"],
            queue_date=tok["queue_date"],
            queue_position=parse_int(tok.get("queue_position", "0"), 0),
            status=TokenStatus(tok["status"]),
            arrived_at=tok.get("arrived_at", ""),
            called_at=tok.get("called_at", ""),
            consultation_started_at=tok.get("consultation_started_at", ""),
            consultation_ended_at=tok.get("consultation_ended_at", ""),
            estimated_wait_minutes=parse_int(tok.get("estimated_wait_minutes", "0"), 0),
            created_at=tok["created_at"],
            updated_at=tok["updated_at"],
        )
