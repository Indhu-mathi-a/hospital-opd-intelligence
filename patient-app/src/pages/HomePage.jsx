import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Clock,
  History,
  Hourglass,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Ticket,
  User,
  UserPlus,
} from 'lucide-react';
import { ErrorBanner } from '../components/ErrorBanner';
import { useAsyncState } from '../hooks/useAsyncState';
import { useAuth } from '../hooks/useAuth';
import { appointmentService } from '../services/appointmentService';
import { discoveryService } from '../services/discoveryService';
import { patientService } from '../services/patientService';
import { getPatientStatusBadge } from '../utils/appointmentStatus';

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
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-32 rounded-2xl border border-slate-200 bg-white p-6" />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="h-28 rounded-2xl border border-slate-200 bg-white p-5" />
        <div className="h-28 rounded-2xl border border-slate-200 bg-white p-5" />
        <div className="h-28 rounded-2xl border border-slate-200 bg-white p-5" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="h-64 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2" />
        <div className="h-64 rounded-2xl border border-slate-200 bg-white p-6" />
      </div>
    </div>
  );
}

const guestHighlights = [
  {
    title: 'Discover Doctors & Shifts',
    description:
      'Browse active hospital departments, doctors, and real open outpatient time slots.',
    icon: Stethoscope,
  },
  {
    title: 'Book OPD Appointments',
    description:
      'Reserve your consultation slot in seconds and receive an instant OPD queue token.',
    icon: CalendarPlus,
  },
  {
    title: 'Live Waiting Updates',
    description:
      'Check your arrival status, current queue position, and estimated consultation wait.',
    icon: Hourglass,
  },
];

export function HomePage() {
  const { isAuthenticated, user, initializing } = useAuth();
  const todayIso = useMemo(() => getTodayIso(), []);
  const overviewState = useAsyncState(null);
  const [lastUpdated, setLastUpdated] = useState('');

  const loadPatientOverview = useCallback(
    (signal) => {
      if (!isAuthenticated || !user?.patient_id) return;
      const reqConfig = signal ? { signal } : {};
      overviewState
        .run(async () => {
          const [appointments, departments, doctors] = await Promise.all([
            patientService.getAppointmentHistory(user.patient_id, reqConfig),
            discoveryService.getActiveDepartments({ activeOnly: false, signal }),
            discoveryService.getActiveDoctors({ activeOnly: false, signal }),
          ]);

          const apptList = Array.isArray(appointments) ? appointments : [];
          const activeStatuses = new Set([
            'BOOKED',
            'CONFIRMED',
            'CHECKED_IN',
            'IN_CONSULTATION',
          ]);

          const upcomingCandidates = apptList
            .filter(
              (a) =>
                activeStatuses.has(a.status) &&
                (a.appointment_date >= todayIso ||
                  a.status === 'CHECKED_IN' ||
                  a.status === 'IN_CONSULTATION')
            )
            .sort((a, b) => {
              const dateCmp = String(a.appointment_date).localeCompare(String(b.appointment_date));
              if (dateCmp !== 0) return dateCmp;
              return String(a.slot_time || '').localeCompare(String(b.slot_time || ''));
            });

          const nextAppointment = upcomingCandidates[0] || null;
          let liveToken = null;
          let waitingDetail = null;
          let scheduleNotifications = [];

          if (nextAppointment) {
            const detailPromises = [];
            if (nextAppointment.token_id) {
              detailPromises.push(
                appointmentService
                  .getToken(nextAppointment.token_id, reqConfig)
                  .catch(() => null),
                appointmentService
                  .getTokenWaitingTime(nextAppointment.token_id, reqConfig)
                  .catch(() => null)
              );
            } else {
              detailPromises.push(Promise.resolve(null), Promise.resolve(null));
            }
            detailPromises.push(
              appointmentService
                .getAppointmentNotifications(nextAppointment.appointment_id, reqConfig)
                .catch(() => [])
            );

            const [tokRes, waitRes, notifRes] = await Promise.all(detailPromises);
            liveToken = tokRes;
            waitingDetail = waitRes;
            scheduleNotifications = (Array.isArray(notifRes) ? notifRes : []).filter((n) =>
              ['RESCHEDULE', 'SCHEDULE', 'DELAY'].some((kw) =>
                String(n.event_type || '').toUpperCase().includes(kw)
              )
            );
          }

          setLastUpdated(new Date().toISOString());
          return {
            appointments: apptList,
            departments: Array.isArray(departments) ? departments : [],
            doctors: Array.isArray(doctors) ? doctors : [],
            nextAppointment,
            liveToken,
            waitingDetail,
            scheduleNotifications,
          };
        })
        .catch(() => {});
    },
    [isAuthenticated, user?.patient_id, overviewState.run, todayIso]
  );

  useEffect(() => {
    if (!isAuthenticated || !user?.patient_id) return undefined;
    const controller = new AbortController();
    loadPatientOverview(controller.signal);
    return () => controller.abort();
  }, [isAuthenticated, user?.patient_id, loadPatientOverview]);

  if (initializing) {
    return <OverviewSkeleton />;
  }

  if (!isAuthenticated || !user) {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Patient Care Portal
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                  <Calendar className="h-3.5 w-3.5 text-slate-500" />
                  {formatDisplayDate(todayIso)}
                </span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Manage Your Outpatient Visits Easily
              </h1>
              <p className="max-w-2xl text-sm text-slate-600 sm:text-base">
                Sign in to view your next appointment, check live OPD waiting estimates, or book a
                consultation with a hospital specialist.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
              >
                <LogIn className="h-4 w-4" />
                Sign In
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-5 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-100"
              >
                <UserPlus className="h-4 w-4" />
                Create Account
              </Link>
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          {guestHighlights.map(({ title, description, icon: Icon }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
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

  if (overviewState.loading && !overviewState.data) {
    return <OverviewSkeleton />;
  }

  const data = overviewState.data;
  const appointments = data?.appointments || [];
  const departmentMap = new Map((data?.departments || []).map((d) => [d.department_id, d]));
  const doctorMap = new Map((data?.doctors || []).map((d) => [d.doctor_id, d]));

  const upcomingCount = appointments.filter((a) =>
    ['BOOKED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION'].includes(a.status)
  ).length;
  const completedCount = appointments.filter((a) => a.status === 'COMPLETED').length;
  const cancelledCount = appointments.filter((a) => a.status === 'CANCELLED').length;
  const recentRescheduled = appointments.find((a) => a.status === 'RESCHEDULED') || null;

  const nextAppt = data?.nextAppointment || null;
  const nextDoctor = nextAppt ? doctorMap.get(nextAppt.doctor_id) : null;
  const nextDepartment = nextAppt ? departmentMap.get(nextAppt.department_id) : null;
  const liveToken = data?.liveToken || null;
  const waitingDetail = data?.waitingDetail || null;
  const scheduleNotifications = data?.scheduleNotifications || [];

  const isCheckedInOrActive =
    nextAppt &&
    (['CHECKED_IN', 'IN_CONSULTATION'].includes(nextAppt.status) ||
      Boolean(liveToken?.arrived_at) ||
      ['CALLED', 'IN_CONSULTATION'].includes(liveToken?.status));

  const nextStatusBadge = nextAppt
    ? getPatientStatusBadge(nextAppt.status, liveToken?.status)
    : null;

  return (
    <div className="space-y-6">
      {/* Personalized Welcome */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Patient Overview
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                {formatDisplayDate(todayIso)}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Welcome back, {user.full_name}
            </h1>
            <p className="text-sm text-slate-600">
              Here is your upcoming outpatient visit, live queue wait details, and quick care
              actions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {lastUpdated && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                Updated {formatTimeStamp(lastUpdated)}
              </span>
            )}
            <button
              type="button"
              onClick={() => loadPatientOverview()}
              disabled={overviewState.loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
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
        <ErrorBanner message={overviewState.error} onRetry={() => loadPatientOverview()} />
      )}

      {data && (
        <>
          {/* Patient Summary Cards */}
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Upcoming Appointments</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <CalendarCheck className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{upcomingCount}</p>
              <p className="mt-1 text-xs text-slate-500">
                {upcomingCount > 0 ? 'Scheduled or active today' : 'No active visits booked'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Completed Visits</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{completedCount}</p>
              <p className="mt-1 text-xs text-slate-500">Consultations completed</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Cancelled Appointments</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <History className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{cancelledCount}</p>
              <p className="mt-1 text-xs text-slate-500">
                {cancelledCount > 0 ? 'Previous cancelled bookings' : 'None cancelled'}
              </p>
            </div>
          </section>

          {/* Main Grid: Next Appointment + Quick Actions */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Next Appointment & Live Waiting Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Calendar className="h-4 w-4 text-teal-600" />
                  Your Next Appointment
                </h2>
                {nextStatusBadge && (
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${nextStatusBadge.classes}`}
                  >
                    {nextStatusBadge.label}
                  </span>
                )}
              </div>

              {!nextAppt ? (
                <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-7 text-center">
                  <p className="text-sm font-semibold text-slate-800">
                    You don&apos;t have any upcoming appointments.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Choose a department and available doctor slot whenever you are ready to book.
                  </p>
                  <Link
                    to="/book"
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-teal-700"
                  >
                    <CalendarPlus className="h-4 w-4" />
                    Book Appointment
                  </Link>
                </div>
              ) : (
                <div className="mt-5 space-y-5">
                  <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-500">Doctor &amp; Specialty</p>
                      <p className="text-base font-bold text-slate-900">
                        {nextDoctor?.full_name || nextAppt.doctor_id}
                      </p>
                      <p className="text-xs text-slate-600">
                        {nextDoctor?.specialization || 'Outpatient Consultation'}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-500">Department</p>
                      <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <Building2 className="h-4 w-4 text-teal-600" />
                        {nextDepartment?.name || nextAppt.department_id}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-500">Date &amp; Time</p>
                      <p className="text-sm font-semibold text-slate-900">
                        {formatDisplayDate(nextAppt.appointment_date)} •{' '}
                        {nextAppt.slot_time || 'Walk-In'}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-500">OPD Token</p>
                      <p className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-teal-800">
                        <Ticket className="h-4 w-4 text-teal-600" />
                        {liveToken?.token_code || nextAppt.token_code || 'Pending token'}
                      </p>
                    </div>
                  </div>

                  {/* Live Waiting Info when checked in / active, or honest estimate preview */}
                  {isCheckedInOrActive && waitingDetail ? (
                    <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-teal-900">
                          <Hourglass className="h-4 w-4 text-teal-700" />
                          Live Queue Status
                        </span>
                        <button
                          type="button"
                          onClick={() => loadPatientOverview()}
                          className="text-xs font-semibold text-teal-800 hover:underline"
                        >
                          Refresh wait time
                        </button>
                      </div>

                      <div className="grid gap-3 pt-1 sm:grid-cols-3">
                        <div>
                          <p className="text-xs text-teal-800">Queue Position</p>
                          <p className="text-lg font-bold text-teal-950">
                            {waitingDetail.queue_position > 0
                              ? `#${waitingDetail.queue_position}`
                              : liveToken?.status === 'IN_CONSULTATION'
                              ? 'In Consultation'
                              : 'Active'}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-teal-800">Estimated Wait</p>
                          <p className="text-lg font-bold text-teal-950">
                            ~{waitingDetail.estimated_wait_minutes} min
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-teal-800">Doctor Status</p>
                          <p className="text-sm font-semibold text-teal-950">
                            {waitingDetail.doctor_availability}
                          </p>
                        </div>
                      </div>

                      {waitingDetail.delay_offset_min > 0 && (
                        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                          <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
                          <span>
                            Doctor delay reported: approximately +{waitingDetail.delay_offset_min}{' '}
                            minutes added to current estimate.
                          </span>
                        </div>
                      )}

                      <p className="text-[11px] text-teal-800">{waitingDetail.disclaimer}</p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                      {waitingDetail ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            Current estimated wait once checked in:{' '}
                            <strong className="text-slate-900">
                              ~{waitingDetail.estimated_wait_minutes} min
                            </strong>
                            {waitingDetail.delay_offset_min > 0
                              ? ` (includes +${waitingDetail.delay_offset_min} min doctor delay)`
                              : ''}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Live queue position updates after hospital arrival check-in.
                          </span>
                        </div>
                      ) : (
                        <span>
                          Live queue position and waiting estimates will appear here once your
                          hospital arrival check-in is completed.
                        </span>
                      )}
                    </div>
                  )}

                  {/* Schedule Change Info when applicable */}
                  {(nextAppt.status === 'RESCHEDULED' ||
                    scheduleNotifications.length > 0 ||
                    recentRescheduled) && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1">
                      <p className="font-semibold flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4 text-amber-700" />
                        Schedule Update
                      </p>
                      {scheduleNotifications.length > 0 ? (
                        scheduleNotifications.slice(0, 2).map((n) => (
                          <p key={n.notification_id}>
                            {n.subject} ({n.status})
                          </p>
                        ))
                      ) : (
                        <p>
                          A previous appointment was rescheduled to match updated doctor
                          availability. Please review your Appointment History for full details.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Quick Actions */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900">Quick Actions</h2>
              <p className="text-xs text-slate-500">
                Jump directly to booking, past consultations, or your patient details.
              </p>

              <div className="space-y-2.5">
                <Link
                  to="/book"
                  className="flex items-center justify-between rounded-xl bg-teal-600 px-4 py-3 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  <span className="inline-flex items-center gap-2">
                    <CalendarPlus className="h-4 w-4" />
                    Book an Appointment
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <Link
                  to="/dashboard#history"
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  <span className="inline-flex items-center gap-2">
                    <History className="h-4 w-4 text-teal-600" />
                    View Appointment History
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                </Link>

                <Link
                  to="/dashboard#profile"
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  <span className="inline-flex items-center gap-2">
                    <User className="h-4 w-4 text-teal-600" />
                    View My Profile
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                </Link>

                <Link
                  to="/discover"
                  className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs font-semibold text-teal-900 hover:bg-teal-100"
                >
                  <span className="inline-flex items-center gap-2">
                    <Stethoscope className="h-4 w-4 text-teal-700" />
                    Browse Departments &amp; Doctors
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
