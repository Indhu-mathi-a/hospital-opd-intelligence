import secrets
from typing import List, Optional
from fastapi import HTTPException, status

from app.core.locks import concurrency_manager
from app.core.security import CurrentUser, hash_password
from app.schemas.patient import (
    DuplicatePatientCandidate,
    PatientCreateByStaffRequest,
    PatientResponse,
    PatientUpdateRequest,
)
from app.services.audit_service import AuditService
from app.services.common import new_id, parse_bool, utc_now_iso
from app.storage.sheets_client import BaseSheetRepository
from app.storage.sheets_schema import SHEET_PATIENTS


class PatientService:
    """Manages patient registration by staff, profile management, search, and duplicate identification."""

    def __init__(self, repo: BaseSheetRepository, audit: AuditService) -> None:
        self.repo = repo
        self.audit = audit

    def find_duplicates(
        self,
        *,
        email: Optional[str] = None,
        phone: Optional[str] = None,
        full_name: Optional[str] = None,
        date_of_birth: Optional[str] = None,
    ) -> List[DuplicatePatientCandidate]:
        rows = self.repo.get_all_records(SHEET_PATIENTS)
        norm_email = email.strip().lower() if email else ""
        norm_phone = phone.strip() if phone else ""
        norm_name = full_name.strip().lower() if full_name else ""
        norm_dob = date_of_birth.strip() if date_of_birth else ""

        matches: List[DuplicatePatientCandidate] = []
        for row in rows:
            reasons: List[str] = []
            if norm_email and row.get("email", "").strip().lower() == norm_email:
                reasons.append("matching_email")
            if norm_phone and row.get("phone", "").strip() == norm_phone:
                reasons.append("matching_phone")
            if (
                norm_name
                and norm_dob
                and row.get("full_name", "").strip().lower() == norm_name
                and row.get("date_of_birth", "").strip() == norm_dob
            ):
                reasons.append("matching_name_and_dob")
            if reasons:
                matches.append(
                    DuplicatePatientCandidate(
                        patient_id=row["patient_id"],
                        full_name=row["full_name"],
                        email=row["email"],
                        phone=row["phone"],
                        date_of_birth=row["date_of_birth"],
                        match_reason=", ".join(reasons),
                    )
                )
        return matches

    def create_patient_by_staff(
        self, payload: PatientCreateByStaffRequest, actor: CurrentUser
    ) -> PatientResponse:
        normalized_email = payload.email.strip().lower()
        normalized_phone = payload.phone.strip()

        with concurrency_manager.acquire("patients:write"):
            duplicates = self.find_duplicates(
                email=normalized_email,
                phone=normalized_phone,
                full_name=payload.full_name,
                date_of_birth=payload.date_of_birth,
            )
            if duplicates:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "message": "Potential duplicate patient record found.",
                        "duplicates": [d.model_dump() for d in duplicates],
                    },
                )

            raw_password = payload.password or secrets.token_urlsafe(12)
            now = utc_now_iso()
            patient_id = new_id("pat")
            row = self.repo.append_row(
                SHEET_PATIENTS,
                {
                    "patient_id": patient_id,
                    "full_name": payload.full_name.strip(),
                    "email": normalized_email,
                    "phone": normalized_phone,
                    "date_of_birth": payload.date_of_birth,
                    "gender": payload.gender.strip(),
                    "address": payload.address.strip(),
                    "password_hash": hash_password(raw_password),
                    "is_active": "true",
                    "created_at": now,
                    "updated_at": now,
                },
            )
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="REGISTER_PATIENT_BY_STAFF",
            entity_type="PATIENT",
            entity_id=patient_id,
            details={"email": normalized_email},
        )
        return self._to_response(row)

    def get_patient(self, patient_id: str) -> PatientResponse:
        row = self.repo.get_by_id(SHEET_PATIENTS, patient_id)
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")
        return self._to_response(row)

    def search_patients(self, query: str = "") -> List[PatientResponse]:
        rows = self.repo.get_all_records(SHEET_PATIENTS)
        q = query.strip().lower()
        if not q:
            return [self._to_response(r) for r in rows]
        filtered = [
            r
            for r in rows
            if q in r.get("full_name", "").lower()
            or q in r.get("email", "").lower()
            or q in r.get("phone", "").lower()
            or q in r.get("patient_id", "").lower()
        ]
        return [self._to_response(r) for r in filtered]

    def update_patient(
        self, patient_id: str, payload: PatientUpdateRequest, actor: CurrentUser
    ) -> PatientResponse:
        existing = self.repo.get_by_id(SHEET_PATIENTS, patient_id)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")

        updates = {"updated_at": utc_now_iso()}
        if payload.full_name is not None:
            updates["full_name"] = payload.full_name.strip()
        if payload.phone is not None:
            updates["phone"] = payload.phone.strip()
        if payload.date_of_birth is not None:
            updates["date_of_birth"] = payload.date_of_birth
        if payload.gender is not None:
            updates["gender"] = payload.gender.strip()
        if payload.address is not None:
            updates["address"] = payload.address.strip()

        updated = self.repo.update_row_by_key(SHEET_PATIENTS, "patient_id", patient_id, updates)
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="UPDATE_PATIENT",
            entity_type="PATIENT",
            entity_id=patient_id,
            details={"fields": list(updates.keys())},
        )
        return self._to_response(updated)

    @staticmethod
    def _to_response(row: dict) -> PatientResponse:
        return PatientResponse(
            patient_id=row["patient_id"],
            full_name=row["full_name"],
            email=row["email"],
            phone=row["phone"],
            date_of_birth=row["date_of_birth"],
            gender=row["gender"],
            address=row.get("address", ""),
            is_active=parse_bool(row.get("is_active", "true")),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )
