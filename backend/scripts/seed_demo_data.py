"""Idempotent batch seed script for Hospital OPD Intelligence.

Adds 10+ records across Departments, Doctors, Staff, Shifts/Leaves/Delays,
Patients, Appointments, Tokens, ScheduleChanges, and AuditLog directly into
the configured Google Spreadsheet without modifying or deleting existing rows,
never inventing fake email delivery records, and never creating extra ADMIN accounts.

Usage:
    python scripts/seed_demo_data.py
"""

from datetime import date, datetime, timedelta, timezone
import json
import sys
from pathlib import Path
from typing import Any, Dict, List

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.core.config import Settings
from app.core.security import hash_password
from app.storage.sheets_client import GoogleSheetsClient, _col_index_to_letter, _normalize_cell
from app.storage.sheets_schema import (
    SHEET_APPOINTMENTS,
    SHEET_AUDIT_LOG,
    SHEET_DEPARTMENTS,
    SHEET_DOCTORS,
    SHEET_PATIENTS,
    SHEET_SCHEDULE_CHANGES,
    SHEET_SHIFTS,
    SHEET_STAFF,
    SHEET_TOKENS,
    WORKSHEET_SCHEMAS,
)

WEEKDAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]


def _batch_append(client: GoogleSheetsClient, sheet_name: str, rows: List[Dict[str, Any]]) -> int:
    if not rows:
        return 0
    headers = WORKSHEET_SCHEMAS[sheet_name]
    ordered_values = [[_normalize_cell(r.get(col, "")) for col in headers] for r in rows]
    end_col = _col_index_to_letter(len(headers))
    range_name = f"{sheet_name}!A:{end_col}"
    client._execute_with_retry(
        lambda: client._get_service()
        .spreadsheets()
        .values()
        .append(
            spreadsheetId=client.settings.google_spreadsheet_id,
            range=range_name,
            valueInputOption="RAW",
            insertDataOption="INSERT_ROWS",
            body={"values": ordered_values},
        )
        .execute()
    )
    client._invalidate_cache(sheet_name)
    return len(ordered_values)


def main() -> None:
    settings = Settings()
    client = GoogleSheetsClient(settings)
    client.ensure_worksheets_exist()

    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.isoformat()
    today = date.today()
    today_iso = today.isoformat()
    tomorrow_iso = (today + timedelta(days=1)).isoformat()
    leave_day_1 = (today + timedelta(days=2)).isoformat()
    leave_day_2 = (today + timedelta(days=3)).isoformat()
    today_weekday = WEEKDAYS[today.weekday()]
    tomorrow_weekday = WEEKDAYS[(today + timedelta(days=1)).weekday()]
    leave_weekday_1 = WEEKDAYS[(today + timedelta(days=2)).weekday()]
    leave_weekday_2 = WEEKDAYS[(today + timedelta(days=3)).weekday()]

    existing_depts = client.get_all_records(SHEET_DEPARTMENTS)
    existing_docs = client.get_all_records(SHEET_DOCTORS)
    existing_staff = client.get_all_records(SHEET_STAFF)
    existing_shifts = client.get_all_records(SHEET_SHIFTS)
    existing_patients = client.get_all_records(SHEET_PATIENTS)
    existing_appts = client.get_all_records(SHEET_APPOINTMENTS)
    existing_tokens = client.get_all_records(SHEET_TOKENS)
    existing_changes = client.get_all_records(SHEET_SCHEDULE_CHANGES)
    existing_audits = client.get_all_records(SHEET_AUDIT_LOG)

    existing_dept_names = {d.get("name", "").strip().lower() for d in existing_depts}
    existing_doc_names = {d.get("full_name", "").strip().lower() for d in existing_docs}
    existing_staff_emails = {s.get("email", "").strip().lower() for s in existing_staff}
    existing_shift_ids = {s.get("shift_id", "") for s in existing_shifts}
    existing_patient_emails = {p.get("email", "").strip().lower() for p in existing_patients}
    existing_appt_ids = {a.get("appointment_id", "") for a in existing_appts}
    existing_tok_ids = {t.get("token_id", "") for t in existing_tokens}
    existing_change_ids = {c.get("change_id", "") for c in existing_changes}
    existing_audit_ids = {a.get("audit_id", "") for a in existing_audits}

    admin_row = next((s for s in existing_staff if s.get("role") == "ADMIN"), None)
    admin_id = admin_row["staff_id"] if admin_row else "stf_admin_seed"

    # 1. 10 Departments
    seed_depts_spec = [
        ("dep_seed_01", "Cardiology", "Heart and cardiovascular outpatient care."),
        ("dep_seed_02", "Dermatology", "Skin, hair, and allergy outpatient clinic."),
        ("dep_seed_03", "Pediatrics", "Infant, child, and adolescent OPD consultations."),
        ("dep_seed_04", "ENT Care", "Ear, nose, and throat specialist outpatient clinic."),
        ("dep_seed_05", "Ophthalmology", "Comprehensive eye and vision outpatient services."),
        ("dep_seed_06", "Gynecology", "Women's reproductive and prenatal outpatient clinic."),
        ("dep_seed_07", "Gastroenterology", "Digestive health and hepatology consultations."),
        ("dep_seed_08", "Pulmonology", "Respiratory and lung specialty outpatient clinic."),
        ("dep_seed_09", "Endocrinology", "Diabetes, thyroid, and hormonal disorder care."),
        ("dep_seed_10", "Nephrology", "Kidney care and hypertension management clinic."),
    ]
    new_depts = [
        {
            "department_id": dep_id,
            "name": name,
            "description": desc,
            "is_active": "true",
            "created_at": now_iso,
            "updated_at": now_iso,
        }
        for dep_id, name, desc in seed_depts_spec
        if name.strip().lower() not in existing_dept_names
    ]

    # 2. 10 Doctors + 10 Staff (8 linked Doctors + 2 Receptionists)
    demo_pw_hash = hash_password("OpdDemo123!")
    seed_docs_spec = [
        ("doc_seed_01", "stf_seed_doc_01", "dep_seed_01", "Dr. Ananya Rao", "Cardiologist", 20, "IN_CONSULTATION", "ananya.rao@opd-demo.org"),
        ("doc_seed_02", "stf_seed_doc_02", "dep_seed_02", "Dr. Karthik Menon", "Dermatologist", 15, "DELAYED", "karthik.menon@opd-demo.org"),
        ("doc_seed_03", "stf_seed_doc_03", "dep_seed_03", "Dr. Priya Nair", "Pediatrician", 15, "AVAILABLE", "priya.nair@opd-demo.org"),
        ("doc_seed_04", "stf_seed_doc_04", "dep_seed_04", "Dr. Arjun Verma", "ENT Specialist", 15, "IN_CONSULTATION", "arjun.verma@opd-demo.org"),
        ("doc_seed_05", "stf_seed_doc_05", "dep_seed_05", "Dr. Divya Sharma", "Ophthalmologist", 20, "AVAILABLE", "divya.sharma@opd-demo.org"),
        ("doc_seed_06", "stf_seed_doc_06", "dep_seed_06", "Dr. Sneha Kulkarni", "Gynecologist", 20, "DELAYED", "sneha.kulkarni@opd-demo.org"),
        ("doc_seed_07", "stf_seed_doc_07", "dep_seed_07", "Dr. Rohan Deshmukh", "Gastroenterologist", 20, "ON_BREAK", "rohan.deshmukh@opd-demo.org"),
        ("doc_seed_08", "stf_seed_doc_08", "dep_seed_08", "Dr. Meenakshi Iyer", "Pulmonologist", 15, "AVAILABLE", "meenakshi.iyer@opd-demo.org"),
        ("doc_seed_09", "", "dep_seed_09", "Dr. Vikram Patel", "Endocrinologist", 15, "AVAILABLE", ""),
        ("doc_seed_10", "", "dep_seed_10", "Dr. Nandini Bose", "Nephrologist", 20, "AVAILABLE", ""),
    ]

    new_docs: List[Dict[str, Any]] = []
    new_staff: List[Dict[str, Any]] = []
    for doc_id, stf_id, dep_id, full_name, spec, dur, avail, email in seed_docs_spec:
        if full_name.strip().lower() not in existing_doc_names:
            linked_staff = stf_id if (stf_id and email not in existing_staff_emails) else ""
            new_docs.append(
                {
                    "doctor_id": doc_id,
                    "staff_id": linked_staff,
                    "department_id": dep_id,
                    "full_name": full_name,
                    "specialization": spec,
                    "consultation_duration_min": str(dur),
                    "availability_status": avail,
                    "is_active": "true",
                    "created_at": now_iso,
                    "updated_at": now_iso,
                }
            )
            if linked_staff:
                new_staff.append(
                    {
                        "staff_id": linked_staff,
                        "full_name": full_name,
                        "email": email,
                        "role": "DOCTOR",
                        "doctor_id": doc_id,
                        "password_hash": demo_pw_hash,
                        "is_active": "true",
                        "created_at": now_iso,
                        "updated_at": now_iso,
                    }
                )

    for stf_id, full_name, email in [
        ("stf_seed_rec_01", "Kavya Reception", "kavya.desk@opd-demo.org"),
        ("stf_seed_rec_02", "Suresh FrontDesk", "suresh.desk@opd-demo.org"),
    ]:
        if email not in existing_staff_emails:
            new_staff.append(
                {
                    "staff_id": stf_id,
                    "full_name": full_name,
                    "email": email,
                    "role": "RECEPTIONIST",
                    "doctor_id": "",
                    "password_hash": demo_pw_hash,
                    "is_active": "true",
                    "created_at": now_iso,
                    "updated_at": now_iso,
                }
            )

    # 3. 14 Shifts (10 recurring today/tomorrow shifts across all 10 new doctors + 2 delays + 2 upcoming leaves)
    shifts_spec = [
        ("shf_seed_01", "doc_seed_01", today_weekday, "09:00", "13:00", "", "false", "", 0, "11:00", "11:20"),
        ("shf_seed_02", "doc_seed_02", today_weekday, "09:00", "13:00", "", "false", "", 15, "11:00", "11:15"),
        ("shf_seed_03", "doc_seed_03", today_weekday, "09:00", "13:00", "", "false", "", 0, "11:00", "11:15"),
        ("shf_seed_04", "doc_seed_04", today_weekday, "10:00", "14:00", "", "false", "", 0, "12:00", "12:15"),
        ("shf_seed_05", "doc_seed_05", today_weekday, "09:00", "13:00", "", "false", "", 0, "11:00", "11:20"),
        ("shf_seed_06", "doc_seed_06", today_weekday, "10:00", "14:00", "", "false", "", 20, "12:00", "12:20"),
        ("shf_seed_07", "doc_seed_07", today_weekday, "09:00", "13:00", "", "false", "", 0, "11:00", "11:20"),
        ("shf_seed_08", "doc_seed_08", today_weekday, "14:00", "18:00", "", "false", "", 0, "16:00", "16:15"),
        ("shf_seed_09", "doc_seed_09", tomorrow_weekday, "09:00", "13:00", "", "false", "", 0, "11:00", "11:15"),
        ("shf_seed_10", "doc_seed_10", tomorrow_weekday, "14:00", "18:00", "", "false", "", 0, "16:00", "16:20"),
        ("shf_seed_11", "doc_seed_01", tomorrow_weekday, "09:00", "13:00", "", "false", "", 0, "11:00", "11:20"),
        ("shf_seed_12", "doc_seed_03", tomorrow_weekday, "09:00", "13:00", "", "false", "", 0, "11:00", "11:15"),
        ("shf_seed_13", "doc_seed_05", leave_weekday_1, "00:00", "23:59", leave_day_1, "true", "[Planned] Ophthalmology Conference", 0, "", ""),
        ("shf_seed_14", "doc_seed_08", leave_weekday_2, "00:00", "23:59", leave_day_2, "true", "[Planned] Annual Medical CME", 0, "", ""),
    ]
    new_shifts = [
        {
            "shift_id": sid,
            "doctor_id": doc_id,
            "day_of_week": dow,
            "start_time": st,
            "end_time": et,
            "effective_date": eff,
            "is_leave": is_lv,
            "leave_reason": reason,
            "delay_minutes": str(delay),
            "is_active": "true",
            "created_at": now_iso,
            "updated_at": now_iso,
            "break_start": b_st,
            "break_end": b_et,
        }
        for sid, doc_id, dow, st, et, eff, is_lv, reason, delay, b_st, b_et in shifts_spec
        if sid not in existing_shift_ids
    ]

    # 4. 10 Patients
    seed_patients_spec = [
        ("pat_seed_01", "Aarav Krishnamurthy", "aarav.k@opd-demo.org", "+919810000101", "1989-03-14", "Male", "Block A, Sector 4"),
        ("pat_seed_02", "Lakshmi Subramanian", "lakshmi.s@opd-demo.org", "+919810000102", "1992-07-22", "Female", "Lane 2, Sector 7"),
        ("pat_seed_03", "Siddharth Raghavan", "siddharth.r@opd-demo.org", "+919810000103", "1985-11-05", "Male", "Avenue 9, West Wing"),
        ("pat_seed_04", "Revathi Venkatesh", "revathi.v@opd-demo.org", "+919810000104", "1996-01-30", "Female", "Plot 18, North Block"),
        ("pat_seed_05", "Pranav Narayanan", "pranav.n@opd-demo.org", "+919810000105", "2001-09-12", "Male", "Suite 4, East Enclave"),
        ("pat_seed_06", "Deepika Balasubramanian", "deepika.b@opd-demo.org", "+919810000106", "1990-05-19", "Female", "Street 5, Central Park"),
        ("pat_seed_07", "Harish Chandrasekhar", "harish.c@opd-demo.org", "+919810000107", "1978-12-08", "Male", "House 22, South Gate"),
        ("pat_seed_08", "Nithya Sundaram", "nithya.s@opd-demo.org", "+919810000108", "1994-08-27", "Female", "Apartment 11, Lake View"),
        ("pat_seed_09", "Karthikeyan Murugan", "karthikeyan.m@opd-demo.org", "+919810000109", "1982-02-17", "Male", "Road 3, Garden Layout"),
        ("pat_seed_10", "Shruthi Rajagopal", "shruthi.r@opd-demo.org", "+919810000110", "1999-10-03", "Female", "Unit 7, Civic Center"),
    ]
    new_patients = [
        {
            "patient_id": pid,
            "full_name": name,
            "email": email,
            "phone": phone,
            "date_of_birth": dob,
            "gender": gender,
            "address": addr,
            "password_hash": demo_pw_hash,
            "is_active": "true",
            "created_at": now_iso,
            "updated_at": now_iso,
        }
        for pid, name, email, phone, dob, gender, addr in seed_patients_spec
        if email not in existing_patient_emails
    ]

    # 5. 12 Appointments + 12 Tokens covering every operational status
    created_25m_ago = (now_dt - timedelta(minutes=25)).isoformat()
    arrived_20m_ago = (now_dt - timedelta(minutes=20)).isoformat()
    started_18m_ago = (now_dt - timedelta(minutes=18)).isoformat()
    ended_5m_ago = (now_dt - timedelta(minutes=5)).isoformat()
    called_3m_ago = (now_dt - timedelta(minutes=3)).isoformat()
    compact_today = today_iso.replace("-", "")
    compact_tomorrow = tomorrow_iso.replace("-", "")

    appts_tokens_spec = [
        # (apt_id, pat_id, doc_id, dep_id, date, slot, booking_type, apt_status, reason, tok_id, tok_num, tok_code, tok_pos, tok_status, est_wait, arrived, called, started, ended)
        ("apt_seed_01", "pat_seed_01", "doc_seed_01", "dep_seed_01", today_iso, "09:00", "SCHEDULED", "COMPLETED", "Routine cardiac checkup", "tok_seed_01", 101, f"ARA-{compact_today}-101", 0, "COMPLETED", 0, arrived_20m_ago, arrived_20m_ago, started_18m_ago, ended_5m_ago),
        ("apt_seed_02", "pat_seed_02", "doc_seed_01", "dep_seed_01", today_iso, "09:20", "SCHEDULED", "IN_CONSULTATION", "BP and ECG review", "tok_seed_02", 102, f"ARA-{compact_today}-102", 0, "IN_CONSULTATION", 0, arrived_20m_ago, arrived_20m_ago, ended_5m_ago, ""),
        ("apt_seed_03", "pat_seed_03", "doc_seed_01", "dep_seed_01", today_iso, "09:40", "SCHEDULED", "CHECKED_IN", "Chest tightness follow-up", "tok_seed_03", 103, f"ARA-{compact_today}-103", 1, "CALLED", 15, arrived_20m_ago, called_3m_ago, "", ""),
        ("apt_seed_04", "pat_seed_04", "doc_seed_01", "dep_seed_01", today_iso, "10:00", "WALK_IN", "CHECKED_IN", "Palpitations walk-in", "tok_seed_04", 104, f"ARA-{compact_today}-104", 2, "WAITING", 35, arrived_20m_ago, "", "", ""),
        ("apt_seed_05", "pat_seed_05", "doc_seed_02", "dep_seed_02", today_iso, "09:15", "SCHEDULED", "CHECKED_IN", "Skin rash consultation", "tok_seed_05", 101, f"KME-{compact_today}-101", 1, "WAITING", 15, arrived_20m_ago, "", "", ""),
        ("apt_seed_06", "pat_seed_06", "doc_seed_02", "dep_seed_02", today_iso, "09:30", "WALK_IN", "CHECKED_IN", "Allergy assessment", "tok_seed_06", 102, f"KME-{compact_today}-102", 0, "SKIPPED", 0, arrived_20m_ago, called_3m_ago, "", ""),
        ("apt_seed_07", "pat_seed_07", "doc_seed_03", "dep_seed_03", today_iso, "10:00", "SCHEDULED", "BOOKED", "Pediatric vaccination consult", "tok_seed_07", 101, f"PNA-{compact_today}-101", 1, "WAITING", 0, "", "", "", ""),
        ("apt_seed_08", "pat_seed_08", "doc_seed_04", "dep_seed_04", today_iso, "10:15", "SCHEDULED", "IN_CONSULTATION", "Sinusitis follow-up", "tok_seed_08", 101, f"AVE-{compact_today}-101", 0, "IN_CONSULTATION", 0, arrived_20m_ago, arrived_20m_ago, ended_5m_ago, ""),
        ("apt_seed_09", "pat_seed_09", "doc_seed_05", "dep_seed_05", today_iso, "10:20", "SCHEDULED", "BOOKED", "Annual vision screening", "tok_seed_09", 101, f"DSH-{compact_today}-101", 1, "WAITING", 0, "", "", "", ""),
        ("apt_seed_10", "pat_seed_10", "doc_seed_06", "dep_seed_06", today_iso, "10:40", "SCHEDULED", "NO_SHOW", "Prenatal checkup", "tok_seed_10", 101, f"SKU-{compact_today}-101", 0, "NO_SHOW", 0, "", called_3m_ago, "", ""),
        ("apt_seed_11", "pat_seed_01", "doc_seed_03", "dep_seed_03", tomorrow_iso, "09:15", "SCHEDULED", "CONFIRMED", "Family wellness review", "tok_seed_11", 101, f"PNA-{compact_tomorrow}-101", 1, "WAITING", 0, "", "", "", ""),
        ("apt_seed_12", "pat_seed_02", "doc_seed_05", "dep_seed_05", tomorrow_iso, "09:40", "SCHEDULED", "CANCELLED", "Patient requested cancellation", "tok_seed_12", 101, f"DSH-{compact_tomorrow}-101", 0, "CANCELLED", 0, "", "", "", ""),
    ]

    new_appts: List[Dict[str, Any]] = []
    new_tokens: List[Dict[str, Any]] = []
    for (
        apt_id,
        pat_id,
        doc_id,
        dep_id,
        appt_date,
        slot_time,
        b_type,
        a_status,
        reason,
        tok_id,
        tok_num,
        tok_code,
        tok_pos,
        tok_status,
        est_wait,
        arrived,
        called,
        started,
        ended,
    ) in appts_tokens_spec:
        if apt_id not in existing_appt_ids:
            new_appts.append(
                {
                    "appointment_id": apt_id,
                    "patient_id": pat_id,
                    "doctor_id": doc_id,
                    "department_id": dep_id,
                    "appointment_date": appt_date,
                    "slot_time": slot_time,
                    "booking_type": b_type,
                    "status": a_status,
                    "reason": reason,
                    "token_id": tok_id,
                    "booked_by_role": "RECEPTIONIST" if b_type == "WALK_IN" else "PATIENT",
                    "booked_by_id": "stf_seed_rec_01" if b_type == "WALK_IN" else pat_id,
                    "created_at": created_25m_ago,
                    "updated_at": now_iso,
                }
            )
        if tok_id not in existing_tok_ids:
            new_tokens.append(
                {
                    "token_id": tok_id,
                    "token_number": str(tok_num),
                    "token_code": tok_code,
                    "appointment_id": apt_id,
                    "patient_id": pat_id,
                    "doctor_id": doc_id,
                    "queue_date": appt_date,
                    "queue_position": str(tok_pos),
                    "status": tok_status,
                    "called_at": called,
                    "consultation_started_at": started,
                    "consultation_ended_at": ended,
                    "estimated_wait_minutes": str(est_wait),
                    "created_at": created_25m_ago,
                    "updated_at": now_iso,
                    "arrived_at": arrived,
                }
            )

    # 6. ScheduleChanges (pending, approved, rejected)
    changes_spec = [
        (
            "chg_seed_01",
            "doc_seed_02",
            today_iso,
            "09:00",
            "10:00",
            "Emergency Dermatology ward round",
            json.dumps(["apt_seed_05"]),
            json.dumps(
                [
                    {
                        "appointment_id": "apt_seed_05",
                        "patient_id": "pat_seed_05",
                        "original_doctor_id": "doc_seed_02",
                        "original_date": today_iso,
                        "original_slot_time": "09:15",
                        "proposed_doctor_id": "doc_seed_02",
                        "proposed_doctor_name": "Dr. Karthik Menon",
                        "proposed_date": today_iso,
                        "proposed_slot_time": "10:15",
                        "resolution_status": "PROPOSED_ALTERNATIVE",
                    }
                ]
            ),
            "PENDING_REVIEW",
            "stf_seed_doc_02",
            "",
            "",
        ),
        ("chg_seed_02", "doc_seed_06", today_iso, "10:00", "11:00", "Operating theatre extension", json.dumps(["apt_seed_10"]), json.dumps([]), "PENDING_REVIEW", "stf_seed_doc_06", "", ""),
        ("chg_seed_03", "doc_seed_05", leave_day_1, "00:00", "23:59", "Scheduled Ophthalmology conference coverage", json.dumps([]), json.dumps([]), "APPROVED", admin_id, admin_id, "Approved coverage plan"),
        ("chg_seed_04", "doc_seed_08", leave_day_2, "14:00", "16:00", "Requested afternoon slot shift", json.dumps([]), json.dumps([]), "REJECTED", "stf_seed_doc_08", admin_id, "Afternoon clinic remains active"),
    ]
    new_changes = [
        {
            "change_id": cid,
            "doctor_id": doc_id,
            "change_date": chg_date,
            "start_time": st,
            "end_time": et,
            "reason": reason,
            "affected_appointment_ids": aff,
            "proposed_reschedules_json": prop,
            "status": status_val,
            "requested_by_id": req_by,
            "reviewed_by_id": rev_by,
            "review_notes": notes,
            "created_at": now_iso,
            "updated_at": now_iso,
        }
        for cid, doc_id, chg_date, st, et, reason, aff, prop, status_val, req_by, rev_by, notes in changes_spec
        if cid not in existing_change_ids
    ]

    # 7. AuditLog entries (10 entries summarizing seeded operations)
    new_audits = [
        {
            "audit_id": f"aud_seed_{i:02d}_{today_iso.replace('-', '')}",
            "actor_id": admin_id,
            "actor_role": "ADMIN",
            "action": act,
            "entity_type": etype,
            "entity_id": eid,
            "details_json": json.dumps({"seeded": True}),
            "created_at": now_iso,
        }
        for i, (act, etype, eid) in enumerate(
            [
                ("CREATE_DEPARTMENT", "DEPARTMENT", "dep_seed_01"),
                ("CREATE_DOCTOR", "DOCTOR", "doc_seed_01"),
                ("CREATE_STAFF", "STAFF", "stf_seed_rec_01"),
                ("CREATE_SHIFT", "SHIFT", "shf_seed_01"),
                ("REPORT_DOCTOR_DELAY", "DOCTOR", "doc_seed_02"),
                ("REPORT_DOCTOR_DELAY", "DOCTOR", "doc_seed_06"),
                ("REGISTER_WALK_IN", "APPOINTMENT", "apt_seed_04"),
                ("APPOINTMENT_CHECK_IN", "APPOINTMENT", "apt_seed_03"),
                ("COMPLETE_CONSULTATION", "TOKEN", "tok_seed_01"),
                ("CREATE_SCHEDULE_CHANGE", "SCHEDULE_CHANGE", "chg_seed_01"),
            ],
            start=1,
        )
        if f"aud_seed_{i:02d}_{today_iso.replace('-', '')}" not in existing_audit_ids
    ]

    # Batch append cleanly once per worksheet
    summary = {
        SHEET_DEPARTMENTS: _batch_append(client, SHEET_DEPARTMENTS, new_depts),
        SHEET_DOCTORS: _batch_append(client, SHEET_DOCTORS, new_docs),
        SHEET_STAFF: _batch_append(client, SHEET_STAFF, new_staff),
        SHEET_SHIFTS: _batch_append(client, SHEET_SHIFTS, new_shifts),
        SHEET_PATIENTS: _batch_append(client, SHEET_PATIENTS, new_patients),
        SHEET_APPOINTMENTS: _batch_append(client, SHEET_APPOINTMENTS, new_appts),
        SHEET_TOKENS: _batch_append(client, SHEET_TOKENS, new_tokens),
        SHEET_SCHEDULE_CHANGES: _batch_append(client, SHEET_SCHEDULE_CHANGES, new_changes),
        SHEET_AUDIT_LOG: _batch_append(client, SHEET_AUDIT_LOG, new_audits),
    }

    print("Seed batch summary (newly inserted rows):")
    for sheet_name, count in summary.items():
        print(f"  {sheet_name:16s}: +{count}")


if __name__ == "__main__":
    main()
