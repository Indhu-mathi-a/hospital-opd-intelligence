import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Mail,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react';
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
              Unified Outpatient Care Gateway • Intelligent Waiting Time &amp; Clinical Staffing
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
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0a2a54] via-[#0f3f7a] to-[#1a5aa3] text-white shadow-md shadow-[#0a2a54]/20 ring-1 ring-white/20">
              <Activity className="h-5 w-5 text-cyan-200" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-[#0a2a54]">
                Hospital OPD Intelligence
              </p>
              <p className="truncate text-[11px] font-semibold tracking-wide text-teal-700">
                Unified OPD Access Gateway
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href={patientHomeUrl}
              className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0a2a54] transition-colors hover:border-teal-400 hover:bg-teal-50/40 sm:inline-flex"
            >
              Patient Portal
            </a>
            <a
              href={hospitalHomeUrl}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#0f3f7a] to-[#0a2a54] px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#0a2a54]/20 transition-all hover:from-[#16529c] hover:to-[#0d3569]"
            >
              Doctor &amp; Staff
              <ArrowRight className="h-3.5 w-3.5 text-cyan-300" />
            </a>
          </div>
        </div>
      </header>

      {/* Deep Medical Blue Clinical Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#08244a] via-[#0f3f7a] to-[#1a5aa3] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-teal-400/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-cyan-300/10 blur-3xl"
        />

        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 sm:pb-20 sm:pt-14">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-white/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-cyan-200 backdrop-blur-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-300" />
              Outpatient Care &amp; Dynamic Queue Platform
            </span>

            <h1 className="mt-5 text-3xl font-extrabold tracking-[-0.02em] text-white sm:text-5xl sm:leading-[1.12]">
              Smarter Outpatient Care.
              <span className="block text-cyan-200">Coordinated Every Step.</span>
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">
              Connecting patient appointment booking and real-time waiting estimates with doctor
              consultation queues, reception check-ins, and dynamic staffing schedules.
            </p>

            <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
              <a
                href={patientHomeUrl}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-500 px-6 py-3 text-sm font-bold text-[#06203e] shadow-lg shadow-black/15 transition-all hover:bg-teal-400"
              >
                <Users className="h-4 w-4" />
                Enter Patient Portal
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href={hospitalHomeUrl}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur-xs transition-all hover:bg-white/20"
              >
                <Stethoscope className="h-4 w-4 text-cyan-200" />
                Enter Doctor / Staff Portal
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-cyan-100/90">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-300" />
                Real-Time OPD Queues
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-300" />
                Live Wait Estimates
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-300" />
                Email Intimations
              </span>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-12 sm:px-6 sm:pb-16">
        {/* Overlapping 2-Card Portal Selection Dock */}
        <section className="relative z-10 -mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:gap-6">
          {/* Patient Portal Card */}
          <div className="flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_14px_34px_-12px_rgba(10,42,84,0.18)]">
            <div className="h-1.5 w-full bg-gradient-to-r from-teal-500 to-cyan-500" />
            <div className="flex flex-1 flex-col justify-between p-5 sm:p-7">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-200/70">
                    <Users className="h-5 w-5" />
                  </span>
                  <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-teal-800">
                    For Patients
                  </span>
                </div>

                <h2 className="mt-4 text-xl font-extrabold tracking-tight text-[#0a2a54] sm:text-2xl">
                  Patient Care Portal
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Discover active departments and specialists, book confirmed OPD slots, monitor live
                  queue tokens, and view estimated consultation wait times.
                </p>

                <ul className="mt-4 space-y-2 text-xs text-slate-600 sm:text-sm">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" />
                    <span>Search departments, specialists &amp; active OPD shifts</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" />
                    <span>Instant OPD token &amp; real-time waiting estimation</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" />
                    <span>Appointment confirmations &amp; schedule change alerts</span>
                  </li>
                </ul>
              </div>

              <div className="mt-6 flex flex-col gap-2.5 border-t border-slate-100 pt-5 sm:flex-row">
                <a
                  href={patientHomeUrl}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-teal-600 to-teal-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-teal-700/20 transition-all hover:from-teal-500 hover:to-teal-700 sm:text-sm"
                >
                  Open Patient Portal
                  <ArrowRight className="h-4 w-4" />
                </a>
                <div className="flex gap-2">
                  <a
                    href={patientLoginUrl}
                    className="inline-flex flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    Sign In
                  </a>
                  <a
                    href={patientRegisterUrl}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Register
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Hospital Management Portal Card */}
          <div className="flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_14px_34px_-12px_rgba(10,42,84,0.18)]">
            <div className="h-1.5 w-full bg-gradient-to-r from-[#0a2a54] to-[#1a5aa3]" />
            <div className="flex flex-1 flex-col justify-between p-5 sm:p-7">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#0f3f7a] ring-1 ring-blue-200/70">
                    <Building2 className="h-5 w-5" />
                  </span>
                  <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0f3f7a]">
                    For Doctors &amp; Staff
                  </span>
                </div>

                <h2 className="mt-4 text-xl font-extrabold tracking-tight text-[#0a2a54] sm:text-2xl">
                  Hospital Management Portal
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Role-based clinical workspace for Doctors, Receptionists, and Hospital Admins to
                  coordinate live queues, patient check-ins, staffing shifts, and schedule approvals.
                </p>

                <ul className="mt-4 space-y-2 text-xs text-slate-600 sm:text-sm">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0f3f7a]" />
                    <span>Doctor Queue: call next, start &amp; complete consultations</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0f3f7a]" />
                    <span>Reception Desk: walk-in registration &amp; appointment check-in</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0f3f7a]" />
                    <span>Admin Suite: departments, staff, shifts, leaves &amp; analytics</span>
                  </li>
                </ul>
              </div>

              <div className="mt-6 flex flex-col gap-2.5 border-t border-slate-100 pt-5 sm:flex-row">
                <a
                  href={hospitalHomeUrl}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#0f3f7a] to-[#0a2a54] px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-[#0a2a54]/20 transition-all hover:from-[#16529c] hover:to-[#0d3569] sm:text-sm"
                >
                  Open Staff Portal
                  <ArrowRight className="h-4 w-4 text-cyan-300" />
                </a>
                <a
                  href={hospitalLoginUrl}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Staff Sign In
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Step Digital OPD Journey */}
        <section className="mt-12 space-y-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                Clinical Workflow
              </p>
              <h2 className="text-xl font-extrabold tracking-tight text-[#0a2a54] sm:text-2xl">
                End-to-End Outpatient Experience
              </h2>
            </div>
            <p className="text-xs text-slate-500 sm:text-sm">
              Shared backend reliability powered by FastAPI and Google Sheets.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {DIGITAL_JOURNEY.map(({ step, title, description, icon: Icon }) => (
              <div
                key={step}
                className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs transition hover:border-teal-300"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#0f3f7a] ring-1 ring-blue-100">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-extrabold tracking-widest text-teal-700">
                      STEP {step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-sm font-bold text-[#0a2a54]">{title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{description}</p>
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
              <Stethoscope className="h-4 w-4 text-teal-400" />
              <span>Hospital OPD Intelligence</span>
            </div>
            <p className="text-xs text-slate-400">
              Intelligent Waiting Time, Staffing &amp; Dynamic Schedule Management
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
