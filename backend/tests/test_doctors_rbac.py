from fastapi.testclient import TestClient

from tests.conftest import auth_headers


def test_doctor_crud_duplicate_guard_and_admin_only_rbac(client: TestClient, admin_token: str):
    admin_hdr = auth_headers(admin_token)

    dept = client.post(
        "/api/v1/admin/departments",
        json={"name": "Dermatology", "description": "Skin OPD"},
        headers=admin_hdr,
    ).json()
    dept_id = dept["department_id"]

    inactive_dept = client.post(
        "/api/v1/admin/departments",
        json={"name": "Archive Dept", "description": "Inactive"},
        headers=admin_hdr,
    ).json()
    client.patch(
        f"/api/v1/admin/departments/{inactive_dept['department_id']}",
        json={"is_active": False},
        headers=admin_hdr,
    )

    # Cannot assign new doctor to inactive department
    bad_dept = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": inactive_dept["department_id"],
            "full_name": "Dr. Test",
            "specialization": "General",
            "consultation_duration_min": 15,
        },
        headers=admin_hdr,
    )
    assert bad_dept.status_code == 400

    # Admin creates doctor without creating a staff login account
    created = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept_id,
            "full_name": "Dr. Neha Kapoor",
            "specialization": "Dermatologist",
            "consultation_duration_min": 20,
        },
        headers=admin_hdr,
    )
    assert created.status_code == 201
    doc_id = created.json()["doctor_id"]
    assert created.json()["staff_id"] is None
    assert created.json()["is_active"] is True

    # Duplicate doctor name in same department rejected (409)
    dup = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept_id,
            "full_name": "Dr. Neha Kapoor",
            "specialization": "Dermatologist",
            "consultation_duration_min": 20,
        },
        headers=admin_hdr,
    )
    assert dup.status_code == 409

    # Appears in Patient Portal discovery endpoint when active
    active_docs = client.get(f"/api/v1/admin/doctors?department_id={dept_id}&active_only=true").json()
    assert len(active_docs) == 1
    assert active_docs[0]["doctor_id"] == doc_id

    # Edit doctor details
    edited = client.patch(
        f"/api/v1/admin/doctors/{doc_id}",
        json={"specialization": "Clinical Dermatologist", "consultation_duration_min": 25},
        headers=admin_hdr,
    )
    assert edited.status_code == 200
    assert edited.json()["specialization"] == "Clinical Dermatologist"
    assert edited.json()["consultation_duration_min"] == 25

    # Deactivate doctor -> hidden from active_only=true, preserved in active_only=false
    deact = client.patch(
        f"/api/v1/admin/doctors/{doc_id}",
        json={"is_active": False},
        headers=admin_hdr,
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False
    assert len(client.get("/api/v1/admin/doctors?active_only=true").json()) == 0
    assert len(client.get("/api/v1/admin/doctors?active_only=false").json()) == 1

    # Reactivate doctor
    react = client.patch(
        f"/api/v1/admin/doctors/{doc_id}",
        json={"is_active": True},
        headers=admin_hdr,
    )
    assert react.status_code == 200
    assert react.json()["is_active"] is True

    # Verify Receptionist and Doctor CANNOT create, edit, or deactivate doctors (403)
    client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Rec User",
            "email": "rec.doc.rbac@opd-test.org",
            "role": "RECEPTIONIST",
            "password": "Password123!",
        },
        headers=admin_hdr,
    )
    client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Dr. Neha Kapoor",
            "email": "neha.doc.rbac@opd-test.org",
            "role": "DOCTOR",
            "password": "Password123!",
            "doctor_id": doc_id,
        },
        headers=admin_hdr,
    )

    for email in ("rec.doc.rbac@opd-test.org", "neha.doc.rbac@opd-test.org"):
        tok = client.post(
            "/api/v1/auth/staff/login",
            json={"email": email, "password": "Password123!"},
        ).json()["access_token"]
        hdr = auth_headers(tok)
        assert (
            client.post(
                "/api/v1/admin/doctors",
                json={
                    "department_id": dept_id,
                    "full_name": "Dr. Unauthorized",
                    "specialization": "None",
                    "consultation_duration_min": 15,
                },
                headers=hdr,
            ).status_code
            == 403
        )
        assert (
            client.patch(
                f"/api/v1/admin/doctors/{doc_id}",
                json={"is_active": False},
                headers=hdr,
            ).status_code
            == 403
        )
