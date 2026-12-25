import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Stethoscope,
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

export function LoginPage() {
  const { isAuthenticated, user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const landingUrl = getLandingPortalUrl();

  if (isAuthenticated && user) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Please enter your staff email address.');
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
              <Stethoscope className="h-3.5 w-3.5" />
              Staff Desk
            </Link>
          </div>
          <HospitalSketchIllustration className="mx-auto w-full max-w-md" />
        </div>

        {/* Overlapping White Sign-In Card */}
        <div className="relative z-10 -mt-7 rounded-t-[28px] bg-white px-6 pb-7 pt-6 shadow-[0_-6px_24px_-8px_rgba(15,35,95,0.08)] sm:px-8">
          <CityCareBrandMark subtitle="Staff & Doctor Clinical Operations Portal" />

          <div className="mt-6">
            <h1 className="text-xl font-bold tracking-tight text-[#1b3687]">Staff Sign in</h1>
            <p className="mt-1 text-xs text-slate-500">
              Sign in with your City Care Hospital Admin, Receptionist, or Doctor account.
            </p>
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
                Staff Email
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
                  placeholder="staff@citycarehospital.org"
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
                'Sign In'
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
