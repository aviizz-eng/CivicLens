import NeighborhoodAlerts from '../components/community/NeighborhoodAlerts';
import CitizenImpact from '../components/CitizenImpact';
import { useState } from 'react';
import { AlertCircle, CheckCircle2, UserCheck } from 'lucide-react';
import { useAuth } from '../context/authContextObject';
import { apiRequest } from '../services/apiClient';

export default function ProfilePage() {
  const { user, profile, accessToken, profileError, refreshProfile, setProfile } = useAuth();
  const [editedName, setEditedName] = useState(null);
  const [editedNeighborhood, setEditedNeighborhood] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState('');
  const fullName = editedName ?? profile?.full_name ?? '';
  const neighborhood = editedNeighborhood ?? profile?.neighborhood ?? '';

  async function handleSave(event) {
    event.preventDefault();
    setSaveMessage('');
    setSaveError('');

    if (fullName.trim().length < 2) {
      setSaveError('Full name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const data = await apiRequest('/auth/profile', {
        method: 'PATCH',
        token: accessToken,
        body: {
          full_name: fullName.trim(),
          neighborhood: neighborhood.trim(),
        },
      });
      setProfile(data.profile);
      setEditedName(null);
      setEditedNeighborhood(null);
      setSaveMessage('Profile saved.');
    } catch (error) {
      setSaveError(error.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <p className="text-xs font-semibold tracking-wider text-teal-400 uppercase">
          Protected Account
        </p>
        <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">Your Citizen Profile</h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage your contact details and neighborhood alerts.
        </p>
      </div>

      {profileError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{profileError}</span>
          </div>
          <button
            type="button"
            onClick={refreshProfile}
            className="shrink-0 rounded-lg border border-rose-400/30 px-2.5 py-1 font-semibold hover:bg-rose-500/20"
          >
            Retry
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-800 bg-navy-900/80 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-teal-500/30 bg-teal-500/10 text-teal-300">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">{user?.email}</p>
              <p className="font-mono text-xs text-slate-400">ID: {user?.id}</p>
            </div>
          </div>

          <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 font-mono text-xs font-semibold text-sky-300 uppercase">
            role: {profile?.role || 'unknown'}
          </span>
        </div>

        <form onSubmit={handleSave} className="mt-6 space-y-4">
          {saveError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
              <span>{saveError}</span>
            </div>
          )}

          {saveMessage && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
              <span>{saveMessage}</span>
            </div>
          )}

          <div>
            <label htmlFor="profile-name" className="block text-xs font-medium text-slate-300">
              Full Name
            </label>
            <input
              id="profile-name"
              type="text"
              value={fullName}
              onChange={(e) => setEditedName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="profile-neighborhood"
              className="block text-xs font-medium text-slate-300"
            >
              Neighborhood / Ward (optional)
            </label>
            <input
              id="profile-neighborhood"
              type="text"
              value={neighborhood}
              onChange={(e) => setEditedNeighborhood(e.target.value)}
              placeholder="e.g., Ward 4 — Oakwood"
              className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-teal-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      </div>

      {user && accessToken && <NeighborhoodAlerts key={'alerts-' + user.id} token={accessToken} />}
      {user && accessToken && <CitizenImpact key={user.id} token={accessToken} />}
    </div>
  );
}
