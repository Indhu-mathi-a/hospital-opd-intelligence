from concurrent.futures import ThreadPoolExecutor
from fastapi.testclient import TestClient

from app.storage.sheets_schema import (
    SHEET_APPOINTMENTS,
    SHEET_AUDIT_LOG,
    SHEET_NOTIFICATIONS,
    SHEET_STAFF,
    SHEET_TOKENS,
)
from tests.conftest import FakeSmtpRecorder, auth_headers


def _bootstrap_clinic_with_two_doctors(client: TestClient, admin_token: str):
    dept_cardio = client.post(
        "/api/v1/admin/departments",
        json={"name": "Cardiology", "description": "Heart OPD"},
        headers=auth_headers(admin_token),
    ).json()
    dept_ortho = client.post(
        "/api/v1/admin/departments",
        json={"name": "Orthopedics", "description": "Bone & Joint OPD"},
        headers=auth_headers(admin_token),
    ).json()

    doc_a = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept_cardio["department_id"],
            "full_name": "Dr. Meera Iyer",
            "specialization": "Cardiologist",
            "consultation_duration_min": 20,
        },
        headers=auth_headers(admin_token),
    ).json()
    doc_b = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept_ortho["department_id"],
            "full_name": "Dr. Vikram Nair",
            "specialization": "Orthopedist",
            "consultation_duration_min": 15,
        },
        headers=auth_headers(admin_token),
    ).json()

    client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Dr. Meera Iyer",
            "email": "meera@opd-test.org",
            "role": "DOCTOR",
            "password": "DocPassword123!",
            "doctor_id": doc_a["doctor_id"],
        },
        headers=auth_headers(admin_token),
    )
    client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Dr. Vikram Nair",
            "email": "vikram@opd-test.org",
            "role": "DOCTOR",
            "password": "DocPassword123!",
            "doctor_id": doc_b["doctor_id"],
        },
        headers=auth_headers(admin_token),
    )
    client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Priya Reception",
            "email": "reception@opd-test.org",
            "role": "RECEPTIONIST",
            "password": "DeskPassword123!",
        },
        headers=auth_headers(admin_token),
    )

    # 2026-12-28 is MONDAY; include a break 10:00-10:20
    shift_a = client.post(
        "/api/v1/staffing/shifts",
        json={
            "doctor_id": doc_a["doctor_id"],
            "day_of_week": "MONDAY",
            "start_time": "09:00",
            "end_time": "11:20",
            "break_start": "10:00",
            "break_end": "10:20",
        },
        headers=auth_headers(admin_token),
    )
    assert shift_a.status_code == 201

    shift_b = client.post(
        "/api/v1/staffing/shifts",
        json={
            "doctor_id": doc_b["doctor_id"],
            "day_of_week": "MONDAY",
            "start_time": "09:00",
            "end_time": "10:30",
        },
        headers=auth_headers(admin_token),
    )
    assert shift_b.status_code == 201

    doc_a_token = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "meera@opd-test.org", "password": "DocPassword123!"},
    ).json()["access_token"]
    doc_b_token = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "vikram@opd-test.org", "password": "DocPassword123!"},
    ).json()["access_token"]
    desk_token = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "reception@opd-test.org", "password": "DeskPassword123!"},
    ).json()["access_token"]

    return {
        "dept_cardio": dept_cardio,
        "dept_ortho": dept_ortho,
        "doc_a": doc_a,
        "doc_b": doc_b,
        "doc_a_token": doc_a_token,
        "doc_b_token": doc_b_token,
        "desk_token": desk_token,
    }


def _create_patient(client: TestClient, token: str, idx: int) -> dict:
    resp = client.post(
        "/api/v1/patients",
        json={
            "full_name": f"WalkIn Patient {idx}",
            "email": f"walkin{idx}@example.com",
            "phone": f"+9198880000{idx:02d}",
            "date_of_birth": f"199{idx % 9}-04-1{(idx % 8) + 1}",
            "gender": "Female" if idx % 2 == 0 else "Male",
            "address": "Chennai",
        },
        headers=auth_headers(token),
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_patient_search_duplicate_prevention_and_walkin_does_not_create_staff(
    client: TestClient, admin_token: str, container
):
    clinic = _bootstrap_clinic_with_two_doctors(client, admin_token)
    desk_token = clinic["desk_token"]
    staff_before = len(container.repo.get_all_records(SHEET_STAFF))

    p1 = _create_patient(client, desk_token, 1)
    assert len(container.repo.get_all_records(SHEET_STAFF)) == staff_before

    # Duplicate check endpoint + 409 conflict on POST
    dup_query = client.get(
        "/api/v1/patients/duplicates",
        params={"email": p1["email"], "phone": p1["phone"]},
        headers=auth_headers(desk_token),
    )
    assert dup_query.status_code == 200
    assert len(dup_query.json()) >= 1

    dup_post = client.post(
        "/api/v1/patients",
        json={
            "full_name": p1["full_name"],
            "email": p1["email"],
            "phone": p1["phone"],
            "date_of_birth": p1["date_of_birth"],
            "gender": p1["gender"],
            "address": "Chennai",
        },
        headers=auth_headers(desk_token),
    )
    assert dup_post.status_code == 409

    # Search patient by name / phone
    search_resp = client.get(
        "/api/v1/patients",
        params={"q": "9888000001"},
        headers=auth_headers(desk_token),
    )
    assert search_resp.status_code == 200
    assert len(search_resp.json()) == 1
    assert search_resp.json()[0]["patient_id"] == p1["patient_id"]

    # Existing patient selection + history retrieval
    hist_resp = client.get(
        f"/api/v1/patients/{p1['patient_id']}/appointments",
        headers=auth_headers(desk_token),
    )
    assert hist_resp.status_code == 200
    assert hist_resp.json() == []


def test_walkin_slot_validation_breaks_leaves_and_checkin_rules(
    client: TestClient, admin_token: str, container
):
    clinic = _bootstrap_clinic_with_two_doctors(client, admin_token)
    desk_token = clinic["desk_token"]
    doc_a = clinic["doc_a"]
    dept_cardio = clinic["dept_cardio"]
    target_date = "2026-12-28"

    p1 = _create_patient(client, desk_token, 1)
    p2 = _create_patient(client, desk_token, 2)
    p3 = _create_patient(client, desk_token, 3)

    # Break slot 10:00 is unavailable (409), and outside-shift 07:00 is invalid (400)
    outside_walkin = client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p1["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "07:00",
            "reason": "Outside shift",
        },
        headers=auth_headers(desk_token),
    )
    assert outside_walkin.status_code == 400

    break_walkin = client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p1["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "10:00",
            "reason": "During break",
        },
        headers=auth_headers(desk_token),
    )
    assert break_walkin.status_code == 409

    # Valid walk-in on 09:00 sets CHECKED_IN and arrived_at
    valid_walkin = client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p1["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:00",
            "reason": "Chest discomfort",
        },
        headers=auth_headers(desk_token),
    )
    assert valid_walkin.status_code == 201, valid_walkin.text
    walkin_data = valid_walkin.json()
    assert walkin_data["status"] == "CHECKED_IN"
    assert walkin_data["slot_time"] == "09:00"
    tok_row = container.repo.get_by_id(SHEET_TOKENS, walkin_data["token_id"])
    assert tok_row is not None
    assert tok_row["arrived_at"] != ""

    # Duplicate slot walk-in rejected (409)
    occupied_slot_walkin = client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p2["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:00",
            "reason": "Conflict slot",
        },
        headers=auth_headers(desk_token),
    )
    assert occupied_slot_walkin.status_code == 409

    # Scheduled appointment + Check-In validation
    scheduled = client.post(
        "/api/v1/appointments",
        json={
            "patient_id": p2["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:20",
            "reason": "Follow-up",
        },
        headers=auth_headers(desk_token),
    )
    assert scheduled.status_code == 201
    sched_appt = scheduled.json()

    # Wrong-date check-in rejected
    wrong_date = client.post(
        f"/api/v1/appointments/{sched_appt['appointment_id']}/check-in",
        json={"check_in_date": "2026-12-29"},
        headers=auth_headers(desk_token),
    )
    assert wrong_date.status_code == 400

    # Valid check-in succeeds
    checkin = client.post(
        f"/api/v1/appointments/{sched_appt['appointment_id']}/check-in",
        json={"check_in_date": target_date},
        headers=auth_headers(desk_token),
    )
    assert checkin.status_code == 200, checkin.text
    assert checkin.json()["status"] == "CHECKED_IN"

    # Duplicate check-in rejected (409)
    dup_checkin = client.post(
        f"/api/v1/appointments/{sched_appt['appointment_id']}/check-in",
        json={"check_in_date": target_date},
        headers=auth_headers(desk_token),
    )
    assert dup_checkin.status_code == 409

    # Cancelled appointment cannot be checked in
    sched3 = client.post(
        "/api/v1/appointments",
        json={
            "patient_id": p3["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:40",
            "reason": "Checkup",
        },
        headers=auth_headers(desk_token),
    ).json()
    client.post(
        f"/api/v1/appointments/{sched3['appointment_id']}/cancel",
        json={"reason": "Unable to attend"},
        headers=auth_headers(desk_token),
    )
    cancelled_checkin = client.post(
        f"/api/v1/appointments/{sched3['appointment_id']}/check-in",
        json={"check_in_date": target_date},
        headers=auth_headers(desk_token),
    )
    assert cancelled_checkin.status_code == 400


def test_queue_lifecycle_skip_recall_noshow_rbac_doctor_isolation_and_audit(
    client: TestClient, admin_token: str, container
):
    clinic = _bootstrap_clinic_with_two_doctors(client, admin_token)
    desk_token = clinic["desk_token"]
    doc_a = clinic["doc_a"]
    doc_b = clinic["doc_b"]
    doc_a_token = clinic["doc_a_token"]
    doc_b_token = clinic["doc_b_token"]
    dept_cardio = clinic["dept_cardio"]
    dept_ortho = clinic["dept_ortho"]
    target_date = "2026-12-28"

    p1 = _create_patient(client, desk_token, 1)
    p2 = _create_patient(client, desk_token, 2)
    p3 = _create_patient(client, desk_token, 3)

    w1 = client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p1["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:00",
            "reason": "Case 1",
        },
        headers=auth_headers(desk_token),
    ).json()
    w2 = client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p2["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:20",
            "reason": "Case 2",
        },
        headers=auth_headers(desk_token),
    ).json()
    w3 = client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p3["patient_id"],
            "doctor_id": doc_b["doctor_id"],
            "department_id": dept_ortho["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:00",
            "reason": "Ortho Case",
        },
        headers=auth_headers(desk_token),
    ).json()

    # Receptionist can view /desk overview and filter
    desk_resp = client.get(
        "/api/v1/queue/desk",
        params={"queue_date": target_date},
        headers=auth_headers(desk_token),
    )
    assert desk_resp.status_code == 200
    summary = desk_resp.json()["summary"]
    assert summary["total_appointments"] == 3
    assert summary["waiting_count"] == 3
    assert summary["checked_in_count"] == 3

    # Doctor isolation: Doc A cannot view Doc B queue or desk
    assert (
        client.get(
            f"/api/v1/queue/doctors/{doc_b['doctor_id']}",
            params={"queue_date": target_date},
            headers=auth_headers(doc_a_token),
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/queue/desk",
            params={"queue_date": target_date, "doctor_id": doc_b["doctor_id"]},
            headers=auth_headers(doc_a_token),
        ).status_code
        == 403
    )
    # Doc A /desk only sees Doc A records
    doc_a_desk = client.get(
        "/api/v1/queue/desk",
        params={"queue_date": target_date},
        headers=auth_headers(doc_a_token),
    )
    assert doc_a_desk.status_code == 200
    assert len(doc_a_desk.json()["queue_items"]) == 2
    assert all(q["doctor_id"] == doc_a["doctor_id"] for q in doc_a_desk.json()["queue_items"])

    # Invalid transition: cannot complete WAITING token
    assert (
        client.post(
            f"/api/v1/queue/tokens/{w1['token_id']}/complete",
            headers=auth_headers(doc_a_token),
        ).status_code
        == 400
    )

    # Call next patient (w1)
    call1 = client.post(
        f"/api/v1/queue/doctors/{doc_a['doctor_id']}/call-next",
        params={"queue_date": target_date},
        headers=auth_headers(desk_token),
    )
    assert call1.status_code == 200
    assert call1.json()["status"] == "CALLED"

    # Skip w1 -> SKIPPED, recalculating w2 queue_position to 1
    skip1 = client.post(
        f"/api/v1/queue/tokens/{w1['token_id']}/skip",
        headers=auth_headers(desk_token),
    )
    assert skip1.status_code == 200
    assert skip1.json()["status"] == "SKIPPED"
    tok2_after_skip = client.get(
        f"/api/v1/queue/tokens/{w2['token_id']}", headers=auth_headers(desk_token)
    ).json()
    assert tok2_after_skip["queue_position"] == 1
    assert tok2_after_skip["estimated_wait_minutes"] == 0

    # Re-call w1 while nobody else is CALLED -> CALLED
    recall1 = client.post(
        f"/api/v1/queue/tokens/{w1['token_id']}/recall",
        headers=auth_headers(desk_token),
    )
    assert recall1.status_code == 200
    assert recall1.json()["status"] == "CALLED"

    # RBAC: Receptionist cannot start or complete consultation, nor create departments
    assert (
        client.post(
            f"/api/v1/queue/tokens/{w1['token_id']}/start",
            headers=auth_headers(desk_token),
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/queue/tokens/{w1['token_id']}/complete",
            headers=auth_headers(desk_token),
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/admin/departments",
            json={"name": "Unauthorized Dept"},
            headers=auth_headers(desk_token),
        ).status_code
        == 403
    )

    # Doc B cannot mutate Doc A's token
    assert (
        client.post(
            f"/api/v1/queue/tokens/{w1['token_id']}/start",
            headers=auth_headers(doc_b_token),
        ).status_code
        == 403
    )

    # Doc A starts and completes w1
    start1 = client.post(
        f"/api/v1/queue/tokens/{w1['token_id']}/start",
        headers=auth_headers(doc_a_token),
    )
    assert start1.status_code == 200
    assert start1.json()["status"] == "IN_CONSULTATION"

    comp1 = client.post(
        f"/api/v1/queue/tokens/{w1['token_id']}/complete",
        headers=auth_headers(doc_a_token),
    )
    assert comp1.status_code == 200
    assert comp1.json()["status"] == "COMPLETED"

    # Cannot skip or re-call a COMPLETED token
    assert (
        client.post(
            f"/api/v1/queue/tokens/{w1['token_id']}/skip",
            headers=auth_headers(desk_token),
        ).status_code
        == 400
    )
    assert (
        client.post(
            f"/api/v1/queue/tokens/{w1['token_id']}/recall",
            headers=auth_headers(desk_token),
        ).status_code
        == 400
    )

    # No-show on w2 (WAITING -> NO_SHOW) and Doc B skips then marks w3 NO_SHOW
    ns2 = client.post(
        f"/api/v1/queue/tokens/{w2['token_id']}/no-show",
        headers=auth_headers(desk_token),
    )
    assert ns2.status_code == 200
    assert ns2.json()["status"] == "NO_SHOW"

    assert (
        client.post(
            f"/api/v1/queue/tokens/{w3['token_id']}/skip",
            headers=auth_headers(doc_b_token),
        ).status_code
        == 200
    )
    ns3 = client.post(
        f"/api/v1/queue/tokens/{w3['token_id']}/no-show",
        headers=auth_headers(doc_b_token),
    )
    assert ns3.status_code == 200

    # Admin has full queue desk and completion powers
    admin_desk = client.get(
        "/api/v1/queue/desk",
        params={"queue_date": target_date},
        headers=auth_headers(admin_token),
    )
    assert admin_desk.status_code == 200
    assert admin_desk.json()["summary"]["completed_count"] == 1
    assert admin_desk.json()["summary"]["no_show_count"] == 2

    # AuditLog verification
    actions = {row["action"] for row in container.repo.get_all_records(SHEET_AUDIT_LOG)}
    for expected_action in {
        "REGISTER_WALK_IN",
        "TOKEN_GENERATED",
        "CALL_NEXT_PATIENT",
        "SKIP_PATIENT",
        "RECALL_PATIENT",
        "START_CONSULTATION",
        "COMPLETE_CONSULTATION",
        "MARK_NO_SHOW",
    }:
        assert expected_action in actions


def test_concurrent_queue_actions_token_uniqueness_and_honest_email_failure(
    client: TestClient, admin_token: str, container, smtp_recorder: FakeSmtpRecorder
):
    clinic = _bootstrap_clinic_with_two_doctors(client, admin_token)
    desk_token = clinic["desk_token"]
    doc_a = clinic["doc_a"]
    dept_cardio = clinic["dept_cardio"]
    target_date = "2026-12-28"

    p1 = _create_patient(client, desk_token, 1)
    p2 = _create_patient(client, desk_token, 2)

    # Simulate SMTP outage during walk-in and check-in
    smtp_recorder.should_fail = True

    w1 = client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p1["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:00",
            "reason": "Walk-in 1",
        },
        headers=auth_headers(desk_token),
    )
    assert w1.status_code == 201

    a2 = client.post(
        "/api/v1/appointments",
        json={
            "patient_id": p2["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:20",
            "reason": "Scheduled 2",
        },
        headers=auth_headers(desk_token),
    ).json()

    # Concurrent check-in on the same appointment -> exactly 1 succeeds (200), 1 rejected (409)
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [
            pool.submit(
                client.post,
                f"/api/v1/appointments/{a2['appointment_id']}/check-in",
                json={"check_in_date": target_date},
                headers=auth_headers(desk_token),
            )
            for _ in range(2)
        ]
        checkin_statuses = sorted(f.result().status_code for f in futures)
    assert checkin_statuses == [200, 409]

    # Verify check-in audit + FAILED email logs
    actions = {row["action"] for row in container.repo.get_all_records(SHEET_AUDIT_LOG)}
    assert "APPOINTMENT_CHECK_IN" in actions

    notifications = container.repo.get_all_records(SHEET_NOTIFICATIONS)
    assert len(notifications) >= 2
    assert all(n["status"] == "FAILED" for n in notifications)

    # Concurrent call-next on the same doctor -> exactly 1 succeeds (200), others rejected (409)
    with ThreadPoolExecutor(max_workers=3) as pool:
        call_futures = [
            pool.submit(
                client.post,
                f"/api/v1/queue/doctors/{doc_a['doctor_id']}/call-next",
                params={"queue_date": target_date},
                headers=auth_headers(desk_token),
            )
            for _ in range(3)
        ]
        call_statuses = sorted(f.result().status_code for f in call_futures)
    assert call_statuses == [200, 409, 409]

    # Token numbers and codes must remain strictly unique
    tokens = container.repo.get_all_records(SHEET_TOKENS)
    assert len({t["token_code"] for t in tokens}) == len(tokens)
    assert len({t["token_number"] for t in tokens}) == len(tokens)
    assert len(container.repo.get_all_records(SHEET_APPOINTMENTS)) == 2


def test_waiting_time_recalculation_on_delay_and_availability_changes(
    client: TestClient, admin_token: str, container
):
    from datetime import date

    clinic = _bootstrap_clinic_with_two_doctors(client, admin_token)
    desk_token = clinic["desk_token"]
    doc_a = clinic["doc_a"]
    doc_a_token = clinic["doc_a_token"]
    dept_cardio = clinic["dept_cardio"]
    target_date = "2026-12-28"

    p1 = _create_patient(client, desk_token, 1)
    p2 = _create_patient(client, desk_token, 2)

    w1 = client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p1["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:00",
            "reason": "Visit 1",
        },
        headers=auth_headers(desk_token),
    ).json()
    assert w1["estimated_wait_minutes"] == 0

    # Reporting a 25-minute delay recalculates queued token estimate to 25 minutes
    delay_resp = client.post(
        "/api/v1/staffing/delays",
        json={
            "doctor_id": doc_a["doctor_id"],
            "queue_date": target_date,
            "delay_minutes": 25,
            "reason": "Emergency round",
        },
        headers=auth_headers(doc_a_token),
    )
    assert delay_resp.status_code == 200
    tok1_delayed = client.get(
        f"/api/v1/queue/tokens/{w1['token_id']}", headers=auth_headers(desk_token)
    ).json()
    assert tok1_delayed["estimated_wait_minutes"] == 25

    # Resolving the delay (0 min) recalculates estimate back down to 0
    resolve_resp = client.post(
        "/api/v1/staffing/delays",
        json={
            "doctor_id": doc_a["doctor_id"],
            "queue_date": target_date,
            "delay_minutes": 0,
            "reason": "Resumed OPD",
        },
        headers=auth_headers(doc_a_token),
    )
    assert resolve_resp.status_code == 200
    tok1_resolved = client.get(
        f"/api/v1/queue/tokens/{w1['token_id']}", headers=auth_headers(desk_token)
    ).json()
    assert tok1_resolved["estimated_wait_minutes"] == 0

    # Marking doctor UNAVAILABLE blocks new walk-ins today (409)
    today_str = date.today().isoformat()
    avail_off = client.patch(
        f"/api/v1/staffing/doctors/{doc_a['doctor_id']}/availability",
        json={"availability_status": "UNAVAILABLE"},
        headers=auth_headers(doc_a_token),
    )
    assert avail_off.status_code == 200
    blocked_today = client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p2["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": today_str,
            "reason": "Urgent walk-in",
        },
        headers=auth_headers(desk_token),
    )
    assert blocked_today.status_code == 409


def test_google_sheets_client_read_cache_and_write_invalidation(test_settings):
    from app.storage.sheets_client import GoogleSheetsClient
    from app.storage.sheets_schema import SHEET_PATIENTS, WORKSHEET_SCHEMAS

    calls = {"get": 0, "append": 0, "update": 0}
    sheet_headers = WORKSHEET_SCHEMAS[SHEET_PATIENTS]
    backing_rows = [sheet_headers]

    class FakeExec:
        def __init__(self, fn):
            self._fn = fn

        def execute(self):
            return self._fn()

    class FakeValues:
        def get(self, spreadsheetId, range):
            def _run():
                calls["get"] += 1
                return {"values": [list(r) for r in backing_rows]}

            return FakeExec(_run)

        def append(self, spreadsheetId, range, valueInputOption, insertDataOption, body):
            def _run():
                calls["append"] += 1
                backing_rows.append(list(body["values"][0]))
                return {}

            return FakeExec(_run)

        def update(self, spreadsheetId, range, valueInputOption, body):
            def _run():
                calls["update"] += 1
                # Parse row number from Patients!A2:K2
                row_part = range.split("!")[1].split(":")[0]
                row_idx = int(row_part[1:]) - 1
                backing_rows[row_idx] = list(body["values"][0])
                return {}

            return FakeExec(_run)

    class FakeSpreadsheets:
        def values(self):
            return FakeValues()

    class FakeService:
        def spreadsheets(self):
            return FakeSpreadsheets()

    test_settings.google_spreadsheet_id = "test-sheet-id"
    client = GoogleSheetsClient(test_settings, read_cache_ttl=4.0)
    client._service = FakeService()

    # Two consecutive reads within 4s TTL hit Google Sheets API only once
    assert client.get_all_records(SHEET_PATIENTS) == []
    assert client.get_all_records(SHEET_PATIENTS) == []
    assert calls["get"] == 1

    # append_row immediately invalidates cache so next read sees the appended row
    client.append_row(
        SHEET_PATIENTS,
        {
            "patient_id": "pat_cache_1",
            "full_name": "Cache Patient",
            "email": "cache@example.com",
            "phone": "+919000000001",
            "date_of_birth": "1995-01-01",
            "gender": "Female",
            "address": "Chennai",
            "password_hash": "",
            "is_active": "true",
            "created_at": "2026-12-23T00:00:00Z",
            "updated_at": "2026-12-23T00:00:00Z",
        },
    )
    rows = client.get_all_records(SHEET_PATIENTS)
    assert len(rows) == 1
    assert rows[0]["full_name"] == "Cache Patient"
    assert calls["get"] == 2

    # update_row_by_key invalidates cache as well
    client.update_row_by_key(
        SHEET_PATIENTS,
        "patient_id",
        "pat_cache_1",
        {"full_name": "Cache Patient Updated"},
    )
    updated_rows = client.get_all_records(SHEET_PATIENTS)
    assert updated_rows[0]["full_name"] == "Cache Patient Updated"


def test_dashboard_overview_role_scoping_and_live_metrics(
    client: TestClient, admin_token: str
):
    clinic = _bootstrap_clinic_with_two_doctors(client, admin_token)
    desk_token = clinic["desk_token"]
    doc_a = clinic["doc_a"]
    doc_b = clinic["doc_b"]
    doc_a_token = clinic["doc_a_token"]
    dept_cardio = clinic["dept_cardio"]
    dept_ortho = clinic["dept_ortho"]
    target_date = "2026-12-28"  # Monday -> both doctors on duty

    p1 = _create_patient(client, desk_token, 1)
    p2 = _create_patient(client, desk_token, 2)
    p3 = _create_patient(client, desk_token, 3)

    # Scheduled appointment for Doc A (pending check-in)
    client.post(
        "/api/v1/appointments",
        json={
            "patient_id": p1["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:00",
            "reason": "Scheduled A",
        },
        headers=auth_headers(desk_token),
    )
    # Walk-in for Doc A (waiting)
    client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p2["patient_id"],
            "doctor_id": doc_a["doctor_id"],
            "department_id": dept_cardio["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:20",
            "reason": "Walkin A",
        },
        headers=auth_headers(desk_token),
    )
    # Walk-in for Doc B (must be hidden from Doc A overview)
    client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p3["patient_id"],
            "doctor_id": doc_b["doctor_id"],
            "department_id": dept_ortho["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:00",
            "reason": "Walkin B",
        },
        headers=auth_headers(desk_token),
    )

    # Report delay on Doc A so schedule_issues picks it up
    client.post(
        "/api/v1/staffing/delays",
        json={
            "doctor_id": doc_a["doctor_id"],
            "queue_date": target_date,
            "delay_minutes": 15,
            "reason": "Late arrival",
        },
        headers=auth_headers(doc_a_token),
    )

    # Unauthenticated rejected
    assert (
        client.get("/api/v1/reports/dashboard-overview", params={"overview_date": target_date}).status_code
        == 401
    )

    # ADMIN overview: hospital-wide counts + staff overview + schedule issue
    admin_ov = client.get(
        "/api/v1/reports/dashboard-overview",
        params={"overview_date": target_date},
        headers=auth_headers(admin_token),
    )
    assert admin_ov.status_code == 200
    a_data = admin_ov.json()
    assert a_data["role"] == "ADMIN"
    assert a_data["total_appointments_today"] == 3
    assert a_data["awaiting_checkin_count"] == 1
    assert a_data["doctors_on_duty_count"] == 2
    assert a_data["total_staff_count"] >= 4
    assert any(i["issue_type"] == "DOCTOR_DELAY" for i in a_data["schedule_issues"])

    # RECEPTIONIST overview: hospital queue & pending check-in, no admin staff counts
    desk_ov = client.get(
        "/api/v1/reports/dashboard-overview",
        params={"overview_date": target_date},
        headers=auth_headers(desk_token),
    )
    assert desk_ov.status_code == 200
    r_data = desk_ov.json()
    assert r_data["role"] == "RECEPTIONIST"
    assert r_data["total_appointments_today"] == 3
    assert r_data["awaiting_checkin_count"] == 1
    assert r_data["total_staff_count"] == 0

    # DOCTOR overview: isolated strictly to Doc A (2 appointments, own shifts & delay)
    doc_ov = client.get(
        "/api/v1/reports/dashboard-overview",
        params={"overview_date": target_date},
        headers=auth_headers(doc_a_token),
    )
    assert doc_ov.status_code == 200
    d_data = doc_ov.json()
    assert d_data["role"] == "DOCTOR"
    assert d_data["total_appointments_today"] == 2
    assert d_data["doctor_delay_minutes"] == 15
    assert d_data["next_patient"] is not None
    assert len(d_data["doctor_shifts"]) >= 1
    assert all(q["doctor_id"] == doc_a["doctor_id"] for q in d_data["waiting_queue_preview"])


