import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { ISSUE_CATEGORIES, REPORT_STATUSES } from '../data/demoReports';

const panel = 'rounded-2xl border border-slate-800 bg-navy-900 p-5';
const control = 'min-w-0 rounded-xl border border-slate-700 bg-navy-950 px-3 py-2 text-sm';

function breakdown(rows, key) {
  const counts = new Map();
  for (const row of rows) {
    const label = row[key] ?? 'No dispatch record';
    counts.set(label, (counts.get(label) || 0) + row.total);
  }
  return [...counts].sort((a,b) => b[1] - a[1]);
}

function Chart({ title, groups, total }) {
  return <section className={panel}>
    <h2 className="mb-5 text-lg font-semibold">{title}</h2>
    <ul className="space-y-4">
      {groups.map(([label, count]) => <li key={label}>
        <div className="mb-2 flex justify-between gap-2 text-sm">
          <span className="text-slate-300">{label}</span><strong>{count}</strong>
        </div>
        <div className="h-2 rounded-full bg-slate-800">
          <div className="h-full rounded-full bg-teal-400" style={{width: count / total * 100 + '%'}} />
        </div>
      </li>)}
    </ul>
  </section>;
}

export default function TransparencyPage() {
  const [days, setDays] = useState('30');
  const [category, setCategory] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    let current = true;
    apiRequest('/reports/transparency?days=' + days)
      .then(data => { if (current) setResult({ ...data, refresh }); })
      .catch(() => { if (current) setResult({ error: true, days: Number(days), refresh }); });
    return () => { current = false; };
  }, [days, refresh]);

  const rows = (result?.rows ?? []).filter(r => !category || r.category === category);
  const total = rows.reduce((sum, r) => sum + r.total, 0);
  const statuses = new Map(breakdown(rows, 'status'));
  const resolved = statuses.get('Resolved') || 0;
  return <div className="mx-auto max-w-5xl space-y-6 px-4 py-10">
    <header>
      <p className="text-xs font-semibold uppercase tracking-widest text-teal-300">Public transparency</p>
      <h1 className="mt-2 text-3xl font-bold">Citywide progress</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
        Follow the current status of reports submitted during the selected period.
        Rejected reports and duplicates are excluded. Reports awaiting confirmation count as open.
      </p>
    </header>
    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
      <select aria-label="Submission period" className={control} value={days} onChange={e => setDays(e.target.value)}>
        {['7','30','90','0'].map(n => <option key={n} value={n}>{n === '0' ? 'All time' : 'Last ' + n + ' days'}</option>)}
      </select>
      <select aria-label="Issue category" className={control} value={category} onChange={e => setCategory(e.target.value)}>
        <option value="">All categories</option>
        {ISSUE_CATEGORIES.map(c => <option key={c.id}>{c.label}</option>)}
        <option>Other</option>
      </select>
      <button className="flex items-center justify-center gap-2 rounded-xl bg-teal-400 px-4 py-2 text-sm font-semibold text-navy-950"
        onClick={() => setRefresh(n => n + 1)}><RefreshCw size={16}/>Refresh statistics</button>
    </div>
    {result?.days !== Number(days) || result.refresh !== refresh ? <p role="status">Loading statistics…</p>
      : result.error ? <p role="alert">Statistics are unavailable. Try refreshing.</p> : <>
        <p className="text-xs text-slate-400">Updated {new Date(result.asOf).toLocaleString()}</p>
        {!total ? <p className={panel} role="status">No matching reports. Try a different category or period.</p> : <>
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-500/30 bg-teal-500/10 p-6">
            <div>
              <h2 className="text-xl font-semibold">{resolved} of {total} resolved</h2>
              <p className="mt-1 text-sm text-slate-300">{total - resolved} open</p>
            </div>
            <strong className="text-4xl text-teal-300">{Math.round(100 * resolved / total)}%</strong>
          </section>
          <div className="grid gap-4 md:grid-cols-2">
            <Chart title="Current status" groups={REPORT_STATUSES.filter(s => s !== 'Rejected').map(s => [s,statuses.get(s) || 0])} total={total}/>
            <Chart title="Assigned department" groups={breakdown(rows,'department')} total={total}/>
          </div>
          {!category && <Chart title="Issue categories" groups={breakdown(rows,'category')} total={total}/>}
        </>}
      </>}
    <Link to="/map" className="inline-block text-sm text-teal-300 underline">Explore the issue map</Link>
  </div>;
}
