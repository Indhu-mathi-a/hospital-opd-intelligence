import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  ChevronRight,
  Clock,
  RefreshCw,
  Search,
  Stethoscope,
} from 'lucide-react';
import { AvailabilityBadge } from '../components/AvailabilityBadge';
import { ErrorBanner } from '../components/ErrorBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PatientFlowStepper, SeniorFlowFooter } from '../components/PatientFlowStepper';
import { useAsyncState } from '../hooks/useAsyncState';
import { discoveryService } from '../services/discoveryService';

export function DiscoveryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedDepartmentId = searchParams.get('department') || '';
  const initialQuery = searchParams.get('q') || '';
  const [searchTerm, setSearchTerm] = useState(initialQuery);

  const departmentsState = useAsyncState([]);
  const doctorsState = useAsyncState([]);

  const loadDepartments = useCallback(
    (signal) => {
      departmentsState
        .run(() => discoveryService.getActiveDepartments(signal ? { signal } : {}))
        .catch(() => {});
    },
    [departmentsState.run]
  );

  const loadDoctors = useCallback(
    (departmentId, signal) => {
      doctorsState
        .run(() => discoveryService.getActiveDoctors({ departmentId, signal }))
        .catch(() => {});
    },
    [doctorsState.run]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadDepartments(controller.signal);
    return () => controller.abort();
  }, [loadDepartments]);

  useEffect(() => {
    const controller = new AbortController();
    loadDoctors(selectedDepartmentId, controller.signal);
    return () => controller.abort();
  }, [selectedDepartmentId, loadDoctors]);

  const departments = departmentsState.data || [];
  const doctors = doctorsState.data || [];

  const departmentMap = useMemo(() => {
    const map = new Map();
    for (const dept of departments) {
      map.set(dept.department_id, dept);
    }
    return map;
  }, [departments]);

  const filteredDoctors = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return doctors;
    return doctors.filter((doc) => {
      const deptName = departmentMap.get(doc.department_id)?.name || '';
      return (
        doc.full_name.toLowerCase().includes(query) ||
        doc.specialization.toLowerCase().includes(query) ||
        deptName.toLowerCase().includes(query)
      );
    });
  }, [doctors, searchTerm, departmentMap]);

  const handleSelectDepartment = (departmentId) => {
    if (departmentId) {
      setSearchParams({ department: departmentId });
    } else {
      setSearchParams({});
    }
  };

  const handleRefreshAll = () => {
    loadDepartments();
    loadDoctors(selectedDepartmentId);
  };

  const selectedDept = selectedDepartmentId ? departmentMap.get(selectedDepartmentId) : null;

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border-2 border-slate-200 bg-gradient-to-b from-white via-[#f7fafe] to-[#eef4fc] p-5 shadow-xs sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1b3687] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Home
            </Link>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-3xl">
              Step 2: Choose a Department &amp; Doctor
            </h1>
            <p className="text-sm text-slate-700 sm:text-base">
              Pick a clinic below, then tap any doctor to view timings and book your visit.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={departmentsState.loading || doctorsState.loading}
            className="inline-flex min-h-[44px] items-center gap-2 self-start rounded-full border-2 border-slate-300 bg-white px-4 py-2 text-sm font-bold text-[#1b3687] hover:border-[#1b3687] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${
                departmentsState.loading || doctorsState.loading ? 'animate-spin' : ''
              }`}
            />
            Refresh List
          </button>
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Building2 className="h-4 w-4 text-blue-600" />
            Active OPD Departments
          </h2>
          {selectedDepartmentId && (
            <button
              type="button"
              onClick={() => handleSelectDepartment('')}
              className="self-start text-xs font-semibold text-blue-700 hover:text-blue-800 sm:self-auto"
            >
              Show All Departments
            </button>
          )}
        </div>

        {departmentsState.loading && <LoadingSpinner label="Loading departments..." />}
        {!departmentsState.loading && departmentsState.error && (
          <div className="mt-4">
            <ErrorBanner message={departmentsState.error} onRetry={() => loadDepartments()} />
          </div>
        )}
        {!departmentsState.loading && !departmentsState.error && departments.length === 0 && (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
            No active hospital departments have been configured yet.
          </div>
        )}
        {!departmentsState.loading && !departmentsState.error && departments.length > 0 && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <button
              type="button"
              onClick={() => handleSelectDepartment('')}
              className={`rounded-xl border p-4 text-left transition-colors ${
                !selectedDepartmentId
                  ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
              }`}
            >
              <p className="text-sm font-semibold text-slate-900">All Active Departments</p>
              <p className="mt-1 text-xs text-slate-600">
                View doctors across all {departments.length} department
                {departments.length === 1 ? '' : 's'}.
              </p>
            </button>

            {departments.map((dept) => {
              const isSelected = selectedDepartmentId === dept.department_id;
              return (
                <button
                  key={dept.department_id}
                  type="button"
                  onClick={() => handleSelectDepartment(dept.department_id)}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900">{dept.name}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                    {dept.description || 'No department description provided.'}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Stethoscope className="h-4 w-4 text-blue-600" />
              {selectedDept ? `${selectedDept.name} Doctors` : 'Active OPD Doctors'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Select a doctor to inspect full profile details and published OPD shifts.
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by name or specialty..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        {doctorsState.loading && <LoadingSpinner label="Loading doctors..." />}
        {!doctorsState.loading && doctorsState.error && (
          <div className="mt-4">
            <ErrorBanner
              message={doctorsState.error}
              onRetry={() => loadDoctors(selectedDepartmentId)}
            />
          </div>
        )}
        {!doctorsState.loading && !doctorsState.error && doctors.length === 0 && (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
            {selectedDepartmentId
              ? 'No active doctors are currently listed under the selected department.'
              : 'No active OPD doctors have been configured yet.'}
          </div>
        )}
        {!doctorsState.loading &&
          !doctorsState.error &&
          doctors.length > 0 &&
          filteredDoctors.length === 0 && (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
              No doctors match your search filter.
            </div>
          )}

        {!doctorsState.loading && !doctorsState.error && filteredDoctors.length > 0 && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {filteredDoctors.map((doc) => {
              const deptName = departmentMap.get(doc.department_id)?.name;
              return (
                <Link
                  key={doc.doctor_id}
                  to={`/doctors/${doc.doctor_id}`}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition-all hover:border-blue-300 hover:bg-white hover:shadow-sm"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-slate-900 group-hover:text-blue-700">
                          {doc.full_name}
                        </h3>
                        <p className="text-xs font-medium text-slate-600">{doc.specialization}</p>
                      </div>
                      <AvailabilityBadge status={doc.availability_status} />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-600">
                      {deptName && (
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="h-3.5 w-3.5 text-slate-400" />
                          {deptName}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {doc.consultation_duration_min} min consultation
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-end text-sm font-bold text-[#1b3687]">
                    Choose This Doctor
                    <ChevronRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <SeniorFlowFooter
        backTo="/"
        backLabel="Back to Home"
        nextTo="/book"
        nextLabel="Next Step: Pick Date & Time"
      />

      <PatientFlowStepper currentStep={2} />
    </div>
  );
}
