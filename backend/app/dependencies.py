from fastapi import Request

from app.core.config import Settings, get_settings
from app.services.appointment_service import AppointmentService
from app.services.audit_service import AuditService
from app.services.auth_service import AuthService
from app.services.email_service import EmailService
from app.services.hospital_service import HospitalService
from app.services.patient_service import PatientService
from app.services.queue_service import QueueService
from app.services.report_service import ReportService
from app.services.schedule_change_service import ScheduleChangeService
from app.services.waiting_time_service import WaitingTimeService
from app.storage.sheets_client import BaseSheetRepository, GoogleSheetsClient


class ServiceContainer:
    """Wires repository and domain services for the shared FastAPI backend."""

    def __init__(self, repo: BaseSheetRepository, settings: Settings) -> None:
        self.repo = repo
        self.settings = settings
        self.audit = AuditService(repo)
        self.email = EmailService(repo, settings)
        self.auth = AuthService(repo, settings, self.audit)
        self.hospital = HospitalService(repo, self.audit)
        self.patients = PatientService(repo, self.audit)
        self.waiting_time = WaitingTimeService(repo, self.hospital)
        self.appointments = AppointmentService(
            repo, self.hospital, self.waiting_time, self.email, self.audit
        )
        self.queue = QueueService(repo, self.hospital, self.waiting_time, self.audit)
        self.schedule_changes = ScheduleChangeService(
            repo, self.hospital, self.appointments, self.email, self.audit
        )
        self.reports = ReportService(repo, self.hospital)


def build_default_container(settings: Settings | None = None) -> ServiceContainer:
    cfg = settings or get_settings()
    repo = GoogleSheetsClient(cfg)
    return ServiceContainer(repo=repo, settings=cfg)


def get_container(request: Request) -> ServiceContainer:
    container = getattr(request.app.state, "container", None)
    if container is None:
        container = build_default_container()
        request.app.state.container = container
    return container
