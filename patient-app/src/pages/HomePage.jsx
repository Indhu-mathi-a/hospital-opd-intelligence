import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  ChevronRight,
  Clock,
  History,
  Hourglass,
  LogIn,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  Stethoscope,
  Ticket,
  User,
  UserPlus,
} from 'lucide-react';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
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
      <div className="h-56 rounded-3xl border border-blue-100 bg-white p-6" />
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="h-28 rounded-2xl border border-slate-200 bg-white p-4" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="h-64 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2" />
        <div className="h-64 rounded-2xl border border-slate-200 bg-white p-6" />
      </div>
    </div>
  );
}

const HELP_TASKS = [
  {
    title: 'Book an OPD appointment',
    description: 'Choose an active department, doctor, and available slot.',
    to: '/book',
    icon: CalendarPlus,
  },
  {
    title: 'Register for OPD',
    description: 'New patient registration and secure account setup.',
    to: '/register',
    icon: UserPlus,
  },
  {
    title: 'Check doctor schedules',
    description: 'View live recurring shifts, breaks, and consultation times.',
    to: '/discover',
    icon: Clock,
  },
  {
    title: 'Find a department',
    description: 'Browse clinical specialties available in the hospital.',
    to: '/discover',
    icon: Building2,
  },
  {
    title: 'Track waiting times',
    description: 'See live queue position and estimated wait after check-in.',
    to: '/dashboard',
    icon: Hourglass,
  },
  {
    title: 'Open patient dashboard',
    description: 'View your profile, tokens, and appointment history.',
    to: '/dashboard',
    icon: User,
  },
];

const SYSTEM_PILLARS = [
  {
    code: 'OPD',
    title: 'Appointments',
    description: 'Slot-validated booking connected directly to real doctor shifts and breaks.',
    linkText: 'Book appointment',
    to: '/book',
  },
  {
    code: 'TK',
    title: 'Live Queue Tokens',
    description: 'Unique token assignment and arrival check-in tracking for every OPD visit.',
    linkText: 'Open dashboard',
    to: '/dashboard',
  },
  {
    code: 'WT',
    title: 'Waiting Estimates',
    description: 'Dynamic estimates based on queue position, duration, and active doctor delays.',
    linkText: 'Explore doctors',
    to: '/discover',
  },
  {
    code: 'EM',
    title: 'Email Updates',
    description: 'Confirmation, check-in, and schedule change updates delivered via Gmail SMTP.',
    linkText: 'View history',
    to: '/dashboard#history',
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const { isAuthenticated, user, initializing } = useAuth();
  const todayIso = useMemo(() => getTodayIso(), []);
  const [heroQuery, setHeroQuery] = useState('');
  const [lastUpdated, setLastUpdated] = useState('');

  const directoryState = useAsyncState({ departments: [], doctors: [] });
  const patientState = useAsyncState(null);

  const loadDirectory = useCallback(
    (signal) => {
      directoryState
        .run(async () => {
          const [departments, doctors] = await Promise.all([
            discoveryService.getActiveDepartments({ activeOnly: true, signal }),
            discoveryService.getActiveDoctors({ activeOnly: true, signal }),
          ]);
          return {
            departments: Array.isArray(departments) ? departments : [],
            doctors: Array.isArray(doctors) ? doctors : [],
          };
        })
        .catch(() => { });
    },
    [directoryState.run]
  );

  const loadPatientData = useCallback(
    (signal) => {
      if (!isAuthenticated || !user?.patient_id) return;
      const reqConfig = signal ? { signal } : {};
      patientState
        .run(async () => {
          const [appointments, allDepts, allDocs] = await Promise.all([
            patientService.getAppointmentHistory(user.patient_id, reqConfig),
            discoveryService.getActiveDepartments({ activeOnly: false, signal }).catch(() => []),
            discoveryService.getActiveDoctors({ activeOnly: false, signal }).catch(() => []),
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
            const [tokRes, waitRes, notifRes] = await Promise.all([
              nextAppointment.token_id
                ? appointmentService.getToken(nextAppointment.token_id, reqConfig).catch(() => null)
                : Promise.resolve(null),
              nextAppointment.token_id
                ? appointmentService
                  .getTokenWaitingTime(nextAppointment.token_id, reqConfig)
                  .catch(() => null)
                : Promise.resolve(null),
              appointmentService
                .getAppointmentNotifications(nextAppointment.appointment_id, reqConfig)
                .catch(() => []),
            ]);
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
            allDepts: Array.isArray(allDepts) ? allDepts : [],
            allDocs: Array.isArray(allDocs) ? allDocs : [],
            nextAppointment,
            liveToken,
            waitingDetail,
            scheduleNotifications,
          };
        })
        .catch(() => { });
    },
    [isAuthenticated, user?.patient_id, patientState.run, todayIso]
  );

  useEffect(() => {
    if (initializing || (isAuthenticated && user?.patient_id)) return undefined;
    const controller = new AbortController();
    loadDirectory(controller.signal);
    return () => controller.abort();
  }, [initializing, isAuthenticated, user?.patient_id, loadDirectory]);

  useEffect(() => {
    if (!isAuthenticated || !user?.patient_id) return undefined;
    const controller = new AbortController();
    loadPatientData(controller.signal);
    return () => controller.abort();
  }, [isAuthenticated, user?.patient_id, loadPatientData]);

  const handleHeroSearch = (e) => {
    e.preventDefault();
    const trimmed = heroQuery.trim();
    const searchStr = trimmed ? `?q=${encodeURIComponent(trimmed)}` : '';
    if (!isAuthenticated) {
      navigate('/login', {
        state: { from: { pathname: '/discover', search: searchStr } },
      });
      return;
    }
    navigate(`/discover${searchStr}`);
  };

  if (initializing) {
    return <OverviewSkeleton />;
  }

  const pData = patientState.data;
  const activeDepartments = pData?.allDepts
    ? pData.allDepts.filter((d) => d.is_active)
    : directoryState.data?.departments || [];
  const activeDoctors = pData?.allDocs
    ? pData.allDocs.filter((d) => d.is_active)
    : directoryState.data?.doctors || [];
  const activeDeptMap = new Map(activeDepartments.map((d) => [d.department_id, d]));

  const appointments = pData?.appointments || [];
  const fullDeptMap = new Map((pData?.allDepts || activeDepartments).map((d) => [d.department_id, d]));
  const fullDocMap = new Map((pData?.allDocs || activeDoctors).map((d) => [d.doctor_id, d]));

  const upcomingCount = appointments.filter((a) =>
    ['BOOKED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION'].includes(a.status)
  ).length;
  const completedCount = appointments.filter((a) => a.status === 'COMPLETED').length;
  const cancelledCount = appointments.filter((a) => a.status === 'CANCELLED').length;
  const recentRescheduled = appointments.find((a) => a.status === 'RESCHEDULED') || null;

  const nextAppt = pData?.nextAppointment || null;
  const nextDoctor = nextAppt ? fullDocMap.get(nextAppt.doctor_id) : null;
  const nextDepartment = nextAppt ? fullDeptMap.get(nextAppt.department_id) : null;
  const liveToken = pData?.liveToken || null;
  const waitingDetail = pData?.waitingDetail || null;
  const scheduleNotifications = pData?.scheduleNotifications || [];
  const isCheckedInOrActive =
    nextAppt &&
    (['CHECKED_IN', 'IN_CONSULTATION'].includes(nextAppt.status) ||
      Boolean(liveToken?.arrived_at) ||
      ['CALLED', 'IN_CONSULTATION'].includes(liveToken?.status));
  const nextStatusBadge = nextAppt
    ? getPatientStatusBadge(nextAppt.status, liveToken?.status)
    : null;

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Editorial 2-Column Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-blue-100/90 bg-gradient-to-br from-[#eaf2ff] via-[#f5f9ff] to-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_16px_38px_-14px_rgba(37,99,235,0.14)] sm:p-9 lg:p-11">
        <div className="grid items-center gap-7 lg:grid-cols-12 lg:gap-9">
          {/* Hero Left */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-white/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-blue-800 shadow-2xs">
                {isAuthenticated && user ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                    Patient Care Session
                  </>
                ) : (
                  'Outpatient OPD Guidance'
                )}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/70 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                <Clock className="h-3 w-3 text-blue-600" />
                {formatDisplayDate(todayIso)}
              </span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-[-0.02em] text-slate-900 sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
              {isAuthenticated && user
                ? `Welcome back, ${user.full_name}.`
                : 'Navigate hospital OPD services with confidence.'}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
              {isAuthenticated
                ? 'View your next OPD visit, real-time waiting estimates, and active hospital departments in one place.'
                : 'Check live department availability, book outpatient consultation slots, and track your OPD token and estimated wait time.'}
            </p>

            {/* Search Bar */}
            <form
              onSubmit={handleHeroSearch}
              className="flex flex-col gap-2 rounded-2xl border border-blue-100 bg-white p-1.5 shadow-sm sm:flex-row sm:items-center"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder="Search department, specialty, or doctor..."
                  className="w-full rounded-xl py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center rounded-xl bg-gradient-to-b from-blue-600 to-blue-700 px-5 py-2.5 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 transition-all hover:from-blue-500 hover:to-blue-700"
              >
                Search
              </button>
            </form>

            {/* Live Active Department Chips (from Google Sheets only) */}
            {activeDepartments.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-slate-500">Departments:</span>
                {activeDepartments.slice(0, 4).map((dept) => (
                  <Link
                    key={dept.department_id}
                    to={
                      isAuthenticated
                        ? `/discover?department=${dept.department_id}`
                        : '/login'
                    }
                    state={
                      isAuthenticated
                        ? undefined
                        : {
                          from: {
                            pathname: '/discover',
                            search: `?department=${dept.department_id}`,
                          },
                        }
                    }
                    className="rounded-lg border border-blue-100 bg-white px-2.5 py-1 font-medium text-slate-700 shadow-2xs transition-colors hover:border-blue-300 hover:text-blue-700"
                  >
                    {dept.name}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Hero Right Floating Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-blue-100/90 bg-white/95 p-4 shadow-[0_8px_28px_-8px_rgba(37,99,235,0.14)] sm:p-5">
              <div className="mb-3.5 flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">Find the right patient service</h2>
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  Live data
                </span>
              </div>

              <div className="space-y-2.5">
                <Link
                  to="/book"
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 transition-all hover:border-blue-300 hover:bg-blue-50/60"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
                      <CalendarPlus className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">OPD appointments</p>
                      <p className="truncate text-[11px] text-slate-500">
                        Online slot booking &amp; token generation
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
                </Link>

                <Link
                  to={isAuthenticated ? '/dashboard' : '/register'}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 transition-all hover:border-blue-300 hover:bg-blue-50/60"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
                      <User className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">
                        {isAuthenticated ? 'Patient dashboard' : 'OPD registration'}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {isAuthenticated
                          ? 'Profile, history & appointment status'
                          : 'New & returning patient accounts'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
                </Link>

                <Link
                  to="/discover"
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 transition-all hover:border-blue-300 hover:bg-blue-50/60"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
                      <Stethoscope className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">
                        Doctor schedules &amp; wait estimates
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {activeDoctors.length} active specialist(s) across {activeDepartments.length}{' '}
                        dept(s)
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

      {/* AUTHENTICATED PATIENT OVERVIEW SECTION (Summary + Next Appointment + Live Queue) */}
      {isAuthenticated && user && (
        <section className="space-y-6">
          {patientState.loading && !pData ? (
            <OverviewSkeleton />
          ) : (
            <>
              {patientState.error && (
                <ErrorBanner
                  message={patientState.error}
                  onRetry={() => loadPatientData()}
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Your OPD Summary</h2>
                  <p className="text-xs text-slate-500">
                    Synced with your authenticated patient record.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {lastUpdated && (
                    <span className="text-xs text-slate-500">
                      Updated {formatTimeStamp(lastUpdated)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => loadPatientData()}
                    disabled={patientState.loading}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${patientState.loading ? 'animate-spin' : ''}`}
                    />
                    Refresh
                  </button>
                </div>
              </div>

              {pData && (
                <>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                        <span>Upcoming Appointments</span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                          <CalendarCheck className="h-4 w-4" />
                        </span>
                      </div>
                      <p className="mt-3 text-2xl font-bold text-slate-900">{upcomingCount}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {upcomingCount > 0 ? 'Scheduled or active visits' : 'No active visits booked'}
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
                  </div>

                  {/* Next Appointment + Live Queue */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                        <Calendar className="h-4 w-4 text-blue-600" />
                        Your Next Appointment
                      </h3>
                      {nextStatusBadge && (
                        <span
                          className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${nextStatusBadge.classes}`}
                        >
                          {nextStatusBadge.label}
                        </span>
                      )}
                    </div>

                    {!nextAppt ? (
                      <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-7 text-center">
                        <p className="text-sm font-semibold text-slate-800">
                          You don&apos;t have any upcoming appointments.
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Pick an active department and doctor consultation slot whenever you are ready.
                        </p>
                        <Link
                          to="/book"
                          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
                        >
                          <CalendarPlus className="h-4 w-4" />
                          Book Appointment
                        </Link>
                      </div>
                    ) : (
                      <div className="mt-5 space-y-4">
                        <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="space-y-1">
                            <p className="text-xs font-medium text-slate-500">Doctor &amp; Specialty</p>
                            <p className="text-sm font-bold text-slate-900">
                              {nextDoctor?.full_name || nextAppt.doctor_id}
                            </p>
                            <p className="text-xs text-slate-600">
                              {nextDoctor?.specialization || 'Outpatient Consultation'}
                            </p>
                          </div>

                          <div className="space-y-1">
                            <p className="text-xs font-medium text-slate-500">Department</p>
                            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                              <Building2 className="h-4 w-4 text-blue-600" />
                              {nextDepartment?.name || nextAppt.department_id}
                            </p>
                          </div>

                          <div className="space-y-1">
                            <p className="text-xs font-medium text-slate-500">Date &amp; Time</p>
                            <p className="text-sm font-semibold text-slate-900">
                              {formatDisplayDate(nextAppt.appointment_date)}
                            </p>
                            <p className="text-xs text-slate-600">
                              Slot: {nextAppt.slot_time || 'Walk-In'}
                            </p>
                          </div>

                          <div className="space-y-1">
                            <p className="text-xs font-medium text-slate-500">OPD Token</p>
                            <p className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-blue-700">
                              <Ticket className="h-4 w-4 text-blue-600" />
                              {liveToken?.token_code || nextAppt.token_code || 'Pending token'}
                            </p>
                          </div>
                        </div>

                        {isCheckedInOrActive && waitingDetail ? (
                          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-900">
                                <Hourglass className="h-4 w-4 text-blue-700" />
                                Live Queue &amp; Waiting Time
                              </span>
                              <button
                                type="button"
                                onClick={() => loadPatientData()}
                                className="text-xs font-semibold text-blue-700 hover:underline"
                              >
                                Refresh wait time
                              </button>
                            </div>
                            <div className="grid gap-3 pt-1 sm:grid-cols-3">
                              <div>
                                <p className="text-xs text-blue-800">Queue Position</p>
                                <p className="text-lg font-bold text-slate-900">
                                  {waitingDetail.queue_position > 0
                                    ? `#${waitingDetail.queue_position}`
                                    : liveToken?.status === 'IN_CONSULTATION'
                                      ? 'In Consultation'
                                      : 'Active'}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-blue-800">Estimated Wait</p>
                                <p className="text-lg font-bold text-slate-900">
                                  ~{waitingDetail.estimated_wait_minutes} min
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-blue-800">Doctor Status</p>
                                <p className="text-sm font-semibold text-slate-900">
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
                            <p className="text-[11px] text-blue-800">{waitingDetail.disclaimer}</p>
                          </div>
                        ) : (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                            {waitingDetail
                              ? `Estimated wait once checked in: ~${waitingDetail.estimated_wait_minutes} min${waitingDetail.delay_offset_min > 0
                                ? ` (includes +${waitingDetail.delay_offset_min} min doctor delay)`
                                : ''
                              }. Live queue position updates once hospital check-in is completed.`
                              : 'Live queue position and waiting estimates will appear here after hospital check-in.'}
                          </div>
                        )}

                        {(nextAppt.status === 'RESCHEDULED' ||
                          scheduleNotifications.length > 0 ||
                          recentRescheduled) && (
                            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1">
                              <p className="flex items-center gap-1.5 font-semibold">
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
                                  availability. Review your Appointment History for full details.
                                </p>
                              )}
                            </div>
                          )}

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                          <Link
                            to="/dashboard#history"
                            className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-blue-700"
                          >
                            <History className="h-3.5 w-3.5" />
                            Manage in Appointment History
                          </Link>
                          <Link
                            to="/book"
                            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                          >
                            Book another visit <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </section>
      )}

      {/* What do you need help with? (6-Card Task Grid) */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
            What do you need help with?
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Jump straight to booking, schedules, profiles, or live queue status.
          </p>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {HELP_TASKS.map(({ title, description, to, icon: Icon }) => (
            <Link
              key={title}
              to={to}
              className="group flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-700 transition-colors group-hover:bg-blue-600 group-hover:text-white">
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

      {/* Active Doctors & Departments Showcase (100% live Google Sheets records) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Active Hospital Doctors &amp; Departments
            </h2>
            <p className="text-xs text-slate-500">
              Real specialist profiles and availability currently configured in Google Sheets.
            </p>
          </div>
          <Link
            to="/discover"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
          >
            Browse all doctors <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {directoryState.loading && activeDoctors.length === 0 ? (
          <div className="grid gap-4 md:grid-cols-3 animate-pulse">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="h-36 rounded-2xl border border-slate-200 bg-white p-5" />
            ))}
          </div>
        ) : activeDoctors.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            No active doctors or departments are published yet. Once hospital admins add profiles,
            they will appear here automatically.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeDoctors.slice(0, 6).map((doc) => {
              const dept = activeDeptMap.get(doc.department_id);
              return (
                <div
                  key={doc.doctor_id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-blue-300"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-700">
                        {dept?.name || 'OPD Department'}
                      </span>
                      <AvailabilityBadge status={doc.availability_status} />
                    </div>
                    <h3 className="mt-3 text-base font-bold text-slate-900">{doc.full_name}</h3>
                    <p className="mt-0.5 text-xs text-slate-600">{doc.specialization}</p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                    <span className="text-slate-500">
                      {doc.consultation_duration_min} min consultation
                    </span>
                    <Link
                      to={isAuthenticated ? `/book/${doc.doctor_id}` : '/login'}
                      state={
                        isAuthenticated
                          ? undefined
                          : { from: { pathname: `/book/${doc.doctor_id}` } }
                      }
                      className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                    >
                      Book slot <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Understand Patient Systems (4-Column Cards) */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Understand OPD patient workflows
          </h2>
          <p className="text-xs text-slate-500">
            Every step from registration to consultation status in one coordinated system.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SYSTEM_PILLARS.map((item) => (
            <div
              key={item.title}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-[11px] font-bold text-white shadow-xs">
                  {item.code}
                </span>
                <h3 className="mt-4 text-sm font-bold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </div>
              <Link
                to={item.to}
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
              >
                {item.linkText} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Transparency & Account Access Bottom Band */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="grid items-center gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">
              How It Works
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Patient navigation should be transparent.
            </h2>
            <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
              Hospital OPD Intelligence connects real published doctor shifts, breaks, leave
              records, and live queue check-ins so you never rely on guesswork.
            </p>
            <ul className="space-y-2 pt-1 text-xs text-slate-700">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                Live schedule &amp; break-aware appointment slot availability
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                Honest estimated waiting times labeled clearly as estimates
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                Private patient records protected with role-based JWT authentication
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 lg:col-span-5">
            <h3 className="text-base font-bold text-slate-900">
              {isAuthenticated ? 'Quick Account Access' : 'Patient Portal Access'}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {isAuthenticated
                ? 'Jump straight to your appointment history, profile details, or book your next visit.'
                : 'Sign in with your registered patient credentials or create a new account to get started.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              {isAuthenticated ? (
                <>
                  <Link
                    to="/book"
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    Book Appointment
                  </Link>
                  <Link
                    to="/dashboard#history"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    View History
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Sign In to Portal
                  </Link>
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Create Account
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
