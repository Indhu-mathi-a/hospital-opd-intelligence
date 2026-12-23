from typing import List, Optional
from fastapi import HTTPException, status

from app.core.config import Settings
from app.core.locks import concurrency_manager
from app.core.security import (
    CurrentUser,
    UserRole,
    create_access_token,
    hash_password,
    verify_password,
)
from app.schemas.auth import (
    LoginRequest,
    PatientRegisterRequest,
    StaffCreateRequest,
    StaffResponse,
    StaffUpdateRequest,
    TokenAuthResponse,
)
from app.schemas.patient import PatientResponse
from app.services.audit_service import AuditService
from app.services.common import new_id, parse_bool, utc_now_iso
from app.storage.sheets_client import BaseSheetRepository
from app.storage.sheets_schema import SHEET_DOCTORS, SHEET_PATIENTS, SHEET_STAFF


class AuthService:
    """Handles patient & staff authentication, Admin-governed staff creation, and RBAC."""

    def __init__(
        self,
        repo: BaseSheetRepository,
        settings: Settings,
        audit_service: AuditService,
    ) -> None:
        self.repo = repo
        self.settings = settings
        self.audit = audit_service

    def register_patient(self, payload: PatientRegisterRequest) -> TokenAuthResponse:
        normalized_email = payload.email.strip().lower()
        normalized_phone = payload.phone.strip()

        with concurrency_manager.acquire("patients:write"):
            existing = self.repo.get_all_records(SHEET_PATIENTS)
            for row in existing:
                if row.get("email", "").strip().lower() == normalized_email:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="A patient account with this email already exists.",
                    )
                if row.get("phone", "").strip() == normalized_phone:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="A patient account with this phone number already exists.",
                    )

            now = utc_now_iso()
            patient_id = new_id("pat")
            self.repo.append_row(
                SHEET_PATIENTS,
                {
                    "patient_id": patient_id,
                    "full_name": payload.full_name.strip(),
                    "email": normalized_email,
                    "phone": normalized_phone,
                    "date_of_birth": payload.date_of_birth,
                    "gender": payload.gender.strip(),
                    "address": payload.address.strip(),
                    "password_hash": hash_password(payload.password),
                    "is_active": "true",
                    "created_at": now,
                    "updated_at": now,
                },
            )

        token = create_access_token(
            subject=patient_id,
            email=normalized_email,
            full_name=payload.full_name.strip(),
            role=UserRole.PATIENT,
            patient_id=patient_id,
            settings=self.settings,
        )
        return TokenAuthResponse(
            access_token=token,
            role=UserRole.PATIENT,
            user_id=patient_id,
            full_name=payload.full_name.strip(),
            email=normalized_email,
            patient_id=patient_id,
        )

    def login_patient(self, payload: LoginRequest) -> TokenAuthResponse:
        normalized_email = payload.email.strip().lower()
        patients = self.repo.get_all_records(SHEET_PATIENTS)
        patient = next(
            (p for p in patients if p.get("email", "").strip().lower() == normalized_email),
            None,
        )
        if not patient or not verify_password(payload.password, patient.get("password_hash", "")):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password.",
            )
        if not parse_bool(patient.get("is_active", "true")):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Patient account is deactivated.",
            )

        token = create_access_token(
            subject=patient["patient_id"],
            email=patient["email"],
            full_name=patient["full_name"],
            role=UserRole.PATIENT,
            patient_id=patient["patient_id"],
            settings=self.settings,
        )
        return TokenAuthResponse(
            access_token=token,
            role=UserRole.PATIENT,
            user_id=patient["patient_id"],
            full_name=patient["full_name"],
            email=patient["email"],
            patient_id=patient["patient_id"],
        )

    def login_staff(self, payload: LoginRequest) -> TokenAuthResponse:
        normalized_email = payload.email.strip().lower()
        staff_rows = self.repo.get_all_records(SHEET_STAFF)
        staff = next(
            (s for s in staff_rows if s.get("email", "").strip().lower() == normalized_email),
            None,
        )
        if not staff or not verify_password(payload.password, staff.get("password_hash", "")):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid staff email or password.",
            )
        if not parse_bool(staff.get("is_active", "true")):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Staff account is deactivated. Contact Hospital Admin.",
            )

        role = UserRole(staff["role"])
        doctor_id = staff.get("doctor_id") or None
        token = create_access_token(
            subject=staff["staff_id"],
            email=staff["email"],
            full_name=staff["full_name"],
            role=role,
            doctor_id=doctor_id,
            settings=self.settings,
        )
        return TokenAuthResponse(
            access_token=token,
            role=role,
            user_id=staff["staff_id"],
            full_name=staff["full_name"],
            email=staff["email"],
            doctor_id=doctor_id,
        )

    def create_staff_account(
        self,
        payload: StaffCreateRequest,
        actor: CurrentUser,
    ) -> StaffResponse:
        if payload.role not in {UserRole.RECEPTIONIST, UserRole.DOCTOR}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only RECEPTIONIST or DOCTOR staff accounts can be created.",
            )

        normalized_email = payload.email.strip().lower()
        requested_doctor_id = (payload.doctor_id or "").strip()

        if payload.role == UserRole.RECEPTIONIST and requested_doctor_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Receptionist accounts cannot be linked to a doctor profile.",
            )
        if payload.role == UserRole.DOCTOR and not requested_doctor_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Doctor staff accounts must be linked to an active doctor profile.",
            )

        with concurrency_manager.acquire("staff:write", "doctors:write"):
            existing = self.repo.get_all_records(SHEET_STAFF)
            if any(s.get("email", "").strip().lower() == normalized_email for s in existing):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="A staff account with this email already exists.",
                )

            if payload.role == UserRole.DOCTOR:
                doc = self.repo.get_by_id(SHEET_DOCTORS, requested_doctor_id)
                if not doc:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail=f"Linked doctor profile '{requested_doctor_id}' not found.",
                    )
                if not parse_bool(doc.get("is_active", "true")):
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Cannot link staff account to an inactive doctor profile.",
                    )
                if any(
                    s.get("doctor_id") == requested_doctor_id
                    and parse_bool(s.get("is_active", "true"))
                    for s in existing
                ):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="This doctor profile is already linked to an active staff account.",
                    )

            now = utc_now_iso()
            staff_id = new_id("stf")
            row = self.repo.append_row(
                SHEET_STAFF,
                {
                    "staff_id": staff_id,
                    "full_name": payload.full_name.strip(),
                    "email": normalized_email,
                    "role": payload.role.value,
                    "doctor_id": requested_doctor_id if payload.role == UserRole.DOCTOR else "",
                    "password_hash": hash_password(payload.password),
                    "is_active": "true",
                    "created_at": now,
                    "updated_at": now,
                },
            )

            if payload.role == UserRole.DOCTOR:
                self.repo.update_row_by_key(
                    SHEET_DOCTORS,
                    "doctor_id",
                    requested_doctor_id,
                    {"staff_id": staff_id, "updated_at": now},
                )

        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="CREATE_STAFF_ACCOUNT",
            entity_type="STAFF",
            entity_id=staff_id,
            details={
                "email": normalized_email,
                "role": payload.role.value,
                "doctor_id": requested_doctor_id or None,
            },
        )
        return self._to_staff_response(row)

    def update_staff_account(
        self,
        staff_id: str,
        payload: StaffUpdateRequest,
        actor: CurrentUser,
    ) -> StaffResponse:
        with concurrency_manager.acquire("staff:write", "doctors:write"):
            all_staff = self.repo.get_all_records(SHEET_STAFF)
            existing = next((s for s in all_staff if s.get("staff_id") == staff_id), None)
            if not existing:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Staff account not found."
                )

            now = utc_now_iso()
            updates: dict = {"updated_at": now}
            audit_fields: list[str] = []

            if payload.full_name is not None:
                updates["full_name"] = payload.full_name.strip()
                audit_fields.append("full_name")

            if payload.email is not None:
                norm_email = payload.email.strip().lower()
                if any(
                    s.get("staff_id") != staff_id
                    and s.get("email", "").strip().lower() == norm_email
                    for s in all_staff
                ):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Another staff account already uses this email address.",
                    )
                updates["email"] = norm_email
                audit_fields.append("email")

            if payload.password is not None:
                updates["password_hash"] = hash_password(payload.password)
                audit_fields.append("password_updated")

            if payload.doctor_id is not None:
                new_doc_id = payload.doctor_id.strip()
                staff_role = UserRole(existing["role"])
                if staff_role != UserRole.DOCTOR:
                    if new_doc_id:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail=f"Role '{staff_role.value}' cannot be linked to a doctor profile.",
                        )
                else:
                    if not new_doc_id:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Doctor staff accounts must remain linked to an active doctor profile.",
                        )
                    old_doc_id = existing.get("doctor_id", "")
                    if new_doc_id != old_doc_id:
                        doc = self.repo.get_by_id(SHEET_DOCTORS, new_doc_id)
                        if not doc:
                            raise HTTPException(
                                status_code=status.HTTP_404_NOT_FOUND,
                                detail=f"Linked doctor profile '{new_doc_id}' not found.",
                            )
                        if not parse_bool(doc.get("is_active", "true")):
                            raise HTTPException(
                                status_code=status.HTTP_400_BAD_REQUEST,
                                detail="Cannot link staff account to an inactive doctor profile.",
                            )
                        if any(
                            s.get("staff_id") != staff_id
                            and s.get("doctor_id") == new_doc_id
                            and parse_bool(s.get("is_active", "true"))
                            for s in all_staff
                        ):
                            raise HTTPException(
                                status_code=status.HTTP_409_CONFLICT,
                                detail="This doctor profile is already linked to another active staff account.",
                            )
                        if old_doc_id:
                            old_doc = self.repo.get_by_id(SHEET_DOCTORS, old_doc_id)
                            if old_doc and old_doc.get("staff_id") == staff_id:
                                self.repo.update_row_by_key(
                                    SHEET_DOCTORS,
                                    "doctor_id",
                                    old_doc_id,
                                    {"staff_id": "", "updated_at": now},
                                )
                        self.repo.update_row_by_key(
                            SHEET_DOCTORS,
                            "doctor_id",
                            new_doc_id,
                            {"staff_id": staff_id, "updated_at": now},
                        )
                    updates["doctor_id"] = new_doc_id
                    audit_fields.append("doctor_id")

            updated = self.repo.update_row_by_key(SHEET_STAFF, "staff_id", staff_id, updates)

        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="UPDATE_STAFF_ACCOUNT",
            entity_type="STAFF",
            entity_id=staff_id,
            details={"fields": audit_fields},
        )
        return self._to_staff_response(updated)

    def set_staff_active_status(
        self,
        staff_id: str,
        is_active: bool,
        actor: CurrentUser,
    ) -> StaffResponse:
        if staff_id == actor.user_id and not is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Admin cannot deactivate their own active account.",
            )
        with concurrency_manager.acquire("staff:write", "doctors:write"):
            all_staff = self.repo.get_all_records(SHEET_STAFF)
            existing = next((s for s in all_staff if s.get("staff_id") == staff_id), None)
            if not existing:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Staff account not found."
                )

            now = utc_now_iso()
            if (
                is_active
                and existing.get("role") == UserRole.DOCTOR.value
                and existing.get("doctor_id")
            ):
                linked_doc_id = existing["doctor_id"]
                if any(
                    s.get("staff_id") != staff_id
                    and s.get("doctor_id") == linked_doc_id
                    and parse_bool(s.get("is_active", "true"))
                    for s in all_staff
                ):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Cannot reactivate: linked doctor profile is already assigned to another active staff account.",
                    )
                doc = self.repo.get_by_id(SHEET_DOCTORS, linked_doc_id)
                if doc:
                    self.repo.update_row_by_key(
                        SHEET_DOCTORS,
                        "doctor_id",
                        linked_doc_id,
                        {"staff_id": staff_id, "updated_at": now},
                    )

            updated = self.repo.update_row_by_key(
                SHEET_STAFF,
                "staff_id",
                staff_id,
                {"is_active": "true" if is_active else "false", "updated_at": now},
            )
        self.audit.log(
            actor_id=actor.user_id,
            actor_role=actor.role.value,
            action="UPDATE_STAFF_STATUS",
            entity_type="STAFF",
            entity_id=staff_id,
            details={"is_active": is_active},
        )
        return self._to_staff_response(updated)

    def list_staff(self) -> List[StaffResponse]:
        rows = self.repo.get_all_records(SHEET_STAFF)
        return [self._to_staff_response(r) for r in rows]

    def ensure_bootstrap_admin(self) -> Optional[str]:
        """Creates the initial Hospital Admin account if configured and no admin exists yet."""
        if not self.settings.bootstrap_admin_email or not self.settings.bootstrap_admin_password:
            return None
        with concurrency_manager.acquire("staff:write"):
            existing = self.repo.get_all_records(SHEET_STAFF)
            if any(r.get("role") == UserRole.ADMIN.value for r in existing):
                return None
            now = utc_now_iso()
            staff_id = new_id("stf")
            self.repo.append_row(
                SHEET_STAFF,
                {
                    "staff_id": staff_id,
                    "full_name": self.settings.bootstrap_admin_name,
                    "email": self.settings.bootstrap_admin_email.strip().lower(),
                    "role": UserRole.ADMIN.value,
                    "doctor_id": "",
                    "password_hash": hash_password(self.settings.bootstrap_admin_password),
                    "is_active": "true",
                    "created_at": now,
                    "updated_at": now,
                },
            )
            return staff_id

    @staticmethod
    def _to_staff_response(row: dict) -> StaffResponse:
        return StaffResponse(
            staff_id=row["staff_id"],
            full_name=row["full_name"],
            email=row["email"],
            role=UserRole(row["role"]),
            doctor_id=row.get("doctor_id") or None,
            is_active=parse_bool(row.get("is_active", "true")),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )
