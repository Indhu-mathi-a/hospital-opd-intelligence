import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Power,
  RefreshCw,
  Search,
  Stethoscope,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ErrorBanner } from '../components/ErrorBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAsyncState } from '../hooks/useAsyncState';
import { useAuth } from '../hooks/useAuth';
import { adminService } from '../services/adminService';
import { extractApiError } from '../utils/errorParser';

const ROLE_BADGES = {
  ADMIN: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  RECEPTIONIST: 'bg-sky-50 text-sky-700 border-sky-200',
  DOCTOR: 'bg-teal-50 text-teal-700 border-teal-200',
};

export function StaffManagementPage() {
  const { user: currentUser } = useAuth();
  const dataState = useAsyncState({ staff: [], doctors: [], departments: [] });

  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState('');

  // Create form state (RECEPTIONIST or DOCTOR only; never ADMIN)
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('RECEPTIONIST');
  const [doctorId, setDoctorId] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  // Edit form state
  const [editingStaffId, setEditingStaffId] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDoctorId, setEditDoctorId] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  // Status toggle state
  const [confirmDeactivateId, setConfirmDeactivateId] = useState('');
  const [togglingId, setTogglingId] = useState('');
  const [toggleError, setToggleError] = useState('');

  const loadData = useCallback(
    (signal) => {
      const cfg = signal ? { signal } : {};
      dataState
        .run(async () => {
          const [staff, doctors, departments] = await Promise.all([
            adminService.listStaff(cfg),
            adminService.listDoctors({ activeOnly: false, signal }),
            adminService.listDepartments({ activeOnly: false, signal }),
          ]);
          return { staff, doctors, departments };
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

  const staffList = dataState.data?.staff || [];
  const doctors = dataState.data?.doctors || [];
  const departments = dataState.data?.departments || [];

  const doctorMap = useMemo(() => {
    const map = new Map();
    for (const d of doctors) {
      map.set(d.doctor_id, d);
    }
    return map;
  }, [doctors]);

  const departmentMap = useMemo(() => {
    const map = new Map();
    for (const dept of departments) {
      map.set(dept.department_id, dept);
    }
    return map;
  }, [departments]);

  // Map active doctor_id -> staff_id for enforcing single active staff account per doctor
  const activeLinkedStaffByDoctor = useMemo(() => {
    const map = new Map();
    for (const s of staffList) {
      if (s.is_active && s.doctor_id) {
        map.set(s.doctor_id, s.staff_id);
      }
    }
    return map;
  }, [staffList]);

  const activeDoctors = useMemo(() => doctors.filter((d) => d.is_active), [doctors]);
  const availableDoctorsForNewAccount = useMemo(
    () => activeDoctors.filter((d) => !activeLinkedStaffByDoctor.has(d.doctor_id)),
    [activeDoctors, activeLinkedStaffByDoctor]
  );

  const filteredStaff = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return staffList.filter((s) => {
      if (roleFilter !== 'ALL' && s.role !== roleFilter) return false;
      if (statusFilter === 'ACTIVE' && !s.is_active) return false;
      if (statusFilter === 'INACTIVE' && s.is_active) return false;
      if (!q) return true;
      const linkedDoc = s.doctor_id ? doctorMap.get(s.doctor_id)?.full_name || '' : '';
      return (
        s.full_name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.staff_id.toLowerCase().includes(q) ||
        linkedDoc.toLowerCase().includes(q)
      );
    });
  }, [staffList, roleFilter, statusFilter, searchTerm, doctorMap]);

  const selectedStaff = useMemo(
    () => staffList.find((s) => s.staff_id === selectedId) || null,
    [staffList, selectedId]
  );

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError('');
    setActionNotice('');

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2 || trimmedName.length > 120) {
      setCreateError('Full name must be between 2 and 120 characters.');
      return;
    }
    if (!trimmedEmail) {
      setCreateError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setCreateError('Initial password must be at least 6 characters.');
      return;
    }
    if (!['RECEPTIONIST', 'DOCTOR'].includes(role)) {
      setCreateError('Role must be RECEPTIONIST or DOCTOR.');
      return;
    }
    if (role === 'DOCTOR' && !doctorId) {
      setCreateError('Please select an active doctor profile to link this Doctor account.');
      return;
    }

    setCreating(true);
    try {
      const created = await adminService.createStaff({
        full_name: trimmedName,
        email: trimmedEmail,
        role,
        password,
        doctor_id: role === 'DOCTOR' ? doctorId : null,
      });
      setFullName('');
      setEmail('');
      setPassword('');
      setDoctorId('');
      setSelectedId(created.staff_id);
      setActionNotice(`Staff account for "${created.full_name}" (${created.role}) created.`);
      loadData();
    } catch (err) {
      setCreateError(extractApiError(err, 'Unable to create staff account.'));
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (staff) => {
    setEditingStaffId(staff.staff_id);
    setEditFullName(staff.full_name);
    setEditEmail(staff.email);
    setEditDoctorId(staff.doctor_id || '');
    setEditPassword('');
    setEditError('');
    setConfirmDeactivateId('');
  };

  const handleEditSubmit = async (e, staff) => {
    e.preventDefault();
    setEditError('');
    setActionNotice('');

    const trimmedName = editFullName.trim();
    const trimmedEmail = editEmail.trim().toLowerCase();
    if (trimmedName.length < 2 || trimmedName.length > 120) {
      setEditError('Full name must be between 2 and 120 characters.');
      return;
    }
    if (!trimmedEmail) {
      setEditError('Please enter a valid email address.');
      return;
    }
    if (editPassword && editPassword.length < 6) {
      setEditError('New password must be at least 6 characters if provided.');
      return;
    }
    if (staff.role === 'DOCTOR' && !editDoctorId) {
      setEditError('Doctor staff accounts must remain linked to an active doctor profile.');
      return;
    }

    const payload = {
      full_name: trimmedName,
      email: trimmedEmail,
    };
    if (staff.role === 'DOCTOR') {
      payload.doctor_id = editDoctorId;
    }
    if (editPassword) {
      payload.password = editPassword;
    }

    setSavingEdit(true);
    try {
      const updated = await adminService.updateStaff(staff.staff_id, payload);
      setEditingStaffId('');
      setEditPassword('');
      setSelectedId(updated.staff_id);
      setActionNotice(`Staff account "${updated.full_name}" updated.`);
      loadData();
    } catch (err) {
      setEditError(extractApiError(err, 'Unable to update staff account.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (staff, nextActive) => {
    setToggleError('');
    setActionNotice('');
    setTogglingId(staff.staff_id);
    try {
      const updated = await adminService.updateStaffStatus(staff.staff_id, nextActive);
      setConfirmDeactivateId('');
      setSelectedId(updated.staff_id);
      setActionNotice(
        `Staff account "${updated.full_name}" is now ${updated.is_active ? 'Active' : 'Inactive'}.`
      );
      loadData();
    } catch (err) {
      setToggleError(extractApiError(err, 'Unable to update staff status.'));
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
              Staff Account Management
            </h1>
            <p className="text-sm text-slate-600">
              Create and govern Receptionist and Doctor login accounts stored in Google Sheets.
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
        {/* Left: Add Staff Form + Selected Staff Details */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <UserPlus className="h-4 w-4 text-indigo-600" />
              Create Staff Account
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Create Receptionist or Doctor credentials. Passwords are hashed with bcrypt on the
              backend.
            </p>

            {createError && (
              <div className="mt-3">
                <ErrorBanner message={createError} />
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4" noValidate>
              <div>
                <label htmlFor="staff-role" className="block text-sm font-medium text-slate-700">
                  Staff Role *
                </label>
                <select
                  id="staff-role"
                  value={role}
                  onChange={(e) => {
                    setRole(e.target.value);
                    if (e.target.value !== 'DOCTOR') {
                      setDoctorId('');
                    }
                    setCreateError('');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="RECEPTIONIST">RECEPTIONIST</option>
                  <option value="DOCTOR">DOCTOR</option>
                </select>
              </div>

              {role === 'DOCTOR' && (
                <div>
                  <label htmlFor="staff-doctor" className="block text-sm font-medium text-slate-700">
                    Link Active Doctor Profile *
                  </label>
                  {availableDoctorsForNewAccount.length === 0 ? (
                    <div className="mt-1.5 rounded-xl border border-dashed border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <p className="font-semibold">No unlinked active doctor profiles available.</p>
                      <p className="mt-1">
                        Create or activate an unlinked doctor profile before creating a Doctor login.
                      </p>
                      <Link
                        to="/admin/doctors"
                        className="mt-2 inline-flex items-center gap-1 font-semibold text-amber-900 underline"
                      >
                        Go to Doctor Management
                      </Link>
                    </div>
                  ) : (
                    <select
                      id="staff-doctor"
                      required
                      value={doctorId}
                      onChange={(e) => {
                        const chosenId = e.target.value;
                        setDoctorId(chosenId);
                        const doc = doctorMap.get(chosenId);
                        if (doc && !fullName.trim()) {
                          setFullName(doc.full_name);
                        }
                      }}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="">Select active doctor profile...</option>
                      {availableDoctorsForNewAccount.map((doc) => {
                        const deptName = departmentMap.get(doc.department_id)?.name || doc.department_id;
                        return (
                          <option key={doc.doctor_id} value={doc.doctor_id}>
                            {doc.full_name} — {doc.specialization} ({deptName})
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="staff-name" className="block text-sm font-medium text-slate-700">
                  Full Name *
                </label>
                <input
                  id="staff-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter staff full name"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label htmlFor="staff-email" className="block text-sm font-medium text-slate-700">
                  Email Address *
                </label>
                <input
                  id="staff-email"
                  type="email"
                  required
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@hospital.org"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label htmlFor="staff-password" className="block text-sm font-medium text-slate-700">
                  Initial Password *
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="staff-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    maxLength={128}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-3.5 pr-10 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={
                  creating || (role === 'DOCTOR' && availableDoctorsForNewAccount.length === 0)
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating Account...
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    Create Staff Account
                  </>
                )}
              </button>
            </form>
          </section>

          {selectedStaff && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">Staff Account Details</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    selectedStaff.is_active
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {selectedStaff.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="text-slate-500">Staff ID</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {selectedStaff.staff_id}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Full Name</dt>
                  <dd className="font-semibold text-slate-900">{selectedStaff.full_name}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Email</dt>
                  <dd className="text-slate-800">{selectedStaff.email}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Role</dt>
                  <dd className="font-semibold text-slate-900">{selectedStaff.role}</dd>
                </div>
                {selectedStaff.doctor_id && (
                  <div>
                    <dt className="text-slate-500">Linked Doctor Profile</dt>
                    <dd className="font-medium text-teal-800">
                      {doctorMap.get(selectedStaff.doctor_id)?.full_name || selectedStaff.doctor_id} (
                      <span className="font-mono">{selectedStaff.doctor_id}</span>)
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-slate-500">Created At</dt>
                  <dd className="text-slate-700">{selectedStaff.created_at}</dd>
                </div>
              </dl>
            </section>
          )}
        </div>

        {/* Right: Staff Directory */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Users className="h-4 w-4 text-indigo-600" />
              Staff Directory ({staffList.length})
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
                placeholder="Search by name, email, or staff ID..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="ALL">All Roles</option>
              <option value="ADMIN">ADMIN</option>
              <option value="RECEPTIONIST">RECEPTIONIST</option>
              <option value="DOCTOR">DOCTOR</option>
            </select>
          </div>

          {toggleError && <ErrorBanner message={toggleError} />}

          {dataState.loading && <LoadingSpinner label="Loading staff accounts from Google Sheets..." />}
          {!dataState.loading && dataState.error && (
            <ErrorBanner message={dataState.error} onRetry={() => loadData()} />
          )}

          {!dataState.loading && !dataState.error && filteredStaff.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
              No staff accounts match the current filter.
            </div>
          )}

          {!dataState.loading && !dataState.error && filteredStaff.length > 0 && (
            <div className="space-y-3">
              {filteredStaff.map((staff) => {
                const isSelf = currentUser?.user_id === staff.staff_id;
                const linkedDoc = staff.doctor_id ? doctorMap.get(staff.doctor_id) : null;
                const linkedDept = linkedDoc
                  ? departmentMap.get(linkedDoc.department_id)?.name
                  : '';
                const isEditing = editingStaffId === staff.staff_id;
                const isConfirmingDeactivate = confirmDeactivateId === staff.staff_id;
                const isSelected = selectedId === staff.staff_id;

                return (
                  <div
                    key={staff.staff_id}
                    className={`rounded-xl border p-4 transition-colors ${
                      isSelected
                        ? 'border-indigo-400 bg-indigo-50/30'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    {isEditing ? (
                      <form
                        onSubmit={(e) => handleEditSubmit(e, staff)}
                        className="space-y-3"
                        noValidate
                      >
                        {editError && <ErrorBanner message={editError} />}
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Full Name *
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
                              Email *
                            </label>
                            <input
                              type="email"
                              required
                              value={editEmail}
                              onChange={(e) => setEditEmail(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-600 focus:outline-none"
                            />
                          </div>
                          {staff.role === 'DOCTOR' && (
                            <div>
                              <label className="block text-xs font-medium text-slate-700">
                                Linked Doctor Profile *
                              </label>
                              <select
                                value={editDoctorId}
                                onChange={(e) => setEditDoctorId(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-600 focus:outline-none"
                              >
                                {activeDoctors
                                  .filter((d) => {
                                    const linkedTo = activeLinkedStaffByDoctor.get(d.doctor_id);
                                    return !linkedTo || linkedTo === staff.staff_id;
                                  })
                                  .map((d) => (
                                    <option key={d.doctor_id} value={d.doctor_id}>
                                      {d.full_name} — {d.specialization}
                                    </option>
                                  ))}
                              </select>
                            </div>
                          )}
                          <div>
                            <label className="block text-xs font-medium text-slate-700">
                              Reset Password (Optional)
                            </label>
                            <input
                              type="password"
                              minLength={6}
                              value={editPassword}
                              onChange={(e) => setEditPassword(e.target.value)}
                              placeholder="Leave blank to keep existing"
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
                            onClick={() => setEditingStaffId('')}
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
                            onClick={() => setSelectedId(staff.staff_id)}
                            className="text-left"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-semibold text-slate-900">
                                {staff.full_name}
                              </h3>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                  ROLE_BADGES[staff.role] ||
                                  'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {staff.role}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  staff.is_active
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {staff.is_active ? 'Active' : 'Inactive'}
                              </span>
                              {isSelf && (
                                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
                                  Current Session
                                </span>
                              )}
                            </div>

                            <p className="mt-1 text-xs text-slate-600">{staff.email}</p>

                            {staff.role === 'DOCTOR' && (
                              <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-teal-800">
                                <Stethoscope className="h-3.5 w-3.5" />
                                {linkedDoc
                                  ? `Linked: ${linkedDoc.full_name} (${linkedDoc.specialization}${
                                      linkedDept ? ` • ${linkedDept}` : ''
                                    })`
                                  : `Linked Doctor ID: ${staff.doctor_id || 'Unlinked'}`}
                              </p>
                            )}
                          </button>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(staff)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>

                            {staff.is_active ? (
                              <button
                                type="button"
                                disabled={isSelf || togglingId === staff.staff_id}
                                title={
                                  isSelf
                                    ? 'You cannot deactivate your own active Admin account'
                                    : 'Deactivate account'
                                }
                                onClick={() => setConfirmDeactivateId(staff.staff_id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                <Power className="h-3.5 w-3.5" />
                                Deactivate
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={togglingId === staff.staff_id}
                                onClick={() => handleToggleActive(staff, true)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                              >
                                <Power className="h-3.5 w-3.5" />
                                {togglingId === staff.staff_id ? 'Activating...' : 'Activate'}
                              </button>
                            )}
                          </div>
                        </div>

                        {isConfirmingDeactivate && (
                          <div className="flex flex-col gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 sm:flex-row sm:items-center sm:justify-between">
                            <span>
                              Confirm deactivation of <strong>{staff.full_name}</strong>? They will no
                              longer be able to sign in.
                              {staff.role === 'DOCTOR' &&
                                ' Their Doctor profile will remain preserved.'}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={togglingId === staff.staff_id}
                                onClick={() => handleToggleActive(staff, false)}
                                className="rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                              >
                                {togglingId === staff.staff_id ? 'Deactivating...' : 'Confirm'}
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
