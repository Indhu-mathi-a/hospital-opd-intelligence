# Netlify Deployment Guide — Hospital OPD Intelligence

This workspace supports **two Netlify deployment modes**:

1. **Unified Single Netlify Site (Recommended)** — Hosts the Landing Gateway at `/`, Patient Portal at `/patient/`, and Doctor & Hospital Portal at `/hospital/` on **one Netlify domain** (`https://your-site.netlify.app`).
2. **Separate Netlify Sites** — Hosts `landing-app/`, `patient-app/`, and `hospital-app/` as three independent Netlify sites if you prefer custom domains for each.

> **Backend Hosting Note:** Netlify serves static frontend bundles. Host the Python **FastAPI backend** (`backend/`) on a Python/Docker platform such as **Render**, **Railway**, **Fly.io**, or **AWS EC2** using `backend/Dockerfile`, then connect it via `VITE_API_BASE_URL` and `CORS_ORIGINS`.

---

## Option 1: Unified Single Netlify Site (Recommended)

Root configuration files are already set up:
- [netlify.toml](netlify.toml) (`publish = "dist"`, `command = "npm run build:netlify"`)
- [scripts/build-netlify.mjs](scripts/build-netlify.mjs) (builds `landing-app` → `/`, `patient-app` → `/patient/`, `hospital-app` → `/hospital/`)

### Steps in Netlify Dashboard
1. Push this repository to GitHub.
2. In **Netlify**, click **Add new site → Import an existing project** and select your repository.
3. Keep the root directory empty (default) so Netlify reads `netlify.toml`:
   - **Build command:** `npm run build:netlify`
   - **Publish directory:** `dist`
4. Add **Environment variables** in Netlify (**Site configuration → Environment variables**):
   - `VITE_API_BASE_URL` = `https://<your-deployed-fastapi-backend-url>` (no trailing slash)
5. Deploy the site and copy your Netlify URL (e.g., `https://hospital-opd-demo.netlify.app`).
6. On your **FastAPI backend** environment variables, add your Netlify URL to `CORS_ORIGINS`:
   ```env
   APP_ENV=production
   CORS_ORIGINS=https://hospital-opd-demo.netlify.app
   ```
7. Redeploy/restart the backend so CORS takes effect.

### Resulting Routes on One Netlify Domain
- `/` — Landing Portal (select **Enter as Patient** or **Enter as Doctor / Staff**)
- `/patient/` — Patient Care Portal (deep links like `/patient/login`, `/patient/book` work automatically)
- `/hospital/` — Doctor, Reception & Admin Portal (deep links like `/hospital/login`, `/hospital/doctor/queue` work automatically)

---

## Option 2: Three Separate Netlify Sites (Optional)

If you want separate subdomains (`patient.example.com`, `doctor.example.com`, `example.com`):

1. **Patient Site:** Base directory `patient-app`, Build command `npm run build`, Publish directory `patient-app/dist`, Env: `VITE_API_BASE_URL`, `VITE_LANDING_URL`.
2. **Hospital/Doctor Site:** Base directory `hospital-app`, Build command `npm run build`, Publish directory `hospital-app/dist`, Env: `VITE_API_BASE_URL`, `VITE_LANDING_URL`.
3. **Landing Site:** Base directory `landing-app`, Build command `npm run build`, Publish directory `landing-app/dist`, Env: `VITE_API_BASE_URL`, `VITE_PATIENT_PORTAL_URL`, `VITE_HOSPITAL_PORTAL_URL`.
4. Add all three site origins (comma-separated) to `CORS_ORIGINS` on the backend.

---

## Local Multi-App Development Ports

- **Landing Gateway:** `cd landing-app && npm run dev` → `http://localhost:5175`
- **Patient Portal:** `cd patient-app && npm run dev` → `http://localhost:5173`
- **Doctor / Hospital Portal:** `cd hospital-app && npm run dev` → `http://localhost:5174`
- **FastAPI Backend:** `uvicorn app.main:app --host 127.0.0.1 --port 8000`
