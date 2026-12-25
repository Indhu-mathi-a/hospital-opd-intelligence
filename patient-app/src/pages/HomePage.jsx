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
import { HospitalSketchIllustration } from '../components/HospitalSketchIllustration';
import { PatientFlowStepper } from '../components/PatientFlowStepper';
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
      {/* Calm Senior-Friendly Hero with Animated Hospital Illustration */}
      <section className="relative overflow-hidden rounded-3xl border-2 border-slate-200 bg-gradient-to-b from-white via-[#f7fafe] to-[#eef4fc] p-4 shadow-xs sm:px-7 sm:py-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch lg:gap-x-7 lg:gap-y-3.5">
          {/* Hero Sketch Illustration (1st on mobile, top-right on desktop) */}
          <div className="order-1 min-w-0 md:mx-auto md:w-full md:max-w-lg lg:order-none lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:max-w-none">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white px-2.5 pt-2.5 pb-1 shadow-xs">
              <HospitalSketchIllustration className="mx-auto w-full" />
            </div>
          </div>

          {/* Hero Left Content (2nd on mobile, left column on desktop) */}
          <div className="order-2 flex min-w-0 flex-col justify-between gap-5 lg:order-none lg:col-span-7 lg:col-start-1 lg:row-start-1 lg:row-span-2">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-start sm:gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1b3687]/20 bg-white px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#1b3687]">
                  {isAuthenticated && user ? (
                    <>
                      <ShieldCheck className="h-4 w-4 text-[#1b3687]" />
                      City Care Patient Care
                    </>
                  ) : (
                    'City Care Hospital OPD'
                  )}
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                  <Clock className="h-4 w-4 text-[#1b3687]" />
                  {formatDisplayDate(todayIso)}
                </span>
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-4xl sm:leading-[1.15]">
                {isAuthenticated && user
                  ? `Welcome back, ${user.full_name}.`
                  : 'Book Your Doctor Visit Easily at City Care Hospital.'}
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-700">
                {isAuthenticated
                  ? 'View your upcoming OPD visit, check your token number, or book a new appointment in a few clear taps.'
                  : 'Pick a medical department, choose a comfortable date and time slot, and get your OPD token before visiting the hospital.'}
              </p>

              {/* Primary Accessible CTA Buttons */}
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/book"
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-[#77e58c] px-6 py-2.5 text-base font-bold text-[#0b2347] shadow-sm transition-colors hover:bg-[#5fd877]"
                >
                  <CalendarPlus className="h-5 w-5" />
                  Book an Appointment
                </Link>
                <Link
                  to={isAuthenticated ? '/dashboard' : '/login'}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full border-2 border-[#1b3687] bg-white px-5 py-2.5 text-base font-bold text-[#1b3687] transition-colors hover:bg-[#eff4fb]"
                >
                  {isAuthenticated ? (
                    <>
                      <History className="h-5 w-5" />
                      My Appointments
                    </>
                  ) : (
                    <>
                      <LogIn className="h-5 w-5" />
                      Patient Sign In
                    </>
                  )}
                </Link>
              </div>

              {/* Clear High-Contrast Search Bar */}
              <form
                onSubmit={handleHeroSearch}
                className="flex flex-col gap-2 rounded-2xl border-2 border-slate-300 bg-white p-1.5 shadow-2xs sm:flex-row sm:items-center"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={heroQuery}
                    onChange={(e) => setHeroQuery(e.target.value)}
                    placeholder="Type doctor name or clinic (e.g. Cardiology)..."
                    className="min-h-[44px] w-full rounded-xl py-2 pl-11 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#1b3687] px-6 py-2 text-sm font-bold text-white transition-colors hover:bg-[#142a6b]"
                >
                  Search Doctor
                </button>
              </form>

              {/* Active Department Pills */}
              {activeDepartments.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-bold text-slate-700">Clinics:</span>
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
                      className="rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-[#1b3687] transition-colors hover:border-[#1b3687]"
                    >
                      {dept.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Patient Care Highlights Strip filling left column cleanly */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-2xs">
                <div className="flex items-center gap-2 text-[#1b3687]">
                  <CalendarCheck className="h-4 w-4 shrink-0" />
                  <p className="text-xs font-extrabold uppercase tracking-wide">Real OPD Slots</p>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Live doctor shifts &amp; holiday schedules verified before booking.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-2xs">
                <div className="flex items-center gap-2 text-[#1b3687]">
                  <Ticket className="h-4 w-4 shrink-0" />
                  <p className="text-xs font-extrabold uppercase tracking-wide">Token &amp; Wait</p>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Follow your live OPD queue position &amp; wait estimate.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-2xs">
                <div className="flex items-center gap-2 text-[#1b3687]">
                  <Mail className="h-4 w-4 shrink-0" />
                  <p className="text-xs font-extrabold uppercase tracking-wide">Email Alerts</p>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Instant confirmation &amp; doctor schedule updates by email.
                </p>
              </div>
            </div>
          </div>

          {/* Quick Actions Card (3rd on mobile, bottom-right on desktop) */}
          <div className="order-3 min-w-0 lg:order-none lg:col-span-5 lg:col-start-8 lg:row-start-2 lg:self-end">
            <div className="rounded-2xl border-2 border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#1b3687]">Quick Patient Actions</h2>
                <span className="rounded-full bg-[#eaf8ee] px-3 py-0.5 text-xs font-bold text-[#14532d]">
                  Easy Access
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 md:grid-cols-3 lg:grid-cols-1">
                <Link
                  to="/book"
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#f8fafc] p-2.5 transition-colors hover:border-[#1b3687]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687]">
                      <CalendarPlus className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#1b3687]">
                        Book an Appointment
                      </p>
                      <p className="truncate text-xs text-slate-600">
                        Pick a doctor, date &amp; time slot
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#1b3687]" />
                </Link>

                <Link
                  to={isAuthenticated ? '/dashboard' : '/register'}
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#f8fafc] p-2.5 transition-colors hover:border-[#1b3687]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e8eef8] text-[#1b3687]">
                      <User className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#1b3687]">
                        {isAuthenticated ? 'My Visits & Token' : 'New Patient Sign Up'}
                      </p>
                      <p className="truncate text-xs text-slate-600">
                        {isAuthenticated
                          ? 'View token number & waiting time'
                          : 'Create your City Care profile'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#1b3687]" />
                </Link>

                <Link
                  to="/discover"
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#f8fafc] p-2.5 transition-colors hover:border-[#1b3687]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687]">
                      <Stethoscope className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#1b3687]">
                        View All Doctors
                      </p>
                      <p className="truncate text-xs text-slate-600">
                        {activeDoctors.length} doctor(s) in {activeDepartments.length} clinic(s)
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#1b3687]" />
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
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs">
                      <div className="flex items-start justify-between gap-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                        <span>Upcoming Appointments</span>
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687]">
                          <CalendarCheck className="h-4 w-4" />
                        </span>
                      </div>
                      <p className="mt-3 text-3xl font-extrabold text-[#1b3687]">{upcomingCount}</p>
                      <p className="mt-1 text-xs text-slate-600">
                        {upcomingCount > 0 ? 'Scheduled or active visits' : 'No active visits booked'}
                      </p>
                    </div>

                    <div className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs">
                      <div className="flex items-start justify-between gap-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                        <span>Completed Visits</span>
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#14532d]">
                          <CheckCircle2 className="h-4 w-4" />
                        </span>
                      </div>
                      <p className="mt-3 text-3xl font-extrabold text-[#1b3687]">{completedCount}</p>
                      <p className="mt-1 text-xs text-slate-600">Consultations completed</p>
                    </div>

                    <div className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs">
                      <div className="flex items-start justify-between gap-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                        <span>Cancelled Appointments</span>
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e8eef8] text-[#1b3687]">
                          <History className="h-4 w-4" />
                        </span>
                      </div>
                      <p className="mt-3 text-3xl font-extrabold text-[#1b3687]">{cancelledCount}</p>
                      <p className="mt-1 text-xs text-slate-600">
                        {cancelledCount > 0 ? 'Previous cancelled bookings' : 'None cancelled'}
                      </p>
                    </div>
                  </div>

                  {/* Next Appointment + Live Queue */}
                  <div className="rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#1b3687]">
                        <Calendar className="h-5 w-5" />
                        Your Next Appointment
                      </h3>
                      {nextStatusBadge && (
                        <span
                          className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-bold ${nextStatusBadge.classes}`}
                        >
                          {nextStatusBadge.label}
                        </span>
                      )}
                    </div>

                    {!nextAppt ? (
                      <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-[#f8fafc] p-7 text-center">
                        <p className="text-base font-bold text-[#1b3687]">
                          You don&apos;t have any upcoming appointments.
                        </p>
                        <p className="mt-1 text-sm text-slate-600">
                          Pick an active department and doctor consultation slot whenever you are ready.
                        </p>
                        <Link
                          to="/book"
                          className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#77e58c] px-6 py-2.5 text-sm font-bold text-[#0b2347] hover:bg-[#5fd877]"
                        >
                          <CalendarPlus className="h-4 w-4" />
                          Book Appointment
                        </Link>
                      </div>
                    ) : (
                      <div className="mt-5 space-y-4">
                        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-[#f8fafc] p-4 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="min-w-0 space-y-1">
                            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                              Doctor &amp; Specialty
                            </p>
                            <p className="truncate text-sm font-bold text-[#1b3687]">
                              {nextDoctor?.full_name || nextAppt.doctor_id}
                            </p>
                            <p className="truncate text-xs text-slate-600">
                              {nextDoctor?.specialization || 'Outpatient Consultation'}
                            </p>
                          </div>

                          <div className="min-w-0 space-y-1">
                            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                              Department
                            </p>
                            <p className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                              <Building2 className="h-4 w-4 shrink-0 text-[#1b3687]" />
                              <span className="truncate">
                                {nextDepartment?.name || nextAppt.department_id}
                              </span>
                            </p>
                          </div>

                          <div className="min-w-0 space-y-1">
                            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                              Date &amp; Time
                            </p>
                            <p className="text-sm font-bold text-slate-900">
                              {formatDisplayDate(nextAppt.appointment_date)}
                            </p>
                            <p className="text-xs text-slate-600">
                              Slot: {nextAppt.slot_time || 'Walk-In'}
                            </p>
                          </div>

                          <div className="min-w-0 space-y-1">
                            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                              OPD Token
                            </p>
                            <p className="inline-flex items-center gap-1.5 font-mono text-base font-extrabold text-[#1b3687]">
                              <Ticket className="h-4 w-4 shrink-0 text-[#1b3687]" />
                              {liveToken?.token_code || nextAppt.token_code || 'Pending token'}
                            </p>
                          </div>
                        </div>

                        {isCheckedInOrActive && waitingDetail ? (
                          <div className="space-y-2 rounded-2xl border border-[#86df9b] bg-[#eaf8ee]/60 p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#1b3687]">
                                <Hourglass className="h-4 w-4 text-[#1b3687]" />
                                Live Queue &amp; Waiting Time
                              </span>
                              <button
                                type="button"
                                onClick={() => loadPatientData()}
                                className="text-xs font-bold text-[#1b3687] hover:underline"
                              >
                                Refresh wait time
                              </button>
                            </div>
                            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
                              <div className="min-w-0">
                                <p className="text-xs text-slate-600">Queue Position</p>
                                <p className="text-lg font-extrabold text-[#1b3687]">
                                  {waitingDetail.queue_position > 0
                                    ? `#${waitingDetail.queue_position}`
                                    : liveToken?.status === 'IN_CONSULTATION'
                                      ? 'In Consultation'
                                      : 'Active'}
                                </p>
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs text-slate-600">Estimated Wait</p>
                                <p className="text-lg font-extrabold text-[#1b3687]">
                                  ~{waitingDetail.estimated_wait_minutes} min
                                </p>
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs text-slate-600">Doctor Status</p>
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

      {/* Active Doctors & Departments Showcase */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#1b3687]">
              Our Doctors &amp; Clinics
            </p>
            <h2 className="text-xl font-extrabold tracking-tight text-[#1b3687] sm:text-2xl">
              Available Doctors at City Care Hospital
            </h2>
            <p className="text-sm text-slate-600">
              Select a doctor below to check open dates and book your visit.
            </p>
          </div>
          <Link
            to="/discover"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1b3687] hover:underline"
          >
            See all doctors <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {directoryState.loading && activeDoctors.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 animate-pulse">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="h-36 rounded-2xl border border-slate-200 bg-white p-5" />
            ))}
          </div>
        ) : activeDoctors.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
            No doctors are currently listed. Please check back shortly.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeDoctors.slice(0, 6).map((doc) => {
              const dept = activeDeptMap.get(doc.department_id);
              return (
                <div
                  key={doc.doctor_id}
                  className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs transition hover:border-[#1b3687]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center rounded-full bg-[#eaf8ee] px-3 py-1 text-xs font-bold text-[#1b3687]">
                        {dept?.name || 'OPD Clinic'}
                      </span>
                      <AvailabilityBadge status={doc.availability_status} />
                    </div>
                    <h3 className="mt-3 text-lg font-bold text-[#1b3687]">{doc.full_name}</h3>
                    <p className="mt-0.5 text-sm text-slate-700">{doc.specialization}</p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-sm">
                    <span className="text-slate-600">
                      {doc.consultation_duration_min} min visit
                    </span>
                    <Link
                      to={isAuthenticated ? `/book/${doc.doctor_id}` : '/login'}
                      state={
                        isAuthenticated
                          ? undefined
                          : { from: { pathname: `/book/${doc.doctor_id}` } }
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#eaf8ee] px-3.5 py-1.5 text-sm font-bold text-[#1b3687] hover:bg-[#d5f3de]"
                    >
                      Book Visit <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Calm Help & Account Access Bar */}
      <section className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2">
            <h2 className="text-lg font-extrabold tracking-tight text-[#1b3687]">
              Clear Scheduling &amp; Waiting Time Updates
            </h2>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1b3687]" />
                Real doctor timings
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1b3687]" />
                Live waiting estimates
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1b3687]" />
                Email confirmation
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {isAuthenticated ? (
              <>
                <Link
                  to="/book"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#77e58c] px-5 py-2.5 text-sm font-bold text-[#0b2347] hover:bg-[#5fd877]"
                >
                  <CalendarPlus className="h-4 w-4" />
                  Book Appointment
                </Link>
                <Link
                  to="/dashboard#history"
                  className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border-2 border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-[#1b3687] hover:border-[#1b3687]"
                >
                  <Mail className="h-4 w-4" />
                  My Visits
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#77e58c] px-5 py-2.5 text-sm font-bold text-[#0b2347] hover:bg-[#5fd877]"
                >
                  <LogIn className="h-4 w-4" />
                  Patient Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border-2 border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-[#1b3687] hover:border-[#1b3687]"
                >
                  Create Account
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Optional Lower Guide Flow for New or Senior Patients */}
      <PatientFlowStepper currentStep={isAuthenticated ? 2 : 1} />
    </div>
  );
}
