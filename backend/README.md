# Hospital OPD Intelligence — Shared Backend

FastAPI backend powering both the **Patient Application** and **Hospital Management Application**, backed by **Google Sheets API v4** (multi-tab spreadsheet) and **Resend HTTPS Email API** (with **Gmail SMTP** fallback for local development).

## Approved Google Sheets Schema (10 Worksheets)
1. `Patients`
2. `Doctors`
3. `Departments`
4. `Staff`
5. `Shifts`
6. `Appointments`
7. `Tokens`
8. `ScheduleChanges`
9. `Notifications`
10. `AuditLog`

## Quick Start

1. Copy `.env.example` to `.env` and fill in:
   - `JWT_SECRET_KEY`
   - `GOOGLE_SPREADSHEET_ID` and `GOOGLE_SERVICE_ACCOUNT_FILE` (or `GOOGLE_SERVICE_ACCOUNT_JSON`)
   - `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (recommended for Render / cloud hosting), or `SMTP_USER` and `SMTP_PASSWORD` for local Gmail SMTP
   - `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`
2. Install dependencies & initialize worksheets:
   ```powershell
   .\.venv\Scripts\python.exe scripts\init_sheets.py
   ```
3. Run the API server (single worker to preserve in-process Sheets synchronization and bounded cache):
   ```powershell
   .\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000 --workers 1
   ```
4. Open Swagger docs at `http://localhost:8000/docs`.

## Running Tests
```powershell
.\.venv\Scripts\pytest.exe -v
```
