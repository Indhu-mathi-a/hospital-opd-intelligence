import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Building2,
  CalendarClock,
  CalendarOff,
  ClipboardCheck,
  Clock,
  Home,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

function formatRoleLabel(role) {
  if (role === 'ADMIN') return 'Hospital Admin';
  if (role === 'RECEPTIONIST') return 'Receptionist';
  if (role === 'DOCTOR') return 'Doctor';
  return role || 'Staff';
}

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isAuthenticated, initializing, logout } = useAuth();

  let navItems = [
    { to: '/', label: 'Overview', icon: Home },
    { to: '/login', label: 'Staff Sign In', icon: LogIn },
  ];

  if (isAuthenticated && user?.role === 'ADMIN') {
    navItems = [
      { to: '/', label: 'Overview', icon: Home },
      { to: '/admin', label: 'Reports & Config', icon: LayoutDashboard },
      { to: '/reception/desk', label: 'Reception Desk', icon: ClipboardCheck },
      { to: '/doctor/queue', label: 'Doctor Queue', icon: Stethoscope },
      { to: '/admin/departments', label: 'Departments', icon: Building2 },
      { to: '/admin/doctors', label: 'Doctors', icon: Stethoscope },
      { to: '/admin/staff', label: 'Staff', icon: Users },
      { to: '/admin/shifts', label: 'Shifts', icon: CalendarClock },
      { to: '/admin/leaves', label: 'Leaves', icon: CalendarOff },
      { to: '/admin/delays', label: 'Delays', icon: Clock },
    ];
  } else if (isAuthenticated && user?.role === 'RECEPTIONIST') {
    navItems = [
      { to: '/', label: 'Overview', icon: Home },
      { to: '/reception/desk', label: 'Reception Desk', icon: ClipboardCheck },
      { to: '/admin/delays', label: 'Doctor Delays', icon: Clock },
      { to: '/workspace', label: 'Workspace', icon: LayoutDashboard },
    ];
  } else if (isAuthenticated && user?.role === 'DOCTOR') {
    navItems = [
      { to: '/', label: 'Overview', icon: Home },
      { to: '/doctor/queue', label: 'My Queue', icon: Stethoscope },
      { to: '/admin/delays', label: 'Doctor Delays', icon: Clock },
      { to: '/workspace', label: 'Workspace', icon: LayoutDashboard },
    ];
  } else if (isAuthenticated) {
    navItems = [
      { to: '/', label: 'Overview', icon: Home },
      { to: '/workspace', label: 'Workspace', icon: LayoutDashboard },
      { to: '/admin/delays', label: 'Doctor Delays', icon: Clock },
    ];
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
                Hospital OPD Intelligence
              </p>
              <p className="truncate text-xs font-medium text-indigo-700">
                Hospital Management Portal
              </p>
            </div>
          </Link>

          {!isAuthenticated && (
            <nav className="hidden items-center gap-1 lg:flex">
              {navItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </NavLink>
              ))}
            </nav>
          )}

          <div className="flex shrink-0 items-center gap-2.5">
            {initializing ? (
              <span className="hidden items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 sm:inline-flex">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Checking session...
              </span>
            ) : isAuthenticated && user ? (
              <div className="hidden items-center gap-2 sm:flex">
                <span className="inline-flex max-w-[280px] items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                  <span className="truncate">{user.full_name}</span>
                  <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                    {formatRoleLabel(user.role)}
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
              <div className="hidden items-center gap-2 sm:flex">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                  Guest
                </span>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign in
                </Link>
              </div>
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
                  end={to === '/' || to === '/admin'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                      isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'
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
                    <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                      {formatRoleLabel(user.role)}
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
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white"
                  >
                    <LogIn className="h-4 w-4" />
                    Staff Sign In
                  </Link>
                </div>
              )}
            </nav>
          </div>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 py-5 sm:px-6 sm:py-7">
        {isAuthenticated && user && (
          <aside className="hidden w-60 shrink-0 lg:block">
            <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Navigation
              </p>
              <nav className="flex flex-col gap-1">
                {navItems.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/' || to === '/admin'}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </NavLink>
                ))}
              </nav>
            </div>
          </aside>
        )}

        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Hospital OPD Intelligence — Hospital Management Portal</span>
          <span>Role-based workspaces for Admin, Receptionist &amp; Doctor teams.</span>
        </div>
      </footer>
    </div>
  );
}
