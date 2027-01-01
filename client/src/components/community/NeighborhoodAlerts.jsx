import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { ISSUE_CATEGORIES } from '../../data/demoReports';
import { apiRequest } from '../../services/apiClient';

const field = 'mt-1 block w-full min-w-0 rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-white';
const empty = { latitude: '', longitude: '', radius_m: 1000, category: '' };

export default function NeighborhoodAlerts({ token }) {
  const [saved, setSaved] = useState(undefined);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    apiRequest('/community/alerts', { token }).then(({ alert }) => {
      if (active) {
        setSaved(alert);
        setForm(alert ?? empty);
      }
    }).catch(() => { if (active) setError('Could not load neighborhood alerts.'); });
    return () => { active = false; };
  }, [token, retry]);

  function locate() {
    setError('');
    setNotice('');
    if (!navigator.geolocation) return setError('Enter coordinates manually on this browser.');
    setBusy(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setForm(old => ({ ...old, latitude: coords.latitude.toFixed(4), longitude: coords.longitude.toFixed(4) }));
      setBusy(false);
    }, () => {
      setError('Location unavailable. Enter coordinates manually or allow location access.');
      setBusy(false);
    }, { timeout: 10000 });
  }

  async function update(remove) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { alert } = await apiRequest('/community/alerts', {
        token, method: remove ? 'DELETE' : 'PUT',
        body: remove ? undefined : {
          latitude: Number(form.latitude), longitude: Number(form.longitude),
          radius_m: Number(form.radius_m), category: form.category || null,
        },
      });
      setSaved(alert);
      setForm(alert ?? empty);
      setNotice(remove ? 'Alerts disabled and location deleted.' : 'Neighborhood alerts saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function edit(key) {
    return event => {
      setNotice('');
      setForm({ ...form, [key]: event.target.value });
    };
  }

  return <section className="space-y-3 rounded-2xl border border-slate-800 bg-navy-900/70 p-5 text-sm">
    <h2 className="flex items-center gap-2 text-base font-semibold"><Bell className="size-5 text-teal-300" />
      Neighborhood alerts {saved !== undefined && (saved ? '· On' : '· Off')}</h2>
    <p className="text-slate-400">Get a bell notification when someone reports a nearby issue. Saving stores one fixed location on your account. Turn alerts off to delete it.</p>
    {error && <p role="alert" className="text-rose-300">{error}</p>}
    {notice && <p role="status" className="text-teal-300">{notice}</p>}
    {saved === undefined ? error ? <button onClick={() => { setError(''); setRetry(retry + 1); }}>Retry alerts</button> : <p>Loading alerts…</p> :
      <form onSubmit={e => { e.preventDefault(); update(false); }}>
        <fieldset disabled={busy} className="min-w-0 space-y-4 disabled:opacity-60">
          <button type="button" className="text-teal-300 underline" onClick={locate}>Use current location for alerts</button>
          <div className="grid gap-3 sm:grid-cols-2">
            {['latitude','longitude'].map((key,i) => <label key={key}>Alert {key}
              <input type="number" step="any" required min={i ? -180 : -90} max={i ? 180 : 90}
                className={field} value={form[key]} onChange={edit(key)} />
            </label>)}
            <label>Alert radius
              <select className={field} value={form.radius_m} onChange={edit('radius_m')}>
                {[500,1000,2000,5000].map(n => <option key={n} value={n}>{n < 1000 ? '500 m' : n/1000 + ' km'}</option>)}
              </select>
            </label>
            <label>Alert category
              <select className={field} value={form.category ?? ''} onChange={edit('category')}>
                <option value="">All categories</option>
                {ISSUE_CATEGORIES.map(c => <option key={c.id}>{c.label}</option>)}
                <option>Other</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-4">
            <button className="rounded-lg bg-teal-400 px-4 py-2 font-semibold text-navy-950">Save alerts</button>
            {saved && <button type="button" className="text-rose-300" onClick={() => update(true)}>Turn off alerts</button>}
          </div>
        </fieldset>
      </form>}
  </section>;
}
