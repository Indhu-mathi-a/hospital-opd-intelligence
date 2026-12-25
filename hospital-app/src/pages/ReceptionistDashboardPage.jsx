import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  Search,
  SkipForward,
  Stethoscope,
  Ticket,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  XCircle,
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

function formatTimeStamp(iso) {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const STATUS_BADGE_MAP = {
  WAITING: 'bg-amber-50 text-amber-800 border-amber-200',
  CALLED: 'bg-sky-50 text-sky-800 border-sky-200',
  IN_CONSULTATION: 'bg-blue-50 text-blue-800 border-blue-200',
  SKIPPED: 'bg-orange-50 text-orange-800 border-orange-200',
  COMPLETED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  NO_SHOW: 'bg-rose-50 text-rose-800 border-rose-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
  BOOKED: 'bg-blue-50 text-blue-800 border-blue-200',
  CONFIRMED: 'bg-blue-50 text-blue-800 border-blue-200',
  CHECKED_IN: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  RESCHEDULED: 'bg-purple-50 text-purple-800 border-purple-200',
};

function StatusBadge({ value }) {
  const style = STATUS_BADGE_MAP[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}>
      {value || 'UNKNOWN'}
    </span>
  );
}

const INITIAL_PATIENT_FORM = {
  full_name: '',
  email: '',
  phone: '',
  date_of_birth: '',
  gender: 'Female',
  address: '',
};

export function ReceptionistDashboardPage() {
  const { user } = useAuth();
  const todayIso = useMemo(() => getTodayIso(), []);

  const [activeTab, setActiveTab] = useState('queue'); // queue | walkin | patients
  const [queueDate, setQueueDate] = useState(todayIso);
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(false);

  const metaState = useAsyncState({ departments: [], doctors: [] });
  const deskState = useAsyncState(null);

  const [actionBusyKey, setActionBusyKey] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState(null);

  // Patient Lookup & Registration state
  const [patientSearchQuery, setPatientSearchQuery] = useState('');
  const [patientResults, setPatientResults] = useState([]);
  const [patientLoading, setPatientLoading] = useState(false);
  const [patientError, setPatientError] = useState('');
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [selectedPatientHistory, setSelectedPatientHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showNewPatientForm, setShowNewPatientForm] = useState(false);
  const [newPatientForm, setNewPatientForm] = useState(INITIAL_PATIENT_FORM);
  const [duplicateCandidates, setDuplicateCandidates] = useState([]);
  const [registerBusy, setRegisterBusy] = useState(false);

  // Walk-in Slot Booking state
  const [walkInDeptId, setWalkInDeptId] = useState('');
  const [walkInDoctorId, setWalkInDoctorId] = useState('');
  const [walkInDate, setWalkInDate] = useState(todayIso);
  const [walkInSlots, setWalkInSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState('');
  const [selectedSlotTime, setSelectedSlotTime] = useState('');
  const [walkInReason, setWalkInReason] = useState('');
  const [walkInBusy, setWalkInBusy] = useState(false);
  const [walkInSuccess, setWalkInSuccess] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const loadMeta = useCallback(
    (signal) => {
      metaState
        .run(async () => {
          const [departments, doctors] = await Promise.all([
            adminService.listDepartments({ activeOnly: true, signal }),
            adminService.listDoctors({ activeOnly: true, signal }),
          ]);
          return { departments, doctors };
        })
        .catch(() => {});
    },
    [metaState.run]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadMeta(controller.signal);
    return () => controller.abort();
  }, [loadMeta]);

  const loadDesk = useCallback(
    (signal) => {
      deskState
        .run(() =>
          deskService.getDeskOverview({
            queueDate,
            departmentId: departmentFilter || undefined,
            doctorId: doctorFilter || undefined,
            statusFilter,
            search: debouncedSearch || undefined,
            signal,
          })
        )
        .catch(() => {});
    },
    [deskState.run, queueDate, departmentFilter, doctorFilter, statusFilter, debouncedSearch]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadDesk(controller.signal);
    return () => controller.abort();
  }, [loadDesk]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const interval = setInterval(() => {
      loadDesk();
    }, 30000);
    return () => clearInterval(interval);
  }, [autoRefresh, loadDesk]);

  const departments = metaState.data?.departments || [];
  const doctors = metaState.data?.doctors || [];
  const filterDoctors = useMemo(() => {
    if (!departmentFilter) return doctors;
    return doctors.filter((d) => d.department_id === departmentFilter);
  }, [doctors, departmentFilter]);

  const walkInDoctors = useMemo(() => {
    if (!walkInDeptId) return doctors;
    return doctors.filter((d) => d.department_id === walkInDeptId);
  }, [doctors, walkInDeptId]);

  const loadSelectedPatientHistory = useCallback(async (patient) => {
    setSelectedPatient(patient);
    if (!patient) {
      setSelectedPatientHistory([]);
      return;
    }
    setHistoryLoading(true);
    try {
      const history = await deskService.getPatientAppointments(patient.patient_id);
      setSelectedPatientHistory(Array.isArray(history) ? history : []);
    } catch {
      setSelectedPatientHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const handlePatientLookup = async (e) => {
    e?.preventDefault();
    setPatientError('');
    setPatientLoading(true);
    try {
      const rows = await deskService.searchPatients({ q: patientSearchQuery });
      setPatientResults(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setPatientError(extractApiError(err, 'Failed to search patients.'));
    } finally {
      setPatientLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'patients' || activeTab === 'walkin') {
      handlePatientLookup();
    }
    // Load existing patient list when switching into lookup tabs cleanly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const handleRegisterNewPatient = async (e) => {
    e.preventDefault();
    setPatientError('');
    setDuplicateCandidates([]);

    if (
      !newPatientForm.full_name.trim() ||
      !newPatientForm.email.trim() ||
      !newPatientForm.phone.trim() ||
      !newPatientForm.date_of_birth
    ) {
      setPatientError('Please fill full name, email, phone number, and date of birth.');
      return;
    }

    setRegisterBusy(true);
    try {
      const duplicates = await deskService.checkPatientDuplicates({
        email: newPatientForm.email.trim(),
        phone: newPatientForm.phone.trim(),
        fullName: newPatientForm.full_name.trim(),
        dateOfBirth: newPatientForm.date_of_birth,
      });
      if (Array.isArray(duplicates) && duplicates.length > 0) {
        setDuplicateCandidates(duplicates);
        setPatientError(
          'Potential duplicate patient record found. Select an existing patient below instead of creating a duplicate.'
        );
        setRegisterBusy(false);
        return;
      }

      const created = await deskService.registerPatientByStaff({
        full_name: newPatientForm.full_name.trim(),
        email: newPatientForm.email.trim(),
        phone: newPatientForm.phone.trim(),
        date_of_birth: newPatientForm.date_of_birth,
        gender: newPatientForm.gender,
        address: newPatientForm.address.trim(),
      });
      setNewPatientForm(INITIAL_PATIENT_FORM);
      setShowNewPatientForm(false);
      await loadSelectedPatientHistory(created);
      setActionSuccess(`Registered patient ${created.full_name} (${created.patient_id}).`);
      handlePatientLookup();
    } catch (err) {
      const detail = err?.response?.data?.detail;
      if (detail && typeof detail === 'object' && Array.isArray(detail.duplicates)) {
        setDuplicateCandidates(detail.duplicates);
        setPatientError(detail.message || 'Duplicate patient detected.');
      } else {
        setPatientError(extractApiError(err, 'Unable to register patient.'));
      }
    } finally {
      setRegisterBusy(false);
    }
  };

  const fetchWalkInSlots = useCallback(async () => {
    if (!walkInDoctorId || !walkInDate) return;
    setSlotsLoading(true);
    setSlotsError('');
    setSelectedSlotTime('');
    try {
      const slots = await deskService.getAvailableSlots({
        doctorId: walkInDoctorId,
        appointmentDate: walkInDate,
      });
      setWalkInSlots(Array.isArray(slots) ? slots : []);
    } catch (err) {
      setWalkInSlots([]);
      setSlotsError(extractApiError(err, 'Unable to load doctor schedule slots.'));
    } finally {
      setSlotsLoading(false);
    }
  }, [walkInDoctorId, walkInDate]);

  useEffect(() => {
    if (walkInDoctorId && walkInDate) {
      fetchWalkInSlots();
    } else {
      setWalkInSlots([]);
      setSelectedSlotTime('');
    }
  }, [walkInDoctorId, walkInDate, fetchWalkInSlots]);

  const handleConfirmWalkIn = async () => {
    if (!selectedPatient) {
      setActionError('Select or register a patient first.');
      return;
    }
    if (!walkInDeptId || !walkInDoctorId || !walkInDate || !selectedSlotTime) {
      setActionError('Select department, doctor, date, and an available slot.');
      return;
    }

    setWalkInBusy(true);
    setActionError('');
    setWalkInSuccess(null);
    try {
      const created = await deskService.createWalkIn({
        patient_id: selectedPatient.patient_id,
        department_id: walkInDeptId,
        doctor_id: walkInDoctorId,
        appointment_date: walkInDate,
        slot_time: selectedSlotTime,
        reason: walkInReason.trim() || 'OPD Walk-In Consultation',
      });
      setWalkInSuccess(created);
      setWalkInReason('');
      setSelectedSlotTime('');
      setActionSuccess(
        `Walk-in confirmed: ${selectedPatient.full_name} • Token ${created.token_code} (${created.slot_time})`
      );
      await Promise.all([
        fetchWalkInSlots(),
        loadSelectedPatientHistory(selectedPatient),
      ]);
      loadDesk();
    } catch (err) {
      setActionError(extractApiError(err, 'Failed to book walk-in appointment.'));
    } finally {
      setWalkInBusy(false);
    }
  };

  const executeDeskAction = async (confirmPayload) => {
    const { type, targetId, label } = confirmPayload;
    setActionBusyKey(`${type}:${targetId}`);
    setActionError('');
    setActionSuccess('');
    try {
      if (type === 'check-in') {
        const res = await deskService.checkInAppointment(targetId, { checkInDate: todayIso });
        setActionSuccess(
          `Checked in ${label} • Token ${res.token_code || res.token_id} (Est. wait: ${
            res.estimated_wait_minutes ?? 0
          } min)`
        );
      } else if (type === 'call-next') {
        const tok = await deskService.callNextPatient(targetId, { queueDate });
        setActionSuccess(`Called next patient: Token ${tok.token_code}.`);
      } else if (type === 'skip') {
        const tok = await deskService.skipPatient(targetId);
        setActionSuccess(`Marked token ${tok.token_code} as SKIPPED.`);
      } else if (type === 'recall') {
        const tok = await deskService.recallPatient(targetId);
        setActionSuccess(`Re-called skipped token ${tok.token_code}.`);
      } else if (type === 'no-show') {
        const tok = await deskService.markNoShow(targetId);
        setActionSuccess(`Marked token ${tok.token_code} as NO_SHOW.`);
      } else if (type === 'start') {
        const tok = await deskService.startConsultation(targetId);
        setActionSuccess(`Consultation started for token ${tok.token_code}.`);
      } else if (type === 'complete') {
        const tok = await deskService.completeConsultation(targetId);
        setActionSuccess(`Consultation completed for token ${tok.token_code}.`);
      }
      loadDesk();
    } catch (err) {
      setActionError(extractApiError(err, 'Queue action could not be completed.'));
    } finally {
      setActionBusyKey('');
      setPendingConfirm(null);
    }
  };

  const deskData = deskState.data;
  const summary = deskData?.summary;
  const appointments = deskData?.appointments || [];
  const queueItems = deskData?.queue_items || [];
  const isAdmin = user?.role === 'ADMIN';

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Admin Home
                </Link>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                <ClipboardCheck className="h-3.5 w-3.5" />
                Receptionist Desk &amp; Queue Control
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              OPD Receptionist Desk
            </h1>
            <p className="text-sm text-slate-600">
              Real-time check-in, walk-in slot booking, duplicate-safe patient lookup, and live doctor queue orchestration.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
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
              onClick={() => setAutoRefresh((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                autoRefresh
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              {autoRefresh ? 'Auto-Refresh: On (30s)' : 'Auto-Refresh: Off'}
            </button>

            <button
              type="button"
              onClick={() => loadDesk()}
              disabled={deskState.loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${deskState.loading ? 'animate-spin' : ''}`} />
              Refresh Desk
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-5 grid grid-cols-1 gap-2 border-t border-slate-100 pt-4 sm:flex sm:flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('queue')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
              activeTab === 'queue'
                ? 'bg-gradient-to-b from-blue-600 to-blue-700 text-white shadow-sm shadow-blue-600/20'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Ticket className="h-4 w-4" />
            Live Queue &amp; Check-In
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('walkin')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
              activeTab === 'walkin'
                ? 'bg-gradient-to-b from-blue-600 to-blue-700 text-white shadow-sm shadow-blue-600/20'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            Walk-In Registration &amp; Slot Booking
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('patients')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
              activeTab === 'patients'
                ? 'bg-gradient-to-b from-blue-600 to-blue-700 text-white shadow-sm shadow-blue-600/20'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Users className="h-4 w-4" />
            Patient Lookup
          </button>
        </div>
      </section>

      {/* Alerts */}
      {metaState.error && <ErrorBanner message={metaState.error} onRetry={() => loadMeta()} />}
      {deskState.error && <ErrorBanner message={deskState.error} onRetry={() => loadDesk()} />}
      {actionError && <ErrorBanner message={actionError} />}
      {actionSuccess && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess('')}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Confirmation Modal Banner */}
      {pendingConfirm && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-sm text-amber-950">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">{pendingConfirm.title}</p>
                <p className="text-xs text-amber-800">{pendingConfirm.description}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(actionBusyKey)}
                onClick={() => executeDeskAction(pendingConfirm)}
                className="rounded-xl bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
              >
                {actionBusyKey ? 'Processing...' : 'Confirm Action'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      {summary && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-slate-500">Total Appointments</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{summary.total_appointments}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-emerald-700">Checked In</p>
            <p className="mt-1 text-2xl font-bold text-emerald-900">{summary.checked_in_count}</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-amber-700">Waiting / Called</p>
            <p className="mt-1 text-2xl font-bold text-amber-900">
              {summary.waiting_count}{' '}
              <span className="text-sm font-semibold text-sky-700">/ {summary.called_count}</span>
            </p>
          </div>
          <div className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-blue-700">In Consultation</p>
            <p className="mt-1 text-2xl font-bold text-blue-900">{summary.in_consultation_count}</p>
          </div>
          <div className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-blue-700">Completed</p>
            <p className="mt-1 text-2xl font-bold text-blue-900">{summary.completed_count}</p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-rose-700">No-Show / Skipped</p>
            <p className="mt-1 text-2xl font-bold text-rose-900">
              {summary.no_show_count}{' '}
              <span className="text-sm font-semibold text-orange-700">/ {summary.skipped_count}</span>
            </p>
          </div>
        </section>
      )}

      {/* TAB 1: LIVE QUEUE & CHECK-IN */}
      {activeTab === 'queue' && (
        <div className="space-y-6">
          {/* Filters + Call Next */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Department</label>
                <select
                  value={departmentFilter}
                  onChange={(e) => {
                    setDepartmentFilter(e.target.value);
                    setDoctorFilter('');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.department_id} value={d.department_id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Doctor</label>
                <select
                  value={doctorFilter}
                  onChange={(e) => setDoctorFilter(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="">All Doctors</option>
                  {filterDoctors.map((doc) => (
                    <option key={doc.doctor_id} value={doc.doctor_id}>
                      {doc.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="BOOKED">Booked (Pending Arrival)</option>
                  <option value="CHECKED_IN">Checked In</option>
                  <option value="WAITING">Waiting</option>
                  <option value="CALLED">Called</option>
                  <option value="IN_CONSULTATION">In Consultation</option>
                  <option value="SKIPPED">Skipped</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="NO_SHOW">No-Show</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Search Name / Phone / Token
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="e.g. Asha, 98765, SMI-..."
                    className="w-full rounded-xl border border-slate-300 py-2 pl-8 pr-3 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  disabled={!doctorFilter || Boolean(actionBusyKey)}
                  onClick={() => {
                    const selectedDoc = doctors.find((d) => d.doctor_id === doctorFilter);
                    setPendingConfirm({
                      type: 'call-next',
                      targetId: doctorFilter,
                      label: selectedDoc?.full_name || doctorFilter,
                      title: `Call next waiting patient for ${selectedDoc?.full_name || 'Doctor'}?`,
                      description: `This advances the next WAITING token on ${queueDate} to CALLED.`,
                    });
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  {doctorFilter ? 'Call Next Patient' : 'Select Doctor to Call'}
                </button>
              </div>
            </div>
          </section>

          {/* Live Token Queue Table */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                OPD Token Queue ({queueItems.length})
              </h2>
              <span className="text-xs text-slate-500">
                Waiting times are dynamic estimates based on doctor duration, queue position &amp; active delays.
              </span>
            </div>

            {deskState.loading && !deskData ? (
              <LoadingSpinner label="Loading live OPD queue..." />
            ) : queueItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No OPD tokens match the selected date and filters.
              </div>
            ) : (
              <>
                {/* Mobile Queue Cards */}
                <div className="space-y-3 md:hidden">
                  {queueItems.map((item) => (
                    <div
                      key={item.token_id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono font-bold text-slate-900">{item.token_code}</p>
                          <p className="font-semibold text-slate-900">{item.patient_name}</p>
                          <p className="text-slate-600">
                            {item.doctor_name} • {item.slot_time || 'WALK_IN'}
                          </p>
                        </div>
                        <StatusBadge value={item.status} />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                        <span>
                          {item.queue_position > 0
                            ? `Pos #${item.queue_position} (~${item.estimated_wait_minutes} min est.)`
                            : `Arrived: ${formatTimeStamp(item.arrived_at)}`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {(item.status === 'WAITING' || item.status === 'CALLED') && (
                          <>
                            <button
                              type="button"
                              disabled={Boolean(actionBusyKey)}
                              onClick={() =>
                                setPendingConfirm({
                                  type: 'skip',
                                  targetId: item.token_id,
                                  label: item.token_code,
                                  title: `Skip token ${item.token_code} (${item.patient_name})?`,
                                  description: 'Skipped patients move out of the active queue and can be re-called later.',
                                })
                              }
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-2 font-semibold text-orange-800"
                            >
                              <SkipForward className="h-3.5 w-3.5" />
                              Skip
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(actionBusyKey)}
                              onClick={() =>
                                setPendingConfirm({
                                  type: 'no-show',
                                  targetId: item.token_id,
                                  label: item.token_code,
                                  title: `Mark ${item.token_code} (${item.patient_name}) as NO-SHOW?`,
                                  description: 'This closes the token and marks the appointment as NO_SHOW.',
                                })
                              }
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 font-semibold text-rose-700"
                            >
                              <UserX className="h-3.5 w-3.5" />
                              No-Show
                            </button>
                          </>
                        )}
                        {item.status === 'SKIPPED' && (
                          <>
                            <button
                              type="button"
                              disabled={Boolean(actionBusyKey)}
                              onClick={() =>
                                setPendingConfirm({
                                  type: 'recall',
                                  targetId: item.token_id,
                                  label: item.token_code,
                                  title: `Re-call skipped token ${item.token_code}?`,
                                  description: 'Moves token from SKIPPED to CALLED if no other patient is currently called.',
                                })
                              }
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2 font-semibold text-sky-800"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Re-call
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(actionBusyKey)}
                              onClick={() =>
                                setPendingConfirm({
                                  type: 'no-show',
                                  targetId: item.token_id,
                                  label: item.token_code,
                                  title: `Mark skipped token ${item.token_code} as NO-SHOW?`,
                                  description: 'This closes the token and appointment as NO_SHOW.',
                                })
                              }
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 font-semibold text-rose-700"
                            >
                              <UserX className="h-3.5 w-3.5" />
                              No-Show
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Token</th>
                      <th className="px-3 py-2.5 font-semibold">Patient</th>
                      <th className="px-3 py-2.5 font-semibold">Doctor / Dept</th>
                      <th className="px-3 py-2.5 font-semibold">Slot / Arrival</th>
                      <th className="px-3 py-2.5 font-semibold">Pos / Est. Wait</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Queue Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {queueItems.map((item) => (
                      <tr key={item.token_id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-3 font-mono font-bold text-slate-900">
                          {item.token_code}
                          <div className="text-[11px] font-normal text-slate-500">
                            {item.booking_type}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-slate-900">{item.patient_name}</div>
                          <div className="text-slate-500">{item.patient_phone || '—'}</div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-medium text-slate-900">{item.doctor_name}</div>
                          <div className="text-slate-500">{item.department_name || '—'}</div>
                        </td>
                        <td className="px-3 py-3 text-slate-700">
                          <div>Slot: {item.slot_time || 'WALK_IN'}</div>
                          <div className="text-[11px] text-slate-500">
                            Arrived: {formatTimeStamp(item.arrived_at)}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {item.queue_position > 0 ? (
                            <div>
                              <span className="font-semibold text-slate-900">#{item.queue_position}</span>
                              <span className="ml-1.5 text-slate-600">
                                ~{item.estimated_wait_minutes} min est.
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge value={item.status} />
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {(item.status === 'WAITING' || item.status === 'CALLED') && (
                              <>
                                <button
                                  type="button"
                                  disabled={Boolean(actionBusyKey)}
                                  onClick={() =>
                                    setPendingConfirm({
                                      type: 'skip',
                                      targetId: item.token_id,
                                      label: item.token_code,
                                      title: `Skip token ${item.token_code} (${item.patient_name})?`,
                                      description: 'Skipped patients move out of the active queue and can be re-called later.',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 font-semibold text-orange-800 hover:bg-orange-100"
                                >
                                  <SkipForward className="h-3 w-3" />
                                  Skip
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(actionBusyKey)}
                                  onClick={() =>
                                    setPendingConfirm({
                                      type: 'no-show',
                                      targetId: item.token_id,
                                      label: item.token_code,
                                      title: `Mark ${item.token_code} (${item.patient_name}) as NO-SHOW?`,
                                      description: 'This closes the token and marks the appointment as NO_SHOW.',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100"
                                >
                                  <UserX className="h-3 w-3" />
                                  No-Show
                                </button>
                              </>
                            )}

                            {item.status === 'SKIPPED' && (
                              <>
                                <button
                                  type="button"
                                  disabled={Boolean(actionBusyKey)}
                                  onClick={() =>
                                    setPendingConfirm({
                                      type: 'recall',
                                      targetId: item.token_id,
                                      label: item.token_code,
                                      title: `Re-call skipped token ${item.token_code}?`,
                                      description: 'Moves token from SKIPPED to CALLED if no other patient is currently called.',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-800 hover:bg-sky-100"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Re-call
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(actionBusyKey)}
                                  onClick={() =>
                                    setPendingConfirm({
                                      type: 'no-show',
                                      targetId: item.token_id,
                                      label: item.token_code,
                                      title: `Mark skipped token ${item.token_code} as NO-SHOW?`,
                                      description: 'This closes the token and appointment as NO_SHOW.',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100"
                                >
                                  <UserX className="h-3 w-3" />
                                  No-Show
                                </button>
                              </>
                            )}

                            {isAdmin && item.status === 'CALLED' && (
                              <button
                                type="button"
                                disabled={Boolean(actionBusyKey)}
                                onClick={() =>
                                  setPendingConfirm({
                                    type: 'start',
                                    targetId: item.token_id,
                                    label: item.token_code,
                                    title: `Start consultation for ${item.token_code}?`,
                                    description: 'Admin override to move CALLED token to IN_CONSULTATION.',
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                              >
                                <Stethoscope className="h-3 w-3" />
                                Start
                              </button>
                            )}

                            {isAdmin && item.status === 'IN_CONSULTATION' && (
                              <button
                                type="button"
                                disabled={Boolean(actionBusyKey)}
                                onClick={() =>
                                  setPendingConfirm({
                                    type: 'complete',
                                    targetId: item.token_id,
                                    label: item.token_code,
                                    title: `Complete consultation for ${item.token_code}?`,
                                    description: 'Marks token and appointment as COMPLETED.',
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Complete
                              </button>
                            )}

                            {!isAdmin && item.status === 'IN_CONSULTATION' && (
                              <span className="text-[11px] font-medium text-blue-700">
                                Doctor consulting
                              </span>
                            )}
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

          {/* Appointments & Check-In Table */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Appointments &amp; Arrival Check-In ({appointments.length})
              </h2>
              <span className="text-xs text-slate-500">
                Verify patient identity, doctor &amp; appointment date before confirming arrival check-in.
              </span>
            </div>

            {appointments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No appointments found for {queueDate}.
              </div>
            ) : (
              <>
                {/* Mobile Appointment Cards */}
                <div className="space-y-3 md:hidden">
                  {appointments.map((appt) => {
                    const isTodayAppt = appt.appointment_date === todayIso;
                    const canCheckIn =
                      isTodayAppt &&
                      (appt.status === 'BOOKED' || appt.status === 'CONFIRMED') &&
                      !appt.arrived_at;
                    return (
                      <div
                        key={appt.appointment_id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-slate-900">{appt.patient_name}</p>
                            <p className="text-slate-600">
                              {appt.doctor_name} • {appt.slot_time || 'WALK_IN'}
                            </p>
                            <p className="font-mono text-slate-700">
                              Token: {appt.token_code || '—'}
                            </p>
                          </div>
                          <StatusBadge value={appt.status} />
                        </div>
                        {canCheckIn ? (
                          <button
                            type="button"
                            disabled={Boolean(actionBusyKey)}
                            onClick={() =>
                              setPendingConfirm({
                                type: 'check-in',
                                targetId: appt.appointment_id,
                                label: appt.patient_name,
                                title: `Confirm OPD check-in for ${appt.patient_name}?`,
                                description: `Doctor: ${appt.doctor_name} • Date: ${appt.appointment_date} • Slot: ${appt.slot_time}`,
                              })
                            }
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            Check In
                          </button>
                        ) : !isTodayAppt &&
                          (appt.status === 'BOOKED' || appt.status === 'CONFIRMED') &&
                          !appt.arrived_at ? (
                          <p className="text-[11px] font-medium text-amber-700">
                            Check-in opens on {appt.appointment_date}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Patient</th>
                      <th className="px-3 py-2.5 font-semibold">Doctor / Department</th>
                      <th className="px-3 py-2.5 font-semibold">Slot / Type</th>
                      <th className="px-3 py-2.5 font-semibold">Token</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Check-In</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {appointments.map((appt) => {
                      const isTodayAppt = appt.appointment_date === todayIso;
                      const canCheckIn =
                        isTodayAppt &&
                        (appt.status === 'BOOKED' || appt.status === 'CONFIRMED') &&
                        !appt.arrived_at;
                      return (
                        <tr key={appt.appointment_id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-3">
                            <div className="font-semibold text-slate-900">{appt.patient_name}</div>
                            <div className="text-slate-500">
                              {appt.patient_phone} • {appt.patient_email}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-medium text-slate-900">{appt.doctor_name}</div>
                            <div className="text-slate-500">{appt.department_name || '—'}</div>
                          </td>
                          <td className="px-3 py-3 text-slate-700">
                            <div className="font-semibold">{appt.slot_time || 'WALK_IN'}</div>
                            <div className="text-[11px] text-slate-500">{appt.booking_type}</div>
                          </td>
                          <td className="px-3 py-3 font-mono font-semibold text-slate-800">
                            {appt.token_code || '—'}
                            {appt.arrived_at && (
                              <div className="font-sans text-[11px] font-normal text-emerald-700">
                                Arrived {formatTimeStamp(appt.arrived_at)}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge value={appt.status} />
                          </td>
                          <td className="px-3 py-3 text-right">
                            {canCheckIn ? (
                              <button
                                type="button"
                                disabled={Boolean(actionBusyKey)}
                                onClick={() =>
                                  setPendingConfirm({
                                    type: 'check-in',
                                    targetId: appt.appointment_id,
                                    label: appt.patient_name,
                                    title: `Confirm OPD check-in for ${appt.patient_name}?`,
                                    description: `Doctor: ${appt.doctor_name} • Date: ${appt.appointment_date} • Slot: ${appt.slot_time}`,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                Check In
                              </button>
                            ) : !isTodayAppt &&
                              (appt.status === 'BOOKED' || appt.status === 'CONFIRMED') &&
                              !appt.arrived_at ? (
                              <span className="text-[11px] font-medium text-amber-700">
                                Check-in on {appt.appointment_date}
                              </span>
                            ) : appt.arrived_at ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Checked In
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-slate-400">
                                <XCircle className="h-3.5 w-3.5" />
                                Closed
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: WALK-IN REGISTRATION & SLOT BOOKING */}
      {activeTab === 'walkin' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Left: Patient Search / Selection / New Registration */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                1. Select or Register Walk-In Patient
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowNewPatientForm((v) => !v);
                  setDuplicateCandidates([]);
                  setPatientError('');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {showNewPatientForm ? 'Back to Search' : 'Register New Patient'}
              </button>
            </div>

            {patientError && <ErrorBanner message={patientError} />}

            {duplicateCandidates.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs">
                <p className="mb-2 font-semibold text-amber-900">
                  Existing Matching Patients (click to select instead):
                </p>
                <div className="space-y-1.5">
                  {duplicateCandidates.map((cand) => (
                    <button
                      key={cand.patient_id}
                      type="button"
                      onClick={() => {
                        loadSelectedPatientHistory({
                          patient_id: cand.patient_id,
                          full_name: cand.full_name,
                          email: cand.email,
                          phone: cand.phone,
                          date_of_birth: cand.date_of_birth,
                        });
                        setShowNewPatientForm(false);
                        setDuplicateCandidates([]);
                        setPatientError('');
                      }}
                      className="flex w-full items-center justify-between rounded-lg border border-amber-300 bg-white px-3 py-2 text-left hover:bg-amber-100/50"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">{cand.full_name}</span>
                        <span className="ml-2 text-slate-600">
                          {cand.phone} • {cand.email}
                        </span>
                      </div>
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                        {cand.match_reason}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {showNewPatientForm ? (
              <form onSubmit={handleRegisterNewPatient} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={newPatientForm.full_name}
                      onChange={(e) => setNewPatientForm({ ...newPatientForm, full_name: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Phone *</label>
                    <input
                      type="tel"
                      required
                      value={newPatientForm.phone}
                      onChange={(e) => setNewPatientForm({ ...newPatientForm, phone: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Email *</label>
                    <input
                      type="email"
                      required
                      value={newPatientForm.email}
                      onChange={(e) => setNewPatientForm({ ...newPatientForm, email: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Date of Birth *</label>
                    <input
                      type="date"
                      required
                      value={newPatientForm.date_of_birth}
                      onChange={(e) =>
                        setNewPatientForm({ ...newPatientForm, date_of_birth: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Gender *</label>
                    <select
                      value={newPatientForm.gender}
                      onChange={(e) => setNewPatientForm({ ...newPatientForm, gender: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Address</label>
                    <input
                      type="text"
                      value={newPatientForm.address}
                      onChange={(e) => setNewPatientForm({ ...newPatientForm, address: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={registerBusy}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {registerBusy ? 'Checking duplicates & saving...' : 'Save & Select Patient'}
                </button>
              </form>
            ) : (
              <>
                <form onSubmit={handlePatientLookup} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={patientSearchQuery}
                      onChange={(e) => setPatientSearchQuery(e.target.value)}
                      placeholder="Search existing patient by name, email or phone..."
                      className="w-full rounded-xl border border-slate-300 py-2 pl-8 pr-3 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={patientLoading}
                    className="rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-900"
                  >
                    {patientLoading ? 'Searching...' : 'Search'}
                  </button>
                </form>

                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {patientResults.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                      {patientLoading
                        ? 'Searching Google Sheets patient records...'
                        : 'No matching patients found. Register a new walk-in patient above.'}
                    </p>
                  ) : (
                    patientResults.map((p) => {
                      const isSelected = selectedPatient?.patient_id === p.patient_id;
                      return (
                        <button
                          key={p.patient_id}
                          type="button"
                          onClick={() => loadSelectedPatientHistory(p)}
                          className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-xs transition ${
                            isSelected
                              ? 'border-blue-500 bg-blue-50/70'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <p className="font-semibold text-slate-900">{p.full_name}</p>
                            <p className="text-slate-500">
                              {p.phone} • {p.email} • DOB {p.date_of_birth}
                            </p>
                          </div>
                          <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700">
                            {isSelected ? 'Selected' : 'Select'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}

            {selectedPatient && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-blue-950">
                      Selected: {selectedPatient.full_name} ({selectedPatient.patient_id})
                    </p>
                    <p className="text-blue-800">
                      {selectedPatient.phone} • {selectedPatient.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadSelectedPatientHistory(null)}
                    className="text-xs font-semibold text-blue-800 underline"
                  >
                    Clear
                  </button>
                </div>
                <div className="mt-2 border-t border-blue-200/70 pt-2">
                  <p className="font-semibold text-blue-900">
                    Recent Appointments ({historyLoading ? 'Loading...' : selectedPatientHistory.length})
                  </p>
                  {selectedPatientHistory.slice(0, 3).map((a) => (
                    <div key={a.appointment_id} className="mt-1 flex justify-between text-[11px] text-blue-900">
                      <span>
                        {a.appointment_date} {a.slot_time} ({a.booking_type})
                      </span>
                      <span className="font-semibold">{a.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Right: Walk-In Slot Selection & Booking */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              2. Select Active Department, Doctor &amp; Available Slot
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Department *</label>
                <select
                  value={walkInDeptId}
                  onChange={(e) => {
                    setWalkInDeptId(e.target.value);
                    setWalkInDoctorId('');
                    setSelectedSlotTime('');
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Choose Department</option>
                  {departments.map((d) => (
                    <option key={d.department_id} value={d.department_id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Doctor *</label>
                <select
                  value={walkInDoctorId}
                  onChange={(e) => setWalkInDoctorId(e.target.value)}
                  disabled={!walkInDeptId}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50"
                >
                  <option value="">Choose Doctor</option>
                  {walkInDoctors.map((doc) => (
                    <option key={doc.doctor_id} value={doc.doctor_id}>
                      {doc.full_name} ({doc.consultation_duration_min}m • {doc.availability_status})
                    </option>
                  ))}
                </select>
                {walkInDoctorId &&
                  walkInDoctors.find((d) => d.doctor_id === walkInDoctorId)?.availability_status ===
                    'UNAVAILABLE' && (
                    <p className="mt-1 text-[11px] font-medium text-rose-700">
                      This doctor is currently marked UNAVAILABLE today.
                    </p>
                  )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Visit Date *</label>
                <input
                  type="date"
                  min={todayIso}
                  value={walkInDate}
                  onChange={(e) => setWalkInDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Available Schedule Slots (respects shifts, breaks, leaves &amp; existing bookings)
                </span>
                {walkInDoctorId && (
                  <button
                    type="button"
                    onClick={fetchWalkInSlots}
                    className="text-xs font-semibold text-blue-700 hover:underline"
                  >
                    Refresh Slots
                  </button>
                )}
              </div>

              {slotsError && <ErrorBanner message={slotsError} onRetry={fetchWalkInSlots} />}

              {slotsLoading ? (
                <LoadingSpinner label="Checking doctor shift, leave & break schedule..." />
              ) : !walkInDoctorId ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                  Select a department and doctor to load real available OPD slots.
                </p>
              ) : walkInSlots.length === 0 ? (
                <p className="rounded-xl border border-dashed border-amber-200 bg-amber-50/50 p-4 text-center text-xs text-amber-800">
                  No open shift slots configured for this doctor on {walkInDate} (doctor may be on leave or off-shift).
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {walkInSlots.map((slot) => {
                    const active = selectedSlotTime === slot.slot_time;
                    return (
                      <button
                        key={slot.slot_time}
                        type="button"
                        disabled={!slot.available}
                        title={slot.reason || 'Available'}
                        onClick={() => setSelectedSlotTime(slot.slot_time)}
                        className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                          !slot.available
                            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                            : active
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-300 bg-white text-slate-800 hover:border-blue-400 hover:bg-blue-50'
                        }`}
                      >
                        {slot.slot_time}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Visit Reason</label>
              <input
                type="text"
                value={walkInReason}
                onChange={(e) => setWalkInReason(e.target.value)}
                placeholder="e.g. Fever & cough consultation"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="button"
              disabled={!selectedPatient || !walkInDoctorId || !selectedSlotTime || walkInBusy}
              onClick={handleConfirmWalkIn}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CalendarCheck className="h-4 w-4" />
              {walkInBusy ? 'Booking Walk-In & Issuing Token...' : 'Confirm Walk-In & Issue OPD Token'}
            </button>

            {walkInSuccess && (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
                <div>
                  <p className="font-bold">Walk-In Token Issued</p>
                  <p className="mt-1">
                    Appointment ID: <span className="font-mono">{walkInSuccess.appointment_id}</span>
                  </p>
                  <p>
                    OPD Token: <span className="font-mono font-bold">{walkInSuccess.token_code}</span> • Slot:{' '}
                    {walkInSuccess.slot_time}
                  </p>
                  <p>
                    Estimated Wait: {walkInSuccess.estimated_wait_minutes ?? 0} minutes (estimate only)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQueueDate(walkInSuccess.appointment_date || todayIso);
                    setDepartmentFilter(walkInSuccess.department_id || '');
                    setDoctorFilter(walkInSuccess.doctor_id || '');
                    setActiveTab('queue');
                    loadDesk();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                >
                  View in Live Queue
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: PATIENT DIRECTORY LOOKUP */}
      {activeTab === 'patients' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-bold text-slate-900">Patient Directory &amp; History</h2>
            <form onSubmit={handlePatientLookup} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={patientSearchQuery}
                onChange={(e) => setPatientSearchQuery(e.target.value)}
                placeholder="Search by name, phone, or email..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:w-64"
              />
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white"
              >
                Search
              </button>
            </form>
          </div>

          {patientError && <ErrorBanner message={patientError} />}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              {patientResults.map((p) => (
                <button
                  key={p.patient_id}
                  type="button"
                  onClick={() => loadSelectedPatientHistory(p)}
                  className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-xs ${
                    selectedPatient?.patient_id === p.patient_id
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-slate-900">{p.full_name}</p>
                    <p className="text-slate-500">
                      {p.phone} • {p.email}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">{p.patient_id}</span>
                </button>
              ))}
              {patientResults.length === 0 && !patientLoading && (
                <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  No patients matched your query.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
              {!selectedPatient ? (
                <p className="text-slate-500">Select a patient to view profile and appointment history.</p>
              ) : (
                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{selectedPatient.full_name}</h3>
                    <p className="text-slate-600">
                      {selectedPatient.email} • {selectedPatient.phone} • DOB {selectedPatient.date_of_birth}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <p className="font-semibold text-slate-700">Appointment History</p>
                    {historyLoading ? (
                      <LoadingSpinner label="Loading appointment history..." />
                    ) : selectedPatientHistory.length === 0 ? (
                      <p className="text-slate-500">No appointments recorded for this patient.</p>
                    ) : (
                      selectedPatientHistory.map((a) => (
                        <div
                          key={a.appointment_id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-2.5"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">
                              {a.appointment_date} • {a.slot_time}
                            </p>
                            <p className="text-slate-500">
                              Token: {a.token_code || '—'} • {a.booking_type}
                            </p>
                          </div>
                          <StatusBadge value={a.status} />
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
