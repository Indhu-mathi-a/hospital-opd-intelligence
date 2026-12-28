# HOSPITAL OPD INTELLIGENCE
## Hospital OPD Waiting Time and Staffing Management System

**Project Title:** Hospital OPD Intelligence — Outpatient Waiting Time & Staffing Management System  
**Organization / Branding:** City Care Hospital  
**Technology:** React.js (Vite + Tailwind CSS), Python FastAPI (REST API), Google Sheets API, Gmail SMTP, Cloudflare Workers Static Assets  

---

## Table of Contents

1. [Project Overview](#1-project-overview)  
2. [Problem Statement](#2-problem-statement)  
3. [Existing System](#3-existing-system)  
4. [Proposed Solution](#4-proposed-solution)  
5. [Project Objectives](#5-project-objectives)  
6. [System Architecture](#6-system-architecture)  
7. [Technology Stack](#7-technology-stack)  
8. [Main System Modules](#8-main-system-modules)  
9. [User Roles and Responsibilities](#9-user-roles-and-responsibilities)  
10. [Complete System Workflow](#10-complete-system-workflow)  
11. [Backend Development & REST API Specification](#11-backend-development--rest-api-specification)  
12. [Google Sheets Integration & Data Schema](#12-google-sheets-integration--data-schema)  
13. [Authentication, Authorization, and Security](#13-authentication-authorization-and-security)  
14. [Implementation Plan](#14-implementation-plan)  
15. [Challenges Faced During Development](#15-challenges-faced-during-development)  
16. [Error Handling and Troubleshooting](#16-error-handling-and-troubleshooting)  
17. [Testing Strategy & Verification](#17-testing-strategy--verification)  
18. [Expected Outcomes](#18-expected-outcomes)  
19. [Future Enhancements](#19-future-enhancements)  
20. [Conclusion](#20-conclusion)  

---

## 1. Project Overview

**Hospital OPD Intelligence** is a full-stack, web-based Hospital Outpatient Department (OPD) Management System engineered to modernize patient appointment booking, token-based queue coordination, dynamic waiting-time estimation, and clinical staff scheduling for **City Care Hospital**.

In conventional outpatient departments, daily clinical operations involve numerous interdependent manual tasks: patient registration at reception counters, verifying doctor clinic timings, issuing paper queue tokens, tracking patient arrivals, managing consultation rooms, handling sudden doctor delays or emergency leaves, and communicating schedule updates to waiting patients. When these tasks are handled manually or across disconnected registers, hospitals suffer from overcrowded waiting lobbies, unpredictable waiting periods, missed appointments, double-booked slots, and heavy administrative overhead.

**Hospital OPD Intelligence** addresses these operational challenges through a unified digital platform built around a shared **Python FastAPI REST API** and **Google Sheets** as the centralized data store. Rather than forcing patients and hospital staff into a single cluttered interface, the platform separates user experiences into three purpose-built React web applications while keeping business logic, validation, concurrency protection, and authorization unified on the backend:

1. **Landing Portal (`landing-app`):** The public-facing City Care Hospital gateway presenting hospital services, live active clinical departments, specialist doctors, senior-friendly guidance, and direct links to the Patient Portal and Hospital Management Portal.
2. **Patient Care Portal (`patient-app`):** A calm, mobile-first, accessible web portal allowing patients to register, authenticate securely, discover departments and doctors, view real-time available consultation slots, book or cancel appointments, monitor live queue token positions, view estimated waiting times, and review complete appointment history.
3. **Hospital Management Portal (`hospital-app`):** A role-protected clinical operations suite supporting **Hospital Administrators (`ADMIN`)**, **Receptionists (`RECEPTIONIST`)**, and **Doctors (`DOCTOR`)** with dedicated dashboards, department/doctor setup, staff account management, shift/break/leave/delay controls, reception desk check-in, walk-in registration, and live consultation queue management.

All persistent hospital records—including patients, doctors, departments, staff accounts, shifts, appointments, queue tokens, schedule changes, email notification logs, and audit trails—are stored cleanly in **Google Sheets** across ten structured worksheets, eliminating the setup and maintenance burden of an external SQL or NoSQL database server while preserving transparent auditability.

---

## 2. Problem Statement

Outpatient departments handle the highest daily patient volume in most hospitals. Yet traditional OPD workflows still rely heavily on manual front-desk registers, disconnected spreadsheets, telephone bookings, and verbal coordination between receptionists and doctors. This creates structural problems for both patients and hospital teams:

- **Unpredictable Patient Waiting Times:** Patients arrive at the hospital without knowing how many consultations are ahead of them, whether a doctor is running behind schedule, or when their turn is likely to occur.
- **Overcrowded Waiting Areas:** Lack of real-time queue visibility encourages patients to crowd around consultation rooms and reception desks, increasing anxiety—especially for senior citizens and patients needing assistance.
- **Booking Conflicts & Manual Errors:** Without automated slot validation against active shifts, break windows, leave dates, and existing bookings, staff can accidentally double-book slots or schedule patients during unavailable hours.
- **Fragmented Schedule & Leave Handling:** When a doctor takes planned or emergency leave or experiences a clinical delay, receptionists must manually inspect paper lists to identify affected patients and contact them one by one.
- **Limited Administrative Visibility:** Hospital administrators lack a real-time centralized view of daily appointment volume, waiting queues, consultation completion counts, active staffing coverage, and pending schedule disruptions.
- **Lack of Role Isolation:** Informal manual systems expose sensitive patient and staff records without strict authentication or role-based access control.

Therefore, a centralized, REST API-driven digital OPD system is required to coordinate online booking, walk-in registration, token generation, live queue progression, waiting-time estimation, staff scheduling, and automated email communication in real time.

---

## 3. Existing System

In a conventional hospital OPD environment without an integrated intelligence system, daily operations typically exhibit the following limitations:

1. **Manual Appointment Scheduling:** Patients must visit the hospital physically or call the reception desk during working hours to request an appointment, leading to long phone queues and missed calls.
2. **Siloed Record-Keeping:** Patient demographics, doctor rosters, daily registers, and leave notes are often maintained in separate notebooks or standalone spreadsheets with no cross-validation.
3. **Manual Token Allocation:** Sequential token slips are handwritten or printed without dynamic synchronization to online bookings, walk-in arrivals, or doctor consultation durations.
4. **No Real-Time Queue Visibility:** Patients waiting in the lobby have no digital way to check their current queue position, whether they have been called, or how long their remaining wait is.
5. **Reactive Delay & Leave Communication:** When a doctor is delayed or unavailable, patients frequently learn about the disruption only after arriving at the hospital.
6. **Weak Access Governance:** Paper registers and shared spreadsheets do not enforce role-based boundaries between administrative configuration, front-desk check-in, doctor consultation actions, and patient self-service.
7. **Absence of Audit Trails:** Routine operational changes (check-ins, skipped tokens, schedule updates, staff account edits) are rarely logged with actor identity and timestamps.

---

## 4. Proposed Solution

**Hospital OPD Intelligence** replaces fragmented manual OPD coordination with a centralized, role-governed web platform backed by REST APIs, Google Sheets persistence, and Gmail SMTP notifications.

### Key Capabilities of the Proposed Solution

- **Patient Self-Service Portal:** Patients can register an account, log in with JWT authentication, browse active departments and doctors, view genuinely open time slots filtered by shifts, breaks, leaves, and existing bookings, book or cancel appointments, receive a unique token code, and monitor live waiting-time estimates from home.
- **Walk-In & Reception Desk Integration:** Receptionists can search existing patients (with duplicate detection across name, email, and phone), register walk-in patients without creating staff accounts, book walk-in appointments using the exact same slot validation rules as online bookings, check in arriving patients, and manage the live waiting queue (`WAITING`, `CALLED`, `IN_CONSULTATION`, `COMPLETED`, `SKIPPED`, `NO_SHOW`).
- **Doctor Consultation Queue Isolation:** Linked doctor accounts access their own isolated consultation queue (`/doctor/queue`), allowing them to call the next waiting patient, start consultation, complete visits, mark no-shows, or skip/recall patients without accessing other doctors' queues.
- **Complete Shift, Break, Leave & Delay Engine:** Hospital Administrators configure weekly recurring shifts, specific-date overrides, consultation durations, break windows (`break_start` / `break_end`), single-day or multi-day leaves, and consultation delays. When new leave overlaps existing appointments, the system automatically flags affected appointments and generates `ScheduleChanges` records for explicit administrative review rather than silently deleting bookings.
- **Dynamic Waiting-Time Estimation:** A dedicated `WaitingTimeService` computes waiting-time estimates using the doctor's configured consultation duration, active queue position, patients currently in consultation, and reported delay minutes—never fabricated or fixed numbers.
- **Automated Email Notifications:** Gmail SMTP (`STARTTLS` on port `587`) sends confirmation, cancellation, and schedule-change emails, logging every delivery outcome honestly (`SENT` or `FAILED` with error reason) in the `Notifications` worksheet.
- **Zero-Database Infrastructure Simplicity:** Google Sheets acts as the sole persistent data store across 10 standardized worksheets with header validation, prefix-safe schema migration guards, short-TTL read caching (4 seconds) with automatic write invalidation to prevent Google Sheets API `429` quota spikes, and thread-safe concurrency locks for double-booking prevention.

---

## 5. Project Objectives

The primary objectives of **Hospital OPD Intelligence** are:

1. **Digitize OPD Appointment Booking:** Enable patients and receptionists to discover open slots and book appointments online in real time without double-booking conflicts.
2. **Eliminate Manual Administrative Overhead:** Streamline department setup, doctor profile management, staff provisioning, and shift configuration from a centralized admin console.
3. **Standardize Queue Token Allocation:** Automatically generate unique, doctor- and date-scoped tokens (`token_code` and sequential `token_number`) for booked and walk-in visits.
4. **Provide Transparent Waiting-Time Estimates:** Calculate and display realistic waiting times derived from queue position, consultation duration, and live doctor delays.
5. **Coordinate All Hospital Roles:** Connect Patients, Receptionists, Doctors, and Administrators on synchronized live data through dedicated role-appropriate interfaces.
6. **Enforce Clinical Schedule Integrity:** Validate appointment availability against active shifts, break windows, leave schedules, and doctor active status.
7. **Automate Patient Communication:** Deliver timely email notifications via Gmail SMTP for bookings, cancellations, and confirmed schedule changes, tracking delivery status transparently.
8. **Enforce Security & RBAC:** Protect every API endpoint with JWT (`HS256`) bearer authentication, `bcrypt` password hashing, strict role checks, and `AuditLog` tracking.
9. **Use Google Sheets as Single Data Store:** Maintain all operational records in structured Google Sheets worksheets without requiring external relational or document databases.
10. **Deliver Responsive Accessibility:** Provide a mobile-, tablet-, and laptop-friendly UI designed for ease of use by patients, including senior citizens, as well as fast-paced hospital staff.

---

## 6. System Architecture

The platform follows a decoupled **multi-frontend / single-API / Google Sheets** architecture where three independent React SPAs communicate over HTTPS REST APIs with a centralized FastAPI backend.

```mermaid
flowchart TB
    subgraph Clients["Frontend Applications (React + Vite + Tailwind CSS)"]
        LP["Landing Portal (landing-app)\nRoute: /"]
        PP["Patient Portal (patient-app)\nRoute: /patient/*"]
        HP["Hospital Portal (hospital-app)\nRoute: /hospital/*"]
    end

    subgraph Edge["Cloudflare Edge (Workers Static Assets)"]
        WR["src/worker.js + wrangler.jsonc\nServes dist/ assets & SPA fallbacks"]
    end

    subgraph Backend["FastAPI Backend (backend/app/main.py)"]
        API["9 REST Routers (/api/v1/*)\nJWT Auth & RBAC Middleware"]
        SVC["Domain Services\nBooking | Queue | WaitingTime | Staffing | Audit | Email"]
        CACHE["Sheets Repository & Cache\n4s Read TTL + Write Invalidation + Thread Locks"]
    end

    subgraph External["External Integrations"]
        GS["Google Sheets API v4\n(10 Worksheets)"]
        SMTP["Gmail SMTP Server\n(smtp.gmail.com:587 STARTTLS)"]
    end

    LP & PP & HP --> WR
    WR -->|"HTTPS JSON + Bearer JWT"| API
    API --> SVC
    SVC --> CACHE
    CACHE -->|"Service Account Auth"| GS
    SVC -->|"Async/Safe Delivery"| SMTP
```

### Architectural Layers

1. **Presentation & Edge Routing Layer:**
   - All three React + Vite applications compile into static production assets (`scripts/build-cloudflare.mjs` builds `landing-app` at `/`, `patient-app` at `/patient/`, and `hospital-app` at `/hospital/` into a unified `dist/` directory).
   - `src/worker.js` handles Cloudflare Workers Static Assets routing: static assets are served directly from Cloudflare's global edge cache, while client-side SPA routes under `/patient/*`, `/hospital/*`, and `/*` resolve cleanly to the corresponding `index.html`.
2. **REST API Gateway Layer (FastAPI):**
   - Exposes versioned REST endpoints under `/api/v1/*` alongside `/health`, `/docs` (Swagger UI), and `/redoc`.
   - Applies CORS middleware (`CORS_ORIGINS`), validates Pydantic request/response schemas, authenticates Bearer JWTs, and enforces role permissions (`ADMIN`, `RECEPTIONIST`, `DOCTOR`, `PATIENT`).
3. **Business Logic & Concurrency Layer:**
   - Services enforce business rules such as preventing overlapping active shifts, rejecting bookings during breaks or leaves, enforcing valid queue state transitions (`WAITING → CALLED → IN_CONSULTATION → COMPLETED`), recalculating waiting times on queue events, and using thread-level locking around slot booking and token assignment.
4. **Google Sheets Storage & Quota Protection Layer:**
   - `SheetsClient` / repository classes manage reading and writing across the 10 Google Sheets tabs, maintain a short 4-second read cache to prevent Google Sheets API `429 RATE_LIMIT_EXCEEDED` errors during dashboard refreshes, invalidate affected cache entries immediately on writes, and surface clean HTTP `429`/`503` responses if upstream Google quotas are exceeded.

---

## 7. Technology Stack

| Layer / Component | Technology Used | Purpose in Project |
|---|---|---|
| **Frontend UI Library** | React.js (`18.3.1`) | Component-based interfaces for Landing, Patient, and Hospital portals |
| **Language (Frontend)** | JavaScript (ES Modules) | Client state, routing, form validation, and service integration |
| **Frontend Build Tool** | Vite (`6.x`) | Fast HMR development server and hashed production asset bundling |
| **Styling Framework** | Tailwind CSS (`v4`) | Responsive mobile, tablet, and desktop layouts with consistent palette (`#1b3687` royal blue, `#77e58c` mint green) |
| **HTTP Client** | Axios (`1.8.x`) | REST API requests with JWT Bearer interceptors, timeouts, and 401/403 handling |
| **Routing & Icons** | React Router DOM (`v7`), Lucide React | Protected client routing and accessible healthcare UI icons |
| **Backend Language** | Python (`3.11+` / Docker `3.13-slim`) | Server-side application runtime |
| **Backend Framework** | FastAPI (`>=0.115.0`) + Uvicorn | High-performance REST API, dependency injection, and OpenAPI schema generation |
| **Validation** | Pydantic v2 & `pydantic-settings` | Strict request/response validation and `.env` configuration loading |
| **Authentication** | PyJWT (`HS256`) | Stateless signed access tokens with configurable expiration (`480` min default) |
| **Password Security** | `bcrypt` | Salted one-way password hashing for patients and hospital staff |
| **Data Storage** | Google Sheets API v4 (`google-api-python-client`, `google-auth`) | Centralized persistent storage across 10 structured worksheets |
| **Email Service** | Gmail SMTP (`smtplib` STARTTLS port `587`) | Automated booking, cancellation, and schedule-change email notifications |
| **Automated Testing** | `pytest` + `httpx` | Isolated unit and API integration tests with in-memory sheet repositories |
| **Edge / Frontend Hosting** | Cloudflare Workers Static Assets (`wrangler.jsonc`) | Global edge delivery for unified `/`, `/patient/`, and `/hospital/` portals |
| **Backend Containerization** | Docker (`backend/Dockerfile`) | Portable deployment for cloud Python/Docker hosts |
| **Version Control** | Git & GitHub | Source control, deployment triggers, and secret exclusion via `.gitignore` |

---

## 8. Main System Modules

### 8.1 Landing Portal (`landing-app`)
The Landing Portal serves as the public front door of **City Care Hospital** (`/`):
- Displays hospital overview, core outpatient services, and live active clinic/specialist counts fetched directly from backend APIs.
- Includes a live department and doctor search bar for instant clinic discovery.
- Features a 4-step senior-friendly guided patient flow and direct navigation buttons to the **Patient Care Portal** (`/patient/`) and **Hospital Management Portal** (`/hospital/`).

### 8.2 Patient Management Module (`patient-app` + `patients.py`)
Manages patient onboarding, authentication, and personal medical visit records:
- **Registration & Login:** Patients register with full name, email, phone, date of birth, gender, optional address, and password (`bcrypt`-hashed).
- **Patient Profile:** Authenticated patients can view and update their contact details (`GET / PATCH /api/v1/patients/{patient_id}`).
- **Appointment History:** Displays past, active, cancelled, and rescheduled visits with doctor, department, date, time slot, and token status.
- **Duplicate Lookup (Staff):** Receptionists can check for duplicate patient records by name, email, or phone before registering a walk-in patient (`GET /api/v1/patients/duplicates`).

### 8.3 Appointment Management Module (`appointments.py` + `BookAppointmentPage.jsx`)
Coordinates end-to-end appointment discovery, validation, booking, and cancellation:
- **Slot Discovery:** `GET /api/v1/appointments/slots` computes open time slots for a selected `doctor_id` and `appointment_date` by intersecting active shifts, excluding configured `break_start`–`break_end` intervals, blocking active leave dates, and excluding already-booked slots.
- **Online & Walk-In Booking:** Supports patient self-booking (`POST /api/v1/appointments`) and receptionist walk-in booking (`POST /api/v1/appointments/walk-in`) with concurrency locking to prevent double booking.
- **Cancellation & Rescheduling:** Allows authorized cancellation (`POST /api/v1/appointments/{id}/cancel`) and rescheduling (`POST /api/v1/appointments/{id}/reschedule`), freeing the slot and updating linked token state.

### 8.4 Queue Management Module (`queue.py` + `ReceptionistDashboardPage.jsx` + `DoctorQueuePage.jsx`)
Controls real-time OPD patient flow from arrival through consultation completion:
- **Appointment Check-In:** Receptionists verify booked appointments (`POST /api/v1/appointments/{id}/check-in`), record arrival timestamp (`arrived_at`), and activate/assign the queue token.
- **Token Lifecycle & State Machine:** Enforces valid transitions across `WAITING`, `CALLED`, `IN_CONSULTATION`, `COMPLETED`, `SKIPPED`, and `NO_SHOW`.
- **Reception Desk Actions:** Filterable daily queue view (`GET /api/v1/queue/desk`), call next patient, mark skipped, recall skipped patient, or mark no-show.
- **Doctor Queue Isolation:** Doctors only see and act upon their own assigned doctor queue (`GET /api/v1/queue/doctors/{doctor_id}`).

### 8.5 Waiting-Time Estimation Module (`WaitingTimeService`)
Calculates real-time waiting estimates without fabricated numbers:
- Considers the doctor's `consultation_duration_min`, the token's live `queue_position`, whether a patient is currently `IN_CONSULTATION`, and active reported `delay_minutes`.
- Automatically recalculates estimates across active tokens whenever patients check in, get called, start or complete consultation, get skipped, or when delays are reported/resolved.
- Exposed via `GET /api/v1/queue/tokens/{token_id}/waiting-time` and surfaced on both the Patient Dashboard and Receptionist/Doctor queues.

### 8.6 Doctor Management Module (`admin.py` + `DoctorsPage.jsx`)
Allows Hospital Admins to configure clinical profiles:
- Create and edit doctor records (`full_name`, `department_id`, `specialization`, `consultation_duration_min`, `availability_status`).
- Activate or deactivate doctor profiles without deleting historical appointments.
- Inactive doctors are automatically excluded from patient slot availability.

### 8.7 Staff Account Management Module (`admin.py` + `StaffManagementPage.jsx`)
Allows Hospital Admins to provision and govern hospital staff accounts:
- Create `RECEPTIONIST` and `DOCTOR` accounts with unique emails and `bcrypt`-hashed passwords.
- Enforces **1-to-1 active doctor linking**: a `DOCTOR` staff account must link to an active `doctor_id`, updates the linked doctor profile's `staff_id`, and prevents linking one doctor profile to multiple active staff accounts.
- Activate/deactivate staff accounts (`PATCH /api/v1/admin/staff/{staff_id}/status`) while preventing an admin from deactivating their own active account.

### 8.8 Shift, Break, Leave & Delay Management Module (`staffing.py` + `schedule_changes.py`)
Provides complete clinical scheduling and disruption handling:
- **Shifts & Breaks:** Configure working days (`day_of_week` or `effective_date`), `start_time`, `end_time`, `break_start`, and `break_end`, validating that breaks lie inside shift bounds and preventing overlapping active shifts.
- **Multi-Day Leave & Schedule Changes:** Recording leave (`POST /api/v1/staffing/leaves`) detects overlapping booked appointments, creates `ScheduleChanges` review records without silently deleting appointments, and supports leave cancellation (`POST /api/v1/staffing/leaves/{shift_id}/cancel`). Admins explicitly review and apply reschedules (`POST /api/v1/schedule-changes/{change_id}/review`).
- **Doctor Delays:** Staff can report expected delay minutes with reason (`POST /api/v1/staffing/delays`) and inspect historical delay logs (`GET /api/v1/staffing/delays`).

### 8.9 Email Notification Module (`notifications.py` + Gmail SMTP)
Handles external patient communication transparently:
- Sends formatted emails via Gmail SMTP (`STARTTLS` port `587`) on confirmed bookings, cancellations, and approved schedule changes.
- Records every notification attempt in the `Notifications` worksheet with `status` (`SENT` or `FAILED`), `error_message` on failure, `sent_at`, and `created_at`—never faking delivery success when SMTP fails.

### 8.10 Reports & Operational Monitoring Module (`reports.py` + `AdminDashboardPage.jsx`)
Provides centralized operational visibility for Hospital Administrators:
- `GET /api/v1/reports/dashboard-overview` powers role-tailored Overview dashboards (`ADMIN`, `RECEPTIONIST`, `DOCTOR`) with live counts (today's appointments, waiting, in consultation, completed, average wait time, doctors on duty).
- `GET /api/v1/reports/operational` provides operational summaries and workload metrics (`GET /api/v1/staffing/workload`) plus audit trail inspection (`GET /api/v1/admin/audit-logs`).

---

## 9. User Roles and Responsibilities

| Role | Portal | Primary Responsibilities & Permissions |
|---|---|---|
| **ADMIN** | Hospital Portal (`/hospital/admin*`) | Full operational control: manage departments, doctors, staff accounts, doctor-staff linking, shifts, breaks, leaves, schedule-change approvals, delays, operational reports, and audit logs. |
| **RECEPTIONIST** | Hospital Portal (`/hospital/reception/desk`) | Patient lookup & duplicate check, walk-in patient registration, walk-in booking, appointment check-in, token generation, queue control (`CALL`, `SKIP`, `RECALL`, `NO_SHOW`), and doctor delay updates. Cannot access Admin-only setup pages. |
| **DOCTOR** | Hospital Portal (`/hospital/doctor/queue`) | Accesses strictly their own linked `doctor_id` queue (`WAITING → CALLED → IN_CONSULTATION → COMPLETED`, `SKIP`, `RECALL`, `NO_SHOW`) and own delay reporting. Cannot access other doctors' queues or Admin setup. |
| **PATIENT** | Patient Portal (`/patient/*`) | Self-registration, login, profile updates, department & doctor discovery, slot lookup, online booking, appointment cancellation, live token & waiting-time tracking, and own appointment history. Cannot access any hospital staff routes. |

---

## 10. Complete System Workflow

```mermaid
sequenceDiagram
    actor P as Patient
    participant PP as Patient Portal
    participant API as FastAPI REST API
    participant GS as Google Sheets
    participant SMTP as Gmail SMTP
    actor R as Receptionist
    actor D as Doctor

    P->>PP: Register / Sign In
    PP->>API: POST /api/v1/auth/patient/login
    API->>GS: Verify Patient & bcrypt hash
    API-->>PP: JWT Bearer Token

    P->>PP: Choose Department, Doctor & Date
    PP->>API: GET /api/v1/appointments/slots
    API->>GS: Read Shifts, Breaks, Leaves & Appointments
    API-->>PP: Available Time Slots

    P->>PP: Confirm Booking
    PP->>API: POST /api/v1/appointments
    API->>GS: Lock & Write Appointment + Token + AuditLog
    API->>SMTP: Send Booking Confirmation Email
    API->>GS: Log Notification (SENT / FAILED)
    API-->>PP: Appointment ID + Token Code

    R->>API: POST /api/v1/appointments/{id}/check-in
    API->>GS: Mark CHECKED_IN & Update Queue Token

    D->>API: POST /api/v1/queue/doctors/{doctor_id}/call-next
    D->>API: POST /api/v1/queue/tokens/{token_id}/start
    D->>API: POST /api/v1/queue/tokens/{token_id}/complete
    API->>GS: Update Token, Appointment & Recalculate Wait Times
    P->>API: GET /api/v1/queue/tokens/{token_id}/waiting-time
    API-->>P: Live Queue Position & Estimated Wait
```

---

## 11. Backend Development & REST API Specification

The backend is built with **Python** and **FastAPI** (`backend/app/main.py`) using a clean router → service → repository architecture. All domain endpoints are versioned under `/api/v1`, use JSON request/response bodies validated by Pydantic v2, and authenticate via `Authorization: Bearer <jwt_token>`.

### 11.1 Standard HTTP Status Codes

| Status Code | Meaning |
|---|---|
| `200 OK` | Request succeeded (read, update, state transition, login) |
| `201 Created` | Resource created (patient registration, booking, department, doctor, staff, shift, leave) |
| `400 Bad Request` | Invalid input, invalid state transition, or business rule violation |
| `401 Unauthorized` | Missing, invalid, or expired JWT Bearer token |
| `403 Forbidden` | Authenticated user's role lacks permission for the requested resource |
| `404 Not Found` | Referenced ID (`patient_id`, `doctor_id`, `appointment_id`, `token_id`, etc.) not found |
| `409 Conflict` | Duplicate email/record, overlapping active shift, or concurrent slot booking conflict |
| `422 Unprocessable Entity` | Pydantic schema or query-parameter format validation error |
| `429 Too Many Requests` | Google Sheets API read quota temporarily exceeded |
| `503 Service Unavailable` | Google Sheets storage temporarily unreachable |

### 11.2 Health & Discovery Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/` | Public | Service metadata, storage mode (`google_sheets`), and documentation links |
| `GET` | `/health` | Public | Health check returning `{"status": "ok", "service": "...", "storage": "google_sheets"}` |
| `GET` | `/docs` | Public | Interactive Swagger UI OpenAPI explorer |
| `GET` | `/redoc` | Public | ReDoc API reference |

### 11.3 Authentication REST API (`/api/v1/auth`)

| Method | Endpoint | Auth | Request / Response Summary |
|---|---|---|---|
| `POST` | `/api/v1/auth/patient/register` | Public | Registers a patient (`full_name`, `email`, `phone`, `date_of_birth`, `gender`, `address`, `password`) and returns `TokenAuthResponse` (`access_token`, `token_type`, `user`) |
| `POST` | `/api/v1/auth/patient/login` | Public | Authenticates patient (`email`, `password`) and returns `TokenAuthResponse` |
| `POST` | `/api/v1/auth/staff/login` | Public | Authenticates active `ADMIN`, `RECEPTIONIST`, or `DOCTOR` staff (`email`, `password`) and returns `TokenAuthResponse` |
| `GET` | `/api/v1/auth/me` | Bearer JWT | Returns current authenticated user profile (`UserMeResponse`: `user_id`, `role`, `full_name`, `email`, `patient_id` / `staff_id` / `doctor_id`) |

### 11.4 Administration REST API (`/api/v1/admin`)

| Method | Endpoint | Allowed Roles | Description |
|---|---|---|---|
| `GET` | `/api/v1/admin/departments` | Public (`active_only=true`) / Staff | Lists departments (`?active_only=true\|false`) |
| `POST` | `/api/v1/admin/departments` | `ADMIN` | Creates a new hospital department (`name`, `description`) |
| `PATCH` | `/api/v1/admin/departments/{department_id}` | `ADMIN` | Updates department details or `is_active` status |
| `GET` | `/api/v1/admin/doctors` | Public (`active_only=true`) / Staff | Lists doctors, optionally filtered by `?department_id=&active_only=` |
| `POST` | `/api/v1/admin/doctors` | `ADMIN` | Creates a doctor profile (`department_id`, `full_name`, `specialization`, `consultation_duration_min`) |
| `PATCH` | `/api/v1/admin/doctors/{doctor_id}` | `ADMIN` | Updates doctor profile details or `is_active` status |
| `GET` | `/api/v1/admin/staff` | `ADMIN` | Lists all hospital staff accounts (password hashes excluded) |
| `POST` | `/api/v1/admin/staff` | `ADMIN` | Creates a `RECEPTIONIST` or `DOCTOR` staff account (requires valid `doctor_id` for `DOCTOR` role) |
| `PATCH` | `/api/v1/admin/staff/{staff_id}` | `ADMIN` | Updates staff account name, role, or linked `doctor_id` |
| `PATCH` | `/api/v1/admin/staff/{staff_id}/status` | `ADMIN` | Activates or deactivates a staff account (blocks self-deactivation) |
| `GET` | `/api/v1/admin/audit-logs` | `ADMIN` | Retrieves recent `AuditLog` entries (`?limit=1..500`) |

### 11.5 Patients REST API (`/api/v1/patients`)

| Method | Endpoint | Allowed Roles | Description |
|---|---|---|---|
| `GET` | `/api/v1/patients` | `ADMIN`, `RECEPTIONIST` | Searches/lists registered patients |
| `POST` | `/api/v1/patients` | `ADMIN`, `RECEPTIONIST` | Registers a walk-in patient without creating staff credentials |
| `GET` | `/api/v1/patients/duplicates` | `ADMIN`, `RECEPTIONIST` | Checks potential duplicate patients by name, email, or phone |
| `GET` | `/api/v1/patients/{patient_id}` | `PATIENT` (self), `ADMIN`, `RECEPTIONIST` | Retrieves patient profile record |
| `PATCH` | `/api/v1/patients/{patient_id}` | `PATIENT` (self), `ADMIN`, `RECEPTIONIST` | Updates patient contact/profile details |
| `GET` | `/api/v1/patients/{patient_id}/appointments` | `PATIENT` (self), `ADMIN`, `RECEPTIONIST` | Lists full appointment history for the patient |

### 11.6 Appointments REST API (`/api/v1/appointments`)

| Method | Endpoint | Allowed Roles | Description |
|---|---|---|---|
| `GET` | `/api/v1/appointments/slots` | Authenticated (Patient / Staff) | Returns open/occupied slots for `?doctor_id=&appointment_date=YYYY-MM-DD` |
| `GET` | `/api/v1/appointments` | `ADMIN`, `RECEPTIONIST`, `DOCTOR` | Lists appointments (scoped appropriately by role/filters) |
| `POST` | `/api/v1/appointments` | `PATIENT`, `ADMIN`, `RECEPTIONIST` | Books an online appointment with concurrency protection and token creation |
| `POST` | `/api/v1/appointments/walk-in` | `ADMIN`, `RECEPTIONIST` | Books a walk-in appointment using full schedule & slot validation |
| `POST` | `/api/v1/appointments/{appointment_id}/cancel` | `PATIENT` (owner), `ADMIN`, `RECEPTIONIST` | Cancels an appointment and triggers email notification |
| `POST` | `/api/v1/appointments/{appointment_id}/reschedule` | `ADMIN`, `RECEPTIONIST` | Reschedules an appointment to a validated open slot |
| `POST` | `/api/v1/appointments/{appointment_id}/check-in` | `ADMIN`, `RECEPTIONIST` | Checks in a patient for today's appointment and activates queue token |

### 11.7 OPD Queue & Tokens REST API (`/api/v1/queue`)

| Method | Endpoint | Allowed Roles | Description |
|---|---|---|---|
| `GET` | `/api/v1/queue/desk` | `ADMIN`, `RECEPTIONIST` | Returns today's Receptionist Desk summary, appointments, and active queue |
| `GET` | `/api/v1/queue/doctors/{doctor_id}` | `ADMIN`, `DOCTOR` (own `doctor_id`), `RECEPTIONIST` | Returns doctor-specific queue ordered by token/position |
| `POST` | `/api/v1/queue/doctors/{doctor_id}/call-next` | `ADMIN`, `RECEPTIONIST`, `DOCTOR` (own) | Moves next `WAITING` token to `CALLED` |
| `GET` | `/api/v1/queue/tokens/{token_id}` | Authenticated (Owner / Staff) | Retrieves token details and live status |
| `GET` | `/api/v1/queue/tokens/{token_id}/waiting-time` | Authenticated (Owner / Staff) | Computes live waiting-time breakdown (`estimated_wait_minutes`, `queue_position`, `delay_minutes`) |
| `POST` | `/api/v1/queue/tokens/{token_id}/start` | `ADMIN`, `DOCTOR` (own) | Transitions `CALLED → IN_CONSULTATION` |
| `POST` | `/api/v1/queue/tokens/{token_id}/complete` | `ADMIN`, `DOCTOR` (own) | Transitions `IN_CONSULTATION → COMPLETED` and recalculates queue |
| `POST` | `/api/v1/queue/tokens/{token_id}/skip` | `ADMIN`, `RECEPTIONIST`, `DOCTOR` (own) | Marks waiting/called patient as `SKIPPED` |
| `POST` | `/api/v1/queue/tokens/{token_id}/recall` | `ADMIN`, `RECEPTIONIST`, `DOCTOR` (own) | Recalls a `SKIPPED` patient back into `CALLED` / active flow |
| `POST` | `/api/v1/queue/tokens/{token_id}/no-show` | `ADMIN`, `RECEPTIONIST`, `DOCTOR` (own) | Marks patient as `NO_SHOW` and updates appointment status |

### 11.8 Staffing, Shifts, Leaves & Delays REST API (`/api/v1/staffing` & `/api/v1/schedule-changes`)

| Method | Endpoint | Allowed Roles | Description |
|---|---|---|---|
| `GET` | `/api/v1/staffing/shifts` | Authenticated | Lists doctor shifts (`?doctor_id=`) |
| `POST` | `/api/v1/staffing/shifts` | `ADMIN` | Creates shift with break-bound and overlap validation |
| `PATCH` | `/api/v1/staffing/shifts/{shift_id}` | `ADMIN` | Edits shift hours, breaks, or active status |
| `POST` | `/api/v1/staffing/leaves` | `ADMIN` | Records single-day or multi-day leave and flags affected appointments in `ScheduleChanges` |
| `POST` | `/api/v1/staffing/leaves/{shift_id}/cancel` | `ADMIN` | Cancels a recorded leave entry |
| `PATCH` | `/api/v1/staffing/doctors/{doctor_id}/availability` | `ADMIN`, `DOCTOR` (own) | Updates doctor's live `availability_status` |
| `GET` | `/api/v1/staffing/delays` | `ADMIN`, `RECEPTIONIST`, `DOCTOR` | Lists delay history (`?doctor_id=&queue_date=YYYY-MM-DD`) |
| `POST` | `/api/v1/staffing/delays` | `ADMIN`, `RECEPTIONIST`, `DOCTOR` (own) | Reports or resolves consultation delay minutes |
| `GET` | `/api/v1/staffing/workload` | `ADMIN` | Computes doctor workload summary (`?target_date=YYYY-MM-DD`) |
| `GET` | `/api/v1/schedule-changes` | `ADMIN` | Lists schedule disruptions (`?status=`) |
| `POST` | `/api/v1/schedule-changes` | `ADMIN` | Creates a manual schedule disruption proposal |
| `POST` | `/api/v1/schedule-changes/{change_id}/review` | `ADMIN` | Approves/applies or rejects proposed reschedules and notifies affected patients |

### 11.9 Notifications & Reports REST API (`/api/v1/notifications` & `/api/v1/reports`)

| Method | Endpoint | Allowed Roles | Description |
|---|---|---|---|
| `GET` | `/api/v1/notifications` | Authenticated (Owner / Staff) | Lists notification delivery logs (`SENT` / `FAILED`) |
| `GET` | `/api/v1/reports/operational` | `ADMIN` | Returns operational OPD report (`?report_date=YYYY-MM-DD`) |
| `GET` | `/api/v1/reports/dashboard-overview` | `ADMIN`, `RECEPTIONIST`, `DOCTOR` | Returns role-scoped overview metrics (`?overview_date=YYYY-MM-DD`) |

---

## 12. Google Sheets Integration & Data Schema

Google Sheets serves as the **sole persistent database** for the entire platform, configured via `GOOGLE_SPREADSHEET_ID` and authenticated using a Google Cloud Service Account (`GOOGLE_SERVICE_ACCOUNT_FILE` or `GOOGLE_SERVICE_ACCOUNT_JSON`). On application startup (and via `backend/scripts/init_sheets.py`), the backend ensures all 10 worksheets exist with exact header alignment and backward-compatible column migration guards.

### Complete 10-Worksheet Schema (`backend/app/storage/sheets_schema.py`)

1. **`Patients`** (PK: `patient_id`):  
   `patient_id`, `full_name`, `email`, `phone`, `date_of_birth`, `gender`, `address`, `password_hash`, `is_active`, `created_at`, `updated_at`
2. **`Doctors`** (PK: `doctor_id`):  
   `doctor_id`, `staff_id`, `department_id`, `full_name`, `specialization`, `consultation_duration_min`, `availability_status`, `is_active`, `created_at`, `updated_at`
3. **`Departments`** (PK: `department_id`):  
   `department_id`, `name`, `description`, `is_active`, `created_at`, `updated_at`
4. **`Staff`** (PK: `staff_id`):  
   `staff_id`, `full_name`, `email`, `role`, `doctor_id`, `password_hash`, `is_active`, `created_at`, `updated_at`
5. **`Shifts`** (PK: `shift_id`):  
   `shift_id`, `doctor_id`, `day_of_week`, `start_time`, `end_time`, `effective_date`, `is_leave`, `leave_reason`, `delay_minutes`, `is_active`, `created_at`, `updated_at`, `break_start`, `break_end`
6. **`Appointments`** (PK: `appointment_id`):  
   `appointment_id`, `patient_id`, `doctor_id`, `department_id`, `appointment_date`, `slot_time`, `booking_type`, `status`, `reason`, `token_id`, `booked_by_role`, `booked_by_id`, `created_at`, `updated_at`
7. **`Tokens`** (PK: `token_id`):  
   `token_id`, `token_number`, `token_code`, `appointment_id`, `patient_id`, `doctor_id`, `queue_date`, `queue_position`, `status`, `called_at`, `consultation_started_at`, `consultation_ended_at`, `estimated_wait_minutes`, `created_at`, `updated_at`, `arrived_at`
8. **`ScheduleChanges`** (PK: `change_id`):  
   `change_id`, `doctor_id`, `change_date`, `start_time`, `end_time`, `reason`, `affected_appointment_ids`, `proposed_reschedules_json`, `status`, `requested_by_id`, `reviewed_by_id`, `review_notes`, `created_at`, `updated_at`
9. **`Notifications`** (PK: `notification_id`):  
   `notification_id`, `recipient_email`, `recipient_type`, `patient_id`, `appointment_id`, `event_type`, `subject`, `body_preview`, `status`, `error_message`, `sent_at`, `created_at`
10. **`AuditLog`** (PK: `audit_id`):  
    `audit_id`, `actor_id`, `actor_role`, `action`, `entity_type`, `entity_id`, `details_json`, `created_at`

### Quota & Concurrency Safeguards
- **4-Second Read Cache & Write Invalidation:** Frequently read worksheets are cached in memory for 4 seconds to avoid hitting Google Sheets per-minute read quotas during dashboard polling; any write/update operation immediately invalidates the affected sheet cache.
- **Startup Preload:** `preload_all_sheets()` warms the cache on FastAPI startup when Google credentials are present.
- **Thread-Safe Booking Locks:** Concurrent requests targeting the same doctor, date, and slot are serialized so only one booking succeeds while conflicting requests receive `409 Conflict`.

---

## 13. Authentication, Authorization, and Security

Security is enforced at both the API boundary and data-access layer:

- **JWT Authentication (`PyJWT`, `HS256`):** Tokens carry `sub` (user ID), `role`, and `exp` (`access_token_expire_minutes` defaults to `480` minutes), signed with `JWT_SECRET_KEY`.
- **Password Hashing (`bcrypt`):** All patient and staff passwords are salted and hashed using `bcrypt` prior to persistence; plaintext passwords are never stored, logged, or returned in any API schema.
- **Strict Role-Based Access Control (RBAC):** FastAPI route dependencies validate the caller's role (`ADMIN`, `RECEPTIONIST`, `DOCTOR`, `PATIENT`) before executing business logic. Patient and staff authentication flows and tokens are completely separated.
- **Resource-Level Isolation:**
  - Patients can only view/modify their own `patient_id` profile, appointments, and tokens.
  - Doctors can only inspect and advance tokens belonging to their linked `doctor_id`.
  - Admins cannot deactivate their own active account.
- **CORS & Environment Protection:** `CORS_ORIGINS` strictly controls allowed browser origins in production, while `.env`, `.dev.vars`, `service-account.json`, private keys, and local test notes (`Accounts`) are excluded in `.gitignore`.
- **Audit Logging:** Every administrative, booking, check-in, queue transition, and schedule-review action writes an immutable record to `AuditLog` with `actor_id`, `actor_role`, `action`, `entity_type`, `entity_id`, and timestamp.

---

## 14. Implementation Plan

The system was structured and delivered across five structured engineering phases:

1. **Phase 1 — Backend Foundation & Auth:** Set up Python FastAPI project structure, `Settings` (`pydantic-settings`), JWT + `bcrypt` authentication, RBAC dependencies, and error handlers.
2. **Phase 2 — Google Sheets & SMTP Integration:** Built `SheetsSchema` (10 tabs), `SheetsClient` with read caching and write invalidation, `init_sheets.py`, concurrency locks, and Gmail `STARTTLS` email service with honest `SENT`/`FAILED` logging.
3. **Phase 3 — Frontend Portals (`landing-app`, `patient-app`, `hospital-app`):** Implemented City Care Hospital's royal-blue (`#1b3687`) and mint-green (`#77e58c`) responsive UI, animated architectural sketch branding, patient registration/discovery/booking/token dashboard, and role-based Admin, Receptionist, and Doctor workspaces.
4. **Phase 4 — End-to-End Integration & Automated Testing:** Connected Axios API clients with timeout and 401/403 interceptors, verified Google Sheets read/write flows, and built an isolated `pytest` suite covering RBAC, scheduling validation, booking concurrency, queue state transitions, and notifications.
5. **Phase 5 — Production Deployment Setup:** Configured `backend/Dockerfile` for always-on container/cloud backend hosting and unified Cloudflare Workers Static Assets (`wrangler.jsonc`, `src/worker.js`, `scripts/build-cloudflare.mjs`) for global edge delivery of all three portals under `/`, `/patient/`, and `/hospital/`.

---

## 15. Challenges Faced During Development

1. **Google Sheets API Read Rate Limits (`429`):** Parallel dashboard requests initially triggered Google Sheets API quota errors. Solved by adding a 4-second read cache with immediate write invalidation, startup preloading, and graceful HTTP `429`/`503` responses.
2. **Schema Evolution Without Data Loss:** Extending `Shifts` (`break_start`, `break_end`) and `Tokens` (`arrived_at`) required backward-compatible header migration guards so existing live spreadsheet rows remained intact.
3. **Double-Booking & Concurrent Queue Updates:** Simultaneous booking requests for the same slot or concurrent `call-next` actions required thread-safe locking and strict state-machine validation.
4. **Multi-Portal Routing on Cloudflare Workers:** Serving three separate Vite SPAs (`/`, `/patient/`, `/hospital/`) via `_redirects` triggered Cloudflare Workers Static Assets loop detection (`code: 100324`). Solved cleanly by replacing `_redirects` with a lightweight edge router in `src/worker.js` using `env.ASSETS.fetch(...)`.
5. **Cross-Origin HTTPS & Localhost Loopback Restrictions:** Browser Private Network Access rules block an HTTPS Cloudflare site from calling `http://127.0.0.1:8000`, requiring an HTTPS backend endpoint (`VITE_API_BASE_URL`) paired with matching `CORS_ORIGINS`.

---

## 16. Error Handling and Troubleshooting

| Situation / Error | Root Cause | System Handling / Resolution |
|---|---|---|
| **Invalid login credentials** | Incorrect email/password or deactivated account | Returns `401 Unauthorized` with clear user-facing message |
| **Expired or invalid JWT** | Token tampered or past `access_token_expire_minutes` | Returns `401`; Axios interceptor clears local token and redirects to login |
| **Unauthorized role access** | e.g., Receptionist calling Admin endpoint or Patient calling Staff endpoint | Backend returns `403 Forbidden`; frontend shows Unauthorized state |
| **Slot unavailable / conflict** | Slot booked concurrently, outside shift, inside break, or on leave date | Backend returns `409 Conflict` / `400 Bad Request`; UI prompts user to refresh slots |
| **Google Sheets `429` quota exceeded** | Excessive burst reads to Google Sheets API | Backend returns `429` with retry guidance; 4s cache minimizes occurrences |
| **Gmail SMTP failure** | Invalid App Password, blocked port `587`, or invalid recipient | Booking still succeeds; `Notifications` logs `FAILED` with exact `error_message` |
| **Cloudflare `loopback` / CORS error** | `VITE_API_BASE_URL` missing at build time or Cloudflare origin missing in `CORS_ORIGINS` | Set HTTPS backend URL in Cloudflare Build Variables, add Cloudflare origin to `CORS_ORIGINS`, and redeploy |
| **Browser cannot open `http://0.0.0.0:8000`** | `0.0.0.0` is only the Uvicorn bind interface on Windows | Open `http://127.0.0.1:8000/health` or `http://127.0.0.1:8000/docs` instead |

---

## 17. Testing Strategy & Verification

The project uses multi-layered testing without polluting production Google Sheets data:

1. **Isolated Backend Automated Tests (`pytest`):**  
   Uses an in-memory repository (`conftest.py`) across 9 test modules:
   - `test_auth_and_rbac.py` — Patient/staff registration, login, JWT validation, role boundaries
   - `test_departments_rbac.py` — Department CRUD and Admin-only RBAC
   - `test_doctors_rbac.py` — Doctor profile CRUD and active filtering
   - `test_staff_management_rbac.py` — Staff provisioning, bcrypt hashing, 1-to-1 doctor linking, self-deactivation guard
   - `test_scheduling_shifts_breaks_leaves_delays.py` — Shift overlap, break bounds, multi-day leaves, delay reporting/resolution
   - `test_appointments_concurrency_and_queue.py` — Slot filtering, double-booking concurrency protection, queue ordering
   - `test_receptionist_desk_and_queue.py` — Patient search, duplicate detection, walk-ins, check-in, state transitions (`SKIP`, `RECALL`, `NO_SHOW`, `COMPLETE`)
   - `test_schedule_changes_email_and_reports.py` — Schedule change review, email status tracking, operational reports
   - `test_storage_and_email_adapter.py` — Schema/storage & SMTP adapter behavior
2. **API Contract Testing:** Verified interactively using FastAPI Swagger UI (`/docs`) and HTTP checks (`/health`).
3. **Frontend Production Builds:** Verified across all three portals via `npm run build` and unified `npm run build:cloudflare` (`dist/`, `dist/patient/`, `dist/hospital/`).

---

## 18. Expected Outcomes

- **Centralized Digital OPD Operations:** Unifies online appointments, walk-in check-ins, doctor queues, and staff scheduling on one REST API platform.
- **Reduced Waiting Lobby Congestion:** Patients check live queue position and estimated wait times before arriving.
- **Conflict-Free Scheduling:** Automated validation against shifts, breaks, leaves, and existing bookings eliminates double-booked slots.
- **Clear Role Accountability:** Admins, Receptionists, Doctors, and Patients operate within enforced RBAC permissions with full `AuditLog` traceability.
- **Low-Infrastructure Cost:** Google Sheets + Gmail SMTP + Cloudflare Workers Static Assets eliminate complex database administration for a single-hospital deployment.

---

## 19. Future Enhancements

The following capabilities represent potential future extensions (not part of the current implemented release):

- Multi-branch / multi-hospital tenant support
- Historical OPD wait-time analytics and peak-hour forecasting dashboards
- Automated SMS / WhatsApp queue-turn alerts alongside email notifications
- Native Android / iOS patient companion applications
- Integration with Electronic Medical Records (EMR), laboratory, and pharmacy billing modules
- Automated AI-assisted schedule optimization based on historical consultation durations

---

## 20. Conclusion

**Hospital OPD Intelligence** successfully demonstrates how a modern, decoupled web architecture—combining **React.js (Vite + Tailwind CSS)**, **Python FastAPI REST APIs**, **Google Sheets API**, **JWT + bcrypt security**, and **Gmail SMTP**—can digitize and streamline outpatient hospital workflows.

By connecting patients, receptionists, doctors, and hospital administrators through role-specific portals backed by a single validated REST API and real-time queue/waiting-time logic, the system reduces manual coordination errors, improves transparency for waiting patients, and establishes a reliable foundation for modern hospital OPD operations.
