import { useCallback, useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CalendarPlus,
  CalendarOff,
  Clock,
  RefreshCw,
  Stethoscope,
} from 'lucide-react';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { ErrorBanner } from '../components/ErrorBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PatientFlowStepper, SeniorFlowFooter } from '../components/PatientFlowStepper';
import { useAsyncState } from '../hooks/useAsyncState';
import { discoveryService } from '../services/discoveryService';

export function DoctorDetailPage() {
  const { doctorId } = useParams();
  const detailState = useAsyncState(null);

  const loadDoctorDetail = useCallback(
    (signal) => {
      if (!doctorId) return;
      const reqConfig = signal ? { signal } : {};
      detailState
        .run(async () => {
          const [doctors, departments, shifts] = await Promise.all([
            discoveryService.getActiveDoctors({ signal }),
            discoveryService.getActiveDepartments(reqConfig),
            discoveryService.getDoctorShifts(doctorId, reqConfig),
          ]);
          const doctor = doctors.find((item) => item.doctor_id === doctorId) || null;
          const department = doctor
            ? departments.find((dept) => dept.department_id === doctor.department_id) || null
            : null;
          return { doctor, department, shifts };
        })
        .catch(() => {});
    },
    [doctorId, detailState.run]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadDoctorDetail(controller.signal);
    return () => controller.abort();
  }, [loadDoctorDetail]);

  const { doctor, department, shifts } = detailState.data || {
    doctor: null,
    department: null,
    shifts: [],
  };

  const { activeShifts, activeLeaves } = useMemo(() => {
    const active = (shifts || []).filter((s) => s.is_active);
    return {
      activeShifts: active.filter((s) => !s.is_leave),
      activeLeaves: active.filter((s) => s.is_leave),
    };
  }, [shifts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <Link
            to="/discover"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1b3687] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Doctors List
          </Link>
          <Link
            to="/dashboard"
            className="text-sm font-semibold text-slate-600 hover:text-[#1b3687]"
          >
            My Visits &amp; Token
          </Link>
        </div>

        <button
          type="button"
          onClick={() => loadDoctorDetail()}
          disabled={detailState.loading}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-full border-2 border-slate-300 bg-white px-4 py-1.5 text-sm font-bold text-[#1b3687] hover:border-[#1b3687] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${detailState.loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {detailState.loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <LoadingSpinner label="Loading doctor profile and schedule..." />
        </div>
      )}

      {!detailState.loading && detailState.error && (
        <ErrorBanner message={detailState.error} onRetry={() => loadDoctorDetail()} />
      )}

      {!detailState.loading && !detailState.error && detailState.data && !doctor && (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">Doctor Profile Not Found</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            The requested doctor record is not currently active or does not exist.
          </p>
          <Link
            to="/discover"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Departments &amp; Doctors
          </Link>
        </div>
      )}

      {!detailState.loading && !detailState.error && doctor && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-700">
                  <Stethoscope className="h-4 w-4" />
                  Doctor Profile
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {doctor.full_name}
                </h1>
                <p className="text-sm font-medium text-slate-600">{doctor.specialization}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <AvailabilityBadge status={doctor.availability_status} />
                <Link
                  to={`/book/${doctor.doctor_id}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Book Appointment
                </Link>
              </div>
            </div>

            <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs font-medium text-slate-500">Department</dt>
                <dd className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900">
                  <Building2 className="h-4 w-4 text-blue-600" />
                  {department ? department.name : doctor.department_id}
                </dd>
                {department?.description && (
                  <p className="mt-1 text-xs text-slate-500">{department.description}</p>
                )}
              </div>

              <div>
                <dt className="text-xs font-medium text-slate-500">Consultation Duration</dt>
                <dd className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900">
                  <Clock className="h-4 w-4 text-blue-600" />
                  {doctor.consultation_duration_min} minutes
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-slate-500">Doctor Reference ID</dt>
                <dd className="mt-1 font-mono text-xs font-semibold text-slate-800">
                  {doctor.doctor_id}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Clock className="h-4 w-4 text-blue-600" />
              Published OPD Schedule &amp; Availability
            </h2>

            {activeShifts.length === 0 && activeLeaves.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                No OPD shifts or schedule records have been published for this doctor yet.
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {activeShifts.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {activeShifts.map((shift) => (
                      <div
                        key={shift.shift_id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {shift.effective_date || shift.day_of_week}
                          </span>
                          {shift.delay_minutes > 0 && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                              +{shift.delay_minutes}m delay
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          {shift.start_time} – {shift.end_time}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {activeLeaves.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rose-700">
                      <CalendarOff className="h-3.5 w-3.5" />
                      Recorded Unavailability / Leave
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {activeLeaves.map((leave) => (
                        <div
                          key={leave.shift_id}
                          className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-900"
                        >
                          <p className="font-semibold">
                            {leave.effective_date} ({leave.start_time} – {leave.end_time})
                          </p>
                          {leave.leave_reason && <p className="mt-1">{leave.leave_reason}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          <SeniorFlowFooter
            backTo="/discover"
            backLabel="Back to Doctors List"
            nextTo={`/book/${doctor.doctor_id}`}
            nextLabel={`Next Step: Book ${doctor.full_name}`}
          />

          <PatientFlowStepper currentStep={2} />
        </>
      )}
    </div>
  );
}
