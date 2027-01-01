import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../services/supabaseClient';
import { useAuth } from '../context/authContextObject';

const field = 'mt-2 w-full rounded-xl border border-slate-700 bg-navy-950 p-3 text-white';

export default function RecoveryPage({ reset = false }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      if (reset) {
        const password = form.get('password');
        if (password !== form.get('confirm')) throw new Error('Passwords must match.');
        const result = await supabase.auth.updateUser({ password });
        if (result.error) throw result.error;
        navigate('/dashboard', { replace: true });
      } else {
        const result = await supabase.auth.resetPasswordForEmail(form.get('email').trim(), {
          redirectTo: window.location.origin + '/reset-password',
        });
        if (result.error) throw result.error;
        setSent(true);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="mx-auto my-12 max-w-md space-y-5 rounded-2xl border border-slate-800 bg-navy-900 p-6 text-sm">
    <h1 className="text-2xl font-bold">{reset ? 'Choose a new password' : 'Reset your password'}</h1>
    {error && <p role="alert" className="text-rose-300">{error}</p>}
    {loading ? <p>Checking session…</p> : reset && !user ?
      <p>This link is invalid or expired. <Link className="text-teal-300" to="/forgot-password">Request another link</Link></p> :
      sent ? <p role="status">If your email is registered, check your inbox and spam folder for the reset link.</p> :
      <form onSubmit={submit} className="space-y-4">
        {reset ? <>
          <p>Updating the password for {user.email}</p>
          <label className="block">New password<input name="password" type="password" autoComplete="new-password" minLength={8} required className={field} /></label>
          <label className="block">Confirm new password<input name="confirm" type="password" autoComplete="new-password" minLength={8} required className={field} /></label>
        </> : <label className="block">Account email<input name="email" type="email" autoComplete="email" required className={field} /></label>}
        <button disabled={!supabase || busy} className="w-full rounded-xl bg-teal-400 p-3 font-semibold text-navy-950">{busy ? 'Please wait…' : reset ? 'Save new password' : 'Send reset link'}</button>
      </form>}
    <Link className="block text-teal-300" to="/login">Back to sign in</Link>
  </section>;
}
