import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export function UnauthorizedPage() {
  const { user, logout } = useAuth();
  const homePath = user?.role === 'ADMIN' ? '/admin' : '/workspace';

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-rose-700">403 Forbidden</p>
      <h1 className="mt-1 text-xl font-bold text-slate-900">Access Restricted</h1>
      <p className="mt-2 text-sm text-slate-600">
        Your current role ({user?.role || 'Unknown'}) does not have permission to access this
        Hospital Admin section.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          to={homePath}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Go to My Workspace
        </Link>
        <button
          type="button"
          onClick={logout}
          className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Sign Out
        </button>
      </div>
    </div>
  );
}
