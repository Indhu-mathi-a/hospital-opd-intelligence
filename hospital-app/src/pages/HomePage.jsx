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
import { HospitalSketchIllustration } from '../components/HospitalSketchIllustration';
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
    description: 'Search patients, check in arrivals, and manage daily OPD queues.',
    to: '/reception/desk',
    icon: ClipboardCheck,
  },
  {
    title: 'Doctor Queue',
    description: 'Call the next patient, start consultations, and complete visits.',
    to: '/doctor/queue',
    icon: Stethoscope,
  },
  {
    title: 'Departments',
    description: 'Configure active outpatient clinical departments and details.',
    to: '/admin/departments',
    icon: Building2,
  },
  {
    title: 'Staff & Doctors',
    description: 'Create staff accounts and link doctor consultation profiles.',
    to: '/admin/staff',
    icon: Users,
  },
  {
    title: 'Shifts & Leaves',
    description: 'Set doctor working hours, break windows, and leave schedules.',
    to: '/admin/shifts',
    icon: CalendarClock,
  },
  {
    title: 'Operational Reports',
    description: 'Review daily outpatient volume, delays, and wait-time trends.',
    to: '/admin',
    icon: BarChart3,
  },
];

export function HomePage() {
  const { isAuthenticated, user, initializing } = useAuth();

  if (initializing) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-52 rounded-3xl border border-slate-200 bg-white p-6" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
      {/* Calm Responsive Hero matching Patient Portal + Animated Hospital Illustration */}
      <section className="relative overflow-hidden rounded-3xl border-2 border-slate-200 bg-gradient-to-b from-white via-[#f7fafe] to-[#eef4fc] p-5 shadow-xs sm:px-7 sm:py-6 lg:px-8 lg:py-7">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Hero Left */}
          <div className="min-w-0 space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-start sm:gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1b3687]/20 bg-white px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#1b3687]">
                <ShieldCheck className="h-4 w-4 text-[#1b3687]" />
                City Care Staff Portal
              </span>
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                <Clock className="h-4 w-4 text-[#1b3687]" />
                {getFormattedToday()}
              </span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-4xl sm:leading-[1.16]">
              Coordinate City Care Hospital OPD Operations Smoothly.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-slate-700">
              One calm, role-protected workspace for Hospital Admins, Receptionists, and Doctors to
              handle patient check-ins, live queues, and doctor schedules.
            </p>

            {/* Primary Accessible CTA Buttons */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                to="/login"
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#77e58c] px-6 py-3 text-base font-bold text-[#0b2347] shadow-sm transition-colors hover:bg-[#5fd877]"
              >
                <LogIn className="h-5 w-5" />
                Staff Sign In
              </Link>
              <a
                href="#staff-modules"
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border-2 border-[#1b3687] bg-white px-6 py-3 text-base font-bold text-[#1b3687] transition-colors hover:bg-[#eff4fb]"
              >
                <Users className="h-5 w-5" />
                View Role Modules
              </a>
            </div>

            {/* Staff Role Chips */}
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-bold text-slate-700">Sign In As:</span>
              {[
                { label: 'Hospital Admin', to: '/login?role=admin' },
                { label: 'Receptionist', to: '/login?role=receptionist' },
                { label: 'Doctor', to: '/login?role=doctor' },
              ].map((roleItem) => (
                <Link
                  key={roleItem.label}
                  to={roleItem.to}
                  className="rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-[#1b3687] transition-colors hover:border-[#1b3687]"
                >
                  {roleItem.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Hero Right Animated Illustration + Staff Workspaces Card */}
          <div className="min-w-0 space-y-4 lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white px-3 pt-3 shadow-xs">
              <HospitalSketchIllustration className="mx-auto w-full" />
            </div>

            <div className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#1b3687]">Staff Workspaces</h2>
                <span className="rounded-full bg-[#eaf8ee] px-3 py-0.5 text-xs font-bold text-[#14532d]">
                  Role Protected
                </span>
              </div>

              <div className="space-y-2.5">
                <Link
                  to="/login?role=admin"
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5 transition-colors hover:border-[#1b3687]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8eef8] text-[#1b3687]">
                      <Building2 className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#1b3687]">
                        Hospital Administration
                      </p>
                      <p className="truncate text-xs text-slate-600">
                        Departments, doctors, staff, shifts &amp; reports
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#1b3687]" />
                </Link>

                <Link
                  to="/login?role=receptionist"
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5 transition-colors hover:border-[#1b3687]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687]">
                      <ClipboardCheck className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#1b3687]">Receptionist Desk</p>
                      <p className="truncate text-xs text-slate-600">
                        Patient lookup, check-in, walk-in &amp; queue control
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#1b3687]" />
                </Link>

                <Link
                  to="/login?role=doctor"
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#f8fafc] p-3.5 transition-colors hover:border-[#1b3687]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8eef8] text-[#1b3687]">
                      <Stethoscope className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#1b3687]">Doctor Queue</p>
                      <p className="truncate text-xs text-slate-600">
                        Call next, start &amp; complete consultations
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#1b3687]" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Daily Hospital Operations Guide */}
      <section className="space-y-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#1b3687]">
            Daily OPD Workflow
          </p>
          <h2 className="text-xl font-extrabold tracking-tight text-[#1b3687] sm:text-2xl">
            How Staff Coordinate Visits in 3 Simple Steps
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              step: '1',
              title: 'Configure Clinics & Shifts',
              desc: 'Hospital Admins set up departments, doctor profiles, shifts, breaks, and leaves.',
            },
            {
              step: '2',
              title: 'Check In Arrivals',
              desc: 'Receptionists confirm booked patients, register walk-ins, and issue tokens.',
            },
            {
              step: '3',
              title: 'Manage Doctor Queue',
              desc: 'Doctors call the next patient, complete visits, and update wait estimates automatically.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="flex min-w-0 items-start gap-4 rounded-2xl border-2 border-slate-200 bg-white p-5"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#eaf8ee] text-lg font-extrabold text-[#1b3687]">
                {item.step}
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#1b3687]">{item.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6-Card Operations Grid */}
      <section id="staff-modules" className="space-y-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#1b3687]">
            Staff Modules
          </p>
          <h2 className="text-xl font-extrabold tracking-tight text-[#1b3687] sm:text-2xl">
            Hospital OPD Operational Modules
          </h2>
          <p className="text-sm text-slate-600">
            Sign in with your assigned role to open permitted modules directly.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {HOSPITAL_TASKS.map(({ title, description, to, icon: Icon }) => (
            <Link
              key={title}
              to={to}
              className="group flex min-w-0 items-start gap-3.5 rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs transition hover:border-[#1b3687]"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687] transition-colors group-hover:bg-[#1b3687] group-hover:text-white">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#1b3687]">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Governance & Trust Bar */}
      <section className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2">
            <h2 className="text-lg font-extrabold tracking-tight text-[#1b3687]">
              Role-Protected OPD Operations
            </h2>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1b3687]" />
                Separate Admin, Receptionist &amp; Doctor access
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1b3687]" />
                Live audit tracking
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1b3687]" />
                Duplicate-safe queue &amp; slot booking
              </span>
            </div>
          </div>

          <Link
            to="/login"
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#77e58c] px-6 py-2.5 text-sm font-bold text-[#0b2347] hover:bg-[#5fd877]"
          >
            <LogIn className="h-4 w-4" />
            Sign In to Workspace
          </Link>
        </div>
      </section>
    </div>
  );
}
