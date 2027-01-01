import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/authContextObject';

export default function ProtectedRoute({ children, requireAdmin = false }) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <div className="animate-pulse space-y-4 rounded-2xl border border-slate-800 bg-navy-900/80 p-8">
          <div className="h-5 w-40 rounded bg-slate-800" />
          <div className="h-4 w-72 rounded bg-slate-800" />
          <div className="h-24 rounded-xl bg-slate-800/70" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (requireAdmin && profile?.role !== 'admin') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-white">Administrator Access Required</h1>
          <p className="mt-2 text-sm text-slate-300">
            Your account is signed in with the <code className="text-teal-300">{profile?.role || 'citizen'}</code> role.
            Admin pages are enforced both in the backend API and PostgreSQL RLS.
          </p>
          <Link
            to="/dashboard"
            className="mt-6 inline-flex items-center rounded-xl border border-slate-700 bg-navy-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
