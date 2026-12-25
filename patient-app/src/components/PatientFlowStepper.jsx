import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  LogIn,
  Stethoscope,
  Ticket,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export function PatientFlowStepper({ currentStep }) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  const detectedStep = (() => {
    if (currentStep) return currentStep;
    const p = location.pathname;
    if (p === '/login' || p === '/register') return 1;
    if (p.startsWith('/discover') || p.startsWith('/doctors')) return 2;
    if (p.startsWith('/book')) return 3;
    if (p.startsWith('/dashboard')) return 4;
    return isAuthenticated ? 2 : 1;
  })();

  const steps = [
    {
      num: 1,
      title: isAuthenticated ? 'Signed In' : 'Sign In / Register',
      subtitle: isAuthenticated
        ? `Account: ${user?.full_name || 'Patient'}`
        : 'Start here with email & password',
      to: isAuthenticated ? '/dashboard' : '/login',
      state: undefined,
      icon: LogIn,
      done: isAuthenticated && detectedStep > 1,
    },
    {
      num: 2,
      title: 'Choose Doctor',
      subtitle: 'Pick your clinic & doctor',
      to: isAuthenticated ? '/discover' : '/login',
      state: isAuthenticated ? undefined : { from: { pathname: '/discover' } },
      icon: Stethoscope,
      done: isAuthenticated && detectedStep > 2,
    },
    {
      num: 3,
      title: 'Pick Date & Time',
      subtitle: 'Tap an open appointment slot',
      to: isAuthenticated ? '/book' : '/login',
      state: isAuthenticated ? undefined : { from: { pathname: '/book' } },
      icon: CalendarPlus,
      done: isAuthenticated && detectedStep > 3,
    },
    {
      num: 4,
      title: 'My Token & Visits',
      subtitle: 'View OPD token & waiting time',
      to: isAuthenticated ? '/dashboard' : '/login',
      state: isAuthenticated ? undefined : { from: { pathname: '/dashboard' } },
      icon: Ticket,
      done: false,
    },
  ];

  return (
    <section
      id="guided-flow"
      aria-label="Appointment navigation flow"
      className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#1b3687]">
            Need Help Booking?
          </p>
          <h2 className="text-lg font-extrabold tracking-tight text-[#1b3687] sm:text-xl">
            How It Works — 4 Simple Steps
          </h2>
        </div>
        <p className="text-sm text-slate-600">
          First time visiting? Tap any step below if you need guidance.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => {
          const Icon = step.icon;
          const isCurrent = detectedStep === step.num;
          return (
            <Link
              key={step.num}
              to={step.to}
              state={step.state}
              aria-current={isCurrent ? 'step' : undefined}
              className={`group flex min-h-[96px] min-w-0 flex-col justify-between rounded-2xl border-2 p-4 transition-colors ${
                isCurrent
                  ? 'border-[#1b3687] bg-[#eff4fb] shadow-2xs'
                  : step.done
                  ? 'border-[#86df9b] bg-[#eaf8ee]/70 hover:border-[#1b3687]'
                  : 'border-slate-200 bg-[#f8fafc] hover:border-[#1b3687]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${
                    isCurrent
                      ? 'bg-[#1b3687] text-white'
                      : step.done
                      ? 'bg-[#77e58c] text-[#0b2347]'
                      : 'bg-white text-[#1b3687] ring-1 ring-slate-300'
                  }`}
                >
                  {step.done ? <CheckCircle2 className="h-5 w-5" /> : step.num}
                </span>

                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                    isCurrent
                      ? 'bg-[#1b3687] text-white'
                      : step.done
                      ? 'bg-[#eaf8ee] text-[#14532d]'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200'
                  }`}
                >
                  {isCurrent ? 'Current Step' : step.done ? 'Completed' : `Step ${step.num}`}
                </span>
              </div>

              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-[#1b3687]">{step.title}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-700">{step.subtitle}</p>
                </div>
                <Icon className="h-4 w-4 shrink-0 text-[#1b3687] transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function SeniorFlowFooter({ backTo, backLabel, nextTo, nextLabel, nextState }) {
  return (
    <div className="flex flex-col gap-3 rounded-3xl border-2 border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-5">
      {backTo ? (
        <Link
          to={backTo}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border-2 border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-[#1b3687] transition-colors hover:border-[#1b3687]"
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel}
        </Link>
      ) : (
        <div />
      )}

      {nextTo && (
        <Link
          to={nextTo}
          state={nextState}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#77e58c] px-6 py-2.5 text-sm font-bold text-[#0b2347] shadow-2xs transition-colors hover:bg-[#5fd877]"
        >
          {nextLabel}
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}
