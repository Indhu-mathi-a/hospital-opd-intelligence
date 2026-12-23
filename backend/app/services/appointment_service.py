from datetime import date
from typing import List, Optional
from fastapi import HTTPException, status

from app.core.locks import concurrency_manager
from app.core.security import CurrentUser, UserRole
from app.schemas.appointment import (
    AppointmentCreateRequest,
    AppointmentRescheduleRequest,
    AppointmentResponse,
    AppointmentStatus,
    BookingType,
    SlotResponse,
    WalkInCreateRequest,
)
from app.schemas.hospital import AvailabilityStatus
from app.schemas.queue import TokenStatus
from app.services.audit_service import AuditService
from app.services.common import (
    minutes_to_time,
    new_id,
    parse_bool,
    parse_int,
    time_to_minutes,
    utc_now_iso,
)
from app.services.email_service import EmailService
from app.services.hospital_service import HospitalService
from app.services.waiting_time_service import WaitingTimeService
from app.storage.sheets_client import BaseSheetRepository
from app.storage.sheets_schema import (
    SHEET_APPOINTMENTS,
    SHEET_DOCTORS,
    SHEET_PATIENTS,
    SHEET_TOKENS,
)

ACTIVE_APPOINTMENT_STATUSES = {
    AppointmentStatus.BOOKED.value,
    AppointmentStatus.CONFIRMED.value,
    AppointmentStatus.CHECKED_IN.value,
    AppointmentStatus.IN_CONSULTATION.value,
}


class AppointmentService:
    """Manages slot discovery, scheduled/walk-in booking, token generation, cancellation, and rescheduling."""

    def __init__(
        self,
        repo: BaseSheetRepository,
        hospital_service: HospitalService,
        waiting_time_service: WaitingTimeService,
        email_service: EmailService,
        audit: AuditService,
    ) -> None:
        self.repo = repo
        self.hospital = hospital_service
        self.waiting_time = waiting_time_service
        self.email = email_service
        self.audit = audit

    def get_available_slots(self, doctor_id: str, appointment_date: str) -> List[SlotResponse]:
        try:
            date.fromisoformat(appointment_date)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid calendar date. Expected YYYY-MM-DD.",
            ) from exc

        doc = self.repo.get_by_id(SHEET_DOCTORS, doctor_id)
        if not doc or not parse_bool(doc.get("is_active", "true")):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active doctor not found.")

        duration = parse_int(doc.get("consultation_duration_min", "15"), 15)
        shifts = self.hospital.get_effective_shifts_for_date(doctor_id, appointment_date)
        if not shifts:
            return []

        leaves = self.hospital.get_leaves_for_date(doctor_id, appointment_date)
        leave_windows = [
            (time_to_minutes(lv.start_time), time_to_minutes(lv.end_time), lv.leave_reason)
            for lv in leaves
        ]

        existing_appts = self.repo.find_rows(
            SHEET_APPOINTMENTS, doctor_id=doctor_id, appointment_date=appointment_date
        )
        booked_slots = {
            a["slot_time"]
            for a in existing_appts
            if a["status"] in ACTIVE_APPOINTMENT_STATUSES
        }

        slots: List[SlotResponse] = []
        seen_times = set()
        for shift in sorted(shifts, key=lambda s: time_to_minutes(s.start_time)):
            cursor = time_to_minutes(shift.start_time)
            end_min = time_to_minutes(shift.end_time)
            break_window = (
                (time_to_minutes(shift.break_start), time_to_minutes(shift.break_end))
                if shift.break_start and shift.break_end
                else None
            )
            while cursor + duration <= end_min:
                slot_str = minutes_to_time(cursor)
                if slot_str in seen_times:
                    cursor += duration
                    continue
                seen_times.add(slot_str)

                leave_match = next(
                    (
                        reason
                        for l_start, l_end, reason in leave_windows
                        if cursor >= l_start and cursor < l_end
                    ),
                    None,
                )
                overlaps_break = (
                    break_window is not None
                    and cursor < break_window[1]
                    and (cursor + duration) > break_window[0]
                )
                if leave_match is not None:
                    slots.append(
                        SlotResponse(slot_time=slot_str, available=False, reason=f"Doctor leave: {leave_match}")
                    )
                elif overlaps_break:
                    slots.append(
                        SlotResponse(
                            slot_time=slot_str,
                            available=False,
                            reason=f"Break ({shift.break_start} - {shift.break_end})",
                        )
                    )
                elif slot_str in booked_slots:
                    slots.append(SlotResponse(slot_time=slot_str, available=False, reason="Already booked"))
                else:
                    slots.append(SlotResponse(slot_time=slot_str, available=True))
                cursor += duration
        return slots

    def book_appointment(
        self, payload: AppointmentCreateRequest, actor: CurrentUser
    ) -> AppointmentResponse:
        try:
            date.fromisoformat(payload.appointment_date)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid calendar date. Expected YYYY-MM-DD.",
            ) from exc

        target_patient_id = self._resolve_patient_id(payload.patient_id, actor)
        patient = self.repo.get_by_id(SHEET_PATIENTS, target_patient_id)
        if not patient or not parse_bool(patient.get("is_active", "true")):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active patient not found.")

        doc = self.repo.get_by_id(SHEET_DOCTORS, payload.doctor_id)
        if not doc or not parse_bool(doc.get("is_active", "true")):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active doctor not found.")
        if doc["department_id"] != payload.department_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected doctor does not belong to the specified department.",
            )

        lock_keys = [
            f"slot:{payload.doctor_id}:{payload.appointment_date}:{payload.slot_time}",
            f"queue:{payload.doctor_id}:{payload.appointment_date}",
            f"patient_booking:{target_patient_id}:{payload.appointment_date}",
        ]
        with concurrency_manager.acquire(*lock_keys):
            available_slots = self.get_available_slots(payload.doctor_id, payload.appointment_date)
            slot_obj = next((s for s in available_slots if s.slot_time == payload.slot_time), None)
            if not slot_obj:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Requested slot does not match any active doctor shift.",
                )
            if not slot_obj.available:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Requested slot {payload.slot_time} is unavailable ({slot_obj.reason}).",
                )

            # Prevent duplicate booking by the same patient with the same doctor on the same day
            patient_appts = self.repo.find_rows(
                SHEET_APPOINTMENTS,
                patient_id=target_patient_id,
                doctor_id=payload.doctor_id,
                appointment_date=payload.appointment_date,
            )
            if any(a["status"] in ACTIVE_APPOINTMENT_STATUSES for a in patient_appts):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Patient already has an active appointment with this doctor on this date.",
                )

            appt_row, token_row = self._create_appointment_and_token(
                patient_id=target_patient_id,
                doctor_id=payload.doctor_id,
                department_id=payload.department_id,
                appointment_date=payload.appointment_date,
                slot_time=payload.slot_time,
                booking_type=BookingType.SCHEDULED,
                status_val=AppointmentStatus.CONFIRMED,
                reason=payload.reason,
                actor=actor,
            )

        self.waiting_time.recalculate_doctor_queue(payload.doctor_id, payload.appointment_date)
        refreshed_token = self.repo.get_by_id(SHEET_TOKENS, token_row["token_id"]) or token_row

        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="BOOK_APPOINTMENT",
            entity_type="APPOINTMENT",
            entity_id=appt_row["appointment_id"],
            details={"token_code": refreshed_token["token_code"], "slot": payload.slot_time},
        )

        self._send_appointment_email(
            patient=patient,
            doctor_name=doc["full_name"],
            appointment_id=appt_row["appointment_id"],
            event_type="APPOINTMENT_CONFIRMATION",
            subject=f"OPD Appointment Confirmed - Token {refreshed_token['token_code']}",
            body=(
                f"Dear {patient['full_name']},\n\n"
                f"Your OPD appointment is confirmed.\n"
                f"Doctor: {doc['full_name']}\n"
                f"Date: {payload.appointment_date}\n"
                f"Time Slot: {payload.slot_time}\n"
                f"OPD Token: {refreshed_token['token_code']}\n"
                f"Estimated Wait Time: {refreshed_token['estimated_wait_minutes']} minutes (estimate only)\n\n"
                f"Hospital OPD Intelligence"
            ),
        )
        return self._to_response(appt_row, refreshed_token)

    def register_walk_in(self, payload: WalkInCreateRequest, actor: CurrentUser) -> AppointmentResponse:
        target_date = payload.appointment_date or date.today().isoformat()
        try:
            date.fromisoformat(target_date)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid calendar date. Expected YYYY-MM-DD.",
            ) from exc

        patient = self.repo.get_by_id(SHEET_PATIENTS, payload.patient_id)
        if not patient or not parse_bool(patient.get("is_active", "true")):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active patient not found.")

        doc = self.repo.get_by_id(SHEET_DOCTORS, payload.doctor_id)
        if not doc or not parse_bool(doc.get("is_active", "true")):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active doctor not found.")
        if doc["department_id"] != payload.department_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected doctor does not belong to the specified department.",
            )

        selected_slot = (payload.slot_time or "").strip()
        lock_keys = [
            f"queue:{payload.doctor_id}:{target_date}",
            f"patient_booking:{payload.patient_id}:{target_date}",
        ]
        if selected_slot:
            lock_keys.insert(0, f"slot:{payload.doctor_id}:{target_date}:{selected_slot}")

        with concurrency_manager.acquire(*lock_keys):
            if (
                target_date == date.today().isoformat()
                and doc.get("availability_status") == AvailabilityStatus.UNAVAILABLE.value
            ):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Doctor is currently marked UNAVAILABLE today.",
                )

            leaves = self.hospital.get_leaves_for_date(payload.doctor_id, target_date)
            if any(lv.start_time == "00:00" and lv.end_time == "23:59" for lv in leaves):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Doctor is on full-day leave on this date.",
                )

            if selected_slot:
                available_slots = self.get_available_slots(payload.doctor_id, target_date)
                slot_obj = next((s for s in available_slots if s.slot_time == selected_slot), None)
                if not slot_obj:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Requested slot does not match any active doctor shift or falls during a break.",
                    )
                if not slot_obj.available:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=f"Requested slot {selected_slot} is unavailable ({slot_obj.reason}).",
                    )

            existing_appts = self.repo.find_rows(
                SHEET_APPOINTMENTS,
                patient_id=payload.patient_id,
                doctor_id=payload.doctor_id,
                appointment_date=target_date,
            )
            if any(a["status"] in ACTIVE_APPOINTMENT_STATUSES for a in existing_appts):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Patient already has an active OPD appointment/token with this doctor today.",
                )

            arrival_ts = utc_now_iso()
            appt_row, token_row = self._create_appointment_and_token(
                patient_id=payload.patient_id,
                doctor_id=payload.doctor_id,
                department_id=payload.department_id,
                appointment_date=target_date,
                slot_time=selected_slot or "WALK_IN",
                booking_type=BookingType.WALK_IN,
                status_val=AppointmentStatus.CHECKED_IN,
                reason=payload.reason,
                actor=actor,
                arrived_at=arrival_ts,
            )

        self.waiting_time.recalculate_doctor_queue(payload.doctor_id, target_date)
        refreshed_token = self.repo.get_by_id(SHEET_TOKENS, token_row["token_id"]) or token_row

        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="REGISTER_WALK_IN",
            entity_type="APPOINTMENT",
            entity_id=appt_row["appointment_id"],
            details={"token_code": refreshed_token["token_code"], "slot_time": appt_row["slot_time"]},
        )
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="TOKEN_GENERATED",
            entity_type="TOKEN",
            entity_id=refreshed_token["token_id"],
            details={"token_code": refreshed_token["token_code"], "appointment_id": appt_row["appointment_id"]},
        )

        self._send_appointment_email(
            patient=patient,
            doctor_name=doc["full_name"],
            appointment_id=appt_row["appointment_id"],
            event_type="APPOINTMENT_CONFIRMATION",
            subject=f"Walk-In OPD Token Issued - {refreshed_token['token_code']}",
            body=(
                f"Dear {patient['full_name']},\n\n"
                f"Your walk-in OPD registration is complete.\n"
                f"Doctor: {doc['full_name']}\n"
                f"Date: {target_date}\n"
                f"Slot: {appt_row['slot_time']}\n"
                f"OPD Token: {refreshed_token['token_code']}\n"
                f"Estimated Wait Time: {refreshed_token['estimated_wait_minutes']} minutes (estimate only)\n\n"
                f"Hospital OPD Intelligence"
            ),
        )
        return self._to_response(appt_row, refreshed_token)

    def check_in_appointment(
        self,
        appointment_id: str,
        check_in_date: Optional[str],
        actor: CurrentUser,
    ) -> AppointmentResponse:
        target_date = check_in_date or date.today().isoformat()
        try:
            date.fromisoformat(target_date)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid check-in date. Expected YYYY-MM-DD.",
            ) from exc

        appt = self.repo.get_by_id(SHEET_APPOINTMENTS, appointment_id)
        if not appt:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")

        if appt["appointment_date"] != target_date:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot check in appointment scheduled for {appt['appointment_date']} on {target_date}.",
            )

        non_checkin_statuses = {
            AppointmentStatus.CANCELLED.value,
            AppointmentStatus.RESCHEDULED.value,
            AppointmentStatus.COMPLETED.value,
            AppointmentStatus.NO_SHOW.value,
        }
        if appt["status"] in non_checkin_statuses:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot check in appointment with status {appt['status']}.",
            )
        if appt["status"] in {AppointmentStatus.CHECKED_IN.value, AppointmentStatus.IN_CONSULTATION.value}:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Appointment is already checked in.",
            )

        doc = self.repo.get_by_id(SHEET_DOCTORS, appt["doctor_id"])
        doctor_name = doc["full_name"] if doc else "Doctor"
        patient = self.repo.get_by_id(SHEET_PATIENTS, appt["patient_id"])
        newly_created_token = False

        with concurrency_manager.acquire(f"queue:{appt['doctor_id']}:{appt['appointment_date']}"):
            appt = self.repo.get_by_id(SHEET_APPOINTMENTS, appointment_id)
            if not appt:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")
            if appt["status"] in non_checkin_statuses:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot check in appointment with status {appt['status']}.",
                )
            if appt["status"] in {AppointmentStatus.CHECKED_IN.value, AppointmentStatus.IN_CONSULTATION.value}:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Appointment is already checked in.",
                )

            now = utc_now_iso()
            token_row = None
            if appt.get("token_id"):
                token_row = self.repo.get_by_id(SHEET_TOKENS, appt["token_id"])
            if not token_row:
                matching_tokens = self.repo.find_rows(SHEET_TOKENS, appointment_id=appointment_id)
                token_row = matching_tokens[0] if matching_tokens else None

            if token_row:
                if token_row.get("arrived_at") or token_row["status"] != TokenStatus.WAITING.value:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=f"Token {token_row['token_code']} is already checked in or in status {token_row['status']}.",
                    )
                token_row = self.repo.update_row_by_key(
                    SHEET_TOKENS,
                    "token_id",
                    token_row["token_id"],
                    {"arrived_at": now, "updated_at": now},
                )
            else:
                token_row = self._issue_token(
                    appointment_id=appointment_id,
                    patient_id=appt["patient_id"],
                    doctor_id=appt["doctor_id"],
                    queue_date=appt["appointment_date"],
                    doctor_name=doctor_name,
                    arrived_at=now,
                )
                newly_created_token = True

            appt = self.repo.update_row_by_key(
                SHEET_APPOINTMENTS,
                "appointment_id",
                appointment_id,
                {
                    "status": AppointmentStatus.CHECKED_IN.value,
                    "token_id": token_row["token_id"],
                    "updated_at": now,
                },
            )

        self.waiting_time.recalculate_doctor_queue(appt["doctor_id"], appt["appointment_date"])
        refreshed_token = self.repo.get_by_id(SHEET_TOKENS, token_row["token_id"]) or token_row

        if newly_created_token:
            self.audit.log(
                actor_id=actor.user_id,
                actor_role=actor.role.value,
                action="TOKEN_GENERATED",
                entity_type="TOKEN",
                entity_id=refreshed_token["token_id"],
                details={"token_code": refreshed_token["token_code"], "appointment_id": appointment_id},
            )

        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="APPOINTMENT_CHECK_IN",
            entity_type="APPOINTMENT",
            entity_id=appointment_id,
            details={
                "token_id": refreshed_token["token_id"],
                "token_code": refreshed_token["token_code"],
                "arrived_at": refreshed_token.get("arrived_at", ""),
            },
        )

        if patient:
            self._send_appointment_email(
                patient=patient,
                doctor_name=doctor_name,
                appointment_id=appointment_id,
                event_type="APPOINTMENT_CHECK_IN",
                subject=f"OPD Check-In Confirmed - {refreshed_token['token_code']}",
                body=(
                    f"Dear {patient['full_name']},\n\n"
                    f"You are checked in for your OPD consultation.\n"
                    f"Doctor: {doctor_name}\n"
                    f"Date: {appt['appointment_date']}\n"
                    f"Slot: {appt['slot_time']}\n"
                    f"OPD Token: {refreshed_token['token_code']}\n"
                    f"Queue Position: {refreshed_token['queue_position']}\n"
                    f"Estimated Wait Time: {refreshed_token['estimated_wait_minutes']} minutes (estimate only)\n\n"
                    f"Hospital OPD Intelligence"
                ),
            )
        return self._to_response(appt, refreshed_token)

    def cancel_appointment(
        self, appointment_id: str, reason: str, actor: CurrentUser
    ) -> AppointmentResponse:
        appt = self.repo.get_by_id(SHEET_APPOINTMENTS, appointment_id)
        if not appt:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")

        if actor.role == UserRole.PATIENT and appt["patient_id"] != actor.patient_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")

        if appt["status"] in {AppointmentStatus.CANCELLED.value, AppointmentStatus.COMPLETED.value}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot cancel appointment in status {appt['status']}.",
            )

        now = utc_now_iso()
        with concurrency_manager.acquire(f"queue:{appt['doctor_id']}:{appt['appointment_date']}"):
            updated_appt = self.repo.update_row_by_key(
                SHEET_APPOINTMENTS,
                "appointment_id",
                appointment_id,
                {"status": AppointmentStatus.CANCELLED.value, "reason": reason, "updated_at": now},
            )
            if appt.get("token_id"):
                self.repo.update_row_by_key(
                    SHEET_TOKENS,
                    "token_id",
                    appt["token_id"],
                    {"status": TokenStatus.CANCELLED.value, "updated_at": now},
                )

        self.waiting_time.recalculate_doctor_queue(appt["doctor_id"], appt["appointment_date"])
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="CANCEL_APPOINTMENT",
            entity_type="APPOINTMENT",
            entity_id=appointment_id,
            details={"reason": reason},
        )

        patient = self.repo.get_by_id(SHEET_PATIENTS, appt["patient_id"])
        doc = self.repo.get_by_id(SHEET_DOCTORS, appt["doctor_id"])
        if patient and doc:
            self._send_appointment_email(
                patient=patient,
                doctor_name=doc["full_name"],
                appointment_id=appointment_id,
                event_type="APPOINTMENT_CANCELLATION",
                subject=f"OPD Appointment Cancelled ({appointment_id})",
                body=(
                    f"Dear {patient['full_name']},\n\n"
                    f"Your OPD appointment with {doc['full_name']} on {appt['appointment_date']} "
                    f"({appt['slot_time']}) has been cancelled.\nReason: {reason}\n\n"
                    f"Hospital OPD Intelligence"
                ),
            )
        token_row = self.repo.get_by_id(SHEET_TOKENS, appt.get("token_id", ""))
        return self._to_response(updated_appt, token_row)

    def reschedule_appointment(
        self,
        appointment_id: str,
        payload: AppointmentRescheduleRequest,
        actor: CurrentUser,
    ) -> AppointmentResponse:
        appt = self.repo.get_by_id(SHEET_APPOINTMENTS, appointment_id)
        if not appt:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")

        if actor.role == UserRole.PATIENT and appt["patient_id"] != actor.patient_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")

        if appt["status"] not in ACTIVE_APPOINTMENT_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot reschedule appointment in status {appt['status']}.",
            )

        target_doctor_id = payload.new_doctor_id or appt["doctor_id"]
        doc = self.repo.get_by_id(SHEET_DOCTORS, target_doctor_id)
        if not doc or not parse_bool(doc.get("is_active", "true")):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target doctor not found.")

        old_doctor_id = appt["doctor_id"]
        old_date = appt["appointment_date"]
        lock_keys = [
            f"slot:{target_doctor_id}:{payload.new_date}:{payload.new_slot_time}",
            f"queue:{target_doctor_id}:{payload.new_date}",
            f"queue:{old_doctor_id}:{old_date}",
        ]
        with concurrency_manager.acquire(*lock_keys):
            slots = self.get_available_slots(target_doctor_id, payload.new_date)
            slot_obj = next((s for s in slots if s.slot_time == payload.new_slot_time), None)
            if not slot_obj or not slot_obj.available:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"New slot {payload.new_slot_time} on {payload.new_date} is unavailable.",
                )

            now = utc_now_iso()
            # Mark old token cancelled and issue a fresh token for the new doctor/date queue
            if appt.get("token_id"):
                self.repo.update_row_by_key(
                    SHEET_TOKENS,
                    "token_id",
                    appt["token_id"],
                    {"status": TokenStatus.CANCELLED.value, "updated_at": now},
                )

            new_token = self._issue_token(
                appointment_id=appointment_id,
                patient_id=appt["patient_id"],
                doctor_id=target_doctor_id,
                queue_date=payload.new_date,
                doctor_name=doc["full_name"],
            )
            updated_appt = self.repo.update_row_by_key(
                SHEET_APPOINTMENTS,
                "appointment_id",
                appointment_id,
                {
                    "doctor_id": target_doctor_id,
                    "department_id": doc["department_id"],
                    "appointment_date": payload.new_date,
                    "slot_time": payload.new_slot_time,
                    "status": AppointmentStatus.CONFIRMED.value,
                    "token_id": new_token["token_id"],
                    "updated_at": now,
                },
            )

        self.waiting_time.recalculate_doctor_queue(old_doctor_id, old_date)
        self.waiting_time.recalculate_doctor_queue(target_doctor_id, payload.new_date)
        refreshed_token = self.repo.get_by_id(SHEET_TOKENS, new_token["token_id"]) or new_token

        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="RESCHEDULE_APPOINTMENT",
            entity_type="APPOINTMENT",
            entity_id=appointment_id,
            details={
                "new_doctor_id": target_doctor_id,
                "new_date": payload.new_date,
                "new_slot_time": payload.new_slot_time,
                "new_token_code": refreshed_token["token_code"],
            },
        )

        patient = self.repo.get_by_id(SHEET_PATIENTS, appt["patient_id"])
        if patient:
            self._send_appointment_email(
                patient=patient,
                doctor_name=doc["full_name"],
                appointment_id=appointment_id,
                event_type="APPOINTMENT_RESCHEDULED",
                subject=f"OPD Appointment Rescheduled - New Token {refreshed_token['token_code']}",
                body=(
                    f"Dear {patient['full_name']},\n\n"
                    f"Your OPD appointment has been rescheduled.\n"
                    f"Doctor: {doc['full_name']}\n"
                    f"New Date: {payload.new_date}\n"
                    f"New Time Slot: {payload.new_slot_time}\n"
                    f"New OPD Token: {refreshed_token['token_code']}\n\n"
                    f"Hospital OPD Intelligence"
                ),
            )
        return self._to_response(updated_appt, refreshed_token)

    def list_appointments(
        self,
        *,
        patient_id: Optional[str] = None,
        doctor_id: Optional[str] = None,
        appointment_date: Optional[str] = None,
    ) -> List[AppointmentResponse]:
        filters = {}
        if patient_id:
            filters["patient_id"] = patient_id
        if doctor_id:
            filters["doctor_id"] = doctor_id
        if appointment_date:
            filters["appointment_date"] = appointment_date

        rows = self.repo.find_rows(SHEET_APPOINTMENTS, **filters)
        tokens_by_id = {t["token_id"]: t for t in self.repo.get_all_records(SHEET_TOKENS)}
        rows.sort(key=lambda r: (r["appointment_date"], r["slot_time"]))
        return [self._to_response(r, tokens_by_id.get(r.get("token_id", ""))) for r in rows]

    def _create_appointment_and_token(
        self,
        *,
        patient_id: str,
        doctor_id: str,
        department_id: str,
        appointment_date: str,
        slot_time: str,
        booking_type: BookingType,
        status_val: AppointmentStatus,
        reason: str,
        actor: CurrentUser,
        arrived_at: str = "",
    ):
        now = utc_now_iso()
        appointment_id = new_id("apt")
        doc = self.repo.get_by_id(SHEET_DOCTORS, doctor_id)
        doctor_name = doc["full_name"] if doc else "Doctor"

        token_row = self._issue_token(
            appointment_id=appointment_id,
            patient_id=patient_id,
            doctor_id=doctor_id,
            queue_date=appointment_date,
            doctor_name=doctor_name,
            arrived_at=arrived_at,
        )

        appt_row = self.repo.append_row(
            SHEET_APPOINTMENTS,
            {
                "appointment_id": appointment_id,
                "patient_id": patient_id,
                "doctor_id": doctor_id,
                "department_id": department_id,
                "appointment_date": appointment_date,
                "slot_time": slot_time,
                "booking_type": booking_type.value,
                "status": status_val.value,
                "reason": reason.strip(),
                "token_id": token_row["token_id"],
                "booked_by_role": actor.role.value,
                "booked_by_id": actor.user_id,
                "created_at": now,
                "updated_at": now,
            },
        )
        return appt_row, token_row

    def _issue_token(
        self,
        *,
        appointment_id: str,
        patient_id: str,
        doctor_id: str,
        queue_date: str,
        doctor_name: str,
        arrived_at: str = "",
    ) -> dict:
        existing_tokens = self.repo.find_rows(
            SHEET_TOKENS, doctor_id=doctor_id, queue_date=queue_date
        )
        next_num = (
            max((parse_int(t.get("token_number", "0"), 0) for t in existing_tokens), default=0)
            + 1
        )
        active_ahead = sum(
            1
            for t in existing_tokens
            if t["status"] in {TokenStatus.WAITING.value, TokenStatus.CALLED.value}
        )
        initials = "".join(part[0] for part in doctor_name.replace("Dr.", "").split() if part)[:3].upper() or "OPD"
        compact_date = queue_date.replace("-", "")
        token_code = f"{initials}-{compact_date}-{next_num:03d}"

        now = utc_now_iso()
        token_id = new_id("tok")
        return self.repo.append_row(
            SHEET_TOKENS,
            {
                "token_id": token_id,
                "token_number": str(next_num),
                "token_code": token_code,
                "appointment_id": appointment_id,
                "patient_id": patient_id,
                "doctor_id": doctor_id,
                "queue_date": queue_date,
                "queue_position": str(active_ahead + 1),
                "status": TokenStatus.WAITING.value,
                "arrived_at": arrived_at,
                "called_at": "",
                "consultation_started_at": "",
                "consultation_ended_at": "",
                "estimated_wait_minutes": "0",
                "created_at": now,
                "updated_at": now,
            },
        )

    def _send_appointment_email(
        self,
        *,
        patient: dict,
        doctor_name: str,
        appointment_id: str,
        event_type: str,
        subject: str,
        body: str,
    ) -> None:
        if not patient.get("email"):
            return
        self.email.send_and_track(
            recipient_email=patient["email"],
            recipient_type="PATIENT",
            patient_id=patient["patient_id"],
            appointment_id=appointment_id,
            event_type=event_type,
            subject=subject,
            body=body,
        )

    @staticmethod
    def _resolve_patient_id(requested_patient_id: Optional[str], actor: CurrentUser) -> str:
        if actor.role == UserRole.PATIENT:
            if not actor.patient_id:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid patient profile.")
            if requested_patient_id and requested_patient_id != actor.patient_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Patients can only book appointments for themselves.",
                )
            return actor.patient_id
        if not requested_patient_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="patient_id is required when staff books an appointment.",
            )
        return requested_patient_id

    @staticmethod
    def _to_response(appt: dict, token: Optional[dict]) -> AppointmentResponse:
        return AppointmentResponse(
            appointment_id=appt["appointment_id"],
            patient_id=appt["patient_id"],
            doctor_id=appt["doctor_id"],
            department_id=appt["department_id"],
            appointment_date=appt["appointment_date"],
            slot_time=appt["slot_time"],
            booking_type=BookingType(appt["booking_type"]),
            status=AppointmentStatus(appt["status"]),
            reason=appt.get("reason", ""),
            token_id=appt.get("token_id", ""),
            token_code=token.get("token_code") if token else None,
            estimated_wait_minutes=(
                parse_int(token.get("estimated_wait_minutes", "0"), 0) if token else None
            ),
            booked_by_role=appt.get("booked_by_role", ""),
            booked_by_id=appt.get("booked_by_id", ""),
            created_at=appt["created_at"],
            updated_at=appt["updated_at"],
        )
