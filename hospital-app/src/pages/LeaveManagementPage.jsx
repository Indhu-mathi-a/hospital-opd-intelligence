import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarOff,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { ErrorBanner } from '../components/ErrorBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAsyncState } from '../hooks/useAsyncState';
import { adminService } from '../services/adminService';
import { extractApiError } from '../utils/errorParser';

export function LeaveManagementPage() {
  const dataState = useAsyncState({ doctors: [], shifts: [], scheduleChanges: [] });

  const [doctorFilter, setDoctorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  // Record Leave form
  const [doctorId, setDoctorId] = useState('');
  const [leaveDate, setLeaveDate] = useState('');
  const [leaveEndDate, setLeaveEndDate] = useState('');
  const [startTime, setStartTime] = useState('00:00');
  const [endTime, setEndTime] = useState('23:59');
  const [leaveType, setLeaveType] = useState('Planned');
  const [leaveReason, setLeaveReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [overlapAlert, setOverlapAlert] = useState(null);

  const [confirmCancelId, setConfirmCancelId] = useState('');
  const [cancellingId, setCancellingId] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [reviewingId, setReviewingId] = useState('');
  const [reviewError, setReviewError] = useState('');

  const loadData = useCallback(
    (signal) => {
      dataState
        .run(async () => {
          const [doctors, shifts, scheduleChanges] = await Promise.all([
            adminService.listDoctors({ activeOnly: false, signal }),
            adminService.listShifts({ signal }),
            adminService.listScheduleChanges({ signal }),
          ]);
          return { doctors, shifts, scheduleChanges };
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
  const doctorMap = useMemo(() => {
    const m = new Map();
    for (const d of doctors) m.set(d.doctor_id, d);
    return m;
  }, [doctors]);

  useEffect(() => {
    if (!doctorId && activeDoctors.length > 0) {
      setDoctorId(activeDoctors[0].doctor_id);
    }
  }, [doctorId, activeDoctors]);

  const leaveRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return (dataState.data?.shifts || [])
      .filter((s) => s.is_leave)
      .filter((lv) => {
        if (doctorFilter && lv.doctor_id !== doctorFilter) return false;
        if (statusFilter === 'ACTIVE' && !lv.is_active) return false;
        if (statusFilter === 'CANCELLED' && lv.is_active) return false;
        if (!q) return true;
        const docName = doctorMap.get(lv.doctor_id)?.full_name || '';
        return (
          docName.toLowerCase().includes(q) ||
          (lv.leave_reason || '').toLowerCase().includes(q) ||
          (lv.effective_date || '').includes(q)
        );
      })
      .sort((a, b) => (b.effective_date || '').localeCompare(a.effective_date || ''));
  }, [dataState.data?.shifts, doctorFilter, statusFilter, searchTerm, doctorMap]);

  const pendingScheduleChanges = useMemo(
    () => (dataState.data?.scheduleChanges || []).filter((c) => c.status === 'PENDING_REVIEW'),
    [dataState.data?.scheduleChanges]
  );

  const handleRecordLeave = async (e) => {
    e.preventDefault();
    setSubmitError('');
    setActionNotice('');
    setOverlapAlert(null);

    if (!doctorId) {
      setSubmitError('Please select a doctor.');
      return;
    }
    if (!leaveDate) {
      setSubmitError('Please select a leave start date.');
      return;
    }
    const endDt = leaveEndDate || leaveDate;
    if (endDt < leaveDate) {
      setSubmitError('Leave end date must be on or after start date.');
      return;
    }
    if (startTime >= endTime) {
      setSubmitError('Leave end time must be after start time.');
      return;
    }
    if (leaveReason.trim().length < 2) {
      setSubmitError('Please enter a leave reason.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await adminService.recordLeave({
        doctor_id: doctorId,
        leave_date: leaveDate,
        leave_end_date: endDt,
        start_time: startTime,
        end_time: endTime,
        leave_reason: `[${leaveType}] ${leaveReason.trim()}`,
      });
      setLeaveReason('');
      setLeaveEndDate('');
      setActionNotice(`Recorded ${result.leaves.length} leave day(s).`);
      if (result.affected_appointment_count > 0) {
        setOverlapAlert(result);
      }
      loadData();
    } catch (err) {
      setSubmitError(extractApiError(err, 'Unable to record leave.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelLeave = async (shiftId) => {
    setCancelError('');
    setActionNotice('');
    setCancellingId(shiftId);
    try {
      await adminService.cancelLeave(shiftId);
      setConfirmCancelId('');
      setActionNotice('Leave record cancelled and preserved in leave history.');
      loadData();
    } catch (err) {
      setCancelError(extractApiError(err, 'Unable to cancel leave record.'));
    } finally {
      setCancellingId('');
    }
  };

  const handleReviewProposal = async (changeId, approve) => {
    setReviewError('');
    setActionNotice('');
    setReviewingId(changeId);
    try {
      const res = await adminService.reviewScheduleChange(changeId, {
        approve,
        review_notes: approve
          ? 'Approved via Leave Management'
          : 'Rejected via Leave Management',
      });
      setActionNotice(`Schedule change ${res.change_id} marked ${res.status}.`);
      loadData();
    } catch (err) {
      setReviewError(extractApiError(err, 'Unable to review schedule change proposal.'));
    } finally {
      setReviewingId('');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Admin Dashboard
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Doctor Leave Management
            </h1>
            <p className="text-sm text-slate-600">
              Record planned or emergency leaves, detect overlapping appointments, and review
              reschedule proposals.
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
          <button type="button" onClick={() => setActionNotice('')} aria-label="Dismiss notice">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {overlapAlert && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">
                {overlapAlert.affected_appointment_count} existing appointment(s) overlap this
                leave.
              </p>
              <p className="mt-1 text-xs">
                Appointments were preserved untouched. ScheduleChange proposal(s){' '}
                <span className="font-mono font-semibold">
                  {overlapAlert.schedule_change_ids.join(', ')}
                </span>{' '}
                were created for explicit Admin review below.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Record Leave Form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm self-start">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Plus className="h-4 w-4 text-blue-600" />
            Record Doctor Leave
          </h2>

          {submitError && (
            <div className="mt-3">
              <ErrorBanner message={submitError} />
            </div>
          )}

          {!dataState.loading && activeDoctors.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              No active doctors configured yet.
            </div>
          ) : (
            <form onSubmit={handleRecordLeave} className="mt-4 space-y-3.5" noValidate>
              <div>
                <label htmlFor="leave-doctor" className="block text-xs font-medium text-slate-700">
                  Doctor *
                </label>
                <select
                  id="leave-doctor"
                  required
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select doctor...</option>
                  {activeDoctors.map((doc) => (
                    <option key={doc.doctor_id} value={doc.doctor_id}>
                      {doc.full_name} ({doc.specialization})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="leave-start" className="block text-xs font-medium text-slate-700">
                    Start Date *
                  </label>
                  <input
                    id="leave-start"
                    type="date"
                    required
                    value={leaveDate}
                    onChange={(e) => setLeaveDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="leave-end" className="block text-xs font-medium text-slate-700">
                    End Date
                  </label>
                  <input
                    id="leave-end"
                    type="date"
                    min={leaveDate || undefined}
                    value={leaveEndDate}
                    onChange={(e) => setLeaveEndDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="leave-stime" className="block text-xs font-medium text-slate-700">
                    From Time
                  </label>
                  <input
                    id="leave-stime"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="leave-etime" className="block text-xs font-medium text-slate-700">
                    To Time
                  </label>
                  <input
                    id="leave-etime"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="leave-type" className="block text-xs font-medium text-slate-700">
                  Leave Category
                </label>
                <select
                  id="leave-type"
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="Planned">Planned Leave</option>
                  <option value="Emergency">Emergency Leave</option>
                </select>
              </div>

              <div>
                <label htmlFor="leave-reason" className="block text-xs font-medium text-slate-700">
                  Reason *
                </label>
                <textarea
                  id="leave-reason"
                  rows={2}
                  required
                  minLength={2}
                  maxLength={230}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Conference, personal, emergency..."
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !doctorId}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Recording Leave...
                  </>
                ) : (
                  'Record Leave'
                )}
              </button>
            </form>
          )}
        </section>

        {/* Right: Leave History + Pending ScheduleChanges Review */}
        <div className="space-y-6 lg:col-span-2">
          {pendingScheduleChanges.length > 0 && (
            <section className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm space-y-4">
              <h2 className="flex items-center gap-2 text-base font-semibold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Pending Schedule Change Reviews ({pendingScheduleChanges.length})
              </h2>
              {reviewError && <ErrorBanner message={reviewError} />}
              <div className="space-y-3">
                {pendingScheduleChanges.map((chg) => {
                  const docName = doctorMap.get(chg.doctor_id)?.full_name || chg.doctor_id;
                  return (
                    <div
                      key={chg.change_id}
                      className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {docName} • {chg.change_date} ({chg.start_time} – {chg.end_time})
                        </span>
                        <span className="font-mono text-slate-500">{chg.change_id}</span>
                      </div>
                      <p className="text-slate-700">Reason: {chg.reason}</p>
                      <p className="font-medium text-slate-800">
                        Affected appointments: {chg.affected_appointment_ids.length}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          disabled={reviewingId === chg.change_id}
                          onClick={() => handleReviewProposal(chg.change_id, true)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Approve Reschedules &amp; Notify Patients
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === chg.change_id}
                          onClick={() => handleReviewProposal(chg.change_id, false)}
                          className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <CalendarOff className="h-4 w-4 text-blue-600" />
                Leave History ({leaveRecords.length})
              </h2>
              <div className="flex gap-2">
                {['ALL', 'ACTIVE', 'CANCELLED'].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      statusFilter === tab
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab === 'ALL' ? 'All' : tab === 'ACTIVE' ? 'Active' : 'Cancelled'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search leave reason, doctor, or date..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
                />
              </div>
              <select
                value={doctorFilter}
                onChange={(e) => setDoctorFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">All Doctors</option>
                {doctors.map((d) => (
                  <option key={d.doctor_id} value={d.doctor_id}>
                    {d.full_name}
                  </option>
                ))}
              </select>
            </div>

            {cancelError && <ErrorBanner message={cancelError} />}
            {dataState.loading && <LoadingSpinner label="Loading leave history..." />}
            {!dataState.loading && dataState.error && (
              <ErrorBanner message={dataState.error} onRetry={() => loadData()} />
            )}

            {!dataState.loading && !dataState.error && leaveRecords.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-600">
                No leave records found in Google Sheets.
              </div>
            )}

            {!dataState.loading && !dataState.error && leaveRecords.length > 0 && (
              <div className="space-y-3">
                {leaveRecords.map((lv) => {
                  const docName = doctorMap.get(lv.doctor_id)?.full_name || lv.doctor_id;
                  const isConfirming = confirmCancelId === lv.shift_id;
                  return (
                    <div
                      key={lv.shift_id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {lv.effective_date} ({lv.start_time} – {lv.end_time})
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                lv.is_active
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {lv.is_active ? 'Active Leave' : 'Cancelled'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-medium text-slate-700">{docName}</p>
                          <p className="mt-0.5 text-xs text-slate-600">{lv.leave_reason}</p>
                        </div>

                        {lv.is_active && (
                          <button
                            type="button"
                            disabled={cancellingId === lv.shift_id}
                            onClick={() => setConfirmCancelId(lv.shift_id)}
                            className="inline-flex items-center gap-1 self-start rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <XCircle className="h-3.5 w-3.5 text-rose-600" />
                            Cancel Leave
                          </button>
                        )}
                      </div>

                      {isConfirming && (
                        <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                          <span>Cancel this leave and restore slot availability?</span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleCancelLeave(lv.shift_id)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white"
                            >
                              Confirm Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId('')}
                              className="rounded-lg border border-amber-200 bg-white px-2.5 py-1 font-semibold text-amber-900"
                            >
                              Keep
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
