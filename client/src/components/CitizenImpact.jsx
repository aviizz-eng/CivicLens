import { useEffect, useState } from 'react';
import { Award, CheckCircle2, RefreshCw } from 'lucide-react';
import { apiRequest } from '../services/apiClient';

const badges = [
  ['reports', 'First report', 'Submit a civic issue', 1],
  ['resolved', 'Problem solver', 'Have a report resolved', 1],
  ['supporters', 'Shared concern', 'Receive a vote from a neighbor', 1],
  ['supported', 'Good neighbor', 'Support another citizen’s report', 1],
  ['rated', 'Review regular', 'Rate three different repairs', 3],
];

export default function CitizenImpact({ token }) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    let current = true;
    apiRequest('/community/impact', { token })
      .then(stats => { if (current) setResult({ stats }); })
      .catch(() => { if (current) setResult({ error: true }); });
    return () => { current = false; };
  }, [token, revision]);

  const stats = result?.stats;
  const earned = stats && badges.filter(([key,,, goal]) => stats[key] >= goal).length;
  return (
    <section aria-labelledby="impact-title" className="space-y-4 rounded-2xl border border-slate-800 bg-navy-900/70 p-5">
      <div className="flex items-center justify-between">
        <h2 id="impact-title" className="flex items-center gap-2 font-semibold">
          <Award className="size-5 text-teal-300" />Your civic impact
        </h2>
        <button type="button" aria-label="Refresh impact" disabled={!result}
          onClick={() => { setResult(null); setRevision(n => n + 1); }}
          className="rounded-lg p-2 text-slate-300 hover:bg-slate-800">
          <RefreshCw className="size-4" />
        </button>
      </div>
      {!result && <p role="status">Loading impact…</p>}
      {result?.error && <p role="alert" className="text-sm text-rose-300">Impact unavailable. Try refreshing.</p>}
      {stats && <>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {Object.entries({ reports: 'Reports', resolved: 'Resolved', rated: 'Repairs rated',
            supporters: 'Supporters', supported: 'Issues backed' }).map(([key, label]) => (
            <div key={key} className="flex flex-col-reverse rounded-xl bg-navy-950 p-3">
              <dt className="text-xs text-slate-400">{label}</dt>
              <dd className="text-xl font-bold text-teal-300">{stats[key]}</dd>
            </div>
          ))}
        </dl>
        <h3 role="status" className="text-sm font-semibold">{earned} of {badges.length} badges earned</h3>
        <ul className="grid gap-3 sm:grid-cols-2">
          {badges.map(([key, name, task, goal]) => {
            const complete = stats[key] >= goal;
            return <li key={key} className="flex items-center gap-3 rounded-xl border border-slate-800 p-3">
              {complete ? <CheckCircle2 aria-label="Earned" className="size-5 shrink-0 text-teal-300" /> :
                <span className="text-xs text-slate-400">{stats[key]}/{goal}</span>}
              <div><p className="text-sm font-semibold">{name}</p>
                <p className="text-xs text-slate-400">{task}</p></div>
            </li>;
          })}
        </ul>
        <p className="text-xs leading-5 text-slate-400">Only you can see these badges. They reflect current reports, votes and ratings. Duplicates, rejected reports and your own votes on your reports don’t count.</p>
      </>}
    </section>
  );
}
