import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  CalendarPlus,
  Home,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

function getLandingPortalUrl() {
  const configured = import.meta.env.VITE_LANDING_URL;
  if (configured && configured.trim()) return configured.trim();
  if (typeof window !== 'undefined' && import.meta.env.DEV && window.location.port === '5173') {
    return `${window.location.protocol}//${window.location.hostname}:5175/`;
  }
  return '/';
}

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isAuthenticated, initializing, logout } = useAuth();
  const landingUrl = getLandingPortalUrl();

  const navItems = isAuthenticated
    ? [
      { to: '/', label: 'Overview', icon: Home },
      { to: '/discover', label: 'Departments & Doctors', icon: Stethoscope },
      { to: '/book', label: 'Book Appointment', icon: CalendarPlus },
      { to: '/dashboard', label: 'My Dashboard', icon: LayoutDashboard },
    ]
    : [
      { to: '/', label: 'Overview', icon: Home },
      { to: '/login', label: 'Sign In', icon: LogIn },
      { to: '/register', label: 'Register', icon: UserPlus },
    ];

  return (
    <div className="relative min-h-screen w-full overflow-x-clip flex flex-col bg-[#f5f8fc] text-slate-900">
      <div className="hidden border-b border-white/10 bg-[#09254a] text-slate-200 sm:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-1.5 text-[11px] font-medium sm:px-6">
          <div className="flex items-center gap-2 text-cyan-100/90">
            <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
            <span>Outpatient Department Portal • Online Booking, OPD Tokens &amp; Wait Estimates</span>
          </div>
          <a
            href={landingUrl}
            className="inline-flex items-center gap-1 font-semibold text-cyan-200 transition-colors hover:text-white"
          >
            <ArrowLeftRight className="h-3 w-3" />
            Portal Gateway
          </a>
        </div>
      </div>

      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 shadow-2xs backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0a2a54] via-[#0f3f7a] to-[#1a5aa3] text-white shadow-md shadow-[#0a2a54]/20 ring-1 ring-white/20">
              <Activity className="h-5 w-5 text-cyan-200" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-[#0a2a54]">
                Hospital OPD Intelligence
              </p>
              <p className="truncate text-[11px] font-semibold tracking-wide text-teal-700">
                Patient Care Portal
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <a
              href={landingUrl}
              title="Back to Portal Selector"
              className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 md:inline-flex"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-blue-600" />
              Portals
            </a>
            {initializing ? (
              <span className="hidden items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 sm:inline-flex">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Checking session...
              </span>
            ) : isAuthenticated && user ? (
              <div className="hidden items-center gap-2 sm:flex">
                <span className="inline-flex max-w-[240px] items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                  <span className="truncate">{user.full_name}</span>
                  <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                    Patient
                  </span>
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            ) : (
              <>
                <div className="hidden items-center gap-2 sm:flex">
                  <Link
                    to="/register"
                    className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Register
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-blue-600 to-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 hover:from-blue-500 hover:to-blue-700"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Sign in
                  </Link>
                </div>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-b from-blue-600 to-blue-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 sm:hidden"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign in
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
            <nav className="flex flex-col gap-1">
              {navItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {label}
                </NavLink>
              ))}
              {isAuthenticated && user ? (
                <div className="mt-2 border-t border-slate-100 pt-2">
                  <div className="flex items-center justify-between px-3 py-1.5 text-xs text-slate-700">
                    <span className="truncate font-semibold">{user.full_name}</span>
                    <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
                      Patient
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      logout();
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-700 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              ) : (
                <div className="mt-2 border-t border-slate-100 pt-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
                  >
                    <LogIn className="h-4 w-4" />
                    Patient Sign In
                  </Link>
                </div>
              )}
              <a
                href={landingUrl}
                className="mt-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 text-blue-600" />
                Switch Portal (Landing)
              </a>
            </nav>
          </div>
        )}
      </header>

      <main className="relative mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>

      <footer className={`mt-10 border-t border-slate-800/80 bg-[#0a1628] text-slate-300 ${isAuthenticated ? 'pb-20 lg:pb-0' : ''}`}>
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3 sm:col-span-2 lg:col-span-1">
              <div className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-slate-900 shadow-xs">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white">
                  <Activity className="h-3.5 w-3.5" />
                </span>
                <span className="text-xs font-bold tracking-tight">Hospital OPD Intelligence</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Patient outpatient portal for real-time slot discovery, OPD appointment booking, and
                estimated waiting-time visibility.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white">
                Patient Services
              </p>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>
                  <Link to="/book" className="hover:text-white">
                    Book Appointment
                  </Link>
                </li>
                <li>
                  <Link to="/discover" className="hover:text-white">
                    Departments &amp; Doctors
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard" className="hover:text-white">
                    Live Token &amp; Wait Time
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white">Account</p>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>
                  <Link to="/dashboard#history" className="hover:text-white">
                    Appointment History
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard#profile" className="hover:text-white">
                    My Profile
                  </Link>
                </li>
                {!isAuthenticated && (
                  <>
                    <li>
                      <Link to="/login" className="hover:text-white">
                        Sign In
                      </Link>
                    </li>
                    <li>
                      <Link to="/register" className="hover:text-white">
                        Create Patient Account
                      </Link>
                    </li>
                  </>
                )}
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white">Platform</p>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>Google Sheets Live Storage</li>
                <li>Gmail SMTP Notifications</li>
                <li>Role-Protected Access</li>
                <li>
                  <a href={landingUrl} className="text-blue-300 hover:text-white">
                    Back to Portal Gateway →
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-2 border-t border-slate-800 pt-5 text-[11px] text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <span>Hospital OPD Intelligence — Patient Portal</span>
            <span>Waiting times shown are estimates derived from live queue status.</span>
          </div>
        </div>
      </footer>

      {isAuthenticated && user && (
        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 px-2 py-1.5 backdrop-blur-md lg:hidden"
        >
          <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={`mobile-bar-${to}`}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[10px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="max-w-full truncate">
                  {label === 'Departments & Doctors'
                    ? 'Doctors'
                    : label === 'Book Appointment'
                      ? 'Book'
                      : label === 'My Dashboard'
                        ? 'Dashboard'
                        : label}
                </span>
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
