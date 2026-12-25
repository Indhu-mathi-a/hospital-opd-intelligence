import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  Building2,
  ClipboardCheck,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Stethoscope,
  Users,
} from 'lucide-react';
import { CityCareBrandMark } from '../components/CityCareBrandMark';
import { ErrorBanner } from '../components/ErrorBanner';
import { HospitalSketchIllustration } from '../components/HospitalSketchIllustration';
import { useAuth } from '../hooks/useAuth';
import { extractApiError } from '../utils/errorParser';

function getLandingPortalUrl() {
  const configured = import.meta.env.VITE_LANDING_URL;
  if (configured && configured.trim()) return configured.trim();
  if (typeof window !== 'undefined' && import.meta.env.DEV && window.location.port === '5174') {
    return `${window.location.protocol}//${window.location.hostname}:5175/`;
  }
  return '/';
}

function getDefaultRouteForRole(role) {
  if (role === 'ADMIN') return '/';
  if (role === 'RECEPTIONIST') return '/reception/desk';
  if (role === 'DOCTOR') return '/doctor/queue';
  return '/workspace';
}

function isRouteAllowedForRole(path, role) {
  if (!path || path === '/login' || path === '/unauthorized') return false;
  if (path === '/admin/delays') return ['ADMIN', 'RECEPTIONIST', 'DOCTOR'].includes(role);
  if (path.startsWith('/admin')) return role === 'ADMIN';
  if (path.startsWith('/reception')) return ['ADMIN', 'RECEPTIONIST'].includes(role);
  if (path.startsWith('/doctor')) return ['ADMIN', 'DOCTOR'].includes(role);
  return true;
}

const ROLE_LOGIN_CONFIG = {
  staff: {
    key: 'staff',
    tabLabel: 'All Staff',
    deskBadge: 'Staff Desk',
    brandSubtitle: 'Staff & Doctor Clinical Operations Portal',
    heading: 'Staff Sign In',
    description: 'Sign in with your City Care Hospital Admin, Receptionist, or Doctor account.',
    emailLabel: 'Staff Email',
    emailPlaceholder: 'staff@citycarehospital.org',
    submitLabel: 'Sign In',
    icon: Users,
  },
  admin: {
    key: 'admin',
    tabLabel: 'Admin',
    deskBadge: 'Admin Desk',
    brandSubtitle: 'Hospital Admin Operations Portal',
    heading: 'Admin Sign In',
    description:
      'Sign in with your City Care Hospital Administrator account to manage departments, doctors, staff, and schedules.',
    emailLabel: 'Admin Email',
    emailPlaceholder: 'admin@citycarehospital.org',
    submitLabel: 'Sign In as Admin',
    icon: Building2,
  },
  doctor: {
    key: 'doctor',
    tabLabel: 'Doctor',
    deskBadge: 'Doctor Desk',
    brandSubtitle: 'Doctor Consultation Portal',
    heading: 'Doctor Sign In',
    description:
      'Sign in with your Doctor account to manage your OPD consultation queue and patient visits.',
    emailLabel: 'Doctor Email',
    emailPlaceholder: 'doctor@citycarehospital.org',
    submitLabel: 'Sign In as Doctor',
    icon: Stethoscope,
  },
  receptionist: {
    key: 'receptionist',
    tabLabel: 'Receptionist',
    deskBadge: 'Reception Desk',
    brandSubtitle: 'Front Desk & Reception Portal',
    heading: 'Receptionist Sign In',
    description:
      'Sign in with your Receptionist account to check in arriving patients, book walk-ins, and manage OPD queues.',
    emailLabel: 'Receptionist Email',
    emailPlaceholder: 'reception@citycarehospital.org',
    submitLabel: 'Sign In as Receptionist',
    icon: ClipboardCheck,
  },
};

function inferRoleFromRoute(pathname) {
  if (!pathname) return 'staff';
  if (pathname.startsWith('/doctor')) return 'doctor';
  if (pathname.startsWith('/reception')) return 'receptionist';
  if (pathname.startsWith('/admin')) return 'admin';
  return 'staff';
}

export function LoginPage() {
  const { isAuthenticated, user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawRoleParam = (searchParams.get('role') || '').toLowerCase().trim();
  const activeRoleKey = ROLE_LOGIN_CONFIG[rawRoleParam]
    ? rawRoleParam
    : inferRoleFromRoute(location.state?.from?.pathname);
  const roleMeta = ROLE_LOGIN_CONFIG[activeRoleKey] || ROLE_LOGIN_CONFIG.staff;
  const DeskIcon = roleMeta.icon;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const landingUrl = getLandingPortalUrl();

  if (isAuthenticated && user) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  const handleSelectRoleTab = (key) => {
    setError('');
    if (key === 'staff') {
      setSearchParams({}, { replace: true, state: location.state });
    } else {
      setSearchParams({ role: key }, { replace: true, state: location.state });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError(`Please enter your ${roleMeta.emailLabel.toLowerCase()}.`);
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const authData = await login({ email: email.trim(), password });
      const fromPath = location.state?.from?.pathname;
      const target = isRouteAllowedForRole(fromPath, authData.role)
        ? fromPath
        : getDefaultRouteForRole(authData.role);
      navigate(target, { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Unable to sign in. Please verify your staff credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-2 sm:py-6">
      <div className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-[#f7fafe] shadow-[0_14px_44px_-12px_rgba(27,54,135,0.18)]">
        {/* Architectural Hospital Header */}
        <div className="relative bg-gradient-to-b from-white via-[#f9fbff] to-[#eef4fc] px-2 pt-3 pb-7">
          <div className="flex justify-end px-2 pb-1">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#1b3687]/20 bg-[#e8eef8] px-3.5 py-1.5 text-xs font-bold text-[#1b3687] transition-colors hover:bg-[#dce6f7]"
            >
              <DeskIcon className="h-3.5 w-3.5" />
              {roleMeta.deskBadge}
            </Link>
          </div>
          <HospitalSketchIllustration className="mx-auto w-full max-w-md" />
        </div>

        {/* Overlapping White Sign-In Card */}
        <div className="relative z-10 -mt-7 rounded-t-[28px] bg-white px-6 pb-7 pt-6 shadow-[0_-6px_24px_-8px_rgba(15,35,95,0.08)] sm:px-8">
          <CityCareBrandMark subtitle={roleMeta.brandSubtitle} />

          {/* Role Sign-In Switcher */}
          <div
            role="tablist"
            aria-label="Choose staff sign-in portal"
            className="mt-5 grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-100 p-1"
          >
            {['staff', 'doctor', 'receptionist', 'admin'].map((key) => {
              const cfg = ROLE_LOGIN_CONFIG[key];
              const isSelected = activeRoleKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectRoleTab(key)}
                  className={`rounded-xl px-2 py-2 text-xs font-bold transition-colors ${
                    isSelected
                      ? 'bg-[#1b3687] text-white shadow-2xs'
                      : 'text-slate-700 hover:bg-white hover:text-[#1b3687]'
                  }`}
                >
                  {cfg.tabLabel}
                </button>
              );
            })}
          </div>

          <div className="mt-5">
            <h1 className="text-xl font-bold tracking-tight text-[#1b3687]">{roleMeta.heading}</h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{roleMeta.description}</p>
          </div>

          {error && (
            <div className="mt-4">
              <ErrorBanner message={error} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
            <div>
              <label
                htmlFor="staff-login-email"
                className="block text-sm font-semibold text-slate-800"
              >
                {roleMeta.emailLabel}
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="staff-login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={roleMeta.emailPlaceholder}
                  className="w-full rounded-2xl border-2 border-slate-300 bg-white py-3 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1b3687] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="staff-login-password"
                className="block text-sm font-semibold text-slate-800"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="staff-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-2xl border-2 border-slate-300 bg-white py-3 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1b3687] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#1b3687]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#77e58c] px-5 py-3.5 text-sm font-bold text-[#0b2347] shadow-sm transition-colors hover:bg-[#5fd877] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                roleMeta.submitLabel
              )}
            </button>
          </form>

          {/* Bottom 3-Icon Clinical Utility Bar */}
          <div className="mt-7 grid grid-cols-3 gap-2 border-t border-slate-100 pt-5 text-center">
            <Link to="/" className="group flex flex-col items-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687] transition-colors group-hover:bg-[#d5f3de]">
                <Activity className="h-4 w-4" />
              </span>
              <span className="mt-1.5 text-[11px] font-semibold text-slate-800">
                Staff Overview
              </span>
            </Link>

            <Link to="/" className="group flex flex-col items-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687] transition-colors group-hover:bg-[#d5f3de]">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <span className="mt-1.5 text-[11px] font-semibold text-slate-800">
                RBAC Protected
              </span>
            </Link>

            <a href={landingUrl} className="group flex flex-col items-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687] transition-colors group-hover:bg-[#d5f3de]">
                <ArrowLeftRight className="h-4 w-4" />
              </span>
              <span className="mt-1.5 text-[11px] font-semibold text-slate-800">
                Portal Gateway
              </span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
