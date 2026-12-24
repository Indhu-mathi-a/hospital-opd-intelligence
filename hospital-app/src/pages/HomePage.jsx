import { Link } from 'react-router-dom';
import {
  ArrowRight,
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

const WORKSPACE_SYSTEMS = [
  {
    code: 'AD',
    title: 'Hospital Admin',
    description: 'Full governance over departments, doctor profiles, staff accounts, and reports.',
  },
  {
    code: 'RD',
    title: 'Reception Desk',
    description: 'Check-in arrivals, duplicate-safe walk-in registration, and queue calling.',
  },
  {
    code: 'DR',
    title: 'Doctor Console',
    description: 'Isolated doctor-specific queue progression, availability, and delay reporting.',
  },
  {
    code: 'SC',
    title: 'Dynamic Schedules',
    description: 'Detect overlapping appointments during leaves and review rescheduling safely.',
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
      {/* Editorial 2-Column Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-blue-100/90 bg-gradient-to-br from-[#eaf2ff] via-[#f5f9ff] to-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_16px_38px_-14px_rgba(37,99,235,0.14)] sm:p-9 lg:p-11">
        <div className="grid items-center gap-7 lg:grid-cols-12 lg:gap-9">
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-white/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-blue-800 shadow-2xs">
                <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                Hospital Management Portal
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/70 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                <Clock className="h-3 w-3 text-blue-600" />
                {getFormattedToday()}
              </span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-[-0.02em] text-slate-900 sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
              Coordinate hospital OPD operations with precision.
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
              Unified role-scoped workspace for Hospital Admins, Receptionists, and Doctors to manage
              live OPD queues, arrival check-ins, staffing schedules, and delays.
            </p>
            <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-blue-600 to-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-all hover:from-blue-500 hover:to-blue-700 sm:w-auto"
              >
                <LogIn className="h-4 w-4" />
                Staff Sign In
              </Link>
              <span className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200/80 bg-white/95 px-4 py-2.5 text-xs font-semibold text-blue-800 shadow-2xs sm:w-auto">
                <Users className="h-3.5 w-3.5 text-blue-600" />
                Admin • Receptionist • Doctor
              </span>
            </div>
          </div>

          {/* Right Workspace Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-blue-100/90 bg-white/95 p-4 shadow-[0_8px_28px_-8px_rgba(37,99,235,0.14)] sm:p-5">
              <div className="mb-3.5 flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">Hospital staff workspaces</h2>
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  RBAC protected
                </span>
              </div>

              <div className="space-y-2.5">
                <Link
                  to="/login"
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 transition-all hover:border-blue-300 hover:bg-blue-50/60"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
                      <Building2 className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">
                        Hospital Administration
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        Departments, doctors, staff, shifts &amp; reports
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
                </Link>

                <Link
                  to="/login"
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 transition-all hover:border-blue-300 hover:bg-blue-50/60"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
                      <ClipboardCheck className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">Receptionist Desk</p>
                      <p className="truncate text-[11px] text-slate-500">
                        Patient lookup, check-in, walk-in &amp; queue control
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
                </Link>

                <Link
                  to="/login"
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 transition-all hover:border-blue-300 hover:bg-blue-50/60"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
                      <Stethoscope className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">Doctor Queue</p>
                      <p className="truncate text-[11px] text-slate-500">
                        Call next, start &amp; complete consultations
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-blue-600" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6-Card Operations Grid */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
            Hospital OPD operational modules
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Sign in with your assigned role to access permitted modules directly.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {HOSPITAL_TASKS.map(({ title, description, to, icon: Icon }) => (
            <Link
              key={title}
              to={to}
              className="group flex items-start gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-blue-300 hover:shadow-sm"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-blue-700">
                  {title}
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 4-Column Workspaces */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
            Role-based access &amp; accountability
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Every workflow enforces backend JWT &amp; role verification.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WORKSPACE_SYSTEMS.map((item) => (
            <div
              key={item.title}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-[11px] font-bold text-white">
                  {item.code}
                </span>
                <h3 className="mt-3.5 text-sm font-bold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </div>
              <Link
                to="/login"
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
              >
                Sign in to access <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Transparency Bottom Band */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="grid items-center gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
              Governance &amp; Trust
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              OPD operations should be verifiable.
            </h2>
            <ul className="space-y-2 pt-1 text-xs text-slate-700">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                Live data backed directly by Google Sheets with audit history
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                Concurrent lock protection on slot booking, check-in, and queue transitions
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                Honest Gmail SMTP notification delivery tracking
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 lg:col-span-5">
            <h3 className="text-base font-bold text-slate-900">Staff Authentication</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Sign in with credentials provisioned by your Hospital Administrator.
            </p>
            <Link
              to="/login"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <LogIn className="h-3.5 w-3.5" />
              Staff Sign In
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
