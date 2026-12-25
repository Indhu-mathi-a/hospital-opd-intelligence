import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  Calendar,
  CalendarClock,
  CalendarOff,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Hourglass,
  RefreshCw,
  Search,
  Stethoscope,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { ErrorBanner } from './ErrorBanner';
import { useAsyncState } from '../hooks/useAsyncState';
import { useAuth } from '../hooks/useAuth';
import { adminService } from '../services/adminService';
import { deskService } from '../services/deskService';
import { extractApiError } from '../utils/errorParser';

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(iso) {
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function formatTimeStamp(iso) {
  if (!iso) return 'Just now';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-32 rounded-2xl border border-slate-200 bg-white p-6" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="h-28 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="mt-4 h-7 w-14 rounded bg-slate-200" />
            <div className="mt-3 h-2.5 w-28 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-64 rounded-2xl border border-slate-200 bg-white p-6" />
        <div className="h-64 rounded-2xl border border-slate-200 bg-white p-6" />
      </div>
    </div>
  );
}

function StatCard({ label, value, hint, icon: Icon, tone = 'navy' }) {
  const toneStyles = {
    navy: 'bg-[#e8eef8] text-[#1b3687]',
    mint: 'bg-[#eaf8ee] text-[#1b3687]',
    muted: 'bg-slate-100 text-[#1b3687]',
  };
  return (
    <div className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs transition hover:border-[#1b3687]">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0 text-xs font-bold uppercase tracking-wide text-slate-600">
          {label}
        </span>
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
            toneStyles[tone] || toneStyles.navy
          }`}
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 text-3xl font-extrabold tracking-tight text-[#1b3687]">{value}</p>
      {hint && <p className="mt-1.5 text-xs text-slate-600">{hint}</p>}
    </div>
  );
}

const ROLE_HEADER_META = {
  ADMIN: {
    badge: 'Hospital Operations Overview',
    subtitle:
      'Live daily outpatient summary, staffing coverage, schedule alerts, and administrative shortcuts.',
  },
  RECEPTIONIST: {
    badge: 'Front Desk OPD Overview',
    subtitle:
      'Today’s appointment arrivals, live waiting queue, patient lookup, and walk-in registration.',
  },
  DOCTOR: {
    badge: 'Doctor Consultation Overview',
    subtitle:
      'Your personal appointments today, active consultation status, upcoming queue, and shift schedule.',
  },
};

export function RoleOverviewDashboard() {
  const { user } = useAuth();
  const todayIso = useMemo(() => getTodayIso(), []);
  const overviewState = useAsyncState(null);

  // Quick Patient Search (Receptionist / Admin only on explicit search)
  const [patientQuery, setPatientQuery] = useState('');
  const [patientHits, setPatientHits] = useState([]);
  const [patientSearching, setPatientSearching] = useState(false);
  const [patientSearchError, setPatientSearchError] = useState('');
  const [hasSearchedPatient, setHasSearchedPatient] = useState(false);

  const loadOverview = useCallback(
    (signal) => {
      overviewState
        .run(() =>
          adminService.getDashboardOverview({
            overviewDate: todayIso,
            signal,
          })
        )
        .catch(() => {});
    },
    [overviewState.run, todayIso]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadOverview(controller.signal);
    return () => controller.abort();
  }, [loadOverview]);

  const handleQuickPatientSearch = async (e) => {
    e.preventDefault();
    const trimmed = patientQuery.trim();
    if (!trimmed) {
      setHasSearchedPatient(false);
      setPatientHits([]);
      setPatientSearchError('');
      return;
    }
    setPatientSearching(true);
    setPatientSearchError('');
    setHasSearchedPatient(true);
    try {
      const results = await deskService.searchPatients({ q: trimmed });
      setPatientHits(Array.isArray(results) ? results.slice(0, 6) : []);
    } catch (err) {
      setPatientSearchError(extractApiError(err, 'Unable to search patients right now.'));
    } finally {
      setPatientSearching(false);
    }
  };

  if (overviewState.loading && !overviewState.data) {
    return <DashboardSkeleton />;
  }

  const data = overviewState.data;
  const role = user?.role || data?.role || 'STAFF';
  const roleMeta = ROLE_HEADER_META[role] || {
    badge: 'Staff Overview',
    subtitle: 'Live hospital OPD operations overview.',
  };

  const waitingTotal = (data?.waiting_count ?? 0) + (data?.called_count ?? 0);
  const avgWaitDisplay =
    data?.average_wait_minutes === null || data?.average_wait_minutes === undefined
      ? 'No queue data'
      : `~${data.average_wait_minutes} min`;

  return (
    <div className="space-y-6">
      {/* Welcome & Date Banner */}
      <section className="rounded-3xl border-2 border-slate-200 bg-gradient-to-b from-white via-[#f7fafe] to-[#eef4fc] p-5 shadow-xs sm:p-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1b3687]/20 bg-white px-3.5 py-1 text-xs font-bold text-[#1b3687]">
                <Activity className="h-3.5 w-3.5" />
                {roleMeta.badge}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-semibold text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-[#1b3687]" />
                {formatDisplayDate(data?.date || todayIso)}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-3xl">
              Welcome, {user?.full_name || 'Staff Member'}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-700 sm:text-base">
              {roleMeta.subtitle}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5 lg:flex-nowrap">
            {data?.generated_at && (
              <span className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700">
                <Clock className="h-3.5 w-3.5 shrink-0 text-[#1b3687]" />
                Updated: {formatTimeStamp(data.generated_at)}
              </span>
            )}
            <button
              type="button"
              onClick={() => loadOverview()}
              disabled={overviewState.loading}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#77e58c] px-5 py-2 text-xs font-bold text-[#0b2347] shadow-2xs hover:bg-[#5fd877] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${overviewState.loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {overviewState.error && (
        <ErrorBanner message={overviewState.error} onRetry={() => loadOverview()} />
      )}

      {data && (
        <>
          {/* Core Live Metrics (3x2 balanced responsive grid) */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label="Today's Appointments"
              value={data.total_appointments_today}
              hint={`${data.awaiting_checkin_count} awaiting check-in • ${data.checked_in_count} arrived`}
              icon={Calendar}
              tone="navy"
            />
            <StatCard
              label="Patients Waiting"
              value={waitingTotal}
              hint={`${data.waiting_count} waiting • ${data.called_count} called`}
              icon={Hourglass}
              tone="mint"
            />
            <StatCard
              label="Currently Consulting"
              value={data.in_consultation_count}
              hint={
                data.current_patient
                  ? `${data.current_patient.token_code} (${data.current_patient.patient_name})`
                  : 'No active consultation'
              }
              icon={Stethoscope}
              tone="navy"
            />
            <StatCard
              label="Completed Consultations"
              value={data.completed_count}
              hint={`${data.no_show_count} no-show • ${data.cancelled_count} cancelled`}
              icon={CheckCircle2}
              tone="mint"
            />
            <StatCard
              label="Avg. Waiting Time"
              value={avgWaitDisplay}
              hint={
                data.average_wait_minutes === null
                  ? 'No active tokens today'
                  : 'Estimated wait across active tokens'
              }
              icon={Clock}
              tone="navy"
            />
            {role === 'DOCTOR' ? (
              <StatCard
                label="My Duty Status"
                value={data.doctor_availability_status || 'UNLINKED'}
                hint={
                  data.doctor_delay_minutes > 0
                    ? `Active delay: +${data.doctor_delay_minutes} min`
                    : `${data.doctor_shifts.filter((s) => !s.is_leave).length} configured shift(s)`
                }
                icon={UserCheck}
                tone="mint"
              />
            ) : (
              <StatCard
                label="Doctors On Duty"
                value={data.doctors_on_duty_count}
                hint={`${data.active_doctors_count} active across ${data.active_departments_count} depts`}
                icon={Users}
                tone="mint"
              />
            )}
          </section>

          {/* ADMIN ROLE VIEW */}
          {role === 'ADMIN' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
                {/* Staff & Hospital Overview */}
                <section className="min-w-0 rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs">
                  <h2 className="text-sm font-bold text-slate-900">Hospital Staffing Overview</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Active clinical and front-desk capacity configured in Google Sheets.
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                      <p className="text-xs text-slate-500">Active Staff</p>
                      <p className="mt-1 text-xl font-bold text-slate-900">
                        {data.active_staff_count}
                      </p>
                      <p className="text-[11px] text-slate-500">of {data.total_staff_count} accounts</p>
                    </div>
                    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                      <p className="text-xs text-slate-500">Active Doctors</p>
                      <p className="mt-1 text-xl font-bold text-slate-900">
                        {data.active_doctors_count}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {data.doctors_on_duty_count} scheduled today
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link
                      to="/admin/staff"
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Manage Staff
                    </Link>
                    <Link
                      to="/admin/doctors"
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Manage Doctors
                    </Link>
                  </div>
                </section>

                {/* Schedule Issues Requiring Attention */}
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Schedule Issues Requiring Attention ({data.schedule_issues.length})
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Pending schedule disruptions awaiting review and active doctor delays today.
                      </p>
                    </div>
                    <Link
                      to="/admin/leaves"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                    >
                      Review Schedules <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  {data.schedule_issues.length === 0 ? (
                    <div className="mt-4 rounded-xl border border-dashed border-emerald-200 bg-emerald-50/40 p-5 text-center text-xs text-emerald-800">
                      No pending schedule changes or reported delays require attention today.
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2.5">
                      {data.schedule_issues.map((issue, idx) => (
                        <div
                          key={`${issue.issue_type}-${issue.doctor_id}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex items-start gap-2.5">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                            <div>
                              <p className="font-semibold text-amber-950">{issue.title}</p>
                              <p className="text-amber-800">
                                {issue.date} • {issue.subtitle}
                              </p>
                            </div>
                          </div>
                          <Link
                            to={
                              issue.issue_type === 'DOCTOR_DELAY'
                                ? '/admin/delays'
                                : '/admin/leaves'
                            }
                            className="rounded-lg bg-white px-2.5 py-1 font-semibold text-amber-900 shadow-sm hover:bg-amber-100"
                          >
                            Open
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Admin Quick Actions */}
              <section className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs">
                <h2 className="text-sm font-bold text-[#1b3687]">Quick Hospital Actions</h2>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                  <Link
                    to="/admin/departments"
                    className="flex min-h-[50px] min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#f8fafc] px-3.5 py-2.5 text-xs font-bold text-[#1b3687] transition-colors hover:border-[#1b3687]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-2 truncate">
                      <Building2 className="h-4 w-4 shrink-0 text-[#1b3687]" />
                      <span className="truncate">Departments</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </Link>
                  <Link
                    to="/admin/doctors"
                    className="flex min-h-[50px] min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#f8fafc] px-3.5 py-2.5 text-xs font-bold text-[#1b3687] transition-colors hover:border-[#1b3687]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-2 truncate">
                      <Stethoscope className="h-4 w-4 shrink-0 text-[#1b3687]" />
                      <span className="truncate">Doctors</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </Link>
                  <Link
                    to="/admin/staff"
                    className="flex min-h-[50px] min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#f8fafc] px-3.5 py-2.5 text-xs font-bold text-[#1b3687] transition-colors hover:border-[#1b3687]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-2 truncate">
                      <Users className="h-4 w-4 shrink-0 text-[#1b3687]" />
                      <span className="truncate">Staff Accounts</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </Link>
                  <Link
                    to="/admin/shifts"
                    className="flex min-h-[50px] min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#f8fafc] px-3.5 py-2.5 text-xs font-bold text-[#1b3687] transition-colors hover:border-[#1b3687]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-2 truncate">
                      <CalendarClock className="h-4 w-4 shrink-0 text-[#1b3687]" />
                      <span className="truncate">Shifts &amp; Leaves</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </Link>
                  <Link
                    to="/admin"
                    className="flex min-h-[50px] min-w-0 items-center justify-between gap-2 rounded-xl border border-[#86df9b] bg-[#eaf8ee] px-3.5 py-2.5 text-xs font-bold text-[#1b3687] transition-colors hover:bg-[#d5f3de]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-2 truncate">
                      <BarChart3 className="h-4 w-4 shrink-0 text-[#1b3687]" />
                      <span className="truncate">Reports</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  </Link>
                </div>
              </section>
            </div>
          )}

          {/* RECEPTIONIST ROLE VIEW */}
          {role === 'RECEPTIONIST' && (
            <div className="grid gap-6 lg:grid-cols-3">
              {/* Check-in & Walk-in Shortcuts */}
              <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-sm font-bold text-slate-900">Front Desk Quick Actions</h2>
                <div className="space-y-2.5">
                  <Link
                    to="/reception/desk"
                    className="flex items-center justify-between rounded-xl bg-blue-600 px-4 py-3 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <span className="inline-flex items-center gap-2">
                      <ClipboardCheck className="h-4 w-4" />
                      Open Check-In &amp; Queue Desk ({data.awaiting_checkin_count} pending)
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/reception/desk"
                    className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-blue-900 hover:bg-blue-100"
                  >
                    <span className="inline-flex items-center gap-2">
                      <UserPlus className="h-4 w-4" />
                      Walk-In Registration &amp; Slot Booking
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/admin/delays"
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Clock className="h-4 w-4 text-slate-600" />
                      View Doctor Delays ({data.schedule_issues.length})
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </Link>
                </div>
              </section>

              {/* Quick Patient Search */}
              <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Quick Patient Search</h2>
                    <p className="text-xs text-slate-500">
                      Search Google Sheets patient records by name, email, or phone before walk-in registration.
                    </p>
                  </div>
                </div>
                <form onSubmit={handleQuickPatientSearch} className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={patientQuery}
                      onChange={(e) => setPatientQuery(e.target.value)}
                      placeholder="Enter patient name, phone, or email..."
                      className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={patientSearching}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {patientSearching ? 'Searching...' : 'Search'}
                  </button>
                </form>

                {patientSearchError && <ErrorBanner message={patientSearchError} />}

                {hasSearchedPatient && !patientSearching && (
                  patientHits.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                      No matching patient records found. Register the patient from the Reception Desk.
                    </div>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {patientHits.map((p) => (
                        <div
                          key={p.patient_id}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs"
                        >
                          <p className="font-semibold text-slate-900">{p.full_name}</p>
                          <p className="text-slate-600">
                            {p.phone} • {p.email}
                          </p>
                        </div>
                      ))}
                    </div>
                  )
                )}
              </section>
            </div>
          )}

          {/* DOCTOR ROLE VIEW */}
          {role === 'DOCTOR' && (
            <div className="grid gap-6 lg:grid-cols-3">
              {/* Current & Next Patient Cards */}
              <section className="space-y-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-blue-950">Current Consultation</h2>
                  <Link
                    to="/doctor/queue"
                    className="text-xs font-semibold text-blue-700 hover:underline"
                  >
                    Open Queue
                  </Link>
                </div>
                {data.current_patient ? (
                  <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4 text-xs">
                    <p className="font-mono text-base font-bold text-blue-950">
                      {data.current_patient.token_code}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {data.current_patient.patient_name}
                    </p>
                    <p className="mt-1 text-slate-600">
                      Slot {data.current_patient.slot_time || 'WALK_IN'} • Started{' '}
                      {formatTimeStamp(data.current_patient.consultation_started_at)}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                    No patient is currently in consultation.
                  </div>
                )}

                <h3 className="pt-1 text-sm font-bold text-sky-950">Next Patient in Queue</h3>
                {data.next_patient ? (
                  <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-base font-bold text-sky-950">
                        {data.next_patient.token_code}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                        {data.next_patient.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {data.next_patient.patient_name}
                    </p>
                    <p className="mt-1 text-slate-600">
                      Slot {data.next_patient.slot_time || 'WALK_IN'} • Est. wait ~
                      {data.next_patient.estimated_wait_minutes} min
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                    No waiting or called patients remaining today.
                  </div>
                )}
              </section>

              {/* Own Schedule & Reported Delays */}
              <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      My Schedule &amp; Reported Delays
                    </h2>
                    <p className="text-xs text-slate-500">
                      Active consultation shifts, break windows, leaves, and current delay updates.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to="/admin/delays"
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Report / Update Delay
                    </Link>
                    <Link
                      to="/doctor/queue"
                      className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Manage My Queue
                    </Link>
                  </div>
                </div>

                {data.schedule_issues.length > 0 && (
                  <div className="space-y-2">
                    {data.schedule_issues.map((issue, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
                      >
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                        <span>
                          <strong>{issue.title}</strong> — {issue.subtitle}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {data.doctor_shifts.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                    No active shifts or leaves are configured for your doctor profile yet.
                  </div>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {data.doctor_shifts.map((shift) => (
                      <div
                        key={shift.shift_id}
                        className={`rounded-xl border p-3 text-xs ${
                          shift.is_leave
                            ? 'border-rose-200 bg-rose-50/50'
                            : 'border-slate-200 bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-center justify-between font-semibold text-slate-900">
                          <span>
                            {shift.effective_date
                              ? `${shift.effective_date} (${shift.day_of_week})`
                              : `Every ${shift.day_of_week}`}
                          </span>
                          {shift.is_leave ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] text-rose-800">
                              <CalendarOff className="h-3 w-3" /> Leave
                            </span>
                          ) : (
                            <span className="text-blue-700">
                              {shift.start_time}–{shift.end_time}
                            </span>
                          )}
                        </div>
                        {shift.break_start && shift.break_end && !shift.is_leave && (
                          <p className="mt-1 text-slate-600">
                            Break: {shift.break_start}–{shift.break_end}
                          </p>
                        )}
                        {shift.leave_reason && (
                          <p className="mt-1 text-rose-700">Reason: {shift.leave_reason}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Shared Upcoming Appointments & Waiting Queue Snapshots */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="min-w-0 rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#1b3687]">
                  Upcoming Appointments Today ({data.upcoming_appointments.length})
                </h2>
                <Link
                  to={role === 'DOCTOR' ? '/doctor/queue' : '/reception/desk'}
                  className="text-xs font-bold text-[#1b3687] hover:underline"
                >
                  View all
                </Link>
              </div>
              {data.upcoming_appointments.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
                  No upcoming scheduled appointments awaiting arrival today.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.upcoming_appointments.map((appt) => (
                    <div
                      key={appt.appointment_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#f8fafc] px-3.5 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#1b3687]">{appt.patient_name}</p>
                        <p className="truncate text-xs text-slate-600">
                          {appt.slot_time || 'WALK_IN'} • {appt.doctor_name}
                          {appt.department_name ? ` (${appt.department_name})` : ''}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#e8eef8] px-3 py-1 text-xs font-bold text-[#1b3687]">
                        {appt.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="min-w-0 rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#1b3687]">
                  Live Waiting Queue ({data.waiting_queue_preview.length})
                </h2>
                <Link
                  to={role === 'DOCTOR' ? '/doctor/queue' : '/reception/desk'}
                  className="text-xs font-bold text-[#1b3687] hover:underline"
                >
                  Open queue
                </Link>
              </div>
              {data.waiting_queue_preview.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
                  No patients are currently waiting in the queue today.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.waiting_queue_preview.map((item) => (
                    <div
                      key={item.token_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#f8fafc] px-3.5 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-extrabold text-[#1b3687]">
                          {item.token_code}
                        </span>
                        <span className="ml-2 font-bold text-slate-900">
                          {item.patient_name}
                        </span>
                        <p className="truncate text-xs text-slate-600">
                          {item.doctor_name} • Est. wait ~{item.estimated_wait_minutes} min
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          item.status === 'CALLED'
                            ? 'bg-[#eaf8ee] text-[#14532d]'
                            : 'bg-[#e8eef8] text-[#1b3687]'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
