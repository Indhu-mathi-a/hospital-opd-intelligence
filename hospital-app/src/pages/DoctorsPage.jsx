import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Search,
  Stethoscope,
  X,
} from 'lucide-react';
import { ErrorBanner } from '../components/ErrorBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAsyncState } from '../hooks/useAsyncState';
import { adminService } from '../services/adminService';
import { extractApiError } from '../utils/errorParser';

export function DoctorsPage() {
  const listState = useAsyncState({ doctors: [], departments: [] });

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState('');

  // Add Doctor form state (no staff login creation here per Module 3.2)
  const [departmentId, setDepartmentId] = useState('');
  const [fullName, setFullName] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [durationMin, setDurationMin] = useState('15');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  // Edit Doctor form state
  const [editingDoctorId, setEditingDoctorId] = useState('');
  const [editDepartmentId, setEditDepartmentId] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editSpecialization, setEditSpecialization] = useState('');
  const [editDurationMin, setEditDurationMin] = useState('15');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  // Deactivate confirmation & toggle state
  const [confirmDeactivateId, setConfirmDeactivateId] = useState('');
  const [togglingId, setTogglingId] = useState('');
  const [toggleError, setToggleError] = useState('');

  const loadData = useCallback(
    (signal) => {
      listState
        .run(async () => {
          const [doctors, departments] = await Promise.all([
            adminService.listDoctors({ activeOnly: false, signal }),
            adminService.listDepartments({ activeOnly: false, signal }),
          ]);
          return { doctors, departments };
        })
        .catch(() => {});
    },
    [listState.run]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const doctors = listState.data?.doctors || [];
  const departments = listState.data?.departments || [];

  const activeDepartments = useMemo(
    () => departments.filter((d) => d.is_active),
    [departments]
  );

  const departmentMap = useMemo(() => {
    const map = new Map();
    for (const d of departments) {
      map.set(d.department_id, d);
    }
    return map;
  }, [departments]);

  useEffect(() => {
    if (!departmentId && activeDepartments.length > 0) {
      setDepartmentId(activeDepartments[0].department_id);
    }
  }, [departmentId, activeDepartments]);

  const filteredDoctors = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return doctors.filter((doc) => {
      if (statusFilter === 'ACTIVE' && !doc.is_active) return false;
      if (statusFilter === 'INACTIVE' && doc.is_active) return false;
      if (departmentFilter && doc.department_id !== departmentFilter) return false;
      if (!q) return true;
      const deptName = departmentMap.get(doc.department_id)?.name || '';
      return (
        doc.full_name.toLowerCase().includes(q) ||
        doc.specialization.toLowerCase().includes(q) ||
        doc.doctor_id.toLowerCase().includes(q) ||
        deptName.toLowerCase().includes(q)
      );
    });
  }, [doctors, statusFilter, departmentFilter, searchTerm, departmentMap]);

  const selectedDoctor = useMemo(
    () => doctors.find((d) => d.doctor_id === selectedId) || null,
    [doctors, selectedId]
  );

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError('');
    setActionNotice('');

    if (!departmentId) {
      setCreateError('Please select an active department.');
      return;
    }
    const trimmedName = fullName.trim();
    const trimmedSpec = specialization.trim();
    const parsedDuration = Number(durationMin);

    if (trimmedName.length < 2 || trimmedName.length > 120) {
      setCreateError('Doctor name must be between 2 and 120 characters.');
      return;
    }
    if (trimmedSpec.length < 2 || trimmedSpec.length > 120) {
      setCreateError('Specialization must be between 2 and 120 characters.');
      return;
    }
    if (!Number.isInteger(parsedDuration) || parsedDuration < 5 || parsedDuration > 120) {
      setCreateError('Consultation duration must be a whole number between 5 and 120 minutes.');
      return;
    }

    setCreating(true);
    try {
      const created = await adminService.createDoctor({
        department_id: departmentId,
        full_name: trimmedName,
        specialization: trimmedSpec,
        consultation_duration_min: parsedDuration,
      });
      setFullName('');
      setSpecialization('');
      setDurationMin('15');
      setSelectedId(created.doctor_id);
      setActionNotice(`Doctor profile "${created.full_name}" saved to Google Sheets.`);
      loadData();
    } catch (err) {
      setCreateError(extractApiError(err, 'Unable to create doctor profile.'));
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (doc) => {
    setEditingDoctorId(doc.doctor_id);
    setEditDepartmentId(doc.department_id);
    setEditFullName(doc.full_name);
    setEditSpecialization(doc.specialization);
    setEditDurationMin(String(doc.consultation_duration_min));
    setEditError('');
    setConfirmDeactivateId('');
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setEditError('');
    setActionNotice('');

    const trimmedName = editFullName.trim();
    const trimmedSpec = editSpecialization.trim();
    const parsedDuration = Number(editDurationMin);

    if (!editDepartmentId) {
      setEditError('Please select a department.');
      return;
    }
    if (trimmedName.length < 2 || trimmedName.length > 120) {
      setEditError('Doctor name must be between 2 and 120 characters.');
      return;
    }
    if (trimmedSpec.length < 2 || trimmedSpec.length > 120) {
      setEditError('Specialization must be between 2 and 120 characters.');
      return;
    }
    if (!Number.isInteger(parsedDuration) || parsedDuration < 5 || parsedDuration > 120) {
      setEditError('Consultation duration must be between 5 and 120 minutes.');
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await adminService.updateDoctor(editingDoctorId, {
        department_id: editDepartmentId,
        full_name: trimmedName,
        specialization: trimmedSpec,
        consultation_duration_min: parsedDuration,
      });
      setEditingDoctorId('');
      setSelectedId(updated.doctor_id);
      setActionNotice(`Doctor profile "${updated.full_name}" updated.`);
      loadData();
    } catch (err) {
      setEditError(extractApiError(err, 'Unable to update doctor profile.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (doc, nextActive) => {
    setToggleError('');
    setActionNotice('');
    setTogglingId(doc.doctor_id);
    try {
      const updated = await adminService.updateDoctor(doc.doctor_id, {
        is_active: nextActive,
      });
      setConfirmDeactivateId('');
      setSelectedId(updated.doctor_id);
      setActionNotice(
        `Doctor "${updated.full_name}" is now ${updated.is_active ? 'Active' : 'Inactive'}.`
      );
      loadData();
    } catch (err) {
      setToggleError(extractApiError(err, 'Unable to update doctor status.'));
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
              Doctor Management
            </h1>
            <p className="text-sm text-slate-600">
              Manage OPD doctor profiles linked to active hospital departments in Google Sheets.
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadData()}
            disabled={listState.loading}
            className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${listState.loading ? 'animate-spin' : ''}`} />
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
        {/* Left: Add Doctor Form + Selected Doctor Details */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-indigo-600" />
              Add Doctor Profile
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Creates a doctor profile in Google Sheets. Staff login accounts are managed
              separately.
            </p>

            {createError && (
              <div className="mt-3">
                <ErrorBanner message={createError} />
              </div>
            )}

            {!listState.loading && activeDepartments.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <p className="font-semibold">No active departments available.</p>
                <p className="mt-1">Create or activate a department before adding doctor profiles.</p>
                <Link
                  to="/admin/departments"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 font-semibold text-white hover:bg-amber-800"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Go to Departments
                </Link>
              </div>
            ) : (
              <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4" noValidate>
                <div>
                  <label htmlFor="doc-dept" className="block text-sm font-medium text-slate-700">
                    Active Department *
                  </label>
                  <select
                    id="doc-dept"
                    required
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="">Select department...</option>
                    {activeDepartments.map((d) => (
                      <option key={d.department_id} value={d.department_id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="doc-name" className="block text-sm font-medium text-slate-700">
                    Doctor Full Name *
                  </label>
                  <input
                    id="doc-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Dr. Priya Sharma"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="doc-spec" className="block text-sm font-medium text-slate-700">
                    Specialization *
                  </label>
                  <input
                    id="doc-spec"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    placeholder="e.g. Internal Medicine"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="doc-duration" className="block text-sm font-medium text-slate-700">
                    Consultation Duration (Minutes) *
                  </label>
                  <input
                    id="doc-duration"
                    type="number"
                    required
                    min={5}
                    max={120}
                    step={1}
                    value={durationMin}
                    onChange={(e) => setDurationMin(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={creating || activeDepartments.length === 0}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                >
                  {creating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Add Doctor
                    </>
                  )}
                </button>
              </form>
            )}
          </section>

          {selectedDoctor && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">Doctor Details</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    selectedDoctor.is_active
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {selectedDoctor.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="text-slate-500">Doctor ID</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {selectedDoctor.doctor_id}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Name</dt>
                  <dd className="font-semibold text-slate-900">{selectedDoctor.full_name}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Specialization</dt>
                  <dd className="text-slate-800">{selectedDoctor.specialization}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Department</dt>
                  <dd className="font-medium text-slate-900">
                    {departmentMap.get(selectedDoctor.department_id)?.name ||
                      selectedDoctor.department_id}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Consultation Duration</dt>
                  <dd className="text-slate-900">
                    {selectedDoctor.consultation_duration_min} minutes
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Availability Status</dt>
                  <dd className="font-medium text-slate-900">
                    {selectedDoctor.availability_status}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Linked Staff Account</dt>
                  <dd className="font-mono text-slate-700">
                    {selectedDoctor.staff_id || 'Unlinked (managed separately)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Created At</dt>
                  <dd className="text-slate-700">{selectedDoctor.created_at}</dd>
                </div>
              </dl>
            </section>
          )}
        </div>

        {/* Right: Doctor Directory */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Stethoscope className="h-4 w-4 text-indigo-600" />
              Configured Doctors ({doctors.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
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

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by doctor name, specialty, or ID..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.department_id} value={d.department_id}>
                  {d.name}
                  {d.is_active ? '' : ' (Inactive)'}
                </option>
              ))}
            </select>
          </div>

          {toggleError && <ErrorBanner message={toggleError} />}

          {listState.loading && <LoadingSpinner label="Loading doctor profiles from Google Sheets..." />}
          {!listState.loading && listState.error && (
            <ErrorBanner message={listState.error} onRetry={() => loadData()} />
          )}

          {!listState.loading && !listState.error && doctors.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-600">
              No doctor profiles found in the Google Sheets `Doctors` worksheet yet. Use the form on
              the left to add the first doctor profile.
            </div>
          )}

          {!listState.loading &&
            !listState.error &&
            doctors.length > 0 &&
            filteredDoctors.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                No doctors match the current search or filter criteria.
              </div>
            )}

          {!listState.loading && !listState.error && filteredDoctors.length > 0 && (
            <div className="space-y-3">
              {filteredDoctors.map((doc) => {
                const deptName = departmentMap.get(doc.department_id)?.name || doc.department_id;
                const isEditing = editingDoctorId === doc.doctor_id;
                const isConfirmingDeactivate = confirmDeactivateId === doc.doctor_id;
                const isSelected = selectedId === doc.doctor_id;

                return (
                  <div
                    key={doc.doctor_id}
                    className={`rounded-xl border p-4 transition-colors ${
                      isSelected
                        ? 'border-indigo-400 bg-indigo-50/30'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    {isEditing ? (
                      <form onSubmit={handleEditSubmit} className="space-y-3" noValidate>
                        {editError && <ErrorBanner message={editError} />}
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Department *
                            </label>
                            <select
                              value={editDepartmentId}
                              onChange={(e) => setEditDepartmentId(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-600 focus:outline-none"
                            >
                              {departments
                                .filter((d) => d.is_active || d.department_id === doc.department_id)
                                .map((d) => (
                                  <option key={d.department_id} value={d.department_id}>
                                    {d.name}
                                    {d.is_active ? '' : ' (Inactive)'}
                                  </option>
                                ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Doctor Full Name *
                            </label>
                            <input
                              type="text"
                              required
                              minLength={2}
                              maxLength={120}
                              value={editFullName}
                              onChange={(e) => setEditFullName(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Specialization *
                            </label>
                            <input
                              type="text"
                              required
                              minLength={2}
                              maxLength={120}
                              value={editSpecialization}
                              onChange={(e) => setEditSpecialization(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Duration (Minutes) *
                            </label>
                            <input
                              type="number"
                              required
                              min={5}
                              max={120}
                              value={editDurationMin}
                              onChange={(e) => setEditDurationMin(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-600 focus:outline-none"
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="submit"
                            disabled={savingEdit}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                          >
                            {savingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Save Changes
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingDoctorId('')}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <button
                            type="button"
                            onClick={() => setSelectedId(doc.doctor_id)}
                            className="text-left"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-semibold text-slate-900">
                                {doc.full_name}
                              </h3>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  doc.is_active
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {doc.is_active ? 'Active' : 'Inactive'}
                              </span>
                              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                                {doc.availability_status}
                              </span>
                            </div>
                            <p className="mt-1 text-xs font-medium text-slate-700">
                              {doc.specialization}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <Building2 className="h-3.5 w-3.5" />
                                {deptName}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5" />
                                {doc.consultation_duration_min} min
                              </span>
                              <span className="font-mono text-[11px] text-slate-400">
                                {doc.doctor_id}
                              </span>
                            </div>
                          </button>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(doc)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>

                            {doc.is_active ? (
                              <button
                                type="button"
                                disabled={togglingId === doc.doctor_id}
                                onClick={() => setConfirmDeactivateId(doc.doctor_id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                <Power className="h-3.5 w-3.5" />
                                Deactivate
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={togglingId === doc.doctor_id}
                                onClick={() => handleToggleActive(doc, true)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                              >
                                <Power className="h-3.5 w-3.5" />
                                {togglingId === doc.doctor_id ? 'Activating...' : 'Activate'}
                              </button>
                            )}
                          </div>
                        </div>

                        {isConfirmingDeactivate && (
                          <div className="flex flex-col gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 sm:flex-row sm:items-center sm:justify-between">
                            <span>
                              Confirm deactivation of <strong>{doc.full_name}</strong>? Patients will
                              no longer see this doctor in active discovery.
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={togglingId === doc.doctor_id}
                                onClick={() => handleToggleActive(doc, false)}
                                className="rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                              >
                                {togglingId === doc.doctor_id ? 'Deactivating...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeactivateId('')}
                                className="rounded-lg border border-rose-200 bg-white px-3 py-1 font-semibold text-rose-800 hover:bg-rose-100"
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
          )}
        </section>
      </div>
    </div>
  );
}
