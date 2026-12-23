import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { ErrorBanner } from '../components/ErrorBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAsyncState } from '../hooks/useAsyncState';
import { adminService } from '../services/adminService';
import { extractApiError } from '../utils/errorParser';

export function DepartmentsPage() {
  const listState = useAsyncState({ departments: [], doctors: [] });

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState('');

  // Create form state
  const [createName, setCreateName] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  // Edit state
  const [editingDeptId, setEditingDeptId] = useState('');
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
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
          const [departments, doctors] = await Promise.all([
            adminService.listDepartments({ activeOnly: false, signal }),
            adminService.listDoctors({ activeOnly: false, signal }),
          ]);
          return { departments, doctors };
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

  const departments = listState.data?.departments || [];
  const doctors = listState.data?.doctors || [];

  const doctorCountsByDept = useMemo(() => {
    const counts = new Map();
    for (const doc of doctors) {
      counts.set(doc.department_id, (counts.get(doc.department_id) || 0) + 1);
    }
    return counts;
  }, [doctors]);

  const filteredDepartments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return departments.filter((dept) => {
      if (statusFilter === 'ACTIVE' && !dept.is_active) return false;
      if (statusFilter === 'INACTIVE' && dept.is_active) return false;
      if (!q) return true;
      return (
        dept.name.toLowerCase().includes(q) ||
        (dept.description || '').toLowerCase().includes(q) ||
        dept.department_id.toLowerCase().includes(q)
      );
    });
  }, [departments, statusFilter, searchTerm]);

  const selectedDepartment = useMemo(
    () => departments.find((d) => d.department_id === selectedId) || null,
    [departments, selectedId]
  );

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError('');
    setActionNotice('');

    const trimmedName = createName.trim();
    const trimmedDesc = createDescription.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setCreateError('Department name must be between 2 and 100 characters.');
      return;
    }
    if (trimmedDesc.length > 300) {
      setCreateError('Description must not exceed 300 characters.');
      return;
    }

    setCreating(true);
    try {
      const created = await adminService.createDepartment({
        name: trimmedName,
        description: trimmedDesc,
      });
      setCreateName('');
      setCreateDescription('');
      setSelectedId(created.department_id);
      setActionNotice(`Department "${created.name}" created in Google Sheets.`);
      loadData();
    } catch (err) {
      setCreateError(extractApiError(err, 'Unable to create department.'));
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (dept) => {
    setEditingDeptId(dept.department_id);
    setEditName(dept.name);
    setEditDescription(dept.description || '');
    setEditError('');
    setConfirmDeactivateId('');
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setEditError('');
    setActionNotice('');

    const trimmedName = editName.trim();
    const trimmedDesc = editDescription.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setEditError('Department name must be between 2 and 100 characters.');
      return;
    }
    if (trimmedDesc.length > 300) {
      setEditError('Description must not exceed 300 characters.');
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await adminService.updateDepartment(editingDeptId, {
        name: trimmedName,
        description: trimmedDesc,
      });
      setEditingDeptId('');
      setSelectedId(updated.department_id);
      setActionNotice(`Department "${updated.name}" updated.`);
      loadData();
    } catch (err) {
      setEditError(extractApiError(err, 'Unable to update department.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (dept, nextActive) => {
    setToggleError('');
    setActionNotice('');
    setTogglingId(dept.department_id);
    try {
      const updated = await adminService.updateDepartment(dept.department_id, {
        is_active: nextActive,
      });
      setConfirmDeactivateId('');
      setSelectedId(updated.department_id);
      setActionNotice(
        `Department "${updated.name}" is now ${updated.is_active ? 'Active' : 'Inactive'}.`
      );
      loadData();
    } catch (err) {
      setToggleError(extractApiError(err, 'Unable to update department status.'));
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
              Department Management
            </h1>
            <p className="text-sm text-slate-600">
              Create, update, inspect, and activate or deactivate OPD departments in Google Sheets.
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
        {/* Left: Create Form + Selected Department Details */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-indigo-600" />
              Create Department
            </h2>

            {createError && (
              <div className="mt-3">
                <ErrorBanner message={createError} />
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4" noValidate>
              <div>
                <label htmlFor="dept-name" className="block text-sm font-medium text-slate-700">
                  Department Name *
                </label>
                <input
                  id="dept-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="e.g. General Medicine"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label htmlFor="dept-desc" className="block text-sm font-medium text-slate-700">
                  Description (Optional)
                </label>
                <textarea
                  id="dept-desc"
                  rows={3}
                  maxLength={300}
                  value={createDescription}
                  onChange={(e) => setCreateDescription(e.target.value)}
                  placeholder="Brief clinical scope..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={creating}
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
                    Create Department
                  </>
                )}
              </button>
            </form>
          </section>

          {selectedDepartment && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">Department Details</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    selectedDepartment.is_active
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {selectedDepartment.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="text-slate-500">Department ID</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {selectedDepartment.department_id}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Name</dt>
                  <dd className="font-semibold text-slate-900">{selectedDepartment.name}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Description</dt>
                  <dd className="text-slate-700">
                    {selectedDepartment.description || 'No description provided.'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Linked Doctor Profiles</dt>
                  <dd className="font-semibold text-slate-900">
                    {doctorCountsByDept.get(selectedDepartment.department_id) || 0}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Created At</dt>
                  <dd className="text-slate-700">{selectedDepartment.created_at}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Last Updated</dt>
                  <dd className="text-slate-700">{selectedDepartment.updated_at}</dd>
                </div>
              </dl>
            </section>
          )}
        </div>

        {/* Right: Department List, Edit, Activate/Deactivate */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Building2 className="h-4 w-4 text-indigo-600" />
              Configured Departments ({departments.length})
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

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search departments by name, description, or ID..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {toggleError && <ErrorBanner message={toggleError} />}

          {listState.loading && <LoadingSpinner label="Loading departments from Google Sheets..." />}
          {!listState.loading && listState.error && (
            <ErrorBanner message={listState.error} onRetry={() => loadData()} />
          )}

          {!listState.loading && !listState.error && departments.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-600">
              No departments found in the Google Sheets `Departments` worksheet yet. Use the form on
              the left to create the first department.
            </div>
          )}

          {!listState.loading &&
            !listState.error &&
            departments.length > 0 &&
            filteredDepartments.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                No departments match the current filter.
              </div>
            )}

          {!listState.loading && !listState.error && filteredDepartments.length > 0 && (
            <div className="space-y-3">
              {filteredDepartments.map((dept) => {
                const isEditing = editingDeptId === dept.department_id;
                const isConfirmingDeactivate = confirmDeactivateId === dept.department_id;
                const isSelected = selectedId === dept.department_id;

                return (
                  <div
                    key={dept.department_id}
                    className={`rounded-xl border p-4 transition-colors ${
                      isSelected
                        ? 'border-indigo-400 bg-indigo-50/30'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    {isEditing ? (
                      <form onSubmit={handleEditSubmit} className="space-y-3" noValidate>
                        {editError && <ErrorBanner message={editError} />}
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Department Name *
                          </label>
                          <input
                            type="text"
                            required
                            minLength={2}
                            maxLength={100}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-600 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Description
                          </label>
                          <textarea
                            rows={2}
                            maxLength={300}
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-600 focus:outline-none"
                          />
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
                            onClick={() => setEditingDeptId('')}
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
                            onClick={() => setSelectedId(dept.department_id)}
                            className="text-left"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-semibold text-slate-900">
                                {dept.name}
                              </h3>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  dept.is_active
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {dept.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-600">
                              {dept.description || 'No description provided.'}
                            </p>
                            <p className="mt-1 font-mono text-[11px] text-slate-400">
                              {dept.department_id}
                            </p>
                          </button>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(dept)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>

                            {dept.is_active ? (
                              <button
                                type="button"
                                disabled={togglingId === dept.department_id}
                                onClick={() => setConfirmDeactivateId(dept.department_id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                <Power className="h-3.5 w-3.5" />
                                Deactivate
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={togglingId === dept.department_id}
                                onClick={() => handleToggleActive(dept, true)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                              >
                                <Power className="h-3.5 w-3.5" />
                                {togglingId === dept.department_id ? 'Activating...' : 'Activate'}
                              </button>
                            )}
                          </div>
                        </div>

                        {isConfirmingDeactivate && (
                          <div className="flex flex-col gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 sm:flex-row sm:items-center sm:justify-between">
                            <span>
                              Confirm deactivation of <strong>{dept.name}</strong>? Patients will no
                              longer see it as an active department.
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={togglingId === dept.department_id}
                                onClick={() => handleToggleActive(dept, false)}
                                className="rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                              >
                                {togglingId === dept.department_id ? 'Deactivating...' : 'Confirm'}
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
