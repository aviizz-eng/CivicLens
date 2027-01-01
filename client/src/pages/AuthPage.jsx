import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, Lock, Mail, User } from 'lucide-react';
import { useAuth } from '../context/authContextObject';

export default function AuthPage({ initialMode = 'login' }) {
  const { user, isSupabaseConfigured, signIn, signUp } = useAuth();
  const [mode, setMode] = useState(initialMode); // 'login' | 'signup'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = location.state?.from || '/dashboard';

  if (user) {
    return <Navigate to={redirectTarget} replace />;
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setErrorMessage('');
    setSuccessMessage('');
  }

  function validateForm() {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      return 'Please enter a valid email address.';
    }
    if (password.length < 6) {
      return 'Password must be at least 6 characters long.';
    }
    if (mode === 'signup') {
      if (fullName.trim().length < 2) {
        return 'Please enter your full name (at least 2 characters).';
      }
      if (password !== confirmPassword) {
        return 'Passwords do not match.';
      }
    }
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const validationError = validateForm();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn({ email: email.trim(), password });
        navigate(redirectTarget, { replace: true });
      } else {
        const result = await signUp({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
        });
        if (result?.session) {
          navigate(redirectTarget, { replace: true });
        } else {
          setSuccessMessage(
            'Account created! Check your inbox for the confirmation email, then sign in.',
          );
          setMode('login');
          setPassword('');
          setConfirmPassword('');
        }
      }
    } catch (error) {
      setErrorMessage(error.code === 'invalid_credentials'
        ? 'Email or password did not match. Check your email address or reset your password.'
        : error.message || 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-6 shadow-2xl sm:p-8">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-teal-400 uppercase">
              Secure sign-in
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">
              {mode === 'login' ? 'Sign in to CivicLens' : 'Create your citizen account'}
            </h1>
          </div>
        </div>

        {!isSupabaseConfigured && (
          <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <div>
                <p className="font-semibold text-amber-200">
                  Supabase is not configured in client/.env.local yet
                </p>
                <p className="mt-1 text-amber-100/80">
                  To test real sign-up and login, create a free Supabase project, run{' '}
                  <code className="text-amber-200">supabase/schema.sql</code>, and copy{' '}
                  <code className="text-amber-200">client/.env.example</code> to{' '}
                  <code className="text-amber-200">client/.env.local</code> with your Project URL and
                  Anon Key.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Mode Switcher */}
        <div
          className="mt-6 grid grid-cols-2 rounded-xl border border-slate-800 bg-navy-950 p-1"
          role="tablist"
          aria-label="Authentication mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`rounded-lg py-2 text-sm font-medium transition-colors ${
              mode === 'login'
                ? 'bg-slate-800 text-teal-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => switchMode('signup')}
            className={`rounded-lg py-2 text-sm font-medium transition-colors ${
              mode === 'signup'
                ? 'bg-slate-800 text-teal-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Create Account
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300"
              aria-hidden="true"
            />
            <span>{successMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-full-name" className="block text-xs font-medium text-slate-300">
                Full Name
              </label>
              <div className="relative mt-1.5">
                <User
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="auth-full-name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Sharma"
                  disabled={!isSupabaseConfigured || submitting}
                  className="w-full rounded-xl border border-slate-700/80 bg-navy-950 py-2.5 pr-3 pl-9 text-sm text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none disabled:opacity-50"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300">
              Email Address
            </label>
            <div className="relative mt-1.5">
              <Mail
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={!isSupabaseConfigured || submitting}
                className="w-full rounded-xl border border-slate-700/80 bg-navy-950 py-2.5 pr-3 pl-9 text-sm text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none disabled:opacity-50"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
              Password
            </label>
            <div className="relative mt-1.5">
              <Lock
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                disabled={!isSupabaseConfigured || submitting}
                className="w-full rounded-xl border border-slate-700/80 bg-navy-950 py-2.5 pr-3 pl-9 text-sm text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none disabled:opacity-50"
              />
            </div>
          </div>

          {mode === 'signup' && (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="block text-xs font-medium text-slate-300"
              >
                Confirm Password
              </label>
              <div className="relative mt-1.5">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="auth-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  disabled={!isSupabaseConfigured || submitting}
                  className="w-full rounded-xl border border-slate-700/80 bg-navy-950 py-2.5 pr-3 pl-9 text-sm text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none disabled:opacity-50"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={!isSupabaseConfigured || submitting}
            className="w-full rounded-xl bg-teal-500 px-4 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Citizen Account'}
          </button>
          {mode === 'login' && <Link to="/forgot-password" className="block text-center text-sm text-teal-300">Forgot password?</Link>}
        </form>

        <div className="mt-6 border-t border-slate-800 pt-4 text-center text-xs text-slate-400">
          Want to preview the UI first?{' '}
          <Link to="/dashboard" className="font-semibold text-teal-300 hover:text-teal-200">
            Open Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
