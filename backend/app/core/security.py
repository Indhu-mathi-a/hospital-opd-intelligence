from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from enum import Enum
from typing import Callable, Iterable, Optional

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import Settings, get_settings


class UserRole(str, Enum):
    ADMIN = "ADMIN"
    RECEPTIONIST = "RECEPTIONIST"
    DOCTOR = "DOCTOR"
    PATIENT = "PATIENT"


STAFF_ROLES = {UserRole.ADMIN, UserRole.RECEPTIONIST, UserRole.DOCTOR}


@dataclass(frozen=True)
class CurrentUser:
    user_id: str
    email: str
    full_name: str
    role: UserRole
    doctor_id: Optional[str] = None
    patient_id: Optional[str] = None


bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using bcrypt with a fresh salt."""
    if not plain_password or len(plain_password) < 6:
        raise ValueError("Password must be at least 6 characters long.")
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    if not plain_password or not password_hash:
        return False
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(
    *,
    subject: str,
    email: str,
    full_name: str,
    role: UserRole,
    doctor_id: Optional[str] = None,
    patient_id: Optional[str] = None,
    settings: Optional[Settings] = None,
) -> str:
    cfg = settings or get_settings()
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=cfg.access_token_expire_minutes)
    payload = {
        "sub": subject,
        "email": email,
        "full_name": full_name,
        "role": role.value,
        "doctor_id": doctor_id,
        "patient_id": patient_id,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    return jwt.encode(payload, cfg.jwt_secret_key, algorithm=cfg.jwt_algorithm)


def decode_access_token(token: str, settings: Optional[Settings] = None) -> CurrentUser:
    cfg = settings or get_settings()
    try:
        payload = jwt.decode(token, cfg.jwt_secret_key, algorithms=[cfg.jwt_algorithm])
        role = UserRole(payload["role"])
        return CurrentUser(
            user_id=str(payload["sub"]),
            email=str(payload["email"]),
            full_name=str(payload.get("full_name", "")),
            role=role,
            doctor_id=payload.get("doctor_id") or None,
            patient_id=payload.get("patient_id") or None,
        )
    except (jwt.PyJWTError, KeyError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication credentials.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> CurrentUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    container = getattr(request.app.state, "container", None)
    settings = container.settings if container is not None else get_settings()
    return decode_access_token(credentials.credentials, settings=settings)


def require_roles(*allowed_roles: UserRole) -> Callable[[CurrentUser], CurrentUser]:
    allowed = set(allowed_roles)

    def _dependency(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if current_user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{current_user.role.value}' is not authorized for this operation.",
            )
        return current_user

    return _dependency


def ensure_staff_or_self_patient(current_user: CurrentUser, target_patient_id: str) -> None:
    """Ensure a patient can only access their own records while staff can access patient records."""
    if current_user.role in STAFF_ROLES:
        return
    if current_user.role == UserRole.PATIENT and current_user.patient_id == target_patient_id:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to access this patient record.",
    )


def ensure_admin_or_linked_doctor(current_user: CurrentUser, target_doctor_id: str) -> None:
    """Ensure a doctor can only mutate their own queue/availability unless user is Admin or Receptionist."""
    if current_user.role in {UserRole.ADMIN, UserRole.RECEPTIONIST}:
        return
    if current_user.role == UserRole.DOCTOR and current_user.doctor_id == target_doctor_id:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to perform this action for the specified doctor.",
    )
