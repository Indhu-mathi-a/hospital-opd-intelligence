from datetime import datetime, timezone
from typing import Dict, List, Optional

from app.core.locks import concurrency_manager
from app.schemas.hospital import AvailabilityStatus
from app.schemas.queue import TokenStatus, WaitingTimeDetailResponse
from app.services.common import parse_int, parse_iso_datetime, time_to_minutes, utc_now_iso
from app.services.hospital_service import HospitalService
from app.storage.sheets_client import BaseSheetRepository
from app.storage.sheets_schema import SHEET_DOCTORS, SHEET_TOKENS


class WaitingTimeService:
    """Calculates and recalculates estimated waiting times for doctor queues.

    Formula:
      Estimated Waiting Time = Remaining Current Consultation Time
                             + Expected Consultation Time of Patients Ahead
                             + Active Delay Offset
    """

    def __init__(self, repo: BaseSheetRepository, hospital_service: HospitalService) -> None:
        self.repo = repo
        self.hospital = hospital_service

    def recalculate_doctor_queue(
        self, doctor_id: str, queue_date: str, now_utc: Optional[datetime] = None
    ) -> List[Dict[str, str]]:
        """Recalculates queue_position and estimated_wait_minutes for all active tokens of a doctor on queue_date."""
        with concurrency_manager.acquire(f"queue:{doctor_id}:{queue_date}"):
            doc = self.repo.get_by_id(SHEET_DOCTORS, doctor_id)
            if not doc:
                return []

            duration_min = parse_int(doc.get("consultation_duration_min", "15"), 15)
            delay_min = self.hospital.get_active_delay_minutes(doctor_id, queue_date)
            tokens = [
                t
                for t in self.repo.find_rows(SHEET_TOKENS, doctor_id=doctor_id, queue_date=queue_date)
            ]

            current_in_consult = next(
                (t for t in tokens if t["status"] == TokenStatus.IN_CONSULTATION.value),
                None,
            )
            remaining_current = self._compute_remaining_current_min(
                current_in_consult, duration_min, now_utc=now_utc
            )

            waiting_tokens = [
                t
                for t in tokens
                if t["status"] in {TokenStatus.WAITING.value, TokenStatus.CALLED.value}
            ]
            waiting_tokens.sort(key=lambda t: parse_int(t.get("token_number", "0"), 0))

            now_iso = utc_now_iso()
            break_offset = self._compute_break_offset_min(
                doctor_id=doctor_id,
                queue_date=queue_date,
                availability_status=doc.get("availability_status", "AVAILABLE"),
                now_utc=now_utc,
            )
            updated_tokens: List[Dict[str, str]] = []
            for idx, tok in enumerate(waiting_tokens):
                # Position 1 is the next patient to be called (0 patients ahead in waiting queue)
                patients_ahead = idx
                est_wait = remaining_current + (patients_ahead * duration_min) + delay_min + break_offset
                new_pos = idx + 1
                if (
                    tok.get("queue_position") == str(new_pos)
                    and tok.get("estimated_wait_minutes") == str(est_wait)
                ):
                    updated_tokens.append(tok)
                    continue
                updated = self.repo.update_row_by_key(
                    SHEET_TOKENS,
                    "token_id",
                    tok["token_id"],
                    {
                        "queue_position": str(new_pos),
                        "estimated_wait_minutes": str(est_wait),
                        "updated_at": now_iso,
                    },
                )
                updated_tokens.append(updated)
            return updated_tokens

    def get_token_waiting_detail(
        self, token_id: str, now_utc: Optional[datetime] = None
    ) -> Optional[WaitingTimeDetailResponse]:
        tok = self.repo.get_by_id(SHEET_TOKENS, token_id)
        if not tok:
            return None
        doc = self.repo.get_by_id(SHEET_DOCTORS, tok["doctor_id"])
        if not doc:
            return None

        duration_min = parse_int(doc.get("consultation_duration_min", "15"), 15)
        delay_min = self.hospital.get_active_delay_minutes(tok["doctor_id"], tok["queue_date"])
        tokens = self.repo.find_rows(
            SHEET_TOKENS, doctor_id=tok["doctor_id"], queue_date=tok["queue_date"]
        )
        current_in_consult = next(
            (t for t in tokens if t["status"] == TokenStatus.IN_CONSULTATION.value),
            None,
        )
        remaining_current = self._compute_remaining_current_min(
            current_in_consult, duration_min, now_utc=now_utc
        )

        if tok["status"] in {TokenStatus.WAITING.value, TokenStatus.CALLED.value}:
            pos = max(1, parse_int(tok.get("queue_position", "1"), 1))
            patients_ahead = pos - 1
            break_offset = self._compute_break_offset_min(
                doctor_id=tok["doctor_id"],
                queue_date=tok["queue_date"],
                availability_status=doc.get("availability_status", "AVAILABLE"),
                now_utc=now_utc,
            )
            est_wait = remaining_current + (patients_ahead * duration_min) + delay_min + break_offset
        elif tok["status"] == TokenStatus.IN_CONSULTATION.value:
            pos = 0
            patients_ahead = 0
            est_wait = 0
        else:
            pos = 0
            patients_ahead = 0
            est_wait = 0

        return WaitingTimeDetailResponse(
            token_id=tok["token_id"],
            token_code=tok["token_code"],
            doctor_id=tok["doctor_id"],
            queue_date=tok["queue_date"],
            queue_position=pos,
            patients_ahead=patients_ahead,
            consultation_duration_min=duration_min,
            remaining_current_consultation_min=remaining_current,
            delay_offset_min=delay_min,
            estimated_wait_minutes=est_wait,
            doctor_availability=doc.get("availability_status", "AVAILABLE"),
        )

    def _compute_break_offset_min(
        self,
        *,
        doctor_id: str,
        queue_date: str,
        availability_status: str,
        now_utc: Optional[datetime] = None,
    ) -> int:
        if availability_status != AvailabilityStatus.ON_BREAK.value:
            return 0
        shifts = self.hospital.get_effective_shifts_for_date(doctor_id, queue_date)
        now = now_utc or datetime.now(timezone.utc)
        now_min = now.hour * 60 + now.minute
        for s in shifts:
            if s.break_start and s.break_end:
                b_start = time_to_minutes(s.break_start)
                b_end = time_to_minutes(s.break_end)
                if b_start <= now_min < b_end:
                    return b_end - now_min
                return max(0, b_end - b_start)
        return 0

    @staticmethod
    def _compute_remaining_current_min(
        current_token: Optional[Dict[str, str]],
        duration_min: int,
        now_utc: Optional[datetime] = None,
    ) -> int:
        if not current_token:
            return 0
        started_str = current_token.get("consultation_started_at", "")
        if not started_str:
            return duration_min
        try:
            started_dt = parse_iso_datetime(started_str)
            now = now_utc or datetime.now(timezone.utc)
            elapsed_min = max(0, int((now - started_dt).total_seconds() // 60))
            return max(0, duration_min - elapsed_min)
        except ValueError:
            return duration_min
