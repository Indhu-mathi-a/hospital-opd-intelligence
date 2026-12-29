from unittest.mock import MagicMock

import pytest

from app.core.config import Settings
from app.services.email_service import EmailService
from app.storage.sheets_client import GoogleSheetsClient, InMemorySheetRepository, SheetsStorageError
from app.storage.sheets_schema import WORKSHEET_SCHEMAS


def test_email_service_fails_honestly_when_smtp_not_configured():
    repo = InMemorySheetRepository()
    repo.ensure_worksheets_exist()
    settings = Settings(smtp_user="", smtp_password="")
    svc = EmailService(repo=repo, settings=settings)

    result = svc.send_and_track(
        recipient_email="patient@example.com",
        patient_id="pat_1",
        appointment_id="apt_1",
        event_type="APPOINTMENT_CONFIRMATION",
        subject="Test",
        body="Body",
    )
    assert result.delivered is False
    assert result.notification.status.value == "FAILED"
    assert "not configured" in result.notification.error_message


def test_email_service_falls_back_to_ssl_465_on_network_unreachable(monkeypatch):
    repo = InMemorySheetRepository()
    repo.ensure_worksheets_exist()
    settings = Settings(
        smtp_host="smtp.gmail.com",
        smtp_port=587,
        smtp_user="clinic@example.com",
        smtp_password="app-password-1234",
    )
    svc = EmailService(repo=repo, settings=settings)

    def fail_starttls(*args, **kwargs):
        raise OSError(101, "Network is unreachable")

    ssl_calls = []

    def ok_ssl(host, port, msg):
        ssl_calls.append((host, port, msg["To"]))

    monkeypatch.setattr(svc, "_send_via_starttls", fail_starttls)
    monkeypatch.setattr(svc, "_send_via_ssl", ok_ssl)

    result = svc.send_and_track(
        recipient_email="patient@example.com",
        patient_id="pat_1",
        appointment_id="apt_1",
        event_type="APPOINTMENT_CONFIRMATION",
        subject="Test",
        body="Body",
    )
    assert result.delivered is True
    assert result.notification.status.value == "SENT"
    assert ssl_calls == [("smtp.gmail.com", 465, "patient@example.com")]


def test_email_service_uses_https_webhook_when_configured(monkeypatch):
    repo = InMemorySheetRepository()
    repo.ensure_worksheets_exist()
    settings = Settings(
        email_webhook_url="https://script.google.com/macros/s/demo/exec",
        email_webhook_secret="secret-token",
    )
    svc = EmailService(repo=repo, settings=settings)

    captured = []

    class DummyResp:
        status_code = 200
        text = "ok"

    def fake_post(url, json, follow_redirects, timeout):
        captured.append((url, json, follow_redirects))
        return DummyResp()

    monkeypatch.setattr("app.services.email_service.httpx.post", fake_post)

    result = svc.send_and_track(
        recipient_email="patient@example.com",
        patient_id="pat_1",
        appointment_id="apt_1",
        event_type="APPOINTMENT_CONFIRMATION",
        subject="Appointment Confirmed",
        body="Confirmed body",
    )
    assert result.delivered is True
    assert result.notification.status.value == "SENT"
    assert captured[0][0] == "https://script.google.com/macros/s/demo/exec"
    assert captured[0][1]["secret"] == "secret-token"


def test_google_sheets_client_requires_credentials():
    settings = Settings(
        google_spreadsheet_id="",
        google_service_account_file="",
        google_service_account_json="",
    )
    client = GoogleSheetsClient(settings=settings)
    with pytest.raises(SheetsStorageError):
        client.get_all_records("Patients")


def test_google_sheets_client_creates_missing_tabs_and_parses_rows():
    settings = Settings(
        google_spreadsheet_id="sheet_123",
        google_service_account_json='{"type": "service_account"}',
    )
    client = GoogleSheetsClient(settings=settings, max_retries=1)

    mock_service = MagicMock()
    mock_spreadsheets = mock_service.spreadsheets.return_value
    mock_spreadsheets.get.return_value.execute.return_value = {
        "sheets": [{"properties": {"title": "Patients"}}, {"properties": {"title": "Doctors"}}]
    }
    def values_get(spreadsheetId, range):
        tab_name = range.split("!")[0]
        mock_call = MagicMock()
        if tab_name == "Patients":
            mock_call.execute.return_value = {
                "values": [WORKSHEET_SCHEMAS["Patients"], ["pat_1", "Alice", "alice@example.com"]]
            }
        else:
            mock_call.execute.return_value = {"values": []}
        return mock_call

    mock_spreadsheets.values.return_value.get.side_effect = values_get
    client._service = mock_service

    created = client.ensure_worksheets_exist()
    assert len(created) == len(WORKSHEET_SCHEMAS) - 2
    assert "Patients" not in created
    assert "Appointments" in created

    rows = client.get_all_records("Patients")
    assert len(rows) == 1
    assert rows[0]["patient_id"] == "pat_1"
    assert rows[0]["full_name"] == "Alice"
    assert rows[0]["email"] == "alice@example.com"
    assert rows[0]["phone"] == ""


def test_root_and_health_endpoints(client):
    root_resp = client.get("/")
    assert root_resp.status_code == 200
    assert root_resp.json()["docs"] == "/docs"

    head_root = client.head("/")
    assert head_root.status_code == 200

    health_resp = client.get("/health")
    assert health_resp.status_code == 200
    assert health_resp.json()["status"] == "ok"

    head_health = client.head("/health")
    assert head_health.status_code == 200

