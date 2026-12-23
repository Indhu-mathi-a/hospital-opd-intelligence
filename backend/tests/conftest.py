from typing import List, Tuple
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.dependencies import ServiceContainer
from app.main import create_app
from app.storage.sheets_client import InMemorySheetRepository


class FakeSmtpRecorder:
    def __init__(self, should_fail: bool = False) -> None:
        self.should_fail = should_fail
        self.sent_messages: List[Tuple[str, str, str]] = []

    def send(self, recipient_email: str, subject: str, body: str) -> None:
        if self.should_fail:
            raise RuntimeError("Simulated Gmail SMTP authentication failure")
        self.sent_messages.append((recipient_email, subject, body))


@pytest.fixture
def test_settings() -> Settings:
    return Settings(
        jwt_secret_key="test-secret-key-for-hospital-opd-intelligence-suite",
        bootstrap_admin_name="Test Admin",
        bootstrap_admin_email="admin@opd-test.org",
        bootstrap_admin_password="AdminPassword123!",
        smtp_user="opd@gmail.com",
        smtp_password="app-password-16ch",
    )


@pytest.fixture
def smtp_recorder() -> FakeSmtpRecorder:
    return FakeSmtpRecorder()


@pytest.fixture
def container(test_settings: Settings, smtp_recorder: FakeSmtpRecorder) -> ServiceContainer:
    repo = InMemorySheetRepository()
    repo.ensure_worksheets_exist()
    svc = ServiceContainer(repo=repo, settings=test_settings)
    svc.email._send_via_smtp = smtp_recorder.send  # type: ignore[method-assign]
    svc.auth.ensure_bootstrap_admin()
    return svc


@pytest.fixture
def client(container: ServiceContainer) -> TestClient:
    app = create_app(container=container)
    return TestClient(app)


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def admin_token(client: TestClient) -> str:
    resp = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "admin@opd-test.org", "password": "AdminPassword123!"},
    )
    assert resp.status_code == 200
    return resp.json()["access_token"]
