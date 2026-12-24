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
        <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                {bookingResult.status}
              </span>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                Appointment Confirmed
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Your OPD appointment and queue token have been recorded.
              </p>
            </div>
          </div>

          <dl className="mt-6 grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-slate-500">Appointment ID</dt>
              <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                {bookingResult.appointment_id}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">OPD Token Number</dt>
              <dd className="mt-0.5 inline-flex items-center gap-1.5 font-mono font-bold text-blue-700">
                <Ticket className="h-4 w-4" />
                {bookingResult.token_code || bookingResult.token_id}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Date &amp; Time Slot</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {bookingResult.appointment_date} • {bookingResult.slot_time}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Doctor</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {selectedDoctor?.full_name || bookingResult.doctor_id}
              </dd>
            </div>
            {bookingResult.estimated_wait_minutes !== null && (
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">Estimated Waiting Time</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  ~{bookingResult.estimated_wait_minutes} minutes{' '}
                  <span className="font-normal text-xs text-slate-500">
                    (estimate only — subject to consultation progress)
                  </span>
                </dd>
              </div>
            )}
          </dl>

          {notificationResult && (
            <div
              className={`mt-4 rounded-xl border p-3.5 text-xs ${
                notificationResult.status === 'SENT'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                <Mail className="h-4 w-4" />
                Email Intimation Status: {notificationResult.status}
              </div>
              {notificationResult.status === 'SENT' ? (
                <p className="mt-1">
                  Confirmation email delivered to {notificationResult.recipient_email}.
                </p>
              ) : (
                <p className="mt-1">
                  Email was not delivered ({notificationResult.error_message || 'SMTP failure'}). Your
                  appointment and token are still active above.
                </p>
              )}
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              View in Patient Dashboard
            </Link>
            <button
              type="button"
              onClick={resetForAnother}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Book Another Appointment
            </button>
          </div>
        </div>
      </div>
    );
  }

  const slots = slotsState.data || [];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-blue-100/90 bg-gradient-to-br from-[#eaf2ff] via-[#f5f9ff] to-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_12px_30px_-10px_rgba(37,99,235,0.1)] sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Patient Dashboard
            </Link>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Book OPD Appointment
            </h1>
            <p className="text-xs text-slate-600 sm:text-sm">
              Select a doctor, choose a scheduled date, and reserve an available time slot.
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadDirectory()}
            disabled={directoryState.loading}
            className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${directoryState.loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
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
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">No Active Doctors Available</h2>
          <p className="mt-1 text-sm text-slate-600">
            Hospital administrators have not configured active OPD doctors yet.
          </p>
          <Link
            to="/discover"
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            View Directory
          </Link>
        </div>
      )}

      {!directoryState.loading && !directoryState.error && doctors.length > 0 && (
        <form onSubmit={handleConfirmBooking} className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {/* Step 1: Department & Doctor Selection */}
            <section className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <Stethoscope className="h-4 w-4 text-blue-600" />
                1. Department &amp; Doctor Selection
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="book-dept" className="block text-sm font-medium text-slate-700">
                    Department
                  </label>
                  <select
                    id="book-dept"
                    value={selectedDepartmentId}
                    onChange={(e) => handleDepartmentChange(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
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
                  <label htmlFor="book-doctor" className="block text-sm font-medium text-slate-700">
                    Doctor *
                  </label>
                  <select
                    id="book-doctor"
                    value={selectedDoctorId}
                    onChange={(e) => handleDoctorChange(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">Select a doctor...</option>
                    {visibleDoctors.map((doc) => (
                      <option key={doc.doctor_id} value={doc.doctor_id}>
                        {doc.full_name} ({doc.specialization})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedDoctor && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3 text-slate-700">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Building2 className="h-3.5 w-3.5 text-blue-600" />
                      {selectedDepartment?.name || selectedDoctor.department_id}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-blue-600" />
                      {selectedDoctor.consultation_duration_min} min slot
                    </span>
                  </div>
                  <AvailabilityBadge status={selectedDoctor.availability_status} />
                </div>
              )}
            </section>

            {/* Step 2: Date Selection */}
            <section className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <Calendar className="h-4 w-4 text-blue-600" />
                2. Appointment Date
              </h2>

              {!selectedDoctorId && (
                <p className="text-sm text-slate-500">
                  Select a doctor first to view scheduled OPD dates.
                </p>
              )}

              {selectedDoctorId && shiftsState.loading && (
                <LoadingSpinner label="Checking doctor shift schedule..." />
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
                      <p className="mb-2 text-xs font-medium text-slate-600">
                        Upcoming scheduled dates for {selectedDoctor?.full_name}:
                      </p>
                      <div className="flex flex-wrap gap-2">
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
                              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                                isFullLeave
                                  ? 'cursor-not-allowed border-rose-200 bg-rose-50 text-rose-400 line-through'
                                  : isSelected
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                              }`}
                            >
                              {d.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                      This doctor has no active recurring or upcoming shifts configured yet.
                    </div>
                  )}

                  <div className="w-full sm:max-w-xs">
                    <label htmlFor="book-date" className="block text-xs font-medium text-slate-600">
                      Or choose a specific date
                    </label>
                    <input
                      id="book-date"
                      type="date"
                      min={todayIso}
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>
              )}
            </section>

            {/* Step 3: Available Time Slots */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <Clock className="h-4 w-4 text-blue-600" />
                  3. Available Time Slots
                </h2>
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
                    className="text-xs font-semibold text-blue-700 hover:text-blue-800"
                  >
                    Refresh Slots
                  </button>
                )}
              </div>

              {(!selectedDoctorId || !selectedDate) && (
                <p className="text-sm text-slate-500">
                  Select a doctor and appointment date to fetch live slot availability.
                </p>
              )}

              {selectedDoctorId && selectedDate && slotsState.loading && (
                <LoadingSpinner label="Checking slot availability..." />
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
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-sm text-slate-600">
                    No OPD consultation slots are available for {selectedDate}.
                  </div>
                )}

              {selectedDoctorId &&
                selectedDate &&
                !slotsState.loading &&
                !slotsState.error &&
                slots.length > 0 && (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
                    {slots.map((slot) => {
                      const isChosen = selectedSlot === slot.slot_time;
                      return (
                        <button
                          key={slot.slot_time}
                          type="button"
                          disabled={!slot.available}
                          title={slot.reason || 'Available slot'}
                          onClick={() => {
                            setSelectedSlot(slot.slot_time);
                            setSubmitError('');
                          }}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                            !slot.available
                              ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                              : isChosen
                              ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                              : 'border-blue-200 bg-blue-50/50 text-blue-800 hover:bg-blue-100'
                          }`}
                        >
                          {slot.slot_time}
                        </button>
                      );
                    })}
                  </div>
                )}
            </section>
          </div>

          {/* Step 4: Booking Summary & Submission */}
          <aside className="space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 lg:sticky lg:top-24">
              <h2 className="text-base font-semibold text-slate-900">Booking Confirmation</h2>

              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Department</dt>
                  <dd className="text-right font-medium text-slate-900">
                    {selectedDepartment?.name || '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Doctor</dt>
                  <dd className="text-right font-medium text-slate-900">
                    {selectedDoctor?.full_name || '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Date</dt>
                  <dd className="text-right font-medium text-slate-900">{selectedDate || '—'}</dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Time Slot</dt>
                  <dd className="text-right font-medium text-slate-900">{selectedSlot || '—'}</dd>
                </div>
              </dl>

              <div>
                <label htmlFor="book-reason" className="block text-xs font-medium text-slate-700">
                  Consultation Reason (Optional)
                </label>
                <textarea
                  id="book-reason"
                  rows={3}
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Brief reason for visit..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {submitError && <ErrorBanner message={submitError} />}

              <button
                type="submit"
                disabled={submitting || !selectedDoctor || !selectedDate || !selectedSlot}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Confirming Booking...
                  </>
                ) : (
                  'Confirm Appointment'
                )}
              </button>
            </section>
          </aside>
        </form>
      )}
    </div>
  );
}
