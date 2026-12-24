import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  MailCheck,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  API_BASE_URL,
  buildPortalUrl,
  getHospitalPortalBaseUrl,
  getPatientPortalBaseUrl,
} from './utils/portalUrls';

const CORE_PILLARS = [
  {
    title: 'Real-Time OPD Visibility',
    description: 'Doctor-wise queues, active shifts, and live consultation status updates.',
    icon: Activity,
  },
  {
    title: 'Intelligent Wait Estimation',
    description: 'Dynamic waiting-time estimates from queue position, breaks, and delays.',
    icon: Clock,
  },
  {
    title: 'Coordinated Staffing',
    description: 'Department schedules, leave conflict detection, and admin-approved changes.',
    icon: ShieldCheck,
  },
  {
    title: 'Timely Email Intimation',
    description: 'Automated appointment and schedule-change notifications via Gmail SMTP.',
    icon: MailCheck,
  },
];

export default function App() {
  const [apiStatus, setApiStatus] = useState('checking');

  const patientBase = getPatientPortalBaseUrl();
  const hospitalBase = getHospitalPortalBaseUrl();

  const patientHomeUrl = buildPortalUrl(patientBase, '/');
  const patientLoginUrl = buildPortalUrl(patientBase, '/login');
  const patientRegisterUrl = buildPortalUrl(patientBase, '/register');

  const hospitalHomeUrl = buildPortalUrl(hospitalBase, '/');
  const hospitalLoginUrl = buildPortalUrl(hospitalBase, '/login');

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE_URL}/health`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('unhealthy');
        setApiStatus('online');
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setApiStatus('offline');
        }
      });
    return () => controller.abort();
  }, []);

  return (
    <div
      className="relative min-h-screen w-full overflow-x-clip flex flex-col bg-[#f6f9fc] text-slate-900"
      data-api-status={apiStatus}
    >
      {/* Subtle ambient top radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[440px] bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(37,99,235,0.12),transparent)]"
      />

      <header className="sticky top-0 z-30 border-b border-slate-200/75 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/20">
              <Activity className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-slate-900">
                Hospital OPD Intelligence
              </p>
              <p className="truncate text-[11px] font-semibold tracking-wide text-blue-700">
                Unified OPD Access Gateway
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <a
              href={patientHomeUrl}
              className="hidden items-center gap-1.5 rounded-xl border border-blue-200/90 bg-blue-50/80 px-3.5 py-2 text-xs font-semibold text-blue-700 transition-all hover:border-blue-300 hover:bg-blue-100/80 sm:inline-flex"
            >
              Patient Portal
            </a>
            <a
              href={hospitalHomeUrl}
              className="hidden items-center gap-1.5 rounded-xl bg-gradient-to-b from-blue-600 to-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 transition-all hover:from-blue-500 hover:to-blue-700 sm:inline-flex"
            >
              Doctor &amp; Staff
            </a>
          </div>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-14">
        <section className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-white/90 px-4 py-1.5 text-xs font-semibold text-blue-700 shadow-xs">
            <Sparkles className="h-3.5 w-3.5 text-blue-600" />
            Intelligent Waiting Time, Staffing &amp; Dynamic Schedule Management
          </div>
          <h1 className="mt-5 text-3xl font-extrabold tracking-[-0.025em] text-slate-900 sm:text-5xl sm:leading-[1.1]">
            Choose Your OPD Portal
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            One integrated outpatient ecosystem connecting patient appointment booking and live
            queue visibility with doctor consultation workflows, reception check-in, and schedule
            coordination.
          </p>
        </section>

        <section className="mt-9 grid grid-cols-1 gap-6 md:grid-cols-2 lg:mt-12 lg:gap-7">
          {/* Patient Portal Card */}
          <div className="group relative flex min-w-0 flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_12px_30px_-10px_rgba(37,99,235,0.09)] transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300/90 hover:shadow-[0_20px_40px_-15px_rgba(37,99,235,0.16)] sm:p-8">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-sky-400 via-blue-600 to-indigo-500 opacity-85" />
            <div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 text-blue-600 shadow-xs">
                  <CalendarCheck className="h-6 w-6" />
                </div>
                <span className="rounded-full border border-blue-200/80 bg-blue-50/80 px-3 py-1 text-xs font-semibold text-blue-700">
                  For Patients
                </span>
              </div>

              <h2 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
                Patient Care Portal
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Browse active departments and doctors, book available OPD slots, view your token
                number, and monitor live estimated waiting times.
              </p>

              <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
                  Self-registration &amp; secure appointment history
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
                  Doctor-wise real-time availability &amp; token tracking
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
                  Automated booking &amp; schedule-change email alerts
                </li>
              </ul>
            </div>

            <div className="mt-7 space-y-3 border-t border-slate-100 pt-5">
              <a
                href={patientHomeUrl}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-blue-600 to-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-all hover:from-blue-500 hover:to-blue-700 active:scale-[0.99]"
              >
                Enter as Patient
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </a>
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={patientLoginUrl}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700"
                >
                  <UserCheck className="h-3.5 w-3.5 text-blue-600" />
                  Patient Sign In
                </a>
                <a
                  href={patientRegisterUrl}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700"
                >
                  <UserPlus className="h-3.5 w-3.5 text-blue-600" />
                  New Patient
                </a>
              </div>
            </div>
          </div>

          {/* Doctor & Hospital Portal Card */}
          <div className="group relative flex min-w-0 flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_12px_30px_-10px_rgba(37,99,235,0.09)] transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300/90 hover:shadow-[0_20px_40px_-15px_rgba(37,99,235,0.16)] sm:p-8">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-800 opacity-90" />
            <div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/20">
                  <Stethoscope className="h-6 w-6" />
                </div>
                <span className="rounded-full border border-slate-200/90 bg-slate-100/80 px-3 py-1 text-xs font-semibold text-slate-700">
                  For Doctors &amp; Hospital Staff
                </span>
              </div>

              <h2 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
                Doctor &amp; Hospital Portal
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Role-protected clinical workspace for Doctors, Receptionists, and Hospital
                Administrators sharing one real-time OPD queue engine.
              </p>

              <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
                  Doctor consultation queue: call, start &amp; complete visits
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
                  Reception desk: walk-in registration &amp; patient check-in
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
                  Hospital Admin: shifts, leaves, delays &amp; OPD analytics
                </li>
              </ul>
            </div>

            <div className="mt-7 space-y-3 border-t border-slate-100 pt-5">
              <a
                href={hospitalHomeUrl}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-blue-700 to-indigo-700 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-700/20 transition-all hover:from-blue-600 hover:to-indigo-700 active:scale-[0.99]"
              >
                Enter as Doctor / Staff
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </a>
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={hospitalLoginUrl}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700"
                >
                  <Stethoscope className="h-3.5 w-3.5 text-blue-600" />
                  Doctor Sign In
                </a>
                <a
                  href={hospitalLoginUrl}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700"
                >
                  <Building2 className="h-3.5 w-3.5 text-blue-600" />
                  Admin / Reception
                </a>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:mt-12 lg:grid-cols-4">
          {CORE_PILLARS.map(({ title, description, icon: Icon }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-blue-200 hover:shadow-sm"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
                <Icon className="h-4.5 w-4.5" />
              </div>
              <h3 className="mt-3.5 text-sm font-bold text-slate-900">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{description}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="mt-10 border-t border-slate-800/80 bg-[#0a1628] text-slate-300">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
              <Activity className="h-4 w-4" />
            </span>
            <div>
              <p className="font-semibold text-white">Hospital OPD Intelligence</p>
              <p className="text-[11px] text-slate-400">
                Patient &amp; Hospital Management Portals backed by FastAPI &amp; Google Sheets
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-slate-300">
            <a href={patientHomeUrl} className="font-medium transition-colors hover:text-white">
              Patient Portal
            </a>
            <a href={hospitalHomeUrl} className="font-medium transition-colors hover:text-white">
              Doctor &amp; Hospital Portal
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
