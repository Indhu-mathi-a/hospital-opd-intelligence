from fastapi.testclient import TestClient

from tests.conftest import auth_headers


def test_admin_staff_creation_rbac_and_deactivation(client: TestClient, admin_token: str):
    # Patient cannot access admin endpoints
    pat_reg = client.post(
        "/api/v1/auth/patient/register",
        json={
            "full_name": "Ananya Rao",
            "email": "ananya@example.com",
            "phone": "9876543210",
            "date_of_birth": "1995-04-12",
            "gender": "Female",
            "address": "12 MG Road",
            "password": "PatientPass123!",
        },
    )
    assert pat_reg.status_code == 201
    pat_token = pat_reg.json()["access_token"]
    pat_id = pat_reg.json()["patient_id"]

    forbidden_resp = client.post(
        "/api/v1/admin/departments",
        json={"name": "Cardiology", "description": "Heart OPD"},
        headers=auth_headers(pat_token),
    )
    assert forbidden_resp.status_code == 403

    # Duplicate patient registration blocked
    dup_reg = client.post(
        "/api/v1/auth/patient/register",
        json={
            "full_name": "Ananya Duplicate",
            "email": "ananya@example.com",
            "phone": "9999999999",
            "date_of_birth": "1995-04-12",
            "gender": "Female",
            "password": "PatientPass123!",
        },
    )
    assert dup_reg.status_code == 409

    # Admin creates department, doctor, and receptionist + doctor staff accounts
    dept = client.post(
        "/api/v1/admin/departments",
        json={"name": "General Medicine", "description": "Primary OPD"},
        headers=auth_headers(admin_token),
    )
    assert dept.status_code == 201
    dept_id = dept.json()["department_id"]

    doc = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept_id,
            "full_name": "Dr. Vikram Menon",
            "specialization": "Internal Medicine",
            "consultation_duration_min": 15,
        },
        headers=auth_headers(admin_token),
    )
    assert doc.status_code == 201
    doctor_id = doc.json()["doctor_id"]

    rec_staff = client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Priya Nair",
            "email": "reception@opd-test.org",
            "role": "RECEPTIONIST",
            "password": "RecPassword123!",
        },
        headers=auth_headers(admin_token),
    )
    assert rec_staff.status_code == 201
    rec_staff_id = rec_staff.json()["staff_id"]

    doc_staff = client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Dr. Vikram Menon",
            "email": "vikram@opd-test.org",
            "role": "DOCTOR",
            "password": "DocPassword123!",
            "doctor_id": doctor_id,
        },
        headers=auth_headers(admin_token),
    )
    assert doc_staff.status_code == 201

    # Receptionist cannot create staff accounts (only Admin can)
    rec_login = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "reception@opd-test.org", "password": "RecPassword123!"},
    )
    assert rec_login.status_code == 200
    rec_token = rec_login.json()["access_token"]

    escalate = client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Rogue Admin",
            "email": "rogue@opd-test.org",
            "role": "ADMIN",
            "password": "RoguePassword123!",
        },
        headers=auth_headers(rec_token),
    )
    assert escalate.status_code == 403

    # Deactivate receptionist and confirm login is rejected
    deact = client.patch(
        f"/api/v1/admin/staff/{rec_staff_id}/status",
        json={"is_active": False},
        headers=auth_headers(admin_token),
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False

    blocked_login = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "reception@opd-test.org", "password": "RecPassword123!"},
    )
    assert blocked_login.status_code == 403

    # Patient can view own profile, but not another patient's profile
    own_profile = client.get(f"/api/v1/patients/{pat_id}", headers=auth_headers(pat_token))
    assert own_profile.status_code == 200
    other_profile = client.get("/api/v1/patients/pat_other", headers=auth_headers(pat_token))
    assert other_profile.status_code == 403
