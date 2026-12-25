import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Calendar,
  CalendarPlus,
  LogOut,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  User,
  XCircle,
} from 'lucide-react';
import { ErrorBanner } from '../components/ErrorBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PatientFlowStepper, SeniorFlowFooter } from '../components/PatientFlowStepper';
import { useAsyncState } from '../hooks/useAsyncState';
import { useAuth } from '../hooks/useAuth';
import { appointmentService } from '../services/appointmentService';
import { discoveryService } from '../services/discoveryService';
import { patientService } from '../services/patientService';
import { getPatientStatusBadge } from '../utils/appointmentStatus';
import { extractApiError } from '../utils/errorParser';

export function DashboardPage() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const profileState = useAsyncState(null);
  const appointmentsState = useAsyncState([]);
  const [doctorLookup, setDoctorLookup] = useState({});
  const [departmentLookup, setDepartmentLookup] = useState({});
  const [confirmCancelId, setConfirmCancelId] = useState('');
  const [cancellingId, setCancellingId] = useState('');
  const [cancelError, setCancelError] = useState('');

  const loadDashboard = useCallback(
    (signal) => {
      if (!user?.patient_id) return;
      const reqConfig = signal ? { signal } : {};
      profileState
        .run(() => patientService.getProfile(user.patient_id, reqConfig))
        .catch(() => {});
      appointmentsState
        .run(async () => {
          const [history, doctors, departments] = await Promise.all([
            patientService.getAppointmentHistory(user.patient_id, reqConfig),
            discoveryService.getActiveDoctors({ activeOnly: false, signal }).catch(() => []),
            discoveryService.getActiveDepartments({ activeOnly: false, signal }).catch(() => []),
          ]);
          const docMap = {};
          for (const d of doctors || []) docMap[d.doctor_id] = d;
          const deptMap = {};
          for (const dp of departments || []) deptMap[dp.department_id] = dp;
          setDoctorLookup(docMap);
          setDepartmentLookup(deptMap);
          return history;
        })
        .catch(() => {});
    },
    [user?.patient_id, profileState.run, appointmentsState.run]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => {
      controller.abort();
    };
  }, [loadDashboard]);

  useEffect(() => {
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [location.hash]);

  const profile = profileState.data;
  const appointments = appointmentsState.data || [];
  const nextUpcoming = appointments.find((a) =>
    ['SCHEDULED', 'BOOKED', 'CONFIRMED', 'RESCHEDULED', 'CHECKED_IN', 'IN_CONSULTATION'].includes(
      a.status
    )
  );
  const nextDoc = nextUpcoming ? doctorLookup[nextUpcoming.doctor_id] : null;
  const nextDept = nextUpcoming ? departmentLookup[nextUpcoming.department_id] : null;

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border-2 border-slate-200 bg-gradient-to-b from-white via-[#f7fafe] to-[#eef4fc] p-5 shadow-xs sm:p-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1b3687]/20 bg-white px-3.5 py-1 text-xs font-bold text-[#1b3687]">
              <ShieldCheck className="h-3.5 w-3.5" />
              City Care Patient Record
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-3xl">
              Welcome, {profile?.full_name || user?.full_name}
            </h1>
            <p className="text-sm text-slate-700">
              Patient ID:{' '}
              <span className="rounded-md bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-[#1b3687] ring-1 ring-slate-300">
                {user?.patient_id}
              </span>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
            <Link
              to="/book"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#77e58c] px-5 py-2 text-sm font-bold text-[#0b2347] hover:bg-[#5fd877]"
            >
              <CalendarPlus className="h-4 w-4" />
              Book Appointment
            </Link>
            <Link
              to="/discover"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border-2 border-slate-300 bg-white px-4 py-2 text-sm font-bold text-[#1b3687] hover:border-[#1b3687]"
            >
              <Stethoscope className="h-4 w-4" />
              Doctors
            </Link>
            <button
              type="button"
              onClick={() => loadDashboard()}
              disabled={profileState.loading || appointmentsState.loading}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border-2 border-slate-300 bg-white px-4 py-2 text-sm font-bold text-[#1b3687] hover:border-[#1b3687] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${profileState.loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-5">
          <section
            id="profile"
            className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs sm:p-6"
          >
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#1b3687]">
              <User className="h-5 w-5" />
              Patient Profile
            </h2>

            {profileState.loading && <LoadingSpinner label="Loading patient profile..." />}
            {!profileState.loading && profileState.error && (
              <div className="mt-4">
                <ErrorBanner message={profileState.error} onRetry={() => loadDashboard()} />
              </div>
            )}
            {!profileState.loading && !profileState.error && profile && (
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex flex-col gap-1 border-b border-slate-100 pb-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="flex items-center gap-2 text-slate-600">
                    <Mail className="h-4 w-4 shrink-0 text-[#1b3687]" />
                    Email
                  </dt>
                  <dd className="break-all font-semibold text-slate-900 sm:text-right">
                    {profile.email}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 border-b border-slate-100 pb-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="flex items-center gap-2 text-slate-600">
                    <Phone className="h-4 w-4 shrink-0 text-[#1b3687]" />
                    Phone
                  </dt>
                  <dd className="font-semibold text-slate-900">{profile.phone}</dd>
                </div>
                <div className="flex flex-col gap-1 border-b border-slate-100 pb-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="flex items-center gap-2 text-slate-600">
                    <Calendar className="h-4 w-4 shrink-0 text-[#1b3687]" />
                    Date of Birth
                  </dt>
                  <dd className="font-semibold text-slate-900">{profile.date_of_birth}</dd>
                </div>
                <div className="flex flex-col gap-1 border-b border-slate-100 pb-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <dt className="text-slate-600">Gender</dt>
                  <dd className="font-semibold text-slate-900">{profile.gender}</dd>
                </div>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <dt className="flex items-center gap-2 text-slate-600">
                    <MapPin className="h-4 w-4 shrink-0 text-[#1b3687]" />
                    Address
                  </dt>
                  <dd className="break-words font-semibold text-slate-900 sm:text-right">
                    {profile.address || 'Not provided'}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          {/* Compact Next Visit Token Summary */}
          {!appointmentsState.loading && !appointmentsState.error && (
            <section className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#1b3687]">Next Upcoming Visit</h2>
                <span className="rounded-full bg-[#eaf8ee] px-3 py-0.5 text-xs font-bold text-[#14532d]">
                  {nextUpcoming ? 'Active' : 'Open'}
                </span>
              </div>

              {nextUpcoming ? (
                <div className="mt-3 space-y-2 rounded-2xl border border-slate-200 bg-[#f8fafc] p-4 text-sm">
                  <p className="font-mono text-lg font-extrabold text-[#1b3687]">
                    {nextUpcoming.token_code || nextUpcoming.token_id}
                  </p>
                  <p className="font-bold text-slate-900">
                    {nextDoc?.full_name || nextUpcoming.doctor_id}
                    {nextDept?.name ? ` • ${nextDept.name}` : ''}
                  </p>
                  <p className="text-slate-700">
                    {nextUpcoming.appointment_date} at {nextUpcoming.slot_time}
                  </p>
                  {nextUpcoming.estimated_wait_minutes !== null && (
                    <p className="text-xs font-semibold text-[#14532d]">
                      Est. waiting time: ~{nextUpcoming.estimated_wait_minutes} min
                    </p>
                  )}
                </div>
              ) : (
                <div className="mt-3 space-y-3 text-sm text-slate-600">
                  <p>No upcoming appointments scheduled right now.</p>
                  <Link
                    to="/book"
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#77e58c] px-4 py-2 text-sm font-bold text-[#0b2347] hover:bg-[#5fd877]"
                  >
                    <CalendarPlus className="h-4 w-4" />
                    Book an Appointment
                  </Link>
                </div>
              )}
            </section>
          )}
        </div>

        <section
          id="history"
          className="min-w-0 rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7"
        >
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#1b3687]">
            <Calendar className="h-5 w-5" />
            Appointment History
          </h2>

          {appointmentsState.loading && <LoadingSpinner label="Loading appointments..." />}
          {!appointmentsState.loading && appointmentsState.error && (
            <div className="mt-4">
              <ErrorBanner message={appointmentsState.error} onRetry={() => loadDashboard()} />
            </div>
          )}
          {cancelError && (
            <div className="mt-3">
              <ErrorBanner message={cancelError} />
            </div>
          )}
          {!appointmentsState.loading && !appointmentsState.error && appointments.length === 0 && (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
              No OPD appointments found for your account yet.
            </div>
          )}
          {!appointmentsState.loading && !appointmentsState.error && appointments.length > 0 && (
            <ul className="mt-4 space-y-3">
              {appointments.map((appt) => {
                const canCancel = ['BOOKED', 'CONFIRMED', 'CHECKED_IN'].includes(appt.status);
                const docInfo = doctorLookup[appt.doctor_id];
                const deptInfo = departmentLookup[appt.department_id];
                const badge = getPatientStatusBadge(appt.status);
                return (
                  <li
                    key={appt.appointment_id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-900">
                          {appt.appointment_date} • {appt.slot_time}
                        </span>
                        {docInfo && (
                          <p className="text-xs text-slate-600">
                            {docInfo.full_name}
                            {deptInfo ? ` • ${deptInfo.name}` : ''}
                          </p>
                        )}
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span>
                        Token:{' '}
                        <span className="font-mono font-medium text-slate-800">
                          {appt.token_code || appt.token_id}
                        </span>
                        {appt.estimated_wait_minutes !== null &&
                          appt.estimated_wait_minutes !== undefined &&
                          canCancel && (
                            <span className="ml-2 text-slate-500">
                              • Est. wait: ~{appt.estimated_wait_minutes} min
                            </span>
                          )}
                      </span>
                      {canCancel && (
                        confirmCancelId === appt.appointment_id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={cancellingId === appt.appointment_id}
                              onClick={async () => {
                                setCancelError('');
                                setCancellingId(appt.appointment_id);
                                try {
                                  await appointmentService.cancelAppointment(appt.appointment_id);
                                  setConfirmCancelId('');
                                  loadDashboard();
                                } catch (err) {
                                  setCancelError(
                                    extractApiError(err, 'Unable to cancel appointment.')
                                  );
                                } finally {
                                  setCancellingId('');
                                }
                              }}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              {cancellingId === appt.appointment_id
                                ? 'Cancelling...'
                                : 'Confirm Cancel'}
                            </button>
                            <button
                              type="button"
                              disabled={cancellingId === appt.appointment_id}
                              onClick={() => setConfirmCancelId('')}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(appt.appointment_id)}
                            className="inline-flex items-center gap-1 font-semibold text-rose-700 hover:text-rose-800"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                        )
                      )}
                    </div>
                    {appt.reason && (
                      <p className="mt-1 text-xs text-slate-500">Reason: {appt.reason}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <PatientFlowStepper currentStep={4} />
    </div>
  );
}
