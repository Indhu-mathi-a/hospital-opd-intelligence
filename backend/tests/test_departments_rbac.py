from fastapi.testclient import TestClient

from tests.conftest import auth_headers


def test_department_crud_and_admin_only_rbac(client: TestClient, admin_token: str):
    admin_hdr = auth_headers(admin_token)

    # Admin creates a department
    created = client.post(
        "/api/v1/admin/departments",
        json={"name": "Neurology", "description": "Brain and nerve OPD"},
        headers=admin_hdr,
    )
    assert created.status_code == 201
    dept_id = created.json()["department_id"]
    assert created.json()["is_active"] is True

    # Duplicate department name blocked (409)
    dup = client.post(
        "/api/v1/admin/departments",
        json={"name": "Neurology", "description": "Duplicate"},
        headers=admin_hdr,
    )
    assert dup.status_code == 409

    # Admin edits department name and description
    edited = client.patch(
        f"/api/v1/admin/departments/{dept_id}",
        json={"name": "Neurology & Stroke", "description": "Updated description"},
        headers=admin_hdr,
    )
    assert edited.status_code == 200
    assert edited.json()["name"] == "Neurology & Stroke"
    assert edited.json()["description"] == "Updated description"

    # Admin deactivates department -> hidden from active_only=true, visible when active_only=false
    deact = client.patch(
        f"/api/v1/admin/departments/{dept_id}",
        json={"is_active": False},
        headers=admin_hdr,
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False

    active_list = client.get("/api/v1/admin/departments?active_only=true").json()
    all_list = client.get("/api/v1/admin/departments?active_only=false").json()
    assert len(active_list) == 0
    assert len(all_list) == 1

    # Admin reactivates department
    react = client.patch(
        f"/api/v1/admin/departments/{dept_id}",
        json={"is_active": True},
        headers=admin_hdr,
    )
    assert react.status_code == 200
    assert react.json()["is_active"] is True

    # Create Receptionist and Doctor accounts to verify they CANNOT manage departments
    doc_profile = client.post(
        "/api/v1/admin/doctors",
        json={
            "department_id": dept_id,
            "full_name": "Dr. Asha Rao",
            "specialization": "Neurologist",
            "consultation_duration_min": 20,
        },
        headers=admin_hdr,
    ).json()

    client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Desk Staff",
            "email": "desk.rbac@opd-test.org",
            "role": "RECEPTIONIST",
            "password": "Password123!",
        },
        headers=admin_hdr,
    )
    client.post(
        "/api/v1/admin/staff",
        json={
            "full_name": "Dr. Asha Rao",
            "email": "asha.rbac@opd-test.org",
            "role": "DOCTOR",
            "password": "Password123!",
            "doctor_id": doc_profile["doctor_id"],
        },
        headers=admin_hdr,
    )

    rec_tok = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "desk.rbac@opd-test.org", "password": "Password123!"},
    ).json()["access_token"]
    doc_tok = client.post(
        "/api/v1/auth/staff/login",
        json={"email": "asha.rbac@opd-test.org", "password": "Password123!"},
    ).json()["access_token"]

    for role_tok in (rec_tok, doc_tok):
        hdr = auth_headers(role_tok)
        assert (
            client.post(
                "/api/v1/admin/departments",
                json={"name": "Unauthorized Dept", "description": ""},
                headers=hdr,
            ).status_code
            == 403
        )
        assert (
            client.patch(
                f"/api/v1/admin/departments/{dept_id}",
                json={"is_active": False},
                headers=hdr,
            ).status_code
            == 403
        )
        assert client.get("/api/v1/admin/staff", headers=hdr).status_code == 403
