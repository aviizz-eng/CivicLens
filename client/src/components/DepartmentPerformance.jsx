import { useEffect, useState } from 'react';
import { ChevronDown, Download } from 'lucide-react';
import { apiRequest } from '../services/apiClient';

function exportRows({ rows, days }) {
  const lines = ['Department,Closure days (0=all),Active,Overdue,Awaiting confirmation,Closed,On time,Average hours,Ratings,Average rating'];
  for (const r of rows) {
    const name = r.department.replace(/^[=+@-]/, "'$&").replaceAll('"', '""');
    lines.push([/[",\r\n]/.test(name) ? '"' + name + '"' : name, days, r.active, r.overdue,
      r.awaiting, r.closed, r.on_time, r.avg_hours, r.ratings, r.avg_rating].join(','));
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  link.download = 'department-performance-' + (days || 'all') + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export default function DepartmentPerformance({ token, snapshot }) {
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState('30');
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!open) return;
    let current = true;
    apiRequest('/operations/performance?days=' + days, { token })
      .then(data => { if (current) setResult({ ...data, snapshot }); })
      .catch(err => { if (current) setResult({ error: err.message, days: Number(days), snapshot }); });
    return () => { current = false; };
  }, [open, days, token, snapshot]);
  const data = result?.days === Number(days) && result.snapshot === snapshot ? result : null;
  return <section className="rounded-2xl border border-slate-800 bg-navy-900 p-4">
    <button className="flex w-full items-center justify-between font-semibold" aria-expanded={open}
      onClick={() => setOpen(!open)}>Department performance<ChevronDown className={open ? 'rotate-180' : ''} /></button>
    {open && <div className="mt-4 space-y-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select aria-label="Closure period" className="rounded-lg border border-slate-700 bg-navy-950 p-2"
          value={days} onChange={e => setDays(e.target.value)}>
          {['7','30','90','0'].map(n => <option key={n} value={n}>{n === '0' ? 'All closures' : 'Closed in last ' + n + ' days'}</option>)}
        </select>
        <button disabled={!data?.rows?.length} className="flex items-center gap-2 text-teal-300 disabled:opacity-40"
          onClick={() => exportRows(data)}><Download size={16} />Export CSV</button>
      </div>
      <p className="text-xs leading-5 text-slate-400">All departments. Active and awaiting counts are live. The period applies to confirmed closures. On time means the final repair photo arrived by the deadline. Average hours run from report to confirmation.</p>
      {!data ? <p>Loading performance…</p> : data.error ? <p role="alert">{data.error}</p> :
        !data.rows.length ? <p>No dispatched jobs in this view.</p> :
        <div className="grid gap-3 md:grid-cols-2">{data.rows.map(r => {
          const rate = r.closed ? Math.round(100 * r.on_time / r.closed) : null;
          return <article className="space-y-3 rounded-xl bg-navy-950 p-4" key={r.department}>
            <h2 className="font-semibold">{r.department}</h2>
            <div className="flex flex-wrap justify-between gap-2 text-xs">
              <span>{r.closed} closed</span>
              <span className="text-teal-300">{rate === null ? 'No closures' : rate + '% on time'}</span>
            </div>
            <div className="h-1.5 rounded bg-slate-800"><div className="h-full rounded bg-teal-400" style={{width: (rate || 0) + '%'}} /></div>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Object.entries({Active:r.active, Overdue:r.overdue, Awaiting:r.awaiting,
                'Avg. hours':r.avg_hours, Rating:r.avg_rating ? r.avg_rating + '/5' : null, Ratings:r.ratings
              }).map(([label,value]) => <div key={label}><dt className="text-xs text-slate-400">{label}</dt>
                <dd className={label === 'Overdue' && value ? 'text-rose-300' : ''}>{value ?? '—'}</dd></div>)}
            </dl>
          </article>;
        })}</div>}
    </div>}
  </section>;
}
