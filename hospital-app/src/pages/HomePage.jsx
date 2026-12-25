import { Link } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  LogIn,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';
import { RoleOverviewDashboard } from '../components/RoleOverviewDashboard';
import { useAuth } from '../hooks/useAuth';

function getFormattedToday() {
  return new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

const HOSPITAL_TASKS = [
  {
    title: 'Reception Desk',
    description: 'Search patients, check in arrivals, and manage OPD queues.',
    to: '/reception/desk',
    icon: ClipboardCheck,
  },
  {
    title: 'Doctor Queue',
    description: 'Call next patient, start consultations, and complete visits.',
    to: '/doctor/queue',
    icon: Stethoscope,
  },
  {
    title: 'Departments',
    description: 'Configure outpatient clinical departments.',
    to: '/admin/departments',
    icon: Building2,
  },
  {
    title: 'Staff & Doctors',
    description: 'Provision staff accounts and link doctor profiles.',
    to: '/admin/staff',
    icon: Users,
  },
  {
    title: 'Shifts & Leaves',
    description: 'Configure shift hours, breaks, and multi-day leaves.',
    to: '/admin/shifts',
    icon: CalendarClock,
  },
  {
    title: 'Operational Reports',
    description: 'Review daily OPD volume, delays, and wait analysis.',
    to: '/admin',
    icon: BarChart3,
  },
];

export function HomePage() {
  const { isAuthenticated, user, initializing } = useAuth();

  if (initializing) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-52 rounded-3xl border border-blue-100 bg-white p-6" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="h-36 rounded-2xl border border-slate-200 bg-white p-5" />
          <div className="h-36 rounded-2xl border border-slate-200 bg-white p-5" />
          <div className="h-36 rounded-2xl border border-slate-200 bg-white p-5" />
        </div>
      </div>
    );
  }

  if (isAuthenticated && user) {
    return <RoleOverviewDashboard />;
  }

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Deep Medical Blue Clinical Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#08244a] via-[#0f3f7a] to-[#1a5aa3] p-4 text-white shadow-[0_18px_40px_-14px_rgba(10,42,84,0.35)] sm:rounded-3xl sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-teal-400/15 blur-3xl"
        />
        <div className="relative grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-9">
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-start sm:gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/30 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-cyan-200 backdrop-blur-xs">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-300" />
                Hospital Management Portal
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-100/90">
                <Clock className="h-3 w-3 text-teal-300" />
                {getFormattedToday()}
              </span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-[-0.02em] text-white sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
              Coordinate hospital OPD operations with precision.
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-slate-200 sm:text-base">
              Unified role-scoped workspace for Hospital Admins, Receptionists, and Doctors to manage
              live OPD queues, arrival check-ins, staffing schedules, and delays.
            </p>
            <div className="flex flex-col items-stretch gap-2.5 pt-1 sm:flex-row sm:items-center sm:gap-4">
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-500 px-5 py-3 text-sm font-bold text-[#06203e] shadow-lg shadow-black/15 transition-all hover:bg-teal-400 sm:w-auto"
              >
                <LogIn className="h-4 w-4" />
                Staff Sign In
              </Link>
              <span className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-cyan-100/90 sm:justify-start">
                <Users className="h-3.5 w-3.5 text-teal-300" />
                Admin • Receptionist • Doctor
              </span>
            </div>
          </div>

          {/* Right Workspace Card */}
          <div className="min-w-0 lg:col-span-5">
            <div className="rounded-2xl border border-white/20 bg-white p-4 text-slate-900 shadow-xl shadow-black/15 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0a2a54]">Hospital staff workspaces</h2>
                <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                  RBAC protected
                </span>
              </div>

              <div className="space-y-2">
                <Link
                  to="/login"
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/75 p-3 transition-all hover:border-teal-300 hover:bg-teal-50/50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0a2a54] to-[#1a5aa3] text-white shadow-xs">
                      <Building2 className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#0a2a54]">
                        Hospital Administration
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        Departments, doctors, staff, shifts &amp; reports
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-700" />
                </Link>

                <Link
                  to="/login"
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/75 p-3 transition-all hover:border-teal-300 hover:bg-teal-50/50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-700 text-white shadow-xs">
                      <ClipboardCheck className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#0a2a54]">Receptionist Desk</p>
                      <p className="truncate text-[11px] text-slate-500">
                        Patient lookup, check-in, walk-in &amp; queue control
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-700" />
                </Link>

                <Link
                  to="/login"
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/75 p-3 transition-all hover:border-teal-300 hover:bg-teal-50/50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f3f7a] to-teal-700 text-white shadow-xs">
                      <Stethoscope className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#0a2a54]">Doctor Queue</p>
                      <p className="truncate text-[11px] text-slate-500">
                        Call next, start &amp; complete consultations
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-700" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6-Card Operations Grid */}
      <section className="space-y-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            Clinical Operations Suite
          </p>
          <h2 className="text-lg font-extrabold tracking-tight text-[#0a2a54] sm:text-xl">
            Hospital OPD operational modules
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Sign in with your assigned role to access permitted modules directly.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {HOSPITAL_TASKS.map(({ title, description, to, icon: Icon }) => (
            <Link
              key={title}
              to={to}
              className="group flex min-w-0 items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs transition hover:border-teal-300 hover:shadow-sm"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-teal-200/60 bg-teal-50 text-[#0f3f7a] transition-colors group-hover:bg-[#0f3f7a] group-hover:text-white">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#0a2a54] group-hover:text-teal-700">
                  {title}
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Governance & Trust Bar */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:rounded-3xl sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2">
            <h2 className="text-base font-bold tracking-tight text-[#0a2a54] sm:text-lg">
              Role-protected OPD governance
            </h2>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                Backend JWT &amp; RBAC enforced
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                Google Sheets live audit history
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                Concurrent queue &amp; slot locks
              </span>
            </div>
          </div>

          <Link
            to="/login"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#0f3f7a] to-[#0a2a54] px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-[#0a2a54]/20 hover:from-[#16529c] hover:to-[#0d3569]"
          >
            <LogIn className="h-3.5 w-3.5 text-cyan-300" />
            Sign In to Workspace
          </Link>
        </div>
      </section>
    </div>
  );
}
