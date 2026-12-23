import { Link } from 'react-router-dom';
import {
  Calendar,
  ClipboardList,
  LogIn,
  ShieldCheck,
  Stethoscope,
  UserCog,
} from 'lucide-react';
import { RoleOverviewDashboard } from '../components/RoleOverviewDashboard';
import { useAuth } from '../hooks/useAuth';

const roleModules = [
  {
    title: 'Hospital Admin',
    description:
      'Oversee hospital departments, doctors, staff accounts, shift schedules, and daily operational reports.',
    icon: UserCog,
  },
  {
    title: 'Reception Desk',
    description:
      'Search patients, register walk-in visits, confirm arrival check-ins, and coordinate live doctor queues.',
    icon: ClipboardList,
  },
  {
    title: 'Doctor Consultation',
    description:
      'Track assigned OPD appointments, call the next patient, complete consultations, and manage delays.',
    icon: Stethoscope,
  },
];

function getFormattedToday() {
  return new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function HomePage() {
  const { isAuthenticated, user, initializing } = useAuth();

  if (initializing) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-36 rounded-2xl border border-slate-200 bg-white p-6" />
        <div className="grid gap-4 md:grid-cols-3">
          <div className="h-40 rounded-2xl border border-slate-200 bg-white p-5" />
          <div className="h-40 rounded-2xl border border-slate-200 bg-white p-5" />
          <div className="h-40 rounded-2xl border border-slate-200 bg-white p-5" />
        </div>
      </div>
    );
  }

  if (isAuthenticated && user) {
    return <RoleOverviewDashboard />;
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Hospital Management Portal
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                {getFormattedToday()}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Outpatient Operations &amp; Queue Workspace
            </h1>
            <p className="max-w-2xl text-sm text-slate-600 sm:text-base">
              Sign in with your assigned staff account to view live appointments, waiting queues,
              doctor duty status, and hospital schedules.
            </p>
          </div>

          <Link
            to="/login"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <LogIn className="h-4 w-4" />
            Staff Sign In
          </Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {roleModules.map(({ title, description, icon: Icon }) => (
          <div key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <Icon className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">{title}</h2>
            <p className="mt-1.5 text-sm text-slate-600">{description}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
