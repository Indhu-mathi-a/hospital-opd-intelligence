import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  Calendar,
  Clock,
  RefreshCw,
  Stethoscope,
  Users,
} from 'lucide-react';
import { ErrorBanner } from '../components/ErrorBanner';
import { useAsyncState } from '../hooks/useAsyncState';
import { adminService } from '../services/adminService';

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function AdminDashboardPage() {
  const [reportDate, setReportDate] = useState(() => getTodayIso());
  const reportState = useAsyncState(null);

  const loadReport = useCallback(
    (dateStr, signal) => {
      reportState
        .run(() => adminService.getOperationalReport({ reportDate: dateStr, signal }))
        .catch(() => {});
    },
    [reportState.run]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadReport(reportDate, controller.signal);
    return () => controller.abort();
  }, [reportDate, loadReport]);

  const report = reportState.data;
  const daily = report?.daily_summary;
  const waitStats = report?.waiting_time_analysis;
  const doctorWorkload = report?.doctor_workload || [];
  const departmentVolume = report?.department_volume || [];
  const utilization = report?.staffing_utilization || [];

  const deptNameMap = {};
  for (const d of departmentVolume) {
    deptNameMap[d.department_id] = d.department_name;
  }

  return (
    <div className="space-y-6">
      {/* Report Header */}
      <section className="rounded-3xl border border-blue-100/90 bg-gradient-to-br from-[#eaf2ff] via-[#f5f9ff] to-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_12px_30px_-10px_rgba(37,99,235,0.1)] sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100/80 px-3 py-1 text-xs font-bold text-blue-800">
              <BarChart3 className="h-3.5 w-3.5" />
              Operational Reports &amp; Analytics
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              OPD Performance &amp; Utilization Report
            </h1>
            <p className="text-sm text-slate-600">
              Doctor workload, department volume, waiting-time metrics, and shift utilization
              computed directly from Google Sheets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700">
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <span>Date:</span>
              <input
                id="admin-report-date"
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="bg-transparent font-semibold text-slate-900 focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => loadReport(reportDate)}
              disabled={reportState.loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reportState.loading ? 'animate-spin' : ''}`} />
              Refresh Report
            </button>
          </div>
        </div>
      </section>

      {reportState.loading && !report && (
        <div className="space-y-4 animate-pulse">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="h-28 rounded-2xl border border-slate-200 bg-white p-5" />
            ))}
          </div>
          <div className="h-56 rounded-2xl border border-slate-200 bg-white p-6" />
        </div>
      )}

      {!reportState.loading && reportState.error && (
        <ErrorBanner message={reportState.error} onRetry={() => loadReport(reportDate)} />
      )}

      {report && (
        <>
          {/* Daily Appointment Breakdown */}
          {daily && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Activity className="h-4 w-4 text-blue-600" />
                Appointment Breakdown ({daily.report_date})
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Total</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {daily.total_appointments}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Scheduled</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {daily.scheduled_appointments}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Walk-In</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {daily.walk_in_appointments}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Active Waiting</p>
                  <p className="mt-1 text-xl font-bold text-blue-700">
                    {daily.active_waiting_count}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Completed</p>
                  <p className="mt-1 text-xl font-bold text-emerald-700">
                    {daily.completed_appointments}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Cancelled</p>
                  <p className="mt-1 text-xl font-bold text-amber-700">
                    {daily.cancelled_appointments}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">No-Show</p>
                  <p className="mt-1 text-xl font-bold text-rose-700">
                    {daily.no_show_appointments}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Waiting Time Analysis */}
          {waitStats && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Clock className="h-4 w-4 text-blue-600" />
                Waiting-Time Analysis
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Token Sample Size</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">{waitStats.sample_size}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Avg Estimated Wait</p>
                  <p className="mt-1 text-xl font-bold text-blue-700">
                    {waitStats.avg_estimated_wait_minutes} min
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Min Estimated Wait</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {waitStats.min_estimated_wait_minutes} min
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Max Estimated Wait</p>
                  <p className="mt-1 text-xl font-bold text-amber-700">
                    {waitStats.max_estimated_wait_minutes} min
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Avg Actual Wait</p>
                  <p className="mt-1 text-xl font-bold text-emerald-700">
                    {waitStats.avg_actual_wait_minutes} min
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Doctor Workload & Department Volume */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
                <Stethoscope className="h-4 w-4 text-blue-600" />
                Doctor-Wise Workload ({doctorWorkload.length})
              </h2>
              {doctorWorkload.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  No doctors configured yet.
                </p>
              ) : (
                <>
                  <div className="space-y-2.5 md:hidden">
                    {doctorWorkload.map((doc) => (
                      <div
                        key={doc.doctor_id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between font-bold text-slate-900">
                          <span>{doc.doctor_name}</span>
                          <span>{doc.total_appointments} total</span>
                        </div>
                        <p className="text-slate-500">
                          {deptNameMap[doc.department_id] || doc.department_id}
                        </p>
                        <p className="text-slate-600">
                          Wait: {doc.waiting} • Done: {doc.completed} • Cancelled: {doc.cancelled} •
                          No-Show: {doc.no_show} • Delay: +{doc.total_delay_minutes}m
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Doctor</th>
                          <th className="px-3 py-2 font-semibold">Dept</th>
                          <th className="px-2 py-2 font-semibold">Total</th>
                          <th className="px-2 py-2 font-semibold">Wait</th>
                          <th className="px-2 py-2 font-semibold">Done</th>
                          <th className="px-2 py-2 font-semibold">Cancel</th>
                          <th className="px-2 py-2 font-semibold">Delay</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {doctorWorkload.map((doc) => (
                          <tr key={doc.doctor_id}>
                            <td className="px-3 py-2.5 font-semibold text-slate-900">
                              {doc.doctor_name}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600">
                              {deptNameMap[doc.department_id] || '—'}
                            </td>
                            <td className="px-2 py-2.5 font-semibold">{doc.total_appointments}</td>
                            <td className="px-2 py-2.5 text-amber-700">{doc.waiting}</td>
                            <td className="px-2 py-2.5 text-emerald-700">{doc.completed}</td>
                            <td className="px-2 py-2.5 text-slate-600">{doc.cancelled}</td>
                            <td className="px-2 py-2.5 text-slate-700">
                              {doc.total_delay_minutes > 0 ? `+${doc.total_delay_minutes}m` : '0m'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
                <Building2 className="h-4 w-4 text-blue-600" />
                Department-Wise Patient Volume ({departmentVolume.length})
              </h2>
              {departmentVolume.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  No departments configured yet.
                </p>
              ) : (
                <>
                  <div className="space-y-2.5 md:hidden">
                    {departmentVolume.map((dept) => (
                      <div
                        key={dept.department_id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between font-bold text-slate-900">
                          <span>{dept.department_name}</span>
                          <span>{dept.total_appointments} total</span>
                        </div>
                        <p className="text-slate-600">
                          Completed: {dept.completed} • Cancelled: {dept.cancelled} • No-Show:{' '}
                          {dept.no_show}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Department</th>
                          <th className="px-3 py-2 font-semibold">Total</th>
                          <th className="px-3 py-2 font-semibold">Completed</th>
                          <th className="px-3 py-2 font-semibold">Cancelled</th>
                          <th className="px-3 py-2 font-semibold">No-Show</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {departmentVolume.map((dept) => (
                          <tr key={dept.department_id}>
                            <td className="px-3 py-2.5 font-semibold text-slate-900">
                              {dept.department_name}
                            </td>
                            <td className="px-3 py-2.5 font-semibold">
                              {dept.total_appointments}
                            </td>
                            <td className="px-3 py-2.5 text-emerald-700">{dept.completed}</td>
                            <td className="px-3 py-2.5 text-amber-700">{dept.cancelled}</td>
                            <td className="px-3 py-2.5 text-rose-700">{dept.no_show}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          </div>

          {/* Staffing Utilization */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
              <Users className="h-4 w-4 text-blue-600" />
              Shift Capacity &amp; Staffing Utilization ({utilization.length})
            </h2>
            {utilization.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No doctor staffing utilization data available for {reportDate}.
              </p>
            ) : (
              <>
                <div className="space-y-3 md:hidden">
                  {utilization.map((u) => (
                    <div
                      key={u.doctor_id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between font-bold text-slate-900">
                        <span>{u.doctor_name}</span>
                        <span className="text-blue-700">{u.utilization_percent}%</span>
                      </div>
                      <p className="text-slate-600">
                        Shift: {u.configured_shift_minutes}m • Booked: {u.booked_consultation_minutes}m
                        • Completed: {u.completed_consultation_minutes}m
                      </p>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${Math.min(100, u.utilization_percent)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hidden overflow-x-auto md:block">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Doctor</th>
                        <th className="px-3 py-2 font-semibold">Configured Shift</th>
                        <th className="px-3 py-2 font-semibold">Booked Time</th>
                        <th className="px-3 py-2 font-semibold">Completed Time</th>
                        <th className="px-3 py-2 font-semibold">Utilization</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {utilization.map((u) => (
                        <tr key={u.doctor_id}>
                          <td className="px-3 py-2.5 font-semibold text-slate-900">
                            {u.doctor_name}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {u.configured_shift_minutes} min
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {u.booked_consultation_minutes} min
                          </td>
                          <td className="px-3 py-2.5 text-emerald-700">
                            {u.completed_consultation_minutes} min
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-200">
                                <div
                                  className="h-full rounded-full bg-blue-600"
                                  style={{ width: `${Math.min(100, u.utilization_percent)}%` }}
                                />
                              </div>
                              <span className="font-semibold text-slate-900">
                                {u.utilization_percent}%
                              </span>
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
        </>
      )}
    </div>
  );
}
