const STATUS_STYLES = {
  Submitted: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
  'Under Review': 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  'In Progress': 'bg-teal-500/10 text-teal-300 border-teal-500/30',
  'Awaiting Confirmation': 'bg-violet-500/10 text-violet-300 border-violet-500/30',
  Resolved: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  Rejected: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
};

const SEVERITY_STYLES = {
  Low: 'bg-slate-700/60 text-slate-300 border-slate-600/60',
  Medium: 'bg-amber-500/10 text-amber-300 border-amber-500/25',
  High: 'bg-orange-500/10 text-orange-300 border-orange-500/30',
  Critical: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
};

export function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || 'bg-slate-800 text-slate-300 border-slate-700';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${style}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {status}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const style = SEVERITY_STYLES[severity] || 'bg-slate-800 text-slate-300 border-slate-700';

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${style}`}
    >
      {severity}
    </span>
  );
}
