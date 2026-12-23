from concurrent.futures import ThreadPoolExecutor
from fastapi.testclient import TestClient

from tests.conftest import FakeSmtpRecorder, auth_headers


def _setup_clinic(client: TestClient, admin_token: str):
    dept = client.post(
        "/api/v1/admin/departments",
        json={"name": "Cardiology", "description": "Heart care"},
        headers=auth_headers(admin_token),
    ).json()

    doc = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept["department_id"],
            "full_name": "Dr. Meera Iyer",
            "specialization": "Cardiologist",
            "consultation_duration_min": 20,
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
            "doctor_id": doc["doctor_id"],
        },
        headers=auth_headers(admin_token),
    )

    client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Rohan Desk",
            "email": "desk@opd-test.org",
            "role": "RECEPTIONIST",
            "password": "DeskPassword123!",
        },
        headers=auth_headers(admin_token),
    )

    # 2026-12-28 is a Monday
    shift = client.post(
        "/api/v1/staffing/shifts",
        json={
            "doctor_id": doc["doctor_id"],
            "day_of_week": "MONDAY",
            "start_time": "09:00",
            "end_time": "11:00",
        },
        headers=auth_headers(admin_token),
    )
    assert shift.status_code == 201

    # Overlapping shift must fail with 409 conflict
    overlap = client.post(
        "/api/v1/staffing/shifts",
        json={
            "doctor_id": doc["doctor_id"],
            "day_of_week": "MONDAY",
            "start_time": "10:00",
            "end_time": "12:00",
        },
        headers=auth_headers(admin_token),
    )
    assert overlap.status_code == 409

    doc_token = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "meera@opd-test.org", "password": "DocPassword123!"},
    ).json()["access_token"]
    desk_token = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "desk@opd-test.org", "password": "DeskPassword123!"},
    ).json()["access_token"]

    return dept["department_id"], doc["doctor_id"], doc_token, desk_token


def test_concurrent_slot_booking_and_queue_waiting_time_lifecycle(
    client: TestClient, admin_token: str, smtp_recorder: FakeSmtpRecorder
):
    dept_id, doctor_id, doc_token, desk_token = _setup_clinic(client, admin_token)
    target_date = "2026-12-28"

    p1 = client.post(
        "/api/v1/auth/patient/register",
        json={
            "full_name": "Patient One",
            "email": "p1@example.com",
            "phone": "9111111111",
            "date_of_birth": "1990-01-01",
            "gender": "Male",
            "password": "Password123!",
        },
    ).json()
    p2 = client.post(
        "/api/v1/auth/patient/register",
        json={
            "full_name": "Patient Two",
            "email": "p2@example.com",
            "phone": "9222222222",
            "date_of_birth": "1991-02-02",
            "gender": "Female",
            "password": "Password123!",
        },
    ).json()

    # Concurrent race for the exact same slot 09:00
    def book_0900(tok: str):
        return client.post(
            "/api/v1/appointments",
            json={
                "doctor_id": doctor_id,
                "department_id": dept_id,
                "appointment_date": target_date,
                "slot_time": "09:00",
                "reason": "Checkup",
            },
            headers=auth_headers(tok),
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        r1, r2 = list(pool.map(book_0900, [p1["access_token"], p2["access_token"]]))

    statuses = sorted([r1.status_code, r2.status_code])
    assert statuses == [201, 409]
    winner = r1 if r1.status_code == 201 else r2
    loser_tok = p2["access_token"] if r1.status_code == 201 else p1["access_token"]
    assert winner.json()["token_code"].endswith("-001")

    # Loser books 09:20 cleanly -> second in queue -> wait time = 20 mins
    b2 = client.post(
        "/api/v1/appointments",
        json={
            "doctor_id": doctor_id,
            "department_id": dept_id,
            "appointment_date": target_date,
            "slot_time": "09:20",
            "reason": "Follow up",
        },
        headers=auth_headers(loser_tok),
    )
    assert b2.status_code == 201
    assert b2.json()["estimated_wait_minutes"] == 20

    # Receptionist registers a walk-in patient -> third in queue -> wait time = 40 mins
    p3 = client.post(
        "/api/v1/patients",
        json={
            "full_name": "Walkin Patient",
            "email": "walkin@example.com",
            "phone": "9333333333",
            "date_of_birth": "1985-06-15",
            "gender": "Male",
        },
        headers=auth_headers(desk_token),
    )
    assert p3.status_code == 201
    walkin = client.post(
        "/api/v1/appointments/walk-in",
        json={
            "patient_id": p3.json()["patient_id"],
            "doctor_id": doctor_id,
            "department_id": dept_id,
            "appointment_date": target_date,
            "reason": "Fever",
        },
        headers=auth_headers(desk_token),
    )
    assert walkin.status_code == 201
    assert walkin.json()["estimated_wait_minutes"] == 40
    assert len(smtp_recorder.sent_messages) == 3

    # Doctor reports a 10-minute delay -> waiting times recalculate (+10)
    delay_resp = client.post(
        "/api/v1/staffing/delays",
        json={
            "doctor_id": doctor_id,
            "queue_date": target_date,
            "delay_minutes": 10,
            "reason": "Emergency round",
        },
        headers=auth_headers(doc_token),
    )
    assert delay_resp.status_code == 200

    q_after_delay = client.get(
        f"/api/v1/queue/doctors/{doctor_id}?queue_date={target_date}",
        headers=auth_headers(doc_token),
    ).json()
    assert [t["estimated_wait_minutes"] for t in q_after_delay["waiting_tokens"]] == [10, 30, 50]

    # Clear delay, call next, start & complete first consultation
    client.post(
        "/api/v1/staffing/delays",
        json={"doctor_id": doctor_id, "queue_date": target_date, "delay_minutes": 0},
        headers=auth_headers(doc_token),
    )
    called = client.post(
        f"/api/v1/queue/doctors/{doctor_id}/call-next?queue_date={target_date}",
        headers=auth_headers(doc_token),
    )
    assert called.status_code == 200
    tok1_id = called.json()["token_id"]

    started = client.post(f"/api/v1/queue/tokens/{tok1_id}/start", headers=auth_headers(doc_token))
    assert started.status_code == 200
    assert started.json()["status"] == "IN_CONSULTATION"

    # While tok1 is in consultation (~20m remaining), tok2 (position 1) waits ~20m
    tok2_id = b2.json()["token_id"]
    wait_detail = client.get(
        f"/api/v1/queue/tokens/{tok2_id}/waiting-time",
        headers=auth_headers(doc_token),
    ).json()
    assert wait_detail["is_estimate"] is True
    assert wait_detail["patients_ahead"] == 0
    assert wait_detail["remaining_current_consultation_min"] in {19, 20}

    completed = client.post(
        f"/api/v1/queue/tokens/{tok1_id}/complete", headers=auth_headers(doc_token)
    )
    assert completed.status_code == 200
    assert completed.json()["status"] == "COMPLETED"

    # Now tok2 is next with 0 patients ahead and 0 remaining consultation time
    wait_after = client.get(
        f"/api/v1/queue/tokens/{tok2_id}/waiting-time",
        headers=auth_headers(doc_token),
    ).json()
    assert wait_after["estimated_wait_minutes"] == 0


def test_booking_validation_duplicate_leave_and_cancellation(
    client: TestClient, admin_token: str
):
    dept_id, doctor_id, doc_token, _ = _setup_clinic(client, admin_token)
    target_date = "2026-12-28"

    pat = client.post(
        "/api/v1/auth/patient/register",
        json={
            "full_name": "Booking Validation Patient",
            "email": "validate@example.com",
            "phone": "9555555555",
            "date_of_birth": "1992-05-10",
            "gender": "Female",
            "password": "Password123!",
        },
    ).json()
    pat_hdr = auth_headers(pat["access_token"])

    # Unauthenticated booking rejected with 401
    unauth = client.post(
        "/api/v1/appointments",
        json={
            "doctor_id": doctor_id,
            "department_id": dept_id,
            "appointment_date": target_date,
            "slot_time": "09:00",
        },
    )
    assert unauth.status_code == 401

    # Invalid calendar date rejected cleanly (400)
    bad_date_slots = client.get(
        f"/api/v1/appointments/slots?doctor_id={doctor_id}&appointment_date=2026-02-30"
    )
    assert bad_date_slots.status_code == 400

    bad_date_book = client.post(
        "/api/v1/appointments",
        json={
            "doctor_id": doctor_id,
            "department_id": dept_id,
            "appointment_date": "2026-02-30",
            "slot_time": "09:00",
        },
        headers=pat_hdr,
    )
    assert bad_date_book.status_code == 400

    # Invalid doctor rejected with 404
    bad_doc = client.post(
        "/api/v1/appointments",
        json={
            "doctor_id": "doc_missing",
            "department_id": dept_id,
            "appointment_date": target_date,
            "slot_time": "09:00",
        },
        headers=pat_hdr,
    )
    assert bad_doc.status_code == 404

    # Record leave for 09:20-09:40 -> slot 09:20 becomes unavailable
    client.post(
        "/api/v1/staffing/leaves",
        json={
            "doctor_id": doctor_id,
            "leave_date": target_date,
            "start_time": "09:20",
            "end_time": "09:40",
            "leave_reason": "Department meeting",
        },
        headers=auth_headers(doc_token),
    )
    slots = client.get(
        f"/api/v1/appointments/slots?doctor_id={doctor_id}&appointment_date={target_date}"
    ).json()
    slot_0920 = next(s for s in slots if s["slot_time"] == "09:20")
    assert slot_0920["available"] is False

    leave_book = client.post(
        "/api/v1/appointments",
        json={
            "doctor_id": doctor_id,
            "department_id": dept_id,
            "appointment_date": target_date,
            "slot_time": "09:20",
        },
        headers=pat_hdr,
    )
    assert leave_book.status_code == 409

    # Valid booking at 09:00 succeeds and generates token + updates history
    ok = client.post(
        "/api/v1/appointments",
        json={
            "doctor_id": doctor_id,
            "department_id": dept_id,
            "appointment_date": target_date,
            "slot_time": "09:00",
            "reason": "Routine consultation",
        },
        headers=pat_hdr,
    )
    assert ok.status_code == 201
    appt_id = ok.json()["appointment_id"]
    assert ok.json()["token_code"].endswith("-001")

    # Duplicate booking by same patient with same doctor on same date rejected (409)
    dup = client.post(
        "/api/v1/appointments",
        json={
            "doctor_id": doctor_id,
            "department_id": dept_id,
            "appointment_date": target_date,
            "slot_time": "09:40",
        },
        headers=pat_hdr,
    )
    assert dup.status_code == 409

    # History contains the booking, and cancellation frees the slot cleanly
    hist = client.get(
        f"/api/v1/patients/{pat['patient_id']}/appointments",
        headers=pat_hdr,
    ).json()
    assert len(hist) == 1
    assert hist[0]["appointment_id"] == appt_id

    cancel = client.post(
        f"/api/v1/appointments/{appt_id}/cancel",
        json={"reason": "Unable to attend"},
        headers=pat_hdr,
    )
    assert cancel.status_code == 200
    assert cancel.json()["status"] == "CANCELLED"

