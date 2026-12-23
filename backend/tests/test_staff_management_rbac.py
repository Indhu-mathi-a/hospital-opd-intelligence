from fastapi.testclient import TestClient

from app.dependencies import ServiceContainer
from app.storage.sheets_schema import SHEET_DOCTORS, SHEET_STAFF
from tests.conftest import auth_headers


def test_staff_management_linking_hashing_and_rbac(
    client: TestClient,
    admin_token: str,
    container: ServiceContainer,
):
    admin_hdr = auth_headers(admin_token)

    dept = client.post(
        "/api/v1/admin/departments",
        json={"name": "ENT", "description": "Ear, Nose & Throat"},
        headers=admin_hdr,
    ).json()

    doc1 = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept["department_id"],
            "full_name": "Dr. Sanjay Gupta",
            "specialization": "ENT Specialist",
            "consultation_duration_min": 15,
        },
        headers=admin_hdr,
    ).json()
    doc2 = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept["department_id"],
            "full_name": "Dr. Inactive Profile",
            "specialization": "ENT Surgeon",
            "consultation_duration_min": 20,
        },
        headers=admin_hdr,
    ).json()
    client.patch(
        f"/api/v1/admin/doctors/{doc2['doctor_id']}",
        json={"is_active": False},
        headers=admin_hdr,
    )

    # 1. Cannot create another ADMIN via staff endpoint
    admin_create = client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Second Admin",
            "email": "admin2@opd-test.org",
            "role": "ADMIN",
            "password": "Password123!",
        },
        headers=admin_hdr,
    )
    assert admin_create.status_code == 400

    # 2. Doctor creation without doctor_id is rejected
    no_doc_id = client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Dr. Unlinked",
            "email": "unlinked@opd-test.org",
            "role": "DOCTOR",
            "password": "Password123!",
        },
        headers=admin_hdr,
    )
    assert no_doc_id.status_code == 400

    # 3. Doctor creation linked to inactive doctor profile is rejected
    inactive_link = client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Dr. Inactive Profile",
            "email": "inactive.doc@opd-test.org",
            "role": "DOCTOR",
            "password": "Password123!",
            "doctor_id": doc2["doctor_id"],
        },
        headers=admin_hdr,
    )
    assert inactive_link.status_code == 400

    # 4. Receptionist cannot be linked to a doctor profile
    rec_with_doc = client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Bad Receptionist",
            "email": "bad.rec@opd-test.org",
            "role": "RECEPTIONIST",
            "password": "Password123!",
            "doctor_id": doc1["doctor_id"],
        },
        headers=admin_hdr,
    )
    assert rec_with_doc.status_code == 400

    # 5. Admin creates Receptionist
    rec = client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Kavya Frontdesk",
            "email": "kavya.rec@opd-test.org",
            "role": "RECEPTIONIST",
            "password": "RecPassword123!",
        },
        headers=admin_hdr,
    )
    assert rec.status_code == 201
    rec_id = rec.json()["staff_id"]
    assert "password_hash" not in rec.json()

    # 6. Admin creates Doctor linked to active doc1
    doc_staff = client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Dr. Sanjay Gupta",
            "email": "sanjay.ent@opd-test.org",
            "role": "DOCTOR",
            "password": "DocPassword123!",
            "doctor_id": doc1["doctor_id"],
        },
        headers=admin_hdr,
    )
    assert doc_staff.status_code == 201
    doc_staff_id = doc_staff.json()["staff_id"]
    assert doc_staff.json()["doctor_id"] == doc1["doctor_id"]

    # Doctor profile staff_id updated
    stored_doc = container.repo.get_by_id(SHEET_DOCTORS, doc1["doctor_id"])
    assert stored_doc["staff_id"] == doc_staff_id

    # Password stored as bcrypt hash, never plaintext
    stored_staff = container.repo.get_by_id(SHEET_STAFF, doc_staff_id)
    assert stored_staff["password_hash"].startswith("$2")
    assert stored_staff["password_hash"] != "DocPassword123!"

    # 7. Duplicate email rejected (409)
    dup_email = client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Dup Email",
            "email": "sanjay.ent@opd-test.org",
            "role": "RECEPTIONIST",
            "password": "Password123!",
        },
        headers=admin_hdr,
    )
    assert dup_email.status_code == 409

    # 8. One doctor profile cannot be linked to multiple active staff accounts (409)
    second_doc_account = client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Dr. Sanjay Second",
            "email": "sanjay2.ent@opd-test.org",
            "role": "DOCTOR",
            "password": "DocPassword123!",
            "doctor_id": doc1["doctor_id"],
        },
        headers=admin_hdr,
    )
    assert second_doc_account.status_code == 409

    # 9. Edit staff details via PATCH /api/v1/admin/staff/{staff_id}
    edited = client.patch(
        f"/api/v1/admin/staff/{rec_id}",
        json={"full_name": "Kavya Updated", "email": "kavya.updated@opd-test.org"},
        headers=admin_hdr,
    )
    assert edited.status_code == 200
    assert edited.json()["full_name"] == "Kavya Updated"

    # 10. Login works for both Receptionist & Doctor, and both get 403 on Admin-only endpoints
    rec_login = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "kavya.updated@opd-test.org", "password": "RecPassword123!"},
    )
    doc_login = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "sanjay.ent@opd-test.org", "password": "DocPassword123!"},
    )
    assert rec_login.status_code == 200 and rec_login.json()["role"] == "RECEPTIONIST"
    assert doc_login.status_code == 200 and doc_login.json()["role"] == "DOCTOR"

    for tok in (rec_login.json()["access_token"], doc_login.json()["access_token"]):
        hdr = auth_headers(tok)
        assert client.get("/api/v1/admin/staff", headers=hdr).status_code == 403
        assert (
            client.patch(
                f"/api/v1/admin/staff/{rec_id}",
                json={"full_name": "Hack"},
                headers=hdr,
            ).status_code
            == 403
        )
        assert (
            client.patch(
                f"/api/v1/admin/staff/{rec_id}/status",
                json={"is_active": False},
                headers=hdr,
            ).status_code
            == 403
        )

    # 11. Deactivating doctor account preserves Doctor profile & blocks login
    deact = client.patch(
        f"/api/v1/admin/staff/{doc_staff_id}/status",
        json={"is_active": False},
        headers=admin_hdr,
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False
    assert container.repo.get_by_id(SHEET_DOCTORS, doc1["doctor_id"]) is not None

    blocked = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "sanjay.ent@opd-test.org", "password": "DocPassword123!"},
    )
    assert blocked.status_code == 403

    # 12. Admin cannot deactivate own active account
    admin_me = client.get("/api/v1/auth/me", headers=admin_hdr).json()
    self_deact = client.patch(
        f"/api/v1/admin/staff/{admin_me['user_id']}/status",
        json={"is_active": False},
        headers=admin_hdr,
    )
    assert self_deact.status_code == 400
