import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Mail,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react';
import { CityCareBrandMark } from './components/CityCareBrandMark';
import { HospitalSketchIllustration } from './components/HospitalSketchIllustration';
import {
  API_BASE_URL,
  buildPortalUrl,
  getHospitalPortalBaseUrl,
  getPatientPortalBaseUrl,
} from './utils/portalUrls';

const DIGITAL_JOURNEY = [
  {
    step: '01',
    title: 'Online Booking',
    description:
      'Patients browse active departments, select a specialist, and book shift-aware outpatient slots.',
    icon: CalendarCheck,
  },
  {
    step: '02',
    title: 'OPD Token',
    description:
      'Automatic token assignment upon booking or reception arrival check-in with duplicate prevention.',
    icon: ShieldCheck,
  },
  {
    step: '03',
    title: 'Live Wait Tracking',
    description:
      'Real-time queue position and waiting-time estimation synced to doctor consultation pace and delays.',
    icon: Clock,
  },
  {
    step: '04',
    title: 'Email Updates',
    description:
      'Verified confirmation, rescheduling, and delay intimations sent directly via Gmail SMTP.',
    icon: Mail,
  },
];

export default function App() {
  const [apiStatus, setApiStatus] = useState('checking');

  const patientBaseUrl = getPatientPortalBaseUrl();
  const hospitalBaseUrl = getHospitalPortalBaseUrl();

  const patientHomeUrl = buildPortalUrl(patientBaseUrl, '/');
  const patientLoginUrl = buildPortalUrl(patientBaseUrl, '/login');
  const patientRegisterUrl = buildPortalUrl(patientBaseUrl, '/register');

  const hospitalHomeUrl = buildPortalUrl(hospitalBaseUrl, '/');
  const hospitalLoginUrl = buildPortalUrl(hospitalBaseUrl, '/login');

  useEffect(() => {
    let active = true;

    async function checkBackend() {
      try {
        const res = await fetch(`${API_BASE_URL}/health`, { method: 'GET' });
        if (!active) return;
        setApiStatus(res.ok ? 'online' : 'standby');
      } catch {
        if (!active) return;
        setApiStatus('standby');
      }
    }

    checkBackend();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div
      data-api-status={apiStatus}
      className="relative min-h-screen w-full overflow-x-clip flex flex-col bg-[#f5f8fc] text-slate-900"
    >
      {/* Top Clinical Utility Strip */}
      <div className="hidden border-b border-white/10 bg-[#09254a] text-slate-200 sm:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-1.5 text-[11px] font-medium sm:px-6">
          <div className="flex items-center gap-2 text-cyan-100/90">
            <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
            <span>
              City Care Hospital • Outpatient Care, Live Queue &amp; Dynamic Scheduling Platform
            </span>
          </div>
          <div className="flex items-center gap-4 text-cyan-100">
            <a href={patientHomeUrl} className="transition-colors hover:text-white">
              Patient Portal
            </a>
            <span className="text-white/25">|</span>
            <a href={hospitalHomeUrl} className="transition-colors hover:text-white">
              Staff &amp; Doctor Portal
            </a>
          </div>
        </div>
      </div>

      {/* Sticky White Clinical Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 shadow-2xs backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0a2a54] via-[#1b3687] to-[#1a5aa3] text-white shadow-md shadow-[#1b3687]/20 ring-1 ring-white/20">
              <Activity className="h-5 w-5 text-cyan-200" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-[#1b3687]">
                City Care Hospital
              </p>
              <p className="truncate text-[11px] font-semibold tracking-wide text-teal-700">
                Unified OPD Access Gateway
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href={patientHomeUrl}
              className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#1b3687] transition-colors hover:border-[#77e58c] hover:bg-[#eaf8ee] sm:inline-flex"
            >
              Patient Portal
            </a>
            <a
              href={hospitalHomeUrl}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1b3687] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#142a6b]"
            >
              Doctor &amp; Staff
              <ArrowRight className="h-3.5 w-3.5 text-[#77e58c]" />
            </a>
          </div>
        </div>
      </header>

      {/* Architectural Sketch Hero Showcase */}
      <section className="border-b border-slate-200/70 bg-gradient-to-b from-white via-[#f7fafe] to-[#eef4fc]">
        <div className="mx-auto max-w-6xl px-4 pb-12 pt-5 sm:px-6 sm:pb-16 sm:pt-7">
          <div className="flex items-center justify-between gap-3 pb-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1b3687]/20 bg-white px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#1b3687] shadow-2xs">
              <ShieldCheck className="h-3.5 w-3.5 text-[#1b3687]" />
              Out Patient Centre
            </span>
            <a
              href={patientHomeUrl}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#1b3687]/20 bg-[#e8eef8] px-4 py-1.5 text-xs font-bold text-[#1b3687] transition-colors hover:bg-[#dce6f7]"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Book Appointment
            </a>
          </div>

          <HospitalSketchIllustration className="mx-auto w-full max-w-2xl" />
        </div>
      </section>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-12 sm:px-6 sm:pb-16">
        {/* Overlapping White City Care Brand Card + Portal Dock */}
        <section className="relative z-10 -mt-10 rounded-[28px] border border-slate-200/90 bg-white p-5 shadow-[0_16px_44px_-12px_rgba(27,54,135,0.18)] sm:-mt-12 sm:p-8">
          <CityCareBrandMark subtitle="We care. Smarter OPD. Better experience." />

          <p className="mx-auto mt-3 max-w-2xl text-center text-xs leading-relaxed text-slate-600 sm:text-sm">
            Select your City Care Hospital portal below to book outpatient appointments and track live
            queue tokens, or sign in as hospital staff to coordinate OPD operations.
          </p>

          <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2 lg:gap-6">
            {/* Patient Portal Card */}
            <div className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-slate-200/90 bg-[#fbfdff] p-5 transition-colors hover:border-[#77e58c] sm:p-6">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687]">
                    <Users className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-[#eaf8ee] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#1b3687]">
                    For Patients
                  </span>
                </div>

                <h2 className="mt-4 text-xl font-extrabold tracking-tight text-[#1b3687]">
                  Patient Care Portal
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  Discover active City Care departments and doctors, book outpatient consultation slots,
                  and view your live queue token and waiting estimate.
                </p>

                <ul className="mt-4 space-y-2 text-xs text-slate-600 sm:text-sm">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Browse active specialists &amp; consultation timings</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Instant OPD token &amp; live waiting-time tracking</span>
                  </li>
                </ul>
              </div>

              <div className="mt-6 flex flex-col gap-2.5 border-t border-slate-100 pt-5 sm:flex-row">
                <a
                  href={patientHomeUrl}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#77e58c] px-5 py-3 text-xs font-bold text-[#0b2347] shadow-sm transition-colors hover:bg-[#5fd877] sm:text-sm"
                >
                  Open Patient Portal
                  <ArrowRight className="h-4 w-4" />
                </a>
                <div className="flex gap-2">
                  <a
                    href={patientLoginUrl}
                    className="inline-flex flex-1 items-center justify-center rounded-full border-2 border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#1b3687] transition-colors hover:border-[#1b3687]"
                  >
                    Sign In
                  </a>
                  <a
                    href={patientRegisterUrl}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Register
                  </a>
                </div>
              </div>
            </div>

            {/* Hospital Management Portal Card */}
            <div className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-slate-200/90 bg-[#fbfdff] p-5 transition-colors hover:border-[#1b3687]/40 sm:p-6">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1b3687]">
                    <Building2 className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#1b3687]">
                    For Doctors &amp; Staff
                  </span>
                </div>

                <h2 className="mt-4 text-xl font-extrabold tracking-tight text-[#1b3687]">
                  Hospital Management Portal
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  Role-based clinical workspace for Doctors, Receptionists, and Hospital Admins to
                  coordinate live OPD queues, check-ins, shifts, and schedule approvals.
                </p>

                <ul className="mt-4 space-y-2 text-xs text-slate-600 sm:text-sm">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1b3687]" />
                    <span>Doctor Queue &amp; Reception Check-In / Walk-In Desk</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1b3687]" />
                    <span>Admin departments, staff accounts, shifts &amp; reports</span>
                  </li>
                </ul>
              </div>

              <div className="mt-6 flex flex-col gap-2.5 border-t border-slate-100 pt-5 sm:flex-row">
                <a
                  href={hospitalHomeUrl}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#1b3687] px-5 py-3 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#142a6b] sm:text-sm"
                >
                  Open Staff Portal
                  <ArrowRight className="h-4 w-4 text-[#77e58c]" />
                </a>
                <a
                  href={hospitalLoginUrl}
                  className="inline-flex items-center justify-center rounded-full border-2 border-slate-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#1b3687] transition-colors hover:border-[#1b3687]"
                >
                  Staff Sign In
                </a>
              </div>
            </div>
          </div>

          {/* 3-Item Quick Bottom Utility Bar */}
          <div className="mt-7 grid grid-cols-3 gap-2 border-t border-slate-100 pt-5 text-center sm:mx-auto sm:max-w-lg">
            <a href={patientHomeUrl} className="group flex flex-col items-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687] transition-colors group-hover:bg-[#d5f3de]">
                <CalendarPlus className="h-4 w-4" />
              </span>
              <span className="mt-1.5 text-[11px] font-semibold text-slate-800">
                Book OPD
              </span>
            </a>

            <a href={patientLoginUrl} className="group flex flex-col items-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687] transition-colors group-hover:bg-[#d5f3de]">
                <Users className="h-4 w-4" />
              </span>
              <span className="mt-1.5 text-[11px] font-semibold text-slate-800">
                Patient Sign In
              </span>
            </a>

            <a href={hospitalLoginUrl} className="group flex flex-col items-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687] transition-colors group-hover:bg-[#d5f3de]">
                <Stethoscope className="h-4 w-4" />
              </span>
              <span className="mt-1.5 text-[11px] font-semibold text-slate-800">
                Doctor &amp; Staff
              </span>
            </a>
          </div>
        </section>

        {/* 4-Step Digital OPD Journey */}
        <section className="mt-12 space-y-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#1b3687]">
                Easy OPD Guide
              </p>
              <h2 className="text-xl font-extrabold tracking-tight text-[#1b3687] sm:text-2xl">
                How Your Visit Works in 4 Simple Steps
              </h2>
            </div>
            <p className="text-sm text-slate-600">
              Clear, step-by-step care at City Care Hospital.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {DIGITAL_JOURNEY.map(({ step, title, description, icon: Icon }) => (
              <div
                key={step}
                className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs transition hover:border-[#77e58c]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-extrabold tracking-widest text-[#1b3687]">
                      STEP {step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-bold text-[#1b3687]">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Deep Clinical Footer */}
      <footer className="border-t border-slate-800 bg-[#071a33] text-slate-300">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Stethoscope className="h-4 w-4 text-[#77e58c]" />
              <span>City Care Hospital</span>
            </div>
            <p className="text-xs text-slate-400">
              Hospital OPD Intelligence — Intelligent Waiting Time, Staffing &amp; Schedule
              Management
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            <a href={patientHomeUrl} className="text-cyan-200 transition-colors hover:text-white">
              Patient Portal
            </a>
            <span className="text-slate-600">•</span>
            <a href={hospitalHomeUrl} className="text-cyan-200 transition-colors hover:text-white">
              Hospital Management Portal
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
