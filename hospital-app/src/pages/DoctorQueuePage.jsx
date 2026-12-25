import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  PhoneCall,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Stethoscope,
  UserX,
} from 'lucide-react';
import { ErrorBanner } from '../components/ErrorBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAsyncState } from '../hooks/useAsyncState';
import { useAuth } from '../hooks/useAuth';
import { adminService } from '../services/adminService';
import { deskService } from '../services/deskService';
import { extractApiError } from '../utils/errorParser';

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function DoctorQueuePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const todayIso = useMemo(() => getTodayIso(), []);

  const [queueDate, setQueueDate] = useState(todayIso);
  const [selectedDoctorId, setSelectedDoctorId] = useState(user?.doctor_id || '');
  const [doctors, setDoctors] = useState([]);

  const queueState = useAsyncState(null);
  const deskState = useAsyncState(null);

  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState(null);

  useEffect(() => {
    if (!isAdmin) {
      setSelectedDoctorId(user?.doctor_id || '');
      return undefined;
    }
    const controller = new AbortController();
    adminService
      .listDoctors({ activeOnly: true, signal: controller.signal })
      .then((list) => {
        setDoctors(list);
        if (!selectedDoctorId && list.length > 0) {
          setSelectedDoctorId(list[0].doctor_id);
        }
      })
      .catch(() => {});
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, user?.doctor_id]);

  const effectiveDoctorId = isAdmin ? selectedDoctorId : user?.doctor_id || '';

  const loadDoctorQueue = useCallback(
    (signal) => {
      if (!effectiveDoctorId) return;
      queueState
        .run(() =>
          deskService.getDoctorQueue(effectiveDoctorId, {
            queueDate,
            signal,
          })
        )
        .catch(() => {});
      deskState
        .run(() =>
          deskService.getDeskOverview({
            queueDate,
            doctorId: effectiveDoctorId,
            signal,
          })
        )
        .catch(() => {});
    },
    [effectiveDoctorId, queueDate, queueState.run, deskState.run]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadDoctorQueue(controller.signal);
    return () => controller.abort();
  }, [loadDoctorQueue]);

  const executeQueueAction = async ({ type, targetId }) => {
    setActionBusy(true);
    setActionError('');
    setActionSuccess('');
    try {
      if (type === 'call-next') {
        const tok = await deskService.callNextPatient(effectiveDoctorId, { queueDate });
        setActionSuccess(`Called token ${tok.token_code}.`);
      } else if (type === 'start') {
        const tok = await deskService.startConsultation(targetId);
        setActionSuccess(`Started consultation for token ${tok.token_code}.`);
      } else if (type === 'complete') {
        const tok = await deskService.completeConsultation(targetId);
        setActionSuccess(`Completed consultation for token ${tok.token_code}.`);
      } else if (type === 'skip') {
        const tok = await deskService.skipPatient(targetId);
        setActionSuccess(`Skipped token ${tok.token_code}.`);
      } else if (type === 'recall') {
        const tok = await deskService.recallPatient(targetId);
        setActionSuccess(`Re-called skipped token ${tok.token_code}.`);
      } else if (type === 'no-show') {
        const tok = await deskService.markNoShow(targetId);
        setActionSuccess(`Marked token ${tok.token_code} as NO_SHOW.`);
      } else if (type === 'availability') {
        const doc = await deskService.updateDoctorAvailability(effectiveDoctorId, targetId);
        setActionSuccess(`Updated doctor availability to ${doc.availability_status}.`);
      }
      loadDoctorQueue();
    } catch (err) {
      setActionError(extractApiError(err, 'Unable to update consultation queue.'));
    } finally {
      setActionBusy(false);
      setPendingConfirm(null);
    }
  };

  if (!effectiveDoctorId && !isAdmin) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Your staff account is not linked to an active doctor profile. Ask a Hospital Admin to link your profile in Staff Management.
      </div>
    );
  }

  const queueData = queueState.data;
  const allDoctorItems = deskState.data?.queue_items || [];
  const skippedItems = allDoctorItems.filter((item) => item.status === 'SKIPPED');
  const closedItems = allDoctorItems.filter((item) =>
    ['COMPLETED', 'NO_SHOW', 'CANCELLED'].includes(item.status)
  );
  const calledItem = queueData?.waiting_tokens?.find((t) => t.status === 'CALLED') || null;
  const waitingOnly = queueData?.waiting_tokens?.filter((t) => t.status === 'WAITING') || [];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-blue-100/90 bg-gradient-to-br from-[#eaf2ff] via-[#f5f9ff] to-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_12px_30px_-10px_rgba(37,99,235,0.1)] sm:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Admin Home
                </Link>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-white/90 px-3 py-1 text-xs font-semibold text-blue-700 shadow-2xs">
                <Stethoscope className="h-3.5 w-3.5" />
                Doctor Consultation Queue
              </span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {queueData ? queueData.doctor_name : 'My OPD Queue'}
            </h1>
            {queueData && (
              <p className="text-xs text-slate-600">
                Availability: <span className="font-semibold">{queueData.availability_status}</span> •
                Avg Consultation: <span className="font-semibold">{queueData.consultation_duration_min} min</span>
                {queueData.active_delay_minutes > 0 && (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                    Active Delay: +{queueData.active_delay_minutes} min
                  </span>
                )}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && (
              <select
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
              >
                <option value="">Select Doctor</option>
                {doctors.map((d) => (
                  <option key={d.doctor_id} value={d.doctor_id}>
                    {d.full_name}
                  </option>
                ))}
              </select>
            )}

            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
              <span>Status:</span>
              <select
                value={queueData?.availability_status || 'AVAILABLE'}
                disabled={!effectiveDoctorId || actionBusy}
                onChange={(e) =>
                  executeQueueAction({ type: 'availability', targetId: e.target.value })
                }
                className="bg-transparent font-semibold text-slate-900 focus:outline-none"
              >
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="ON_BREAK">ON_BREAK</option>
                <option value="UNAVAILABLE">UNAVAILABLE</option>
                <option value="DELAYED" disabled>
                  DELAYED (via Delays)
                </option>
                <option value="IN_CONSULTATION" disabled>
                  IN_CONSULTATION
                </option>
              </select>
            </label>

            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
              <Clock className="h-3.5 w-3.5 text-slate-500" />
              <input
                type="date"
                value={queueDate}
                onChange={(e) => setQueueDate(e.target.value)}
                className="bg-transparent font-semibold text-slate-900 focus:outline-none"
              />
            </label>

            <button
              type="button"
              onClick={() => loadDoctorQueue()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-[#1b3687] hover:border-[#1b3687]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${queueState.loading ? 'animate-spin' : ''}`} />
              Refresh Queue
            </button>

            <button
              type="button"
              disabled={!effectiveDoctorId || Boolean(calledItem) || actionBusy}
              onClick={() =>
                setPendingConfirm({
                  type: 'call-next',
                  targetId: effectiveDoctorId,
                  title: 'Call next waiting patient?',
                  description: `Advances the next WAITING token on ${queueDate} to CALLED.`,
                })
              }
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#77e58c] px-5 py-2 text-xs font-bold text-[#0b2347] hover:bg-[#5fd877] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              Call Next Patient
            </button>
          </div>
        </div>
      </section>

      {queueState.error && <ErrorBanner message={queueState.error} onRetry={() => loadDoctorQueue()} />}
      {actionError && <ErrorBanner message={actionError} />}
      {actionSuccess && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>{actionSuccess}</span>
          </div>
          <button type="button" onClick={() => setActionSuccess('')} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {pendingConfirm && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-sm text-amber-950">
              <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-700" />
              <div>
                <p className="font-semibold">{pendingConfirm.title}</p>
                <p className="text-xs text-amber-800">{pendingConfirm.description}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => executeQueueAction(pendingConfirm)}
                className="rounded-xl bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                {actionBusy ? 'Updating...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {queueState.loading && !queueData ? (
        <LoadingSpinner label="Loading assigned OPD consultation queue..." />
      ) : (
        <>
          {/* Current In-Consultation + Called Spotlight */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="min-w-0 rounded-2xl border-2 border-[#1b3687]/30 bg-white p-5 shadow-2xs">
              <h2 className="text-sm font-bold text-[#1b3687]">Currently In Consultation</h2>
              {queueData?.current_token ? (
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-mono text-lg font-bold text-slate-900">
                      {queueData.current_token.token_code}
                    </p>
                    <p className="text-sm font-semibold text-slate-800">
                      {queueData.current_token.patient_name}
                    </p>
                    <p className="text-xs text-slate-500">
                      Slot {queueData.current_token.slot_time} • {queueData.current_token.booking_type}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      setPendingConfirm({
                        type: 'complete',
                        targetId: queueData.current_token.token_id,
                        title: `Complete consultation for ${queueData.current_token.token_code}?`,
                        description: 'Marks this consultation COMPLETED and recalculates remaining waiting estimates.',
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Complete Consultation
                  </button>
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-500">No patient is currently in consultation.</p>
              )}
            </section>

            <section className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-sky-900">Called / Awaiting Entry</h2>
              {calledItem ? (
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-mono text-lg font-bold text-slate-900">{calledItem.token_code}</p>
                    <p className="text-sm font-semibold text-slate-800">{calledItem.patient_name}</p>
                    <p className="text-xs text-slate-500">Slot {calledItem.slot_time}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        setPendingConfirm({
                          type: 'start',
                          targetId: calledItem.token_id,
                          title: `Start consultation for ${calledItem.token_code}?`,
                          description: 'Moves token from CALLED to IN_CONSULTATION.',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Start
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        setPendingConfirm({
                          type: 'skip',
                          targetId: calledItem.token_id,
                          title: `Skip ${calledItem.token_code}?`,
                          description: 'Moves called patient to SKIPPED queue.',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-800"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      Skip
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        setPendingConfirm({
                          type: 'no-show',
                          targetId: calledItem.token_id,
                          title: `Mark ${calledItem.token_code} as NO-SHOW?`,
                          description: 'Closes this appointment as NO_SHOW.',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700"
                    >
                      <UserX className="h-3.5 w-3.5" />
                      No-Show
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-500">
                  No patient currently called. Click &ldquo;Call Next Patient&rdquo; when ready.
                </p>
              )}
            </section>
          </div>

          {/* Waiting Queue Table */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Waiting Queue ({waitingOnly.length})
              </h2>
              <div className="text-xs text-slate-500">
                Completed today: <span className="font-semibold text-emerald-700">{queueData?.completed_count ?? 0}</span> •
                No-show: <span className="font-semibold text-rose-700">{queueData?.no_show_count ?? 0}</span>
              </div>
            </div>

            {waitingOnly.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No waiting patients in queue for {queueDate}.
              </p>
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="space-y-3 md:hidden">
                  {waitingOnly.map((item) => (
                    <div
                      key={item.token_id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-slate-900">
                          #{item.queue_position} • {item.token_code}
                        </span>
                        <span className="text-slate-600">~{item.estimated_wait_minutes} min</span>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900">{item.patient_name}</p>
                        <p className="text-slate-600">
                          {item.slot_time} • {item.booking_type}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({
                              type: 'skip',
                              targetId: item.token_id,
                              title: `Skip token ${item.token_code}?`,
                              description: 'Moves patient to skipped list.',
                            })
                          }
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-2 font-semibold text-orange-800"
                        >
                          <SkipForward className="h-3.5 w-3.5" />
                          Skip
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingConfirm({
                              type: 'no-show',
                              targetId: item.token_id,
                              title: `Mark ${item.token_code} as NO-SHOW?`,
                              description: 'Marks token and appointment as NO_SHOW.',
                            })
                          }
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 font-semibold text-rose-700"
                        >
                          <UserX className="h-3.5 w-3.5" />
                          No-Show
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Pos</th>
                        <th className="px-3 py-2.5 font-semibold">Token</th>
                        <th className="px-3 py-2.5 font-semibold">Patient</th>
                        <th className="px-3 py-2.5 font-semibold">Slot / Type</th>
                        <th className="px-3 py-2.5 font-semibold">Est. Wait</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {waitingOnly.map((item) => (
                        <tr key={item.token_id}>
                          <td className="px-3 py-2.5 font-semibold">#{item.queue_position}</td>
                          <td className="px-3 py-2.5 font-mono font-bold text-slate-900">
                            {item.token_code}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-900">{item.patient_name}</td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {item.slot_time} • {item.booking_type}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            ~{item.estimated_wait_minutes} min
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingConfirm({
                                    type: 'skip',
                                    targetId: item.token_id,
                                    title: `Skip token ${item.token_code}?`,
                                    description: 'Moves patient to skipped list.',
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 font-semibold text-orange-800"
                              >
                                <SkipForward className="h-3 w-3" />
                                Skip
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingConfirm({
                                    type: 'no-show',
                                    targetId: item.token_id,
                                    title: `Mark ${item.token_code} as NO-SHOW?`,
                                    description: 'Marks token and appointment as NO_SHOW.',
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700"
                              >
                                <UserX className="h-3 w-3" />
                                No-Show
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Skipped Tokens (Re-callable) */}
          {skippedItems.length > 0 && (
            <section className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-bold text-orange-950">
                Skipped Patients ({skippedItems.length})
              </h2>
              <div className="space-y-2">
                {skippedItems.map((item) => (
                  <div
                    key={item.token_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-100 bg-orange-50/50 px-3 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900">{item.token_code}</span>
                      <span className="ml-2 font-semibold text-slate-800">{item.patient_name}</span>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(calledItem) || actionBusy}
                        onClick={() =>
                          setPendingConfirm({
                            type: 'recall',
                            targetId: item.token_id,
                            title: `Re-call skipped token ${item.token_code}?`,
                            description: 'Moves skipped token to CALLED.',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Re-call
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() =>
                          setPendingConfirm({
                            type: 'no-show',
                            targetId: item.token_id,
                            title: `Mark ${item.token_code} as NO-SHOW?`,
                            description: 'Closes skipped token as NO_SHOW.',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700"
                      >
                        <UserX className="h-3 w-3" />
                        No-Show
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Completed & Closed Consultations */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-base font-bold text-slate-900">
              Completed &amp; Closed Patients ({closedItems.length})
            </h2>
            {closedItems.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                No completed or closed tokens yet for {queueDate}.
              </p>
            ) : (
              <>
                <div className="space-y-2 md:hidden">
                  {closedItems.map((item) => (
                    <div
                      key={item.token_id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-mono font-semibold text-slate-900">{item.token_code}</p>
                        <p className="text-slate-700">
                          {item.patient_name} • {item.slot_time || 'WALK_IN'}
                        </p>
                      </div>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          item.status === 'COMPLETED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="hidden overflow-x-auto md:block">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Token</th>
                        <th className="px-3 py-2 font-semibold">Patient</th>
                        <th className="px-3 py-2 font-semibold">Slot</th>
                        <th className="px-3 py-2 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {closedItems.map((item) => (
                        <tr key={item.token_id}>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                            {item.token_code}
                          </td>
                          <td className="px-3 py-2 text-slate-800">{item.patient_name}</td>
                          <td className="px-3 py-2 text-slate-600">{item.slot_time || 'WALK_IN'}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                item.status === 'COMPLETED'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
