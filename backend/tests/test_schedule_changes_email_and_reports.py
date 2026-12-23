from fastapi.testclient import TestClient

from app.dependencies import ServiceContainer
from tests.conftest import FakeSmtpRecorder, auth_headers


def test_dynamic_schedule_change_email_failure_honesty_and_reports(
    client: TestClient,
    admin_token: str,
    container: ServiceContainer,
    smtp_recorder: FakeSmtpRecorder,
):
    # Create department and two doctors in same department
    dept = client.post(
        "/api/v1/admin/departments",
        json={"name": "Orthopedics", "description": "Bone & Joint"},
        headers=auth_headers(admin_token),
    ).json()

    doc1 = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept["department_id"],
            "full_name": "Dr. Arjun Verma",
            "specialization": "Orthopedic Surgeon",
            "consultation_duration_min": 30,
        },
        headers=auth_headers(admin_token),
    ).json()
    doc2 = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept["department_id"],
            "full_name": "Dr. Kavita Sen",
            "specialization": "Orthopedic Specialist",
            "consultation_duration_min": 30,
        },
        headers=auth_headers(admin_token),
    ).json()

    # Monday 2026-12-28 shifts for both doctors
    for d in (doc1, doc2):
        client.post(
            "/api/v1/staffing/shifts",
            json={
                "doctor_id": d["doctor_id"],
                "day_of_week": "MONDAY",
                "start_time": "09:00",
                "end_time": "11:00",
            },
            headers=auth_headers(admin_token),
        )

    pat = client.post(
        "/api/v1/auth/patient/register",
        json={
            "full_name": "Suresh Kumar",
            "email": "suresh@example.com",
            "phone": "9444444444",
            "date_of_birth": "1982-09-10",
            "gender": "Male",
            "password": "Password123!",
        },
    ).json()

    target_date = "2026-12-28"
    appt = client.post(
        "/api/v1/appointments",
        json={
            "doctor_id": doc1["doctor_id"],
            "department_id": dept["department_id"],
            "appointment_date": target_date,
            "slot_time": "09:00",
            "reason": "Knee pain",
        },
        headers=auth_headers(pat["access_token"]),
    )
    assert appt.status_code == 201
    appt_id = appt.json()["appointment_id"]

    # Record unavailability for doc1 -> system finds doc2 alternative slot
    proposal = client.post(
        "/api/v1/schedule-changes",
        json={
            "doctor_id": doc1["doctor_id"],
            "change_date": target_date,
            "start_time": "09:00",
            "end_time": "11:00",
            "reason": "Emergency OT duty",
        },
        headers=auth_headers(admin_token),
    )
    assert proposal.status_code == 201
    prop_data = proposal.json()
    assert prop_data["status"] == "PENDING_REVIEW"
    assert prop_data["affected_appointment_ids"] == [appt_id]
    assert prop_data["proposed_reschedules"][0]["proposed_doctor_id"] == doc2["doctor_id"]
    assert prop_data["proposed_reschedules"][0]["proposed_slot_time"] == "09:00"

    # Simulate SMTP failure during approval -> notification MUST record FAILED (never SENT)
    smtp_recorder.should_fail = True
    review = client.post(
        f"/api/v1/schedule-changes/{prop_data['change_id']}/review",
        json={"approve": True, "review_notes": "Reassigned to Dr. Kavita Sen"},
        headers=auth_headers(admin_token),
    )
    assert review.status_code == 200
    assert review.json()["status"] == "APPROVED"

    # Appointment updated to doc2
    pat_appts = client.get(
        f"/api/v1/patients/{pat['patient_id']}/appointments",
        headers=auth_headers(pat["access_token"]),
    ).json()
    assert pat_appts[0]["doctor_id"] == doc2["doctor_id"]

    # Notification log reflects 1 SENT (booking) and 1 FAILED (reschedule during SMTP outage)
    notifs = client.get(
        f"/api/v1/notifications?appointment_id={appt_id}",
        headers=auth_headers(pat["access_token"]),
    ).json()
    statuses_by_event = {n["event_type"]: n["status"] for n in notifs}
    assert statuses_by_event["APPOINTMENT_CONFIRMATION"] == "SENT"
    assert statuses_by_event["APPOINTMENT_RESCHEDULED"] == "FAILED"

    # Operational report reflects exact counts
    report = client.get(
        f"/api/v1/reports/operational?report_date={target_date}",
        headers=auth_headers(admin_token),
    )
    assert report.status_code == 200
    rep_data = report.json()
    assert rep_data["daily_summary"]["total_appointments"] == 1
    assert rep_data["department_volume"][0]["department_name"] == "Orthopedics"
    doc2_util = next(
        u for u in rep_data["staffing_utilization"] if u["doctor_id"] == doc2["doctor_id"]
    )
    assert doc2_util["configured_shift_minutes"] == 120
    assert doc2_util["booked_consultation_minutes"] == 30
    assert doc2_util["utilization_percent"] == 25.0
