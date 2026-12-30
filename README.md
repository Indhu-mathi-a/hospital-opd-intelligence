# City Care Hospital — Hospital OPD Intelligence

Full-stack Outpatient Department (OPD) management, online appointment booking, live queue token tracking, and clinical scheduling platform built for **City Care Hospital**.

- **Frontends:** 3 React + Vite + Tailwind CSS v4 applications (`landing-app`, `patient-app`, `hospital-app`)
- **Backend:** Python FastAPI REST API (`backend/`)
- **Database:** Google Sheets API v4 — single source of truth
- **Notifications:** Resend HTTPS API (production) / Gmail SMTP fallback (local dev)
- **Hosting:** Cloudflare Workers (`wrangler.jsonc`) + Render (`render.yaml`)

---

## 1. System Architecture

```mermaid
flowchart LR
    U["Patients & Hospital Staff"] --> CF["Cloudflare Workers Static Assets\n/ (Landing) | /patient/ | /hospital/"]
    CF -->|"HTTPS REST + JWT Bearer"| API["FastAPI Backend (backend/)\nSingle Uvicorn Worker / Docker"]
    API -->|"Google Sheets API v4 (REST)"| GS["Google Sheets\n(10 Worksheets)"]
    API -->|"HTTPS Port 443"| RESEND["Resend Email API\nConfirmations & Alerts"]
```

---

## 2. Repository Structure

```text
D:\OPD HOSPITAL\
├── package.json                  # Root script: npm run build:cloudflare
├── wrangler.jsonc                # Cloudflare Workers Static Assets config
├── src/worker.js                 # Multi-SPA edge router (/, /patient/*, /hospital/*)
├── scripts/build-cloudflare.mjs  # Builds all 3 frontends into unified dist/
├── landing-app/                  # Public hospital landing & live directory (port 5175)
├── patient-app/                  # Patient care & appointment booking portal (port 5173)
├── hospital-app/                 # Staff RBAC operations portal (port 5174)
└── backend/                      # FastAPI application, Google Sheets client, tests
    ├── Dockerfile                # Production container for Railway / Docker hosts
    ├── requirements.txt
    ├── .env.example
    ├── app/
    │   ├── main.py               # FastAPI app & lifespan initialization
    │   ├── core/config.py        # Settings & CORS configuration
    │   ├── routers/              # 9 API routers (/api/v1/*)
    │   ├── services/             # Business logic, queue, waiting time, email
    │   ├── schemas/              # Pydantic request/response models
    │   └── storage/              # Google Sheets schema & repository
    ├── scripts/
    │   ├── init_sheets.py        # Initializes worksheet headers & bootstrap admin
    │   └── seed_demo_data.py     # Optional demo data seeder
    └── tests/                    # Isolated pytest suite
```

---

## 3. Portals & Features

### A. Public Landing Portal (`landing-app/` → `/`)
- City Care Hospital overview, services, and senior-friendly 4-step care guide
- Live clinical department and active specialist search (fetched from `/api/v1/admin/departments` and `/api/v1/admin/doctors`)
- Direct entry points to the **Patient Portal** (`/patient/`) and **Doctor & Staff Portal** (`/hospital/`)

### B. Patient Care Portal (`patient-app/` → `/patient/`)
- **Authentication:** Patient registration (`/register`), login (`/login`), JWT session persistence, and sign-out
- **Patient Home & Dashboard (`/`, `/dashboard`):** Personalized welcome, next upcoming appointment, live queue token position, estimated waiting time, profile view, appointment history, and cancellation
- **Department & Doctor Discovery (`/discover`, `/doctors/:doctorId`):** Browse active departments, filter doctors, and inspect live availability status
- **Appointment Booking (`/book`, `/book/:doctorId`):** Real-time slot lookup (`/api/v1/appointments/slots`) respecting doctor shifts, break windows, leave dates, and concurrency locking

### C. Hospital Management Portal (`hospital-app/` → `/hospital/`)
Role-based access control (`ADMIN`, `RECEPTIONIST`, `DOCTOR`) enforced in both FastAPI dependencies and frontend routes:
- **Hospital Admin (`ADMIN`):**
  - `/admin` — Operational reports & daily OPD summary
  - `/admin/departments` — Create, edit, activate/deactivate departments
  - `/admin/doctors` — Create, edit, activate/deactivate doctor profiles
  - `/admin/staff` — Create and manage Receptionist & Doctor accounts (linked to `doctor_id`)
  - `/admin/shifts` — Configure weekly shifts, consultation durations, and break windows (`break_start`, `break_end`)
  - `/admin/leaves` — Record/cancel single- or multi-day leaves and review `ScheduleChanges` for affected appointments
  - `/admin/delays` — Report and resolve doctor delays
- **Receptionist (`RECEPTIONIST`):**
  - `/reception/desk` — Patient lookup & duplicate check, walk-in patient registration, walk-in appointment booking, appointment check-in, token generation, and queue actions (`WAITING` → `CALLED` / `SKIPPED` / `NO_SHOW`, recall)
  - `/admin/delays` — View/report doctor delays
- **Doctor (`DOCTOR`):**
  - `/doctor/queue` — Isolated personal patient queue (`WAITING` → `CALLED` → `IN_CONSULTATION` → `COMPLETED`, plus `SKIPPED` / `NO_SHOW` / recall)
  - `/admin/delays` — Report/resolve own delays

---

## 4. Google Sheets Database Schema

All data is stored in a single Google Spreadsheet across 10 worksheets defined in `backend/app/storage/sheets_schema.py`:

| Worksheet | Primary Key | Columns |
| --- | --- | --- |
| `Patients` | `patient_id` | `patient_id`, `full_name`, `email`, `phone`, `date_of_birth`, `gender`, `address`, `password_hash`, `is_active`, `created_at`, `updated_at` |
| `Doctors` | `doctor_id` | `doctor_id`, `staff_id`, `department_id`, `full_name`, `specialization`, `consultation_duration_min`, `availability_status`, `is_active`, `created_at`, `updated_at` |
| `Departments` | `department_id` | `department_id`, `name`, `description`, `is_active`, `created_at`, `updated_at` |
| `Staff` | `staff_id` | `staff_id`, `full_name`, `email`, `role`, `doctor_id`, `password_hash`, `is_active`, `created_at`, `updated_at` |
| `Shifts` | `shift_id` | `shift_id`, `doctor_id`, `day_of_week`, `start_time`, `end_time`, `effective_date`, `is_leave`, `leave_reason`, `delay_minutes`, `is_active`, `created_at`, `updated_at`, `break_start`, `break_end` |
| `Appointments` | `appointment_id` | `appointment_id`, `patient_id`, `doctor_id`, `department_id`, `appointment_date`, `slot_time`, `booking_type`, `status`, `reason`, `token_id`, `booked_by_role`, `booked_by_id`, `created_at`, `updated_at` |
| `Tokens` | `token_id` | `token_id`, `token_number`, `token_code`, `appointment_id`, `patient_id`, `doctor_id`, `queue_date`, `queue_position`, `status`, `called_at`, `consultation_started_at`, `consultation_ended_at`, `estimated_wait_minutes`, `created_at`, `updated_at`, `arrived_at` |
| `ScheduleChanges` | `change_id` | `change_id`, `doctor_id`, `change_date`, `start_time`, `end_time`, `reason`, `affected_appointment_ids`, `proposed_reschedules_json`, `status`, `requested_by_id`, `reviewed_by_id`, `review_notes`, `created_at`, `updated_at` |
| `Notifications` | `notification_id` | `notification_id`, `recipient_email`, `recipient_type`, `patient_id`, `appointment_id`, `event_type`, `subject`, `body_preview`, `status`, `error_message`, `sent_at`, `created_at` |
| `AuditLog` | `audit_id` | `audit_id`, `actor_id`, `actor_role`, `action`, `entity_type`, `entity_id`, `details_json`, `created_at` |

---

## 5. Backend API Endpoints

Interactive OpenAPI documentation is available at `/docs` and `/redoc` when the FastAPI server is running.

- **Health:** `GET /`, `GET /health`
- **Authentication (`/api/v1/auth`):** `POST /patient/register`, `POST /patient/login`, `POST /staff/login`, `GET /me`
- **Administration (`/api/v1/admin`):** `GET|POST /departments`, `PATCH /departments/{department_id}`, `GET|POST /doctors`, `PATCH /doctors/{doctor_id}`, `GET|POST /staff`, `PATCH /staff/{staff_id}`, `PATCH /staff/{staff_id}/status`, `GET /audit-logs`
- **Patients (`/api/v1/patients`):** `GET|POST /`, `GET /duplicates`, `GET|PATCH /{patient_id}`, `GET /{patient_id}/appointments`
- **Appointments (`/api/v1/appointments`):** `GET /slots`, `GET|POST /`, `POST /walk-in`, `POST /{appointment_id}/cancel`, `POST /{appointment_id}/reschedule`, `POST /{appointment_id}/check-in`
- **Queue & Tokens (`/api/v1/queue`):** `GET /desk`, `GET /doctors/{doctor_id}`, `POST /doctors/{doctor_id}/call-next`, `GET /tokens/{token_id}`, `GET /tokens/{token_id}/waiting-time`, `POST /tokens/{token_id}/{start|complete|skip|recall|no-show}`
- **Staffing (`/api/v1/staffing`):** `GET|POST /shifts`, `PATCH /shifts/{shift_id}`, `POST /leaves`, `POST /leaves/{shift_id}/cancel`, `PATCH /doctors/{doctor_id}/availability`, `GET|POST /delays`, `GET /workload`
- **Schedule Changes (`/api/v1/schedule-changes`):** `GET|POST /`, `POST /{change_id}/review`
- **Notifications (`/api/v1/notifications`):** `GET /`
- **Reports (`/api/v1/reports`):** `GET /operational`, `GET /dashboard-overview`

---

## 6. Local Development Setup

### Prerequisites
- **Python 3.11+** (Docker uses `python:3.13-slim`)
- **Node.js 20+** and `npm`
- A Google Cloud Service Account JSON key with access to your Google Spreadsheet
- A Gmail App Password (optional, for SMTP email notifications)

### Step 1: Configure & Run the Backend
```powershell
cd "D:\OPD HOSPITAL\backend"
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
Copy-Item .env.example .env
```
Edit `backend/.env` with your `JWT_SECRET_KEY`, `GOOGLE_SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_FILE` (or `GOOGLE_SERVICE_ACCOUNT_JSON`), `SMTP_*`, and `BOOTSTRAP_ADMIN_*` values, then initialize worksheets and start the API:
```powershell
.\.venv\Scripts\python.exe scripts\init_sheets.py
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Verify at `http://127.0.0.1:8000/health` and `http://127.0.0.1:8000/docs`.

### Step 2: Run the Three Frontends
In separate terminals:
```powershell
# Terminal A — Landing Portal (http://localhost:5175)
cd "D:\OPD HOSPITAL\landing-app"
npm install
npm run dev

# Terminal B — Patient Portal (http://localhost:5173)
cd "D:\OPD HOSPITAL\patient-app"
npm install
npm run dev

# Terminal C — Hospital Management Portal (http://localhost:5174)
cd "D:\OPD HOSPITAL\hospital-app"
npm install
npm run dev
```

---

## 7. Testing & Build Verification

### Backend Automated Tests
All tests run against isolated in-memory repositories (`backend/tests/`):
```powershell
cd "D:\OPD HOSPITAL\backend"
.\.venv\Scripts\python.exe -m pytest -v
```
Test suites:
- `test_auth_and_rbac.py`
- `test_departments_rbac.py`
- `test_doctors_rbac.py`
- `test_staff_management_rbac.py`
- `test_scheduling_shifts_breaks_leaves_delays.py`
- `test_appointments_concurrency_and_queue.py`
- `test_receptionist_desk_and_queue.py`
- `test_schedule_changes_email_and_reports.py`
- `test_storage_and_email_adapter.py`

### Frontend Production Builds
```powershell
# Unified Cloudflare bundle (outputs to D:\OPD HOSPITAL\dist)
cd "D:\OPD HOSPITAL"
npm run build:cloudflare
```

---

## 8. Production Deployment (Cloudflare + Always-On Backend)

### Part 1: Deploy Backend (`backend/`) to Render (Docker Web Service)
1. Create a **Web Service** on Render from this GitHub repository (or import `render.yaml`):
   - **Runtime:** Docker (`backend/Dockerfile`, context `backend/`)
   - **Health Check Path:** `/health`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1` *(single worker required for in-process Google Sheets locking and bounded cache)*
2. Set environment variables in **Render → Environment**:
   - `APP_ENV` = `production`
   - `DEBUG` = `false`
   - `JWT_SECRET_KEY` = strong random 32+ char secret
   - `CORS_ORIGINS` = `https://hospital-opd-intelligence.indhuanandan611.workers.dev`
   - `GOOGLE_SPREADSHEET_ID` = your Google Spreadsheet ID
   - `GOOGLE_SERVICE_ACCOUNT_JSON` = single-line JSON contents of your Google service account key
   - `RESEND_API_KEY` = your Resend API key (`re_...`)
   - `RESEND_FROM_EMAIL` = your verified Resend sender address (e.g., `appointments@yourdomain.com` or `onboarding@resend.dev` for sandbox testing to your own verified Resend email)
   - `SMTP_FROM_NAME` = `City Care Hospital OPD`
3. Copy the backend's live HTTPS URL (for example, `https://hospital-opd-intelligence.onrender.com`).

### Part 2: Deploy Frontends to Cloudflare Workers with Static Assets
1. Connect the repository in **Cloudflare Dashboard → Workers & Pages** (`wrangler.jsonc` is preconfigured).
2. Build settings:
   - **Build command:** `npm run build:cloudflare`
   - **Deploy command:** `npx wrangler deploy`
3. Under **Settings → Build → Variables and secrets**, set:
   - `VITE_API_BASE_URL` = `https://your-backend.up.railway.app` *(no trailing slash)*
4. Trigger **Retry deployment** so Vite bakes `VITE_API_BASE_URL` into all three portals.

---

## 9. Security Practices
- Never commit `.env`, `.dev.vars`, `service-account.json`, `*.pem`, `*.key`, or `Accounts` (all excluded in `.gitignore`).
- Passwords are hashed with `bcrypt` and never returned in API responses or audit logs.
- Patient tokens (`PATIENT`) and staff tokens (`ADMIN`, `RECEPTIONIST`, `DOCTOR`) use separate authentication flows and strict backend RBAC checks.
