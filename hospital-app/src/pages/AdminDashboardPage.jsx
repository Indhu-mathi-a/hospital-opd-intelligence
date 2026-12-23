import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  Calendar,
  CalendarClock,
  CalendarOff,
  ClipboardCheck,
  Clock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';
import { ErrorBanner } from '../components/ErrorBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAsyncState } from '../hooks/useAsyncState';
import { useAuth } from '../hooks/useAuth';
import { adminService } from '../services/adminService';

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function AdminDashboardPage() {
  const { user, logout } = useAuth();
  const [reportDate, setReportDate] = useState(() => getTodayIso());
  const dashboardState = useAsyncState(null);

  const loadDashboard = useCallback(
    (dateStr, signal) => {
      dashboardState
        .run(async () => {
          const [departments, doctors, staff, operationalReport] = await Promise.all([
            adminService.listDepartments({ activeOnly: false, signal }),
            adminService.listDoctors({ activeOnly: false, signal }),
            adminService.listStaff(signal ? { signal } : {}),
            adminService.getOperationalReport({ reportDate: dateStr, signal }),
          ]);
          return { departments, doctors, staff, operationalReport };
        })
        .catch(() => {});
    },
    [dashboardState.run]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(reportDate, controller.signal);
    return () => controller.abort();
  }, [reportDate, loadDashboard]);

  const data = dashboardState.data;
  const departments = data?.departments || [];
  const doctors = data?.doctors || [];
  const staff = data?.staff || [];
  const report = data?.operationalReport || null;
  const daily = report?.daily_summary;
  const waitStats = report?.waiting_time_analysis;

  const activeDepartments = departments.filter((d) => d.is_active).length;
  const activeDoctors = doctors.filter((d) => d.is_active).length;
  const activeStaff = staff.filter((s) => s.is_active).length;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Hospital Admin Dashboard
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Welcome, {user?.full_name}
            </h1>
            <p className="text-sm text-slate-600">
              Live OPD operational overview backed by Google Sheets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/reception/desk"
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Reception Desk
            </Link>
            <Link
              to="/doctor/queue"
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Stethoscope className="h-3.5 w-3.5" />
              Doctor Queue
            </Link>
            <Link
              to="/admin/departments"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Building2 className="h-3.5 w-3.5" />
              Manage Departments
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/admin/doctors"
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Stethoscope className="h-3.5 w-3.5" />
              Manage Doctors
            </Link>
            <Link
              to="/admin/staff"
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Users className="h-3.5 w-3.5" />
              Manage Staff
            </Link>
            <Link
              to="/admin/shifts"
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <CalendarClock className="h-3.5 w-3.5" />
              Shifts
            </Link>
            <Link
              to="/admin/leaves"
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <CalendarOff className="h-3.5 w-3.5" />
              Leaves
            </Link>
            <Link
              to="/admin/delays"
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Clock className="h-3.5 w-3.5" />
              Delays
            </Link>
            <button
              type="button"
              onClick={() => loadDashboard(reportDate)}
              disabled={dashboardState.loading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${dashboardState.loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </section>

      {dashboardState.loading && (
        <div className="space-y-4 animate-pulse">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="h-28 rounded-2xl border border-slate-200 bg-white p-5" />
            ))}
          </div>
          <div className="h-56 rounded-2xl border border-slate-200 bg-white p-6" />
        </div>
      )}

      {!dashboardState.loading && dashboardState.error && (
        <ErrorBanner
          message={dashboardState.error}
          onRetry={() => loadDashboard(reportDate)}
        />
      )}

      {!dashboardState.loading && !dashboardState.error && data && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
                <span>Active Departments</span>
                <Building2 className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">{activeDepartments}</p>
              <p className="mt-1 text-xs text-slate-500">{departments.length} total configured</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
                <span>Active Doctors</span>
                <Stethoscope className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">{activeDoctors}</p>
              <p className="mt-1 text-xs text-slate-500">{doctors.length} total doctor profiles</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
                <span>Active Staff Accounts</span>
                <Users className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">{activeStaff}</p>
              <p className="mt-1 text-xs text-slate-500">{staff.length} total staff accounts</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
                <span>Appointments ({reportDate})</span>
                <Calendar className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {daily?.total_appointments ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {daily?.active_waiting_count ?? 0} currently waiting
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <Activity className="h-4 w-4 text-indigo-600" />
                  Daily Operational Summary
                </h2>
                <p className="text-xs text-slate-500">
                  Computed from stored Google Sheets appointment and token records.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="admin-report-date" className="text-xs font-medium text-slate-600">
                  Report Date:
                </label>
                <input
                  id="admin-report-date"
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            {daily && (
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Scheduled</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {daily.scheduled_appointments}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Walk-In</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {daily.walk_in_appointments}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Completed</p>
                  <p className="mt-1 text-lg font-bold text-emerald-700">
                    {daily.completed_appointments}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Cancelled</p>
                  <p className="mt-1 text-lg font-bold text-amber-700">
                    {daily.cancelled_appointments}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">No-Show</p>
                  <p className="mt-1 text-lg font-bold text-rose-700">
                    {daily.no_show_appointments}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Avg Est. Wait</p>
                  <p className="mt-1 text-lg font-bold text-indigo-700">
                    {waitStats ? `${waitStats.avg_estimated_wait_minutes}m` : '0m'}
                  </p>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
