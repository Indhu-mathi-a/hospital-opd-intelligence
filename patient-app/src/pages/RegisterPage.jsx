import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  CalendarPlus,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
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

export function RegisterPage() {
  const { isAuthenticated, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromLoc = location.state?.from;
  const redirectTarget = fromLoc?.pathname
    ? `${fromLoc.pathname}${fromLoc.search || ''}${fromLoc.hash || ''}`
    : '/';

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    date_of_birth: '',
    gender: 'Female',
    address: '',
    password: '',
    confirm_password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const landingUrl = getLandingPortalUrl();

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  const updateField = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.full_name.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!form.email.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    if (form.phone.trim().length < 7 || form.phone.trim().length > 20) {
      setError('Phone number must be between 7 and 20 characters.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date_of_birth)) {
      setError('Please select a valid date of birth.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirm_password) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        date_of_birth: form.date_of_birth,
        gender: form.gender,
        address: form.address.trim(),
        password: form.password,
      });
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Registration failed. Please check your details.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg py-2 sm:py-6">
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

        {/* Overlapping White Registration Card */}
        <div className="relative z-10 -mt-7 rounded-t-[28px] bg-white px-5 pb-7 pt-6 shadow-[0_-6px_24px_-8px_rgba(15,35,95,0.08)] sm:px-8">
          <CityCareBrandMark
            compact
            subtitle="We care. Smarter OPD. Better experience."
          />

          <div className="mt-5">
            <h1 className="text-2xl font-bold tracking-tight text-[#1b3687]">
              Create Patient Account
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Fill in your details once so you can easily book City Care doctor visits.
            </p>
          </div>

          {error && (
            <div className="mt-4">
              <ErrorBanner message={error} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="reg-full-name"
                  className="block text-sm font-semibold text-slate-800"
                >
                  Full Name *
                </label>
                <input
                  id="reg-full-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={form.full_name}
                  onChange={updateField('full_name')}
                  placeholder="Enter full name"
                  className="mt-1.5 w-full rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b3687] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-sm font-semibold text-slate-800">
                  Email Address *
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={form.email}
                  onChange={updateField('email')}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b3687] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reg-phone" className="block text-sm font-semibold text-slate-800">
                  Mobile Number *
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  required
                  minLength={7}
                  maxLength={20}
                  value={form.phone}
                  onChange={updateField('phone')}
                  placeholder="e.g. 9876543210"
                  className="mt-1.5 w-full rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b3687] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reg-dob" className="block text-sm font-semibold text-slate-800">
                  Date of Birth *
                </label>
                <input
                  id="reg-dob"
                  type="date"
                  required
                  value={form.date_of_birth}
                  onChange={updateField('date_of_birth')}
                  className="mt-1.5 w-full rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b3687] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reg-gender" className="block text-sm font-semibold text-slate-800">
                  Gender *
                </label>
                <select
                  id="reg-gender"
                  value={form.gender}
                  onChange={updateField('gender')}
                  className="mt-1.5 w-full rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b3687] focus:outline-none"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="reg-address" className="block text-sm font-semibold text-slate-800">
                  Address (Optional)
                </label>
                <input
                  id="reg-address"
                  type="text"
                  maxLength={300}
                  value={form.address}
                  onChange={updateField('address')}
                  placeholder="Street, city"
                  className="mt-1.5 w-full rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b3687] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-sm font-semibold text-slate-800"
                >
                  Password *
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    maxLength={128}
                    value={form.password}
                    onChange={updateField('password')}
                    placeholder="Min 6 characters"
                    className="w-full rounded-2xl border-2 border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 focus:border-[#1b3687] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#1b3687]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-confirm-password"
                  className="block text-sm font-semibold text-slate-800"
                >
                  Confirm Password *
                </label>
                <input
                  id="reg-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={form.confirm_password}
                  onChange={updateField('confirm_password')}
                  placeholder="Re-enter password"
                  className="mt-1.5 w-full rounded-2xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b3687] focus:outline-none"
                />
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
                  Creating account...
                </>
              ) : (
                'Create Patient Account'
              )}
            </button>
          </form>

          {/* Bottom 3-Icon Clinical Utility Bar */}
          <div className="mt-7 grid grid-cols-3 gap-2 border-t border-slate-100 pt-5 text-center">
            <Link to="/login" className="group flex flex-col items-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#1b3687] transition-colors group-hover:bg-[#d5f3de]">
                <LogIn className="h-4 w-4" />
              </span>
              <span className="mt-1.5 text-[11px] font-semibold text-slate-800">Sign In</span>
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
