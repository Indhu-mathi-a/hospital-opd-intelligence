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
    body = health_resp.json()
    assert body["status"] == "ok"
    assert body["storage"] == "google_sheets"

    head_health = client.head("/health")
    assert head_health.status_code == 200


def test_email_service_uses_resend_api_when_configured(monkeypatch):
    from app.storage.sheets_schema import SHEET_NOTIFICATIONS

    repo = InMemorySheetRepository()
    repo.ensure_worksheets_exist()
    settings = Settings(
        resend_api_key="re_test_key_123",
        resend_from_email="appointments@citycare.example.org",
        smtp_from_name="City Care Hospital OPD",
    )
    svc = EmailService(repo=repo, settings=settings)

    captured = []

    class DummyResp:
        status_code = 200
        text = '{"id":"re_msg_1"}'

    def fake_post(url, headers, json, timeout):
        captured.append((url, headers, json, timeout))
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
    assert captured[0][0] == "https://api.resend.com/emails"
    assert captured[0][1]["Authorization"] == "Bearer re_test_key_123"
    assert captured[0][2]["from"] == "City Care Hospital OPD <appointments@citycare.example.org>"
    assert captured[0][2]["to"] == ["patient@example.com"]
    logged = repo.find_rows(SHEET_NOTIFICATIONS, appointment_id="apt_1")
    assert len(logged) == 1 and logged[0]["status"] == "SENT"


def test_email_service_resend_handles_failure_and_missing_sender_honestly(monkeypatch):
    from app.storage.sheets_schema import SHEET_NOTIFICATIONS

    repo = InMemorySheetRepository()
    repo.ensure_worksheets_exist()

    # Missing RESEND_FROM_EMAIL
    svc_missing = EmailService(
        repo=repo,
        settings=Settings(resend_api_key="re_test_key", resend_from_email=""),
    )
    res_missing = svc_missing.send_and_track(
        recipient_email="patient@example.com",
        patient_id="pat_1",
        appointment_id="apt_missing",
        event_type="APPOINTMENT_CONFIRMATION",
        subject="Test",
        body="Body",
    )
    assert res_missing.delivered is False
    assert res_missing.notification.status.value == "FAILED"
    assert "RESEND_FROM_EMAIL" in res_missing.notification.error_message

    # Transient 502 retried once, still fails cleanly without crashing caller
    attempts = {"count": 0}

    class FailResp:
        status_code = 502
        text = "Bad Gateway"

    def fake_post(url, headers, json, timeout):
        attempts["count"] += 1
        return FailResp()

    monkeypatch.setattr("app.services.email_service.httpx.post", fake_post)
    svc_fail = EmailService(
        repo=repo,
        settings=Settings(
            resend_api_key="re_test_key",
            resend_from_email="appointments@citycare.example.org",
        ),
    )
    res_fail = svc_fail.send_and_track(
        recipient_email="patient@example.com",
        patient_id="pat_1",
        appointment_id="apt_fail",
        event_type="APPOINTMENT_CONFIRMATION",
        subject="Test",
        body="Body",
    )
    assert attempts["count"] == 2
    assert res_fail.delivered is False
    assert res_fail.notification.status.value == "FAILED"
    logged = repo.find_rows(SHEET_NOTIFICATIONS, appointment_id="apt_fail")
    assert len(logged) == 1 and logged[0]["status"] == "FAILED"


def test_booking_succeeds_and_logs_failed_notification_when_resend_errors(
    client, admin_token, monkeypatch
):
    from tests.conftest import auth_headers

    dept_resp = client.post(
        "/api/v1/admin/departments",
        json={"name": "General Medicine", "description": "Primary clinic"},
        headers=auth_headers(admin_token),
    )
    assert dept_resp.status_code == 201
    dept_id = dept_resp.json()["department_id"]

    doc_resp = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept_id,
            "full_name": "Dr. Kavya Rao",
            "specialization": "General Physician",
            "consultation_duration_min": 15,
        },
        headers=auth_headers(admin_token),
    )
    assert doc_resp.status_code == 201
    doc_id = doc_resp.json()["doctor_id"]

    shift_resp = client.post(
        "/api/v1/staffing/shifts",
        json={
            "doctor_id": doc_id,
            "day_of_week": "THURSDAY",
            "effective_date": "2026-12-31",
            "start_time": "09:00",
            "end_time": "10:00",
        },
        headers=auth_headers(admin_token),
    )
    assert shift_resp.status_code == 201

    reg = client.post(
        "/api/v1/auth/patient/register",
        json={
            "full_name": "Meena Devi",
            "email": "meena@example.com",
            "phone": "+919876500112",
            "date_of_birth": "1972-04-12",
            "gender": "Female",
            "address": "Coimbatore",
            "password": "Password123!",
        },
    )
    assert reg.status_code == 201
    pat_token = reg.json()["access_token"]
    pat_id = reg.json()["patient_id"]

    # Restore real EmailService transport on active container and simulate Resend outage
    container = client.app.state.container
    container.settings.resend_api_key = "re_outage_test"
    container.settings.resend_from_email = "opd@citycare.example.org"
    container.email._send_via_smtp = EmailService._send_via_smtp.__get__(
        container.email, EmailService
    )

    import httpx

    def raise_timeout(*args, **kwargs):
        raise httpx.TimeoutException("Timed out connecting to Resend")

    monkeypatch.setattr("app.services.email_service.httpx.post", raise_timeout)

    book = client.post(
        "/api/v1/appointments",
        json={
            "patient_id": pat_id,
            "doctor_id": doc_id,
            "department_id": dept_id,
            "appointment_date": "2026-12-31",
            "slot_time": "09:00",
            "reason": "Routine checkup",
        },
        headers=auth_headers(pat_token),
    )
    assert book.status_code == 201
    apt_id = book.json()["appointment_id"]

    notif_resp = client.get(
        f"/api/v1/notifications?appointment_id={apt_id}",
        headers=auth_headers(pat_token),
    )
    assert notif_resp.status_code == 200
    notes = notif_resp.json()
    assert len(notes) == 1
    assert notes[0]["status"] == "FAILED"
    assert "Resend API network error" in notes[0]["error_message"]


def test_patient_login_validation_422_and_invalid_doctor_slots_404(client):
    bad_email = client.post(
        "/api/v1/auth/patient/login",
        json={"email": "not-an-email", "password": "Password123"},
    )
    assert bad_email.status_code == 422

    short_pw = client.post(
        "/api/v1/auth/patient/login",
        json={"email": "patient@example.com", "password": "short"},
    )
    assert short_pw.status_code == 422

    bad_doc_slots = client.get(
        "/api/v1/appointments/slots?doctor_id=doc_1&appointment_date=2026-12-31"
    )
    assert bad_doc_slots.status_code == 404


def test_google_sheets_client_bounded_cache_eviction_ttl_and_rest_mode(monkeypatch):
    import time
    from app.storage.sheets_schema import (
        SHEET_AUDIT_LOG,
        SHEET_DEPARTMENTS,
        SHEET_DOCTORS,
        SHEET_PATIENTS,
        SHEET_SHIFTS,
        SHEET_STAFF,
    )

    settings = Settings(
        google_spreadsheet_id="sheet_rest_1",
        google_service_account_json='{"type": "service_account"}',
    )
    client = GoogleSheetsClient(
        settings=settings,
        max_retries=1,
        read_cache_ttl=2.0,
        max_cache_entries=2,
        max_cache_rows_per_sheet=2,
    )

    # Mock REST requests and OAuth token retrieval
    monkeypatch.setattr(client, "_get_access_token", lambda force_refresh=False: "fake-oauth-token")

    rest_calls = []

    def fake_rest_request(method, path="", *, params=None, json_body=None):
        rest_calls.append((method, path, params, json_body))
        if path == "/values:batchGet":
            return {
                "valueRanges": [
                    {"values": [WORKSHEET_SCHEMAS[SHEET_DEPARTMENTS], ["dep_1", "Cardiology", "", "true"]]},
                    {"values": [WORKSHEET_SCHEMAS[SHEET_DOCTORS], ["doc_10", "", "dep_1", "Dr. A"]]},
                    {"values": [WORKSHEET_SCHEMAS[SHEET_SHIFTS]]},
                    {"values": [WORKSHEET_SCHEMAS[SHEET_STAFF]]},
                ]
            }
        if path.startswith("/values/AuditLog"):
            return {"values": [WORKSHEET_SCHEMAS[SHEET_AUDIT_LOG], ["aud_1", "u1", "ADMIN", "TEST"]]}
        if path.startswith("/values/Patients"):
            # 3 rows exceeds max_cache_rows_per_sheet=2, so it must NOT be stored in cache
            return {
                "values": [
                    WORKSHEET_SCHEMAS[SHEET_PATIENTS],
                    ["pat_1", "One", "1@x.com"],
                    ["pat_2", "Two", "2@x.com"],
                    ["pat_3", "Three", "3@x.com"],
                ]
            }
        return {"values": []}

    monkeypatch.setattr(client, "_rest_request", fake_rest_request)

    # Default preload loads only 4 core worksheets, and LRU max_cache_entries=2 bounds cached count to 2
    loaded = client.preload_all_sheets()
    assert loaded == 4
    stats = client.get_cache_stats()
    assert stats["entries"] == 2
    assert stats["max_entries"] == 2

    # Uncacheable sheet (AuditLog) never populates cache
    audit_rows = client.get_all_records(SHEET_AUDIT_LOG)
    assert len(audit_rows) == 1
    assert SHEET_AUDIT_LOG not in client._cache

    # Oversized sheet (> max_cache_rows_per_sheet=2) returns rows without caching
    pat_rows = client.find_rows(SHEET_PATIENTS, patient_id="pat_2")
    assert len(pat_rows) == 1 and pat_rows[0]["full_name"] == "Two"
    assert SHEET_PATIENTS not in client._cache

    # Cache TTL expiration triggers cleanup
    time.sleep(0.05)
    client.read_cache_ttl = 0.01
    assert client.get_cache_stats()["entries"] == 0


def test_google_sheets_client_rest_ensure_and_single_row_update(monkeypatch):
    from app.storage.sheets_schema import SHEET_PATIENTS

    settings = Settings(
        google_spreadsheet_id="sheet_rest_2",
        google_service_account_json='{"type": "service_account"}',
    )
    client = GoogleSheetsClient(settings=settings, max_retries=1, read_cache_ttl=10.0)
    monkeypatch.setattr(client, "_get_access_token", lambda force_refresh=False: "fake-token")

    headers = WORKSHEET_SCHEMAS[SHEET_PATIENTS]
    backing_rows = [
        list(headers),
        ["pat_1", "Alice", "alice@example.com", "+919000000001", "1990-01-01", "Female", "Chennai", "", "true", "t1", "t1"],
    ]
    recorded_ops = []

    def fake_rest_request(method, path="", *, params=None, json_body=None):
        recorded_ops.append((method, path, params, json_body))
        if method == "GET" and path == "":
            return {"sheets": [{"properties": {"title": name}} for name in WORKSHEET_SCHEMAS]}
        if method == "GET" and path == "/values:batchGet":
            ranges = [v for _, v in (params or [])]
            if any(r.endswith("!1:1") for r in ranges):
                return {
                    "valueRanges": [
                        {"values": [list(backing_rows[0])]},
                        {"values": [[r[0]] for r in backing_rows]},
                    ]
                }
            # Header validation batchGet across all 10 tabs
            return {
                "valueRanges": [
                    {"values": [WORKSHEET_SCHEMAS[name]]} for name in WORKSHEET_SCHEMAS
                ]
            }
        if method == "GET" and path.startswith("/values/Patients!A2:"):
            return {"values": [list(backing_rows[1])]}
        if method == "GET" and path.startswith("/values/Patients!A:"):
            return {"values": [list(r) for r in backing_rows]}
        if method == "PUT" and path.startswith("/values/Patients!A2:"):
            backing_rows[1] = list(json_body["values"][0])
            return {}
        return {}

    monkeypatch.setattr(client, "_rest_request", fake_rest_request)

    created = client.ensure_worksheets_exist()
    assert created == []
    # Prime cache
    assert client.get_all_records(SHEET_PATIENTS)[0]["full_name"] == "Alice"
    assert SHEET_PATIENTS in client._cache

    # Update via REST locates row via key-column batchGet, updates row 2, and invalidates cache
    updated = client.update_row_by_key(
        SHEET_PATIENTS, "patient_id", "pat_1", {"full_name": "Alice Updated"}
    )
    assert updated["full_name"] == "Alice Updated"
    assert SHEET_PATIENTS not in client._cache
    assert client.get_all_records(SHEET_PATIENTS)[0]["full_name"] == "Alice Updated"

