import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Coffee,
  Edit3,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Stethoscope,
  X,
} from 'lucide-react';
import { ErrorBanner } from '../components/ErrorBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAsyncState } from '../hooks/useAsyncState';
import { adminService } from '../services/adminService';
import { extractApiError } from '../utils/errorParser';

const DAYS_OF_WEEK = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

export function ShiftManagementPage() {
  const dataState = useAsyncState({ doctors: [], shifts: [] });

  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [actionNotice, setActionNotice] = useState('');

  // Create Shift form
  const [dayOfWeek, setDayOfWeek] = useState('MONDAY');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('13:00');
  const [breakStart, setBreakStart] = useState('');
  const [breakEnd, setBreakEnd] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // Doctor consultation duration update
  const [durationInput, setDurationInput] = useState('15');
  const [savingDuration, setSavingDuration] = useState(false);
  const [durationError, setDurationError] = useState('');

  // Edit Shift form
  const [editingShiftId, setEditingShiftId] = useState('');
  const [editDay, setEditDay] = useState('MONDAY');
  const [editEffectiveDate, setEditEffectiveDate] = useState('');
  const [editStart, setEditStart] = useState('09:00');
  const [editEnd, setEditEnd] = useState('13:00');
  const [editBreakStart, setEditBreakStart] = useState('');
  const [editBreakEnd, setEditBreakEnd] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const [confirmDeactivateId, setConfirmDeactivateId] = useState('');
  const [togglingId, setTogglingId] = useState('');
  const [toggleError, setToggleError] = useState('');

  const loadData = useCallback(
    (signal) => {
      dataState
        .run(async () => {
          const [doctors, shifts] = await Promise.all([
            adminService.listDoctors({ activeOnly: false, signal }),
            adminService.listShifts({ signal }),
          ]);
          return { doctors, shifts };
        })
        .catch(() => {});
    },
    [dataState.run]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const doctors = dataState.data?.doctors || [];
  const activeDoctors = useMemo(() => doctors.filter((d) => d.is_active), [doctors]);
  const allShifts = useMemo(
    () => (dataState.data?.shifts || []).filter((s) => !s.is_leave),
    [dataState.data?.shifts]
  );

  useEffect(() => {
    if (!selectedDoctorId && activeDoctors.length > 0) {
      setSelectedDoctorId(activeDoctors[0].doctor_id);
    }
  }, [selectedDoctorId, activeDoctors]);

  const selectedDoctor = useMemo(
    () => doctors.find((d) => d.doctor_id === selectedDoctorId) || null,
    [doctors, selectedDoctorId]
  );

  useEffect(() => {
    if (selectedDoctor) {
      setDurationInput(String(selectedDoctor.consultation_duration_min));
    }
  }, [selectedDoctor]);

  const doctorMap = useMemo(() => {
    const map = new Map();
    for (const d of doctors) map.set(d.doctor_id, d);
    return map;
  }, [doctors]);

  const visibleShifts = useMemo(() => {
    return allShifts.filter((s) => {
      if (selectedDoctorId && s.doctor_id !== selectedDoctorId) return false;
      if (statusFilter === 'ACTIVE' && !s.is_active) return false;
      if (statusFilter === 'INACTIVE' && s.is_active) return false;
      return true;
    });
  }, [allShifts, selectedDoctorId, statusFilter]);

  const shiftsByDay = useMemo(() => {
    const grouped = new Map();
    for (const day of DAYS_OF_WEEK) grouped.set(day, []);
    for (const s of visibleShifts) {
      const list = grouped.get(s.day_of_week) || [];
      list.push(s);
      grouped.set(s.day_of_week, list);
    }
    for (const [, list] of grouped) {
      list.sort((a, b) => a.start_time.localeCompare(b.start_time));
    }
    return grouped;
  }, [visibleShifts]);

  const handleSaveDuration = async (e) => {
    e.preventDefault();
    if (!selectedDoctor) return;
    setDurationError('');
    setActionNotice('');
    const parsed = Number(durationInput);
    if (!Number.isInteger(parsed) || parsed < 5 || parsed > 120) {
      setDurationError('Consultation duration must be between 5 and 120 minutes.');
      return;
    }
    setSavingDuration(true);
    try {
      await adminService.updateDoctor(selectedDoctor.doctor_id, {
        consultation_duration_min: parsed,
      });
      setActionNotice(
        `Consultation duration for ${selectedDoctor.full_name} updated to ${parsed} minutes.`
      );
      loadData();
    } catch (err) {
      setDurationError(extractApiError(err, 'Unable to update consultation duration.'));
    } finally {
      setSavingDuration(false);
    }
  };

  const handleCreateShift = async (e) => {
    e.preventDefault();
    setCreateError('');
    setActionNotice('');

    if (!selectedDoctorId) {
      setCreateError('Please select an active doctor.');
      return;
    }
    if (startTime >= endTime) {
      setCreateError('Shift end time must be after start time.');
      return;
    }
    if (Boolean(breakStart) !== Boolean(breakEnd)) {
      setCreateError('Provide both break start and break end times, or leave both blank.');
      return;
    }
    if (breakStart && breakEnd && (breakStart >= breakEnd || breakStart <= startTime || breakEnd >= endTime)) {
      setCreateError('Break times must lie strictly inside the shift start and end times.');
      return;
    }

    setCreating(true);
    try {
      const created = await adminService.createShift({
        doctor_id: selectedDoctorId,
        day_of_week: dayOfWeek,
        start_time: startTime,
        end_time: endTime,
        effective_date: effectiveDate,
        break_start: breakStart,
        break_end: breakEnd,
      });
      setEffectiveDate('');
      setBreakStart('');
      setBreakEnd('');
      setActionNotice(
        `Shift created for ${created.day_of_week} (${created.start_time} - ${created.end_time}).`
      );
      loadData();
    } catch (err) {
      setCreateError(extractApiError(err, 'Unable to create shift.'));
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (shift) => {
    setEditingShiftId(shift.shift_id);
    setEditDay(shift.day_of_week);
    setEditEffectiveDate(shift.effective_date || '');
    setEditStart(shift.start_time);
    setEditEnd(shift.end_time);
    setEditBreakStart(shift.break_start || '');
    setEditBreakEnd(shift.break_end || '');
    setEditError('');
    setConfirmDeactivateId('');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setEditError('');
    setActionNotice('');

    if (editStart >= editEnd) {
      setEditError('Shift end time must be after start time.');
      return;
    }
    if (Boolean(editBreakStart) !== Boolean(editBreakEnd)) {
      setEditError('Provide both break start and break end times, or leave both blank.');
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await adminService.updateShift(editingShiftId, {
        day_of_week: editDay,
        effective_date: editEffectiveDate,
        start_time: editStart,
        end_time: editEnd,
        break_start: editBreakStart,
        break_end: editBreakEnd,
      });
      setEditingShiftId('');
      setActionNotice(`Shift ${updated.shift_id} updated.`);
      loadData();
    } catch (err) {
      setEditError(extractApiError(err, 'Unable to update shift.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (shift, nextActive) => {
    setToggleError('');
    setActionNotice('');
    setTogglingId(shift.shift_id);
    try {
      const updated = await adminService.updateShift(shift.shift_id, { is_active: nextActive });
      setConfirmDeactivateId('');
      setActionNotice(
        `Shift ${updated.day_of_week} (${updated.start_time}-${updated.end_time}) is now ${
          updated.is_active ? 'Active' : 'Inactive'
        }.`
      );
      loadData();
    } catch (err) {
      setToggleError(extractApiError(err, 'Unable to update shift status.'));
    } finally {
      setTogglingId('');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Admin Dashboard
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Doctor Shift &amp; Break Management
            </h1>
            <p className="text-sm text-slate-600">
              Configure weekly OPD shifts, date overrides, break windows, and consultation duration.
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadData()}
            disabled={dataState.loading}
            className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${dataState.loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </section>

      {actionNotice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {actionNotice}
          </span>
          <button
            type="button"
            onClick={() => setActionNotice('')}
            aria-label="Dismiss notice"
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Stethoscope className="h-4 w-4 text-indigo-600" />
              Doctor &amp; Consultation Duration
            </h2>

            {!dataState.loading && activeDoctors.length === 0 ? (
              <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                No active doctors found. Add or activate a doctor in{' '}
                <Link to="/admin/doctors" className="font-semibold underline">
                  Doctor Management
                </Link>{' '}
                first.
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="shift-doctor" className="block text-sm font-medium text-slate-700">
                    Select Active Doctor
                  </label>
                  <select
                    id="shift-doctor"
                    value={selectedDoctorId}
                    onChange={(e) => setSelectedDoctorId(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="">All Doctors</option>
                    {activeDoctors.map((doc) => (
                      <option key={doc.doctor_id} value={doc.doctor_id}>
                        {doc.full_name} ({doc.specialization})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedDoctor && (
                  <form onSubmit={handleSaveDuration} className="space-y-2 border-t border-slate-100 pt-3">
                    {durationError && <ErrorBanner message={durationError} />}
                    <label htmlFor="shift-duration" className="block text-xs font-medium text-slate-600">
                      Consultation Slot Duration (Minutes)
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="shift-duration"
                        type="number"
                        min={5}
                        max={120}
                        value={durationInput}
                        onChange={(e) => setDurationInput(e.target.value)}
                        className="w-28 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={savingDuration}
                        className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-60"
                      >
                        {savingDuration ? 'Saving...' : 'Update Duration'}
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-indigo-600" />
              Add OPD Shift
            </h2>

            {createError && (
              <div className="mt-3">
                <ErrorBanner message={createError} />
              </div>
            )}

            <form onSubmit={handleCreateShift} className="mt-4 space-y-3.5" noValidate>
              <div>
                <label htmlFor="shift-day" className="block text-xs font-medium text-slate-700">
                  Day of Week *
                </label>
                <select
                  id="shift-day"
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                >
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="shift-start" className="block text-xs font-medium text-slate-700">
                    Start Time *
                  </label>
                  <input
                    id="shift-start"
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="shift-end" className="block text-xs font-medium text-slate-700">
                    End Time *
                  </label>
                  <input
                    id="shift-end"
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="break-start" className="block text-xs font-medium text-slate-700">
                    Break Start (Optional)
                  </label>
                  <input
                    id="break-start"
                    type="time"
                    value={breakStart}
                    onChange={(e) => setBreakStart(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="break-end" className="block text-xs font-medium text-slate-700">
                    Break End (Optional)
                  </label>
                  <input
                    id="break-end"
                    type="time"
                    value={breakEnd}
                    onChange={(e) => setBreakEnd(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="shift-eff-date" className="block text-xs font-medium text-slate-700">
                  Specific Override Date (Optional)
                </label>
                <input
                  id="shift-eff-date"
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Leave blank for a recurring weekly schedule.
                </p>
              </div>

              <button
                type="submit"
                disabled={creating || !selectedDoctorId}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving Shift...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Add Shift
                  </>
                )}
              </button>
            </form>
          </section>
        </div>

        {/* Right: Weekly Schedule View */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <CalendarClock className="h-4 w-4 text-indigo-600" />
              Weekly Schedule ({visibleShifts.length})
            </h2>

            <div className="flex items-center gap-2">
              {['ALL', 'ACTIVE', 'INACTIVE'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    statusFilter === tab
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab === 'ALL' ? 'All' : tab === 'ACTIVE' ? 'Active' : 'Inactive'}
                </button>
              ))}
            </div>
          </div>

          {toggleError && <ErrorBanner message={toggleError} />}
          {dataState.loading && <LoadingSpinner label="Loading shifts from Google Sheets..." />}
          {!dataState.loading && dataState.error && (
            <ErrorBanner message={dataState.error} onRetry={() => loadData()} />
          )}

          {!dataState.loading && !dataState.error && visibleShifts.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-600">
              No shifts configured for this selection yet.
            </div>
          )}

          {!dataState.loading && !dataState.error && visibleShifts.length > 0 && (
            <div className="space-y-4">
              {DAYS_OF_WEEK.map((day) => {
                const dayShifts = shiftsByDay.get(day) || [];
                if (dayShifts.length === 0) return null;
                return (
                  <div key={day} className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {day}
                    </h3>
                    <div className="space-y-2">
                      {dayShifts.map((shift) => {
                        const docName =
                          doctorMap.get(shift.doctor_id)?.full_name || shift.doctor_id;
                        const isEditing = editingShiftId === shift.shift_id;
                        const isConfirming = confirmDeactivateId === shift.shift_id;

                        return (
                          <div
                            key={shift.shift_id}
                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                          >
                            {isEditing ? (
                              <form onSubmit={handleSaveEdit} className="space-y-3" noValidate>
                                {editError && <ErrorBanner message={editError} />}
                                <div className="grid gap-3 sm:grid-cols-3">
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700">
                                      Day
                                    </label>
                                    <select
                                      value={editDay}
                                      onChange={(e) => setEditDay(e.target.value)}
                                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                    >
                                      {DAYS_OF_WEEK.map((d) => (
                                        <option key={d} value={d}>
                                          {d}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700">
                                      Start Time
                                    </label>
                                    <input
                                      type="time"
                                      value={editStart}
                                      onChange={(e) => setEditStart(e.target.value)}
                                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700">
                                      End Time
                                    </label>
                                    <input
                                      type="time"
                                      value={editEnd}
                                      onChange={(e) => setEditEnd(e.target.value)}
                                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700">
                                      Break Start
                                    </label>
                                    <input
                                      type="time"
                                      value={editBreakStart}
                                      onChange={(e) => setEditBreakStart(e.target.value)}
                                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700">
                                      Break End
                                    </label>
                                    <input
                                      type="time"
                                      value={editBreakEnd}
                                      onChange={(e) => setEditBreakEnd(e.target.value)}
                                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700">
                                      Override Date
                                    </label>
                                    <input
                                      type="date"
                                      value={editEffectiveDate}
                                      onChange={(e) => setEditEffectiveDate(e.target.value)}
                                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                    />
                                  </div>
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    type="submit"
                                    disabled={savingEdit}
                                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                                  >
                                    {savingEdit ? 'Saving...' : 'Save Changes'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingShiftId('')}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <div className="space-y-2">
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-sm font-semibold text-slate-900">
                                        {shift.start_time} – {shift.end_time}
                                      </span>
                                      <span
                                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                          shift.is_active
                                            ? 'bg-emerald-50 text-emerald-700'
                                            : 'bg-slate-200 text-slate-700'
                                        }`}
                                      >
                                        {shift.is_active ? 'Active' : 'Inactive'}
                                      </span>
                                      {shift.effective_date && (
                                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                                          Date: {shift.effective_date}
                                        </span>
                                      )}
                                      {shift.delay_minutes > 0 && (
                                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                          +{shift.delay_minutes}m delay
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-1 text-xs text-slate-600">{docName}</p>
                                    {shift.break_start && shift.break_end && (
                                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
                                        <Coffee className="h-3.5 w-3.5 text-amber-600" />
                                        Break: {shift.break_start} – {shift.break_end}
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => startEdit(shift)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                      Edit
                                    </button>

                                    {shift.is_active ? (
                                      <button
                                        type="button"
                                        disabled={togglingId === shift.shift_id}
                                        onClick={() => setConfirmDeactivateId(shift.shift_id)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                      >
                                        <Power className="h-3.5 w-3.5" />
                                        Deactivate
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={togglingId === shift.shift_id}
                                        onClick={() => handleToggleActive(shift, true)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                                      >
                                        <Power className="h-3.5 w-3.5" />
                                        Activate
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {isConfirming && (
                                  <div className="flex flex-col gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900 sm:flex-row sm:items-center sm:justify-between">
                                    <span>Confirm deactivation of this shift?</span>
                                    <div className="flex gap-2">
                                      <button
                                        type="button"
                                        onClick={() => handleToggleActive(shift, false)}
                                        className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white"
                                      >
                                        Confirm
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeactivateId('')}
                                        className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 font-semibold text-rose-800"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
