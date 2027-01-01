import DepartmentPerformance from '../components/DepartmentPerformance';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CalendarClock, ChevronRight, MapPin, RefreshCw, Users } from 'lucide-react';
import { useAuth } from '../context/authContextObject';
import { API_BASE_URL, apiRequest } from '../services/apiClient';
import { SeverityBadge, StatusBadge } from '../components/common/StatusBadge';
import { suggestedTeam } from '../utils/department';

const field = 'w-full min-w-0 rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-white';
const action = 'rounded-lg bg-teal-400 px-4 py-2 text-sm font-semibold text-navy-950 hover:bg-teal-300 disabled:opacity-50';
const panel = 'min-w-0 rounded-2xl border border-slate-800 bg-navy-900 p-4 sm:p-5';
const queue = r => r.order?.department || suggestedTeam(r.category);
const overdue = r => r.order && r.order.stage !== 'Verification' && Date.parse(r.order.due_at) <= Date.now();
const workerName = row => row.profile.full_name || row.profile.email;
const dateText = iso => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function Roster({ staff, departments, run, busy }) {
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState(departments[0]);
  return (
    <details className={panel}>
      <summary className="cursor-pointer font-semibold"><Users className="mr-2 inline size-4 text-teal-300" />Field staff ({staff.length})</summary>
      <p className="my-3 text-xs text-slate-400">Use a verified account email to grant field access or move a worker to another department. Reassign open jobs first.</p>
      <form className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={async e => {
        e.preventDefault();
        if (await run('/staff', { email, department }, 'Staff updated', 'PUT')) setEmail('');
      }}>
        <input className={field} required type="email" aria-label="Worker email" placeholder="Worker email" value={email} onChange={e => setEmail(e.target.value)} />
        <select className={field} aria-label="Staff department" value={department} onChange={e => setDepartment(e.target.value)}>
          {departments.map(name => <option key={name}>{name}</option>)}
        </select>
        <button className={action} disabled={busy}>Save worker</button>
      </form>
      {staff.map(row => <div key={row.user_id} className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-sm">
        <span className="[overflow-wrap:anywhere]">{row.profile.email} · {row.department}</span>
        <button className="text-xs text-rose-300" disabled={busy} onClick={() => {
          if (window.confirm('Remove field access for ' + row.profile.email + '?')) run('/staff', { email: row.profile.email, department: null }, 'Field access removed', 'PUT');
        }}>Remove access</button>
      </div>)}
    </details>
  );
}

function Dispatch({ report, staff, departments, busy, run }) {
  const [team, setTeam] = useState(queue(report));
  const [worker, setWorker] = useState(report.order?.worker_id || '');
  const [due, setDue] = useState('');
  const choices = staff.filter(row => row.department === team);
  return (
    <form className="mt-4 grid grid-cols-1 items-end gap-3 border-t border-slate-800 pt-4 text-xs text-slate-300 sm:grid-cols-2" onSubmit={e => {
      e.preventDefault();
      run('/' + report.id + '/assign', { worker, due: new Date(due).toISOString(), version: report.order?.updated_at ?? null }, 'Assignment saved');
    }}>
      <label>Department
        <select className={field} value={team} onChange={e => { setTeam(e.target.value); setWorker(''); }}>
          {departments.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <label>Field worker
        <select required className={field} value={worker} onChange={e => setWorker(e.target.value)}>
          <option value="">{choices.length ? 'Choose worker' : 'Add staff to this team first'}</option>
          {choices.map(row => <option value={row.user_id} key={row.user_id}>{workerName(row)} · {row.profile.email}</option>)}
        </select>
      </label>
      <label>Resolution deadline (local time)
        <input required type="datetime-local" className={field} value={due} onChange={e => setDue(e.target.value)} />
      </label>
      <button disabled={busy || !worker || !due} className={action}>{report.order ? 'Update assignment' : 'Assign job'}</button>
    </form>
  );
}

function FieldAction({ report, busy, run }) {
  const [file, setFile] = useState(null);
  const [note, setNote] = useState('');
  const { stage, updated_at: version } = report.order;
  if (stage === 'Assigned') return <button className={action} disabled={busy}
    onClick={() => run('/' + report.id + '/start', { version }, 'Work started')}>Start work</button>;
  return (
    <form className="space-y-3" onSubmit={e => {
      e.preventDefault();
      const body = new FormData();
      body.set('photo', file);
      body.set('note', note.trim());
      body.set('version', version);
      run('/' + report.id + '/finish', body, 'Repair sent to the reporter');
    }}>
      <label className="block text-xs">Completion photo · Public · JPEG, PNG or WebP up to 5 MB
        <input type="file" aria-label="Completion photo" required accept="image/jpeg,image/png,image/webp"
          className={field} onChange={e => setFile(e.target.files[0])} />
      </label>
      {file && <PhotoPreview file={file} />}
      <textarea required maxLength={500} aria-label="Work completed" className={field} value={note}
        placeholder="Describe the repair for the public history" onChange={e => setNote(e.target.value)} />
      <button className={action} disabled={busy || !file || note.trim().length < 3}>Send for confirmation</button>
    </form>
  );
}

function PhotoPreview({ file }) {
  const ref = useRef(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={ref} alt="Completion preview" className="max-h-48 rounded-lg" />;
}

function Ticket({ report: r, admin, staff, departments, busy, run }) {
  const [expanded, setExpanded] = useState(false);
  const worker = staff.find(row => row.user_id === r.order?.worker_id);
  const late = overdue(r);
  return (
    <article className={panel}>
      <button className="flex w-full items-center justify-between gap-2 text-left" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <span className="min-w-0 space-y-2">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-teal-300">{r.reference_code}</span>
            <SeverityBadge severity={r.severity} /><StatusBadge status={r.status} />
          </span>
          <span className="block font-semibold [overflow-wrap:anywhere]">{r.title}</span>
          <span className="block text-xs text-slate-400 [overflow-wrap:anywhere]">{queue(r)} · {worker ? workerName(worker) : 'Unassigned'}</span>
          {r.order && <span className={`flex flex-wrap items-center gap-1 text-xs ${late ? 'text-rose-300' : 'text-slate-300'}`}>
            {late ? <AlertTriangle className="size-4" /> : <CalendarClock className="size-4" />}
            {r.order.stage === 'Verification' ? 'Waiting for reporter' : late ? (r.order.escalation === 2 ? 'Escalated · 24h overdue' : 'Overdue') : r.order.stage}
            {' · '}{dateText(r.order.due_at)}
          </span>}
        </span>
        <ChevronRight className={`size-5 shrink-0 text-slate-400 ${expanded ? 'rotate-90' : ''}`} />
      </button>
      {expanded && <div className="mt-4 space-y-3 text-sm text-slate-300">
        <p className="[overflow-wrap:anywhere]">{r.description}</p>
        <p className="text-xs text-sky-300 [overflow-wrap:anywhere]"><MapPin className="mr-1 inline size-4" />{r.location_label} · {r.latitude}, {r.longitude}</p>
        {r.latestNote && <p className="rounded-lg bg-navy-950 p-3 [overflow-wrap:anywhere]">{r.latestNote}</p>}
        <div className="flex flex-wrap gap-2">
          <img className="max-h-44 rounded-lg" alt="Original issue" src={API_BASE_URL + '/reports/' + r.id + '/photos/before'} />
          {r.order?.stage === 'Verification' && <img className="max-h-44 rounded-lg" alt="Repair evidence" src={API_BASE_URL + '/reports/' + r.id + '/photos/after'} />}
        </div>
        {r.order?.stage !== 'Verification' && (admin
          ? <Dispatch key={r.order?.updated_at} report={r} staff={staff} departments={departments} run={run} busy={busy} />
          : <FieldAction key={r.order.updated_at} report={r} run={run} busy={busy} />)}
      </div>}
    </article>
  );
}

export default function OperationsPage() {
  const { profile, accessToken } = useAuth();
  const admin = profile?.role === 'admin';
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [team, setTeam] = useState('');
  const [filter, setFilter] = useState('Open jobs');
  const [search, setSearch] = useState('');
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const id = ++sequence.current;
    try {
      const response = await apiRequest('/operations', { token: accessToken });
      if (id === sequence.current) { setData(response); setError(''); }
    } catch (err) {
      if (id === sequence.current) { setError(err.message); setData(null); }
    }
  }, [accessToken]);
  useEffect(() => {
    const initial = setTimeout(load, 0);
    const timer = setInterval(load, 60000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [load]);
  async function run(path, body, message, method = 'POST') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiRequest('/operations' + path, { method, body, token: accessToken });
      await load();
      setNotice(message);
      return true;
    } catch (err) { setError(err.message); return false; }
    finally { setBusy(false); }
  }
  const rows = (data?.reports || []).filter(r => (!team || queue(r) === team) &&
    [r.title,r.reference_code,r.location_label].join(' ').toLowerCase().includes(search.toLowerCase()));
  const filters = {
    'Open jobs': () => true,
    ...(admin && { Unassigned: r => !r.order?.worker_id }),
    Working: r => r.order?.stage === 'Working',
    Overdue: overdue,
    Verification: r => r.order?.stage === 'Verification',
  };
  const jobs = rows.filter(filters[filter] || filters['Open jobs']).sort((a,b) =>
    Number(Boolean(overdue(b))) - Number(Boolean(overdue(a))) ||
    (a.order?.due_at || 'z').localeCompare(b.order?.due_at || 'z'));
  return <div className="mx-auto max-w-5xl space-y-5 px-4 py-10">
    <div className="flex items-center justify-between gap-3">
      <div><p className="text-xs font-semibold tracking-widest text-teal-300 uppercase">{admin ? 'Municipal operations' : data?.staff[0]?.department}</p>
        <h1 className="mt-2 text-2xl font-bold">{admin ? 'Dispatch board' : 'My field jobs'}</h1></div>
      <button aria-label="Refresh jobs" onClick={load} className="rounded-xl border border-slate-700 p-3"><RefreshCw className="size-4" /></button>
    </div>
    {error && <p role="alert" className="text-rose-300">{error}</p>}
    {notice && <p role="status" className="text-teal-300">{notice}</p>}
    {!data && !error && <p>Loading jobs…</p>}
    {data && <>
      {admin && <DepartmentPerformance token={accessToken} snapshot={data} />}
      {admin && <Roster {...data} busy={busy} run={run} />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input type="search" className={field} placeholder="Search by reference, title or location" aria-label="Search jobs" value={search} onChange={e => setSearch(e.target.value)} />
        {admin && <select className={field} aria-label="Department dashboard" value={team} onChange={e => setTeam(e.target.value)}>
          <option value="">All departments</option>
          {data.departments.map(d => <option key={d}>{d}</option>)}
        </select>}
      </div>
      <section className="grid grid-cols-2 gap-2 sm:flex" aria-label="Job filters">
        {Object.entries(filters).map(([label, matches]) => <button key={label} aria-pressed={filter === label}
          className="flex-1 rounded-xl border border-slate-800 bg-navy-900 p-3 text-left text-xs text-slate-300 aria-pressed:border-teal-400 aria-pressed:text-teal-200"
          onClick={() => setFilter(label)}>{label}<span className="mt-1 block text-xl font-bold tabular-nums">{rows.filter(matches).length}</span></button>)}
      </section>
      <p className="text-xs text-slate-400">Overdue jobs alert the worker and admins at the deadline and escalate again after 24 hours. Verification pauses alerts.</p>
      {!jobs.length && <p className={panel}>No matching open jobs.</p>}
      {jobs.map(r => <Ticket key={r.id} report={r} admin={admin} staff={data.staff} departments={data.departments} busy={busy} run={run} />)}
    </>}
  </div>;
}
