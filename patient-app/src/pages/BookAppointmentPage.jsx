import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  RefreshCw,
  Stethoscope,
  Ticket,
} from 'lucide-react';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { ErrorBanner } from '../components/ErrorBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PatientFlowStepper, SeniorFlowFooter } from '../components/PatientFlowStepper';
import { useAsyncState } from '../hooks/useAsyncState';
import { useAuth } from '../hooks/useAuth';
import { appointmentService } from '../services/appointmentService';
import { discoveryService } from '../services/discoveryService';
import { extractApiError } from '../utils/errorParser';

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getUpcomingWeekdayMap(days = 14) {
  const results = [];
  const weekdayNames = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ];
  const base = new Date();
  for (let i = 0; i < days; i += 1) {
    const dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
    results.push({
      date: iso,
      dayOfWeek: weekdayNames[dt.getDay()],
      label: dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
    });
  }
  return results;
}

export function BookAppointmentPage() {
  const { doctorId: routeDoctorId } = useParams();
  const { user } = useAuth();
  const todayIso = useMemo(() => getTodayIso(), []);

  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState(routeDoctorId || '');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [bookingResult, setBookingResult] = useState(null);
  const [notificationResult, setNotificationResult] = useState(null);

  const directoryState = useAsyncState({ departments: [], doctors: [] });
  const shiftsState = useAsyncState([]);
  const slotsState = useAsyncState([]);

  const loadDirectory = useCallback(
    (signal) => {
      const cfg = signal ? { signal } : {};
      directoryState
        .run(async () => {
          const [departments, doctors] = await Promise.all([
            discoveryService.getActiveDepartments(cfg),
            discoveryService.getActiveDoctors({ signal }),
          ]);
          return { departments, doctors };
        })
        .catch(() => {});
    },
    [directoryState.run]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadDirectory(controller.signal);
    return () => controller.abort();
  }, [loadDirectory]);

  const departments = directoryState.data?.departments || [];
  const doctors = directoryState.data?.doctors || [];

  // Sync department when navigated directly via /book/:doctorId
  useEffect(() => {
    if (routeDoctorId && doctors.length > 0) {
      const matched = doctors.find((d) => d.doctor_id === routeDoctorId);
      if (matched) {
        setSelectedDoctorId(matched.doctor_id);
        setSelectedDepartmentId(matched.department_id);
      }
    }
  }, [routeDoctorId, doctors]);

  const departmentMap = useMemo(() => {
    const map = new Map();
    for (const dept of departments) {
      map.set(dept.department_id, dept);
    }
    return map;
  }, [departments]);

  const visibleDoctors = useMemo(() => {
    if (!selectedDepartmentId) return doctors;
    return doctors.filter((d) => d.department_id === selectedDepartmentId);
  }, [doctors, selectedDepartmentId]);

  const selectedDoctor = useMemo(
    () => doctors.find((d) => d.doctor_id === selectedDoctorId) || null,
    [doctors, selectedDoctorId]
  );

  const selectedDepartment = useMemo(() => {
    const deptId = selectedDoctor?.department_id || selectedDepartmentId;
    return deptId ? departmentMap.get(deptId) || null : null;
  }, [selectedDoctor, selectedDepartmentId, departmentMap]);

  const loadDoctorShifts = useCallback(
    (docId, signal) => {
      if (!docId) {
        shiftsState.setData([]);
        return;
      }
      shiftsState
        .run(() => discoveryService.getDoctorShifts(docId, signal ? { signal } : {}))
        .catch(() => {});
    },
    [shiftsState.run, shiftsState.setData]
  );

  useEffect(() => {
    const controller = new AbortController();
    setSelectedDate('');
    setSelectedSlot('');
    slotsState.setData([]);
    loadDoctorShifts(selectedDoctorId, controller.signal);
    return () => controller.abort();
  }, [selectedDoctorId, loadDoctorShifts, slotsState.setData]);

  // Compute upcoming dates supported by the doctor's actual published shifts & leaves
  const supportedDates = useMemo(() => {
    const allShifts = (shiftsState.data || []).filter((s) => s.is_active);
    const activeShifts = allShifts.filter((s) => !s.is_leave);
    const leaves = allShifts.filter((s) => s.is_leave);
    if (activeShifts.length === 0) return [];

    const upcoming = getUpcomingWeekdayMap(14);
    return upcoming
      .filter((day) => {
        const hasSpecific = activeShifts.some((s) => s.effective_date === day.date);
        const hasWeekly = activeShifts.some(
          (s) => !s.effective_date && s.day_of_week === day.dayOfWeek
        );
        return hasSpecific || hasWeekly;
      })
      .map((day) => {
        const fullDayLeave = leaves.find(
          (lv) =>
            lv.effective_date === day.date &&
            lv.start_time === '00:00' &&
            lv.end_time === '23:59'
        );
        return {
          ...day,
          fullDayLeaveReason: fullDayLeave ? fullDayLeave.leave_reason : '',
        };
      });
  }, [shiftsState.data]);

  useEffect(() => {
    if (!selectedDoctorId || selectedDate || supportedDates.length === 0) return;
    const firstOpenDay = supportedDates.find((d) => !d.fullDayLeaveReason);
    if (firstOpenDay) {
      setSelectedDate(firstOpenDay.date);
    }
  }, [selectedDoctorId, selectedDate, supportedDates]);

  const loadSlots = useCallback(
    (docId, dateStr, signal) => {
      if (!docId || !dateStr) {
        slotsState.setData([]);
        return;
      }
      slotsState
        .run(() =>
          appointmentService.getAvailableSlots(docId, dateStr, signal ? { signal } : {})
        )
        .catch(() => {});
    },
    [slotsState.run, slotsState.setData]
  );

  useEffect(() => {
    if (!selectedDoctorId || !selectedDate) {
      slotsState.setData([]);
      setSelectedSlot('');
      return;
    }
    const controller = new AbortController();
    setSelectedSlot('');
    loadSlots(selectedDoctorId, selectedDate, controller.signal);
    return () => controller.abort();
  }, [selectedDoctorId, selectedDate, loadSlots, slotsState.setData]);

  const handleDepartmentChange = (deptId) => {
    setSelectedDepartmentId(deptId);
    if (selectedDoctor && deptId && selectedDoctor.department_id !== deptId) {
      setSelectedDoctorId('');
    }
    setSubmitError('');
  };

  const handleDoctorChange = (docId) => {
    setSelectedDoctorId(docId);
    const matched = doctors.find((d) => d.doctor_id === docId);
    if (matched) {
      setSelectedDepartmentId(matched.department_id);
    }
    setSubmitError('');
  };

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');

    if (!selectedDoctor || !selectedDepartmentId) {
      setSubmitError('Please select a department and doctor.');
      return;
    }
    if (!selectedDate) {
      setSubmitError('Please select an appointment date.');
      return;
    }
    if (!selectedSlot) {
      setSubmitError('Please select an available time slot.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await appointmentService.bookAppointment({
        patient_id: user?.patient_id,
        doctor_id: selectedDoctor.doctor_id,
        department_id: selectedDoctor.department_id,
        appointment_date: selectedDate,
        slot_time: selectedSlot,
        reason: reason.trim(),
      });
      setBookingResult(created);

      // Fetch real email notification tracking record (honest status: SENT or FAILED)
      try {
        const notifications = await appointmentService.getAppointmentNotifications(
          created.appointment_id
        );
        setNotificationResult(notifications[0] || null);
      } catch {
        setNotificationResult(null);
      }
    } catch (err) {
      setSubmitError(extractApiError(err, 'Unable to confirm appointment booking.'));
    } finally {
      setSubmitting(false);
    }
  };

  const resetForAnother = () => {
    setBookingResult(null);
    setNotificationResult(null);
    setSelectedSlot('');
    setReason('');
    setSubmitError('');
    if (selectedDoctorId && selectedDate) {
      loadSlots(selectedDoctorId, selectedDate);
    }
  };

  if (bookingResult) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-3xl border-2 border-[#77e58c] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#eaf8ee] text-[#14532d]">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <span className="inline-flex rounded-full bg-[#eaf8ee] px-3 py-1 text-xs font-bold text-[#14532d]">
                {bookingResult.status}
              </span>
              <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-3xl">
                Your Appointment Is Confirmed
              </h1>
              <p className="mt-1 text-sm leading-relaxed text-slate-700 sm:text-base">
                Please save or note down your OPD Token Number below before your visit.
              </p>
            </div>
          </div>

          <dl className="mt-6 grid gap-4 rounded-2xl border-2 border-slate-200 bg-[#f8fafc] p-5 text-base sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                OPD Token Number
              </dt>
              <dd className="mt-1 inline-flex items-center gap-2 font-mono text-2xl font-extrabold text-[#1b3687]">
                <Ticket className="h-5 w-5" />
                {bookingResult.token_code || bookingResult.token_id}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Appointment ID
              </dt>
              <dd className="mt-1 font-mono text-base font-bold text-slate-900">
                {bookingResult.appointment_id}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Visit Date &amp; Time
              </dt>
              <dd className="mt-1 text-base font-bold text-slate-900">
                {bookingResult.appointment_date} at {bookingResult.slot_time}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Doctor
              </dt>
              <dd className="mt-1 text-base font-bold text-slate-900">
                {selectedDoctor?.full_name || bookingResult.doctor_id}
              </dd>
            </div>
            {bookingResult.estimated_wait_minutes !== null && (
              <div className="sm:col-span-2 border-t border-slate-200 pt-3">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Estimated Waiting Time
                </dt>
                <dd className="mt-1 text-base font-bold text-slate-900">
                  About {bookingResult.estimated_wait_minutes} minutes{' '}
                  <span className="text-sm font-normal text-slate-600">
                    (approximate time based on current queue)
                  </span>
                </dd>
              </div>
            )}
          </dl>

          {notificationResult && (
            <div
              className={`mt-5 rounded-2xl border p-4 text-sm ${
                notificationResult.status === 'SENT'
                  ? 'border-[#86df9b] bg-[#eaf8ee] text-[#0b2347]'
                  : 'border-slate-300 bg-slate-50 text-slate-800'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                <Mail className="h-4 w-4 text-[#1b3687]" />
                Email Confirmation: {notificationResult.status}
              </div>
              {notificationResult.status === 'SENT' ? (
                <p className="mt-1">
                  A copy of your booking was sent to {notificationResult.recipient_email}.
                </p>
              ) : (
                <p className="mt-1">
                  Email was not delivered ({notificationResult.error_message || 'SMTP failure'}). Your
                  appointment and token above are still active.
                </p>
              )}
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/dashboard"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#77e58c] px-6 py-3 text-base font-bold text-[#0b2347] hover:bg-[#5fd877]"
            >
              View My Appointments
            </Link>
            <button
              type="button"
              onClick={resetForAnother}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border-2 border-slate-300 bg-white px-6 py-3 text-base font-semibold text-[#1b3687] hover:border-[#1b3687]"
            >
              Book Another Visit
            </button>
          </div>
        </div>
      </div>
    );
  }

  const slots = slotsState.data || [];
  const currentStep = !selectedDoctorId ? 1 : !selectedDate || !selectedSlot ? 2 : 3;

  return (
    <div className="space-y-6">
      <PatientFlowStepper currentStep={3} />

      <section className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1b3687] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to My Dashboard
            </Link>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-3xl">
              Book a Doctor Appointment
            </h1>
            <p className="text-sm text-slate-700 sm:text-base">
              Follow the 3 simple steps below to reserve your City Care Hospital visit.
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadDirectory()}
            disabled={directoryState.loading}
            className="inline-flex min-h-[44px] items-center gap-2 self-start rounded-full border-2 border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#1b3687] hover:border-[#1b3687] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${directoryState.loading ? 'animate-spin' : ''}`} />
            Refresh List
          </button>
        </div>

        {/* Senior-Friendly 3-Step Visual Progress Guide */}
        <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {[
            { num: 1, title: 'Step 1: Choose Doctor', sub: 'Pick clinic & specialist' },
            { num: 2, title: 'Step 2: Pick Date & Time', sub: 'Tap an open time box' },
            { num: 3, title: 'Step 3: Confirm Visit', sub: 'Get your OPD token' },
          ].map((step) => {
            const isActive = currentStep === step.num;
            const isDone = currentStep > step.num;
            return (
              <div
                key={step.num}
                className={`rounded-2xl border-2 px-4 py-3 ${
                  isActive
                    ? 'border-[#1b3687] bg-[#eff4fb]'
                    : isDone
                    ? 'border-[#77e58c] bg-[#eaf8ee]'
                    : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <p className="text-sm font-bold text-[#1b3687]">
                  {isDone ? `✓ ${step.title}` : step.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">{step.sub}</p>
              </div>
            );
          })}
        </div>
      </section>

      {directoryState.loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <LoadingSpinner label="Loading departments and doctors..." />
        </div>
      )}

      {!directoryState.loading && directoryState.error && (
        <ErrorBanner message={directoryState.error} onRetry={() => loadDirectory()} />
      )}

      {!directoryState.loading && !directoryState.error && doctors.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
          <h2 className="text-lg font-bold text-[#1b3687]">No Doctors Available Yet</h2>
          <p className="mt-1.5 text-base text-slate-600">
            Active doctor schedules have not been published yet. Please check again shortly.
          </p>
          <Link
            to="/discover"
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-slate-300 px-5 py-2 text-sm font-bold text-[#1b3687] hover:border-[#1b3687]"
          >
            View Doctor Directory
          </Link>
        </div>
      )}

      {!directoryState.loading && !directoryState.error && doctors.length > 0 && (
        <form onSubmit={handleConfirmBooking} className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {/* Step 1: Department & Doctor Selection */}
            <section className="space-y-4 rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-[#1b3687]">
                  <Stethoscope className="h-5 w-5" />
                  Step 1: Choose Department &amp; Doctor
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Select a department first, or pick your doctor directly from the second list.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="book-dept" className="block text-base font-bold text-slate-900">
                    Medical Department
                  </label>
                  <select
                    id="book-dept"
                    value={selectedDepartmentId}
                    onChange={(e) => handleDepartmentChange(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#1b3687] focus:outline-none"
                  >
                    <option value="">All Active Departments</option>
                    {departments.map((dept) => (
                      <option key={dept.department_id} value={dept.department_id}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="book-doctor" className="block text-base font-bold text-slate-900">
                    Select Doctor *
                  </label>
                  <select
                    id="book-doctor"
                    value={selectedDoctorId}
                    onChange={(e) => handleDoctorChange(e.target.value)}
                    required
                    className="mt-1.5 min-h-[48px] w-full rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#1b3687] focus:outline-none"
                  >
                    <option value="">Choose a doctor...</option>
                    {visibleDoctors.map((doc) => (
                      <option key={doc.doctor_id} value={doc.doctor_id}>
                        {doc.full_name} ({doc.specialization})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedDoctor && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-[#f8fafc] px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-4 text-slate-800">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Building2 className="h-4 w-4 text-[#1b3687]" />
                      {selectedDepartment?.name || selectedDoctor.department_id}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Clock className="h-4 w-4 text-[#1b3687]" />
                      {selectedDoctor.consultation_duration_min} minute visit
                    </span>
                  </div>
                  <AvailabilityBadge status={selectedDoctor.availability_status} />
                </div>
              )}
            </section>

            {/* Step 2: Date Selection */}
            <section className="space-y-4 rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-[#1b3687]">
                  <Calendar className="h-5 w-5" />
                  Step 2: Pick an Appointment Date
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Tap an available day below, or pick another date using the calendar box.
                </p>
              </div>

              {!selectedDoctorId && (
                <p className="rounded-2xl bg-slate-50 p-4 text-base text-slate-600">
                  Please choose a doctor in Step 1 first to see open visit days.
                </p>
              )}

              {selectedDoctorId && shiftsState.loading && (
                <LoadingSpinner label="Checking doctor schedule..." />
              )}

              {selectedDoctorId && !shiftsState.loading && shiftsState.error && (
                <ErrorBanner
                  message={shiftsState.error}
                  onRetry={() => loadDoctorShifts(selectedDoctorId)}
                />
              )}

              {selectedDoctorId && !shiftsState.loading && !shiftsState.error && (
                <div className="space-y-4">
                  {supportedDates.length > 0 ? (
                    <div>
                      <p className="mb-2.5 text-sm font-semibold text-slate-700">
                        Open days for {selectedDoctor?.full_name}:
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        {supportedDates.map((d) => {
                          const isSelected = selectedDate === d.date;
                          const isFullLeave = Boolean(d.fullDayLeaveReason);
                          return (
                            <button
                              key={d.date}
                              type="button"
                              disabled={isFullLeave}
                              onClick={() => setSelectedDate(d.date)}
                              title={isFullLeave ? `On leave: ${d.fullDayLeaveReason}` : d.date}
                              className={`min-h-[48px] rounded-2xl border-2 px-4 py-2.5 text-sm font-bold transition-colors ${
                                isFullLeave
                                  ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                                  : isSelected
                                  ? 'border-[#1b3687] bg-[#1b3687] text-white shadow-xs'
                                  : 'border-slate-300 bg-[#f8fafc] text-slate-900 hover:border-[#1b3687]'
                              }`}
                            >
                              {isSelected ? `✓ ${d.label}` : d.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-700">
                      This doctor does not have recurring dates published yet. You can still check a
                      specific date below.
                    </div>
                  )}

                  <div className="w-full sm:max-w-xs">
                    <label htmlFor="book-date" className="block text-sm font-bold text-slate-800">
                      Or choose a date from calendar
                    </label>
                    <input
                      id="book-date"
                      type="date"
                      min={todayIso}
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="mt-1.5 min-h-[48px] w-full rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 focus:border-[#1b3687] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </section>

            {/* Step 3: Available Time Slots */}
            <section className="space-y-4 rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-bold text-[#1b3687]">
                    <Clock className="h-5 w-5" />
                    Step 3: Pick a Time Slot
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Green boxes are open for booking. Tap one time to select it.
                  </p>
                </div>
                {selectedDoctorId && (
                  <button
                    type="button"
                    onClick={() => {
                      loadDoctorShifts(selectedDoctorId);
                      if (selectedDate) {
                        loadSlots(selectedDoctorId, selectedDate);
                      }
                    }}
                    disabled={slotsState.loading || shiftsState.loading}
                    className="rounded-full border border-slate-300 px-3.5 py-1.5 text-sm font-bold text-[#1b3687] hover:border-[#1b3687]"
                  >
                    Refresh Times
                  </button>
                )}
              </div>

              {(!selectedDoctorId || !selectedDate) && (
                <p className="rounded-2xl bg-slate-50 p-4 text-base text-slate-600">
                  Please choose both a doctor and a date above to see available times.
                </p>
              )}

              {selectedDoctorId && selectedDate && slotsState.loading && (
                <LoadingSpinner label="Finding open time slots..." />
              )}

              {selectedDoctorId && selectedDate && !slotsState.loading && slotsState.error && (
                <ErrorBanner
                  message={slotsState.error}
                  onRetry={() => loadSlots(selectedDoctorId, selectedDate)}
                />
              )}

              {selectedDoctorId &&
                selectedDate &&
                !slotsState.loading &&
                !slotsState.error &&
                slots.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-base text-slate-700">
                    No consultation times are open on {selectedDate}. Please pick another date.
                  </div>
                )}

              {selectedDoctorId &&
                selectedDate &&
                !slotsState.loading &&
                !slotsState.error &&
                slots.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {slots.map((slot) => {
                      const isChosen = selectedSlot === slot.slot_time;
                      return (
                        <button
                          key={slot.slot_time}
                          type="button"
                          disabled={!slot.available}
                          title={slot.reason || 'Available time'}
                          onClick={() => {
                            setSelectedSlot(slot.slot_time);
                            setSubmitError('');
                          }}
                          className={`min-h-[48px] rounded-2xl border-2 px-3 py-2.5 text-sm font-bold transition-colors sm:text-base ${
                            !slot.available
                              ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                              : isChosen
                              ? 'border-[#1b3687] bg-[#1b3687] text-white shadow-sm'
                              : 'border-[#86df9b] bg-[#eaf8ee] text-[#0b2347] hover:bg-[#d5f3de]'
                          }`}
                        >
                          {isChosen ? `✓ ${slot.slot_time}` : slot.slot_time}
                        </button>
                      );
                    })}
                  </div>
                )}
            </section>
          </div>

          {/* Step 4: Booking Summary & Submission */}
          <aside className="space-y-4">
            <section className="space-y-4 rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-xs lg:sticky lg:top-24">
              <h2 className="text-lg font-extrabold text-[#1b3687]">Review &amp; Confirm</h2>

              <dl className="space-y-3 text-base">
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <dt className="text-slate-600">Department</dt>
                  <dd className="text-right font-bold text-slate-900">
                    {selectedDepartment?.name || '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <dt className="text-slate-600">Doctor</dt>
                  <dd className="text-right font-bold text-slate-900">
                    {selectedDoctor?.full_name || '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <dt className="text-slate-600">Date</dt>
                  <dd className="text-right font-bold text-slate-900">{selectedDate || '—'}</dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <dt className="text-slate-600">Time</dt>
                  <dd className="text-right font-bold text-[#1b3687]">{selectedSlot || '—'}</dd>
                </div>
              </dl>

              <div>
                <label htmlFor="book-reason" className="block text-sm font-bold text-slate-800">
                  Reason for Visit (Optional)
                </label>
                <textarea
                  id="book-reason"
                  rows={3}
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Example: Regular checkup or fever..."
                  className="mt-1.5 w-full rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#1b3687] focus:outline-none"
                />
              </div>

              {submitError && <ErrorBanner message={submitError} />}

              <button
                type="submit"
                disabled={submitting || !selectedDoctor || !selectedDate || !selectedSlot}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#77e58c] px-5 py-3.5 text-base font-bold text-[#0b2347] shadow-sm transition-colors hover:bg-[#5fd877] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Booking Your Visit...
                  </>
                ) : (
                  'Confirm Appointment'
                )}
              </button>
            </section>
          </aside>
        </form>
      )}

      <SeniorFlowFooter
        backTo="/discover"
        backLabel="Previous: Choose Doctor"
        nextTo="/dashboard"
        nextLabel="Go to My Appointments"
      />
    </div>
  );
}
