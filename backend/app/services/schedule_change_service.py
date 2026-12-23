from datetime import date, timedelta
import json
from typing import List, Optional, Tuple
from fastapi import HTTPException, status

from app.core.locks import concurrency_manager
from app.core.security import CurrentUser
from app.schemas.appointment import AppointmentRescheduleRequest, AppointmentStatus
from app.schemas.hospital import AvailabilityStatus, LeaveBatchResponse, ShiftLeaveRequest, ShiftResponse
from app.schemas.schedule import (
    ProposedRescheduleItem,
    ScheduleChangeResponse,
    ScheduleChangeStatus,
    ScheduleDisruptionRequest,
    ScheduleReviewRequest,
)
from app.services.appointment_service import ACTIVE_APPOINTMENT_STATUSES, AppointmentService
from app.services.audit_service import AuditService
from app.services.common import new_id, parse_bool, time_to_minutes, utc_now_iso
from app.services.email_service import EmailService
from app.services.hospital_service import HospitalService
from app.storage.sheets_client import BaseSheetRepository
from app.storage.sheets_schema import (
    SHEET_APPOINTMENTS,
    SHEET_DOCTORS,
    SHEET_PATIENTS,
    SHEET_SCHEDULE_CHANGES,
)


class ScheduleChangeService:
    """Implements Dynamic Schedule Change Management (Section 4.7):

    1. Record doctor unavailability / disruption
    2. Identify affected appointments
    3. Check alternative doctor availability & slot capacity
    4. Propose suitable alternative slots
    5. Submit proposal for Hospital Admin review
    6. Approve or reject changes
    7. Update approved appointments & issue updated tokens
    8. Notify affected patients via Gmail SMTP with honest status tracking
    9. Preserve schedule change history & audit trail
    """

    def __init__(
        self,
        repo: BaseSheetRepository,
        hospital_service: HospitalService,
        appointment_service: AppointmentService,
        email_service: EmailService,
        audit: AuditService,
    ) -> None:
        self.repo = repo
        self.hospital = hospital_service
        self.appointments = appointment_service
        self.email = email_service
        self.audit = audit

    def create_disruption_proposal(
        self, payload: ScheduleDisruptionRequest, actor: CurrentUser
    ) -> ScheduleChangeResponse:
        doc = self.repo.get_by_id(SHEET_DOCTORS, payload.doctor_id)
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")

        win_start = time_to_minutes(payload.start_time)
        win_end = time_to_minutes(payload.end_time)
        if win_start >= win_end:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Disruption start_time must be earlier than end_time.",
            )

        # Record doctor unavailability/leave window
        self.hospital.record_leave(
            ShiftLeaveRequest(
                doctor_id=payload.doctor_id,
                leave_date=payload.change_date,
                start_time=payload.start_time,
                end_time=payload.end_time,
                leave_reason=payload.reason,
            ),
            actor=actor,
        )
        self.hospital.update_doctor_availability(
            payload.doctor_id, AvailabilityStatus.UNAVAILABLE, actor=actor
        )

        # Identify affected active appointments & create ScheduleChanges proposal
        return self._detect_and_create_proposal(
            doc=doc,
            change_date=payload.change_date,
            start_time=payload.start_time,
            end_time=payload.end_time,
            reason=payload.reason,
            actor=actor,
        )

    def record_leave_range_and_detect_overlaps(
        self, payload: ShiftLeaveRequest, actor: CurrentUser
    ) -> LeaveBatchResponse:
        """Records single or multi-day leave and creates ScheduleChanges proposals for overlapping appointments."""
        try:
            start_dt = date.fromisoformat(payload.leave_date)
            end_dt = (
                date.fromisoformat(payload.leave_end_date)
                if payload.leave_end_date
                else start_dt
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid leave date. Expected YYYY-MM-DD.",
            ) from exc

        if end_dt < start_dt:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="leave_end_date must be on or after leave_date.",
            )
        total_days = (end_dt - start_dt).days + 1
        if total_days > 31:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Leave span cannot exceed 31 days in a single request.",
            )

        doc = self.repo.get_by_id(SHEET_DOCTORS, payload.doctor_id)
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")

        created_leaves: List[ShiftResponse] = []
        schedule_change_ids: List[str] = []
        affected_total = 0

        for offset in range(total_days):
            cur_date = (start_dt + timedelta(days=offset)).isoformat()
            leave_row = self.hospital.record_leave(
                ShiftLeaveRequest(
                    doctor_id=payload.doctor_id,
                    leave_date=cur_date,
                    start_time=payload.start_time,
                    end_time=payload.end_time,
                    leave_reason=payload.leave_reason,
                ),
                actor=actor,
            )
            created_leaves.append(leave_row)

            proposal = self._detect_and_create_proposal(
                doc=doc,
                change_date=cur_date,
                start_time=payload.start_time,
                end_time=payload.end_time,
                reason=payload.leave_reason,
                actor=actor,
                only_if_affected=True,
            )
            if proposal is not None:
                affected_total += len(proposal.affected_appointment_ids)
                schedule_change_ids.append(proposal.change_id)

        return LeaveBatchResponse(
            leaves=created_leaves,
            affected_appointment_count=affected_total,
            schedule_change_ids=schedule_change_ids,
        )

    def _detect_and_create_proposal(
        self,
        *,
        doc: dict,
        change_date: str,
        start_time: str,
        end_time: str,
        reason: str,
        actor: CurrentUser,
        only_if_affected: bool = False,
    ) -> Optional[ScheduleChangeResponse]:
        win_start = time_to_minutes(start_time)
        win_end = time_to_minutes(end_time)
        doctor_id = doc["doctor_id"]

        day_appts = self.repo.find_rows(
            SHEET_APPOINTMENTS,
            doctor_id=doctor_id,
            appointment_date=change_date,
        )
        affected = []
        for appt in day_appts:
            if appt["status"] not in ACTIVE_APPOINTMENT_STATUSES:
                continue
            slot = appt.get("slot_time", "")
            if slot == "WALK_IN":
                affected.append(appt)
                continue
            try:
                slot_min = time_to_minutes(slot)
                if win_start <= slot_min < win_end:
                    affected.append(appt)
            except ValueError:
                continue

        if only_if_affected and not affected:
            return None

        dept_doctors = [
            d
            for d in self.hospital.list_doctors(department_id=doc["department_id"], active_only=True)
            if d.doctor_id != doctor_id
        ]

        reserved_slots = set()
        proposals: List[ProposedRescheduleItem] = []

        for appt in affected:
            alt = self._find_best_alternative(
                original_doctor_id=doctor_id,
                original_doctor_name=doc["full_name"],
                alternative_doctors=dept_doctors,
                target_date=change_date,
                reserved_slots=reserved_slots,
            )
            if alt:
                alt_doc_id, alt_doc_name, alt_date, alt_slot = alt
                reserved_slots.add((alt_doc_id, alt_date, alt_slot))
                proposals.append(
                    ProposedRescheduleItem(
                        appointment_id=appt["appointment_id"],
                        patient_id=appt["patient_id"],
                        original_doctor_id=doctor_id,
                        original_date=appt["appointment_date"],
                        original_slot_time=appt["slot_time"],
                        proposed_doctor_id=alt_doc_id,
                        proposed_doctor_name=alt_doc_name,
                        proposed_date=alt_date,
                        proposed_slot_time=alt_slot,
                        resolution_status="PROPOSED_ALTERNATIVE",
                    )
                )
            else:
                proposals.append(
                    ProposedRescheduleItem(
                        appointment_id=appt["appointment_id"],
                        patient_id=appt["patient_id"],
                        original_doctor_id=doctor_id,
                        original_date=appt["appointment_date"],
                        original_slot_time=appt["slot_time"],
                        resolution_status="NO_SLOT_FOUND",
                    )
                )

        now = utc_now_iso()
        change_id = new_id("chg")
        affected_ids = [a["appointment_id"] for a in affected]
        row = self.repo.append_row(
            SHEET_SCHEDULE_CHANGES,
            {
                "change_id": change_id,
                "doctor_id": doctor_id,
                "change_date": change_date,
                "start_time": start_time,
                "end_time": end_time,
                "reason": reason.strip(),
                "affected_appointment_ids": json.dumps(affected_ids),
                "proposed_reschedules_json": json.dumps([p.model_dump() for p in proposals]),
                "status": ScheduleChangeStatus.PENDING_REVIEW.value,
                "requested_by_id": actor.user_id,
                "reviewed_by_id": "",
                "review_notes": "",
                "created_at": now,
                "updated_at": now,
            },
        )
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="CREATE_SCHEDULE_CHANGE_PROPOSAL",
            entity_type="SCHEDULE_CHANGE",
            entity_id=change_id,
            details={"affected_count": len(affected_ids)},
        )
        return self._to_response(row)

    def review_schedule_change(
        self,
        change_id: str,
        payload: ScheduleReviewRequest,
        actor: CurrentUser,
    ) -> ScheduleChangeResponse:
        with concurrency_manager.acquire(f"schedule_change:{change_id}"):
            row = self.repo.get_by_id(SHEET_SCHEDULE_CHANGES, change_id)
            if not row:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Schedule change proposal not found."
                )
            if row["status"] != ScheduleChangeStatus.PENDING_REVIEW.value:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Schedule change already reviewed ({row['status']}).",
                )

            proposals = (
                payload.custom_proposals
                if payload.custom_proposals is not None
                else [
                    ProposedRescheduleItem(**item)
                    for item in json.loads(row.get("proposed_reschedules_json") or "[]")
                ]
            )

            now = utc_now_iso()
            if not payload.approve:
                updated = self.repo.update_row_by_key(
                    SHEET_SCHEDULE_CHANGES,
                    "change_id",
                    change_id,
                    {
                        "status": ScheduleChangeStatus.REJECTED.value,
                        "reviewed_by_id": actor.user_id,
                        "review_notes": payload.review_notes,
                        "updated_at": now,
                    },
                )
                self.audit.log(
                    actor_id=actor.user_id,
                    actor_role=actor.role.value,
                    action="REJECT_SCHEDULE_CHANGE",
                    entity_type="SCHEDULE_CHANGE",
                    entity_id=change_id,
                    details={"review_notes": payload.review_notes},
                )
                return self._to_response(updated)

            # Apply approved reschedules and send schedule change notifications
            for item in proposals:
                if (
                    item.proposed_doctor_id
                    and item.proposed_date
                    and item.proposed_slot_time
                ):
                    try:
                        self.appointments.reschedule_appointment(
                            item.appointment_id,
                            AppointmentRescheduleRequest(
                                new_date=item.proposed_date,
                                new_slot_time=item.proposed_slot_time,
                                new_doctor_id=item.proposed_doctor_id,
                            ),
                            actor=actor,
                        )
                    except HTTPException as exc:
                        item.resolution_status = f"RESCHEDULE_FAILED: {exc.detail}"
                else:
                    # Notify patient of disruption when no auto-slot was assigned
                    appt = self.repo.get_by_id(SHEET_APPOINTMENTS, item.appointment_id)
                    patient = self.repo.get_by_id(SHEET_PATIENTS, item.patient_id)
                    doc = self.repo.get_by_id(SHEET_DOCTORS, row["doctor_id"])
                    if appt and patient and patient.get("email"):
                        doc_name = doc["full_name"] if doc else "your doctor"
                        self.email.send_and_track(
                            recipient_email=patient["email"],
                            recipient_type="PATIENT",
                            patient_id=patient["patient_id"],
                            appointment_id=item.appointment_id,
                            event_type="SCHEDULE_CHANGE_DISRUPTION",
                            subject="Important OPD Schedule Update",
                            body=(
                                f"Dear {patient['full_name']},\n\n"
                                f"Due to unavailability of {doc_name} on {row['change_date']} "
                                f"({row['reason']}), your appointment ({item.appointment_id}) requires rescheduling.\n"
                                f"Please contact reception or log in to select a new slot.\n\n"
                                f"Hospital OPD Intelligence"
                            ),
                        )

            updated = self.repo.update_row_by_key(
                SHEET_SCHEDULE_CHANGES,
                "change_id",
                change_id,
                {
                    "status": ScheduleChangeStatus.APPROVED.value,
                    "proposed_reschedules_json": json.dumps([p.model_dump() for p in proposals]),
                    "reviewed_by_id": actor.user_id,
                    "review_notes": payload.review_notes,
                    "updated_at": now,
                },
            )

        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="APPROVE_SCHEDULE_CHANGE",
            entity_type="SCHEDULE_CHANGE",
            entity_id=change_id,
            details={"proposals_count": len(proposals)},
        )
        return self._to_response(updated)

    def list_schedule_changes(self, status_filter: Optional[str] = None) -> List[ScheduleChangeResponse]:
        rows = (
            self.repo.find_rows(SHEET_SCHEDULE_CHANGES, status=status_filter)
            if status_filter
            else self.repo.get_all_records(SHEET_SCHEDULE_CHANGES)
        )
        rows.sort(key=lambda r: r.get("created_at", ""), reverse=True)
        return [self._to_response(r) for r in rows]

    def _find_best_alternative(
        self,
        *,
        original_doctor_id: str,
        original_doctor_name: str,
        alternative_doctors: list,
        target_date: str,
        reserved_slots: set,
    ) -> Optional[Tuple[str, str, str, str]]:
        # 1. Try other active doctors in the same department on target_date
        for alt_doc in alternative_doctors:
            if alt_doc.availability_status == AvailabilityStatus.UNAVAILABLE:
                continue
            slots = self.appointments.get_available_slots(alt_doc.doctor_id, target_date)
            for s in slots:
                key = (alt_doc.doctor_id, target_date, s.slot_time)
                if s.available and key not in reserved_slots:
                    return (alt_doc.doctor_id, alt_doc.full_name, target_date, s.slot_time)

        # 2. Fallback: look ahead up to 3 days for the original doctor
        base = date.fromisoformat(target_date)
        for offset in range(1, 4):
            next_date = (base + timedelta(days=offset)).isoformat()
            slots = self.appointments.get_available_slots(original_doctor_id, next_date)
            for s in slots:
                key = (original_doctor_id, next_date, s.slot_time)
                if s.available and key not in reserved_slots:
                    return (original_doctor_id, original_doctor_name, next_date, s.slot_time)
        return None

    @staticmethod
    def _to_response(row: dict) -> ScheduleChangeResponse:
        affected_ids = json.loads(row.get("affected_appointment_ids") or "[]")
        proposals_raw = json.loads(row.get("proposed_reschedules_json") or "[]")
        return ScheduleChangeResponse(
            change_id=row["change_id"],
            doctor_id=row["doctor_id"],
            change_date=row["change_date"],
            start_time=row["start_time"],
            end_time=row["end_time"],
            reason=row["reason"],
            affected_appointment_ids=affected_ids,
            proposed_reschedules=[ProposedRescheduleItem(**p) for p in proposals_raw],
            status=ScheduleChangeStatus(row["status"]),
            requested_by_id=row["requested_by_id"],
            reviewed_by_id=row.get("reviewed_by_id", ""),
            review_notes=row.get("review_notes", ""),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )
