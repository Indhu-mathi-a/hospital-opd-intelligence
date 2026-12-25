import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  CalendarPlus,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  UserPlus,
} from 'lucide-react';
import { CityCareBrandMark } from '../components/CityCareBrandMark';
import { ErrorBanner } from '../components/ErrorBanner';
import { HospitalSketchIllustration } from '../components/HospitalSketchIllustration';
import { useAuth } from '../hooks/useAuth';
import { extractApiError } from '../utils/errorParser';

function getLandingPortalUrl() {
  const configured = import.meta.env.VITE_LANDING_URL;
  if (configured && configured.trim()) return configured.trim();
  if (typeof window !== 'undefined' && import.meta.env.DEV && window.location.port === '5173') {
    return `${window.location.protocol}//${window.location.hostname}:5175/`;
  }
  return '/';
}

export function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromLoc = location.state?.from;
  const redirectTarget = fromLoc?.pathname
    ? `${fromLoc.pathname}${fromLoc.search || ''}${fromLoc.hash || ''}`
    : '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const landingUrl = getLandingPortalUrl();

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Please enter your registered email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Unable to sign in. Please verify your credentials.'));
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
              <CalendarPlus className="h-3.5 w-3.5" />
              OPD Overview
            </Link>
          </div>
          <HospitalSketchIllustration className="mx-auto w-full max-w-md" />
        </div>

        {/* Overlapping White Sign-In Card */}
        <div className="relative z-10 -mt-7 rounded-t-[28px] bg-white px-6 pb-7 pt-6 shadow-[0_-6px_24px_-8px_rgba(15,35,95,0.08)] sm:px-8">
          <CityCareBrandMark subtitle="We care. Smarter OPD. Better experience." />

          <div className="mt-6">
            <h1 className="text-2xl font-bold tracking-tight text-[#1b3687]">Patient Sign In</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Enter your email and password to book visits or check your token number.
            </p>
          </div>

          {error && (
            <div className="mt-4">
              <ErrorBanner message={error} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label
                htmlFor="patient-login-email"
                className="block text-base font-bold text-slate-900"
              >
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                <input
                  id="patient-login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-2xl border-2 border-slate-300 bg-white py-3.5 pl-11 pr-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#1b3687] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="patient-login-password"
                className="block text-base font-bold text-slate-900"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
                <input
                  id="patient-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-2xl border-2 border-slate-300 bg-white py-3.5 pl-11 pr-11 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#1b3687] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#1b3687]"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#77e58c] px-5 py-3.5 text-base font-bold text-[#0b2347] shadow-sm transition-colors hover:bg-[#5fd877] disabled:cursor-not-allowed disabled:opacity-60"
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
            <Link to="/register" className="group flex flex-col items-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687] transition-colors group-hover:bg-[#d5f3de]">
                <UserPlus className="h-4 w-4" />
              </span>
              <span className="mt-1.5 text-[11px] font-semibold text-slate-800">
                New Patient
              </span>
            </Link>

            <Link to="/" className="group flex flex-col items-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687] transition-colors group-hover:bg-[#d5f3de]">
                <Activity className="h-4 w-4" />
              </span>
              <span className="mt-1.5 text-[11px] font-semibold text-slate-800">
                OPD Overview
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
