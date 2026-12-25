import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  Stethoscope,
  Ticket,
  UserPlus,
  Users,
} from 'lucide-react';
import { CityCareBrandMark } from './components/CityCareBrandMark';
import { CityCareLogo } from './components/CityCareLogo';
import { HospitalSketchIllustration } from './components/HospitalSketchIllustration';
import {
  API_BASE_URL,
  buildPortalUrl,
  getHospitalPortalBaseUrl,
  getPatientPortalBaseUrl,
} from './utils/portalUrls';

const HOSPITAL_SERVICES = [
  {
    title: 'Specialist OPD Consultations',
    description:
      'Explore active City Care Hospital departments, specialist credentials, and scheduled clinic timings before booking.',
    icon: Stethoscope,
  },
  {
    title: 'Online Slot Appointment Booking',
    description:
      'Choose a convenient date and open time slot online with automatic duplicate-booking protection.',
    icon: CalendarPlus,
  },
  {
    title: 'Live OPD Token & Wait Tracking',
    description:
      'Receive your OPD token upon booking or arrival and view estimated waiting times from home.',
    icon: Ticket,
  },
  {
    title: 'Walk-In & Reception Check-In',
    description:
      'Hospital receptionists help walk-in and arriving patients check in smoothly and join the live doctor queue.',
    icon: ClipboardCheck,
  },
  {
    title: 'Verified Email Confirmations',
    description:
      'Receive instant appointment confirmations, rescheduling alerts, and delay updates via email.',
    icon: Mail,
  },
  {
    title: 'Senior-Friendly Guided Flow',
    description:
      'Step-by-step navigation with large buttons, clear text, and calm high-contrast screens for every patient.',
    icon: ShieldCheck,
  },
];

const PATIENT_STEPS = [
  {
    step: '01',
    title: 'Sign In or Register',
    description: 'Create your patient profile once or sign in securely with your email.',
    icon: UserPlus,
  },
  {
    step: '02',
    title: 'Choose Clinic & Doctor',
    description: 'Browse real hospital departments and pick an active specialist.',
    icon: Stethoscope,
  },
  {
    step: '03',
    title: 'Pick Date & Time',
    description: 'Tap an open day and consultation slot that fits your schedule.',
    icon: CalendarCheck,
  },
  {
    step: '04',
    title: 'Track Token & Visit',
    description: 'Check your OPD token number and live wait estimate before arriving.',
    icon: Clock,
  },
];

function AvailabilityTag({ status }) {
  const normalized = String(status || '').toUpperCase();
  const isAvailable = normalized === 'AVAILABLE' || normalized === 'ON_DUTY';
  const isBusy = normalized === 'IN_CONSULTATION' || normalized === 'DELAYED';

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
        isAvailable
          ? 'bg-[#eaf8ee] text-[#14532d]'
          : isBusy
          ? 'bg-[#e8eef8] text-[#1b3687]'
          : 'bg-slate-100 text-slate-600'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isAvailable ? 'bg-[#15803d]' : isBusy ? 'bg-[#1b3687]' : 'bg-slate-400'
        }`}
      />
      {normalized === 'AVAILABLE'
        ? 'Available'
        : normalized === 'IN_CONSULTATION'
        ? 'In Consultation'
        : normalized === 'ON_BREAK'
        ? 'On Break'
        : normalized === 'DELAYED'
        ? 'Delayed'
        : normalized === 'UNAVAILABLE'
        ? 'Unavailable'
        : status || 'Scheduled'}
    </span>
  );
}

export default function App() {
  const [apiStatus, setApiStatus] = useState('checking');
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryError, setDirectoryError] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllDoctors, setShowAllDoctors] = useState(false);

  const patientBaseUrl = getPatientPortalBaseUrl();
  const hospitalBaseUrl = getHospitalPortalBaseUrl();

  const patientHomeUrl = buildPortalUrl(patientBaseUrl, '/');
  const patientLoginUrl = buildPortalUrl(patientBaseUrl, '/login');
  const patientRegisterUrl = buildPortalUrl(patientBaseUrl, '/register');
  const patientBookUrl = buildPortalUrl(patientBaseUrl, '/book');
  const patientDiscoverUrl = buildPortalUrl(patientBaseUrl, '/discover');

  const hospitalHomeUrl = buildPortalUrl(hospitalBaseUrl, '/');
  const hospitalLoginUrl = buildPortalUrl(hospitalBaseUrl, '/login');

  const loadDirectory = useCallback(async (signal) => {
    setDirectoryLoading(true);
    setDirectoryError('');
    try {
      const [healthRes, deptRes, docRes] = await Promise.all([
        fetch(`${API_BASE_URL}/health`, { method: 'GET', signal }).catch(() => null),
        fetch(`${API_BASE_URL}/api/v1/admin/departments?active_only=true`, {
          method: 'GET',
          signal,
        }),
        fetch(`${API_BASE_URL}/api/v1/admin/doctors?active_only=true`, {
          method: 'GET',
          signal,
        }),
      ]);

      setApiStatus(healthRes?.ok || deptRes.ok ? 'online' : 'standby');

      if (!deptRes.ok || !docRes.ok) {
        throw new Error('Unable to load live departments and doctors from the hospital server.');
      }

      const [deptJson, docJson] = await Promise.all([deptRes.json(), docRes.json()]);
      setDepartments(Array.isArray(deptJson) ? deptJson : []);
      setDoctors(Array.isArray(docJson) ? docJson : []);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setApiStatus('standby');
      setDirectoryError(
        'Live clinic directory is temporarily unreachable. You can still enter either portal below.'
      );
    } finally {
      setDirectoryLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadDirectory(controller.signal);
    return () => controller.abort();
  }, [loadDirectory]);

  const deptMap = useMemo(() => {
    const map = new Map();
    for (const dept of departments) {
      map.set(dept.department_id, dept);
    }
    return map;
  }, [departments]);

  const doctorCountByDept = useMemo(() => {
    const counts = new Map();
    for (const doc of doctors) {
      counts.set(doc.department_id, (counts.get(doc.department_id) || 0) + 1);
    }
    return counts;
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return doctors.filter((doc) => {
      if (selectedDeptId && doc.department_id !== selectedDeptId) return false;
      if (!q) return true;
      const deptName = deptMap.get(doc.department_id)?.name || '';
      return (
        doc.full_name.toLowerCase().includes(q) ||
        doc.specialization.toLowerCase().includes(q) ||
        deptName.toLowerCase().includes(q)
      );
    });
  }, [doctors, selectedDeptId, searchQuery, deptMap]);

  const visibleDoctors = showAllDoctors ? filteredDoctors : filteredDoctors.slice(0, 6);

  const handleHeroSearch = (e) => {
    e.preventDefault();
    const target = document.getElementById('doctors');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      data-api-status={apiStatus}
      className="relative min-h-screen w-full overflow-x-clip flex flex-col bg-[#f5f8fc] text-slate-900"
    >
      {/* Top Clinical Utility Strip */}
      <div className="hidden border-b border-white/10 bg-[#142a6b] text-slate-100 sm:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-1.5 text-xs font-medium sm:px-6">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#77e58c]" />
            <span>
              City Care Hospital • Multispecialty Outpatient Care &amp; Clinical Coordination
            </span>
          </div>
          <div className="flex items-center gap-4 text-[#b8f3c4]">
            <a href="#about" className="transition-colors hover:text-white">
              About Hospital
            </a>
            <span className="text-white/25">|</span>
            <a href={patientHomeUrl} className="transition-colors hover:text-white">
              Patient Portal
            </a>
            <span className="text-white/25">|</span>
            <a href={hospitalHomeUrl} className="transition-colors hover:text-white">
              Doctor &amp; Staff Portal
            </a>
          </div>
        </div>
      </div>

      {/* Sticky White Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 shadow-2xs backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <a href="#top" className="flex min-w-0 items-center gap-3">
            <CityCareLogo className="h-10 w-10 shrink-0 shadow-2xs" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-[#1b3687]">
                City Care Hospital
              </p>
              <p className="truncate text-[11px] font-semibold tracking-wide text-slate-600">
                Multispecialty Out Patient Centre
              </p>
            </div>
          </a>

          <nav className="hidden items-center gap-5 whitespace-nowrap text-sm font-semibold text-slate-700 lg:flex">
            <a href="#about" className="transition-colors hover:text-[#1b3687]">
              About
            </a>
            <a href="#services" className="transition-colors hover:text-[#1b3687]">
              Services
            </a>
            <a href="#departments" className="transition-colors hover:text-[#1b3687]">
              Departments
            </a>
            <a href="#doctors" className="transition-colors hover:text-[#1b3687]">
              Doctors
            </a>
            <a href="#portals" className="transition-colors hover:text-[#1b3687]">
              Portals
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href={patientBookUrl}
              className="hidden items-center gap-1.5 rounded-full bg-[#77e58c] px-4 py-2 text-xs font-bold text-[#0b2347] shadow-2xs transition-colors hover:bg-[#5fd877] sm:inline-flex"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Book Appointment
            </a>
            <a
              href={hospitalHomeUrl}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1b3687] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#142a6b]"
            >
              Doctor &amp; Staff
              <ArrowRight className="h-3.5 w-3.5 text-[#77e58c]" />
            </a>
          </div>
        </div>
      </header>

      {/* Consumer Hospital Hero (Hospital About & Overview) */}
      <section
        id="top"
        className="border-b border-slate-200/80 bg-gradient-to-b from-white via-[#f7fafe] to-[#eef4fc]"
      >
        <div className="mx-auto max-w-6xl px-4 pb-12 pt-6 sm:px-6 sm:pb-16 sm:pt-10">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Hero Left */}
            <div className="min-w-0 space-y-5 lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1b3687]/20 bg-white px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#1b3687]">
                <Building2 className="h-4 w-4 text-[#1b3687]" />
                City Care Hospital
              </span>

              <h1 className="text-3xl font-extrabold tracking-tight text-[#1b3687] sm:text-5xl sm:leading-[1.12]">
                Coordinated Multispecialty Care at City Care Hospital.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-700">
                City Care Hospital unites specialist outpatient clinics, doctor schedules, front-desk
                check-in, and real-time queue transparency in one connected hospital system—built
                for patients, seniors, and clinical care teams.
              </p>

              {/* Live Directory Search */}
              <form
                onSubmit={handleHeroSearch}
                className="flex flex-col gap-2 rounded-2xl border-2 border-slate-300 bg-white p-1.5 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search hospital departments or doctors (e.g. Cardiology, Orthopaedics)..."
                    className="min-h-[46px] w-full rounded-xl py-2 pl-11 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#1b3687] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#142a6b]"
                >
                  Search Clinics
                </button>
              </form>

              {/* Primary Actions */}
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#about"
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-[#77e58c] px-6 py-2.5 text-base font-bold text-[#0b2347] shadow-sm transition-colors hover:bg-[#5fd877]"
                >
                  Hospital Details
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href={patientHomeUrl}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full border-2 border-[#1b3687] bg-white px-5 py-2.5 text-sm font-bold text-[#1b3687] transition-colors hover:bg-[#eff4fb]"
                >
                  Patient Portal
                </a>
                <a
                  href={hospitalHomeUrl}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full border-2 border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:border-[#1b3687] hover:text-[#1b3687]"
                >
                  Staff Portal
                </a>
              </div>

              {/* Honest Live Hospital Counts */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-sm font-semibold text-slate-700">
                <span className="inline-flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#1b3687]" />
                  {directoryLoading ? 'Loading clinics...' : `${departments.length} Clinical Departments`}
                </span>
                <span className="inline-flex items-center gap-2">
                  <Stethoscope className="h-4 w-4 text-[#1b3687]" />
                  {directoryLoading ? 'Loading doctors...' : `${doctors.length} Specialist Doctors`}
                </span>
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#14532d]" />
                  Integrated Patient &amp; Staff Care
                </span>
              </div>
            </div>

            {/* Hero Right Architectural Sketch & City Care Emblem */}
            <div className="min-w-0 lg:col-span-5">
              <div className="overflow-hidden rounded-[28px] border-2 border-slate-200 bg-white shadow-sm">
                <div className="bg-gradient-to-b from-white via-[#f9fbff] to-[#eef4fc] px-3 pt-4 pb-6">
                  <HospitalSketchIllustration className="mx-auto w-full" />
                </div>
                <div className="-mt-5 rounded-t-[24px] bg-white px-5 pb-6 pt-5 text-center shadow-[0_-6px_20px_-8px_rgba(15,35,95,0.08)]">
                  <CityCareBrandMark
                    compact
                    subtitle="City Care Hospital • Multispecialty Out Patient Centre"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-14 px-4 py-12 sm:px-6 sm:py-16">
        {/* SECTION 0: About City Care Hospital & Hospital Details */}
        <section id="about" className="space-y-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#1b3687]">
              About The Hospital
            </p>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-3xl">
              About City Care Hospital &amp; Hospital Details
            </h2>
          </div>

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="min-w-0 space-y-4 rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
              <h3 className="text-lg font-extrabold text-[#1b3687]">
                Our Care Philosophy &amp; Hospital Operations
              </h3>
              <p className="text-sm leading-relaxed text-slate-700 sm:text-base">
                City Care Hospital operates a coordinated outpatient ecosystem designed to reduce
                avoidable waiting times and bring complete clarity to every hospital visit. Every
                clinical department, specialist consultation schedule, reception arrival check-in, and
                doctor queue update works together seamlessly on one shared platform.
              </p>

              <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-[#f8fafc] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#1b3687]">
                    Specialist Clinics
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Dedicated outpatient departments managed with configured shifts and break rules.
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-[#f8fafc] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#1b3687]">
                    Clear Wait Times
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Dynamic queue estimation computed from real consultation pace and doctor delays.
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-[#f8fafc] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#1b3687]">
                    Senior-Friendly
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Guided step-by-step login and appointment tools crafted for older adults.
                  </p>
                </div>
              </div>
            </div>

            <div className="min-w-0 rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-extrabold text-[#1b3687]">Hospital Details</h3>
                <span className="rounded-full bg-[#eaf8ee] px-3 py-1 text-xs font-bold text-[#14532d]">
                  Live Directory
                </span>
              </div>

              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between gap-3 border-b border-slate-100 pb-2.5">
                  <dt className="text-slate-600">Hospital Name</dt>
                  <dd className="text-right font-bold text-[#1b3687]">City Care Hospital</dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-slate-100 pb-2.5">
                  <dt className="text-slate-600">Care Centre</dt>
                  <dd className="text-right font-bold text-slate-900">
                    Multispecialty Out Patient Centre
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-slate-100 pb-2.5">
                  <dt className="text-slate-600">Active Departments</dt>
                  <dd className="text-right font-bold text-slate-900">
                    {directoryLoading ? '...' : `${departments.length} clinics`}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-slate-100 pb-2.5">
                  <dt className="text-slate-600">Active Specialists</dt>
                  <dd className="text-right font-bold text-slate-900">
                    {directoryLoading ? '...' : `${doctors.length} doctors`}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-slate-100 pb-2.5">
                  <dt className="text-slate-600">Patient Channels</dt>
                  <dd className="text-right font-bold text-slate-900">
                    Online Booking &amp; Walk-In Desk
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-600">Notifications</dt>
                  <dd className="text-right font-bold text-slate-900">
                    Email Confirmations &amp; Alerts
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        {/* SECTION 1: Consumer Hospital Services */}
        <section id="services" className="space-y-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#1b3687]">
                Hospital Care Services
              </p>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-3xl">
                What City Care Hospital Provides
              </h2>
            </div>
            <p className="max-w-md text-sm text-slate-600">
              Built to remove uncertainty from outpatient hospital visits—for patients, seniors, and
              clinical care teams alike.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {HOSPITAL_SERVICES.map(({ title, description, icon: Icon }) => (
              <div
                key={title}
                className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs transition hover:border-[#1b3687]"
              >
                <div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-base font-bold text-[#1b3687]">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 2: Live Medical Departments (from Google Sheets) */}
        <section id="departments" className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#1b3687]">
                Clinical Specialties
              </p>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-3xl">
                Active Medical Departments
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Select any clinic below to view its doctors or jump straight to appointment booking.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {selectedDeptId && (
                <button
                  type="button"
                  onClick={() => setSelectedDeptId('')}
                  className="rounded-full border-2 border-slate-300 bg-white px-4 py-2 text-xs font-bold text-[#1b3687] hover:border-[#1b3687]"
                >
                  Show All Clinics
                </button>
              )}
              <button
                type="button"
                onClick={() => loadDirectory()}
                disabled={directoryLoading}
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-slate-300 bg-white px-4 py-2 text-xs font-bold text-[#1b3687] hover:border-[#1b3687] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${directoryLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          {directoryError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-slate-300 bg-white p-4 text-sm text-slate-700">
              <span>{directoryError}</span>
              <button
                type="button"
                onClick={() => loadDirectory()}
                className="rounded-full bg-[#1b3687] px-4 py-1.5 text-xs font-bold text-white"
              >
                Try Again
              </button>
            </div>
          )}

          {directoryLoading && departments.length === 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 animate-pulse">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="h-36 rounded-2xl border border-slate-200 bg-white p-5" />
              ))}
            </div>
          ) : departments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
              Active outpatient departments will appear here once configured by City Care Hospital
              administrators.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {departments.map((dept) => {
                const docCount = doctorCountByDept.get(dept.department_id) || 0;
                const isSelected = selectedDeptId === dept.department_id;
                return (
                  <div
                    key={dept.department_id}
                    className={`flex min-w-0 flex-col justify-between rounded-2xl border-2 bg-white p-5 shadow-2xs transition ${
                      isSelected
                        ? 'border-[#1b3687] bg-[#eff4fb]'
                        : 'border-slate-200 hover:border-[#1b3687]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687]">
                          <Building2 className="h-5 w-5" />
                        </span>
                        <span className="rounded-full bg-[#eaf8ee] px-3 py-1 text-xs font-bold text-[#14532d]">
                          {docCount} {docCount === 1 ? 'Doctor' : 'Doctors'}
                        </span>
                      </div>
                      <h3 className="mt-3.5 text-lg font-bold text-[#1b3687]">{dept.name}</h3>
                      {dept.description && (
                        <p className="mt-1 text-sm text-slate-600 line-clamp-2">
                          {dept.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDeptId(isSelected ? '' : dept.department_id);
                          const el = document.getElementById('doctors');
                          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="text-[#1b3687] hover:underline"
                      >
                        {isSelected ? 'Showing Doctors' : 'Filter Doctors'}
                      </button>
                      <a
                        href={buildPortalUrl(
                          patientBaseUrl,
                          `/discover?department=${dept.department_id}`
                        )}
                        className="inline-flex items-center gap-1 rounded-full bg-[#eaf8ee] px-3 py-1.5 text-[#1b3687] hover:bg-[#d5f3de]"
                      >
                        Book Clinic <ArrowRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION 3: Real Outpatient Specialists (from Google Sheets) */}
        <section id="doctors" className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#1b3687]">
                Our Medical Team
              </p>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-3xl">
                {selectedDeptId
                  ? `Doctors in ${deptMap.get(selectedDeptId)?.name || 'Selected Clinic'}`
                  : 'Outpatient Specialists at City Care'}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Real active specialist profiles and consultation timings from the hospital schedule.
              </p>
            </div>
            <a
              href={patientDiscoverUrl}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1b3687] hover:underline"
            >
              Open Full Directory <ArrowRight className="h-4 w-4" />
            </a>
          </div>

          {directoryLoading && doctors.length === 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 animate-pulse">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-40 rounded-2xl border border-slate-200 bg-white p-5" />
              ))}
            </div>
          ) : filteredDoctors.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
              No doctors match your current filter or search.{' '}
              {(selectedDeptId || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDeptId('');
                    setSearchQuery('');
                  }}
                  className="font-bold text-[#1b3687] underline"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visibleDoctors.map((doc) => {
                  const dept = deptMap.get(doc.department_id);
                  return (
                    <div
                      key={doc.doctor_id}
                      className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs transition hover:border-[#1b3687]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="inline-flex items-center rounded-full bg-[#e8eef8] px-3 py-1 text-xs font-bold text-[#1b3687]">
                            {dept?.name || 'OPD Clinic'}
                          </span>
                          <AvailabilityTag status={doc.availability_status} />
                        </div>
                        <h3 className="mt-3.5 text-lg font-bold text-[#1b3687]">
                          {doc.full_name}
                        </h3>
                        <p className="mt-0.5 text-sm text-slate-700">{doc.specialization}</p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-sm">
                        <span className="inline-flex items-center gap-1.5 text-slate-600">
                          <Clock className="h-4 w-4 text-[#1b3687]" />
                          {doc.consultation_duration_min} min visit
                        </span>
                        <a
                          href={buildPortalUrl(patientBaseUrl, `/book/${doc.doctor_id}`)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#77e58c] px-4 py-1.5 text-xs font-bold text-[#0b2347] hover:bg-[#5fd877]"
                        >
                          Book Visit <ArrowRight className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>

              {filteredDoctors.length > 6 && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAllDoctors((prev) => !prev)}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-full border-2 border-[#1b3687] bg-white px-6 py-2 text-sm font-bold text-[#1b3687] transition-colors hover:bg-[#eff4fb]"
                  >
                    {showAllDoctors
                      ? 'Show Fewer Doctors'
                      : `View All ${filteredDoctors.length} Specialists`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* SECTION 4: 4-Step Patient Appointment Journey */}
        <section className="space-y-6">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#1b3687]">
                Simple 4-Step Flow
              </p>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-3xl">
                How to Book Your Visit at City Care
              </h2>
            </div>
            <p className="text-sm text-slate-600">Designed for effortless senior navigation.</p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PATIENT_STEPS.map(({ step, title, description, icon: Icon }) => (
              <div
                key={step}
                className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-extrabold tracking-widest text-[#1b3687]">
                      STEP {step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-bold text-[#1b3687]">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 5: Dedicated Portals for Patients & Hospital Teams */}
        <section id="portals" className="space-y-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#1b3687]">
              Portal Access
            </p>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#1b3687] sm:text-3xl">
              Enter Your City Care Portal
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:gap-6">
            {/* Patient Portal Card */}
            <div className="flex min-w-0 flex-col justify-between rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-xs">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687]">
                    <Users className="h-6 w-6" />
                  </span>
                  <span className="rounded-full bg-[#eaf8ee] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#14532d]">
                    For Patients &amp; Families
                  </span>
                </div>

                <h3 className="mt-4 text-xl font-extrabold text-[#1b3687]">
                  Patient Care Portal
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  Book doctor visits, view your OPD token, check live estimated wait times, and
                  manage upcoming appointments.
                </p>
              </div>

              <div className="mt-6 space-y-3 border-t border-slate-100 pt-5">
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <a
                    href={patientHomeUrl}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#77e58c] px-5 py-2.5 text-sm font-bold text-[#0b2347] hover:bg-[#5fd877]"
                  >
                    Open Patient Portal
                    <ArrowRight className="h-4 w-4" />
                  </a>
                  <a
                    href={patientLoginUrl}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-full border-2 border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-[#1b3687] hover:border-[#1b3687]"
                  >
                    Sign In
                  </a>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-600">Direct Sign In:</span>
                  <a
                    href={buildPortalUrl(patientBaseUrl, '/login?mode=patient')}
                    className="rounded-full bg-[#eaf8ee] px-3 py-1 font-bold text-[#1b3687] hover:bg-[#d5f3de]"
                  >
                    Patient
                  </a>
                  <a
                    href={buildPortalUrl(patientBaseUrl, '/login?mode=senior')}
                    className="rounded-full bg-[#eaf8ee] px-3 py-1 font-bold text-[#1b3687] hover:bg-[#d5f3de]"
                  >
                    Senior Citizen
                  </a>
                  <a
                    href={patientRegisterUrl}
                    className="rounded-full bg-[#e8eef8] px-3 py-1 font-bold text-[#1b3687] hover:bg-[#dce6f7]"
                  >
                    New Patient
                  </a>
                </div>
              </div>
            </div>

            {/* Hospital Staff Portal Card */}
            <div className="flex min-w-0 flex-col justify-between rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-xs">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#e8eef8] text-[#1b3687]">
                    <Building2 className="h-6 w-6" />
                  </span>
                  <span className="rounded-full bg-[#e8eef8] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#1b3687]">
                    For Doctors &amp; Hospital Staff
                  </span>
                </div>

                <h3 className="mt-4 text-xl font-extrabold text-[#1b3687]">
                  Hospital Management Portal
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  Dedicated clinical workspace for Doctors, Receptionists, and Hospital Admins to
                  coordinate OPD queues, arrival check-ins, and staffing schedules.
                </p>
              </div>

              <div className="mt-6 space-y-3 border-t border-slate-100 pt-5">
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <a
                    href={hospitalHomeUrl}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#1b3687] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#142a6b]"
                  >
                    Open Staff Portal
                    <ArrowRight className="h-4 w-4 text-[#77e58c]" />
                  </a>
                  <a
                    href={hospitalLoginUrl}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-full border-2 border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-[#1b3687] hover:border-[#1b3687]"
                  >
                    Staff Sign In
                  </a>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-600">Direct Sign In:</span>
                  <a
                    href={buildPortalUrl(hospitalBaseUrl, '/login?role=doctor')}
                    className="rounded-full bg-[#eaf8ee] px-3 py-1 font-bold text-[#1b3687] hover:bg-[#d5f3de]"
                  >
                    Doctor
                  </a>
                  <a
                    href={buildPortalUrl(hospitalBaseUrl, '/login?role=receptionist')}
                    className="rounded-full bg-[#eaf8ee] px-3 py-1 font-bold text-[#1b3687] hover:bg-[#d5f3de]"
                  >
                    Receptionist
                  </a>
                  <a
                    href={buildPortalUrl(hospitalBaseUrl, '/login?role=admin')}
                    className="rounded-full bg-[#e8eef8] px-3 py-1 font-bold text-[#1b3687] hover:bg-[#dce6f7]"
                  >
                    Admin
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Consumer Hospital Footer */}
      <footer className="border-t border-slate-800 bg-[#071a33] text-slate-300">
        <div className="mx-auto max-w-6xl px-4 py-9 sm:px-6">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3 sm:col-span-2 lg:col-span-1">
              <div className="flex items-center gap-2.5 text-sm font-bold text-white">
                <CityCareLogo className="h-8 w-8 shrink-0" />
                <span>City Care Hospital</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Outpatient care platform for transparent OPD appointment booking, queue tracking, and
                coordinated doctor scheduling.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white">
                Hospital Guide
              </p>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>
                  <a href="#services" className="hover:text-white">
                    Outpatient Services
                  </a>
                </li>
                <li>
                  <a href="#departments" className="hover:text-white">
                    Medical Departments
                  </a>
                </li>
                <li>
                  <a href="#doctors" className="hover:text-white">
                    Our Doctors
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white">
                Patient Access
              </p>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>
                  <a href={patientHomeUrl} className="hover:text-white">
                    Patient Care Portal
                  </a>
                </li>
                <li>
                  <a href={patientBookUrl} className="hover:text-white">
                    Book an Appointment
                  </a>
                </li>
                <li>
                  <a href={patientRegisterUrl} className="hover:text-white">
                    Create Patient Account
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white">
                Hospital Staff
              </p>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>
                  <a href={hospitalHomeUrl} className="hover:text-white">
                    Hospital Management Portal
                  </a>
                </li>
                <li>
                  <a href={hospitalLoginUrl} className="hover:text-white">
                    Doctor &amp; Staff Sign In
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-2 border-t border-slate-800 pt-5 text-[11px] text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <span>City Care Hospital — Outpatient Department Services</span>
            <span>Real-time clinic and specialist availability powered by Hospital OPD Intelligence.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
