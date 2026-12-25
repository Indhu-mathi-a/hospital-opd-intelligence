import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  TimerReset,
  X,
} from 'lucide-react';
import { ErrorBanner } from '../components/ErrorBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAsyncState } from '../hooks/useAsyncState';
import { useAuth } from '../hooks/useAuth';
import { adminService } from '../services/adminService';
import { extractApiError } from '../utils/errorParser';

function getTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function DelayManagementPage() {
  const { user } = useAuth();
  const isDoctorOnly = user?.role === 'DOCTOR';
  const dataState = useAsyncState({ doctors: [], shifts: [], history: [] });

  const [doctorId, setDoctorId] = useState(user?.doctor_id || '');
  const [queueDate, setQueueDate] = useState(() => getTodayIso());
  const [delayMinutes, setDelayMinutes] = useState('15');
  const [reason, setReason] = useState('');
  const [filterDoctorId, setFilterDoctorId] = useState(isDoctorOnly ? user?.doctor_id || '' : '');
  const [filterDate, setFilterDate] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const loadData = useCallback(
    (signal) => {
      dataState
        .run(async () => {
          const [doctors, shifts, history] = await Promise.all([
            adminService.listDoctors({ activeOnly: false, signal }),
            adminService.listShifts({ signal }),
            adminService.listDelayHistory({ signal }),
          ]);
          return { doctors, shifts, history };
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
    if (!doctorId && !isDoctorOnly && activeDoctors.length > 0) {
      setDoctorId(activeDoctors[0].doctor_id);
    }
  }, [doctorId, isDoctorOnly, activeDoctors]);

  const activeDelays = useMemo(() => {
    const shifts = (dataState.data?.shifts || []).filter(
      (s) => s.is_active && !s.is_leave && s.delay_minutes > 0
    );
    const byDoctor = new Map();
    for (const s of shifts) {
      if (isDoctorOnly && s.doctor_id !== user?.doctor_id) continue;
      const existing = byDoctor.get(s.doctor_id);
      if (!existing || s.delay_minutes > existing.delay_minutes) {
        byDoctor.set(s.doctor_id, s);
      }
    }
    return Array.from(byDoctor.values());
  }, [dataState.data?.shifts, isDoctorOnly, user?.doctor_id]);

  const filteredHistory = useMemo(() => {
    return (dataState.data?.history || []).filter((item) => {
      if (filterDoctorId && item.doctor_id !== filterDoctorId) return false;
      if (filterDate && item.queue_date !== filterDate) return false;
      return true;
    });
  }, [dataState.data?.history, filterDoctorId, filterDate]);

  const submitDelayUpdate = async ({ targetDoctorId, targetDate, minutes, note }) => {
    setSubmitError('');
    setActionNotice('');
    setSubmitting(true);
    try {
      await adminService.reportDelay({
        doctor_id: targetDoctorId,
        queue_date: targetDate,
        delay_minutes: minutes,
        reason: note,
      });
      setActionNotice(
        minutes === 0
          ? `Delay resolved for ${doctorMap.get(targetDoctorId)?.full_name || targetDoctorId} on ${targetDate}.`
          : `Reported ${minutes}-minute delay for ${
              doctorMap.get(targetDoctorId)?.full_name || targetDoctorId
            } on ${targetDate}.`
      );
      if (minutes > 0) setReason('');
      loadData();
    } catch (err) {
      setSubmitError(extractApiError(err, 'Unable to update delay status.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const parsedMin = Number(delayMinutes);
    if (!doctorId) {
      setSubmitError('Please select a doctor.');
      return;
    }
    if (!queueDate) {
      setSubmitError('Please select the affected date.');
      return;
    }
    if (!Number.isInteger(parsedMin) || parsedMin < 0 || parsedMin > 360) {
      setSubmitError('Delay minutes must be a whole number between 0 and 360.');
      return;
    }
    await submitDelayUpdate({
      targetDoctorId: doctorId,
      targetDate: queueDate,
      minutes: parsedMin,
      note: reason.trim(),
    });
  };

  const backPath = user?.role === 'ADMIN' ? '/admin' : '/workspace';

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <Link
              to={backPath}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to {user?.role === 'ADMIN' ? 'Admin Dashboard' : 'Workspace'}
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Doctor Delay Management
            </h1>
            <p className="text-sm text-slate-600">
              Report or resolve consultation delays and preserve historical delay events in AuditLog.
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Report / Resolve Delay */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm self-start">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Clock className="h-4 w-4 text-blue-600" />
            Report or Resolve Delay
          </h2>

          {submitError && (
            <div className="mt-3">
              <ErrorBanner message={submitError} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5" noValidate>
            <div>
              <label htmlFor="delay-doctor" className="block text-xs font-medium text-slate-700">
                Doctor *
              </label>
              <select
                id="delay-doctor"
                disabled={isDoctorOnly}
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                <option value="">Select doctor...</option>
                {activeDoctors.map((d) => (
                  <option key={d.doctor_id} value={d.doctor_id}>
                    {d.full_name} ({d.specialization})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="delay-date" className="block text-xs font-medium text-slate-700">
                Affected Date *
              </label>
              <input
                id="delay-date"
                type="date"
                required
                value={queueDate}
                onChange={(e) => setQueueDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="delay-minutes" className="block text-xs font-medium text-slate-700">
                Expected Delay (Minutes, 0 to resolve) *
              </label>
              <input
                id="delay-minutes"
                type="number"
                min={0}
                max={360}
                required
                value={delayMinutes}
                onChange={(e) => setDelayMinutes(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="delay-reason" className="block text-xs font-medium text-slate-700">
                Reason (Optional)
              </label>
              <textarea
                id="delay-reason"
                rows={2}
                maxLength={250}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ward round, emergency case, resolved..."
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
                  Updating Delay...
                </>
              ) : (
                'Update Delay Status'
              )}
            </button>
          </form>
        </section>

        {/* Right: Active Delays + Historical Log */}
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <TimerReset className="h-4 w-4 text-amber-600" />
              Currently Active Delays ({activeDelays.length})
            </h2>

            {activeDelays.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                No active doctor delays currently flagged on shifts.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeDelays.map((s) => {
                  const docName = doctorMap.get(s.doctor_id)?.full_name || s.doctor_id;
                  return (
                    <div
                      key={s.shift_id}
                      className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {docName} — +{s.delay_minutes} minutes
                        </p>
                        <p className="text-slate-600">
                          Shift: {s.effective_date || s.day_of_week} ({s.start_time} – {s.end_time})
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          submitDelayUpdate({
                            targetDoctorId: s.doctor_id,
                            targetDate: s.effective_date || getTodayIso(),
                            minutes: 0,
                            note: 'Delay resolved',
                          })
                        }
                        className="self-start rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 sm:self-auto"
                      >
                        Resolve Delay (0 min)
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Historical Delay Log ({filteredHistory.length})
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                disabled={isDoctorOnly}
                value={filterDoctorId}
                onChange={(e) => setFilterDoctorId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                <option value="">All Doctors</option>
                {doctors.map((d) => (
                  <option key={d.doctor_id} value={d.doctor_id}>
                    {d.full_name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            {dataState.loading && <LoadingSpinner label="Loading delay history..." />}
            {!dataState.loading && dataState.error && (
              <ErrorBanner message={dataState.error} onRetry={() => loadData()} />
            )}

            {!dataState.loading && !dataState.error && filteredHistory.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
                No historical delay events recorded in AuditLog yet.
              </div>
            )}

            {!dataState.loading && !dataState.error && filteredHistory.length > 0 && (
              <div className="space-y-2.5">
                {filteredHistory.map((item) => (
                  <div
                    key={item.audit_id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {item.doctor_name} • {item.queue_date}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          item.resolved
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {item.resolved ? 'Resolved (0 min)' : `+${item.delay_minutes} min delay`}
                      </span>
                    </div>
                    {item.reason && <p className="mt-1 text-slate-700">Reason: {item.reason}</p>}
                    <p className="mt-1 text-[11px] text-slate-400">
                      Recorded by {item.actor_role} • {item.created_at}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
