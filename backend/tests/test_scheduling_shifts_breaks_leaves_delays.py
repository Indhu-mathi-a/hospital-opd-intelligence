from fastapi.testclient import TestClient

from app.dependencies import ServiceContainer
from app.storage.sheets_schema import SHEET_SHIFTS
from tests.conftest import auth_headers


def _bootstrap_scheduling_env(client: TestClient, admin_token: str):
    admin_hdr = auth_headers(admin_token)
    dept = client.post(
        "/api/v1/admin/departments",
        json={"name": "Pediatrics", "description": "Child care"},
        headers=admin_hdr,
    ).json()

    doc1 = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept["department_id"],
            "full_name": "Dr. Kavita Rao",
            "specialization": "Pediatrician",
            "consultation_duration_min": 30,
        },
        headers=admin_hdr,
    ).json()
    doc2 = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept["department_id"],
            "full_name": "Dr. Rahul Nair",
            "specialization": "Pediatrician",
            "consultation_duration_min": 30,
        },
        headers=admin_hdr,
    ).json()

    inactive_doc = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept["department_id"],
            "full_name": "Dr. Inactive",
            "specialization": "General",
            "consultation_duration_min": 15,
        },
        headers=admin_hdr,
    ).json()
    client.patch(
        f"/api/v1/admin/doctors/{inactive_doc['doctor_id']}",
        json={"is_active": False},
        headers=admin_hdr,
    )

    client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Desk Staff",
            "email": "sched.rec@opd-test.org",
            "role": "RECEPTIONIST",
            "password": "Password123!",
        },
        headers=admin_hdr,
    )
    client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Dr. Kavita Rao",
            "email": "kavita.sched@opd-test.org",
            "role": "DOCTOR",
            "password": "Password123!",
            "doctor_id": doc1["doctor_id"],
        },
        headers=admin_hdr,
    )

    rec_tok = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "sched.rec@opd-test.org", "password": "Password123!"},
    ).json()["access_token"]
    doc1_tok = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "kavita.sched@opd-test.org", "password": "Password123!"},
    ).json()["access_token"]

    return dept["department_id"], doc1["doctor_id"], doc2["doctor_id"], inactive_doc["doctor_id"], rec_tok, doc1_tok


def test_shift_break_leave_delay_and_availability_integration(
    client: TestClient,
    admin_token: str,
    container: ServiceContainer,
):
    dept_id, doc1_id, doc2_id, inactive_doc_id, rec_tok, doc1_tok = _bootstrap_scheduling_env(
        client, admin_token
    )
    admin_hdr = auth_headers(admin_token)
    rec_hdr = auth_headers(rec_tok)
    doc1_hdr = auth_headers(doc1_tok)

    # 1. Inactive doctor cannot have shifts created or slots returned
    assert (
        client.post(
            "/api/v1/staffing/shifts",
            json={
                "doctor_id": inactive_doc_id,
                "day_of_week": "MONDAY",
                "start_time": "09:00",
                "end_time": "12:00",
            },
            headers=admin_hdr,
        ).status_code
        == 400
    )
    assert (
        client.get(
            f"/api/v1/appointments/slots?doctor_id={inactive_doc_id}&appointment_date=2026-12-28"
        ).status_code
        == 404
    )

    # 2. Invalid shift times & break validations
    assert (
        client.post(
            "/api/v1/staffing/shifts",
            json={
                "doctor_id": doc1_id,
                "day_of_week": "MONDAY",
                "start_time": "13:00",
                "end_time": "09:00",
            },
            headers=admin_hdr,
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/v1/staffing/shifts",
            json={
                "doctor_id": doc1_id,
                "day_of_week": "MONDAY",
                "start_time": "09:00",
                "end_time": "12:00",
                "break_start": "10:00",
            },
            headers=admin_hdr,
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/v1/staffing/shifts",
            json={
                "doctor_id": doc1_id,
                "day_of_week": "MONDAY",
                "start_time": "09:00",
                "end_time": "12:00",
                "break_start": "08:30",
                "break_end": "09:30",
            },
            headers=admin_hdr,
        ).status_code
        == 400
    )

    # 3. Create morning shift with break (09:00-11:30, break 10:00-10:30) and afternoon shift (14:00-15:00)
    s1 = client.post(
        "/api/v1/staffing/shifts",
        json={
            "doctor_id": doc1_id,
            "day_of_week": "MONDAY",
            "start_time": "09:00",
            "end_time": "11:30",
            "break_start": "10:00",
            "break_end": "10:30",
        },
        headers=admin_hdr,
    )
    assert s1.status_code == 201
    s1_id = s1.json()["shift_id"]
    assert s1.json()["break_start"] == "10:00"
    assert s1.json()["break_end"] == "10:30"

    s2 = client.post(
        "/api/v1/staffing/shifts",
        json={
            "doctor_id": doc1_id,
            "day_of_week": "MONDAY",
            "start_time": "14:00",
            "end_time": "15:00",
        },
        headers=admin_hdr,
    )
    assert s2.status_code == 201
    s2_id = s2.json()["shift_id"]

    # Overlapping shift rejected (409)
    assert (
        client.post(
            "/api/v1/staffing/shifts",
            json={
                "doctor_id": doc1_id,
                "day_of_week": "MONDAY",
                "start_time": "11:00",
                "end_time": "13:00",
            },
            headers=admin_hdr,
        ).status_code
        == 409
    )

    # 4. Receptionist and Doctor cannot create or edit shifts (403)
    for hdr in (rec_hdr, doc1_hdr):
        assert (
            client.post(
                "/api/v1/staffing/shifts",
                json={
                    "doctor_id": doc1_id,
                    "day_of_week": "TUESDAY",
                    "start_time": "09:00",
                    "end_time": "11:00",
                },
                headers=hdr,
            ).status_code
            == 403
        )
        assert (
            client.patch(
                f"/api/v1/staffing/shifts/{s1_id}",
                json={"end_time": "12:00"},
                headers=hdr,
            ).status_code
            == 403
        )

    # 5. Edit shift s1 (extend to 12:00) and verify break blocks 10:00 slot
    edited_s1 = client.patch(
        f"/api/v1/staffing/shifts/{s1_id}",
        json={"end_time": "12:00"},
        headers=admin_hdr,
    )
    assert edited_s1.status_code == 200
    assert edited_s1.json()["end_time"] == "12:00"

    # Monday 2026-12-28 slots check
    target_monday = "2026-12-28"
    slots = client.get(
        f"/api/v1/appointments/slots?doctor_id={doc1_id}&appointment_date={target_monday}"
    ).json()
    slot_map = {s["slot_time"]: s for s in slots}
    assert slot_map["09:00"]["available"] is True
    assert slot_map["10:00"]["available"] is False
    assert "Break" in slot_map["10:00"]["reason"]
    assert slot_map["14:00"]["available"] is True

    # Register patient & verify booking during break fails (409) while valid 09:00 succeeds
    pat = client.post(
        "/api/v1/auth/patient/register",
        json={
            "full_name": "Schedule Test Patient",
            "email": "sched.pat@example.com",
            "phone": "9666666666",
            "date_of_birth": "1994-03-14",
            "gender": "Female",
            "password": "Password123!",
        },
    ).json()
    pat_hdr = auth_headers(pat["access_token"])

    break_book = client.post(
        "/api/v1/appointments",
        json={
            "doctor_id": doc1_id,
            "department_id": dept_id,
            "appointment_date": target_monday,
            "slot_time": "10:00",
        },
        headers=pat_hdr,
    )
    assert break_book.status_code == 409

    ok_book = client.post(
        "/api/v1/appointments",
        json={
            "doctor_id": doc1_id,
            "department_id": dept_id,
            "appointment_date": target_monday,
            "slot_time": "09:00",
            "reason": "Checkup",
        },
        headers=pat_hdr,
    )
    assert ok_book.status_code == 201
    appt_id = ok_book.json()["appointment_id"]

    # 6. Delay reporting across ALL active shifts on target_monday + history preservation
    d1 = client.post(
        "/api/v1/staffing/delays",
        json={
            "doctor_id": doc1_id,
            "queue_date": target_monday,
            "delay_minutes": 15,
            "reason": "Ward emergency",
        },
        headers=doc1_hdr,
    )
    assert d1.status_code == 200
    assert container.repo.get_by_id(SHEET_SHIFTS, s1_id)["delay_minutes"] == "15"
    assert container.repo.get_by_id(SHEET_SHIFTS, s2_id)["delay_minutes"] == "15"

    # Resolve delay -> sets delay_minutes = 0 on BOTH shifts & keeps history in AuditLog
    d2 = client.post(
        "/api/v1/staffing/delays",
        json={
            "doctor_id": doc1_id,
            "queue_date": target_monday,
            "delay_minutes": 0,
            "reason": "Back on schedule",
        },
        headers=admin_hdr,
    )
    assert d2.status_code == 200
    assert container.repo.get_by_id(SHEET_SHIFTS, s1_id)["delay_minutes"] == "0"
    assert container.repo.get_by_id(SHEET_SHIFTS, s2_id)["delay_minutes"] == "0"

    delay_hist = client.get(
        f"/api/v1/staffing/delays?doctor_id={doc1_id}", headers=admin_hdr
    ).json()
    assert len(delay_hist) == 2
    assert {item["delay_minutes"] for item in delay_hist} == {15, 0}

    # Doctor cannot view another doctor's delay history (403)
    assert (
        client.get(
            f"/api/v1/staffing/delays?doctor_id={doc2_id}", headers=doc1_hdr
        ).status_code
        == 403
    )

    # 7. Multi-day leave overlapping appt_id -> creates ScheduleChanges proposal without cancelling appt
    # Configure Tuesday shift on doc1 as well so multi-day covers Mon & Tue
    client.post(
        "/api/v1/staffing/shifts",
        json={
            "doctor_id": doc1_id,
            "day_of_week": "TUESDAY",
            "start_time": "09:00",
            "end_time": "11:00",
        },
        headers=admin_hdr,
    )

    # Receptionist cannot record leave (403)
    assert (
        client.post(
            "/api/v1/staffing/leaves",
            json={
                "doctor_id": doc1_id,
                "leave_date": target_monday,
                "leave_end_date": "2026-12-29",
                "leave_reason": "Conference",
            },
            headers=rec_hdr,
        ).status_code
        == 403
    )

    leave_resp = client.post(
        "/api/v1/staffing/leaves",
        json={
            "doctor_id": doc1_id,
            "leave_date": target_monday,
            "leave_end_date": "2026-12-29",
            "leave_reason": "Medical conference",
        },
        headers=admin_hdr,
    )
    assert leave_resp.status_code == 201
    leave_data = leave_resp.json()
    assert len(leave_data["leaves"]) == 2
    assert leave_data["affected_appointment_count"] == 1
    assert len(leave_data["schedule_change_ids"]) == 1

    # Appointment must NOT be silently cancelled or deleted
    pat_appts = client.get(
        f"/api/v1/patients/{pat['patient_id']}/appointments", headers=pat_hdr
    ).json()
    assert pat_appts[0]["appointment_id"] == appt_id
    assert pat_appts[0]["status"] == "CONFIRMED"

    # Slots on both Monday & Tuesday are blocked by leave
    mon_slots = client.get(
        f"/api/v1/appointments/slots?doctor_id={doc1_id}&appointment_date={target_monday}"
    ).json()
    assert all(not s["available"] for s in mon_slots)

    # 8. Cancel Monday leave -> preserves history row (is_active=false) & restores slot availability
    mon_leave_id = leave_data["leaves"][0]["shift_id"]
    cancel_resp = client.post(
        f"/api/v1/staffing/leaves/{mon_leave_id}/cancel",
        headers=admin_hdr,
    )
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["is_active"] is False

    mon_slots_after = client.get(
        f"/api/v1/appointments/slots?doctor_id={doc1_id}&appointment_date={target_monday}"
    ).json()
    assert any(s["available"] for s in mon_slots_after)
